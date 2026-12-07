/**
 * Pull CPSC kids' recalls and NHTSA child-seat recalls into data/recalls.json.
 * No API keys. Re-running keeps firstSeenAt and does not duplicate rows.
 * Each source is fetched on its own. If one fails, the others still merge and
 * that source's existing rows are left as they are. Add a future source by
 * giving it the same runSource(...) shape in the jobs list below.
 * CPSC product safety warnings come from the HTML on /Recalls, not the API.
 *
 *   npx tsx scripts/ingest.ts
 *   npx tsx scripts/ingest.ts --from 2024-10-16 --to 2026-10-16
 *   npx tsx scripts/ingest.ts --from 2024-10-16 --to 2026-10-16 --skip-nhtsa
 */
import { spawn } from "node:child_process";
import { createWriteStream } from "node:fs";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import readline from "node:readline";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { addCalendarDays, pacificCheckedLabel, pacificToday } from "../lib/dates";
import { evaluateHealth, missingFieldCount } from "../lib/health";
import { mergeRecalls } from "../lib/merge";
import { USER_AGENT } from "../lib/copy";
import { normalizeCpsc, type CpscRecall } from "../lib/sources/cpsc";
import { isCpscHttpsUrl, normalizeCpscWarning, parseWarningList, parseWarningPage, warningFallbackId } from "../lib/sources/cpsc-warnings";
import {
  groupChildSeatRows,
  isChildSeatRow,
  normalizeNhtsaCampaign,
  parseFlatLine,
  type NhtsaApiResult,
  type NhtsaFlatRow,
} from "../lib/sources/nhtsa";
import type { RecallDatabase, RecallRecord } from "../lib/types";

type Draft = Omit<RecallRecord, "contentHash" | "firstSeenAt" | "updatedAt" | "backfill">;

type SourceOutcome<T> = { ok: true; value: T } | { ok: false; error: string };

/**
 * Run one source by itself. A throw becomes a recorded failure instead of
 * stopping the other sources. Callers merge `value` only when `ok` is true,
 * so a failed source is simply absent from the incoming list and its existing
 * rows stay put.
 */
async function runSource<T>(name: string, fn: () => Promise<T>): Promise<SourceOutcome<T>> {
  try {
    return { ok: true, value: await fn() };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`${name} failed: ${message}. Existing ${name} records left unchanged.`);
    return { ok: false, error: message };
  }
}

const ZIP_URL = "https://static.nhtsa.gov/odi/ffdd/rcl/FLAT_RCL_POST_2010.zip";
const CPSC_URL = "https://www.saferproducts.gov/RestWebServices/Recall";
const CPSC_RECALLS_PAGE = "https://www.cpsc.gov/Recalls";
const WARNING_URLS_PATH = path.join(process.cwd(), "config", "cpsc-warning-urls.json");
const DATA_PATH = path.join(process.cwd(), "data", "recalls.json");
const RUNS_PATH = path.join(process.cwd(), "data", "ingest-runs.json");
const WARNING_PAGE_GAP_MS = 2000;
const MAX_NEW_WARNING_PAGES = 15;

function arg(name: string, fallback: string): string {
  const index = process.argv.indexOf(name);
  return index >= 0 && process.argv[index + 1] ? process.argv[index + 1] : fallback;
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchText(url: string): Promise<string> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await fetch(url, {
        headers: { "User-Agent": USER_AGENT, Accept: "text/html" },
      });
      if (response.status === 403) throw new Error(`CPSC returned HTTP 403 for ${url}`);
      if (!response.ok) throw new Error(`${response.status} ${url}`);
      return await response.text();
    } catch (error) {
      lastError = error;
      if (error instanceof Error && error.message.includes("HTTP 403")) throw error;
      await wait(500 * attempt);
    }
  }
  throw lastError;
}

async function fetchJson(url: string): Promise<unknown> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await fetch(url, {
        headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
      });
      if (!response.ok) throw new Error(`${response.status} ${url}`);
      return await response.json();
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, 500 * attempt));
    }
  }
  throw lastError;
}

function windows(from: string, to: string, size = 90): Array<{ start: string; end: string }> {
  const out: Array<{ start: string; end: string }> = [];
  let start = from;
  while (start <= to) {
    const end = addCalendarDays(start, size - 1);
    const capped = end > to ? to : end;
    out.push({ start, end: capped });
    if (capped === to) break;
    start = addCalendarDays(capped, 1);
  }
  return out;
}

