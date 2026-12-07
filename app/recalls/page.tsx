import type { Metadata } from "next";
import { InnerPage } from "@/components/chrome";
import { SearchPanel } from "@/components/search-panel";
import { parseSearchQuery, searchRecalls } from "@/lib/recalls";

export const metadata: Metadata = {
  title: "Search recalls",
  robots: { index: false, follow: true },
  alternates: { canonical: "/recalls" },
};

export default async function RecallsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = parseSearchQuery(await searchParams);
  const { total, page, pages, results } = searchRecalls(query);
  return (
    <InnerPage active="search">
      <SearchPanel query={query} total={total} page={page} pages={pages} results={results} />
    </InnerPage>
  );
}
