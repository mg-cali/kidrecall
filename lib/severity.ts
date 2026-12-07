import severityConfig from "@/config/severity.json";
import type { Severity, SourceId } from "@/lib/types";

const highPatterns = severityConfig.highPatterns.map((source) => new RegExp(source, "i"));

export function severityFromHazard(text: string, source: SourceId): Severity {
  if (source === "nhtsa" && severityConfig.nhtsaChildSeat === "high") return "high";
  return highPatterns.some((pattern) => pattern.test(text)) ? "high" : "medium";
}
