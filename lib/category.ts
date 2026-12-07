import categories from "@/config/categories.json";
import type { CategorySlug, SourceId } from "@/lib/types";

export interface CategoryInfo {
  slug: CategorySlug;
  label: string;
  emoji: string;
  tint: string;
  patterns: string[];
}

export const CATEGORIES = categories.categories as CategoryInfo[];

export function categoryBySlug(slug: string): CategoryInfo | undefined {
  return CATEGORIES.find((category) => category.slug === slug);
}

export function classifyCategory(text: string, source: SourceId): CategorySlug {
  if (source === "nhtsa") return "car-seats";
  const haystack = text.toLowerCase();
  // "Shaped like a water bottle" must not file a water-balloon toy under feeding.
  if (/\bwater balloons?\b/.test(haystack)) return "toys";
  // CPSC product types often say "Baby Bathtub Seats or Rings (Not Toys)".
  // That parenthetical is a denial, so it must not file the recall under toys.
  const toyHaystack = haystack.replace(/\bnot\s+a?\s*toys?\b/g, " ").replace(/\bnon[-\s]?toys?\b/g, " ");
  for (const category of CATEGORIES) {
    if (category.slug === "other") continue;
    const sourceText = category.slug === "toys" ? toyHaystack : haystack;
    if (category.patterns.some((pattern) => sourceText.includes(pattern))) return category.slug;
  }
  return "other";
}

export function categoryLabel(slug: CategorySlug): string {
  return categoryBySlug(slug)?.label ?? "Other";
}
