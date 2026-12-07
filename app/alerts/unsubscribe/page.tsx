import type { Metadata } from "next";
import { connection } from "next/server";
import { InnerPage } from "@/components/chrome";
import { alertsConfigured } from "@/lib/alerts/config";
import { readAlertToken } from "@/lib/alerts/tokens";
import { ALERT_UNAVAILABLE } from "@/lib/copy";

export const metadata: Metadata = {
  title: "Unsubscribe",
  robots: { index: false, follow: false },
};

function tokenReady(token: string): boolean {
  if (!alertsConfigured()) return false;
  const secret = process.env.ALERT_TOKEN_SECRET ?? "";
  return readAlertToken(token, secret, "unsubscribe", new Date(), true) !== null;
}

export default async function UnsubscribeConfirmPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  await connection();
  const token = (await searchParams).token ?? "";
  const ready = tokenReady(token);
  return (
    <InnerPage>
      <div className="mx-auto max-w-2xl px-8 py-10 max-[700px]:px-3.5">
        <h1 className="text-3xl font-extrabold">Unsubscribe</h1>
        {ready ? (
          <>
            <p className="mt-4 text-[17px]">
              This removes this alert and deletes the email address and follow preference for it. Nothing changes until
              you confirm.
            </p>
            <form method="post" action="/api/alerts/unsubscribe" className="mt-6">
              <input type="hidden" name="token" value={token} />
              <input type="hidden" name="confirm" value="yes" />
              <button type="submit" className="inline-flex min-h-12 items-center rounded-full bg-coral px-6 font-extrabold text-white">
                Confirm unsubscribe
              </button>
            </form>
          </>
        ) : (
          <p className="mt-4 text-[17px]">
            {alertsConfigured() ? "This unsubscribe link is not valid." : ALERT_UNAVAILABLE}
          </p>
        )}
      </div>
    </InnerPage>
  );
}
