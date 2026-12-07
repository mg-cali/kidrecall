import { describe, expect, it } from "vitest";
import { renderRefreshMarkdown, summarizeRefresh, type SummaryRecord } from "@/lib/refresh-summary";

function record(partial: Partial<SummaryRecord> & Pick<SummaryRecord, "id">): SummaryRecord {
  return {
    id: partial.id,
    source: partial.source ?? "cpsc",
    shortTitle: partial.shortTitle ?? partial.id,
    title: partial.title ?? partial.shortTitle ?? partial.id,
    recallDate: partial.recallDate ?? "2026-10-15",
    contentHash: partial.contentHash ?? `hash-${partial.id}`,
    isKidProduct: partial.isKidProduct ?? true,
    backfill: partial.backfill ?? false,
  };
}

describe("refresh summary", () => {
  it("treats a checkedOn-only difference as no change", () => {
    const records = [record({ id: "cpsc-1" })];
    const summary = summarizeRefresh(
      { checkedOn: "2026-10-16", lastCheckedLabel: "Oct 16", records },
      { checkedOn: "2026-10-18", lastCheckedLabel: "Oct 18", records },
      { status: "ok", notes: [], sourcesFailed: [] },
    );
    expect(summary.changed).toBe(false);
    expect(summary.added).toBe(0);
    expect(summary.updated).toBe(0);
    expect(summary.removed).toBe(0);
    expect(summary.alertEligible).toBe(0);
    expect(summary.headline).toBe("0 new recalls (0 published), 0 changed, 0 removed.");
  });

  it("counts an added published record and lists it", () => {
    const summary = summarizeRefresh(
      { records: [record({ id: "cpsc-1", shortTitle: "Old seat" })] },
      {
        records: [
          record({ id: "cpsc-1", shortTitle: "Old seat" }),
          record({ id: "cpsc-2", shortTitle: "New stroller", recallDate: "2026-10-17", backfill: false }),
        ],
      },
      null,
    );
    expect(summary.changed).toBe(true);
    expect(summary.added).toBe(1);
    expect(summary.newlyPublished).toBe(1);
    expect(summary.addedPublished).toBe(1);
    expect(summary.alertEligible).toBe(1);
    expect(summary.examples).toEqual([
      "- Added: New stroller (cpsc, 2026-10-17) → https://kidrecall.com/recall/cpsc-2",
    ]);
    expect(renderRefreshMarkdown(summary)).toContain(summary.examples[0]);
  });

  it("counts a content change as an update", () => {
    const summary = summarizeRefresh(
      { records: [record({ id: "cpsc-1", contentHash: "aaa", shortTitle: "Before" })] },
      { records: [record({ id: "cpsc-1", contentHash: "bbb", shortTitle: "After" })] },
      null,
    );
    expect(summary.changed).toBe(true);
    expect(summary.updated).toBe(1);
    expect(summary.added).toBe(0);
    expect(summary.removed).toBe(0);
    expect(summary.alertEligible).toBe(0);
    expect(summary.headline).toBe("0 new recalls (0 published), 1 changed, 0 removed.");
  });

  it("lists a recall that is no longer published", () => {
    const summary = summarizeRefresh(
      {
        records: [
          record({ id: "cpsc-9", title: "Crib that was public", contentHash: "old" }),
          record({ id: "cpsc-8", title: "Seat that was removed" }),
        ],
      },
      {
        records: [
          record({
            id: "cpsc-9",
            title: "Crib that was public",
            contentHash: "new",
            isKidProduct: "review",
          }),
        ],
      },
      null,
    );
    expect(summary.changed).toBe(true);
    expect(summary.removed).toBe(1);
    expect(summary.newlyUnpublished).toBe(2);
    expect(summary.unpublished).toEqual([
      { id: "cpsc-8", title: "Seat that was removed" },
      { id: "cpsc-9", title: "Crib that was public" },
    ]);
    expect(renderRefreshMarkdown(summary)).toContain("- cpsc-9: Crib that was public");
  });

  it("shows a new source in the published totals", () => {
    const summary = summarizeRefresh(
      { records: [record({ id: "cpsc-1", source: "cpsc" })] },
      {
        records: [
          record({ id: "cpsc-1", source: "cpsc" }),
          record({ id: "fda-1", source: "fda" }),
          record({ id: "fda-2", source: "fda" }),
        ],
      },
      null,
    );
    expect(summary.publishedBySource).toEqual([
      { source: "cpsc", before: 1, after: 1 },
      { source: "fda", before: 0, after: 2 },
    ]);
  });

  it("counts only new published non-historical recalls as alert eligible", () => {
    const summary = summarizeRefresh(
      { records: [record({ id: "already", backfill: false })] },
      {
        records: [
          record({ id: "already", backfill: false }),
          record({ id: "news", backfill: false }),
          record({ id: "history", backfill: true }),
          record({ id: "hidden", backfill: false, isKidProduct: "review" }),
        ],
      },
      { status: "warn", notes: ["cpsc failed and its existing records were left unchanged: timeout"], sourcesFailed: ["cpsc"] },
    );
    expect(summary.alertEligible).toBe(1);
    expect(summary.added).toBe(3);
    expect(summary.addedPublished).toBe(2);
    expect(summary.sourcesFailed).toEqual(["cpsc"]);
    expect(summary.status).toBe("warn");
    expect(renderRefreshMarkdown(summary)).toContain("These sources could not be downloaded");
    expect(renderRefreshMarkdown(summary)).toContain("timeout");
  });
});
