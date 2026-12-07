import Link from "next/link";
import { AlertItems } from "@/components/alert-items";
import { DISCLAIMER_ACCEPTANCE, MAX_FOLLOWS_PER_EMAIL } from "@/lib/alerts/disclaimer";
import { CATEGORIES } from "@/lib/category";
import { ALERT_UNAVAILABLE, POSSIBLE_MATCH } from "@/lib/copy";

const card =
  "rounded-3xl bg-[#dff1ff] p-5 text-ink shadow-[0_4px_18px_#2b254010] max-[700px]:rounded-[18px] max-[700px]:p-3";
const field =
  "mt-1 w-full rounded-full border-2 border-[#e8dfd2] bg-white px-4 py-3 text-base text-ink outline-none";

function ComingSoon() {
  return (
    <section data-testid="alert-signup" aria-labelledby="alert-signup-heading" className={card}>
      <h2 id="alert-signup-heading" className="text-lg font-extrabold">Free email alerts</h2>
      <p className="mt-1.5 text-[15px] max-[700px]:text-[13px]">{ALERT_UNAVAILABLE}</p>
    </section>
  );
}

export function AlertSignup({
  enabled,
  preset,
}: {
  enabled: boolean;
  preset?: { categorySlug?: string; brandName?: string };
}) {
  if (!enabled) return <ComingSoon />;
  return (
    <section data-testid="alert-signup" aria-labelledby="alert-signup-heading" className={card}>
      <h2 id="alert-signup-heading" className="text-lg font-extrabold">Free email alerts</h2>
      <p className="mt-1.5 text-[15px] max-[700px]:text-[13px]">{POSSIBLE_MATCH}</p>
      {preset?.brandName ? (
        <p className="mt-2 text-[15px]">
          This page is about <span data-official="true">{preset.brandName}</span>. Follow the category, or add the item you own.
        </p>
      ) : null}
      <form method="post" action="/api/alerts/signup" className="mt-3 grid gap-3">
        <fieldset className="grid gap-2">
          <legend className="text-sm font-extrabold">Categories</legend>
          {CATEGORIES.map((category) => (
            <label key={category.slug} className="flex items-start gap-2 text-[15px]">
              <input
                type="checkbox"
                name="category"
                value={category.slug}
                defaultChecked={preset?.categorySlug === category.slug}
                className="mt-1 h-4 w-4"
              />
              <span>{category.label}</span>
            </label>
          ))}
        </fieldset>
        <AlertItems />
        <p className="text-sm">Up to {MAX_FOLLOWS_PER_EMAIL} follows on one email. One confirmation email covers all of them.</p>
        <div>
          <label htmlFor="alert-email" className="text-sm font-extrabold">Email</label>
          <input id="alert-email" name="email" type="email" required autoComplete="email" maxLength={254} className={field} />
        </div>
        <label className="flex items-start gap-2 text-[15px] font-bold">
          <input name="adult" type="checkbox" value="on" required className="mt-1 h-4 w-4" />
          I am 18 or older.
        </label>
        <label className="flex items-start gap-2 text-[15px] font-bold">
          <input name="disclaimer" type="checkbox" value="on" required className="mt-1 h-4 w-4" />
          <span>{DISCLAIMER_ACCEPTANCE}</span>
        </label>
        <button type="submit" className="inline-flex min-h-12 items-center justify-center rounded-full bg-blue px-4 font-extrabold text-white">
          Email me one confirmation
        </button>
      </form>
      <p className="mt-2 text-sm">
        Use your own email. Do not enter a child&apos;s name.{" "}
        <Link href="/privacy" className="font-extrabold text-blue">Privacy</Link>
        {" · "}
        <Link href="/alerts/manage" className="font-extrabold text-blue">Manage alerts</Link>
      </p>
    </section>
  );
}
