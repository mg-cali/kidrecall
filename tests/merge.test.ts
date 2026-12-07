import { describe, expect, it } from "vitest";
import { mergeRecalls } from "@/lib/merge";
import { matchesQuery, type SearchQuery } from "@/lib/recalls";
import { normalizeSearch } from "@/lib/text";
import { evaluateHealth } from "@/lib/health";
import type { RecallRecord } from "@/lib/types";

const emptyQuery = (q: string): SearchQuery => ({
  q,
  severities: [],
  categories: [],
  sources: [],
  year: "",
  sort: "newest",
  page: 1,
});

function draft(
  id: string,
  title: string,
  source: RecallRecord["source"] = "cpsc",
): Omit<RecallRecord, "contentHash" | "firstSeenAt" | "updatedAt" | "backfill"> {
  return {
    id,
    source,
    sourceRecallId: id,
    title,
    shortTitle: title,
    recallDate: "2026-10-15",
    alternateRecallDate: null,
    lastPublishDate: "2026-10-15",
    officialUrl: "https://www.cpsc.gov/Recalls/example",
    products: [{ name: "SnugRide Turn & Slide", model: "SnugRide", type: "car seat", units: "About 10", partNumber: "" }],
    description: "Graco SnugRide infant car seat",
    brands: ["Graco"],
    displayBrand: "Graco",
    brandSlug: "graco",
    upcs: [],
    hazardText: "Fall hazard",
    remedyText: "Consumers should stop using the seat.",
    remedyType: "refund",
    injuriesText: "None reported.",
    contact: "Call the company.",
    retailers: [],
    images: [],
    category: "car-seats",
    isKidProduct: true,
    kidReason: "keyword:car seat",
    severity: "high",
  };
}

describe("dedupe", () => {
  it("sets firstSeenAt once and changes nothing on a second import", () => {
    const first = mergeRecalls([], [draft("27027", "Papablic sleeper")], {
      today: "2026-10-16",
      initialImport: true,
    });
    expect(first.added).toBe(1);
    expect(first.records[0].firstSeenAt).toBe("2026-10-16");
    expect(first.records[0].backfill).toBe(true);

    const second = mergeRecalls(first.records, [draft("27027", "Papablic sleeper")], {
      today: "2026-11-01",
      initialImport: false,
    });
    expect(second.added).toBe(0);
    expect(second.updated).toBe(0);
    expect(second.unchanged).toBe(1);
    expect(second.records).toHaveLength(1);
    expect(second.records[0].firstSeenAt).toBe("2026-10-16");
    expect(second.records[0].backfill).toBe(true);
  });

  it("keeps firstSeenAt when the content changes and does not mark a later recall as backfill", () => {
    const first = mergeRecalls([], [draft("1", "Old title")], { today: "2026-10-16", initialImport: true });
    const changed = draft("1", "New title");
    const extra = draft("2", "Another");
    const second = mergeRecalls(first.records, [changed, extra], { today: "2026-12-01", initialImport: false });
    const updated = second.records.find((record) => record.sourceRecallId === "1");
    const added = second.records.find((record) => record.sourceRecallId === "2");
    expect(updated?.firstSeenAt).toBe("2026-10-16");
    expect(updated?.updatedAt).toBe("2026-12-01");
    expect(updated?.title).toBe("New title");
    expect(added?.firstSeenAt).toBe("2026-12-01");
    expect(added?.backfill).toBe(false);
  });

  it("marks a new record from an existing source as news", () => {
    const existing = mergeRecalls([], [draft("1", "Already stored")], {
      today: "2026-10-01",
      initialImport: true,
    });
    const next = mergeRecalls(existing.records, [draft("1", "Already stored"), draft("2", "Brand new")], {
      today: "2026-10-18",
      initialImport: false,
    });
    const added = next.records.find((record) => record.sourceRecallId === "2");
    expect(added?.backfill).toBe(false);
    expect(added?.firstSeenAt).toBe("2026-10-18");
  });

  it("marks every record from a brand-new source as history", () => {
    const existing = mergeRecalls([], [draft("1", "CPSC row")], {
      today: "2026-10-01",
      initialImport: true,
    });
    const fda = "fda" as RecallRecord["source"];
    const warning = "cpsc-warning" as RecallRecord["source"];
    const next = mergeRecalls(
      existing.records,
      [
        draft("fda-1", "Infant formula", fda),
        draft("fda-2", "Baby food", fda),
        draft("warn-1", "Stop using this crib", warning),
      ],
      { today: "2026-10-18", initialImport: false },
    );
    const fresh = next.records.filter((record) => record.source === fda || record.source === warning);
    expect(fresh).toHaveLength(3);
    expect(fresh.every((record) => record.backfill)).toBe(true);
  });

  it("never changes firstSeenAt or an existing backfill value on update", () => {
    const seeded = mergeRecalls([], [draft("1", "Old title")], {
      today: "2026-10-01",
      initialImport: true,
    });
    const withNews = mergeRecalls(seeded.records, [draft("1", "Old title"), draft("2", "News")], {
      today: "2026-10-02",
      initialImport: false,
    });
    const updated = mergeRecalls(
      withNews.records,
      [draft("1", "Old title revised"), draft("2", "News revised")],
      { today: "2026-10-03", initialImport: false },
    );
    const historical = updated.records.find((record) => record.sourceRecallId === "1");
    const news = updated.records.find((record) => record.sourceRecallId === "2");
    expect(historical?.firstSeenAt).toBe("2026-10-01");
    expect(historical?.backfill).toBe(true);
    expect(historical?.updatedAt).toBe("2026-10-03");
    expect(news?.firstSeenAt).toBe("2026-10-02");
    expect(news?.backfill).toBe(false);
    expect(news?.updatedAt).toBe("2026-10-03");
  });
});

