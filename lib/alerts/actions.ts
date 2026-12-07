import { createHash, randomUUID } from "node:crypto";
import { DISCLAIMER_VERSION, MAX_FOLLOWS_PER_EMAIL } from "@/lib/alerts/disclaimer";
import { confirmationMail, manageLinkMail } from "@/lib/alerts/email-template";
import type { MailMessage } from "@/lib/alerts/email-template";
import { describeFollow } from "@/lib/alerts/match";
import { rateBucket } from "@/lib/alerts/http";
import type { AlertStore, Subscription } from "@/lib/alerts/store";
import {
  confirmExpiry,
  manageExpiry,
  readAlertToken,
  signAlertToken,
  unsubscribeExpiry,
} from "@/lib/alerts/tokens";
import { parseEmailBody, parseManageBody, parseSignupBody } from "@/lib/alerts/validate";
import type { FollowInput } from "@/lib/alerts/validate";
import { takeEmailSlot } from "@/lib/email-budget";

const HOUR_MS = 60 * 60 * 1000;
const SIGNUP_IP_LIMIT = 30;
const SIGNUP_EMAIL_LIMIT = 5;
const CONFIRM_IP_LIMIT = 30;
const MANAGE_IP_LIMIT = 20;
const MANAGE_EMAIL_LIMIT = 5;

export interface AlertDeps {
  store: AlertStore;
  mailer: { send(message: MailMessage): Promise<void> };
  now: Date;
  secret: string;
  siteUrl: string;
  postalAddress: string | null;
}

export interface ActionResult {
  status: number;
  code: string;
  token?: string;
}

function confirmLink(siteUrl: string, token: string): string {
  return `${siteUrl}/alerts/confirm?token=${encodeURIComponent(token)}`;
}

/** Visible links in email bodies — opens a confirm page (safe against link scanners). */
export function unsubscribePageLink(siteUrl: string, token: string): string {
  return `${siteUrl}/alerts/unsubscribe?token=${encodeURIComponent(token)}`;
}

/** RFC 8058 List-Unsubscribe header — mail providers POST here for one-click unsubscribe. */
export function unsubscribeApiLink(siteUrl: string, token: string): string {
  return `${siteUrl}/api/alerts/unsubscribe?token=${encodeURIComponent(token)}`;
}

function unsubscribeLinks(siteUrl: string, token: string): { pageUrl: string; apiUrl: string } {
  return {
    pageUrl: unsubscribePageLink(siteUrl, token),
    apiUrl: unsubscribeApiLink(siteUrl, token),
  };
}

export function manageLink(siteUrl: string, token: string): string {
  return `${siteUrl}/alerts/manage?token=${encodeURIComponent(token)}`;
}

function hourStamp(now: Date): string {
  return now.toISOString().slice(0, 13);
}

function blankSubscription(email: string, follow: FollowInput, now: Date, status: "pending" | "active"): Subscription {
  return {
    id: randomUUID(),
    email,
    followKind: follow.followKind,
    followValue: follow.followValue,
    followKey: follow.followKey,
    itemBrand: follow.itemBrand,
    itemProduct: follow.itemProduct,
    itemModel: follow.itemModel,
    disclaimerAcceptedAt: now.toISOString(),
    disclaimerVersion: DISCLAIMER_VERSION,
    status,
    createdAt: now.toISOString(),
    confirmedAt: status === "active" ? now.toISOString() : null,
  };
}

function manageTokenFor(sid: string, deps: AlertDeps): string {
  return signAlertToken({ purpose: "manage", sid, exp: manageExpiry(deps.now) }, deps.secret);
}

function unsubTokenFor(sid: string, deps: AlertDeps): string {
  return signAlertToken({ purpose: "unsubscribe", sid, exp: unsubscribeExpiry(deps.now) }, deps.secret);
}

export async function requestAlert(raw: unknown, ip: string, deps: AlertDeps): Promise<ActionResult> {
  try {
    return await requestAlertInner(raw, ip, deps);
  } catch {
    return { status: 503, code: "later" };
  }
}

