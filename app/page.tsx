import { HomeCard } from "@/components/cards";
import { CategoryTiles, HomeFooter, HomeHeader } from "@/components/chrome";
import { recentRecalls } from "@/lib/recalls";
import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

export default function HomePage() {
  const recalls = recentRecalls(8);
  return (
    <>
      <HomeHeader />
      <main id="content" className="mx-auto max-w-[1280px] px-10 max-[640px]:px-3.5">
        <section className="mt-2 grid grid-cols-2 gap-7 max-[640px]:mt-0 max-[640px]:grid-cols-1 max-[640px]:gap-3">
          <div className="rounded-[32px] bg-blue px-12 py-12 text-white max-[640px]:rounded-[22px] max-[640px]:px-5 max-[640px]:py-5">
            <h1 className="text-[42px] font-extrabold leading-[1.1] max-[640px]:mb-3 max-[640px]:text-[25px]">
              Is your kid&apos;s stuff on a recall list?
            </h1>
            <p className="mb-6 mt-3.5 text-lg max-[640px]:hidden">
              Look up official US recalls for car seats, cribs, strollers, toys and more. Free, fast and easy to understand.
            </p>
            <form className="flex rounded-full bg-white p-1.5" action="/recalls" role="search">
              <label htmlFor="home-q" className="sr-only">Search recalls by brand or product</label>
              <input
                id="home-q"
                name="q"
                placeholder="Search brand or product"
                className="min-w-0 flex-1 rounded-full border-0 px-5 py-3 text-lg text-ink outline-none max-[640px]:px-3.5 max-[640px]:py-2.5 max-[640px]:text-base"
              />
              <button type="submit" className="min-h-12 rounded-full bg-coral px-7 text-[17px] font-extrabold text-white max-[640px]:px-4 max-[640px]:text-[15px]">
                Look it up
              </button>
            </form>
          </div>
          <div className="grid gap-7 max-[640px]:gap-3">
            <div className="flex items-center gap-6 rounded-[32px] bg-blush px-9 py-8 max-[640px]:gap-3 max-[640px]:rounded-[18px] max-[640px]:px-3.5 max-[640px]:py-3">
              <div className="text-[56px] max-[640px]:text-3xl" aria-hidden="true">🔔</div>
              <div>
                <h2 className="text-2xl font-extrabold max-[640px]:text-[17px]">Free item alerts</h2>
                <p className="mb-3 mt-1.5 text-base max-[640px]:hidden">
                  Follow a category or a product you own. If a new recall looks like a <strong>possible match</strong>, we&apos;ll give you a heads-up to check your model number.
                </p>
                <Link href="/alerts" className="mt-1.5 inline-flex min-h-12 items-center rounded-full bg-ink px-5 text-[15px] font-bold text-white no-underline max-[640px]:min-h-11 max-[640px]:px-3.5 max-[640px]:text-sm">
                  Free alerts
                </Link>
              </div>
            </div>
            <CategoryTiles />
          </div>
        </section>

        <h2 className="mb-4 mt-12 text-[28px] font-extrabold max-[640px]:mb-2.5 max-[640px]:mt-5 max-[640px]:text-xl">Recent recalls</h2>
        {recalls.length === 0 ? (
          <p className="mb-10 rounded-3xl bg-white p-6">No recalls are published yet. Check back after the next import.</p>
        ) : (
          <div className="mb-14 grid grid-cols-4 gap-5 max-[640px]:mb-6 max-[640px]:grid-cols-1 max-[640px]:gap-2.5">
            {recalls.map((record, index) => (
              <HomeCard key={record.id} record={record} hiddenOnPhone={index >= 5} />
            ))}
          </div>
        )}
        <p className="mb-6 hidden text-center font-extrabold max-[640px]:block">
          <Link href="/recalls" className="text-blue no-underline">See all recent recalls →</Link>
        </p>
      </main>
      <HomeFooter />
    </>
  );
}
