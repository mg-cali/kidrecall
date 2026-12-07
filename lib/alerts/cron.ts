import { timingSafeEqual, createHash } from "node:crypto";
import { changeAlerts, confirmAlert, requestAlert, requestManageLink, unsubscribeAlert } from "@/lib/alerts/actions";
import { alertsConfigured, postalAddress, publicSiteUrl } from "@/lib/alerts/config";
import { runAlertJob } from "@/lib/alerts/job";
import { logAlert } from "@/lib/alerts/log";
import { sendWithResend } from "@/lib/alerts/resend";
import { requireSecret } from "@/lib/secrets";
import { createSupabaseStore } from "@/lib/alerts/supabase-store";
import type { AlertDeps } from "@/lib/alerts/actions";
import type { JobDeps } from "@/lib/alerts/job";
import { publishedRecords } from "@/lib/recalls";

function secretMatches(header: string, secret: string): boolean {
  const actual = createHash("sha256").update(header).digest();
  const expected = createHash("sha256").update(`Bearer ${secret}`).digest();
  return timingSafeEqual(actual, expected);
}

export function cronAuthorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim() ?? "";
  if (secret.length < 16) return false;
  return secretMatches(request.headers.get("authorization") ?? "", secret);
}

function productionDeps(now = new Date()): AlertDeps {
  return {
    store: createSupabaseStore(),
    mailer: { send: sendWithResend },
    now,
    secret: requireSecret("ALERT_TOKEN_SECRET"),
    siteUrl: publicSiteUrl(),
    postalAddress: postalAddress(),
  };
}

export async function handleCron(request: Request, overrides?: Partial<JobDeps>): Promise<Response> {
  if (!cronAuthorized(request)) {
    logAlert("cron_rejected", {});
    return Response.json({ ok: false }, { status: 401, headers: { "cache-control": "no-store" } });
  }
  if (!alertsConfigured()) {
    console.info("alerts cron skipped: email or database is not configured");
    return Response.json({ ok: true, skipped: true }, { headers: { "cache-control": "no-store" } });
  }
  try {
    const now = overrides?.now ?? new Date();
    const result = await runAlertJob({
      store: overrides?.store ?? createSupabaseStore(),
      mailer: overrides?.mailer ?? { send: sendWithResend },
      recalls: overrides?.recalls ?? publishedRecords(),
      now,
      secret: overrides?.secret ?? requireSecret("ALERT_TOKEN_SECRET"),
      siteUrl: overrides?.siteUrl ?? publicSiteUrl(),
      postalAddress: overrides?.postalAddress === undefined ? postalAddress() : overrides.postalAddress,
    });
    return Response.json({ ok: true, ...result }, { headers: { "cache-control": "no-store" } });
  } catch {
    logAlert("cron_failed", {});
    return Response.json({ ok: false }, { status: 500, headers: { "cache-control": "no-store" } });
  }
}

export async function handleSignup(raw: unknown, ip: string, deps?: AlertDeps): Promise<{ status: number; code: string }> {
  if (!deps && !alertsConfigured()) return { status: 503, code: "unavailable" };
  return requestAlert(raw, ip, deps ?? productionDeps());
}

export async function handleConfirm(token: string, ip: string, deps?: AlertDeps): Promise<{ status: number; code: string }> {
  if (!deps && !alertsConfigured()) return { status: 503, code: "unavailable" };
  return confirmAlert(token, ip, deps ?? productionDeps());
}

export async function handleUnsubscribe(token: string, deps?: AlertDeps): Promise<{ status: number; code: string }> {
  if (!deps && !alertsConfigured()) return { status: 503, code: "unavailable" };
  return unsubscribeAlert(token, deps ?? productionDeps());
}

export async function handleManageLink(raw: unknown, ip: string, deps?: AlertDeps): Promise<{ status: number; code: string }> {
  if (!deps && !alertsConfigured()) return { status: 503, code: "unavailable" };
  return requestManageLink(raw, ip, deps ?? productionDeps());
}

export async function handleManageChange(
  raw: unknown,
  ip: string,
  deps?: AlertDeps,
): Promise<{ status: number; code: string; token?: string }> {
  if (!deps && !alertsConfigured()) return { status: 503, code: "unavailable" };
  return changeAlerts(raw, ip, deps ?? productionDeps());
}