async function requestAlertInner(raw: unknown, ip: string, deps: AlertDeps): Promise<ActionResult> {
  const ipAllowed = await deps.store.bumpRate(
    rateBucket("signup-ip", ip),
    SIGNUP_IP_LIMIT,
    HOUR_MS,
    deps.now.getTime(),
  );
  if (!ipAllowed) return { status: 429, code: "limited" };

  const parsed = parseSignupBody(raw);
  if (!parsed.ok) return { status: 400, code: parsed.error.startsWith("You can follow") ? "cap" : "invalid" };

  const existing = await deps.store.listByEmail(parsed.value.email);
  const byKey = new Map(existing.map((row) => [`${row.followKind}:${row.followKey}`, row]));
  const toCreate = parsed.value.follows.filter((follow) => !byKey.has(`${follow.followKind}:${follow.followKey}`));
  if (existing.length + toCreate.length > MAX_FOLLOWS_PER_EMAIL) return { status: 400, code: "cap" };

  const emailAllowed = await deps.store.bumpRate(
    rateBucket("signup-email", parsed.value.email),
    SIGNUP_EMAIL_LIMIT,
    HOUR_MS,
    deps.now.getTime(),
  );
  if (!emailAllowed) return { status: 429, code: "limited" };

  const pending: Subscription[] = [];
  for (const follow of parsed.value.follows) {
    const found = byKey.get(`${follow.followKind}:${follow.followKey}`);
    if (found) {
      if (found.status !== "active") pending.push(found);
      continue;
    }
    const stored = await deps.store.insertPending(blankSubscription(parsed.value.email, follow, deps.now, "pending"));
    if (stored.status !== "active") pending.push(stored);
  }
  if (pending.length === 0) return { status: 200, code: "accepted" };

  const anchor = pending[0] ?? existing[0];
  if (!anchor) return { status: 200, code: "accepted" };
  const confirmToken = signAlertToken(
    { purpose: "confirm", sids: pending.map((row) => row.id), exp: confirmExpiry(deps.now) },
    deps.secret,
  );
  const idempotencyKey = createHash("sha256")
    .update(`confirm|${pending.map((row) => row.id).sort().join(",")}|${hourStamp(deps.now)}`)
    .digest("hex");
  try {
    if (!(await takeEmailSlot(deps.store, deps.now))) {
      return { status: 429, code: "busy" };
    }
  } catch {
    return { status: 503, code: "later" };
  }
  try {
    await deps.mailer.send(
      confirmationMail({
        to: anchor.email,
        followLabels: pending.map((row) => describeFollow(row)),
        confirmUrl: confirmLink(deps.siteUrl, confirmToken),
        unsubscribes: pending.map((row) => {
          const links = unsubscribeLinks(deps.siteUrl, unsubTokenFor(row.id, deps));
          return { label: describeFollow(row), url: links.pageUrl, listUnsubscribeUrl: links.apiUrl };
        }),
        manageUrl: manageLink(deps.siteUrl, manageTokenFor(anchor.id, deps)),
        postalAddress: deps.postalAddress,
        idempotencyKey,
      }),
    );
  } catch {
    return { status: 503, code: "mail" };
  }
  return { status: 200, code: "accepted" };
}

export async function confirmAlert(token: string, ip: string, deps: AlertDeps): Promise<ActionResult> {
  try {
    return await confirmAlertInner(token, ip, deps);
  } catch {
    return { status: 503, code: "later" };
  }
}

async function confirmAlertInner(token: string, ip: string, deps: AlertDeps): Promise<ActionResult> {
  const ipAllowed = await deps.store.bumpRate(
    rateBucket("confirm-ip", ip),
    CONFIRM_IP_LIMIT,
    HOUR_MS,
    deps.now.getTime(),
  );
  if (!ipAllowed) return { status: 429, code: "limited" };

  const parsed = readAlertToken(token, deps.secret, "confirm", deps.now);
  if (!parsed) {
    const expired = readAlertToken(token, deps.secret, "confirm", deps.now, true);
    return { status: 400, code: expired ? "expired" : "invalid" };
  }
  let confirmed = 0;
  let already = 0;
  for (const id of parsed.sids) {
    const row = await deps.store.getById(id);
    if (!row) continue;
    if (row.status === "active") {
      already += 1;
      continue;
    }
    row.status = "active";
    row.confirmedAt = deps.now.toISOString();
    await deps.store.save(row);
    confirmed += 1;
  }
  if (confirmed > 0) return { status: 200, code: "confirmed" };
  if (already > 0) return { status: 200, code: "already" };
  return { status: 400, code: "invalid" };
}

export async function unsubscribeAlert(token: string, deps: Pick<AlertDeps, "store" | "secret" | "now">): Promise<ActionResult> {
  try {
    return await unsubscribeAlertInner(token, deps);
  } catch {
    return { status: 503, code: "later" };
  }
}

async function unsubscribeAlertInner(
  token: string,
  deps: Pick<AlertDeps, "store" | "secret" | "now">,
): Promise<ActionResult> {
  const parsed = readAlertToken(token, deps.secret, "unsubscribe", deps.now, true);
  if (!parsed) return { status: 400, code: "invalid" };
  const row = await deps.store.getById(parsed.sid);
  if (!row) return { status: 200, code: "already" };
  await deps.store.remove(row.id);
  return { status: 200, code: "removed" };
}

export async function requestManageLink(raw: unknown, ip: string, deps: AlertDeps): Promise<ActionResult> {
  try {
    return await requestManageLinkInner(raw, ip, deps);
  } catch {
    return { status: 503, code: "later" };
  }
}

