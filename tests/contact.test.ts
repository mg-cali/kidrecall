import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import ContactPage from "@/app/contact/page";
import DisclosuresPage from "@/app/disclosures/page";
import FaqPage from "@/app/faq/page";
import { POST } from "@/app/api/contact/route";
import { FooterNav } from "@/components/chrome";
import { clientIp, rateBucket } from "@/lib/alerts/http";
import { createMemoryStore } from "@/lib/alerts/memory-store";
import { CONTACT_LIMIT, CONTACT_WINDOW_MS, allowContact, contactIpHash, resetContactRateLimit } from "@/lib/contact/rate-limit";
import { handleContactPost } from "@/lib/contact/post";
import { DAILY_EMAIL_CAP, takeEmailSlot } from "@/lib/email-budget";
import { contactClientIp, sameOriginContactPost } from "@/lib/contact/request";
import { CONTACT_FROM, PLEASE_EMAIL, SUPPORT_EMAIL } from "@/lib/contact/topics";
import { parseContactForm } from "@/lib/contact/validate";
import { FAQ_ITEMS, faqJsonLd } from "@/lib/faq";

vi.mock("next/headers", () => ({
  headers: async () => ({
    get: (name: string) => (name === "x-nonce" ? "test-nonce" : null),
  }),
}));

const originalKey = process.env.RESEND_API_KEY;

function formRequest(
  fields: Record<string, string>,
  headers: Record<string, string> = {},
): Request {
  return new Request("https://kidrecall.com/api/contact", {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
      origin: "https://kidrecall.com",
      host: "kidrecall.com",
      ...headers,
    },
    body: new URLSearchParams(fields).toString(),
  });
}

const validFields = {
  name: "Ada Lovelace",
  email: "Parent@Example.com",
  topic: "general",
  message: "The date on a crib recall looks off.",
};

beforeEach(() => {
  resetContactRateLimit();
  delete process.env.RESEND_API_KEY;
  delete process.env.VERCEL;
  delete process.env.TRUST_PROXY;
});

afterEach(() => {
  vi.unstubAllGlobals();
  if (originalKey === undefined) delete process.env.RESEND_API_KEY;
  else process.env.RESEND_API_KEY = originalKey;
  delete process.env.VERCEL;
  delete process.env.TRUST_PROXY;
  resetContactRateLimit();
});

describe("contact form parsing", () => {
  it("accepts an optional name and the four topics", () => {
    for (const topic of ["general", "report a recall issue", "press", "privacy request"]) {
      const parsed = parseContactForm(new URLSearchParams({ ...validFields, name: "", topic }));
      expect(parsed.ok).toBe(true);
      if (parsed.ok && !parsed.honeypot) {
        expect(parsed.value.topic).toBe(topic);
        expect(parsed.value.email).toBe("parent@example.com");
        expect(parsed.value.name).toBe("");
      }
    }
  });

  it("rejects a bad email, topic, name, or empty message", () => {
    expect(parseContactForm(new URLSearchParams({ ...validFields, email: "not-an-email" }))).toMatchObject({
      ok: false,
      error: "email",
    });
    expect(parseContactForm(new URLSearchParams({ ...validFields, topic: "spam" }))).toMatchObject({
      ok: false,
      error: "topic",
    });
    expect(parseContactForm(new URLSearchParams({ ...validFields, name: "A".repeat(81) }))).toMatchObject({
      ok: false,
      error: "name",
    });
    expect(parseContactForm(new URLSearchParams({ ...validFields, message: "   " }))).toMatchObject({
      ok: false,
      error: "message",
    });
    expect(parseContactForm(new URLSearchParams({ ...validFields, email: "a\nb@example.com" }))).toMatchObject({
      ok: false,
      error: "email",
    });
  });

  it("treats a filled honeypot as a bot and does not validate the rest", () => {
    const parsed = parseContactForm(new URLSearchParams({ company: "Acme", email: "nope" }));
    expect(parsed).toEqual({ ok: true, honeypot: true });
  });
});

