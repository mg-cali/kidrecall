/**
 * Compare a saved copy of data/recalls.json with the file just written.
 *
 *   npx tsx scripts/refresh-summary.ts <before.json> <summary.md>
 *
 * Prints one JSON object. Writes a plain-English Markdown summary to the path
 * you give. Reads the new list from data/recalls.json and the latest download
 * notes from data/ingest-runs.json. checkedOn and lastCheckedLabel are ignored.
 */
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { renderRefreshMarkdown, summarizeRefresh, type IngestRunInfo, type SummaryFile } from "../lib/refresh-summary";

const AFTER_PATH = path.join(process.cwd(), "data", "recalls.json");
const RUNS_PATH = path.join(process.cwd(), "data", "ingest-runs.json");

async function readJson<T>(filePath: string): Promise<T> {
  return JSON.parse(await readFile(filePath, "utf8")) as T;
}

async function lastRun(): Promise<IngestRunInfo | null> {
  try {
    const parsed = await readJson<{ runs?: IngestRunInfo[] }>(RUNS_PATH);
    const runs = Array.isArray(parsed.runs) ? parsed.runs : [];
    return runs.length > 0 ? runs[runs.length - 1] : null;
  } catch {
    return null;
  }
}

async function main() {
  const beforePath = process.argv[2];
  const markdownPath = process.argv[3];
  if (!beforePath || !markdownPath) {
    console.error("Usage: tsx scripts/refresh-summary.ts <before.json> <summary.md>");
    process.exitCode = 1;
    return;
  }

  const before = await readJson<SummaryFile>(beforePath);
  const after = await readJson<SummaryFile>(AFTER_PATH);
  const summary = summarizeRefresh(before, after, await lastRun());
  await writeFile(markdownPath, renderRefreshMarkdown(summary));
  console.log(JSON.stringify(summary, null, 2));
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "summary failed";
  console.error(message);
  process.exitCode = 1;
});
