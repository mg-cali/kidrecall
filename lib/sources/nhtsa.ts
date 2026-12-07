/**
 * NHTSA FLAT_RCL_POST_2010.txt — layout checked against the live zip on Oct 16, 2026.
 *
 * The file is tab-delimited, has no header row, and has 29 columns.
 * One row is one make/model. A campaign repeats the summary on every row.
 *
 * Child seats are record type `C` (column 10). Campaign numbers look like
 * `24C001000` (year, C, sequence). Type `V` rows whose component says
 * "CHILD SEAT:VEHICLE LATCH ANCHOR" are recalls of the vehicle anchor,
 * not the car seat, so they are left out.
 *
 * Dates in this file are YYYYMMDD. The campaign API's ReportReceivedDate
 * is a different encoding of the same calendar day: DD/MM/YYYY.
 *
 *  0 record id
 *  1 campaign number
 *  2 make
 *  3 model
 *  4 model year (`9999` on seats means "not a vehicle model year")
 *  5 manufacturer campaign number
 *  6 component
 *  7 manufacturer
 *  8 manufacture start YYYYMMDD
 *  9 manufacture end YYYYMMDD
 * 10 recall type code: V vehicle, E equipment, T tire, C child seat
 * 11 potentially affected (campaign total, repeated on each row)
 * 12 owner notification date YYYYMMDD
 * 13 influenced by
 * 14 manufacturer name as reported
 * 15 report received date YYYYMMDD  ← the recall date
 * 16 record added date YYYYMMDD
 * 17 RP number
 * 18 FMVSS
 * 19 defect summary
 * 20 consequence
 * 21 corrective action
 * 22 notes (may contain HTML; strip before display)
 * 23 component id
 * 24 component name
 * 25 component description
 * 26 component part number
 * 27 park-it flag
 * 28 park-out flag
 */

import { niceBrand, brandSlugFor, shortProductName } from "@/lib/brand";
import { dateOnlyFromDayFirst, dateOnlyFromYyyymmdd } from "@/lib/dates";
import { severityFromHazard } from "@/lib/severity";
import { cleanText } from "@/lib/text";
import type { RecallProduct, RecallRecord, RemedyType } from "@/lib/types";

export interface NhtsaFlatRow {
  campaignNumber: string;
  make: string;
  model: string;
  modelYear: string;
  component: string;
  manufacturer: string;
  potentiallyAffected: string;
  reportReceivedDate: string;
  summary: string;
  consequence: string;
  remedy: string;
  notes: string;
  partNumber: string;
  recallTypeCode: string;
}

export interface NhtsaApiResult {
  Manufacturer?: string;
  NHTSACampaignNumber?: string;
  ReportReceivedDate?: string;
  Component?: string;
  PotentialNumberofUnitsAffected?: number | string;
  Summary?: string;
  Consequence?: string;
  Remedy?: string;
  Notes?: string;
  ModelYear?: string;
  Make?: string;
  Model?: string;
}

export function parseFlatLine(line: string): NhtsaFlatRow | null {
  if (!line.trim()) return null;
  const fields = line.replace(/\r$/, "").split("\t");
  if (fields.length < 23) return null;
  const campaignNumber = fields[1]?.trim().toUpperCase() ?? "";
  if (!/^\d{2}[A-Z]/.test(campaignNumber)) return null;
  return {
    campaignNumber,
    make: fields[2]?.trim() ?? "",
    model: fields[3]?.trim() ?? "",
    modelYear: fields[4]?.trim() ?? "",
    component: fields[6]?.trim() ?? "",
    manufacturer: fields[7]?.trim() ?? "",
    potentiallyAffected: fields[11]?.trim() ?? "",
    reportReceivedDate: fields[15]?.trim() ?? "",
    summary: fields[19]?.trim() ?? "",
    consequence: fields[20]?.trim() ?? "",
    remedy: fields[21]?.trim() ?? "",
    notes: fields[22]?.trim() ?? "",
    partNumber: fields[26]?.trim() ?? "",
    recallTypeCode: fields[10]?.trim().toUpperCase() ?? "",
  };
}

export function isChildSeatRow(row: NhtsaFlatRow): boolean {
  return row.recallTypeCode === "C" && /^\d{2}C/i.test(row.campaignNumber);
}

export function groupChildSeatRows(rows: NhtsaFlatRow[]): Map<string, NhtsaFlatRow[]> {
  const grouped = new Map<string, NhtsaFlatRow[]>();
  for (const row of rows) {
    if (!isChildSeatRow(row)) continue;
    const list = grouped.get(row.campaignNumber) ?? [];
    list.push(row);
    grouped.set(row.campaignNumber, list);
  }
  return grouped;
}

