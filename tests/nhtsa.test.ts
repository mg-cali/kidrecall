import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { formatLong } from "@/lib/dates";
import {
  groupChildSeatRows,
  isChildSeatRow,
  normalizeNhtsaCampaign,
  parseFlatLine,
  type NhtsaApiResult,
} from "@/lib/sources/nhtsa";
import { stripHtml } from "@/lib/text";

const excerpt = readFileSync("tests/fixtures/nhtsa-flat-excerpt.txt", "latin1");
const api = JSON.parse(readFileSync("tests/fixtures/nhtsa-campaign-24C001000.json", "utf8")) as {
  results: NhtsaApiResult[];
};

describe("NHTSA bulk file", () => {
  const rows = excerpt.split("\n").map(parseFlatLine).filter((row) => row != null);
  const seats = groupChildSeatRows(rows);

  it("parses the verified columns and keeps only type C child seats", () => {
    expect(rows.some((row) => row.campaignNumber === "10V504000")).toBe(true);
    expect(rows.find((row) => row.campaignNumber === "10V504000")?.recallTypeCode).toBe("V");
    expect(isChildSeatRow(rows.find((row) => row.campaignNumber === "10V504000")!)).toBe(false);
    expect([...seats.keys()].sort()).toEqual(["24C001000", "26C001000", "26C002000"]);
  });

  it("keeps a type C label campaign even when the component says equipment", () => {
    const row = rows.find((item) => item.campaignNumber === "26C002000");
    expect(row?.component.startsWith("EQUIPMENT")).toBe(true);
    expect(isChildSeatRow(row!)).toBe(true);
  });

  it("agrees with the campaign lookup on November 19, 2024", () => {
    const normalized = normalizeNhtsaCampaign(seats.get("24C001000")!, api.results);
    expect(normalized.status).toBe("ok");
    if (normalized.status !== "ok") return;
    expect(normalized.record.recallDate).toBe("2024-11-19");
    expect(formatLong(normalized.record.recallDate)).toBe("November 19, 2024");
    expect(normalized.record.category).toBe("car-seats");
    expect(normalized.record.severity).toBe("high");
    expect(normalized.record.displayBrand).toBe("Britax");
    expect(normalized.record.officialUrl).toBe("https://www.nhtsa.gov/recalls?nhtsaId=24C001000");
  });

  it("strips HTML from older note fields", () => {
    const cleaned = stripHtml('Go to <A HREF=HTTP://WWW.SAFERCAR.GOV>HTTP://WWW.SAFERCAR.GOV</A>.');
    expect(cleaned).not.toContain("<");
    expect(cleaned.toLowerCase()).toContain("safercar.gov");
  });

  it("keeps the campaign-lookup date when the bulk file names a different day", () => {
    const result = normalizeNhtsaCampaign(seats.get("24C001000")!, [
      { ...api.results[0], ReportReceivedDate: "03/04/2026" },
    ]);
    expect(result.status).toBe("ok");
    if (result.status !== "ok") return;
    expect(result.record.recallDate).toBe("2026-04-03");
    expect(formatLong(result.record.recallDate)).toBe("April 3, 2026");
    expect(result.record.alternateRecallDate).toBe("2024-11-19");
  });
});
