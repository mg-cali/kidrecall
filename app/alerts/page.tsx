import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { InnerPage } from "@/components/chrome";
import { AlertSignup } from "@/components/alert-signup";
import { alertsConfigured } from "@/lib/alerts/config";
import { ALERT_UNAVAILABLE } from "@/lib/copy";

export const metadata: Metadata = {
  title: "Free email alerts",
  robots: { index: false, follow: true },
  description: "Optional email when a new kids' recall might match a category or an item you follow.",
};

export default async function AlertsPage() {
  await connection();
  const enabled = alertsConfigured();
  return (
    <InnerPage>
      <div className="mx-auto max-w-2xl px-8 py-10 max-[700px]:px-3.5">
        <h1 className="text-3xl font-extrabold">Free email alerts</h1>
        {enabled ? (
          <div className="mt-6">
            <AlertSignup enabled />
          </div>
        ) : (
          <p className="mt-4 text-[17px]">{ALERT_UNAVAILABLE}</p>
        )}
        <p className="mt-4 text-[17px]">
          You can still look up a brand or model from the <Link href="/recalls" className="font-extrabold text-blue">search page</Link>.
          {" "}What we store is on the <Link href="/privacy" className="font-extrabold text-blue">privacy page</Link>.
        </p>
      </div>
    </InnerPage>
  );
}
