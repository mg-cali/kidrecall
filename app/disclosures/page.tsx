import type { Metadata } from "next";
import Link from "next/link";
import { InnerPage } from "@/components/chrome";
import { DISCLAIMER } from "@/lib/copy";

export const metadata: Metadata = {
  title: "Disclosures",
  description: "Affiliate disclosure, and how KidRecall relates to CPSC and NHTSA recall notices.",
  alternates: { canonical: "/disclosures" },
};

export default function DisclosuresPage() {
  return (
    <InnerPage>
      <article className="mx-auto max-w-3xl px-8 py-10 text-[17px] leading-relaxed max-[700px]:px-3.5">
        <h1 className="text-3xl font-extrabold">Disclosures</h1>
        <p className="mt-4 text-muted">Affiliate links, government sources, and the limits of this site.</p>

        <h2 className="mt-8 text-xl font-extrabold">Affiliate links</h2>
        <p className="mt-2">
          KidRecall may earn a commission if you buy something through a link on this site, at no extra cost to you. A commission does not change the recall information we show. We do not put shopping links on recall, brand, or category pages. Buying guides, when we add them, are where those links would appear.
        </p>

        <h2 className="mt-8 text-xl font-extrabold">Not a government site</h2>
        <p className="mt-2">
          KidRecall is not affiliated with the U.S. CPSC or NHTSA. We are not those agencies, and they do not operate this site. Recall text is taken from their public notices.{" "}
          <Link href="/methodology" className="font-extrabold text-blue">
            How we check
          </Link>{" "}
          describes the sources.
        </p>

        <h2 className="mt-8 text-xl font-extrabold">No guarantee</h2>
        <p className="mt-2">
          Recall information on KidRecall is best-effort and is not guaranteed. It may be incomplete, late, or wrong. Always check the official CPSC or NHTSA notice, and contact the manufacturer about a product you own. Email alerts are best-effort and are not guaranteed.
        </p>
        <p>{DISCLAIMER}</p>
      </article>
    </InnerPage>
  );
}
