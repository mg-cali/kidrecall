import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import PrivacyPage from "@/app/privacy/page";
import TermsPage from "@/app/terms/page";
import ManageAlertsPage from "@/app/alerts/manage/page";
import { POST as confirmPost } from "@/app/api/alerts/confirm/route";
import { POST as signupPost } from "@/app/api/alerts/signup/route";
import { GET as unsubscribeGet, POST as unsubscribePost } from "@/app/api/alerts/unsubscribe/route";
import { changeAlerts, confirmAlert, requestAlert, requestManageLink, unsubscribeAlert } from "@/lib/alerts/actions";
import { DAILY_EMAIL_CAP, takeEmailSlot } from "@/lib/email-budget";
import { alertsConfigured, postalAddress } from "@/lib/alerts/config";
import { DISCLAIMER_ACCEPTANCE, DISCLAIMER_SHORT, DISCLAIMER_VERSION } from "@/lib/alerts/disclaimer";
import * as alertCron from "@/lib/alerts/cron";
import { handleCron } from "@/lib/alerts/cron";
import { digestMail } from "@/lib/alerts/email-template";
import type { MailMessage } from "@/lib/alerts/email-template";
import { runAlertJob } from "@/lib/alerts/job";
import { logAlert } from "@/lib/alerts/log";
import { recallMatches } from "@/lib/alerts/match";
import { createMemoryStore } from "@/lib/alerts/memory-store";
import { sendWithResend } from "@/lib/alerts/resend";
import type { AlertStore } from "@/lib/alerts/store";
import { createSupabaseStore } from "@/lib/alerts/supabase-store";
import { readAlertToken, signAlertToken, unsubscribeExpiry } from "@/lib/alerts/tokens";
import { parseSignupBody } from "@/lib/alerts/validate";
import { sameOriginPost } from "@/lib/alerts/http";
import { AlertSignup } from "@/components/alert-signup";
import { ManageAlerts } from "@/components/manage-alerts";
import { brandIndex, publishedRecords, recallHaystack } from "@/lib/recalls";
import { normalizeSearch } from "@/lib/text";
import type { RecallRecord } from "@/lib/types";

const SECRET = "test-token-secret-must-be-32chars!!";
const NOW = new Date("2026-10-16T14:00:00.000Z");
const ENV_KEYS = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "SUPABASE_SERVICE_ROLE_KEY",
  "RESEND_API_KEY",
  "ALERT_TOKEN_SECRET",
  "CRON_SECRET",
  "ALERT_POSTAL_ADDRESS",
  "NEXT_PUBLIC_SITE_URL",
];

afterEach(() => {
  vi.restoreAllMocks();
  for (const key of ENV_KEYS) delete process.env[key];
});

function sample(overrides: Partial<RecallRecord> = {}): RecallRecord {
  const base = publishedRecords().find((record) => record.category === "toys") ?? publishedRecords()[0];
  return { ...structuredClone(base), backfill: false, ...overrides };
}

function deps(store: AlertStore = createMemoryStore(), mailer = mailbox()) {
  return {
    store,
    mailer: mailer.mailer,
    sent: mailer.sent,
    now: NOW,
    secret: SECRET,
    siteUrl: "https://kidrecall.com",
    postalAddress: "PO Box 1, Example City",
  };
}

function mailbox() {
  const sent: MailMessage[] = [];
  return {
    sent,
    mailer: {
      async send(message: MailMessage) {
        sent.push(message);
      },
    },
  };
}

const OFFICIAL_HOSTS = new Set([
  "cpsc.gov",
  "www.cpsc.gov",
  "nhtsa.gov",
  "www.nhtsa.gov",
  "safercar.gov",
  "www.safercar.gov",
]);

