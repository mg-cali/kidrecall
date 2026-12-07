import Link from "next/link";
import { SearchCard } from "@/components/cards";
import { CATEGORIES } from "@/lib/category";
import { FilterForm, OpenOnDesktop } from "@/components/forms";
import { publishedYears, recallsHref, type SearchQuery } from "@/lib/recalls";
import { SeverityTag } from "@/components/chrome";

function HiddenFields({ query, skip }: { query: SearchQuery; skip: Array<keyof SearchQuery> }) {
  const skipSet = new Set(skip);
  return (
    <>
      {!skipSet.has("q") && query.q ? <input type="hidden" name="q" value={query.q} /> : null}
      {!skipSet.has("sort") && query.sort === "oldest" ? <input type="hidden" name="sort" value="oldest" /> : null}
      {!skipSet.has("year") && query.year ? <input type="hidden" name="year" value={query.year} /> : null}
      {!skipSet.has("severities")
        ? query.severities.map((value) => <input key={value} type="hidden" name="severity" value={value} />)
        : null}
      {!skipSet.has("categories")
        ? query.categories.map((value) => <input key={value} type="hidden" name="category" value={value} />)
        : null}
      {!skipSet.has("sources")
        ? query.sources.map((value) => <input key={value} type="hidden" name="source" value={value} />)
        : null}
    </>
  );
}

