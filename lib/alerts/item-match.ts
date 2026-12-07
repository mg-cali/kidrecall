import type { RecallRecord } from "@/lib/types";
import { normalizeSearch } from "@/lib/text";

export interface ItemFollow {
  brand: string;
  product: string;
  model: string | null;
}

const GENERIC = new Set([
  "the",
  "and",
  "for",
  "with",
  "from",
  "your",
  "this",
  "that",
  "item",
  "items",
  "product",
  "products",
  "model",
  "models",
  "number",
  "numbers",
  "brand",
  "new",
  "set",
  "sets",
  "pack",
  "packs",
  "kit",
  "kits",
  "baby",
  "babies",
  "kid",
  "kids",
  "child",
  "children",
  "childrens",
  "infant",
  "infants",
  "toddler",
  "toddlers",
  "seat",
  "seats",
  "car",
  "cars",
  "toy",
  "toys",
  "stroller",
  "strollers",
  "crib",
  "cribs",
  "bed",
  "beds",
  "walker",
  "walkers",
  "swing",
  "swings",
  "chair",
  "chairs",
  "system",
  "systems",
  "travel",
  "plus",
  "mini",
  "pro",
  "series",
  "deluxe",
  "original",
  "classic",
  "gold",
  "slim",
  "play",
  "yard",
  "mat",
  "mats",
  "pad",
  "pads",
  "cover",
  "covers",
  "wooden",
  "plastic",
  "silicone",
  "foldable",
  "portable",
  "activity",
  "centers",
  "center",
  "tissue",
  "box",
  "tower",
  "stool",
  "stools",
  "recall",
  "recalled",
]);

const SUFFIX_PART =
  "(?:child(?:ren)?s?|products?|inc|llc|corp(?:oration)?|company|co|usa|us|group|safety|juvenile|trading|distribution|direct|official|brands?|the|and)";
const SUFFIX = new RegExp(`^(?:${SUFFIX_PART})+$`);

