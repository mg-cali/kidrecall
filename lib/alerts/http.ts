import { createHash } from "node:crypto";
import { publicSiteUrl } from "@/lib/alerts/config";
import { signupFromForm } from "@/lib/alerts/validate";

export function wantsJson(request: Request): boolean {
  return (request.headers.get("accept") ?? "").includes("application/json");
}

function flagOn(name: string): boolean {
  return process.env[name]?.trim() === "1";
}

/** First address in a proxy list. An email or a very long value is not an address. */
function firstAddress(header: string | null): string {
  const first = header?.split(",")[0]?.trim() ?? "";
  if (!first || first.length > 64 || first.includes("@")) return "";
  return first;
}

/**
 * Address used for rate limits. A client can set X-Forwarded-For, so that
 * header and X-Real-IP are ignored unless TRUST_PROXY=1. On Vercel
 * (VERCEL=1) the platform overwrites x-vercel-forwarded-for, and that
 * value is used instead.
 */
export function clientIp(request: Request): string {
  if (flagOn("VERCEL")) {
    const vercel = firstAddress(request.headers.get("x-vercel-forwarded-for"));
    if (vercel) return vercel;
  }
  if (flagOn("TRUST_PROXY")) {
    return firstAddress(request.headers.get("x-forwarded-for")) || firstAddress(request.headers.get("x-real-ip")) || "unknown";
  }
  return "unknown";
}

export function rateBucket(label: string, value: string): string {
  return createHash("sha256").update(`${label}|${value}`).digest("hex").slice(0, 32);
}

/** Browser CSRF check. A cross-site form cannot set our Origin. */
export function sameOriginPost(request: Request): boolean {
  if (request.method !== "POST") return false;
  const contentType = (request.headers.get("content-type") ?? "").toLowerCase();
  const json = contentType.includes("application/json");
  const form = contentType.includes("application/x-www-form-urlencoded");
  if (!json && !form) return false;
  if (request.headers.get("sec-fetch-site") === "cross-site") return false;
  const origin = request.headers.get("origin");
  if (!origin) return false;
  let originUrl: URL;
  try {
    originUrl = new URL(origin);
  } catch {
    return false;
  }
  if (originUrl.origin !== origin) return false;
  // Next may report the request URL as localhost while the browser used 127.0.0.1.
  // Compare with the Host header the browser sent. Do not trust x-forwarded-host:
  // a page can set that header on fetch, which would defeat this check.
  const hosts = [new URL(request.url).host, request.headers.get("host") ?? ""];
  if (hosts.includes(originUrl.host)) return true;
  try {
    return originUrl.host === new URL(publicSiteUrl()).host;
  } catch {
    return false;
  }
}

export async function readSignupPayload(request: Request): Promise<unknown> {
  const raw = await request.text();
  if (raw.length > 16_000) return null;
  const contentType = (request.headers.get("content-type") ?? "").toLowerCase();
  if (contentType.includes("application/json")) {
    try {
      return JSON.parse(raw) as unknown;
    } catch {
      return null;
    }
  }
  return signupFromForm(new URLSearchParams(raw));
}

export function respond(request: Request, status: number, code: string, location: string): Response {
  if (wantsJson(request)) {
    return Response.json(
      { ok: status < 400, code },
      { status, headers: { "cache-control": "no-store" } },
    );
  }
  const target = new URL(location, "https://kidrecall.com");
  target.searchParams.set("result", code);
  return new Response(null, {
    status: 303,
    headers: {
      location: `${target.pathname}?${target.searchParams.toString()}`,
      "cache-control": "no-store",
    },
  });
}