describe("contact rate limit", () => {
  it("hashes the address and blocks the next try in the same hour", () => {
    const hash = contactIpHash("203.0.113.8");
    expect(hash).toHaveLength(32);
    expect(hash).not.toContain("203.0.113.8");
    for (let i = 0; i < CONTACT_LIMIT; i += 1) expect(allowContact(hash, 1_000)).toBe(true);
    expect(allowContact(hash, 1_000)).toBe(false);
    expect(allowContact(hash, 1_000 + 60 * 60 * 1000)).toBe(true);
  });

  it("ignores forwarded addresses unless the proxy is trusted", () => {
    const spoofed = new Request("https://kidrecall.com/api/contact", {
      headers: { "x-forwarded-for": "203.0.113.8, 10.0.0.1", "x-real-ip": "203.0.113.9" },
    });
    expect(contactClientIp(spoofed)).toBe("unknown");
    expect(clientIp(spoofed)).toBe("unknown");

    process.env.TRUST_PROXY = "1";
    expect(contactClientIp(spoofed)).toBe("203.0.113.8");
    const mailed = new Request("https://kidrecall.com/api/contact", {
      headers: { "x-forwarded-for": "person@example.com", "x-real-ip": "203.0.113.9" },
    });
    expect(contactClientIp(mailed)).toBe("203.0.113.9");
    const onlyForwarded = new Request("https://kidrecall.com/api/contact", {
      headers: { "x-forwarded-for": "198.51.100.4, 10.0.0.1" },
    });
    expect(clientIp(onlyForwarded)).toBe("198.51.100.4");

    delete process.env.TRUST_PROXY;
    process.env.VERCEL = "1";
    const onVercel = new Request("https://kidrecall.com/api/contact", {
      headers: {
        "x-forwarded-for": "203.0.113.8",
        "x-vercel-forwarded-for": "192.0.2.20, 10.0.0.2",
      },
    });
    expect(contactClientIp(onVercel)).toBe("192.0.2.20");
    expect(clientIp(onVercel)).toBe("192.0.2.20");
    const missingVercelHeader = new Request("https://kidrecall.com/api/contact", {
      headers: { "x-forwarded-for": "203.0.113.8" },
    });
    expect(clientIp(missingVercelHeader)).toBe("unknown");
  });
});