function messageUrls(message: MailMessage): string[] {
  const blob = [message.text, message.html, ...Object.values(message.headers)].join("\n");
  const found = blob.match(/https?:\/\/[^\s<>"']+/gi) ?? [];
  return [...new Set(found.map((url) => url.replace(/[)>.,]+$/g, "")))];
}

/** Confirmation may also link to its confirm page. Digest mail may not. */
function assertInformationalLinks(message: MailMessage, kind: "confirm" | "digest") {
  expect(`${message.text}\n${message.html}`.toLowerCase()).not.toMatch(/affiliate|buying[- ]guide/);
  const urls = messageUrls(message);
  expect(urls.length).toBeGreaterThan(0);
  for (const url of urls) {
    const parsed = new URL(url);
    const official = parsed.protocol === "https:" && OFFICIAL_HOSTS.has(parsed.hostname);
    const recall =
      parsed.protocol === "https:" && parsed.hostname === "kidrecall.com" && parsed.pathname.startsWith("/recall/");
    const unsubscribePage =
      parsed.protocol === "https:" &&
      parsed.hostname === "kidrecall.com" &&
      parsed.pathname === "/alerts/unsubscribe";
    const unsubscribeApi =
      parsed.protocol === "https:" &&
      parsed.hostname === "kidrecall.com" &&
      parsed.pathname === "/api/alerts/unsubscribe";
    const confirm =
      kind === "confirm" &&
      parsed.protocol === "https:" &&
      parsed.hostname === "kidrecall.com" &&
      parsed.pathname === "/alerts/confirm";
    const manage =
      parsed.protocol === "https:" &&
      parsed.hostname === "kidrecall.com" &&
      parsed.pathname === "/alerts/manage";
    expect(official || recall || unsubscribePage || unsubscribeApi || confirm || manage, url).toBe(true);
    expect(url.toLowerCase()).not.toMatch(/affiliate|buying-guide|amazon|amzn/);
  }
  expect(urls.some((url) => new URL(url).pathname === "/alerts/unsubscribe")).toBe(true);
  expect(message.headers["List-Unsubscribe"]).toContain("/api/alerts/unsubscribe?token=");
  expect(message.headers["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
  expect(urls.some((url) => new URL(url).pathname === "/alerts/manage")).toBe(true);
  if (kind === "confirm") {
    expect(urls.some((url) => new URL(url).pathname === "/alerts/confirm")).toBe(true);
  } else {
    expect(urls.some((url) => new URL(url).pathname.startsWith("/recall/"))).toBe(true);
    expect(urls.some((url) => new URL(url).hostname === "www.cpsc.gov")).toBe(true);
    expect(urls.some((url) => new URL(url).hostname === "www.nhtsa.gov")).toBe(true);
    expect(urls.some((url) => new URL(url).pathname === "/alerts/confirm")).toBe(false);
  }
}

async function sentAlertPair(address: string | null) {
  const bag = mailbox();
  const store = createMemoryStore();
  const base = { ...deps(store, bag), postalAddress: address };
  await requestAlert(
    { email: "parent@example.com", followKind: "category", followValue: "toys", adult: true, disclaimer: true },
    "203.0.113.20",
    base,
  );
  const confirmation = bag.sent[0];
  expect(confirmation).toBeTruthy();
  await confirmAlert(tokenFrom(confirmation, "confirm"), "203.0.113.20", base);
  const historical = sample({ id: "historical-mail", category: "toys" });
  await runAlertJob({ ...base, recalls: [historical] });
  const cpsc = sample({
    id: "cpsc-mail",
    category: "toys",
    title: "Example crib toy",
    officialUrl: "https://www.cpsc.gov/Recalls/2026/Example-Crib-Toy",
    backfill: false,
  });
  const nhtsa = sample({
    id: "nhtsa-mail",
    category: "toys",
    title: "Example car seat",
    officialUrl: "https://www.nhtsa.gov/recalls?nhtsaId=24C001000",
    backfill: false,
  });
  const sent = await runAlertJob({ ...base, recalls: [historical, cpsc, nhtsa] });
  expect(sent.digests).toBe(1);
  const digest = bag.sent.find((message) => message.subject.startsWith("Possible recall"));
  expect(digest).toBeTruthy();
  return { confirmation, digest: digest! };
}

function tokenFrom(message: MailMessage, kind: "confirm" | "unsubscribe" | "manage"): string {
  const pattern =
    kind === "confirm"
      ? /https:\/\/kidrecall.com\/alerts\/confirm\?token=([^\s]+)/
      : kind === "manage"
        ? /https:\/\/kidrecall.com\/alerts\/manage\?token=([^\s]+)/
        : /https:\/\/kidrecall.com\/alerts\/unsubscribe\?token=([^\s]+)/;
  const match = message.text.match(pattern);
  expect(match, message.text).toBeTruthy();
  return decodeURIComponent(match![1]);
}

describe("alert configuration", () => {
  it("stays closed unless every alert secret is set, and does not borrow the cron secret", () => {
    expect(alertsConfigured()).toBe(false);
    process.env.CRON_SECRET = "cron-secret-value1";
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "supabase-test-key";
    process.env.RESEND_API_KEY = "resend-test-key";
    expect(alertsConfigured()).toBe(false);
    process.env.ALERT_TOKEN_SECRET = "too-short";
    expect(alertsConfigured()).toBe(false);
    process.env.ALERT_TOKEN_SECRET = SECRET;
    expect(alertsConfigured()).toBe(true);
    expect(process.env.ALERT_POSTAL_ADDRESS).toBeUndefined();
    expect(postalAddress()).toBeNull();
  });

  it("stays fully enabled with no postal address, including the daily job", async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "supabase-test-key";
    process.env.RESEND_API_KEY = "resend-test-key";
    process.env.ALERT_TOKEN_SECRET = SECRET;
    process.env.CRON_SECRET = "cron-secret-value1";
    process.env.ALERT_POSTAL_ADDRESS = "   ";
    expect(postalAddress()).toBeNull();
    expect(alertsConfigured()).toBe(true);
    delete process.env.ALERT_POSTAL_ADDRESS;
    expect(alertsConfigured()).toBe(true);

    const lines: string[] = [];
    vi.spyOn(console, "info").mockImplementation((message) => {
      lines.push(String(message));
    });
    const store = createMemoryStore();
    const bag = mailbox();
    const response = await handleCron(
      new Request("https://kidrecall.com/api/cron/alerts", {
        headers: { authorization: "Bearer cron-secret-value1" },
      }),
      {
        store,
        mailer: bag.mailer,
        recalls: [],
        now: NOW,
        secret: SECRET,
        siteUrl: "https://kidrecall.com",
      },
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ ok: true, baselined: true, digests: 0 });
    const logged = lines.join("\n");
    expect(logged).not.toContain("alerts cron skipped");
    expect(logged).not.toContain("postal_address_missing");

    process.env.ALERT_POSTAL_ADDRESS = "PO Box 1, Example City";
    expect(alertsConfigured()).toBe(true);
    expect(postalAddress()).toBe("PO Box 1, Example City");
  });
});

describe("signup validation", () => {
  it("accepts an email and one follow target, and rejects a name", () => {
    const brand = brandIndex()[0];
    const parsed = parseSignupBody({
      email: "Parent@Example.com",
      followKind: "brand",
      followValue: brand.slug,
      adult: true, disclaimer: true,
    });
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.value.email).toBe("parent@example.com");
    expect(parseSignupBody({ email: "a@b.co", followKind: "category", followValue: "toys", adult: true, disclaimer: true }).ok).toBe(true);
    expect(parseSignupBody({ email: "a@b.co", followKind: "keyword", followValue: "snug ride", adult: true, disclaimer: true }).ok).toBe(true);
    expect(parseSignupBody({ email: "a@b.co", followKind: "keyword", followValue: "snug ride", adult: false }).ok).toBe(false);
    expect(
      parseSignupBody({
        email: "a@b.co",
        followKind: "category",
        followValue: "toys",
        adult: true, disclaimer: true,
        name: "Ada",
      }).ok,
    ).toBe(false);
    expect(parseSignupBody({ email: "not-an-email", followKind: "category", followValue: "toys", adult: true, disclaimer: true }).ok).toBe(false);
  });
});

