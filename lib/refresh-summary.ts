/**
 * Compare the recall list from before a refresh with the list just written.
 * Only `records` count. checkedOn, lastCheckedLabel, and the run log are ignored
 * when deciding whether anything changed.
 */

export interface SummaryRecord {
  id: string;
  source: string;
  shortTitle: string;
  title: string;
  recallDate: string;
  contentHash: string;
  isKidProduct: true | "review";
  backfill: boolean;
}

export interface SummaryFile {
  checkedOn?: string;
  lastCheckedLabel?: string;
  records: SummaryRecord[];
}

export interface IngestRunInfo {
  status?: string;
  notes?: string[];
  sourcesFailed?: string[];
}

export interface RefreshSummary {
  changed: boolean;
  added: number;
  updated: number;
  removed: number;
  newlyPublished: number;
  newlyUnpublished: number;
  /** How many of the added records are published. This is the headline's parenthetical. */
  addedPublished: number;
  alertEligible: number;
  headline: string;
  publishedBySource: Array<{ source: string; before: number; after: number }>;
  examples: string[];
  unpublished: Array<{ id: string; title: string }>;
  status: string;
  notes: string[];
  sourcesFailed: string[];
}

const EXAMPLE_LIMIT = 15;
const SITE = "https://kidrecall.com/recall";

function publishedCount(records: SummaryRecord[], source: string): number {
  return records.filter((record) => record.source === source && record.isKidProduct === true).length;
}

export function refreshHeadline(added: number, addedPublished: number, updated: number, removed: number): string {
  const recallWord = added === 1 ? "recall" : "recalls";
  return `${added} new ${recallWord} (${addedPublished} published), ${updated} changed, ${removed} removed.`;
}

export function summarizeRefresh(before: SummaryFile, after: SummaryFile, lastRun: IngestRunInfo | null): RefreshSummary {
  const beforeById = new Map(before.records.map((record) => [record.id, record]));
  const afterById = new Map(after.records.map((record) => [record.id, record]));

  const addedRecords: SummaryRecord[] = [];
  const updatedRecords: SummaryRecord[] = [];
  for (const record of after.records) {
    const previous = beforeById.get(record.id);
    if (!previous) addedRecords.push(record);
    else if (previous.contentHash !== record.contentHash) updatedRecords.push(record);
  }

  const removedRecords: SummaryRecord[] = [];
  for (const record of before.records) {
    if (!afterById.has(record.id)) removedRecords.push(record);
  }

  let newlyPublished = 0;
  for (const record of after.records) {
    const previous = beforeById.get(record.id);
    const wasPublished = previous?.isKidProduct === true;
    if (record.isKidProduct === true && !wasPublished) newlyPublished += 1;
  }

  const unpublished: Array<{ id: string; title: string }> = [];
  for (const record of before.records) {
    if (record.isKidProduct !== true) continue;
    const next = afterById.get(record.id);
    if (!next || next.isKidProduct !== true) {
      unpublished.push({ id: record.id, title: next?.title ?? record.title });
    }
  }

  const sources = new Set<string>([...before.records.map((record) => record.source), ...after.records.map((record) => record.source)]);
  const publishedBySource = [...sources]
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
    .map((source) => ({
      source,
      before: publishedCount(before.records, source),
      after: publishedCount(after.records, source),
    }));

  const addedPublished = addedRecords.filter((record) => record.isKidProduct === true).length;
  const alertEligible = addedRecords.filter((record) => record.isKidProduct === true && record.backfill === false).length;

  const examples = [...addedRecords]
    .sort((a, b) => {
      if (a.recallDate !== b.recallDate) return a.recallDate < b.recallDate ? 1 : -1;
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    })
    .slice(0, EXAMPLE_LIMIT)
    .map(
      (record) =>
        `- Added: ${record.shortTitle} (${record.source}, ${record.recallDate}) → ${SITE}/${record.id}`,
    );

  const notes = Array.isArray(lastRun?.notes) ? lastRun.notes.filter((note) => typeof note === "string") : [];
  const sourcesFailed = Array.isArray(lastRun?.sourcesFailed)
    ? lastRun.sourcesFailed.filter((name) => typeof name === "string")
    : [];

  return {
    changed: addedRecords.length > 0 || updatedRecords.length > 0 || removedRecords.length > 0,
    added: addedRecords.length,
    updated: updatedRecords.length,
    removed: removedRecords.length,
    newlyPublished,
    newlyUnpublished: unpublished.length,
    addedPublished,
    alertEligible,
    headline: refreshHeadline(addedRecords.length, addedPublished, updatedRecords.length, removedRecords.length),
    publishedBySource,
    examples,
    unpublished: unpublished.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)),
    status: lastRun?.status || "unknown",
    notes,
    sourcesFailed,
  };
}

function statusSentence(status: string): string {
  if (status === "ok") return "The download looked fine.";
  if (status === "warn") return "The download finished with a warning.";
  if (status === "fail") return "The download failed its checks.";
  return `The download status was ${status}.`;
}

/** Plain-English Markdown for the pull request and the Actions run page. */
export function renderRefreshMarkdown(summary: RefreshSummary): string {
  const sourceLines =
    summary.publishedBySource.length === 0
      ? ["No sources were in either file."]
      : summary.publishedBySource.map(
          (row) => `- ${row.source}: ${row.before} published before, ${row.after} published after`,
        );

  const exampleLines = [...summary.examples];
  const hiddenExamples = summary.added - summary.examples.length;
  if (hiddenExamples > 0) {
    exampleLines.push(`- And ${hiddenExamples} more new ${hiddenExamples === 1 ? "recall" : "recalls"} not shown here.`);
  }
  if (exampleLines.length === 0) exampleLines.push("No new recalls to list.");

  const unpublishedLines =
    summary.unpublished.length === 0
      ? ["None. Nothing that was published disappeared or was hidden."]
      : summary.unpublished.map((record) => `- ${record.id}: ${record.title}`);

  const noteLines = summary.notes.length === 0 ? ["None."] : summary.notes.map((note) => `- ${note}`);
  const failedLine =
    summary.sourcesFailed.length === 0
      ? "Every source that was attempted could be downloaded."
      : `These sources could not be downloaded, so their existing recalls were left as they were: ${summary.sourcesFailed.join(", ")}.`;

  return [
    `# ${summary.headline}`,
    "",
    "This is the difference between the recall list already on the site and the list just downloaded. Dates at the top of the file, and the download log itself, are ignored. Only the recalls are compared.",
    "",
    "## What changed",
    "",
    `- New recalls: ${summary.added}`,
    `- Of those, published on the site: ${summary.addedPublished}`,
    `- Existing recalls whose details changed: ${summary.updated}`,
    `- Recalls removed: ${summary.removed}`,
    `- Newly published (brand new and public, or hidden before and public now): ${summary.newlyPublished}`,
    `- Newly unpublished (public before, and hidden or removed now): ${summary.newlyUnpublished}`,
    `- Eligible for alert emails (new, published, and not historical): ${summary.alertEligible}`,
    "",
    "## Published recalls by source",
    "",
    ...sourceLines,
    "",
    "## Examples",
    "",
    ...exampleLines,
    "",
    "## Needs a human look",
    "",
    "These were published before and are not published now.",
    "",
    ...unpublishedLines,
    "",
    "## This download",
    "",
    statusSentence(summary.status),
    "",
    failedLine,
    "",
    "Notes from the download:",
    "",
    ...noteLines,
    "",
  ].join("\n");
}