async function fetchCpsc(from: string, to: string): Promise<{ fetched: number; records: ReturnType<typeof normalizeCpsc>[] }> {
  const chunks = windows(from, to);
  let fetched = 0;
  const records: ReturnType<typeof normalizeCpsc>[] = [];
  const queue = [...chunks];
  async function worker() {
    while (queue.length) {
      const window = queue.shift();
      if (!window) return;
      const url = new URL(CPSC_URL);
      url.searchParams.set("format", "json");
      url.searchParams.set("RecallDateStart", window.start);
      url.searchParams.set("RecallDateEnd", window.end);
      const payload = (await fetchJson(url.toString())) as CpscRecall[];
      if (!Array.isArray(payload)) throw new Error(`CPSC payload was not an array for ${window.start}`);
      fetched += payload.length;
      for (const raw of payload) records.push(normalizeCpsc(raw));
      console.log(`cpsc ${window.start}..${window.end} raw=${payload.length}`);
    }
  }
  await Promise.all([worker(), worker(), worker()]);
  return { fetched, records };
}

async function downloadZip(destination: string): Promise<void> {
  const response = await fetch(ZIP_URL, { headers: { "User-Agent": USER_AGENT } });
  if (!response.ok || !response.body) throw new Error(`NHTSA zip HTTP ${response.status}`);
  await pipeline(Readable.fromWeb(response.body as never), createWriteStream(destination));
}

async function readChildSeatRows(zipPath: string): Promise<NhtsaFlatRow[]> {
  const child = spawn("unzip", ["-p", zipPath, "FLAT_RCL_POST_2010.txt"]);
  const rows: NhtsaFlatRow[] = [];
  let spawnFailure: Error | null = null;
  const finished = new Promise<number>((resolve, reject) => {
    child.once("error", () => {
      spawnFailure = new Error("unzip is not installed or could not run");
      reject(spawnFailure);
    });
    child.once("close", (code) => resolve(code ?? 1));
  });
  if (!child.stdout) throw new Error("unzip is not installed or could not run");
  const lines = readline.createInterface({ input: child.stdout });
  const reading = (async () => {
    try {
      for await (const line of lines) {
        const row = parseFlatLine(line);
        if (row && isChildSeatRow(row)) rows.push(row);
      }
    } catch (error) {
      if (spawnFailure) return;
      throw error;
    }
  })();

  try {
    const [code] = await Promise.all([finished, reading]);
    if (code !== 0) throw new Error(`unzip exited ${code}`);
    return rows;
  } catch (error) {
    lines.close();
    child.kill();
    if (spawnFailure) throw spawnFailure;
    throw error;
  }
}

async function fetchCampaign(campaign: string): Promise<NhtsaApiResult[] | null> {
  const url = `https://api.nhtsa.gov/recalls/campaignNumber?campaignNumber=${encodeURIComponent(campaign)}`;
  try {
    const payload = (await fetchJson(url)) as { results?: NhtsaApiResult[] };
    return Array.isArray(payload.results) ? payload.results : [];
  } catch {
    return null;
  }
}

async function mapPool<T, R>(items: T[], size: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let index = 0;
  async function worker() {
    while (index < items.length) {
      const current = index;
      index += 1;
      out[current] = await fn(items[current]);
    }
  }
  await Promise.all(Array.from({ length: size }, () => worker()));
  return out;
}

async function fetchNhtsa(zipPath: string): Promise<{
  rows: NhtsaFlatRow[];
  campaigns: string[];
  records: Draft[];
  conflicts: string[];
  apiEnriched: number;
  apiFailed: number;
}> {
  await downloadZip(zipPath);
  const rows = await readChildSeatRows(zipPath);
  const grouped = groupChildSeatRows(rows);
  const campaigns = [...grouped.keys()].sort();
  console.log(`nhtsa child-seat rows=${rows.length} campaigns=${campaigns.length}`);

  const apiResults = await mapPool(campaigns, 6, async (campaign) => {
    const results = await fetchCampaign(campaign);
    return { campaign, results };
  });

  const conflicts: string[] = [];
  let apiEnriched = 0;
  let apiFailed = 0;
  const records: Draft[] = [];
  for (const item of apiResults) {
    const group = grouped.get(item.campaign) ?? [];
    if (item.results == null) apiFailed += 1;
    else apiEnriched += 1;
    const normalized = normalizeNhtsaCampaign(group, item.results ?? []);
    if (normalized.status === "ok") {
      if (normalized.record.alternateRecallDate) conflicts.push(item.campaign);
      records.push(normalized.record);
    }
  }
  return { rows, campaigns, records, conflicts, apiEnriched, apiFailed };
}