describe("tokens", () => {
  it("rejects a tampered, expired, or wrong-purpose token", () => {
    const token = signAlertToken({ purpose: "confirm", sid: "11111111-1111-4111-8111-111111111111", exp: 2_000_000_000 }, SECRET);
    expect(readAlertToken(token, SECRET, "confirm", NOW)?.sid).toBe("11111111-1111-4111-8111-111111111111");
    expect(readAlertToken(`${token}x`, SECRET, "confirm", NOW)).toBeNull();
    expect(readAlertToken(token, SECRET, "unsubscribe", NOW)).toBeNull();
    const expired = signAlertToken(
      { purpose: "confirm", sid: "11111111-1111-4111-8111-111111111111", exp: 1_000 },
      SECRET,
    );
    expect(readAlertToken(expired, SECRET, "confirm", NOW)).toBeNull();
    expect(readAlertToken(expired, SECRET, "confirm", NOW, true)?.sid).toBe("11111111-1111-4111-8111-111111111111");
    expect(readAlertToken(token, "another-secret-that-is-long-enough!!", "confirm", NOW)).toBeNull();
  });
});

describe("matching", () => {
  it("matches category, brand, and a spaced keyword, and skips backfill rows", () => {
    const record = sample();
    const keyword = normalizeSearch(record.displayBrand);
    expect(recallHaystack(record).includes(keyword)).toBe(true);
    expect(recallMatches(record, { followKind: "keyword", followKey: keyword, followValue: record.displayBrand })).toBe(true);
    expect(recallMatches(record, { followKind: "brand", followKey: record.brandSlug, followValue: record.displayBrand })).toBe(true);
    expect(recallMatches(record, { followKind: "category", followKey: record.category, followValue: record.category })).toBe(true);
    expect(recallMatches({ ...record, backfill: true }, { followKind: "category", followKey: record.category, followValue: record.category })).toBe(false);
    const spaced = publishedRecords().find((item) => recallHaystack(item).includes("snugride"));
    expect(spaced).toBeTruthy();
    expect(
      recallMatches(
        { ...spaced!, backfill: false },
        { followKind: "keyword", followKey: "snugride", followValue: "snug ride" },
      ),
    ).toBe(true);
  });
});

