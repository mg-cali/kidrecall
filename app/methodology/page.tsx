import type { Metadata } from "next";
import { InnerPage } from "@/components/chrome";

export const metadata: Metadata = {
  title: "Methodology",
  description: "How KidRecall chooses recalls, reads dates, and labels hazard severity.",
  alternates: { canonical: "/methodology" },
};

export default function MethodologyPage() {
  return (
    <InnerPage>
      <article className="mx-auto max-w-3xl px-8 py-10 text-[17px] leading-relaxed max-[700px]:px-3.5">
        <h1 className="text-3xl font-extrabold">Methodology</h1>
        <p className="mt-4">
          KidRecall publishes US recalls of baby and kids&apos; products from two official sources. It does not cover EU, UK, or FDA recall lists.
        </p>
        <h2 className="mt-8 text-xl font-extrabold">Sources</h2>
        <p className="mt-2">
          Product recalls come from the CPSC Recalls API, filtered on this server to kids&apos; products. Child car seat recalls come from NHTSA&apos;s bulk file of recalls since 2010, record type C. A per-campaign lookup fills in the notice text. NHTSA&apos;s make-and-model lookup does not return car seats, so KidRecall does not use it. CPSC product safety warnings are read from the warnings list on cpsc.gov and shown with a badge that says there is no recall.
        </p>
        <h2 className="mt-8 text-xl font-extrabold">Dates</h2>
        <p className="mt-2">
          Dates are stored as a calendar day, YYYY-MM-DD. CPSC sends a timestamp with no time zone, and only the date portion is kept. NHTSA&apos;s campaign lookup writes dates day-first (DD/MM/YYYY). The bulk file writes the same day as YYYYMMDD. KidRecall never shifts a recall date through a time zone.
        </p>
        <h2 className="mt-8 text-xl font-extrabold">What gets a page</h2>
        <p className="mt-2">
          A CPSC notice is kept when the title, description, or product type matches a kids&apos; product word, such as crib, stroller, infant, or toy. Words that often show up on other products, such as &quot;child&quot; alone, are held for review and are not published. Child-resistant packaging is skipped unless the notice is also clearly a kids&apos; product. Every NHTSA type C campaign is published as a car seat recall.
        </p>
        <h2 className="mt-8 text-xl font-extrabold">High and Medium</h2>
        <p className="mt-2">
          Those labels are KidRecall&apos;s, based on the hazard wording (for example death, choking, entrapment, or a serious injury). They are not a government grade. Child car seat campaigns are labeled High.
        </p>
        <h2 className="mt-8 text-xl font-extrabold">Matches</h2>
        <p className="mt-2">
          Search ignores spaces and capitalization, so &quot;snug ride&quot; finds &quot;SnugRide&quot;. An alert email calls a notice a possible match and asks you to check the model number against the official notice. KidRecall does not tell you a product is fine to keep using.
        </p>
      </article>
    </InnerPage>
  );
}
