export type SourceId = "cpsc" | "nhtsa" | "cpsc-warning";
export type Severity = "high" | "medium";
export type CategorySlug =
  | "car-seats"
  | "strollers"
  | "cribs-sleep"
  | "toys"
  | "feeding"
  | "furniture-tip-over"
  | "other";
export type RemedyType = "refund" | "repair" | "replace" | "other";

export interface RecallProduct {
  name: string;
  model: string;
  type: string;
  units: string;
  partNumber: string;
}

/** A normalized kids' recall. Dates are calendar dates, YYYY-MM-DD, with no time zone. */
export interface RecallRecord {
  id: string;
  source: SourceId;
  sourceRecallId: string;
  title: string;
  shortTitle: string;
  recallDate: string;
  /** Set when the NHTSA bulk file names a different calendar day than the campaign lookup. */
  alternateRecallDate: string | null;
  lastPublishDate: string | null;
  officialUrl: string;
  products: RecallProduct[];
  description: string;
  brands: string[];
  displayBrand: string;
  brandSlug: string;
  upcs: string[];
  hazardText: string;
  remedyText: string;
  remedyType: RemedyType;
  injuriesText: string;
  contact: string;
  retailers: string[];
  images: string[];
  category: CategorySlug;
  isKidProduct: true | "review";
  kidReason: string;
  severity: Severity;
  /** Calendar date KidRecall first stored this recall. Set once. */
  firstSeenAt: string;
  /** Calendar date the normalized content last changed. */
  updatedAt: string;
  contentHash: string;
  /**
   * True when this recall is history, not news. Set on the first import and the
   * first time a source appears. Later new recalls from a source already in the
   * file are false, so those are the ones alert emails can mention.
   */
  backfill: boolean;
}

export interface RecallDatabase {
  schemaVersion: 1;
  checkedOn: string;
  lastCheckedLabel: string;
  initialBackfillOn: string | null;
  records: RecallRecord[];
}

export function isPublished(record: RecallRecord): boolean {
  return record.isKidProduct === true;
}

/** A CPSC product safety warning. There is no recall and no agreed remedy. */
export function isWarning(record: { source: SourceId }): boolean {
  return record.source === "cpsc-warning";
}
