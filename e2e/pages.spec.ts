import { mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const artifacts = path.join(process.cwd(), "test-results", "screenshots");

interface RecallFile {
  records: Array<{
    id: string;
    source: "cpsc" | "nhtsa" | "cpsc-warning";
    isKidProduct: true | "review";
    recallDate: string;
    description: string;
    title: string;
  }>;
}

const database = JSON.parse(readFileSync("data/recalls.json", "utf8")) as RecallFile;
const cpsc = database.records.find(
  (record) => record.source === "cpsc" && record.isKidProduct === true && record.recallDate === "2026-10-15",
);
const nhtsa = database.records.find((record) => record.source === "nhtsa" && record.isKidProduct === true);

async function shot(page: import("@playwright/test").Page, name: string, width: number, height: number) {
  mkdirSync(artifacts, { recursive: true });
  await page.setViewportSize({ width, height });
  await page.screenshot({ path: path.join(artifacts, `${name}.png`), fullPage: false });
}

test.beforeAll(() => {
  expect(cpsc).toBeTruthy();
  expect(nhtsa).toBeTruthy();
});

test("homepage, search, CPSC recall, and NHTSA car seat", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("recall list");
  await shot(page, "homepage_desktop_1440", 1440, 1000);
  await shot(page, "homepage_mobile_390", 390, 844);

  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto("/");
  await expect(page.getByRole("banner").getByRole("link", { name: "Search" })).toBeVisible();
  await page.goto("/about");
  await expect(page.getByRole("banner").getByRole("link", { name: "Search" })).toBeVisible();

  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/recalls?q=baby");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("baby");
  await shot(page, "search_desktop_1440", 1440, 1000);
  await shot(page, "search_mobile_390", 390, 844);

  const cpscResponse = await page.goto(`/recall/${cpsc!.id}`);
  const cpscHtml = await cpscResponse?.text();
  expect(cpscHtml).toContain("October 15, 2026");
  expect(cpscHtml).toContain(cpsc!.description.slice(0, 40));
  expect(cpscHtml).not.toContain("October 14, 2026");
  await expect(page.getByRole("heading", { name: "What to do now" })).toBeVisible();
  await shot(page, "cpsc_recall_desktop_1440", 1440, 1100);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole("link", { name: /View official CPSC notice/ }).first()).toBeVisible();
  await shot(page, "cpsc_recall_mobile_390", 390, 844);

  const nhtsaResponse = await page.goto(`/recall/${nhtsa!.id}`);
  const nhtsaHtml = await nhtsaResponse?.text();
  expect(nhtsaHtml).toContain("View official NHTSA notice");
  expect(nhtsaHtml).toContain(nhtsa!.title.slice(0, 24));
  await shot(page, "nhtsa_recall_desktop_1440", 1440, 1100);
  await shot(page, "nhtsa_recall_mobile_390", 390, 844);
});

test("security headers and axe", async ({ page }) => {
  const response = await page.goto("/");
  const headers = response?.headers() ?? {};
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["referrer-policy"]).toContain("strict-origin");
  expect(headers["strict-transport-security"]).toContain("max-age");

  for (const path of ["/", "/recalls?q=crib", `/recall/${cpsc!.id}`, `/recall/${nhtsa!.id}`]) {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(path);
    const results = await new AxeBuilder({ page }).analyze();
    const serious = results.violations.filter((item) => item.impact === "serious" || item.impact === "critical");
    expect(serious, `${path} ${JSON.stringify(serious.map((item) => item.id))}`).toEqual([]);
  }
});