describe("double opt-in and the daily job", () => {
  it("stores nothing active until confirm, then emails a late recall once", async () => {
    const lines: string[] = [];
    vi.spyOn(console, "info").mockImplementation((message) => {
      lines.push(String(message));
    });
    const bag = mailbox();
    const store = createMemoryStore();
    const base = deps(store, bag);
    const oldRecall = sample({ id: "old-recall", category: "toys" });
    const lateRecall = sample({
      id: "late-recall",
      category: "toys",
      recallDate: "2026-09-16",
      firstSeenAt: "2026-10-16",
      backfill: false,
    });

    const signup = await requestAlert(
      { email: "parent@example.com", followKind: "category", followValue: "toys", adult: true, disclaimer: true },
      "203.0.113.8",
      base,
    );
    expect(signup).toEqual({ status: 200, code: "accepted" });
    const pending = await store.getByKey("parent@example.com", "category", "toys");
    expect(pending?.status).toBe("pending");
    expect(await store.listActive()).toEqual([]);
    expect(bag.sent).toHaveLength(1);
    expect(bag.sent[0].text.toLowerCase()).toContain("possible match");
    expect(bag.sent[0].headers["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
    expect(bag.sent[0].text).not.toContain("your item is recalled");
    expect(bag.sent[0].html).not.toMatch(/amazon|facebook|doubleclick/i);

    const baseline = await runAlertJob({ ...base, recalls: [oldRecall, lateRecall] });
    expect(baseline).toMatchObject({ baselined: true, digests: 0 });
    expect(bag.sent.filter((message) => message.subject.startsWith("Possible recall"))).toHaveLength(0);

    const confirmed = await confirmAlert(tokenFrom(bag.sent[0], "confirm"), "203.0.113.8", base);
    expect(confirmed.code).toBe("confirmed");
    expect((await store.getById(pending!.id))?.status).toBe("active");

    const added = sample({
      id: "added-after-baseline",
      category: "toys",
      recallDate: "2026-09-16",
      firstSeenAt: "2026-10-16",
      backfill: false,
    });
    const first = await runAlertJob({ ...base, recalls: [oldRecall, lateRecall, added] });
    expect(first.digests).toBe(1);
    const digest = bag.sent.find((message) => message.subject.startsWith("Possible recall"));
    expect(digest?.text.toLowerCase()).toContain("possible match");
    expect(digest?.text).toContain("check the model number");
    expect(digest?.text).not.toContain("your item is recalled");
    expect(digest?.headers["List-Unsubscribe"]).toContain("/api/alerts/unsubscribe?token=");
    expect(digest?.to).toBe("parent@example.com");

    const second = await runAlertJob({ ...base, recalls: [oldRecall, lateRecall, added] });
    expect(second.digests).toBe(0);
    expect(bag.sent.filter((message) => message.subject.startsWith("Possible recall"))).toHaveLength(1);

    const removed = await unsubscribeAlert(tokenFrom(digest!, "unsubscribe"), base);
    expect(removed.code).toBe("removed");
    expect(await store.getById(pending!.id)).toBeNull();
    const again = await unsubscribeAlert(tokenFrom(digest!, "unsubscribe"), base);
    expect(again.code).toBe("already");

    const joined = lines.join("\n");
    expect(joined).not.toContain("parent@example.com");
    expect(joined).not.toContain("@");
  });

  it("retries a failed digest with the same idempotency key and does not send a second copy", async () => {
    const store = createMemoryStore();
    const sent: MailMessage[] = [];
    const digestKeys: string[] = [];
    let failDigest = true;
    const base = deps(store, {
      sent,
      mailer: {
        async send(message: MailMessage) {
          if (message.subject.startsWith("Possible recall")) digestKeys.push(message.idempotencyKey);
          if (failDigest && message.subject.startsWith("Possible recall")) {
            failDigest = false;
            throw new Error("email_failed");
          }
          sent.push(message);
        },
      },
    });
    await requestAlert(
      { email: "parent@example.com", followKind: "keyword", followValue: "snug ride", adult: true, disclaimer: true },
      "203.0.113.9",
      base,
    );
    await confirmAlert(tokenFrom(sent[0], "confirm"), "203.0.113.9", base);
    const historical = sample({ id: "historical" });
    await runAlertJob({ ...base, recalls: [historical] });
    const match = publishedRecords().find((record) => recallHaystack(record).includes("snugride"));
    expect(match).toBeTruthy();
    const fresh = { ...structuredClone(match!), id: "fresh-snug", backfill: false, recallDate: "2026-09-16" };
    const failed = await runAlertJob({ ...base, recalls: [historical, fresh] });
    expect(failed.digests).toBe(0);
    const retried = await runAlertJob({ ...base, recalls: [historical, fresh] });
    expect(retried.digests).toBe(1);
    const digests = sent.filter((message) => message.subject.startsWith("Possible recall"));
    expect(digests).toHaveLength(1);
    expect(digestKeys).toHaveLength(2);
    expect(digestKeys[0]).toBe(digestKeys[1]);
    const third = await runAlertJob({ ...base, recalls: [historical, fresh] });
    expect(third.digests).toBe(0);
  });

  it("limits repeated signups", async () => {
    const base = deps();
    const body = { email: "parent@example.com", followKind: "category", followValue: "toys", adult: true, disclaimer: true };
    for (let attempt = 0; attempt < 5; attempt += 1) {
      expect((await requestAlert(body, "203.0.113.10", base)).code).toBe("accepted");
    }
    expect((await requestAlert(body, "203.0.113.10", base)).code).toBe("limited");
  });

  it("returns busy on signup when the daily email cap is full and sends no confirmation mail", async () => {
    const store = createMemoryStore();
    const bag = mailbox();
    const base = deps(store, bag);
    for (let i = 0; i < DAILY_EMAIL_CAP; i += 1) {
      await takeEmailSlot(store, NOW);
    }
    const result = await requestAlert(
      { email: "new@example.com", followKind: "category", followValue: "toys", adult: true, disclaimer: true },
      "203.0.113.44",
      base,
    );
    expect(result).toMatchObject({ status: 429, code: "busy" });
    expect(bag.sent).toHaveLength(0);
  });

  it("still sends alert digests when the daily form-mail cap is full", async () => {
    const store = createMemoryStore();
    const bag = mailbox();
    const base = deps(store, bag);
    await requestAlert(
      { email: "parent@example.com", followKind: "keyword", followValue: "snug ride", adult: true, disclaimer: true },
      "203.0.113.45",
      base,
    );
    await confirmAlert(tokenFrom(bag.sent[0], "confirm"), "203.0.113.45", base);
    await runAlertJob({ ...base, recalls: [sample({ id: "historical" })] });
    for (let i = 0; i < DAILY_EMAIL_CAP; i += 1) {
      await takeEmailSlot(store, NOW);
    }
    const match = publishedRecords().find((record) => recallHaystack(record).includes("snugride"));
    expect(match).toBeTruthy();
    const fresh = { ...structuredClone(match!), id: "fresh-after-cap", backfill: false, recallDate: "2026-09-16" };
    const job = await runAlertJob({ ...base, recalls: [sample({ id: "historical" }), fresh] });
    expect(job.digests).toBe(1);
    expect(bag.sent.some((message) => message.subject.startsWith("Possible recall"))).toBe(true);
  });
});

describe("csrf", () => {
  it("accepts the browser host when the request URL says localhost", () => {
    const request = new Request("http://localhost:43123/api/alerts/signup", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://127.0.0.1:43123",
        host: "127.0.0.1:43123",
      },
      body: "{}",
    });
    expect(sameOriginPost(request)).toBe(true);
    const cross = new Request("http://127.0.0.1:43123/api/alerts/signup", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "https://evil.example",
        host: "127.0.0.1:43123",
      },
      body: "{}",
    });
    expect(sameOriginPost(cross)).toBe(false);
  });
});

