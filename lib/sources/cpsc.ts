import { brandFromCompanyList, brandSlugFor, shortProductName } from "@/lib/brand";
import { classifyCategory } from "@/lib/category";
import { classifyRecall, recallScopeText } from "@/lib/classify";
import { dateOnlyFromIsoPrefix } from "@/lib/dates";
import { severityFromHazard } from "@/lib/severity";
import { cleanText, officialUrl } from "@/lib/text";
import type { RecallProduct, RecallRecord, RemedyType } from "@/lib/types";

export interface CpscCompany {
  Name?: string;
}
export interface CpscProduct {
  Name?: string;
  Model?: string;
  Type?: string;
  NumberOfUnits?: string;
}
export interface CpscNamed {
  Name?: string;
}
export interface CpscImage {
  URL?: string;
}
export interface CpscUpc {
  UPC?: string;
}
export interface CpscRemedyOption {
  Option?: string;
}
export interface CpscRecall {
  RecallNumber?: string;
  RecallDate?: string;
  LastPublishDate?: string;
  Description?: string;
  URL?: string;
  Title?: string;
  ConsumerContact?: string;
  Products?: CpscProduct[];
  Images?: CpscImage[];
  Injuries?: CpscNamed[];
  Manufacturers?: CpscCompany[];
  Retailers?: CpscNamed[];
  Importers?: CpscCompany[];
  Distributors?: CpscCompany[];
  Hazards?: CpscNamed[];
  Remedies?: CpscNamed[];
  RemedyOptions?: CpscRemedyOption[];
  ProductUPCs?: CpscUpc[];
}

function names(list: Array<{ Name?: string }> | undefined): string[] {
  return (list ?? []).map((item) => cleanText(item.Name)).filter(Boolean);
}

/**
 * Fold a title for comparison. "&" and the word "and" match, and so do "or",
 * apostrophes, ™/®, %20, and punctuation. A superscript ³ matches a plain 3.
 */
