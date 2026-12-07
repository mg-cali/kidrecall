import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { InnerPage } from "@/components/chrome";

export const metadata: Metadata = {
  title: "Unsubscribed",
  robots: { index: false, follow: false },
};

const COPY: Record<string, string> = {
  removed: "You are unsubscribed. We deleted the email address and the follow preference for this alert.",
  already: "This alert is already deleted.",
  invalid: "This unsubscribe link is not valid.",
  unavailable: "Alerts coming soon. Nothing was changed.",
  later: "We could not delete that alert. Try again later.",
};

export default async function UnsubscribedPage({
  searchParams,
}: {
  searchParams: Promise<{ result?: string }>;
}) {
  await connection();
  const result = (await searchParams).result ?? "invalid";
  const message = COPY[result] ?? COPY.invalid;
  return (
    <InnerPage>
      <div className="mx-auto max-w-2xl px-8 py-10 max-[700px]:px-3.5">
        <h1 className="text-3xl font-extrabold">Unsubscribed</h1>
        <p className="mt-4 text-[17px]">{message}</p>
        <p className="mt-4 text-[17px]">
          The <Link href="/privacy" className="font-extrabold text-blue">privacy page</Link> lists exactly what an alert stores.
        </p>
      </div>
    </InnerPage>
  );
}
