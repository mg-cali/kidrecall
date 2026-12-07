import { createHash } from "node:crypto";
import { digestMail } from "@/lib/alerts/email-template";
import type { MailMessage } from "@/lib/alerts/email-template";
import { logAlert } from "@/lib/alerts/log";
import { describeFollow, matchStrength, recallMatches } from "@/lib/alerts/match";
import type { AlertStore, Subscription } from "@/lib/alerts/store";
import { manageExpiry, signAlertToken, unsubscribeExpiry } from "@/lib/alerts/tokens";
import { manageLink, unsubscribeApiLink, unsubscribePageLink } from "@/lib/alerts/actions";
import { formatLong } from "@/lib/dates";
import { isOfficialHttpUrl } from "@/lib/text";
import { isPublished, isWarning, type RecallRecord } from "@/lib/types";

export interface JobDeps {
  store: AlertStore;
  mailer: { send(message: MailMessage): Promise<void> };
  recalls: RecallRecord[];
  now: Date;
  secret: string;
  siteUrl: string;
  postalAddress: string | null;
}

export interface JobResult {
  baselined: boolean;
  digests: number;
  matches: number;
}

function digestKey(subscriptionIds: string[], recallIds: string[]): string {
  const payload = `${[...subscriptionIds].sort().join(",")}|${[...recallIds].sort().join(",")}`;
  return createHash("sha256").update(payload).digest("hex");
}

/**
 * Daily digest. The first run records every current recall and sends nothing,
 * so the historical import is not mailed. Later runs mail recalls that were
 * not in that set. Each subscriber gets one email. A delivery row is unique
 * per subscription and recall, and it is marked sent only after the provider
 * accepts it. The same idempotency key is reused if a run has to retry.
 */
export async function runAlertJob(deps: JobDeps): Promise<JobResult> {
  const published = deps.recalls.filter(isPublished);
  const stamp = deps.now.toISOString();
  if (!(await deps.store.hasBaseline())) {
    await deps.store.markSeen(published.map((record) => record.id));
    await deps.store.setBaseline(stamp);
    logAlert("baseline", { recalls: published.length });
    return { baselined: true, digests: 0, matches: 0 };
  }

  const seen = await deps.store.seenIds();
  const fresh = published.filter((record) => !seen.has(record.id) && !record.backfill);
  const silenced = published.filter((record) => !seen.has(record.id) && record.backfill);
  const active = await deps.store.listActive();

  const pairs: Array<{ subscriptionId: string; recallId: string }> = [];
  for (const sub of active) {
    for (const record of fresh) {
      if (recallMatches(record, sub)) pairs.push({ subscriptionId: sub.id, recallId: record.id });
    }
  }
  await deps.store.ensureDeliveries(pairs);

  const unsent = await deps.store.unsent();
  const activeById = new Map(active.map((sub) => [sub.id, sub]));
  const byEmail = new Map<string, { subs: Map<string, Subscription>; deliveryIds: string[]; recallIds: Set<string> }>();
  const orphanDeliveryIds: string[] = [];

  for (const row of unsent) {
    const sub = activeById.get(row.subscriptionId);
    if (!sub) {
      orphanDeliveryIds.push(row.id);
      continue;
    }
    const group = byEmail.get(sub.email) ?? {
      subs: new Map<string, Subscription>(),
      deliveryIds: [] as string[],
      recallIds: new Set<string>(),
    };
    group.subs.set(sub.id, sub);
    group.deliveryIds.push(row.id);
    group.recallIds.add(row.recallId);
    byEmail.set(sub.email, group);
  }
  if (orphanDeliveryIds.length > 0) await deps.store.markSent(orphanDeliveryIds, stamp);

  const recallById = new Map(published.map((record) => [record.id, record]));
  let digests = 0;
  let matches = 0;

  for (const group of byEmail.values()) {
    const subs = [...group.subs.values()];
    const records = [...group.recallIds]
      .map((id) => recallById.get(id))
      .filter((record): record is RecallRecord => Boolean(record));
    const missingIds = [...group.recallIds].filter((id) => !recallById.has(id));
    if (missingIds.length > 0) {
      const drop = unsent
        .filter((row) => group.deliveryIds.includes(row.id) && missingIds.includes(row.recallId))
        .map((row) => row.id);
      await deps.store.markSent(drop, stamp);
    }
    if (records.length === 0) continue;
    const follows = subs.map((sub) => {
      const token = signAlertToken(
        { purpose: "unsubscribe", sid: sub.id, exp: unsubscribeExpiry(deps.now) },
        deps.secret,
      );
      return {
        label: describeFollow(sub),
        unsubscribeUrl: unsubscribePageLink(deps.siteUrl, token),
        listUnsubscribeUrl: unsubscribeApiLink(deps.siteUrl, token),
      };
    });
    const recallIds = records.map((record) => record.id);
    const anchor = subs[0];
    if (!anchor) continue;
    try {
      await deps.mailer.send(
        digestMail({
          to: anchor.email,
          follows,
          recalls: records.map((record) => {
            const strengths = subs.map((sub) => matchStrength(record, sub)).filter((item) => item !== null);
            const matchNote = strengths.includes("model") ? "model" : "possible";
            return {
              title: record.title,
              dateLabel: formatLong(record.recallDate),
              recallUrl: `${deps.siteUrl}/recall/${record.id}`,
              officialUrl: isOfficialHttpUrl(record.officialUrl) ? record.officialUrl : null,
              severityLabel: record.severity === "high" ? "High" : "Medium",
              matchNote,
              warning: isWarning(record),
            };
          }),
          manageUrl: manageLink(
            deps.siteUrl,
            signAlertToken({ purpose: "manage", sid: anchor.id, exp: manageExpiry(deps.now) }, deps.secret),
          ),
          postalAddress: deps.postalAddress,
          idempotencyKey: digestKey(subs.map((sub) => sub.id), recallIds),
        }),
      );
      const sentIds = unsent
        .filter((row) => group.deliveryIds.includes(row.id) && recallIds.includes(row.recallId))
        .map((row) => row.id);
      await deps.store.markSent(sentIds, stamp);
      digests += 1;
      matches += records.length;
    } catch {
      logAlert("digest_failed", { subscriptions: subs.length, recalls: records.length });
    }
  }

  await deps.store.markSeen([...fresh, ...silenced].map((record) => record.id));
  await deps.store.noteRun(stamp);
  return { baselined: false, digests, matches };
}