function foldTitle(value: string): string {
  return value
    .replace(/%20/gi, " ")
    .replace(/³/g, "3")
    .replace(/²/g, "2")
    .replace(/¹/g, "1")
    .replace(/[™®]/g, "")
    .replace(/&/g, " ")
    .replace(/['’]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\b(and|or)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function wordDistance(left: string[], right: string[]): number {
  const rows = left.length + 1;
  const cols = right.length + 1;
  const dist: number[] = Array.from({ length: cols }, (_, index) => index);
  for (let i = 1; i < rows; i += 1) {
    let previous = dist[0] ?? 0;
    dist[0] = i;
    for (let j = 1; j < cols; j += 1) {
      const saved = dist[j] ?? 0;
      const cost = left[i - 1] === right[j - 1] ? 0 : 1;
      dist[j] = Math.min((dist[j] ?? 0) + 1, (dist[j - 1] ?? 0) + 1, previous + cost);
      previous = saved;
    }
  }
  return dist[cols - 1] ?? 0;
}

/** True when the title and the URL slug are the same notice, not two notices pasted together. */
function titleAgreesWithSlug(title: string, slugDisplay: string): boolean {
  const foldedTitle = foldTitle(title);
  const foldedSlug = foldTitle(slugDisplay);
  if (!foldedTitle || !foldedSlug) return true;
  if (foldedTitle === foldedSlug) return true;
  if (foldedTitle.startsWith(`${foldedSlug} `) || foldedSlug.startsWith(`${foldedTitle} `)) return true;
  const titleWords = foldedTitle.split(" ");
  const slugWords = foldedSlug.split(" ");
  const limit = Math.max(2, Math.floor(Math.max(titleWords.length, slugWords.length) * 0.08));
  return wordDistance(titleWords, slugWords) <= limit;
}

function slugDisplayFromUrl(url: string): string {
  const noQuery = (url.split("?")[0] ?? "").trim();
  const segment = noQuery.split("/").filter(Boolean).pop() ?? "";
  let decoded = segment;
  try {
    decoded = decodeURIComponent(segment.replace(/\+/g, " "));
  } catch {
    decoded = segment;
  }
  return decoded.replace(/%20/gi, " ").replace(/-/g, " ").replace(/\s+/g, " ").trim();
}

function readableSlugTitle(display: string): string {
  return display.replace(/\bChildrens\b/g, "Children's");
}

/**
 * CPSC sometimes pastes another recall's title into Title while the URL slug
 * stays correct. Keep Title when it matches the slug, or when it starts with
 * the slug and continues (CPSC often shortens long titles in the URL). Small
 * slug edits (&, hyphens, "and"/"or", a missing word) are not a mismatch.
 * If the slug's opening words appear later in Title, use that later part.
 * Otherwise rebuild a readable title from the slug.
 */
export function trustedCpscTitle(raw: CpscRecall): string {
  const title = cleanText(raw.Title);
  const slugDisplay = slugDisplayFromUrl(raw.URL ?? "");
  if (!title) return readableSlugTitle(slugDisplay);
  if (!slugDisplay) return title;

  if (titleAgreesWithSlug(title, slugDisplay)) return title;

  const slugWords = slugDisplay.split(/\s+/).filter(Boolean);
  const needleSize = Math.min(5, slugWords.length);
  if (needleSize >= 4) {
    const needle = slugWords.slice(0, needleSize).join(" ");
    const index = title.toLowerCase().indexOf(needle.toLowerCase());
    if (index > 0) {
      const embedded = title.slice(index).trim();
      const embeddedFold = foldTitle(embedded);
      const slugFold = foldTitle(slugDisplay);
      // The pasted title often cuts the real headline off. Use the full slug then.
      if (slugFold.startsWith(embeddedFold) && slugFold.length > embeddedFold.length) {
        return readableSlugTitle(slugDisplay);
      }
      return embedded;
    }
  }

  return readableSlugTitle(slugDisplay);
}

function remedyType(text: string): RemedyType {
  const lower = text.toLowerCase();
  if (lower.includes("refund")) return "refund";
  if (lower.includes("repair")) return "repair";
  if (lower.includes("replace")) return "replace";
  return "other";
}

export function normalizeCpsc(raw: CpscRecall): Omit<
  RecallRecord,
  "contentHash" | "firstSeenAt" | "updatedAt" | "backfill"
> | null {
  const recallNumber = cleanText(raw.RecallNumber);
  const title = trustedCpscTitle(raw);
  const recallDate = dateOnlyFromIsoPrefix(raw.RecallDate);
  if (!recallNumber || !title || !recallDate) return null;

  const products: RecallProduct[] = (raw.Products ?? []).map((product) => ({
    name: cleanText(product.Name),
    model: cleanText(product.Model),
    type: cleanText(product.Type),
    units: cleanText(product.NumberOfUnits),
    partNumber: "",
  }));
  const description = cleanText(raw.Description);
  const productText = products.map((product) => `${product.name} ${product.type}`).join(" ");
  const id = `cpsc-${recallNumber}`;
  const scope = { id, title, description, productText };
  const classification = classifyRecall(scope);
  if (!classification) return null;

  const companyNames = [
    ...names(raw.Manufacturers),
    ...names(raw.Importers),
    ...names(raw.Distributors),
  ];
  const displayBrand = brandFromCompanyList(companyNames, title);
  const hazardText = names(raw.Hazards).join(" ");
  const remedyNames = names(raw.Remedies);
  const optionNames = (raw.RemedyOptions ?? []).map((option) => cleanText(option.Option)).filter(Boolean);
  const remedyText = remedyNames.join(" ");
  const shortTitle =
    shortProductName(products.find((product) => product.name)?.name ?? "", displayBrand) || title;
  const scopeText = recallScopeText(scope);

  return {
    id,
    source: "cpsc",
    sourceRecallId: recallNumber,
    title,
    shortTitle,
    recallDate,
    alternateRecallDate: null,
    lastPublishDate: dateOnlyFromIsoPrefix(raw.LastPublishDate),
    officialUrl: officialUrl(raw.URL ?? "", `https://www.cpsc.gov/Recalls`),
    products,
    description,
    brands: companyNames,
    displayBrand,
    brandSlug: brandSlugFor(displayBrand),
    upcs: (raw.ProductUPCs ?? []).map((item) => cleanText(item.UPC)).filter(Boolean),
    hazardText,
    remedyText,
    remedyType: remedyType(`${remedyText} ${optionNames.join(" ")}`),
    injuriesText: names(raw.Injuries).join(" ") || "Not listed.",
    contact: cleanText(raw.ConsumerContact),
    retailers: names(raw.Retailers),
    images: (raw.Images ?? [])
      .map((image) => cleanText(image.URL).replace(/^http:\/\//i, "https://"))
      .filter((url) => /^https:\/\/(www\.)?cpsc\.gov\//i.test(url)),
    category: classifyCategory(scopeText, "cpsc"),
    isKidProduct: classification.isKidProduct,
    kidReason: classification.kidReason,
    severity: severityFromHazard(`${hazardText} ${title}`, "cpsc"),
  };
}
