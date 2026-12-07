import { createHash } from "node:crypto";
import type { RecallRecord } from "@/lib/types";

const HASH_KEYS = [
  "id",
  "source",
  "sourceRecallId",
  "title",
  "shortTitle",
  "recallDate",
  "alternateRecallDate",
  "lastPublishDate",
  "officialUrl",
  "products",
  "description",
  "brands",
  "displayBrand",
  "brandSlug",
  "upcs",
  "hazardText",
  "remedyText",
  "remedyType",
  "injuriesText",
  "contact",
  "retailers",
  "images",
  "category",
  "isKidProduct",
  "kidReason",
  "severity",
] as const satisfies readonly (keyof RecallRecord)[];

export function contentHash(record: Omit<RecallRecord, "contentHash" | "firstSeenAt" | "updatedAt" | "backfill">): string {
  const payload: Record<string, unknown> = {};
  for (const key of HASH_KEYS) payload[key] = record[key];
  return createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}

export interface MergeOptions {
  today: string;
  /** True only when the store does not exist yet. */
  initialImport: boolean;
}

export interface MergeResult {
  records: RecallRecord[];
  added: number;
  unchanged: number;
  updated: number;
}

/**
 * Dedupe on (source, recall number). firstSeenAt is set once and never changed.
 * A second run with the same content is a no-op.
 *
 * A new record is history (backfill true) on the first import, and also when
 * this source has no rows in the existing file yet. That covers a brand-new
 * source such as "fda" or "cpsc-warning" without a special case per source.
 * A source that already has rows keeps today's behavior: new recalls are news
 * (backfill false). Updates never change firstSeenAt or backfill.
 */
export function mergeRecalls(
  existing: RecallRecord[],
  incoming: Array<Omit<RecallRecord, "contentHash" | "firstSeenAt" | "updatedAt" | "backfill">>,
  options: MergeOptions,
): MergeResult {
  const byKey = new Map<string, RecallRecord>();
  const sourcesPresent = new Set<string>();
  for (const record of existing) {
    byKey.set(`${record.source}:${record.sourceRecallId}`, record);
    sourcesPresent.add(record.source);
  }

  let added = 0;
  let unchanged = 0;
  let updated = 0;

  for (const draft of incoming) {
    const key = `${draft.source}:${draft.sourceRecallId}`;
    const hash = contentHash(draft);
    const previous = byKey.get(key);
    if (!previous) {
      added += 1;
      byKey.set(key, {
        ...draft,
        contentHash: hash,
        firstSeenAt: options.today,
        updatedAt: options.today,
        backfill: options.initialImport || !sourcesPresent.has(draft.source),
      });
      continue;
    }
    if (previous.contentHash === hash) {
      unchanged += 1;
      continue;
    }
    updated += 1;
    byKey.set(key, {
      ...draft,
      contentHash: hash,
      firstSeenAt: previous.firstSeenAt,
      updatedAt: options.today,
      backfill: previous.backfill,
    });
  }

  const records = [...byKey.values()].sort(compareRecalls);
  return { records, added, unchanged, updated };
}

export function compareRecalls(a: RecallRecord, b: RecallRecord): number {
  if (a.recallDate !== b.recallDate) return a.recallDate < b.recallDate ? 1 : -1;
  return a.id < b.id ? 1 : a.id > b.id ? -1 : 0;
}