/** Letters and digits only, so "C-MBE-024" and "C MBE 024" compare equal. */
export function normalizeModel(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

/** Drops a leading "Model No.:" so a pasted label still matches the number. */
export function cleanModel(value: string): { ok: true; value: string } | { ok: false; error: string } {
  const stripped = value
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^(?:model|part)s?\s*(?:numbers?|nos?\.?|no\.?|#)?\s*[:.]?\s*/i, "")
    .trim();
  if (stripped.length < 4 || stripped.length > 40) {
    return { ok: false, error: "A model number should be at least 4 characters." };
  }
  if (!/^[a-z0-9][a-z0-9 .#/-]*$/i.test(stripped)) {
    return { ok: false, error: "Use the model number from the label, without an email address or other symbols." };
  }
  const normalized = normalizeModel(stripped);
  if (normalized.length < 4 || normalized.length > 32) {
    return { ok: false, error: "A model number should be at least 4 characters." };
  }
  const hyphenated = /[-/]/.test(stripped);
  if (!/\d/.test(normalized) && !(hyphenated && normalized.length >= 5)) {
    return {
      ok: false,
      error: "A model number should include a digit, or a hyphen like TB-MZWJ. Put the product name in the product field.",
    };
  }
  if (/^(19|20)\d{2}$/.test(normalized)) {
    return { ok: false, error: "That looks like a year, not a model number." };
  }
  if (/^(.)\1+$/.test(normalized)) {
    return { ok: false, error: "That model number does not look specific enough." };
  }
  return { ok: true, value: stripped };
}

function textsTokens(value: string): string[] {
  const out = new Set<string>();
  const lower = value.toLowerCase();
  for (const match of lower.matchAll(/[a-z0-9]+(?:[-/&][a-z0-9]+)*/g)) {
    const parts = match[0].split(/[-/&]/).filter(Boolean);
    for (const part of parts) out.add(part);
    const collapsed = match[0].replace(/[-/&]/g, "");
    if (collapsed) out.add(collapsed);
  }
  return [...out];
}

export function distinctiveTokens(value: string): string[] {
  const seen = new Set<string>();
  for (const token of textsTokens(value)) {
    if (GENERIC.has(token)) continue;
    if (/\d/.test(token)) {
      if (token.length >= 2) seen.add(token);
      continue;
    }
    if (token.length >= 4) seen.add(token);
  }
  return [...seen];
}

function brandCores(record: RecallRecord): string[] {
  const out = new Set<string>();
  for (const value of [record.displayBrand, ...record.brands]) {
    const stripped = value.split(/\s*,?\s*\bof\b\s+/i)[0] ?? value;
    const full = normalizeSearch(value);
    const core = normalizeSearch(stripped);
    if (full.length >= 3) out.add(full);
    if (core.length >= 3) out.add(core);
  }
  const slugCore = record.brandSlug.split("-of-")[0]?.replace(/-/g, "") ?? "";
  if (slugCore.length >= 3) out.add(slugCore);
  return [...out];
}

export function brandMatches(userBrand: string, record: RecallRecord): boolean {
  const needle = normalizeSearch(userBrand);
  if (needle.length < 3 || SUFFIX.test(needle)) return false;
  return brandCores(record).some((hay) => {
    if (hay === needle) return true;
    if (needle.length >= 4 && hay.startsWith(needle) && SUFFIX.test(hay.slice(needle.length))) return true;
    if (hay.length >= 4 && needle.startsWith(hay) && SUFFIX.test(needle.slice(hay.length))) return true;
    return false;
  });
}

function modelPhraseTokens(text: string): string[] {
  const tokens = new Set<string>();
  const pattern =
    /\b(?:models?|parts?)\b(?:\s+(?:numbers?|nos?\.?|no\.?|#))?[:\s.]*([a-z0-9][a-z0-9,/&\- ]{0,80})/gi;
  for (const match of text.matchAll(pattern)) {
    for (const token of textsTokens(match[1] ?? "")) {
      if (token.length >= 4) tokens.add(token);
    }
  }
  return [...tokens];
}

/** Model tokens from product fields, the title, and "model number …" phrases. Unit counts are left out. */
export function modelTokens(record: RecallRecord): Set<string> {
  const tokens = new Set<string>();
  const fields = [
    record.title,
    record.shortTitle,
    ...record.products.flatMap((product) => [product.name, product.model, product.partNumber]),
  ];
  for (const field of fields) {
    for (const token of textsTokens(field)) {
      if (token.length >= 4) tokens.add(token);
    }
  }
  for (const token of modelPhraseTokens(record.description)) tokens.add(token);
  return tokens;
}

function productIdentity(name: string, model: string): string {
  if (model.trim()) return `${name} ${model}`;
  return name.replace(
    /\bmodels?\b(?:\s+(?:numbers?|nos?\.?|no\.?|#))?[:\s.]*[a-z0-9][a-z0-9,/&\- ]{0,80}/gi,
    " ",
  );
}

function brandWordTokens(record: RecallRecord): Set<string> {
  const out = new Set<string>();
  const slugCore = (record.brandSlug.split("-of-")[0] ?? "").replace(/-/g, " ");
  for (const value of [record.displayBrand, ...record.brands, slugCore]) {
    const stripped = value.split(/\s*,?\s*\bof\b\s+/i)[0] ?? value;
    for (const token of textsTokens(stripped)) {
      if (!GENERIC.has(token) && token.length >= 3) out.add(token);
    }
  }
  return out;
}

function nameMatches(record: RecallRecord, product: string): boolean {
  const needles = distinctiveTokens(product);
  if (needles.length === 0) return false;
  const brandWords = brandWordTokens(record);
  const identities = record.products.map((item) => productIdentity(item.name, item.model));
  if (identities.length === 0) identities.push(record.title);
  return identities.some((identity) => {
    const hay = distinctiveTokens(identity);
    if (!needles.every((token) => hay.includes(token))) return false;
    const extras = hay.filter((token) => !needles.includes(token) && !brandWords.has(token));
    if (extras.some((token) => /^\d+$/.test(token))) return false;
    if (extras.length > 0 && !needles.some((token) => token.length >= 6)) return false;
    return true;
  });
}

/**
 * Model number, when the parent gave one, is the whole match. A different
 * number does not fall back to the product name. Name-only hits are weaker.
 */
export function matchItem(record: RecallRecord, item: ItemFollow): "model" | "possible" | null {
  if (record.isKidProduct !== true || record.backfill) return null;
  if (item.model) {
    const cleaned = cleanModel(item.model);
    if (!cleaned.ok) return null;
    const needle = normalizeModel(cleaned.value);
    if (!modelTokens(record).has(needle)) return null;
    if (needle.length < 5 && !brandMatches(item.brand, record)) return null;
    return "model";
  }
  if (!brandMatches(item.brand, record)) return null;
  if (!nameMatches(record, item.product)) return null;
  return "possible";
}
