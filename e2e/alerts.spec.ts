import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

interface RecallFile {
  records: Array<{ id: string; source: "cpsc" | "nhtsa" | "cpsc-warning"; isKidProduct: true | "review"; recallDate: string }>;
}

const database = JSON.parse(readFileSync("data/recalls.json", "utf8")) as RecallFile;
const recall = database.records.find((record) => record.source === "cpsc" && record.isKidProduct === true);

test.beforeAll(() => {
  expect(recall).toBeTruthy();
});

test("signup UI is visible and does not collect an email while alerts are closed", async ({ page, request }) => {
  await page.goto("/category/car-seats");
  await expect(page.getByRole("heading", { name: "Free email alerts" })).toBeVisible();
  await expect(page.getByText(/Alerts coming soon/i)).toBeVisible();
  await expect(page.locator('input[type="email"]')).toHaveCount(0);

  await page.goto(`/recall/${recall!.id}`);
  await expect(page.getByTestId("alert-signup")).toBeVisible();
  await expect(page.getByText(/Alerts coming soon/i)).toBeVisible();
  await expect(page.locator('input[type="email"]')).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "What to do now" })).toBeVisible();

  const closed = await request.post("/api/alerts/signup", {
    data: { email: "person@example.com", followKind: "category", followValue: "toys", adult: true },
    headers: { origin: "http://127.0.0.1:43123", accept: "application/json" },
  });
  expect(closed.status()).toBe(503);
  expect(await closed.json()).toMatchObject({ ok: false, code: "unavailable" });

  const crossSite = await request.post("/api/alerts/signup", {
    data: { email: "person@example.com", followKind: "category", followValue: "toys", adult: true },
    headers: { origin: "https://evil.example", accept: "application/json" },
  });
  expect(crossSite.status()).toBe(403);

  await page.goto("/alerts/manage");
  await expect(page.getByRole("heading", { name: "Manage alerts" })).toBeVisible();
  await expect(page.getByText(/Alerts coming soon/i)).toBeVisible();
  await expect(page.locator('input[type="email"]')).toHaveCount(0);
  await expect(page.getByText("parent@example.com")).toHaveCount(0);

  await page.goto("/terms");
  await expect(
    page.getByText(
      "I understand KidRecall is a free, best-effort service. Alerts may be late, incomplete, or missed, and are not a substitute for checking official recall sources (CPSC, NHTSA) or registering my products with the manufacturer.",
    ),
  ).toBeVisible();
  await expect(
    page.getByText(
      "KidRecall is a free, best-effort service. Alerts may be late, incomplete, or missed, and are not a substitute for official CPSC or NHTSA notices or registering products with the manufacturer.",
    ),
  ).toBeVisible();
});