describe("search normalization", () => {
  it("treats snug ride and SnugRide as the same search", () => {
    expect(normalizeSearch("snug ride")).toBe("snugride");
    expect(normalizeSearch("SnugRide")).toBe(normalizeSearch("snug ride"));
    const record = {
      ...draft("1", "Graco recalls SnugRide"),
      contentHash: "x",
      firstSeenAt: "2026-10-16",
      updatedAt: "2026-10-16",
      backfill: true,
    };
    expect(matchesQuery(record, emptyQuery("snug ride"))).toBe(true);
    expect(matchesQuery(record, emptyQuery("stroller"))).toBe(false);
  });
});

describe("health checks", () => {
  const base = {
    published: 120,
    previousPublished: 100,
    missingFieldCount: 0,
    cpscFetched: 10,
    nhtsaCampaigns: 5,
    dateConflicts: 0,
  };

  it("fails on zero records, missing fields, conflicts, and a drop over 20%", () => {
    expect(evaluateHealth({ ...base, published: 0 }).ok).toBe(false);
    expect(evaluateHealth({ ...base, cpscFetched: 0 }).ok).toBe(false);
    expect(evaluateHealth({ ...base, missingFieldCount: 2 }).ok).toBe(false);
    expect(evaluateHealth({ ...base, dateConflicts: 1 }).ok).toBe(false);
    expect(evaluateHealth({ ...base, nhtsaCampaigns: 69, dateConflicts: 1 }).ok).toBe(true);
    expect(evaluateHealth({ ...base, previousPublished: 100, published: 79 }).ok).toBe(false);
  });

  it("passes a first import and a small change", () => {
    expect(evaluateHealth({ ...base, previousPublished: null }).ok).toBe(true);
    expect(evaluateHealth({ ...base, previousPublished: 100, published: 90 }).ok).toBe(true);
  });

  it("allows a zero count when that source was skipped", () => {
    expect(evaluateHealth({ ...base, cpscFetched: 0, skipCpsc: true }).ok).toBe(true);
    expect(evaluateHealth({ ...base, nhtsaCampaigns: 0, skipNhtsa: true }).ok).toBe(true);
    expect(evaluateHealth({ ...base, cpscFetched: 0 }).ok).toBe(false);
    expect(evaluateHealth({ ...base, nhtsaCampaigns: 0 }).ok).toBe(false);
  });
});
