import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import AboutPage from "@/app/about/page";
import CategoryPage from "@/app/category/[slug]/page";
import BrandPage from "@/app/brand/[slug]/page";
import HomePage from "@/app/page";
import RecallPage from "@/app/recall/[id]/page";
import RecallsPage from "@/app/recalls/page";
import { HomeHeader, SiteHeader } from "@/components/chrome";

vi.mock("next/headers", () => ({
  headers: async () => ({
    get: (name: string) => (name === "x-nonce" ? "test-nonce" : null),
  }),
}));

function headerSearchLinkMarkup(html: string): string {
  const links = [...html.matchAll(/<a\b[^>]*href="\/recalls"[^>]*>[\s\S]*?<\/a>/g)].map((match) => match[0]);
  const search = links.find((chunk) => />Search</.test(chunk));
  expect(search, "Search nav link").toBeTruthy();
  return search!;
}

function expectSearchNavActive(html: string, active: boolean) {
  const link = headerSearchLinkMarkup(html);
  if (active) {
    expect(link).toContain('aria-current="page"');
    expect(link).toContain("bg-[#dff1ff]");
  } else {
    expect(link).not.toContain('aria-current="page"');
    expect(link).not.toContain("bg-[#dff1ff]");
  }
}
import sitemap from "@/app/sitemap";
import { RecallView } from "@/components/recall-view";
import { DISCLAIMER, ALERT_UNAVAILABLE } from "@/lib/copy";
import type { RecallRecord } from "@/lib/types";
import { formatLong } from "@/lib/dates";
import { pageTitle, recallCanonical } from "@/lib/schema";
import { CATEGORIES } from "@/lib/category";
import { brandIndex, loadDatabase, metaDescription as recallMeta, publishedRecords } from "@/lib/recalls";
import { mergeRecalls } from "@/lib/merge";
import type { CategorySlug } from "@/lib/types";

