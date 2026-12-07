import aliases from "@/config/brand-aliases.json";
import { cleanText, normalizeSearch, slugify } from "@/lib/text";

const aliasMap = aliases as Record<string, string>;

function titleCase(value: string): string {
  return value
    .toLowerCase()
    .replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
}

export function niceBrand(value: string): string {
  const text = cleanText(value);
  if (!text) return "";
  const key = normalizeSearch(text);
  if (aliasMap[key]) return aliasMap[key];
  if (text === text.toUpperCase() && /[A-Z]/.test(text)) return titleCase(text);
  return text;
}

/** Shorten "Hubei Youhong Trading Co., Ltd., dba ONTHEWEI, of China" to "ONTHEWEI". */
export function shortBrand(raw: string): string {
  const text = cleanText(raw);
  if (!text) return "";
  const doingBusiness = /(?:doing business as|d\/b\/a|dba)\s*(.+)$/i.exec(text);
  let core = doingBusiness ? doingBusiness[1] : text;
  const ofPlace = /^([^,]+,\s*of\s+[^,]+)/i.exec(core);
  core = (ofPlace ? ofPlace[1] : core.split(",")[0]).trim();
  core = core
    .replace(/\b(incorporated|inc\.?|l\.?l\.?c\.?|corp\.?|ltd\.?|co\.?|company|limited)\b\.?/gi, "")
    .replace(/\s+/g, " ")
    .replace(/^,+|,+$/g, "")
    .trim();
  return niceBrand(core || text);
}

export function brandFromCompanyList(names: string[], title: string): string {
  for (const name of names) {
    const short = shortBrand(name);
    if (short) return short;
  }
  const fromTitle = /^(.+?)\s+(recalls|recalled)\b/i.exec(title);
  if (fromTitle) return shortBrand(fromTitle[1]) || cleanText(fromTitle[1]);
  return "Manufacturer not listed";
}

export function brandSlugFor(brand: string): string {
  return slugify(brand) || "unknown-brand";
}

export function shortProductName(productName: string, brand: string): string {
  let name = cleanText(productName);
  const brandCore = brand.split(",")[0].trim();
  if (brandCore && name.toLowerCase().startsWith(brandCore.toLowerCase())) {
    name = name.slice(brandCore.length).replace(/^[\s,:-]+/, "").trim();
  }
  return name || cleanText(productName);
}
