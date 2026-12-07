/**
 * Calendar dates only. Never construct a Date from a recall timestamp and
 * format it in a local zone — that is the bug that showed October 15 as
 * October 14. These helpers slice and reorder text.
 */

const MONTHS_LONG = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

const MONTHS_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

function isRealDate(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 1990 || year > 2100) {
    return false;
  }
  const utc = new Date(Date.UTC(year, month - 1, day));
  return (
    utc.getUTCFullYear() === year &&
    utc.getUTCMonth() === month - 1 &&
    utc.getUTCDate() === day
  );
}

function pack(year: number, month: number, day: number): string | null {
  if (!isRealDate(year, month, day)) return null;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/**
 * A written calendar day such as `March 05, 2026` or `October 15, 2026`.
 * The month name is looked up and the numbers are reordered. No time zone is applied.
 */
export function dateOnlyFromLongMonth(value: string | null | undefined): string | null {
  if (!value) return null;
  const match = /^([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})\b/.exec(value.trim());
  if (!match) return null;
  const month = MONTHS_LONG.findIndex((name) => name.toLowerCase() === match[1].toLowerCase()) + 1;
  if (month < 1) return null;
  return pack(Number(match[3]), month, Number(match[2]));
}

/** CPSC values look like `2026-10-15T00:00:00` with no zone. Keep the first 10 characters. */
export function dateOnlyFromIsoPrefix(value: string | null | undefined): string | null {
  if (!value) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
  if (!match) return null;
  return pack(Number(match[1]), Number(match[2]), Number(match[3]));
}

/**
 * NHTSA recalls/campaignNumber `ReportReceivedDate` is day-first: `19/11/2024`
 * is November 19, 2024. `03/04/2026` is April 3, 2026. Reading that string as a
 * US month/day would turn it into March 4.
 */
export function dateOnlyFromDayFirst(value: string | null | undefined): string | null {
  if (!value) return null;
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value.trim());
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  return pack(year, month, day);
}

/** NHTSA bulk file dates are `YYYYMMDD`, for example `20241119`. */
export function dateOnlyFromYyyymmdd(value: string | null | undefined): string | null {
  if (!value) return null;
  const match = /^(\d{4})(\d{2})(\d{2})$/.exec(value.trim());
  if (!match) return null;
  return pack(Number(match[1]), Number(match[2]), Number(match[3]));
}

export function formatLong(iso: string): string {
  const [year, month, day] = iso.split("-").map(Number);
  const name = MONTHS_LONG[month - 1];
  if (!name || !year || !day) throw new Error(`Cannot format date ${iso}`);
  return `${name} ${day}, ${year}`;
}

export function formatShort(iso: string): string {
  const [year, month, day] = iso.split("-").map(Number);
  const name = MONTHS_SHORT[month - 1];
  if (!name || !year || !day) throw new Error(`Cannot format date ${iso}`);
  return `${name} ${day}, ${year}`;
}

export function yearOf(iso: string): string {
  return iso.slice(0, 4);
}

/** Add calendar days using UTC parts so the result is the next calendar date. */
export function addCalendarDays(iso: string, days: number): string {
  const [year, month, day] = iso.split("-").map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day + days));
  return pack(utc.getUTCFullYear(), utc.getUTCMonth() + 1, utc.getUTCDate())!;
}

/** Today's calendar date in Pacific Time, for first-seen stamps. Not used on recall dates. */
export function pacificToday(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Los_Angeles",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  return parts;
}

export function pacificCheckedLabel(now = new Date()): string {
  const formatted = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(now);
  return formatted.replace(/\u202f/g, " ");
}
