import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { digestMail } from "@/lib/alerts/email-template";
import { dateOnlyFromLongMonth } from "@/lib/dates";
import { mergeRecalls } from "@/lib/merge";
import { parseSearchQuery } from "@/lib/recalls";
import { isCpscHttpsUrl, normalizeCpscWarning, parseWarningList, parseWarningPage } from "@/lib/sources/cpsc-warnings";
import type { RecallRecord } from "@/lib/types";

const listHtml = readFileSync("tests/fixtures/cpsc-warning-list.html", "utf8");
const pageHtml = readFileSync("tests/fixtures/cpsc-warning-page.html", "utf8");
const pageUrl =
  "https://www.cpsc.gov/Warnings/2027/CPSC-Warns-Consumers-to-Stop-Using-bbluv-High-Chairs-Immediately-Due-to-Risk-of-Serious-Injury-or-Death-from-Entrapmentand-Fall-Hazards-Violate-Mandatory-Standard-for-High-Chairs";

function cpscDraft(id: string): Omit<RecallRecord, "contentHash" | "firstSeenAt" | "updatedAt" | "backfill"> {
  return {
    id,
    source: "cpsc",
    sourceRecallId: id,
    title: "Example crib",
    shortTitle: "Example crib",
    recallDate: "2026-10-01",
    alternateRecallDate: null,
    lastPublishDate: null,
    officialUrl: "https://www.cpsc.gov/Recalls/example",
    products: [{ name: "Example crib", model: "", type: "crib", units: "", partNumber: "" }],
    description: "A crib.",
    brands: ["Example"],
    displayBrand: "Example",
    brandSlug: "example",
    upcs: [],
    hazardText: "Entrapment.",
    remedyText: "Refund.",
    remedyType: "refund",
    injuriesText: "None reported.",
    contact: "Call.",
    retailers: [],
    images: [],
    category: "cribs-sleep",
    isKidProduct: true,
    kidReason: "keyword:crib",
    severity: "high",
  };
}