describe("contact route", () => {
  it("rejects a cross-site post", async () => {
    const response = await POST(formRequest(validFields, { origin: "https://evil.example" }));
    expect(response.status).toBe(403);
    expect(sameOriginContactPost(formRequest(validFields, { origin: "https://evil.example" }))).toBe(false);
  });

  it("does not call Resend or store the message when the key is unset", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const response = await POST(formRequest(validFields));
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("/contact?error=unconfigured");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sends to support with reply-to set to the sender", async () => {
    process.env.RESEND_API_KEY = "test-key";
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const response = await POST(formRequest({ ...validFields, message: "Hello <script>alert(1)</script>" }));
    expect(response.headers.get("location")).toBe("/contact?sent=1");
    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.resend.com/emails");
    expect(new Headers(init.headers).get("authorization")).toBe("Bearer test-key");
    const body = JSON.parse(String(init.body)) as {
      from: string;
      to: string[];
      reply_to: string;
      subject: string;
      text: string;
      html: string;
    };
    expect(body.from).toBe(CONTACT_FROM);
    expect(body.from).toContain("hello@kidrecall.com");
    expect(body.to).toEqual([SUPPORT_EMAIL]);
    expect(body.reply_to).toBe("parent@example.com");
    expect(body.subject).toBe("KidRecall contact: General");
    expect(body.text).toContain("Hello <script>alert(1)</script>");
    expect(body.html).toContain("&lt;script&gt;");
    expect(body.html).not.toContain("<script>");
  });

  it("pretends a honeypot succeeded and does not send mail", async () => {
    process.env.RESEND_API_KEY = "test-key";
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const response = await POST(formRequest({ ...validFields, company: "Acme Bots" }));
    expect(response.headers.get("location")).toBe("/contact?sent=1");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("stops answering after the hourly limit", async () => {
    for (let i = 0; i < CONTACT_LIMIT; i += 1) {
      const response = await POST(formRequest({ ...validFields, email: "bad" }));
      expect(response.headers.get("location")).toBe("/contact?error=email");
    }
    const blocked = await POST(formRequest(validFields));
    expect(blocked.headers.get("location")).toBe("/contact?error=rate");
  });

  it("enforces the hourly limit through the database store when tests pass one in", async () => {
    process.env.RESEND_API_KEY = "test-key";
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const store = createMemoryStore();
    const now = new Date("2026-10-16T12:00:00.000Z");
    for (let i = 0; i < CONTACT_LIMIT; i += 1) {
      await store.bumpRate(rateBucket("contact-ip", "unknown"), CONTACT_LIMIT, CONTACT_WINDOW_MS, now.getTime());
    }
    const blocked = await handleContactPost(formRequest(validFields), { store, now });
    expect(blocked.headers.get("location")).toBe("/contact?error=rate");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("falls back to the in-memory hourly limit when alerts are not configured", async () => {
    const hash = rateBucket("contact-ip", "203.0.113.8");
    for (let i = 0; i < CONTACT_LIMIT; i += 1) expect(allowContact(hash, 1_000)).toBe(true);
    expect(allowContact(hash, 1_000)).toBe(false);
  });
});

describe("contact daily email cap", () => {
  const now = new Date("2026-10-16T14:00:00.000Z");

  async function fillDailyCap(store: ReturnType<typeof createMemoryStore>, count = DAILY_EMAIL_CAP) {
    for (let i = 0; i < count; i += 1) {
      expect(await takeEmailSlot(store, now)).toBe(true);
    }
  }

  it("redirects to error=busy after the daily cap and does not call Resend", async () => {
    process.env.RESEND_API_KEY = "test-key";
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const store = createMemoryStore();
    await fillDailyCap(store);
    const response = await handleContactPost(formRequest(validFields), { store, now });
    expect(response.headers.get("location")).toBe("/contact?error=busy");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("does not send when the daily cap cannot be checked", async () => {
    process.env.RESEND_API_KEY = "test-key";
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const store = createMemoryStore();
    const daily = rateBucket("email-daily", now.toISOString().slice(0, 10));
    const original = store.bumpRate.bind(store);
    store.bumpRate = async (bucket, limit, windowMs, nowMs) => {
      if (bucket === daily) throw new Error("database unavailable");
      return original(bucket, limit, windowMs, nowMs);
    };
    const response = await handleContactPost(formRequest(validFields), { store, now });
    expect(response.headers.get("location")).toBe("/contact?error=send");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("resets the daily counter on the next UTC day", async () => {
    const store = createMemoryStore();
    await fillDailyCap(store);
    expect(await takeEmailSlot(store, now)).toBe(false);
    expect(await takeEmailSlot(store, new Date("2026-10-17T00:00:00.000Z"))).toBe(true);
  });

  it("does not spend the daily budget on invalid submissions or honeypot hits", async () => {
    process.env.RESEND_API_KEY = "test-key";
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const store = createMemoryStore();
    await fillDailyCap(store, DAILY_EMAIL_CAP - 1);
    const invalid = await handleContactPost(formRequest({ ...validFields, email: "bad" }), { store, now });
    expect(invalid.headers.get("location")).toBe("/contact?error=email");
    expect(fetchMock).not.toHaveBeenCalled();
    const honeypot = await handleContactPost(formRequest({ ...validFields, company: "Acme Bots" }), { store, now });
    expect(honeypot.headers.get("location")).toBe("/contact?sent=1");
    expect(fetchMock).not.toHaveBeenCalled();
    const valid = await handleContactPost(formRequest(validFields), { store, now });
    expect(valid.headers.get("location")).toBe("/contact?sent=1");
    expect(fetchMock).toHaveBeenCalledOnce();
    const blocked = await handleContactPost(formRequest(validFields), { store, now });
    expect(blocked.headers.get("location")).toBe("/contact?error=busy");
  });
});

describe("standard pages", () => {
  it("shows the email fallback only when Resend is not configured", async () => {
    delete process.env.RESEND_API_KEY;
    const closed = renderToStaticMarkup(await ContactPage({ searchParams: Promise.resolve({}) }));
    expect(closed).toContain(PLEASE_EMAIL);
    expect(closed).toContain(`mailto:${SUPPORT_EMAIL}`);
    expect(closed).toContain("Or email support@kidrecall.com");
    expect(closed).toContain('data-mail-ready="false"');

    process.env.RESEND_API_KEY = "test-key";
    const open = renderToStaticMarkup(await ContactPage({ searchParams: Promise.resolve({}) }));
    expect(open).not.toContain(PLEASE_EMAIL);
    expect(open).toContain('data-mail-ready="true"');
    expect(open).toContain("Report a recall issue");
  });

  it("publishes FAQ answers and FAQPage JSON-LD", async () => {
    const html = renderToStaticMarkup(await FaqPage());
    expect(html).toContain('type="application/ld+json"');
    expect(html).toContain('nonce="test-nonce"');
    const json = faqJsonLd();
    expect(json).toContain('"@type":"FAQPage"');
    for (const item of FAQ_ITEMS) {
      expect(html).toContain(item.question);
      expect(json).toContain(item.question);
    }
    expect(json).toContain("best-effort");
    expect(json.toLowerCase()).not.toMatch(/\bsafe\b/);
  });

  it("states the affiliate, agency, and best-effort disclosures", () => {
    const html = renderToStaticMarkup(DisclosuresPage());
    expect(html).toContain("at no extra cost to you");
    expect(html).toContain("not affiliated with the U.S. CPSC or NHTSA");
    expect(html).toContain("best-effort and is not guaranteed");
    expect(html.toLowerCase()).not.toMatch(/\bsafe\b/);
  });

  it("links the footer to the standard pages", () => {
    const html = renderToStaticMarkup(FooterNav());
    expect(html).toContain('href="/about"');
    expect(html).toContain("How we check");
    expect(html).toContain('href="/methodology"');
    expect(html).toContain('href="/faq"');
    expect(html).toContain('href="/contact"');
    expect(html).toContain('href="/privacy"');
    expect(html).toContain('href="/terms"');
    expect(html).toContain('href="/disclosures"');
    expect(html).toContain('href="/alerts/manage"');
  });
});