describe("routes", () => {
  it("rejects a cross-site signup and a cron call without the cron secret", async () => {
    const lines: string[] = [];
    vi.spyOn(console, "info").mockImplementation((message) => {
      lines.push(String(message));
    });
    const blocked = await signupPost(
      new Request("https://kidrecall.com/api/alerts/signup", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json",
          origin: "https://evil.example",
        },
        body: JSON.stringify({ email: "parent@example.com", followKind: "category", followValue: "toys", adult: true, disclaimer: true }),
      }),
    );
    expect(blocked.status).toBe(403);

    const closed = await signupPost(
      new Request("https://kidrecall.com/api/alerts/signup", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json",
          origin: "https://kidrecall.com",
        },
        body: JSON.stringify({ email: "parent@example.com", followKind: "category", followValue: "toys", adult: true, disclaimer: true }),
      }),
    );
    expect(closed.status).toBe(503);

    process.env.CRON_SECRET = "cron-secret-value1";
    const cron = await handleCron(new Request("https://kidrecall.com/api/cron/alerts"));
    expect(cron.status).toBe(401);
    const allowed = await handleCron(
      new Request("https://kidrecall.com/api/cron/alerts", {
        headers: { authorization: "Bearer cron-secret-value1" },
      }),
    );
    expect(allowed.status).toBe(200);
    expect(await allowed.json()).toMatchObject({ ok: true, skipped: true });
    expect(lines.join("\n")).toContain("alerts cron skipped: email or database is not configured");
    expect(lines.join("\n")).not.toContain("parent@example.com");
  });

  it("redirects GET without unsubscribing and handles confirm POST and one-click POST", async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "supabase-test-key";
    process.env.RESEND_API_KEY = "resend-test-key";
    process.env.ALERT_TOKEN_SECRET = SECRET;

    const store = createMemoryStore();
    const base = deps(store);
    const sid = "11111111-1111-4111-8111-111111111111";
    await store.insertPending({
      id: sid,
      email: "parent@example.com",
      followKind: "category",
      followValue: "toys",
      followKey: "toys",
      itemBrand: null,
      itemProduct: null,
      itemModel: null,
      disclaimerAcceptedAt: NOW.toISOString(),
      disclaimerVersion: DISCLAIMER_VERSION,
      status: "active",
      createdAt: NOW.toISOString(),
      confirmedAt: NOW.toISOString(),
    });
    const token = signAlertToken({ purpose: "unsubscribe", sid, exp: unsubscribeExpiry(NOW) }, SECRET);
    const unsubSpy = vi.spyOn(alertCron, "handleUnsubscribe").mockImplementation((value) => unsubscribeAlert(value, base));

    const getResponse = await unsubscribeGet(
      new Request(`https://kidrecall.com/api/alerts/unsubscribe?token=${encodeURIComponent(token)}`),
    );
    expect(getResponse.status).toBe(303);
    expect(getResponse.headers.get("location")).toBe(`/alerts/unsubscribe?token=${encodeURIComponent(token)}`);
    expect(getResponse.headers.get("cache-control")).toBe("no-store");
    expect(await store.getById(sid)).toBeTruthy();
    expect(unsubSpy).not.toHaveBeenCalled();

    const crossSite = await unsubscribePost(
      new Request("https://kidrecall.com/api/alerts/unsubscribe", {
        method: "POST",
        headers: {
          "content-type": "application/x-www-form-urlencoded",
          origin: "https://evil.example",
        },
        body: `confirm=yes&token=${encodeURIComponent(token)}`,
      }),
    );
    expect(crossSite.status).toBe(403);
    expect(await store.getById(sid)).toBeTruthy();

    const confirm = await unsubscribePost(
      new Request("https://kidrecall.com/api/alerts/unsubscribe", {
        method: "POST",
        headers: {
          "content-type": "application/x-www-form-urlencoded",
          origin: "https://kidrecall.com",
          host: "kidrecall.com",
        },
        body: `confirm=yes&token=${encodeURIComponent(token)}`,
      }),
    );
    expect(confirm.status).toBe(303);
    expect(confirm.headers.get("location")).toBe("/alerts/unsubscribed?result=removed");
    expect(await store.getById(sid)).toBeNull();

    await store.insertPending({
      id: sid,
      email: "parent@example.com",
      followKind: "category",
      followValue: "toys",
      followKey: "toys",
      itemBrand: null,
      itemProduct: null,
      itemModel: null,
      disclaimerAcceptedAt: NOW.toISOString(),
      disclaimerVersion: DISCLAIMER_VERSION,
      status: "active",
      createdAt: NOW.toISOString(),
      confirmedAt: NOW.toISOString(),
    });
    const oneClick = await unsubscribePost(
      new Request(`https://kidrecall.com/api/alerts/unsubscribe?token=${encodeURIComponent(token)}`, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: "List-Unsubscribe=One-Click",
      }),
    );
    expect(oneClick.status).toBe(200);
    expect(await store.getById(sid)).toBeNull();
    unsubSpy.mockRestore();
  });

  it("accepts the one-click unsubscribe POST shape only with the header body", async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "supabase-test-key";
    process.env.RESEND_API_KEY = "resend-test-key";
    process.env.ALERT_TOKEN_SECRET = SECRET;
    const missing = await unsubscribePost(
      new Request("https://kidrecall.com/api/alerts/unsubscribe?token=abc.def", {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: "List-Unsubscribe=One-Click",
      }),
    );
    expect(missing.status).toBe(400);
    const wrong = await confirmPost(
      new Request("https://kidrecall.com/api/alerts/confirm", {
        method: "POST",
        headers: { "content-type": "text/plain", origin: "https://kidrecall.com", accept: "application/json" },
        body: "token=abc",
      }),
    );
    expect(wrong.status).toBe(403);
  });
});