/** React escapes apostrophes as &#x27;. Compare the text a browser would show. */
function visibleText(html: string): string {
  return html
    .replace(/&#x27;|&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

function stripOfficial(html: string): string {
  return visibleText(html)
    .replace(/<title>[\s\S]*?<\/title>/gi, " ")
    .replace(/\s(?:href|src)="[^"]*"/gi, " ")
    .replace(/<input\b[^>]*data-official="true"[^>]*>/gi, " ")
    .replace(/<([a-z0-9]+)([^>]*?\sdata-official="true"[^>]*)>[\s\S]*?<\/\1>/gi, " ");
}

function withoutWarningName(value: string): string {
  return value.replace(/product safety warnings?/gi, " ");
}

function assertNoAffiliateOrSafe(html: string, label: string) {
  const hrefs = [...html.matchAll(/href="([^"]*)"/g)].map((match) => match[1]);
  for (const href of hrefs) {
    if (href.startsWith("/") || href.startsWith("#") || href.startsWith("mailto:")) continue;
    expect(href, label).toMatch(/^https:\/\/(www\.)?(cpsc\.gov|nhtsa\.gov|safercar\.gov)(\/|$)/);
  }
  const copy = withoutWarningName(stripOfficial(html));
  // Official notices can contain "Safety 1st", "B-SAFE", or NHTSA's own
  // sentence. KidRecall's wording, after those quotes and notice URLs are
  // removed, never uses the word.
  expect(copy, label).not.toMatch(/safe/i);
  expect(copy, label).not.toMatch(/\b(is safe|it's safe|safe to use|completely safe)\b/i);
}

function textSnippet(value: string): string {
  return value.slice(0, 80);
}

describe("published recall pages", () => {
  const published = publishedRecords();

  it("publishes at least 100 kids' recalls from CPSC and NHTSA only", () => {
    expect(published.length).toBeGreaterThanOrEqual(100);
    expect(published.some((record) => record.source === "cpsc")).toBe(true);
    expect(published.some((record) => record.source === "nhtsa")).toBe(true);
    for (const record of published) expect(["cpsc", "nhtsa", "cpsc-warning"]).toContain(record.source);
    expect(published.some((record) => record.isKidProduct === "review")).toBe(false);
  });

  it("gives every recall a title, description, canonical, disclaimer, and full server text", () => {
    for (const record of published) {
      expect(pageTitle(record).length).toBeGreaterThan(10);
      const description = recallMeta(record);
      expect(description.length).toBeGreaterThan(40);
      expect(description.toLowerCase()).not.toContain("safe");
      expect(recallCanonical(record.id)).toBe(`https://kidrecall.com/recall/${record.id}`);
      const html = renderToStaticMarkup(
        <RecallView record={record} related={[]} checkedLabel="Oct 16, 2026, 9:00 AM PDT" />,
      );
      expect(visibleText(html)).toContain(DISCLAIMER);
      expect(html).toContain(formatLong(record.recallDate));
      expect(html).toContain("What to do now");
      const notice =
        record.source === "cpsc-warning"
          ? "View official CPSC warning"
          : record.source === "cpsc"
            ? "View official CPSC notice"
            : "View official NHTSA notice";
      expect(html).toContain(notice);
      expect(html).toContain("max-[700px]:order-2");
      const snippet = textSnippet(record.description || record.hazardText || record.title);
      if (snippet.trim()) expect(visibleText(html)).toContain(snippet);
      assertNoAffiliateOrSafe(html, record.id);
    }
  });

  it("shows the CPSC date October 15, 2026 and not October 14", () => {
    const record = published.find((item) => item.recallDate === "2026-10-15" && item.source === "cpsc");
    expect(record).toBeTruthy();
    const html = renderToStaticMarkup(
      <RecallView record={record!} related={[]} checkedLabel="Oct 16, 2026, 9:00 AM PDT" />,
    );
    expect(html).toContain("October 15, 2026");
    expect(html).not.toContain("October 14, 2026");
    expect(formatLong(record!.recallDate)).toBe("October 15, 2026");
  });
});

describe("category, brand, home, and sitemap", () => {
  it("keeps our own wording off the word safe and calls alerts a possible match", () => {
    expect(withoutWarningName(DISCLAIMER).toLowerCase()).not.toContain("safe");
    expect(ALERT_UNAVAILABLE.toLowerCase()).toContain("possible match");
    expect(ALERT_UNAVAILABLE.toLowerCase()).not.toContain("safe");
    expect(ALERT_UNAVAILABLE.toLowerCase()).not.toContain("your item is recalled");
  });

  it("renders category and brand pages with a disclaimer and no affiliate links", async () => {
    const slugs: CategorySlug[] = CATEGORIES.map((category) => category.slug);
    for (const slug of slugs) {
      const element = await CategoryPage({ params: Promise.resolve({ slug }) });
      const html = renderToStaticMarkup(element);
      expect(visibleText(html)).toContain(DISCLAIMER);
      assertNoAffiliateOrSafe(html, slug);
    }
    for (const brand of brandIndex()) {
      const element = await BrandPage({ params: Promise.resolve({ slug: brand.slug }) });
      const html = renderToStaticMarkup(element);
      expect(visibleText(html)).toContain(DISCLAIMER);
      assertNoAffiliateOrSafe(html, brand.slug);
    }
  });

  it("renders the homepage with the disclaimer", () => {
    const html = renderToStaticMarkup(<HomePage />);
    expect(visibleText(html)).toContain(DISCLAIMER);
    expect(html).toContain("Is your kid");
    expect(html).toContain("possible match");
    assertNoAffiliateOrSafe(html, "home");
  });

  it("shows a Search link to /recalls in the home and inner-page headers", () => {
    const homeHeader = renderToStaticMarkup(<HomeHeader />);
    expect(homeHeader).toContain('href="/recalls"');
    expect(homeHeader).toContain(">Search<");
    expect(homeHeader.match(/>Search</g)?.length).toBe(1);

    const siteHeaderIdle = renderToStaticMarkup(<SiteHeader />);
    expectSearchNavActive(siteHeaderIdle, false);

    const siteHeader = renderToStaticMarkup(<SiteHeader active="search" />);
    expect(siteHeader).toContain('href="/recalls"');
    expect(siteHeader.match(/>Search</g)?.length).toBe(1);
    expectSearchNavActive(siteHeader, true);
    expect(siteHeader).toContain("Recent recalls");
  });

  it("highlights Search only on the recalls search page", async () => {
    const recallsHtml = renderToStaticMarkup(await RecallsPage({ searchParams: Promise.resolve({}) }));
    expectSearchNavActive(recallsHtml, true);

    const aboutHtml = renderToStaticMarkup(<AboutPage />);
    expectSearchNavActive(aboutHtml, false);

    const record = publishedRecords()[0];
    const recallHtml = renderToStaticMarkup(await RecallPage({ params: Promise.resolve({ id: record.id }) }));
    expectSearchNavActive(recallHtml, false);
  });

  it("lists every published recall in the sitemap and leaves search out", () => {
    const urls = new Set(sitemap().map((item) => item.url));
    for (const record of publishedRecords()) {
      expect(urls.has(`https://kidrecall.com/recall/${record.id}`)).toBe(true);
    }
    expect([...urls].some((url) => url.includes("/recalls"))).toBe(false);
    expect(urls.has("https://kidrecall.com/")).toBe(true);
    expect(urls.has("https://kidrecall.com/faq")).toBe(true);
    expect(urls.has("https://kidrecall.com/contact")).toBe(true);
    expect(urls.has("https://kidrecall.com/disclosures")).toBe(true);
  });

  it("does not change firstSeenAt when the import is run again", () => {
    const database = loadDatabase();
    const drafts = database.records.map(({ contentHash: _hash, firstSeenAt: _seen, updatedAt: _updated, backfill: _backfill, ...rest }) => rest);
    const again = mergeRecalls(database.records, drafts, { today: "2026-12-01", initialImport: false });
    expect(again.added).toBe(0);
    expect(again.updated).toBe(0);
    const seen = new Map(database.records.map((record) => [record.id, record.firstSeenAt]));
    for (const record of again.records) expect(record.firstSeenAt).toBe(seen.get(record.id));
  });
});

describe("CPSC warning page", () => {
  const warning: RecallRecord = {
    id: "cpsc-warning-27-031",
    source: "cpsc-warning",
    sourceRecallId: "27-031",
    title: "CPSC warns consumers to stop using example high chairs",
    shortTitle: "Example high chairs",
    recallDate: "2026-10-15",
    alternateRecallDate: null,
    lastPublishDate: null,
    officialUrl: "https://www.cpsc.gov/Warnings/2027/example-high-chairs",
    products: [{ name: "Example high chairs", model: "", type: "", units: "", partNumber: "" }],
    description: "A high chair warning.",
    brands: ["Example"],
    displayBrand: "Example",
    brandSlug: "example",
    upcs: [],
    hazardText: "Fall hazard.",
    remedyText: "Stop using the high chairs immediately.",
    remedyType: "other",
    injuriesText: "None reported.",
    contact: "",
    retailers: ["Online"],
    images: [],
    category: "feeding",
    isKidProduct: true,
    kidReason: "keyword:high chair",
    severity: "high",
    firstSeenAt: "2026-10-18",
    updatedAt: "2026-10-18",
    contentHash: "abc",
    backfill: true,
  };

  it("shows a no-recall badge and does not present a remedy", () => {
    const html = renderToStaticMarkup(
      <RecallView record={warning} related={[]} checkedLabel="Oct 18, 2026, 9:00 AM PDT" />,
    );
    expect(html).toContain("CPSC warning, no recall");
    expect(html).toContain("What CPSC says to do");
    expect(html).toContain("Warning number");
    expect(html).toContain("The seller has not agreed to a recall, so there is no refund, repair or replacement through a recall.");
    expect(html).not.toContain(">Remedy");
    expect(html).not.toContain("CPSC recall");
    assertNoAffiliateOrSafe(html, warning.id);
  });
});

describe("search metadata", () => {
  it("marks search results noindex", async () => {
    const page = await import("@/app/recalls/page");
    expect(page.metadata.robots).toEqual({ index: false, follow: true });
  });
});

describe("committed database shape", () => {
  it("stores calendar dates and a last-checked label", () => {
    const database = JSON.parse(readFileSync("data/recalls.json", "utf8")) as {
      checkedOn: string;
      records: Array<{ recallDate: string; firstSeenAt: string }>;
    };
    expect(database.checkedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    for (const record of database.records) {
      expect(record.recallDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(record.firstSeenAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });
});
