import type { Metadata } from "next";
import { connection } from "next/server";
import { ManageAlerts } from "@/components/manage-alerts";
import { InnerPage } from "@/components/chrome";
import { alertsConfigured } from "@/lib/alerts/config";
import { describeFollow } from "@/lib/alerts/match";
import { requireSecret } from "@/lib/secrets";
import { createSupabaseStore } from "@/lib/alerts/supabase-store";
import { ALERT_TOKEN_PATTERN, readAlertToken } from "@/lib/alerts/tokens";

export const metadata: Metadata = {
  title: "Manage alerts",
  robots: { index: false, follow: false },
  description: "Add, remove, or delete KidRecall email alerts with a link sent to you.",
};

export default async function ManageAlertsPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; result?: string }>;
}) {
  await connection();
  const params = await searchParams;
  const result = params.result ?? "";
  if (!alertsConfigured()) {
    return (
      <InnerPage>
        <div className="mx-auto max-w-2xl px-8 py-10 max-[700px]:px-3.5">
          <ManageAlerts enabled={false} access="closed" result={result} />
        </div>
      </InnerPage>
    );
  }
  const token = params.token ?? "";
  const finished = result === "deleted" || result === "unsubscribed";
  if (!token) {
    return (
      <InnerPage>
        <div className="mx-auto max-w-2xl px-8 py-10 max-[700px]:px-3.5">
          <ManageAlerts enabled access="request" result={result} />
        </div>
      </InnerPage>
    );
  }
  const claims =
    ALERT_TOKEN_PATTERN.test(token)
      ? readAlertToken(token, requireSecret("ALERT_TOKEN_SECRET"), "manage", new Date())
      : null;
  if (!claims) {
    return (
      <InnerPage>
        <div className="mx-auto max-w-2xl px-8 py-10 max-[700px]:px-3.5">
          <ManageAlerts enabled access={finished ? "request" : "invalid"} result={result} />
        </div>
      </InnerPage>
    );
  }
  let follows: Array<{ id: string; label: string; status: "pending" | "active" }> = [];
  let email = "";
  try {
    const store = createSupabaseStore();
    const anchor = await store.getById(claims.sid);
    if (anchor) {
      email = anchor.email;
      const rows = await store.listByEmail(anchor.email);
      follows = rows.map((row) => ({
        id: row.id,
        label: describeFollow(row),
        status: row.status,
      }));
    }
  } catch {
    follows = [];
    email = "";
  }
  const access = email ? "granted" : finished ? "request" : "invalid";
  return (
    <InnerPage>
      <div className="mx-auto max-w-2xl px-8 py-10 max-[700px]:px-3.5">
        <ManageAlerts enabled access={access} token={token} email={email} follows={follows} result={result} />
      </div>
    </InnerPage>
  );
}