async function requestManageLinkInner(raw: unknown, ip: string, deps: AlertDeps): Promise<ActionResult> {
  const ipAllowed = await deps.store.bumpRate(
    rateBucket("manage-link-ip", ip),
    MANAGE_IP_LIMIT,
    HOUR_MS,
    deps.now.getTime(),
  );
  if (!ipAllowed) return { status: 429, code: "limited" };
  const parsed = parseEmailBody(raw);
  if (!parsed.ok) return { status: 400, code: "invalid" };
  const emailAllowed = await deps.store.bumpRate(
    rateBucket("manage-link-email", parsed.email),
    MANAGE_EMAIL_LIMIT,
    HOUR_MS,
    deps.now.getTime(),
  );
  if (!emailAllowed) return { status: 429, code: "limited" };

  const rows = await deps.store.listByEmail(parsed.email);
  if (rows.length === 0) return { status: 200, code: "sent" };
  const anchor = rows.find((row) => row.status === "active") ?? rows[0];
  if (!anchor) return { status: 200, code: "sent" };
  const idempotencyKey = createHash("sha256")
    .update(`manage|${anchor.id}|${hourStamp(deps.now)}`)
    .digest("hex");
  try {
    if (!(await takeEmailSlot(deps.store, deps.now))) {
      return { status: 429, code: "busy" };
    }
  } catch {
    return { status: 503, code: "later" };
  }
  try {
    await deps.mailer.send(
      manageLinkMail({
        to: anchor.email,
        manageUrl: manageLink(deps.siteUrl, manageTokenFor(anchor.id, deps)),
        unsubscribes: rows.map((row) => {
          const links = unsubscribeLinks(deps.siteUrl, unsubTokenFor(row.id, deps));
          return { label: describeFollow(row), url: links.pageUrl, listUnsubscribeUrl: links.apiUrl };
        }),
        postalAddress: deps.postalAddress,
        idempotencyKey,
      }),
    );
  } catch {
    return { status: 503, code: "mail" };
  }
  return { status: 200, code: "sent" };
}

export async function changeAlerts(raw: unknown, ip: string, deps: AlertDeps): Promise<ActionResult> {
  try {
    return await changeAlertsInner(raw, ip, deps);
  } catch {
    return { status: 503, code: "later" };
  }
}

async function changeAlertsInner(raw: unknown, ip: string, deps: AlertDeps): Promise<ActionResult> {
  const ipAllowed = await deps.store.bumpRate(
    rateBucket("manage-ip", ip),
    MANAGE_IP_LIMIT,
    HOUR_MS,
    deps.now.getTime(),
  );
  if (!ipAllowed) return { status: 429, code: "limited" };
  const parsed = parseManageBody(raw);
  if (!parsed.ok) return { status: 400, code: parsed.error.startsWith("You can follow") ? "cap" : "invalid" };
  const token = readAlertToken(parsed.value.token, deps.secret, "manage", deps.now);
  if (!token) return { status: 400, code: "invalid" };
  const anchor = await deps.store.getById(token.sid);
  if (!anchor) return { status: 400, code: "invalid" };
  const rows = await deps.store.listByEmail(anchor.email);

  if (parsed.value.action === "confirm") {
    let changed = 0;
    for (const row of rows) {
      if (row.status === "active") continue;
      row.status = "active";
      row.confirmedAt = deps.now.toISOString();
      await deps.store.save(row);
      changed += 1;
    }
    return { status: 200, code: changed > 0 ? "confirmed" : "already", token: parsed.value.token };
  }

  if (parsed.value.action === "remove") {
    const target = rows.find((row) => row.id === parsed.value.id);
    if (!target || !parsed.value.id) return { status: 400, code: "invalid" };
    await deps.store.remove(target.id);
    const rest = rows.filter((row) => row.id !== target.id);
    const next = rest[0] ? manageTokenFor(rest[0].id, deps) : parsed.value.token;
    return { status: 200, code: "removed", token: next };
  }

  if (parsed.value.action === "unsubscribe" || parsed.value.action === "delete") {
    await deps.store.removeAllForEmail(anchor.email);
    return { status: 200, code: parsed.value.action === "delete" ? "deleted" : "unsubscribed", token: parsed.value.token };
  }

  const byKey = new Map(rows.map((row) => [`${row.followKind}:${row.followKey}`, row]));
  const toCreate = parsed.value.follows.filter((follow) => !byKey.has(`${follow.followKind}:${follow.followKey}`));
  if (rows.length + toCreate.length > MAX_FOLLOWS_PER_EMAIL) return { status: 400, code: "cap", token: parsed.value.token };
  for (const follow of parsed.value.follows) {
    const found = byKey.get(`${follow.followKind}:${follow.followKey}`);
    if (found) {
      if (found.status !== "active") {
        found.status = "active";
        found.confirmedAt = deps.now.toISOString();
        if (!found.disclaimerAcceptedAt) {
          found.disclaimerAcceptedAt = deps.now.toISOString();
          found.disclaimerVersion = DISCLAIMER_VERSION;
        }
        await deps.store.save(found);
      }
      continue;
    }
    await deps.store.insertPending(blankSubscription(anchor.email, follow, deps.now, "active"));
  }
  return { status: 200, code: "updated", token: parsed.value.token };
}
