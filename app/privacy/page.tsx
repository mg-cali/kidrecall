import type { Metadata } from "next";
import { InnerPage } from "@/components/chrome";

export const metadata: Metadata = {
  title: "Privacy",
  description: "What KidRecall stores for optional email alerts, and how to delete it.",
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
  return (
    <InnerPage>
      <article className="mx-auto max-w-3xl px-8 py-10 text-[17px] leading-relaxed max-[700px]:px-3.5">
        <p className="text-sm font-bold uppercase tracking-wider text-coral">Draft for review</p>
        <h1 className="mt-2 text-3xl font-extrabold">Privacy</h1>
        <p className="mt-4">
          KidRecall is a free lookup for public US recall notices. You can use the site without an account and without an email address. Recall pages do not set a tracking cookie.
        </p>

        <h2 className="mt-8 text-xl font-extrabold">What an alert stores</h2>
        <p className="mt-2">
          The signup asks for your email address and what you want to follow. You can pick several categories and add several items. An item is a brand, a product name, and an optional model number. One confirmation email covers everything you add at once. You also confirm that you are 18 or older. That checkbox is not stored. You must tick the no-guarantee notice. We store the time you accepted it and the version of that notice.
        </p>
        <p>
          We do not ask for your name, a child&apos;s name, a birthdate, or a photo. Do not put a child&apos;s name in a product name, a model number, or a product keyword.
        </p>
        <p>If you sign up, the private database stores:</p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>the email address</li>
          <li>each category, brand, product keyword, or item (brand, product name, and model number if you gave one)</li>
          <li>whether that follow is still waiting for confirmation or is confirmed</li>
          <li>the time you accepted the no-guarantee notice, and the version of that notice</li>
          <li>which recall notices were already emailed, so the same notice is not sent twice</li>
        </ul>
        <p className="mt-2">
          Nothing is active until you confirm. The confirmation link expires after 48 hours. Until then those rows stay pending, and no recall digest is sent. A model number is the strongest match. A name without a model number is labeled a possible match.
        </p>

        <h2 className="mt-8 text-xl font-extrabold">How to delete it</h2>
        <p className="mt-2">
          Every KidRecall email, including the confirmation, has a one-click unsubscribe link for each follow and a manage link. The manage link expires after 30 days. Opening an unsubscribe link deletes that follow and the record of which notices were emailed for it. The manage page can remove one follow, unsubscribe from everything, or delete all data stored for that email. Delete all removes the email address, every follow, the notice acceptance, and the record of which notices were sent.
        </p>
        <p>
          There is no separate account. The manage page shows nothing unless the link in your email is valid. You can ask the site to email a new manage link. That request does not show whether the address is on file.
        </p>

        <h2 className="mt-8 text-xl font-extrabold">Who can read it</h2>
        <p className="mt-2">
          Alert rows live in a private database. Row-level security is on and there is no public access policy. Only the server, with a key that is never sent to the browser, reads or changes them. Resend sends alert mail from alerts@kidrecall.com, and it sends contact-form mail from hello@kidrecall.com to support@kidrecall.com.
        </p>
        <p>
          Signup and confirmation attempts are counted for one hour under a hash. The count table does not store your email address or your network address.
        </p>

        <h2 className="mt-8 text-xl font-extrabold">What we do not do</h2>
        <p className="mt-2">
          KidRecall does not use advertising pixels, social-media tags, or other third-party trackers. Logs for the alert job do not include email addresses or the keyword you follow. We do not sell personal information.
        </p>
        <p>
          Official CPSC and NHTSA notices can include a company phone number or email. That contact information comes from the notice.
        </p>
      </article>
    </InnerPage>
  );
}