describe("informational alert mail", () => {
  it("uses only recall, official notice, and unsubscribe links, plus the confirm link", async () => {
    const omitted = await sentAlertPair(null);
    for (const message of [omitted.confirmation, omitted.digest]) {
      expect(message.text.trimEnd().endsWith(DISCLAIMER_SHORT)).toBe(true);
      expect(message.text).not.toContain("PO Box 1, Example City");
      expect(message.html).not.toContain("PO Box 1, Example City");
    }
    assertInformationalLinks(omitted.confirmation, "confirm");
    assertInformationalLinks(omitted.digest, "digest");

    const printed = await sentAlertPair("PO Box 1, Example City");
    for (const message of [printed.confirmation, printed.digest]) {
      expect(message.text).toContain("KidRecall\nPO Box 1, Example City");
      expect(message.html).toContain("KidRecall<br>PO Box 1, Example City");
    }
    assertInformationalLinks(printed.confirmation, "confirm");
    assertInformationalLinks(printed.digest, "digest");
  });
});

describe("mail and database clients", () => {
  it("sends through Resend with that key only", async () => {
    process.env.RESEND_API_KEY = "resend-test-key";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "supabase-test-key";
    const calls: Array<{ url: string; authorization: string | null; idempotency: string | null }> = [];
    const message = digestMail({
      to: "parent@example.com",
      follows: [
        {
          label: "Toys",
          unsubscribeUrl: "https://kidrecall.com/alerts/unsubscribe?token=abc.def",
          listUnsubscribeUrl: "https://kidrecall.com/api/alerts/unsubscribe?token=abc.def",
        },
      ],
      recalls: [
        {
          title: "Example toy",
          dateLabel: "September 16, 2026",
          recallUrl: "https://kidrecall.com/recall/example",
          officialUrl: "https://www.cpsc.gov/Recalls",
          severityLabel: "High",
          matchNote: "possible",
        },
      ],
      manageUrl: "https://kidrecall.com/alerts/manage?token=abc.def",
      postalAddress: null,
      idempotencyKey: "digest-key",
    });
    await sendWithResend(message, async (url, init) => {
      const headers = new Headers(init?.headers);
      calls.push({
        url: String(url),
        authorization: headers.get("authorization"),
        idempotency: headers.get("idempotency-key"),
      });
      return new Response("{}", { status: 200 });
    });
    expect(calls[0].url).toBe("https://api.resend.com/emails");
    expect(calls[0].authorization).toBe("Bearer resend-test-key");
    expect(calls[0].idempotency).toBe("digest-key");
    expect(message.text).not.toMatch(/amazon/i);
  });

  it("calls Supabase with the service role key and not the cron secret", async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "supabase-test-key";
    process.env.CRON_SECRET = "cron-secret-value1";
    const calls: Array<{ url: string; authorization: string | null; apikey: string | null }> = [];
    const store = createSupabaseStore(async (url, init) => {
      const headers = new Headers(init?.headers);
      calls.push({
        url: String(url),
        authorization: headers.get("authorization"),
        apikey: headers.get("apikey"),
      });
      return new Response("[]", { status: 200 });
    });
    await store.listActive();
    expect(calls[0].url.startsWith("https://example.supabase.co/rest/v1/alert_subscriptions")).toBe(true);
    expect(calls[0].authorization).toBe("Bearer supabase-test-key");
    expect(calls[0].apikey).toBe("supabase-test-key");
    expect(calls[0].authorization).not.toContain("cron-secret");
  });
});

describe("signup form and privacy copy", () => {
  it("shows a coming-soon state with no email field when alerts are closed", () => {
    const html = renderToStaticMarkup(
      createElement(AlertSignup, { enabled: false, preset: { categorySlug: "toys" } }),
    );
    expect(html).toContain("Alerts coming soon");
    expect(html).not.toContain('type="email"');
  });

  it("asks for an email, a follow target, and an adult confirmation", () => {
    const html = renderToStaticMarkup(
      createElement(AlertSignup, { enabled: true, preset: { categorySlug: "toys" } }),
    );
    expect(html).toContain('type="email"');
    expect(html).toContain("I am 18 or older");
    expect(html).toContain("best-effort service");
    expect(html).toContain("A model number gives better matching");
    expect(html).toContain('name="category"');
    expect(html).toContain('name="itemBrand"');
    expect(html).toContain("Do not enter a child");
    expect(html).not.toContain('name="name"');
    expect(html).toContain('action="/api/alerts/signup"');
    expect(html.toLowerCase()).not.toContain("safe");
  });

  it("describes the stored fields and how to delete them", () => {
    const html = renderToStaticMarkup(createElement(PrivacyPage));
    expect(html).toContain("How to delete it");
    expect(html).toContain("email address");
    expect(html).toContain("one-click unsubscribe");
    expect(html).toContain("product keyword");
    expect(html).toContain("model number");
    expect(html).toContain("delete all data");
    expect(html.toLowerCase()).not.toContain("birthdate stored");
    expect(html.toLowerCase()).not.toMatch(/\bsafe\b/);
  });

  it("puts the no-guarantee notice on the terms page", () => {
    const html = renderToStaticMarkup(createElement(TermsPage));
    expect(html).toContain(DISCLAIMER_ACCEPTANCE);
    expect(html).toContain(DISCLAIMER_SHORT);
    expect(html.toLowerCase()).not.toMatch(/\bsafe\b/);
  });
});

