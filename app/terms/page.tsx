import type { Metadata } from "next";
import { InnerPage } from "@/components/chrome";
import { DISCLAIMER_ACCEPTANCE, DISCLAIMER_SHORT } from "@/lib/alerts/disclaimer";
import { DISCLAIMER } from "@/lib/copy";

export const metadata: Metadata = {
  title: "Terms",
  description: "Terms for using KidRecall, a free US kids' product recall lookup.",
  alternates: { canonical: "/terms" },
};

export default function TermsPage() {
  return (
    <InnerPage>
      <article className="mx-auto max-w-3xl px-8 py-10 text-[17px] leading-relaxed max-[700px]:px-3.5">
        <p className="text-sm font-bold uppercase tracking-wider text-coral">Draft for review</p>
        <h1 className="mt-2 text-3xl font-extrabold">Terms</h1>
        <p className="mt-4">{DISCLAIMER}</p>
        <p>{DISCLAIMER_ACCEPTANCE}</p>
        <p>{DISCLAIMER_SHORT}</p>
        <p>
          KidRecall is a reading aid. The official CPSC or NHTSA notice is the authority for what to do. High and Medium labels are KidRecall&apos;s summary of the hazard wording, not a government grade and not a promise about any product.
        </p>
        <p>
          The site does not sell products and does not include shopping links on recall, brand, or category pages. A recall page will not tell you that a product you own matches. An alert email calls a hit a possible match so you can check the model number yourself.
        </p>
        <p>These terms are a draft and are not legal advice.</p>
      </article>
    </InnerPage>
  );
}
