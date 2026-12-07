import { randomUUID } from "node:crypto";
import type { AlertStore, Delivery, Subscription } from "@/lib/alerts/store";
import type { FollowKind } from "@/lib/alerts/validate";

export function createMemoryStore(): AlertStore {
  const subs = new Map<string, Subscription>();
  const seen = new Set<string>();
  let baseline: string | null = null;
  const deliveries: Delivery[] = [];
  const rates = new Map<string, { start: number; hits: number }>();

  function findKey(email: string, kind: FollowKind, followKey: string): Subscription | null {
    for (const row of subs.values()) {
      if (row.email === email && row.followKind === kind && row.followKey === followKey) return row;
    }
    return null;
  }

  return {
    async getById(id) {
      return subs.get(id) ?? null;
    },
    async getByKey(email, kind, followKey) {
      return findKey(email, kind, followKey);
    },
    async insertPending(row) {
      const existing = findKey(row.email, row.followKind, row.followKey);
      if (existing) return existing;
      subs.set(row.id, row);
      return row;
    },
    async save(row) {
      if (!subs.has(row.id)) return;
      subs.set(row.id, row);
    },
    async remove(id) {
      const deliveriesLeft = deliveries.filter((row) => row.subscriptionId !== id);
      deliveries.splice(0, deliveries.length, ...deliveriesLeft);
      return subs.delete(id);
    },
    async listByEmail(email) {
      return [...subs.values()].filter((row) => row.email === email);
    },
    async removeAllForEmail(email) {
      const ids = [...subs.values()].filter((row) => row.email === email).map((row) => row.id);
      for (const id of ids) subs.delete(id);
      const left = deliveries.filter((row) => !ids.includes(row.subscriptionId));
      deliveries.splice(0, deliveries.length, ...left);
      return ids.length;
    },
    async listActive() {
      return [...subs.values()].filter((row) => row.status === "active");
    },
    async hasBaseline() {
      return baseline !== null;
    },
    async setBaseline(at) {
      baseline = at;
    },
    async noteRun() {
      // Seen recall ids are the cursor. The timestamp is only for operators.
    },
    async seenIds() {
      return new Set(seen);
    },
    async markSeen(ids) {
      for (const id of ids) seen.add(id);
    },
    async unsent() {
      return deliveries.filter((row) => row.sentAt === null);
    },
    async ensureDeliveries(rows) {
      for (const row of rows) {
        const exists = deliveries.some(
          (item) => item.subscriptionId === row.subscriptionId && item.recallId === row.recallId,
        );
        if (exists) continue;
        deliveries.push({
          id: randomUUID(),
          subscriptionId: row.subscriptionId,
          recallId: row.recallId,
          sentAt: null,
        });
      }
    },
    async markSent(deliveryIds, sentAt) {
      const wanted = new Set(deliveryIds);
      for (const row of deliveries) {
        if (wanted.has(row.id)) row.sentAt = sentAt;
      }
    },
    async bumpRate(bucket, limit, windowMs, nowMs) {
      const current = rates.get(bucket);
      if (!current || nowMs - current.start >= windowMs) {
        rates.set(bucket, { start: nowMs, hits: 1 });
        return 1 <= limit;
      }
      current.hits += 1;
      return current.hits <= limit;
    },
  };
}
