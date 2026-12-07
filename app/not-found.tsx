import Link from "next/link";
import { InnerPage } from "@/components/chrome";

export default function NotFound() {
  return (
    <InnerPage>
      <div className="mx-auto max-w-xl px-8 py-16 max-[700px]:px-3.5">
        <h1 className="text-3xl font-extrabold">That page is not here</h1>
        <p className="mt-3 text-[17px]">The recall or brand may not be in this dataset. Try a search instead.</p>
        <form action="/recalls" role="search" className="mt-6 flex gap-2">
          <label htmlFor="missing-q" className="sr-only">Search recalls</label>
          <input id="missing-q" name="q" placeholder="Search brand or product" className="min-w-0 flex-1 rounded-full border-2 border-[#e8dfd2] px-4 py-3" />
          <button className="min-h-12 rounded-full bg-blue px-5 font-extrabold text-white" type="submit">Search</button>
        </form>
        <p className="mt-6">
          <Link href="/" className="font-extrabold text-blue no-underline">Back to the homepage</Link>
        </p>
      </div>
    </InnerPage>
  );
}
