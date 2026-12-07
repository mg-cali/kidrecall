const EMAIL = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i;

/** Logs an internal event. Email addresses are removed before the line is written. */
export function logAlert(event: string, fields: Record<string, string | number | boolean> = {}): void {
  const safe: Record<string, string | number | boolean> = { source: "kidrecall-alerts", event };
  for (const [key, value] of Object.entries(fields)) {
    if (typeof value === "string" && (value.includes("@") || EMAIL.test(value))) {
      safe[key] = "[redacted]";
      continue;
    }
    safe[key] = value;
  }
  const line = JSON.stringify(safe);
  if (EMAIL.test(line)) return;
  console.info(line);
}
