import type { Metadata } from "next";
import { connection } from "next/server";
import { InnerPage } from "@/components/chrome";
import { alertsConfigured } from "@/lib/alerts/config";
import { ALERT_TOKEN_PATTERN } from "@/lib/alerts/tokens";
import { ALERT_UNAVAILABLE } from "@/lib/copy";

export const metadata: Metadata = {
  title: "Confirm alert",
  robots: { index: false, follow: false },
};

export default async function ConfirmAlertPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  await connection();
  const token = (await searchParams).token ?? "";
  const ready = alertsConfigured() && ALERT_TOKEN_PATTERN.test(token);
  return (
    <InnerPage>
      <div className="mx-auto max-w-2xl px-8 py-10 max-[700px]:px-3.5">
        <h1 className="text-3xl font-extrabold">Confirm your alert</h1>
        {ready ? (
          <>
            <p className="mt-4 text-[17px]">
              Confirming turns the alert on. Until you do, no recall digest is sent.
            </p>
            <form method="post" action="/api/alerts/confirm" className="mt-6">
              <input type="hidden" name="token" value={token} />
              <button type="submit" className="inline-flex min-h-12 items-center rounded-full bg-blue px-6 font-extrabold text-white">
                Confirm my alert
              </button>
            </form>
          </>
        ) : (
          <p className="mt-4 text-[17px]">{alertsConfigured() ? "This confirmation link is not valid." : ALERT_UNAVAILABLE}</p>
        )}
      </div>
    </InnerPage>
  );
}
