import { SITE_URL } from "@/lib/copy";
import { formatLong } from "@/lib/dates";
import type { RecallRecord } from "@/lib/types";

export function recallJsonLd(record: RecallRecord): string {
  const payload = {
    "@context": "https://schema.org",
    "@type": "SpecialAnnouncement",
    name: record.title,
    datePosted: record.recallDate,
    expires: undefined,
    category: "https://www.wikidata.org/wiki/Q846730",
    text: record.hazardText || record.description,
    url: `${SITE_URL}/recall/${record.id}`,
    announcementLocation: {
      "@type": "Country",
      name: "United States",
    },
    publisher: {
      "@type": "Organization",
      name: "KidRecall",
      url: SITE_URL,
    },
  };
  return JSON.stringify(payload).replace(/</g, "\\u003c");
}

export function recallCanonical(id: string): string {
  return `${SITE_URL}/recall/${id}`;
}

export function pageTitle(record: RecallRecord): string {
  return `${record.title} | KidRecall`;
}

export function announcedLabel(record: RecallRecord): string {
  return formatLong(record.recallDate);
}