function sameWarningUrl(left: string, right: string): boolean {
  try {
    const a = new URL(left);
    const b = new URL(right);
    return a.hostname.replace(/^www\./, "") === b.hostname.replace(/^www\./, "") && a.pathname === b.pathname;
  } catch {
    return left === right;
  }
}

async function extraWarningUrls(): Promise<string[]> {
  try {
    const parsed = JSON.parse(await readFile(WARNING_URLS_PATH, "utf8")) as { urls?: unknown };
    if (!Array.isArray(parsed.urls)) return [];
    return parsed.urls.filter((item): item is string => typeof item === "string" && isCpscHttpsUrl(item));
  } catch {
    return [];
  }
}

async function fetchWarnings(existing: RecallDatabase | null, today: string): Promise<{
  listed: number;
  fetched: number;
  kept: number;
  records: Draft[];
}> {
  const html = await fetchText(CPSC_RECALLS_PAGE);
  if (!html.includes('id="product_safety_warning_content"')) {
    throw new Error("CPSC recalls page had no product safety warning section");
  }
  const listed = parseWarningList(html);
  const urls: string[] = [];
  for (const item of [...listed.map((item) => item.url), ...(await extraWarningUrls())]) {
    if (!urls.some((url) => sameWarningUrl(url, item))) urls.push(item);
  }

  const stored = (existing?.records ?? []).filter((record) => record.source === "cpsc-warning");
  const recentAfter = addCalendarDays(today, -14);
  const records: Draft[] = [];
  let fetched = 0;
  let newPages = 0;
  for (const url of urls) {
    const previous = stored.find(
      (record) => sameWarningUrl(record.officialUrl, url) || record.id === warningFallbackId(url),
    );
    const recent = previous != null && previous.recallDate > recentAfter;
    if (previous && !recent) continue;
    if (!previous) {
      if (newPages >= MAX_NEW_WARNING_PAGES) continue;
      newPages += 1;
    }
    if (fetched > 0) await wait(WARNING_PAGE_GAP_MS);
    const page = await fetchText(url);
    fetched += 1;
    const draft = normalizeCpscWarning(parseWarningPage(page, url));
    if (draft) records.push(draft);
    console.log(`cpsc-warning ${url} kept=${draft ? "yes" : "no"}`);
  }
  return { listed: listed.length, fetched, kept: records.length, records };
}

async function loadExisting(): Promise<RecallDatabase | null> {
  try {
    return JSON.parse(await readFile(DATA_PATH, "utf8")) as RecallDatabase;
  } catch {
    return null;
  }
}

