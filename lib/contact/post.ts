import { alertsConfigured } from "@/lib/alerts/config";
import { rateBucket } from "@/lib/alerts/http";
import { createSupabaseStore } from "@/lib/alerts/supabase-store";
import type { AlertStore } from "@/lib/alerts/store";
import { CONTACT_LIMIT, CONTACT_WINDOW_MS, allowContact } from "@/lib/contact/rate-limit";
import { contactClientIp } from "@/lib/contact/request";
import { sendContactMail } from "@/lib/contact/send";
import { parseContactForm } from "@/lib/contact/validate";
import { takeEmailSlot } from "@/lib/email-budget";

const MAX_BODY = 20_000;

export interface ContactPostDeps {
  store?: AlertStore;
  now?: Date;
}

function redirectTo(path: string): Response {
  return new Response(null, {
    status: 303,
    headers: {
      location: path,
      "cache-control": "no-store",
    },
  });
}

async function contactHourAllowed(ip: string, deps: ContactPostDeps): Promise<boolean> {
  const nowMs = (deps.now ?? new Date()).getTime();
  const bucket = rateBucket("contact-ip", ip);
  if (deps.store) {
    return deps.store.bumpRate(bucket, CONTACT_LIMIT, CONTACT_WINDOW_MS, nowMs);
  }
  if (alertsConfigured()) {
    try {
      const store = createSupabaseStore();
      return await store.bumpRate(bucket, CONTACT_LIMIT, CONTACT_WINDOW_MS, nowMs);
    } catch {
      console.info("contact rate limit: database unavailable, using in-memory fallback");
      return allowContact(bucket, nowMs);
    }
  }
  return allowContact(bucket, nowMs);
}

async function contactDailySlot(deps: ContactPostDeps): Promise<"ok" | "busy" | "closed" | "skip"> {
  const now = deps.now ?? new Date();
  try {
    if (deps.store) return (await takeEmailSlot(deps.store, now)) ? "ok" : "busy";
    if (alertsConfigured()) {
      const store = createSupabaseStore();
      return (await takeEmailSlot(store, now)) ? "ok" : "busy";
    }
  } catch {
    console.info("contact email budget: database unavailable, not sending");
    return "closed";
  }
  return "skip";
}

export async function handleContactPost(request: Request, deps: ContactPostDeps = {}): Promise<Response> {
  const ip = contactClientIp(request);
  if (!(await contactHourAllowed(ip, deps))) {
    return redirectTo("/contact?error=rate");
  }
  const raw = await request.text();
  if (raw.length > MAX_BODY) return redirectTo("/contact?error=message");
  const parsed = parseContactForm(new URLSearchParams(raw));
  if (parsed.ok && parsed.honeypot) return redirectTo("/contact?sent=1");
  if (!parsed.ok) return redirectTo(`/contact?error=${parsed.error}`);

  const slot = await contactDailySlot(deps);
  if (slot === "busy") return redirectTo("/contact?error=busy");
  if (slot === "closed") return redirectTo("/contact?error=send");

  const result = await sendContactMail(parsed.value);
  if (result === "sent") return redirectTo("/contact?sent=1");
  if (result === "unconfigured") return redirectTo("/contact?error=unconfigured");
  return redirectTo("/contact?error=send");
}