describe("migration", () => {
  it("enables row level security on every alert table and adds no public policy", () => {
    const sql = readFileSync("supabase/migrations/20261016180000_alert_subscriptions.sql", "utf8").toLowerCase();
    expect(sql).not.toContain("create policy");
    for (const table of [
      "alert_subscriptions",
      "alert_deliveries",
      "alert_seen_recalls",
      "alert_job_state",
      "alert_rate_limits",
    ]) {
      expect(sql).toContain(`alter table public.${table} enable row level security`);
      expect(sql).toContain(`alter table public.${table} force row level security`);
      expect(sql).toContain(`revoke all on table public.${table} from public, anon, authenticated`);
    }
    expect(sql).toContain("grant execute on function public.alert_bump_rate_limit(text, integer, integer) to service_role");
  });

  it("adds item columns and the disclaimer without a public policy", () => {
    const sql = readFileSync("supabase/migrations/20261016203000_alert_items_and_disclaimer.sql", "utf8").toLowerCase();
    expect(sql).not.toContain("create policy");
    expect(sql).not.toContain("disable row level security");
    expect(sql).toContain("add column item_brand text");
    expect(sql).toContain("add column item_product text");
    expect(sql).toContain("add column item_model text");
    expect(sql).toContain("add column disclaimer_accepted_at timestamptz");
    expect(sql).toContain("add column disclaimer_version text");
    expect(sql).toContain("follow_kind in ('category', 'brand', 'keyword', 'item')");
    expect(sql).toContain("existing >= 20");
    expect(sql).toContain("revoke all on function public.alert_enforce_follow_cap() from public, anon, authenticated");
    expect(sql).toContain("grant execute on function public.alert_enforce_follow_cap() to service_role");
  });
});

