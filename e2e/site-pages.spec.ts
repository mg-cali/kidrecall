import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("faq, disclosures, and contact pages load", async ({ page }) => {
  const faq = await page.goto("/faq");
  expect(faq?.status()).toBe(200);
  await expect(page.getByRole("heading", { level: 1, name: "FAQ" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "What is KidRecall?" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Are alerts guaranteed?" })).toBeVisible();
  const faqHtml = await faq?.text();
  expect(faqHtml).toContain("FAQPage");
  expect(faqHtml).toContain("CPSC");
  expect(faqHtml).toContain("NHTSA");

  const disclosures = await page.goto("/disclosures");
  expect(disclosures?.status()).toBe(200);
  await expect(page.getByRole("heading", { level: 1, name: "Disclosures" })).toBeVisible();
  await expect(page.getByText(/at no extra cost to you/i)).toBeVisible();
  await expect(page.getByText(/not affiliated with the U.S. CPSC or NHTSA/i)).toBeVisible();
  await expect(page.getByText(/best-effort and is not guaranteed/i)).toBeVisible();

  const contact = await page.goto("/contact");
  expect(contact?.status()).toBe(200);
  await expect(page.getByRole("heading", { level: 1, name: "Contact" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Or email support@kidrecall.com" })).toHaveAttribute(
    "href",
    "mailto:support@kidrecall.com",
  );
  const footer = page.getByRole("navigation", { name: "Footer" });
  await expect(footer.getByRole("link", { name: "About" })).toHaveAttribute("href", "/about");
  await expect(footer.getByRole("link", { name: "How we check" })).toHaveAttribute("href", "/methodology");
  await expect(footer.getByRole("link", { name: "FAQ" })).toHaveAttribute("href", "/faq");
  await expect(footer.getByRole("link", { name: "Contact" })).toHaveAttribute("href", "/contact");
  await expect(footer.getByRole("link", { name: "Privacy" })).toHaveAttribute("href", "/privacy");
  await expect(footer.getByRole("link", { name: "Terms" })).toHaveAttribute("href", "/terms");
  await expect(footer.getByRole("link", { name: "Disclosures" })).toHaveAttribute("href", "/disclosures");

  for (const path of ["/faq", "/disclosures", "/contact"]) {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(path);
    const results = await new AxeBuilder({ page }).analyze();
    const serious = results.violations.filter((item) => item.impact === "serious" || item.impact === "critical");
    expect(serious, `${path} ${JSON.stringify(serious.map((item) => item.id))}`).toEqual([]);
  }
});

test("contact form validation", async ({ page }) => {
  await page.goto("/contact");
  const email = page.getByLabel("Email");
  await page.getByRole("button", { name: "Send message" }).click();
  expect(await email.evaluate((el: HTMLInputElement) => el.validity.valueMissing)).toBe(true);
  await expect(page).toHaveURL(/\/contact$/);

  await email.fill("not-an-email");
  await page.getByLabel("Topic").selectOption("general");
  await page.getByLabel("Message").fill("The crib model number looks wrong on the notice.");
  await page.getByRole("button", { name: "Send message" }).click();
  expect(await email.evaluate((el: HTMLInputElement) => el.validity.typeMismatch)).toBe(true);

  await email.fill("parent@example.com");
  await page.getByLabel("Message").fill("   ");
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(page).toHaveURL(/error=message/);
  await expect(page.getByText("Enter a message.")).toBeVisible();

  await page.goto("/contact");
  await page.getByLabel("Email").fill("parent@example.com");
  await page.getByLabel("Topic").selectOption("press");
  await page.getByLabel("Message").fill("I have a question about a kids' product recall.");
  await page.locator('input[name="company"]').fill("Acme Bots", { force: true });
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(page).toHaveURL(/sent=1/);
  await expect(page.getByText("Thanks. We received your message and will reply by email.")).toBeVisible();

  const mailReady = await page.locator("form[action='/api/contact']").getAttribute("data-mail-ready");
  if (mailReady !== "true") {
    await page.goto("/contact");
    await expect(page.getByText("Please email us instead", { exact: true })).toBeVisible();
    await page.getByLabel("Email").fill("parent@example.com");
    await page.getByLabel("Topic").selectOption("privacy request");
    await page.getByLabel("Message").fill("Please delete the email address on my alert.");
    await page.getByRole("button", { name: "Send message" }).click();
    await expect(page).toHaveURL(/error=unconfigured/);
    await expect(page.getByText("Please email us instead", { exact: true })).toBeVisible();
  }

  const badTopic = await page.request.post("/api/contact", {
    form: {
      email: "parent@example.com",
      topic: "spam",
      message: "This topic is not one of the choices.",
    },
    headers: { origin: "http://127.0.0.1:43123" },
    maxRedirects: 0,
  });
  expect(badTopic.status()).toBe(303);
  expect(badTopic.headers().location).toContain("error=topic");

  const crossSite = await page.request.post("/api/contact", {
    form: {
      email: "parent@example.com",
      topic: "general",
      message: "This came from another site.",
    },
    headers: { origin: "https://evil.example" },
    maxRedirects: 0,
  });
  expect(crossSite.status()).toBe(403);
});
