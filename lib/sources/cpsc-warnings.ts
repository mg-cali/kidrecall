import { createHash } from "node:crypto";
import { brandFromCompanyList, brandSlugFor, shortProductName } from "@/lib/brand";
import { classifyCategory } from "@/lib/category";
import { classifyRecall, recallScopeText } from "@/lib/classify";
import { dateOnlyFromLongMonth } from "@/lib/dates";
import { severityFromHazard } from "@/lib/severity";
import { cleanText, officialUrl } from "@/lib/text";
import type { RecallRecord } from "@/lib/types";

export interface WarningListItem {
  url: string;
  /** Calendar day from the list, YYYY-MM-DD. */
  listDate: string;
  title: string;
}

export interface ParsedWarningPage {
  url: string;
  title: string;
  productName: string;
  hazard: string;
  consumerAction: string;
  /** Calendar day, YYYY-MM-DD, or null when the page date could not be read. */
  warningDate: string | null;
  description: string;
  units: string;
  incidents: string;
  soldAt: string;
  manufacturedIn: string;
  warningNumber: string;
  images: string[];
}

type Draft = Omit<RecallRecord, "contentHash" | "firstSeenAt" | "updatedAt" | "backfill">;

/** First words that are a product type, not a company. */
const GENERIC_BRAND_WORDS = new Set([
  "a",
  "an",
  "the",
  "baby",
  "babies",
  "infant",
  "infants",
  "toddler",
  "toddlers",
  "child",
  "children",
  "children's",
  "childrens",
  "kid",
  "kids",
  "youth",
  "portable",
  "new",
  "safety",
  "product",
  "products",
]);

function warningDisplayBrand(productName: string, title: string): string {
  const first = productName.split(/\s+/).find(Boolean) ?? "";
  if (first && !GENERIC_BRAND_WORDS.has(first.toLowerCase())) return first;
  return brandFromCompanyList(productName ? [productName] : [], title);
}

export function warningFallbackId(url: string): string {
  return `cpsc-warning-${createHash("sha256").update(url).digest("hex").slice(0, 12)}`;
}

function warningSection(html: string): string {
  const marker = 'id="product_safety_warning_content"';
  const start = html.indexOf(marker);
  if (start < 0) return "";
  const end = html.indexOf("</section>", start);
  return end < 0 ? html.slice(start) : html.slice(start, end);
}

function mainContent(html: string): string {
  const cut = html.search(/<h2[^>]*>\s*Related Recalls\s*<\/h2>/i);
  return cut >= 0 ? html.slice(0, cut) : html;
}

/** https pages on cpsc.gov or www.cpsc.gov. Scraped warning links use this host check. */
export function isCpscHttpsUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && /^(www\.)?cpsc\.gov$/i.test(url.hostname) && url.username === "" && url.password === "";
  } catch {
    return false;
  }
}

function absoluteCpsc(href: string): string {
  const text = href.trim();
  if (isCpscHttpsUrl(text)) return text;
  if (text.startsWith("/")) return `https://www.cpsc.gov${text}`;
  return "";
}

/** Read only the warnings list on /Recalls. Other sections, including page links, are ignored. */
export function parseWarningList(html: string): WarningListItem[] {
  const section = warningSection(html);
  if (!section) return [];
  const pattern =
    /<div class="recall-list__date">\s*([^<]+?)\s*<\/div>[\s\S]*?<a title="([^"]*)" href="([^"]+)"/g;
  const items: WarningListItem[] = [];
  for (const match of section.matchAll(pattern)) {
    const listDate = dateOnlyFromLongMonth(match[1]);
    const url = absoluteCpsc(match[3].replace(/&amp;/g, "&"));
    const title = cleanText(match[2]);
    if (!listDate || !url.includes("/Warnings/") || !title) continue;
    items.push({ url, listDate, title });
  }
  return items;
}

function fieldMap(html: string): Map<string, string> {
  const pattern = /<div class="recall-product__field-title"[^>]*>([\s\S]*?)<\/div>/gi;
  const matches = [...html.matchAll(pattern)];
  const map = new Map<string, string>();
  for (let index = 0; index < matches.length; index += 1) {
    const label = cleanText(matches[index][1]).replace(/:$/, "").toLowerCase();
    const start = (matches[index].index ?? 0) + matches[index][0].length;
    const nextField = index + 1 < matches.length ? (matches[index + 1].index ?? html.length) : html.length;
    const nextHeading = html.indexOf("<h2", start);
    const end = nextHeading >= start && nextHeading < nextField ? nextHeading : nextField;
    if (!label || map.has(label)) continue;
    map.set(label, cleanText(html.slice(start, end)));
  }
  return map;
}

function warningNumber(value: string): string {
  return /\b(\d{2}-\d+)\b/.exec(value)?.[1] ?? "";
}

function field(map: Map<string, string>, ...names: string[]): string {
  for (const name of names) {
    const value = map.get(name);
    if (value) return value;
  }
  return "";
}

function productImages(html: string): string[] {
  const found: string[] = [];
  const pattern = /<img\b[^>]*\bsrc="([^"]+)"/gi;
  for (const match of html.matchAll(pattern)) {
    const raw = match[1].replace(/&amp;/g, "&");
    if (!raw.includes("/s3fs-public/") || raw.includes("favicon")) continue;
    const absolute = absoluteCpsc(raw.startsWith("http") ? raw : raw);
    if (!absolute) continue;
    found.push(absolute);
  }
  const larger = found.filter((url) => !url.includes("/styles/recall_thumb/"));
  return [...new Set(larger.length > 0 ? larger : found)];
}