describe("disclaimer, several follows, and manage links", () => {
  it("rejects a signup that does not accept the notice and stores the version when it does", async () => {
    const store = createMemoryStore();
    const base = deps(store);
    const missing = await requestAlert(
      { email: "parent@example.com", adult: true, categories: ["toys"], items: [] },
      "203.0.113.20",
      base,
    );
    expect(missing).toEqual({ status: 400, code: "invalid" });
    expect(await store.listByEmail("parent@example.com")).toEqual([]);

    const accepted = await requestAlert(
      {
        email: "parent@example.com",
        adult: true,
        disclaimer: true,
        categories: ["toys", "strollers"],
        items: [{ brand: "Graco", product: "SnugRide", model: "NWL0001630143" }],
      },
      "203.0.113.20",
      base,
    );
    expect(accepted.code).toBe("accepted");
    expect(base.sent).toHaveLength(1);
    expect(base.sent[0].text).toContain("Toys");
    expect(base.sent[0].text).toContain("Strollers");
    expect(base.sent[0].text).toContain("Graco SnugRide");
    expect(base.sent[0].text).toContain(DISCLAIMER_SHORT);
    expect(base.sent[0].text).toContain("/alerts/manage?token=");
    expect(base.sent[0].html).not.toMatch(/amazon|facebook|doubleclick|affiliate/i);
    const rows = await store.listByEmail("parent@example.com");
    expect(rows).toHaveLength(3);
    expect(rows.every((row) => row.status === "pending")).toBe(true);
    expect(rows.every((row) => row.disclaimerVersion === DISCLAIMER_VERSION)).toBe(true);
    expect(rows.every((row) => row.disclaimerAcceptedAt === NOW.toISOString())).toBe(true);

    await confirmAlert(tokenFrom(base.sent[0], "confirm"), "203.0.113.20", base);
    expect((await store.listByEmail("parent@example.com")).every((row) => row.status === "active")).toBe(true);
  });

  it("stops a 21st follow and deletes every row for the email", async () => {
    const store = createMemoryStore();
    const base = deps(store);
    const items = Array.from({ length: 20 }, (_, index) => ({
      brand: "Graco",
      product: `SnugRide ${index + 10}`,
      model: `NW${String(index + 1000)}`,
    }));
    expect(
      (
        await requestAlert(
          { email: "parent@example.com", adult: true, disclaimer: true, categories: [], items },
          "203.0.113.21",
          base,
        )
      ).code,
    ).toBe("accepted");
    expect(await store.listByEmail("parent@example.com")).toHaveLength(20);
    const extra = await requestAlert(
      {
        email: "parent@example.com",
        adult: true,
        disclaimer: true,
        categories: [],
        items: [{ brand: "Evenflo", product: "Litemax", model: "257018873S" }],
      },
      "203.0.113.22",
      base,
    );
    expect(extra.code).toBe("cap");
    expect(await store.listByEmail("parent@example.com")).toHaveLength(20);

    await confirmAlert(tokenFrom(base.sent[0], "confirm"), "203.0.113.21", base);
    const removed = await changeAlerts(
      { token: tokenFrom(base.sent[0], "manage"), action: "remove", id: (await store.listByEmail("parent@example.com"))[0]?.id },
      "203.0.113.21",
      base,
    );
    expect(removed.code).toBe("removed");
    expect(await store.listByEmail("parent@example.com")).toHaveLength(19);

    const wiped = await changeAlerts(
      { token: removed.token, action: "delete", confirm: true },
      "203.0.113.21",
      base,
    );
    expect(wiped.code).toBe("deleted");
    expect(await store.listByEmail("parent@example.com")).toEqual([]);
  });

  it("emails a manage link without saying whether the address is new", async () => {
    const store = createMemoryStore();
    const base = deps(store);
    const unknown = await requestManageLink({ email: "missing@example.com" }, "203.0.113.23", base);
    expect(unknown).toEqual({ status: 200, code: "sent" });
    expect(base.sent).toHaveLength(0);

    await requestAlert(
      { email: "parent@example.com", followKind: "category", followValue: "toys", adult: true, disclaimer: true },
      "203.0.113.23",
      base,
    );
    const known = await requestManageLink({ email: "parent@example.com" }, "203.0.113.24", base);
    expect(known.code).toBe("sent");
    const manageMail = base.sent.find((message) => message.subject.startsWith("Your KidRecall manage"));
    expect(manageMail?.text).toContain(DISCLAIMER_SHORT);
    expect(manageMail?.text).not.toMatch(/amazon|affiliate/i);

    const expired = signAlertToken(
      { purpose: "manage", sid: (await store.listByEmail("parent@example.com"))[0]!.id, exp: 1_000 },
      SECRET,
    );
    const denied = await changeAlerts({ token: expired, action: "delete", confirm: true }, "203.0.113.24", base);
    expect(denied.code).toBe("invalid");
    expect(await store.listByEmail("parent@example.com")).toHaveLength(1);
  });

  it("renders no follows unless the manage link is valid", async () => {
    const hidden = renderToStaticMarkup(
      createElement(ManageAlerts, {
        enabled: true,
        access: "request",
        follows: [{ id: "11111111-1111-4111-8111-111111111111", label: "Graco SnugRide model NWL0001630143", status: "active" }],
        email: "parent@example.com",
      }),
    );
    expect(hidden).not.toContain("Graco SnugRide");
    expect(hidden).not.toContain("parent@example.com");
    expect(hidden).toContain(DISCLAIMER_SHORT);
    expect(hidden).toContain('type="email"');

    const closed = renderToStaticMarkup(createElement(ManageAlerts, { enabled: false, access: "closed" }));
    expect(closed).not.toContain('type="email"');

    const page = renderToStaticMarkup(await ManageAlertsPage({ searchParams: Promise.resolve({}) }));
    expect(page).toContain("Alerts coming soon");
    expect(page).not.toContain('type="email"');

    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "supabase-test-key";
    process.env.RESEND_API_KEY = "resend-test-key";
    process.env.ALERT_TOKEN_SECRET = SECRET;
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const invalid = renderToStaticMarkup(
      await ManageAlertsPage({ searchParams: Promise.resolve({ token: "not-a-token" }) }),
    );
    expect(invalid).not.toContain("parent@example.com");
    expect(invalid).toContain("not valid");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("labels a name-only item as a possible match and a model number on its own", async () => {
    const store = createMemoryStore();
    const base = deps(store);
    const graco = publishedRecords().find((record) => record.id === "nhtsa-26c003000");
    expect(graco).toBeTruthy();
    const historical = { ...structuredClone(graco!), id: "historical-graco", backfill: false };
    const fresh = { ...structuredClone(graco!), id: "fresh-graco", backfill: false };
    await requestAlert(
      {
        email: "parent@example.com",
        adult: true,
        disclaimer: true,
        categories: [],
        items: [{ brand: "Graco", product: "SnugRide", model: "" }],
      },
      "203.0.113.30",
      base,
    );
    await confirmAlert(tokenFrom(base.sent[0], "confirm"), "203.0.113.30", base);
    await runAlertJob({ ...base, recalls: [historical] });
    const named = await runAlertJob({ ...base, recalls: [historical, fresh] });
    expect(named.digests).toBe(1);
    const possible = base.sent.find((message) => message.subject.startsWith("Possible recall"));
    expect(possible?.text).toContain("Possible match");
    expect(possible?.text).toContain(DISCLAIMER_SHORT);

    const modelStore = createMemoryStore();
    const modelBase = deps(modelStore);
    await requestAlert(
      {
        email: "parent@example.com",
        adult: true,
        disclaimer: true,
        categories: [],
        items: [{ brand: "Graco", product: "SnugRide", model: "NWL0001630143" }],
      },
      "203.0.113.31",
      modelBase,
    );
    await confirmAlert(tokenFrom(modelBase.sent[0], "confirm"), "203.0.113.31", modelBase);
    await runAlertJob({ ...modelBase, recalls: [historical] });
    const modeled = await runAlertJob({ ...modelBase, recalls: [historical, fresh] });
    expect(modeled.digests).toBe(1);
    const strong = modelBase.sent.find((message) => message.subject.startsWith("Model number"));
    expect(strong?.text).toContain("Model number match");
    expect(strong?.text.toLowerCase()).not.toContain("possible match");
    expect(strong?.text).not.toContain("your item is recalled");
    expect(strong?.text).toContain(DISCLAIMER_SHORT);
  });
});

describe("logs", () => {
  it("drops an email address instead of writing it", () => {
    const lines: string[] = [];
    vi.spyOn(console, "info").mockImplementation((message) => {
      lines.push(String(message));
    });
    logAlert("example", { note: "parent@example.com", count: 1 });
    expect(lines[0]).toContain("[redacted]");
    expect(lines[0]).not.toContain("parent@example.com");
    expect(lines[0]).not.toContain("@");
  });
});
