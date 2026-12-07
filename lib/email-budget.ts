import { rateBucket } from "@/lib/alerts/http";
import type { AlertStore } from "@/lib/alerts/store";

/**
 * Resend's free tier allows 100 emails per day (https://resend.com/pricing, checked Oct 17, 2026).
 * Form-triggered mail (contact, signup confirmation, manage link) shares this cap at 60/day so
 * alert digests always have headroom on the same account.
 */
export const DAILY_EMAIL_CAP = 60;

const DAY_MS = 24 * 60 * 60 * 1000;

function dailyBucket(now: Date): string {
  return rateBucket("email-daily", now.toISOString().slice(0, 10));
}

/** Returns true when a send slot is available and counts one message against today's cap. */
export async function takeEmailSlot(store: AlertStore, now: Date): Promise<boolean> {
  return store.bumpRate(dailyBucket(now), DAILY_EMAIL_CAP, DAY_MS, now.getTime());
}
