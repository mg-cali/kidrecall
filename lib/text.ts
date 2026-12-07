/** Strip tags and collapse whitespace before any official text is shown. */
export function stripHtml(value: string): string {
  return value
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, n: string) => {
      const code = Number(n);
      return code > 0 && code < 128 ? String.fromCharCode(code) : " ";
    });
}

export function cleanText(value: unknown): string {
  if (value == null) return "";
  return stripHtml(String(value)).replace(/\s+/g, " ").trim();
}

export function slugify(value: string): string {
  const plain = value.normalize("NFD").replace(/\p{M}/gu, "");
  return plain
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

/** "snug ride" and "SnugRide" both become "snugride". */
export function normalizeSearch(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "");
}

export function firstSentences(value: string, max = 2): string {
  const text = cleanText(value);
  if (!text) return "";
  const parts = text.split(/(?<=[.!])\s+/).filter(Boolean);
  return parts.slice(0, max).join(" ");
}

export function officialUrl(value: string, fallback: string): string {
  const text = cleanText(value);
  if (/^https:\/\/(www\.)?(cpsc\.gov|nhtsa\.gov|safercar\.gov)\//i.test(text)) return text;
  if (/^http:\/\/(www\.)?(cpsc\.gov|nhtsa\.gov)\//i.test(text)) return text.replace(/^http:/i, "https:");
  if (/^(www\.)?(cpsc\.gov|nhtsa\.gov)\//i.test(text)) return `https://${text}`;
  return fallback;
}

const ALLOWED_LINK_HOSTS = new Set([
  "cpsc.gov",
  "www.cpsc.gov",
  "nhtsa.gov",
  "www.nhtsa.gov",
  "safercar.gov",
  "www.safercar.gov",
]);

export function isOfficialHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && ALLOWED_LINK_HOSTS.has(url.hostname);
  } catch {
    return false;
  }
}
