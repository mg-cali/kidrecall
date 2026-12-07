import { clientIp } from "@/lib/alerts/http";
import { SITE_URL } from "@/lib/copy";

/** Same rules as alert rate limits. See clientIp. */
export function contactClientIp(request: Request): string {
  return clientIp(request);
}

/** A cross-site form cannot set Origin. Do not trust x-forwarded-host. */
export function sameOriginContactPost(request: Request): boolean {
  if (request.method !== "POST") return false;
  const contentType = (request.headers.get("content-type") ?? "").toLowerCase();
  if (!contentType.includes("application/x-www-form-urlencoded")) return false;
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
  const hosts = [new URL(request.url).host, request.headers.get("host") ?? ""];
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/$/, "") ?? "";
  for (const candidate of [configured, SITE_URL]) {
    if (!candidate) continue;
    try {
      hosts.push(new URL(candidate).host);
    } catch {
      // Ignore a malformed site URL and keep the request host check.
    }
  }
  return hosts.includes(originUrl.host);
}
