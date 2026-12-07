import Link from "next/link";
import { AlertItems } from "@/components/alert-items";
import { DISCLAIMER_ACCEPTANCE, DISCLAIMER_SHORT } from "@/lib/alerts/disclaimer";
import { CATEGORIES } from "@/lib/category";
import { ALERT_UNAVAILABLE } from "@/lib/copy";

const field =
  "mt-1 w-full rounded-full border-2 border-[#e8dfd2] bg-white px-4 py-3 text-base text-ink outline-none";

const RESULT: Record<string, string> = {
  sent: "If that email has alerts, we sent a manage link. It expires in 30 days.",
  updated: "Your follows were updated.",
  removed: "That follow was removed.",
  confirmed: "Those alerts are confirmed.",
  already: "Those alerts were already confirmed.",
  unsubscribed: "You are unsubscribed. The email address and every follow stored for it were deleted.",
  deleted: "Deleted. The email address, the follows, and the record of which notices were sent are gone.",
  invalid: "Check the form and try again.",
  cap: "That email already has 20 follows. Remove one, then add another.",
  limited: "Too many attempts. Try again later.",
  busy: "We've hit today's email limit. Please try again tomorrow.",
  mail: "We could not send the email. Try again later.",
  later: "We could not save that change. Try again later.",
  unavailable: "Alerts coming soon. Nothing was changed.",
  forbidden: "That request could not be sent from this page.",
};

export interface ManageFollow {
  id: string;
  label: string;
  status: "pending" | "active";
}

