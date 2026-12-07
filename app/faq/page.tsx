import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { connection } from "next/server";
import { InnerPage } from "@/components/chrome";
import { FAQ_ITEMS, faqJsonLd } from "@/lib/faq";

export const metadata: Metadata = {
  title: "FAQ",
  description: "Plain-English answers about KidRecall, recall data, alerts, and affiliate links.",
  alternates: { canonical: "/faq" },
};

export default async function FaqPage() {
  await connection();
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <InnerPage>
      <article className="mx-auto max-w-3xl px-8 py-10 text-[17px] leading-relaxed max-[700px]:px-3.5">
        <h1 className="text-3xl font-extrabold">FAQ</h1>
        <p className="mt-4 text-muted">Short answers about the site, the recall data, and email alerts.</p>
        <div className="mt-8 space-y-8">
          {FAQ_ITEMS.map((item) => (
            <section key={item.question}>
              <h2 className="text-xl font-extrabold">{item.question}</h2>
              <p className="mt-2">{item.answer}</p>
            </section>
          ))}
        </div>
        <p className="mt-8">
          <Link href="/methodology" className="font-extrabold text-blue">
            How we check
          </Link>
          {" · "}
          <Link href="/privacy" className="font-extrabold text-blue">
            Privacy
          </Link>
          {" · "}
          <Link href="/disclosures" className="font-extrabold text-blue">
            Disclosures
          </Link>
          {" · "}
          <Link href="/contact" className="font-extrabold text-blue">
            Contact
          </Link>
        </p>
      </article>
      <script nonce={nonce} type="application/ld+json" dangerouslySetInnerHTML={{ __html: faqJsonLd() }} />
    </InnerPage>
  );
}
