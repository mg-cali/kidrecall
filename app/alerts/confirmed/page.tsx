import type { Metadata } from "next";
import { connection } from "next/server";
import { InnerPage } from "@/components/chrome";

export const metadata: Metadata = {
  title: "Alert confirmed",
  robots: { index: false, follow: false },
};

const COPY: Record<string, string> = {
  confirmed: "You're confirmed. A later email will call a notice a possible match and ask you to check the model number.",
  already: "This alert is already confirmed.",
  expired: "This confirmation link has expired. Sign up again from the recall or category page.",
  invalid: "This confirmation link is not valid.",
  limited: "Too many attempts. Try again later.",
  unavailable: "Alerts coming soon. Nothing was changed.",
  forbidden: "That confirmation could not be sent from this page.",
  later: "We could not confirm that alert. Try again later.",
};

export default async function ConfirmedPage({
  searchParams,
}: {
  searchParams: Promise<{ result?: string }>;
}) {
  await connection();
  const result = (await searchParams).result ?? "confirmed";
  const message = COPY[result] ?? COPY.invalid;
  return (
    <InnerPage>
      <div className="mx-auto max-w-2xl px-8 py-10 max-[700px]:px-3.5">
        <h1 className="text-3xl font-extrabold">Alert confirmed</h1>
        <p className="mt-4 text-[17px]">{message}</p>
      </div>
    </InnerPage>
  );
}