export function ManageAlerts({
  enabled,
  access,
  token = "",
  email = "",
  follows = [],
  result = "",
}: {
  enabled: boolean;
  access: "closed" | "request" | "invalid" | "granted";
  token?: string;
  email?: string;
  follows?: ManageFollow[];
  result?: string;
}) {
  const note = RESULT[result] ?? "";
  if (!enabled || access === "closed") {
    return (
      <div>
        <h1 className="text-3xl font-extrabold">Manage alerts</h1>
        <p className="mt-4 text-[17px]">{ALERT_UNAVAILABLE}</p>
      </div>
    );
  }

  const visibleFollows = access === "granted" ? follows : [];
  const visibleEmail = access === "granted" ? email : "";

  return (
    <div className="grid gap-6">
      <div>
        <h1 className="text-3xl font-extrabold">Manage alerts</h1>
        <p className="mt-4 text-[17px]">{DISCLAIMER_SHORT}</p>
        {note ? <p className="mt-3 text-[17px] font-bold">{note}</p> : null}
      </div>

      {access !== "granted" ? (
        <form method="post" action="/api/alerts/manage" className="grid gap-3 rounded-3xl bg-[#dff1ff] p-5">
          <input type="hidden" name="action" value="link" />
          <h2 className="text-lg font-extrabold">Email me a manage link</h2>
          <p className="text-[15px]">
            The link expires in 30 days. This page does not show follows unless you open that link.
          </p>
          <div>
            <label htmlFor="manage-email" className="text-sm font-extrabold">Email</label>
            <input id="manage-email" name="email" type="email" required autoComplete="email" maxLength={254} className={field} />
          </div>
          <button type="submit" className="inline-flex min-h-12 items-center justify-center rounded-full bg-blue px-4 font-extrabold text-white">
            Send the link
          </button>
        </form>
      ) : (
        <>
          <section className="rounded-3xl bg-white p-5 shadow-[0_4px_18px_#2b254010]">
            <h2 className="text-lg font-extrabold">Follows for {visibleEmail}</h2>
            {visibleFollows.length === 0 ? (
              <p className="mt-2 text-[15px]">No alerts are stored for this email.</p>
            ) : (
              <ul className="mt-3 grid gap-3">
                {visibleFollows.map((follow) => (
                  <li key={follow.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#fffaf4] p-3">
                    <span>
                      <b>{follow.label}</b>
                      <span className="mt-1 block text-sm">
                        {follow.status === "active" ? "Confirmed" : "Waiting for confirmation"}
                      </span>
                    </span>
                    <form method="post" action="/api/alerts/manage">
                      <input type="hidden" name="token" value={token} />
                      <input type="hidden" name="action" value="remove" />
                      <input type="hidden" name="id" value={follow.id} />
                      <button type="submit" className="inline-flex min-h-11 items-center rounded-full border-2 border-coral px-4 font-extrabold text-coral">
                        Remove
                      </button>
                    </form>
                  </li>
                ))}
              </ul>
            )}
            {visibleFollows.some((follow) => follow.status === "pending") ? (
              <form method="post" action="/api/alerts/manage" className="mt-4">
                <input type="hidden" name="token" value={token} />
                <input type="hidden" name="action" value="confirm" />
                <button type="submit" className="inline-flex min-h-12 items-center rounded-full bg-blue px-4 font-extrabold text-white">
                  Confirm these alerts
                </button>
              </form>
            ) : null}
          </section>

          <form method="post" action="/api/alerts/manage" className="grid gap-3 rounded-3xl bg-[#dff1ff] p-5">
            <input type="hidden" name="token" value={token} />
            <input type="hidden" name="action" value="add" />
            <h2 className="text-lg font-extrabold">Add a follow</h2>
            <fieldset className="grid gap-2">
              <legend className="text-sm font-extrabold">Categories</legend>
              {CATEGORIES.map((category) => (
                <label key={category.slug} className="flex items-start gap-2 text-[15px]">
                  <input type="checkbox" name="category" value={category.slug} className="mt-1 h-4 w-4" />
                  <span>{category.label}</span>
                </label>
              ))}
            </fieldset>
            <AlertItems />
            <label className="flex items-start gap-2 text-[15px] font-bold">
              <input name="disclaimer" type="checkbox" value="on" required className="mt-1 h-4 w-4" />
              <span>{DISCLAIMER_ACCEPTANCE}</span>
            </label>
            <button type="submit" className="inline-flex min-h-12 items-center justify-center rounded-full bg-blue px-4 font-extrabold text-white">
              Add to this email
            </button>
          </form>

          <section className="grid gap-4 rounded-3xl bg-white p-5 shadow-[0_4px_18px_#2b254010]">
            <h2 className="text-lg font-extrabold">Stop everything</h2>
            <form method="post" action="/api/alerts/manage" className="grid gap-2">
              <input type="hidden" name="token" value={token} />
              <input type="hidden" name="action" value="unsubscribe" />
              <label className="flex items-start gap-2 text-[15px] font-bold">
                <input name="confirm" type="checkbox" value="on" required className="mt-1 h-4 w-4" />
                Unsubscribe from every follow and delete the email address.
              </label>
              <button type="submit" className="inline-flex min-h-12 items-center justify-center rounded-full bg-coral px-4 font-extrabold text-white">
                Unsubscribe from everything
              </button>
            </form>
            <form method="post" action="/api/alerts/manage" className="grid gap-2">
              <input type="hidden" name="token" value={token} />
              <input type="hidden" name="action" value="delete" />
              <label className="flex items-start gap-2 text-[15px] font-bold">
                <input name="confirm" type="checkbox" value="on" required className="mt-1 h-4 w-4" />
                Delete all data stored for this email, including which notices were sent.
              </label>
              <button type="submit" className="inline-flex min-h-12 items-center justify-center rounded-full border-2 border-coral px-4 font-extrabold text-coral">
                Delete all my data
              </button>
            </form>
          </section>
        </>
      )}

      {access === "invalid" ? (
        <p className="text-[17px]">This manage link is not valid or has expired. Ask for a new one above. Nothing is shown without a valid link.</p>
      ) : null}
      <p className="text-[15px]">
        <Link href="/privacy" className="font-extrabold text-blue">Privacy</Link>
        {" · "}
        <Link href="/terms" className="font-extrabold text-blue">Terms</Link>
      </p>
    </div>
  );
}
