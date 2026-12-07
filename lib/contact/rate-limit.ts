import { createHash } from "node:crypto";

/** In-memory only. The key is a hash, so the raw address is not kept. */
const buckets = new Map<string, { count: number; resetAt: number }>();

export const CONTACT_LIMIT = 20;
export const CONTACT_WINDOW_MS = 60 * 60 * 1000;

export function contactIpHash(ip: string): string {
  return createHash("sha256").update(`contact|${ip}`).digest("hex").slice(0, 32);
}

export function resetContactRateLimit(): void {
  buckets.clear();
}

export function allowContact(key: string, now = Date.now()): boolean {
  if (buckets.size > 5000) {
    for (const [id, bucket] of buckets) {
      if (bucket.resetAt <= now) buckets.delete(id);
    }
  }
  const current = buckets.get(key);
  if (!current || current.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + CONTACT_WINDOW_MS });
    return true;
  }
  if (current.count >= CONTACT_LIMIT) return false;
  current.count += 1;
  return true;
}
