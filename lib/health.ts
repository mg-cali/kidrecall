export interface HealthInput {
  published: number;
  previousPublished: number | null;
  missingFieldCount: number;
  cpscFetched: number;
  nhtsaCampaigns: number;
  dateConflicts: number;
  nhtsaCampaignsCompared?: number;
  /** When true, this run did not refresh NHTSA, so a zero campaign count is expected. */
  skipNhtsa?: boolean;
  /** When true, this run did not refresh CPSC, so a zero fetch count is expected. */
  skipCpsc?: boolean;
}

export interface HealthReport {
  ok: boolean;
  reasons: string[];
}

/** Fail on an empty import, a drop of more than 20%, missing fields, or date conflicts. */
export function evaluateHealth(input: HealthInput): HealthReport {
  const reasons: string[] = [];
  if (!input.skipCpsc && input.cpscFetched === 0) reasons.push("CPSC returned zero records");
  if (!input.skipNhtsa && input.nhtsaCampaigns === 0) reasons.push("NHTSA child-seat file returned zero campaigns");
  if (input.published === 0) reasons.push("zero published recalls");
  if (input.missingFieldCount > 0) {
    reasons.push(`${input.missingFieldCount} published recalls are missing required fields`);
  }
  if (input.nhtsaCampaigns > 0 && input.dateConflicts / input.nhtsaCampaigns > 0.05) {
    reasons.push(
      `${input.dateConflicts} of ${input.nhtsaCampaigns} NHTSA dates disagree between the bulk file and the campaign lookup`,
    );
  }
  if (input.previousPublished != null && input.previousPublished > 0) {
    const floor = input.previousPublished * 0.8;
    if (input.published < floor) {
      reasons.push(
        `published recalls dropped from ${input.previousPublished} to ${input.published} (more than 20%)`,
      );
    }
  }
  return { ok: reasons.length === 0, reasons };
}

export function missingFieldCount(
  records: Array<{
    isKidProduct: true | "review";
    title: string;
    recallDate: string;
    officialUrl: string;
    sourceRecallId: string;
    displayBrand: string;
  }>,
): number {
  return records.filter((record) => {
    if (record.isKidProduct !== true) return false;
    return (
      !record.title ||
      !/^\d{4}-\d{2}-\d{2}$/.test(record.recallDate) ||
      !record.officialUrl.startsWith("https://") ||
      !record.sourceRecallId ||
      !record.displayBrand
    );
  }).length;
}
