import excludeConfig from "@/config/exclude.json";
import kidConfig from "@/config/kid-keywords.json";
import overrideConfig from "@/config/classification-overrides.json";

export interface KidClassification {
  isKidProduct: true | "review";
  kidReason: string;
}

export interface RecallText {
  id?: string;
  title: string;
  description: string;
  productText: string;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Whole-word phrase match. A trailing s matches the plural ("pool" / "pools"). */
function phrasePattern(phrase: string): RegExp {
  const body = phrase
    .trim()
    .split(/\s+/)
    .map(escapeRegExp)
    .join("\\s+");
  return new RegExp(`(?:^|[^a-z0-9])${body}s?(?=$|[^a-z0-9])`, "i");
}

const kidPhrases = kidConfig.phrases.map((phrase) => ({
  phrase,
  pattern: phrasePattern(phrase),
}));
const weak = new Set(kidConfig.weak.map((phrase) => phrase.toLowerCase()));
const rescuePatterns = kidConfig.rescue.map(phrasePattern);
const excludeRules = excludeConfig.phrases.map((phrase) => ({
  pattern: phrasePattern(phrase),
  // Rescue words such as "infant" or "baby" must not publish an adult bed rail
  // or adult helmet just because the notice mentions who it is not for.
  firm: phrase.toLowerCase().startsWith("adult "),
}));
const allOfGroups = (kidConfig.allOf ?? []).map((group) => ({
  reason: group.join("+").toLowerCase(),
  patterns: group.map(phrasePattern),
}));

const includeOverrides = new Map(
  overrideConfig.include.map((entry) => [entry.id.toLowerCase(), entry.reason]),
);
const excludeOverrides = new Map(
  overrideConfig.exclude.map((entry) => [entry.id.toLowerCase(), entry.reason]),
);

const TITLE_NOISE = new Set(
  [
    "this", "with", "from", "that", "recall", "recalls", "recalled", "risk", "serious",
    "injury", "death", "hazard", "hazards", "violation", "violates", "violate",
    "mandatory", "standard", "standards", "federal", "sold", "exclusively", "amazon",
    "imported", "manufactured", "about", "their", "which", "were", "when", "have",
    "been", "also", "only", "more", "than", "into", "your", "they", "them", "brand",
    "products", "product",
  ],
);

function distinctiveWords(value: string): string[] {
  return (value.toLowerCase().match(/[a-z0-9']+/g) ?? []).filter(
    (word) => word.length > 3 && !TITLE_NOISE.has(word),
  );
}

function bodyHasWord(body: string, word: string): boolean {
  const forms = word.endsWith("s") ? [word, word.slice(0, -1)] : [word, `${word}s`];
  return forms.some((form) => phrasePattern(form).test(body));
}

/**
 * Some CPSC titles are two notices pasted together. The product field is the
 * notice that was actually stored. "Recalls … Recalled …" is the obvious case.
 * A title whose subject words never appear in the description or product is the
 * other (for example a cooler title on a pajama record).
 */
export function isCombinedRecallTitle(input: RecallText): boolean {
  if (!input.productText.trim()) return false;
  if (/\brecalls\b/i.test(input.title) && /\brecalled\b/i.test(input.title)) return true;
  const head = input.title.split(/\bdue to\b|\bbecause\b|\bviolat/i)[0] ?? input.title;
  const headWords = distinctiveWords(head);
  if (headWords.length < 3) return false;
  const body = `${input.description} ${input.productText}`.toLowerCase();
  return headWords.every((word) => !bodyHasWord(body, word));
}

/** Text the classifier and category picker should read. */
export function recallScopeText(input: RecallText): string {
  if (isCombinedRecallTitle(input)) return input.productText;
  return `${input.title} ${input.description} ${input.productText}`;
}

export function classifyKidProduct(text: string): KidClassification | null {
  const excluded = excludeRules.some((rule) => rule.pattern.test(text));
  const firmExcluded = excludeRules.some((rule) => rule.firm && rule.pattern.test(text));
  const rescued = rescuePatterns.some((pattern) => pattern.test(text));
  // Exclude phrases drop non-kid goods unless a rescue word is also present
  // ("water balloon" next to "water bottle", "pajama" next to a mashed cooler title).
  // Phrases that name an adult product stay excluded even when a rescue word appears.
  if (firmExcluded || (excluded && !rescued)) return null;

  const hits = kidPhrases.filter(({ pattern }) => pattern.test(text)).map(({ phrase }) => phrase);
  const strong = hits.find((phrase) => !weak.has(phrase.toLowerCase()));
  if (strong) return { isKidProduct: true, kidReason: `keyword:${strong.toLowerCase()}` };

  const paired = allOfGroups.find((group) => group.patterns.every((pattern) => pattern.test(text)));
  if (paired) return { isKidProduct: true, kidReason: `keyword:${paired.reason}` };

  if (hits.length === 0) return null;
  return { isKidProduct: "review", kidReason: `keyword:${hits[0].toLowerCase()}` };
}

export function classifyRecall(input: RecallText): KidClassification | null {
  const id = input.id?.toLowerCase() ?? "";
  if (id && excludeOverrides.has(id)) return null;
  if (id && includeOverrides.has(id)) return { isKidProduct: true, kidReason: "override:include" };
  return classifyKidProduct(recallScopeText(input));
}