function remedyType(text: string): RemedyType {
  const lower = text.toLowerCase();
  if (/\brefund\b/.test(lower)) return "refund";
  if (/\brepair\b/.test(lower)) return "repair";
  if (/\breplac/.test(lower)) return "replace";
  return "other";
}

function longer(primary: string, extra: string): string {
  const a = cleanText(primary);
  const b = cleanText(extra);
  if (!a) return b;
  if (!b) return a;
  return b.length > a.length ? b : a;
}

function humanizeModel(model: string): string {
  const text = cleanText(model);
  if (!text || text !== text.toUpperCase()) return text;
  return text.toLowerCase().replace(/\b([a-z])/g, (letter) => letter.toUpperCase());
}

function unitsLabel(value: string): string {
  const digits = value.replace(/,/g, "");
  if (!/^\d+$/.test(digits)) return cleanText(value);
  return `About ${Number(digits).toLocaleString("en-US")}`;
}

export type NhtsaDraft = Omit<RecallRecord, "contentHash" | "firstSeenAt" | "updatedAt" | "backfill">;

export function normalizeNhtsaCampaign(
  rows: NhtsaFlatRow[],
  apiResults: NhtsaApiResult[] = [],
): { status: "ok"; record: NhtsaDraft } | { status: "skip" } {
  if (rows.length === 0) return { status: "skip" };
  const first = rows[0];
  const bulkDate = dateOnlyFromYyyymmdd(first.reportReceivedDate);
  const apiDate = dateOnlyFromDayFirst(apiResults[0]?.ReportReceivedDate);
  // The campaign lookup is the detail source. Its day-first date wins when present.
  // A mismatch is kept beside it instead of dropping the recall or guessing a time zone.
  const recallDate = apiDate ?? bulkDate;
  const alternateRecallDate = apiDate && bulkDate && apiDate !== bulkDate ? bulkDate : null;
  if (!recallDate) return { status: "skip" };

  const campaign = first.campaignNumber.toUpperCase();
  const manufacturer = cleanText(apiResults[0]?.Manufacturer || first.manufacturer || first.make);
  const displayBrand = niceBrand(first.make || manufacturer);
  const products = dedupeProducts(rows, apiResults, unitsLabel(first.potentiallyAffected));
  const description = longer(first.summary, apiResults[0]?.Summary ?? "");
  const hazardText = longer(first.consequence, apiResults[0]?.Consequence ?? "");
  const remedyText = longer(first.remedy, apiResults[0]?.Remedy ?? "");
  const contact = longer(first.notes, apiResults[0]?.Notes ?? "");
  const modelList = products
    .map((product) => humanizeModel(product.model))
    .filter(Boolean)
    .slice(0, 3);
  const modelPhrase = modelList.length ? modelList.join(", ") : "child seats";
  const title = `${displayBrand} recalls ${modelPhrase} (${campaign})`;
  const shortTitle = humanizeModel(shortProductName(products[0]?.name || modelPhrase, displayBrand));

  return {
    status: "ok",
    record: {
      id: `nhtsa-${campaign.toLowerCase()}`,
      source: "nhtsa",
      sourceRecallId: campaign,
      title,
      shortTitle,
      recallDate,
      alternateRecallDate,
      lastPublishDate: null,
      officialUrl: `https://www.nhtsa.gov/recalls?nhtsaId=${campaign}`,
      products,
      description,
      brands: [manufacturer || displayBrand],
      displayBrand,
      brandSlug: brandSlugFor(displayBrand),
      upcs: [],
      hazardText,
      remedyText,
      remedyType: remedyType(remedyText),
      injuriesText: "Not listed by NHTSA.",
      contact,
      retailers: [],
      images: [],
      category: "car-seats",
      isKidProduct: true,
      kidReason: "nhtsa_child_seat",
      severity: severityFromHazard(`${hazardText} ${description}`, "nhtsa"),
    },
  };
}

function dedupeProducts(rows: NhtsaFlatRow[], apiResults: NhtsaApiResult[], units: string): RecallProduct[] {
  const seen = new Set<string>();
  const products: RecallProduct[] = [];
  const push = (make: string, model: string, component: string, partNumber: string) => {
    const name = cleanText(`${make} ${model}`);
    const key = name.toLowerCase();
    if (!name || seen.has(key)) return;
    seen.add(key);
    products.push({
      name,
      model: cleanText(model),
      type: cleanText(component) || "CHILD SEAT",
      units,
      partNumber: cleanText(partNumber),
    });
  };
  for (const row of rows) push(row.make, row.model, row.component, row.partNumber);
  for (const result of apiResults) {
    push(result.Make ?? "", result.Model ?? "", result.Component ?? "", "");
  }
  return products;
}
