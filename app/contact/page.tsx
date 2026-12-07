import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { ContactForm } from "@/components/contact-form";
import { InnerPage } from "@/components/chrome";
import { contactNotice } from "@/lib/contact/notices";
import { contactMailReady } from "@/lib/contact/send";

export const metadata: Metadata = {
  title: "Contact",
  description: "Send a message to KidRecall, or email support@kidrecall.com.",
  alternates: { canonical: "/contact" },
};

export default async function ContactPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; sent?: string }>;
}) {
  await connection();
  const params = await searchParams;
  const notice = contactNotice(params.error ?? "");
  const sent = params.sent === "1";
  return (
    <InnerPage>
      <article className="mx-auto max-w-3xl px-8 py-10 text-[17px] leading-relaxed max-[700px]:px-3.5">
        <h1 className="text-3xl font-extrabold">Contact</h1>
        <p className="mt-4">
          Questions about the site, a recall page, or your data? Send a message. We reply by email. This form does not sign you up for alerts, and we do not keep a copy of the message in a database.
        </p>
        <p>
          For a product you own, use the contact details on the official notice and contact the manufacturer. What we store for alerts is on the{" "}
          <Link href="/privacy" className="font-extrabold text-blue">
            privacy page
          </Link>
          .
        </p>
        <ContactForm mailReady={contactMailReady()} notice={notice} sent={sent} />
      </article>
    </InnerPage>
  );
}
