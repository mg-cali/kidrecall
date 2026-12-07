import { randomUUID } from "node:crypto";
import { logAlert } from "@/lib/alerts/log";
import { requireSecret } from "@/lib/secrets";
import type { AlertStore, Subscription } from "@/lib/alerts/store";
import type { FollowKind } from "@/lib/alerts/validate";

interface SubscriptionRow {
  id: string;
  email: string;
  follow_kind: FollowKind;
  follow_value: string;
  follow_key: string;
  item_brand: string | null;
  item_product: string | null;
  item_model: string | null;
  disclaimer_accepted_at: string | null;
  disclaimer_version: string | null;
  status: "pending" | "active";
  created_at: string;
  confirmed_at: string | null;
}

interface DeliveryRow {
  id: string;
  subscription_id: string;
  recall_id: string;
  sent_at: string | null;
}

function mapSubscription(row: SubscriptionRow): Subscription {
  return {
    id: row.id,
    email: row.email,
    followKind: row.follow_kind,
    followValue: row.follow_value,
    followKey: row.follow_key,
    itemBrand: row.item_brand,
    itemProduct: row.item_product,
    itemModel: row.item_model,
    disclaimerAcceptedAt: row.disclaimer_accepted_at,
    disclaimerVersion: row.disclaimer_version,
    status: row.status,
    createdAt: row.created_at,
    confirmedAt: row.confirmed_at,
  };
}

function eq(value: string): string {
  return encodeURIComponent(value);
}

function chunks<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let index = 0; index < items.length; index += size) out.push(items.slice(index, index + size));
  return out;
}

/**
 * Talks to Supabase as the service role only. The service role key is read
 * from SUPABASE_SERVICE_ROLE_KEY and is never replaced with another secret.
 */
