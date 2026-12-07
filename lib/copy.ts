import type { SourceId } from "@/lib/types";

export const SITE_URL = "https://kidrecall.com";
/** Printed in the footer. A live clock would block static rendering. */
export const COPYRIGHT_YEAR = "2026";
export const SITE_NAME = "KidRecall";

export const DISCLAIMER =
  "KidRecall is not an official or complete source of recall information. Always verify with the U.S. CPSC (cpsc.gov) or NHTSA (nhtsa.gov), and register your products with the manufacturer. High/Medium labels are KidRecall's own, based on the hazard wording. CPSC product safety warnings are not recalls.";

export const DATA_SOURCE_LINE =
  "Recall data comes from official U.S. CPSC notices and NHTSA child car seat recalls. CPSC product safety warnings are included when the notice is about a kids' product.";

export const POSSIBLE_MATCH =
  "If a new recall looks like a possible match, we'll give you a heads-up to check your model number.";

export const ALERT_UNAVAILABLE =
  "Alerts coming soon. This page is not collecting an email address yet, and it does not ask for a child's name. When alerts open, a match will only ever be called a possible match, and you will be asked to check the model number on your product.";

export const USER_AGENT = "KidRecall/1.0 (US kids recall lookup; +https://kidrecall.com)";

export function sourceLabel(source: SourceId): string {
  return source === "nhtsa" ? "U.S. NHTSA" : "U.S. CPSC";
}

export function noticeLabel(source: SourceId): string {
  if (source === "cpsc-warning") return "View official CPSC warning";
  return source === "cpsc" ? "View official CPSC notice" : "View official NHTSA notice";
}

export function sourceBadge(source: SourceId): string {
  if (source === "cpsc-warning") return "CPSC warning, no recall";
  return source === "cpsc" ? "CPSC recall" : "NHTSA recall";
}
