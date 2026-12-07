import type { Metadata } from "next";
import { connection } from "next/server";
import { InnerPage } from "@/components/chrome";

export const metadata: Metadata = {
  title: "Check your email",
  robots: { index: false, follow: false },
};

const COPY: Record<string, string> = {
  accepted: "Check your email to confirm. One message covers every follow you just added. We will not send recall notices until you confirm.",
  invalid: "Check the email and what you want to follow. Tick both boxes: you are 18 or older, and you understand alerts can be missed.",
  cap: "You can follow up to 20 things on one email. Remove one from the manage page, then try again.",
  limited: "Too many attempts. Try again later.",
  busy: "We've hit today's email limit. Please try again tomorrow. Nothing was signed up yet.",
  unavailable: "Alerts coming soon. Nothing was saved.",
  mail: "We could not send the confirmation email. Try again later.",
  forbidden: "That signup could not be sent from this page.",
  later: "We could not save that alert. Try again later.",
};

export default async function RequestedPage({
  searchParams,
}: {
  searchParams: Promise<{ result?: string }>;
}) {
  await connection();
  const result = (await searchParams).result ?? "accepted";
  const message = COPY[result] ?? COPY.accepted;
  return (
    <InnerPage>
      <div className="mx-auto max-w-2xl px-8 py-10 max-[700px]:px-3.5">
        <h1 className="text-3xl font-extrabold">Email alert</h1>
        <p className="mt-4 text-[17px]">{message}</p>
      </div>
    </InnerPage>
  );
}