export function SearchPanel({
  query,
  total,
  page,
  pages,
  results,
}: {
  query: SearchQuery;
  total: number;
  page: number;
  pages: number;
  results: Parameters<typeof SearchCard>[0]["record"][];
}) {
  const years = publishedYears();
  const heading = query.q ? `Showing ${total} recalls for “${query.q}”` : `Showing ${total} recalls`;
  return (
    <div className="mx-auto max-w-[1280px] px-8 max-[700px]:px-3.5">
      <form className="mb-4 mt-7 flex gap-3 max-[700px]:mb-2.5 max-[700px]:mt-3.5 max-[700px]:gap-2" action="/recalls" role="search">
        <label htmlFor="q" className="sr-only">Search recalls</label>
        <input
          id="q"
          name="q"
          defaultValue={query.q}
          placeholder="Search brand or product"
          className="min-w-0 flex-1 rounded-full border-2 border-[#e8dfd2] bg-white px-5 py-3.5 text-lg outline-none max-[700px]:px-4 max-[700px]:py-2.5 max-[700px]:text-base"
        />
        <HiddenFields query={query} skip={["q", "page"]} />
        <button className="min-h-12 rounded-full bg-blue px-8 text-[17px] font-extrabold text-white max-[700px]:px-4 max-[700px]:text-[15px]" type="submit">
          Search
        </button>
      </form>

      <div className="mb-4 flex items-end justify-between gap-4 max-[700px]:mb-2.5">
        <div>
          <h1 className="text-base font-extrabold">{heading}</h1>
          <small className="block text-muted">US recalls from CPSC and NHTSA</small>
        </div>
        <FilterForm>
          <label htmlFor="sort" className="sr-only">Sort</label>
          <HiddenFields query={query} skip={["sort", "page"]} />
          <select
            id="sort"
            name="sort"
            defaultValue={query.sort}
            className="rounded-xl border-2 border-[#e8dfd2] bg-white px-3 py-2 text-[15px]"
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
          </select>
        </FilterForm>
      </div>

      <div className="mb-12 grid grid-cols-[250px_1fr] gap-7 max-[700px]:mb-6 max-[700px]:grid-cols-1 max-[700px]:gap-3">
        <aside>
          <FilterForm>
            <HiddenFields query={query} skip={["severities", "categories", "sources", "year", "page"]} />
            <OpenOnDesktop className="rounded-3xl bg-white px-5 py-4 shadow-[0_4px_18px_#2b254010] max-[700px]:rounded-[18px] max-[700px]:px-4">
              <summary className="cursor-pointer text-sm font-black uppercase tracking-wider text-coral">Filter results</summary>
              <FilterGroup title="Severity">
                <Check name="severity" value="high" checked={query.severities.includes("high")}>
                  <SeverityTag severity="high" compact />
                </Check>
                <Check name="severity" value="medium" checked={query.severities.includes("medium")}>
                  <SeverityTag severity="medium" compact />
                </Check>
              </FilterGroup>
              <FilterGroup title="Category">
                {CATEGORIES.map((category) => (
                  <Check
                    key={category.slug}
                    name="category"
                    value={category.slug}
                    checked={query.categories.includes(category.slug)}
                  >
                    {category.label}
                  </Check>
                ))}
              </FilterGroup>
              <FilterGroup title="Source">
                <Check name="source" value="cpsc" checked={query.sources.includes("cpsc")}>CPSC</Check>
                <Check name="source" value="cpsc-warning" checked={query.sources.includes("cpsc-warning")}>CPSC warnings</Check>
                <Check name="source" value="nhtsa" checked={query.sources.includes("nhtsa")}>NHTSA (car seats)</Check>
              </FilterGroup>
              <FilterGroup title="Year">
                <label htmlFor="year" className="sr-only">Year</label>
                <select
                  id="year"
                  name="year"
                  defaultValue={query.year}
                  className="mt-1 w-full rounded-xl border-2 border-[#e8dfd2] bg-white px-3 py-2 text-[15px]"
                >
                  <option value="">All years</option>
                  {years.map((year) => (
                    <option key={year} value={year}>{year}</option>
                  ))}
                </select>
              </FilterGroup>
              <button type="submit" className="mt-3 min-h-12 w-full rounded-full bg-ink font-extrabold text-white">
                Apply filters
              </button>
            </OpenOnDesktop>
          </FilterForm>
        </aside>

        <section>
          <div className="mb-5 flex items-center gap-4 rounded-3xl bg-blush px-5 py-4 max-[700px]:flex-wrap max-[700px]:gap-2.5 max-[700px]:rounded-[18px] max-[700px]:px-3.5 max-[700px]:py-3">
            <span className="text-[34px] max-[700px]:text-2xl" aria-hidden="true">🔔</span>
            <div className="min-w-0 flex-1">
              <b>Free email alerts</b>
              <p className="mt-0.5 text-[15px] max-[700px]:hidden">
                Follow a category or a brand from its page. A new notice is only ever called a <strong>possible match</strong>.
              </p>
            </div>
            <Link href="/alerts" className="inline-flex min-h-12 items-center rounded-full bg-coral px-4 font-extrabold text-white no-underline max-[700px]:ml-auto max-[700px]:min-h-11">
              Free alerts
            </Link>
          </div>

          {results.length === 0 ? (
            <div className="rounded-3xl bg-white px-6 py-10 text-center shadow-[0_4px_18px_#2b254012]">
              <h2 className="text-xl font-extrabold">No recalls matched</h2>
              <p className="mt-2 text-muted">
                Try a brand, a product, or a model number. KidRecall lists US CPSC recalls, CPSC warnings, and NHTSA child car seat recalls.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-5 max-[700px]:grid-cols-1 max-[700px]:gap-2.5">
              {results.map((record) => (
                <SearchCard key={record.id} record={record} />
              ))}
            </div>
          )}

          {pages > 1 ? (
            <nav className="mt-6 flex items-center justify-between gap-3" aria-label="Pages">
              {page > 1 ? (
                <Link className="font-extrabold text-blue no-underline" href={recallsHref(query, { page: page - 1 })}>
                  ‹ Previous
                </Link>
              ) : (
                <span />
              )}
              <span className="text-sm text-muted">Page {page} of {pages}</span>
              {page < pages ? (
                <Link className="font-extrabold text-blue no-underline" href={recallsHref(query, { page: page + 1 })}>
                  Next ›
                </Link>
              ) : (
                <span />
              )}
            </nav>
          ) : null}
        </section>
      </div>
    </div>
  );
}

function FilterGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mt-3">
      <p className="text-[13px] font-bold uppercase tracking-wider text-muted">{title}</p>
      <div className="mt-1">{children}</div>
    </div>
  );
}

function Check({
  name,
  value,
  checked,
  children,
}: {
  name: string;
  value: string;
  checked: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className="flex min-h-11 items-center gap-2 py-1 text-[15px]">
      <input type="checkbox" name={name} value={value} defaultChecked={checked} className="h-5 w-5" />
      {children}
    </label>
  );
}
