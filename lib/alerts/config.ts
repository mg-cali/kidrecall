import { SITE_URL } from "@/lib/copy";

/** Fixed sender. Not an environment variable, so it cannot drift per deploy. */
export const ALERT_FROM = "KidRecall Alerts <alerts@kidrecall.com>";

const REQUIRED = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "SUPABASE_SERVICE_ROLE_KEY",
  "RESEND_API_KEY",
  "ALERT_TOKEN_SECRET",
] as const;

/**
 * Alerts are optional. When any required value is missing, signup shows a
 * coming-soon state and the cron does nothing. A short token secret is
 * treated as missing so we never sign with a weak key. This does not fall
 * back to the cron secret or any other key. ALERT_POSTAL_ADDRESS is not
 * required. Informational alerts stay fully enabled without it.
 */
export function alertsConfigured(): boolean {
  for (const name of REQUIRED) {
    const value = process.env[name]?.trim() ?? "";
    if (!value) return false;
    if (name === "ALERT_TOKEN_SECRET" && value.length < 32) return false;
    if (name === "NEXT_PUBLIC_SUPABASE_URL" && !/^https:\/\/[a-z0-9.-]+(?::\d+)?\/?$/i.test(value)) {
      return false;
    }
  }
  return true;
}

export function publicSiteUrl(): string {
  const raw = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/$/, "") ?? "";
  if (/^https:\/\/[a-z0-9.-]+(?::\d+)?$/i.test(raw)) return raw;
  if (/^http:\/\/(localhost|127\.0\.0\.1)(?::\d+)?$/i.test(raw)) return raw;
  return SITE_URL;
}

/** Optional footer line. Printed when set; omitted when empty. Never invented. */
export function postalAddress(): string | null {
  const value = process.env.ALERT_POSTAL_ADDRESS?.replace(/\s+/g, " ").trim() ?? "";
  if (!value || value.length > 200) return null;
  if (/[<>]/.test(value)) return null;
  return value;
}
