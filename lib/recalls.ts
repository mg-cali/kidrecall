import { readFileSync } from "node:fs";
import path from "node:path";
import { CATEGORIES, categoryLabel } from "@/lib/category";
import { compareRecalls } from "@/lib/merge";
import { normalizeSearch } from "@/lib/text";
import { isPublished, isWarning, type CategorySlug, type RecallDatabase, type RecallRecord, type Severity, type SourceId } from "@/lib/types";

let cached: RecallDatabase | null = null;

export function loadDatabase(): RecallDatabase {
  if (cached) return cached;
  const parsed = JSON.parse(
    readFileSync(path.join(process.cwd(), "data", "recalls.json"), "utf8"),
  ) as RecallDatabase;
  cached = parsed;
  return parsed;
}

export function allRecords(): RecallRecord[] {
  return loadDatabase().records;
}

export function publishedRecords(): RecallRecord[] {
  return allRecords().filter(isPublished).sort(compareRecalls);
}

export function getRecall(id: string): RecallRecord | undefined {
  return publishedRecords().find((record) => record.id === id);
}

export function recentRecalls(limit = 8): RecallRecord[] {
  return publishedRecords().slice(0, limit);
}

export function recallsForCategory(slug: CategorySlug): RecallRecord[] {
  return publishedRecords().filter((record) => record.category === slug);
}

export function recallsForBrand(slug: string): RecallRecord[] {
  return publishedRecords().filter((record) => record.brandSlug === slug);
}

export function relatedRecalls(record: RecallRecord, limit = 3): RecallRecord[] {
  return publishedRecords()
    .filter((other) => other.id !== record.id && other.category === record.category)
    .slice(0, limit);
}

export function brandIndex(): Array<{ slug: string; name: string; count: number }> {
  const map = new Map<string, { slug: string; name: string; count: number }>();
  for (const record of publishedRecords()) {
    const current = map.get(record.brandSlug) ?? {
      slug: record.brandSlug,
      name: record.displayBrand,
      count: 0,
    };
    current.count += 1;
    map.set(record.brandSlug, current);
  }
  return [...map.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

export interface SearchQuery {
  q: string;
  severities: Severity[];
  categories: CategorySlug[];
  sources: SourceId[];
  year: string;
  sort: "newest" | "oldest";
  page: number;
}

const CATEGORY_SLUGS = new Set<CategorySlug>(CATEGORIES.map((category) => category.slug));

function asList(value: string | string[] | undefined): string[] {
  if (!value) return [];
  return (Array.isArray(value) ? value : [value]).flatMap((item) => item.split(",")).map((item) => item.trim()).filter(Boolean);
}

export function parseSearchQuery(raw: Record<string, string | string[] | undefined>): SearchQuery {
  const severities = asList(raw.severity).filter((item): item is Severity => item === "high" || item === "medium");
  const categories = asList(raw.category).filter((item): item is CategorySlug => CATEGORY_SLUGS.has(item as CategorySlug));
  const sources = asList(raw.source).filter((item): item is SourceId => item === "cpsc" || item === "nhtsa" || item === "cpsc-warning");
  const year = asList(raw.year)[0] ?? "";
  const sort = asList(raw.sort)[0] === "oldest" ? "oldest" : "newest";
  const page = Math.max(1, Number(asList(raw.page)[0] ?? "1") || 1);
  return {
    q: asList(raw.q)[0] ?? "",
    severities,
    categories,
    sources,
    year: /^\d{4}$/.test(year) ? year : "",
    sort,
    page,
  };
}

export function recallHaystack(record: RecallRecord): string {
  return normalizeSearch(
    [
      record.title,
      record.shortTitle,
      record.displayBrand,
      record.description,
      record.hazardText,
      record.sourceRecallId,
      ...record.brands,
      ...record.products.flatMap((product) => [product.name, product.model, product.partNumber, product.type]),
    ].join(" "),
  );
}

export function matchesQuery(record: RecallRecord, query: SearchQuery): boolean {
  if (query.severities.length && !query.severities.includes(record.severity)) return false;
  if (query.categories.length && !query.categories.includes(record.category)) return false;
  if (query.sources.length && !query.sources.includes(record.source)) return false;
  if (query.year && !record.recallDate.startsWith(query.year)) return false;
  const needle = normalizeSearch(query.q);
  if (!needle) return true;
  return recallHaystack(record).includes(needle);
}

export function searchRecalls(query: SearchQuery, pageSize = 24): {
  total: number;
  page: number;
  pages: number;
  results: RecallRecord[];
} {
  const filtered = publishedRecords().filter((record) => matchesQuery(record, query));
  filtered.sort((a, b) => (query.sort === "oldest" ? compareRecalls(b, a) : compareRecalls(a, b)));
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const page = Math.min(query.page, pages);
  const start = (page - 1) * pageSize;
  return { total: filtered.length, page, pages, results: filtered.slice(start, start + pageSize) };
}

export function publishedYears(): string[] {
  return [...new Set(publishedRecords().map((record) => record.recallDate.slice(0, 4)))].sort((a, b) =>
    a < b ? 1 : -1,
  );
}

export function metaDescription(record: RecallRecord): string {
  if (isWarning(record)) {
    return `CPSC warning ${record.sourceRecallId}, announced ${record.recallDate}. This is not a recall. Read what CPSC says to do and the official warning, summarized by KidRecall.`;
  }
  const source = record.source === "cpsc" ? "CPSC" : "NHTSA";
  return `Recall ${record.sourceRecallId} from the U.S. ${source}, announced ${record.recallDate}. Read the remedy and the official notice, summarized by KidRecall.`;
}

export function recallsHref(
  query: SearchQuery,
  overrides: Partial<SearchQuery> = {},
): string {
  const next = { ...query, ...overrides };
  const params = new URLSearchParams();
  if (next.q) params.set("q", next.q);
  for (const value of next.severities) params.append("severity", value);
  for (const value of next.categories) params.append("category", value);
  for (const value of next.sources) params.append("source", value);
  if (next.year) params.set("year", next.year);
  if (next.sort === "oldest") params.set("sort", "oldest");
  if (next.page > 1) params.set("page", String(next.page));
  const text = params.toString();
  return text ? `/recalls?${text}` : "/recalls";
}

export function categoryIntro(slug: CategorySlug): string {
  const label = categoryLabel(slug);
  if (slug === "car-seats") {
    return "US child car seat recalls from NHTSA, plus CPSC recalls for seats and boosters. Open a recall to read the remedy and the official notice.";
  }
  return `US recalls filed under ${label}. Each page leads with the remedy and a link to the official notice.`;
}