async function main() {
  const today = pacificToday();
  const from = arg("--from", addCalendarDays(today, -730));
  const to = arg("--to", today);
  const skipNhtsa = process.argv.includes("--skip-nhtsa");
  const skipWarnings = process.argv.includes("--skip-warnings");
  console.log(`ingest ${from}..${to} today=${today}${skipNhtsa ? " skip-nhtsa" : ""}${skipWarnings ? " skip-warnings" : ""}`);

  let cpscFetched = 0;
  let cpscKept = 0;
  let nhtsaRows = 0;
  let nhtsaCampaigns = 0;
  let apiEnriched = 0;
  let apiFailed = 0;
  let conflicts: string[] = [];
  let warningsListed = 0;
  let warningsFetched = 0;
  let warningsKept = 0;

  const existing = await loadExisting();
  const zipPath = path.join("/tmp", "FLAT_RCL_POST_2010.zip");
  const jobs: Array<{ name: string; skip?: boolean; run: () => Promise<Draft[]> }> = [
    {
      name: "cpsc",
      run: async () => {
        const cpsc = await fetchCpsc(from, to);
        cpscFetched = cpsc.fetched;
        const records = cpsc.records.filter((record): record is Draft => record != null);
        cpscKept = records.length;
        return records;
      },
    },
    {
      name: "nhtsa",
      skip: skipNhtsa,
      run: async () => {
        const nhtsa = await fetchNhtsa(zipPath);
        nhtsaRows = nhtsa.rows.length;
        nhtsaCampaigns = nhtsa.campaigns.length;
        apiEnriched = nhtsa.apiEnriched;
        apiFailed = nhtsa.apiFailed;
        conflicts = nhtsa.conflicts;
        return nhtsa.records;
      },
    },
    {
      name: "cpsc-warning",
      skip: skipWarnings,
      run: async () => {
        const warnings = await fetchWarnings(existing, today);
        warningsListed = warnings.listed;
        warningsFetched = warnings.fetched;
        warningsKept = warnings.kept;
        return warnings.records;
      },
    },
  ];

  const incoming: Draft[] = [];
  const sourcesFailed: string[] = [];
  const failureNotes: string[] = [];
  const skipNotes: string[] = [];
  let attempted = 0;
  for (const job of jobs) {
    if (job.skip) {
      const note = `${job.name} skipped on purpose; its existing records were left unchanged`;
      skipNotes.push(note);
      console.log(note);
      continue;
    }
    attempted += 1;
    const outcome = await runSource(job.name, job.run);
    if (!outcome.ok) {
      sourcesFailed.push(job.name);
      failureNotes.push(`${job.name} failed and its existing records were left unchanged: ${outcome.error}`);
      continue;
    }
    incoming.push(...outcome.value);
  }

  if (attempted > 0 && sourcesFailed.length === attempted) {
    console.error(`Every source failed (${sourcesFailed.join(", ")}). Nothing was written.`);
    process.exitCode = 1;
    return;
  }

  const cpscFailed = sourcesFailed.includes("cpsc");
  const nhtsaFailed = sourcesFailed.includes("nhtsa");
  const merged = mergeRecalls(existing?.records ?? [], incoming, {
    today,
    initialImport: existing == null,
  });

  const published = merged.records.filter((record) => record.isKidProduct === true);
  const review = merged.records.length - published.length;
  const health = evaluateHealth({
    published: published.length,
    previousPublished: existing ? existing.records.filter((record) => record.isKidProduct === true).length : null,
    missingFieldCount: missingFieldCount(merged.records),
    cpscFetched: cpscFailed ? 0 : cpscFetched,
    nhtsaCampaigns: skipNhtsa || nhtsaFailed ? 0 : nhtsaCampaigns,
    dateConflicts: conflicts.length,
    skipNhtsa: skipNhtsa || nhtsaFailed,
    skipCpsc: cpscFailed,
  });

  const run = {
    id: `${today}-${Date.now()}`,
    checkedOn: today,
    lastCheckedLabel: pacificCheckedLabel(),
    from,
    to,
    cpscFetched: cpscFailed ? 0 : cpscFetched,
    cpscKept: cpscFailed ? 0 : cpscKept,
    nhtsaRows: skipNhtsa || nhtsaFailed ? 0 : nhtsaRows,
    nhtsaCampaigns: skipNhtsa || nhtsaFailed ? 0 : nhtsaCampaigns,
    nhtsaApiEnriched: skipNhtsa || nhtsaFailed ? 0 : apiEnriched,
    nhtsaApiFailed: skipNhtsa || nhtsaFailed ? 0 : apiFailed,
    nhtsaDateConflicts: skipNhtsa || nhtsaFailed ? [] : conflicts,
    published: published.length,
    review,
    added: merged.added,
    updated: merged.updated,
    unchanged: merged.unchanged,
    warningsListed: sourcesFailed.includes("cpsc-warning") ? 0 : warningsListed,
    warningsFetched: sourcesFailed.includes("cpsc-warning") ? 0 : warningsFetched,
    warningsKept: sourcesFailed.includes("cpsc-warning") ? 0 : warningsKept,
    initialBackfill: existing == null,
    sourcesFailed,
    status: health.ok ? (sourcesFailed.length > 0 || apiFailed > 0 || conflicts.length > 0 ? "warn" : "ok") : "fail",
    notes: [
      ...skipNotes,
      ...failureNotes,
      ...health.reasons,
      ...(skipNhtsa || nhtsaFailed ? [] : conflicts.map((id) => `${id}: campaign lookup and bulk file name different calendar days`)),
    ],
  };
  console.log(JSON.stringify({ ...run, nhtsaDateConflicts: conflicts.length }));

  if (!health.ok) {
    console.error(health.reasons.join("; "));
    process.exitCode = 1;
    return;
  }

  const database: RecallDatabase = {
    schemaVersion: 1,
    checkedOn: today,
    lastCheckedLabel: run.lastCheckedLabel,
    initialBackfillOn: existing?.initialBackfillOn ?? today,
    records: merged.records,
  };

  await mkdir(path.dirname(DATA_PATH), { recursive: true });
  const temp = `${DATA_PATH}.tmp`;
  await writeFile(temp, `${JSON.stringify(database)}\n`);
  await rename(temp, DATA_PATH);

  const priorRuns = await readFile(RUNS_PATH, "utf8")
    .then((text) => JSON.parse(text) as { runs: unknown[] })
    .catch(() => ({ runs: [] as unknown[] }));
  priorRuns.runs.push(run);
  await writeFile(RUNS_PATH, `${JSON.stringify(priorRuns, null, 2)}\n`);
  console.log(`wrote ${merged.records.length} recalls (${published.length} published, ${review} review)`);
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "ingest failed";
  console.error(message);
  process.exitCode = 1;
});