export function createSupabaseStore(fetchImpl: typeof fetch = fetch): AlertStore {
  async function rest<T>(path: string, init: RequestInit = {}, prefer?: string): Promise<{ status: number; body: T | null }> {
    const base = requireSecret("NEXT_PUBLIC_SUPABASE_URL").replace(/\/$/, "");
    const key = requireSecret("SUPABASE_SERVICE_ROLE_KEY");
    const headers = new Headers(init.headers);
    headers.set("apikey", key);
    headers.set("authorization", `Bearer ${key}`);
    headers.set("content-type", "application/json");
    headers.set("accept", "application/json");
    if (prefer) headers.set("prefer", prefer);
    let response: Response;
    try {
      response = await fetchImpl(`${base}/rest/v1/${path}`, { ...init, headers });
    } catch {
      logAlert("db_error", { status: 0 });
      throw new Error("db_error");
    }
    if (response.status === 204) return { status: response.status, body: null };
    const text = await response.text();
    if (!response.ok) {
      if (response.status !== 409) logAlert("db_error", { status: response.status });
      return { status: response.status, body: null };
    }
    return { status: response.status, body: text ? (JSON.parse(text) as T) : null };
  }

  async function must<T>(path: string, init: RequestInit = {}, prefer?: string): Promise<T> {
    const result = await rest<T>(path, init, prefer);
    if (result.status >= 400 || result.body === null) throw new Error("db_error");
    return result.body;
  }

  const subscriptionSelect =
    "id,email,follow_kind,follow_value,follow_key,item_brand,item_product,item_model,disclaimer_accepted_at,disclaimer_version,status,created_at,confirmed_at";

  async function selectAll<T>(path: string): Promise<T[]> {
    const rows: T[] = [];
    for (let offset = 0; offset < 50_000; offset += 1000) {
      const joiner = path.includes("?") ? "&" : "?";
      const page = await must<T[]>(`${path}${joiner}limit=1000&offset=${offset}`);
      rows.push(...page);
      if (page.length < 1000) break;
    }
    return rows;
  }

  return {
    async getById(id) {
      const rows = await must<SubscriptionRow[]>(
        `alert_subscriptions?id=eq.${eq(id)}&select=${subscriptionSelect}&limit=1`,
      );
      return rows[0] ? mapSubscription(rows[0]) : null;
    },
    async getByKey(email, kind, followKey) {
      const rows = await must<SubscriptionRow[]>(
        `alert_subscriptions?email=eq.${eq(email)}&follow_kind=eq.${eq(kind)}&follow_key=eq.${eq(followKey)}&select=${subscriptionSelect}&limit=1`,
      );
      return rows[0] ? mapSubscription(rows[0]) : null;
    },
    async insertPending(row) {
      const payload = {
        id: row.id,
        email: row.email,
        follow_kind: row.followKind,
        follow_value: row.followValue,
        follow_key: row.followKey,
        item_brand: row.itemBrand,
        item_product: row.itemProduct,
        item_model: row.itemModel,
        disclaimer_accepted_at: row.disclaimerAcceptedAt,
        disclaimer_version: row.disclaimerVersion,
        status: row.status,
        created_at: row.createdAt,
        confirmed_at: row.confirmedAt,
      };
      const result = await rest<SubscriptionRow[]>(
        "alert_subscriptions?select=" + subscriptionSelect,
        { method: "POST", body: JSON.stringify(payload) },
        "return=representation",
      );
      if (result.status === 409) {
        const existing = await this.getByKey(row.email, row.followKind, row.followKey);
        if (existing) return existing;
      }
      if (!result.body?.[0]) throw new Error("db_error");
      return mapSubscription(result.body[0]);
    },
    async save(row) {
      const result = await rest(
        `alert_subscriptions?id=eq.${eq(row.id)}`,
        {
          method: "PATCH",
          body: JSON.stringify({
            status: row.status,
            confirmed_at: row.confirmedAt,
            disclaimer_accepted_at: row.disclaimerAcceptedAt,
            disclaimer_version: row.disclaimerVersion,
          }),
        },
        "return=minimal",
      );
      if (result.status >= 400) throw new Error("db_error");
    },
    async remove(id) {
      const result = await rest(`alert_subscriptions?id=eq.${eq(id)}`, { method: "DELETE" }, "return=minimal");
      if (result.status === 404) return false;
      if (result.status >= 400) throw new Error("db_error");
      return true;
    },
    async listByEmail(email) {
      const rows = await must<SubscriptionRow[]>(
        `alert_subscriptions?email=eq.${eq(email)}&select=${subscriptionSelect}&limit=50`,
      );
      return rows.map(mapSubscription);
    },
    async removeAllForEmail(email) {
      const existing = await this.listByEmail(email);
      if (existing.length === 0) return 0;
      const result = await rest(
        `alert_subscriptions?email=eq.${eq(email)}`,
        { method: "DELETE" },
        "return=minimal",
      );
      if (result.status >= 400) throw new Error("db_error");
      return existing.length;
    },
    async listActive() {
      const rows = await selectAll<SubscriptionRow>(
        `alert_subscriptions?status=eq.active&select=${subscriptionSelect}`,
      );
      return rows.map(mapSubscription);
    },
    async hasBaseline() {
      const rows = await must<Array<{ baselined_at: string | null }>>(
        "alert_job_state?id=eq.1&select=baselined_at&limit=1",
      );
      return Boolean(rows[0]?.baselined_at);
    },
    async setBaseline(at) {
      const result = await rest(
        "alert_job_state?id=eq.1",
        { method: "PATCH", body: JSON.stringify({ baselined_at: at, last_run_at: at }) },
        "return=minimal",
      );
      if (result.status >= 400) throw new Error("db_error");
    },
    async noteRun(at) {
      const result = await rest(
        "alert_job_state?id=eq.1",
        { method: "PATCH", body: JSON.stringify({ last_run_at: at }) },
        "return=minimal",
      );
      if (result.status >= 400) throw new Error("db_error");
    },
    async seenIds() {
      const rows = await selectAll<{ recall_id: string }>("alert_seen_recalls?select=recall_id");
      return new Set(rows.map((row) => row.recall_id));
    },
    async markSeen(ids) {
      for (const group of chunks([...new Set(ids)], 200)) {
        if (group.length === 0) continue;
        const result = await rest(
          "alert_seen_recalls?on_conflict=recall_id",
          {
            method: "POST",
            body: JSON.stringify(group.map((recallId) => ({ recall_id: recallId }))),
          },
          "resolution=ignore-duplicates,return=minimal",
        );
        if (result.status >= 400) throw new Error("db_error");
      }
    },
    async unsent() {
      const rows = await selectAll<DeliveryRow>(
        "alert_deliveries?sent_at=is.null&select=id,subscription_id,recall_id,sent_at",
      );
      return rows.map((row) => ({
        id: row.id,
        subscriptionId: row.subscription_id,
        recallId: row.recall_id,
        sentAt: row.sent_at,
      }));
    },
    async ensureDeliveries(rows) {
      for (const group of chunks(rows, 200)) {
        if (group.length === 0) continue;
        const result = await rest(
          "alert_deliveries?on_conflict=subscription_id,recall_id",
          {
            method: "POST",
            body: JSON.stringify(
              group.map((row) => ({
                id: randomUUID(),
                subscription_id: row.subscriptionId,
                recall_id: row.recallId,
              })),
            ),
          },
          "resolution=ignore-duplicates,return=minimal",
        );
        if (result.status >= 400) throw new Error("db_error");
      }
    },
    async markSent(deliveryIds, sentAt) {
      for (const group of chunks(deliveryIds, 50)) {
        if (group.length === 0) continue;
        const result = await rest(
          `alert_deliveries?id=in.(${group.join(",")})`,
          { method: "PATCH", body: JSON.stringify({ sent_at: sentAt }) },
          "return=minimal",
        );
        if (result.status >= 400) throw new Error("db_error");
      }
    },
    async bumpRate(bucket, limit, windowMs, _nowMs) {
      const windowSeconds = Math.max(1, Math.round(windowMs / 1000));
      const result = await rest<boolean>(
        "rpc/alert_bump_rate_limit",
        {
          method: "POST",
          body: JSON.stringify({
            p_bucket: bucket,
            p_limit: limit,
            p_window_seconds: windowSeconds,
          }),
        },
      );
      if (typeof result.body !== "boolean") throw new Error("db_error");
      return result.body;
    },
  };
}