export function parseWarningPage(html: string, url: string): ParsedWarningPage {
  const scope = mainContent(html);
  const fields = fieldMap(scope);
  const h1 = scope.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i);
  const og =
    scope.match(/property="og:title"\s+content="([^"]*)"/i) ||
    scope.match(/content="([^"]*)"\s+property="og:title"/i);
  const title = cleanText(h1?.[1] || og?.[1] || "");
  return {
    url,
    title,
    productName: field(fields, "name of product"),
    hazard: field(fields, "hazard"),
    consumerAction: field(fields, "consumer action"),
    warningDate: dateOnlyFromLongMonth(field(fields, "product safety warning date")),
    warningNumber: warningNumber(field(fields, "product safety warning number")),
    description: field(fields, "description"),
    units: field(fields, "units"),
    incidents: field(fields, "incidents/injuries"),
    soldAt: field(fields, "sold at", "sold online at"),
    manufacturedIn: field(fields, "manufactured in"),
    images: productImages(scope),
  };
}

export function normalizeCpscWarning(parsed: ParsedWarningPage): Draft | null {
  const title = cleanText(parsed.title);
  const recallDate = parsed.warningDate;
  if (!title || !recallDate) return null;

  const warningNumber = cleanText(parsed.warningNumber);
  const id = warningNumber ? `cpsc-warning-${warningNumber}` : warningFallbackId(parsed.url);
  const productName = cleanText(parsed.productName);
  const description = cleanText(parsed.description);
  const productText = productName;
  const classification = classifyRecall({ id, title, description, productText });
  if (!classification) return null;

  const displayBrand = warningDisplayBrand(productName, title);
  const hazardText = cleanText(parsed.hazard);
  const scopeText = recallScopeText({ id, title, description, productText });
  const shortTitle = shortProductName(productName, displayBrand) || title;
  const pageUrl = officialUrl(parsed.url, parsed.url);

  return {
    id,
    source: "cpsc-warning",
    sourceRecallId: warningNumber || id.slice("cpsc-warning-".length),
    title,
    shortTitle,
    recallDate,
    alternateRecallDate: null,
    lastPublishDate: null,
    officialUrl: pageUrl,
    products: [
      {
        name: productName,
        model: "",
        type: "",
        units: cleanText(parsed.units),
        partNumber: "",
      },
    ],
    description,
    brands: productName ? [productName] : [],
    displayBrand,
    brandSlug: brandSlugFor(displayBrand),
    upcs: [],
    hazardText,
    remedyText: cleanText(parsed.consumerAction),
    remedyType: "other",
    injuriesText: cleanText(parsed.incidents) || "Not listed.",
    contact: "",
    retailers: cleanText(parsed.soldAt) ? [cleanText(parsed.soldAt)] : [],
    images: parsed.images.filter((url) => /^https:\/\/(www\.)?cpsc\.gov\//i.test(url)),
    category: classifyCategory(scopeText, "cpsc-warning"),
    isKidProduct: classification.isKidProduct,
    kidReason: classification.kidReason,
    severity: severityFromHazard(`${hazardText} ${title}`, "cpsc-warning"),
  };
}