describe("CPSC warning HTML", () => {
  it("reads the warning list and ignores the rest of the page", () => {
    const items = parseWarningList(listHtml);
    expect(items.length).toBeGreaterThanOrEqual(1);
    expect(items[0]?.listDate).toBe("2026-10-15");
    expect(items[0]?.url).toBe(
      "https://www.cpsc.gov/Warnings/2027/CPSC-Warns-Consumers-to-Stop-Using-Henan-Senka-Dressers-Immediately-Due-to-Risk-of-Serious-Injury-or-Death-from-Tip-Over-and-Entrapment-Violate-Mandatory-Standard-for-Clothing-Storage-Units",
    );
    expect(items[0]?.title).toContain("Henan Senka Dressers");
    expect(items.every((item) => item.url.startsWith("https://www.cpsc.gov/Warnings/"))).toBe(true);
  });

  it("reads every labeled field and keeps the warning date as a calendar day", () => {
    expect(dateOnlyFromLongMonth("March 05, 2026")).toBe("2026-03-05");
    const parsed = parseWarningPage(pageHtml, pageUrl);
    expect(parsed.title).toContain("High Chairs");
    expect(parsed.productName).toContain("High Chair");
    expect(parsed.hazard.toLowerCase()).toContain("high chair");
    expect(parsed.consumerAction.toLowerCase()).toContain("stop using");
    expect(parsed.warningDate).toBe("2026-10-15");
    expect(parsed.description.toLowerCase()).toContain("high chair");
    expect(parsed.units).toBe("");
    expect(parsed.incidents).toContain("None reported");
    expect(parsed.soldAt.toLowerCase()).toContain("third-party");
    expect(parsed.manufacturedIn).toBe("China");
    expect(parsed.warningNumber).toBe("27-031");
    expect(parsed.images.length).toBeGreaterThan(0);
    expect(parsed.images.every((url) => url.startsWith("https://www.cpsc.gov/s3fs-public/"))).toBe(true);
    expect(parsed.images.some((url) => url.includes("/styles/recall_thumb/"))).toBe(false);
  });

  it("normalizes a kids warning as a warning, not a recall remedy", () => {
    const draft = normalizeCpscWarning(parseWarningPage(pageHtml, pageUrl));
    expect(draft?.id).toBe("cpsc-warning-27-031");
    expect(draft?.source).toBe("cpsc-warning");
    expect(draft?.sourceRecallId).toBe("27-031");
    expect(draft?.isKidProduct).toBe(true);
    expect(draft?.kidReason).toContain("high chair");
    expect(draft?.remedyType).toBe("other");
    expect(draft?.officialUrl).toBe(pageUrl);
    expect(draft?.displayBrand).toBe("bblüv");
    expect(draft?.brandSlug).toBe("bbluv");
  });

  it("returns null when the same page is about an air fryer", () => {
    const swapped = pageHtml
      .replace(/high chairs?/gi, "air fryers")
      .replace(/children'?s?/gi, "adults")
      .replace(/\bchild\b/gi, "adult")
      .replace(/\binfants?\b/gi, "countertop")
      .replace(/\bbab(?:y|ies)\b/gi, "kitchen")
      .replace(/\bcribs?\b/gi, "cabinet")
      .replace(/\bdressers?\b/gi, "cabinet")
      .replace(/\btoys?\b/gi, "appliance")
      .replace(/tip-over/gi, "overheating")
      .replace(/clothing storage/gi, "kitchen storage")
      .replace(/\btoddlers?\b/gi, "counter");
    expect(normalizeCpscWarning(parseWarningPage(swapped, pageUrl))).toBeNull();
  });

  it("marks the first cpsc-warning import as history", () => {
    const draft = normalizeCpscWarning(parseWarningPage(pageHtml, pageUrl));
    expect(draft).toBeTruthy();
    const existing = mergeRecalls([], [cpscDraft("cpsc-1")], { today: "2026-10-01", initialImport: true });
    const next = mergeRecalls(existing.records, [draft!], { today: "2026-10-18", initialImport: false });
    const warning = next.records.find((record) => record.source === "cpsc-warning");
    expect(warning?.backfill).toBe(true);
    expect(warning?.firstSeenAt).toBe("2026-10-18");
  });

  it("accepts cpsc-warning in search and labels it in alert email", () => {
    expect(parseSearchQuery({ source: "cpsc-warning" }).sources).toEqual(["cpsc-warning"]);
    const message = digestMail({
      to: "parent@example.com",
      follows: [
        {
          label: "Feeding",
          unsubscribeUrl: "https://kidrecall.com/alerts/unsubscribe?token=abc.def",
          listUnsubscribeUrl: "https://kidrecall.com/api/alerts/unsubscribe?token=abc.def",
        },
      ],
      recalls: [
        {
          title: "bbluv high chairs",
          dateLabel: "October 15, 2026",
          recallUrl: "https://kidrecall.com/recall/cpsc-warning-27-031",
          officialUrl: pageUrl,
          severityLabel: "High",
          matchNote: "possible",
          warning: true,
        },
      ],
      manageUrl: "https://kidrecall.com/alerts/manage?token=abc.def",
      postalAddress: null,
      idempotencyKey: "digest-key",
    });
    expect(message.text).toContain("CPSC warning (no recall)");
    expect(message.text).toContain(pageUrl);
    expect(message.html).toContain("Official CPSC warning");
    expect(message.html).not.toMatch(/amazon|affiliate/i);
  });
});

describe("configured warning URLs", () => {
  it("keeps https cpsc.gov hosts and drops every other URL", () => {
    expect(isCpscHttpsUrl("https://www.cpsc.gov/Warnings/2027/example")).toBe(true);
    expect(isCpscHttpsUrl("https://cpsc.gov/Warnings/2027/example")).toBe(true);
    expect(isCpscHttpsUrl("https://WWW.CPSC.GOV/Warnings/example")).toBe(true);
    expect(isCpscHttpsUrl("http://www.cpsc.gov/Warnings/example")).toBe(false);
    expect(isCpscHttpsUrl("https://www.cpsc.gov.evil.example/Warnings/example")).toBe(false);
    expect(isCpscHttpsUrl("https://user:pass@www.cpsc.gov/Warnings/example")).toBe(false);
    expect(isCpscHttpsUrl("https://example.com/Warnings/example")).toBe(false);
    expect(isCpscHttpsUrl("/Warnings/example")).toBe(false);
  });
});
