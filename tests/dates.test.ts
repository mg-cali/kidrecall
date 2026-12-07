import { describe, expect, it } from "vitest";
import {
  addCalendarDays,
  dateOnlyFromDayFirst,
  dateOnlyFromIsoPrefix,
  dateOnlyFromYyyymmdd,
  formatLong,
  formatShort,
} from "@/lib/dates";

describe("recall dates never shift through a time zone", () => {
  it("keeps a CPSC timestamp on October 15, 2026", () => {
    const iso = dateOnlyFromIsoPrefix("2026-10-15T00:00:00");
    expect(iso).toBe("2026-10-15");
    expect(formatLong(iso!)).toBe("October 15, 2026");
    expect(formatShort(iso!)).toBe("Oct 15, 2026");
    expect(formatLong(iso!)).not.toBe("October 14, 2026");
  });

  it("would show October 14 in Pacific Time if the timestamp were parsed as UTC", () => {
    const shifted = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Los_Angeles",
      month: "long",
      day: "numeric",
      year: "numeric",
    }).format(new Date("2026-10-15T00:00:00Z"));
    expect(shifted).toBe("October 14, 2026");
  });

  it("reads an NHTSA campaign date as day-first", () => {
    expect(dateOnlyFromDayFirst("03/04/2026")).toBe("2026-04-03");
    expect(formatLong("2026-04-03")).toBe("April 3, 2026");
    expect(formatLong(dateOnlyFromDayFirst("03/04/2026")!)).not.toBe("March 4, 2026");
    expect(dateOnlyFromDayFirst("19/11/2024")).toBe("2024-11-19");
    expect(formatLong("2024-11-19")).toBe("November 19, 2024");
  });

  it("reads NHTSA bulk-file dates as YYYYMMDD", () => {
    expect(dateOnlyFromYyyymmdd("20241119")).toBe("2024-11-19");
    expect(dateOnlyFromYyyymmdd("20260120")).toBe("2026-01-20");
    expect(formatLong("2026-01-20")).toBe("January 20, 2026");
  });

  it("rejects impossible dates and does not swap the NHTSA formats", () => {
    expect(dateOnlyFromIsoPrefix("2026-02-31T00:00:00")).toBeNull();
    expect(dateOnlyFromDayFirst("32/01/2026")).toBeNull();
    expect(dateOnlyFromYyyymmdd("03/04/2026")).toBeNull();
    expect(dateOnlyFromDayFirst("20241119")).toBeNull();
  });

  it("adds calendar days without drifting", () => {
    expect(addCalendarDays("2026-10-15", 1)).toBe("2026-10-16");
    expect(addCalendarDays("2026-01-31", 1)).toBe("2026-02-01");
  });
});
