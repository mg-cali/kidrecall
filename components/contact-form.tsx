import { CONTACT_ERRORS, type ContactNotice } from "@/lib/contact/notices";
import { CONTACT_TOPICS, OR_EMAIL_LABEL, PLEASE_EMAIL, SUPPORT_EMAIL } from "@/lib/contact/topics";

const field =
  "mt-1 w-full rounded-full border-2 border-[#e8dfd2] bg-white px-4 py-3 text-base text-ink outline-none";

export function ContactForm({
  mailReady,
  notice,
  sent,
}: {
  mailReady: boolean;
  notice: ContactNotice | null;
  sent: boolean;
}) {
  const showFallback = (!mailReady || notice === "unconfigured") && !sent;
  const alert = notice && notice !== "unconfigured" ? CONTACT_ERRORS[notice] : null;

  return (
    <div className="mt-6">
      {sent ? (
        <p role="status" className="rounded-3xl bg-[#e5f6ea] px-4 py-3 font-bold">
          Thanks. We received your message and will reply by email.
        </p>
      ) : null}
      {alert ? (
        <p role="alert" className="rounded-3xl bg-blush px-4 py-3 font-bold">
          {alert}
        </p>
      ) : null}
      {showFallback ? (
        <p role="status" className="mt-3 font-extrabold">
          {PLEASE_EMAIL}
        </p>
      ) : null}
      <p className="mt-3">
        <a className="font-extrabold text-blue" href={`mailto:${SUPPORT_EMAIL}`}>
          {OR_EMAIL_LABEL}
        </a>
      </p>
      <form
        method="post"
        action="/api/contact"
        data-mail-ready={mailReady ? "true" : "false"}
        className="relative mt-6 grid gap-4 rounded-[28px] bg-white p-6 shadow-[0_4px_18px_#2b254012] max-[700px]:rounded-[18px] max-[700px]:p-4"
      >
        <div className="pointer-events-none absolute -left-[10000px] h-px w-px overflow-hidden" aria-hidden="true">
          <label htmlFor="company">Company</label>
          <input id="company" name="company" type="text" tabIndex={-1} autoComplete="off" defaultValue="" />
        </div>
        <div>
          <label htmlFor="contact-name" className="text-sm font-extrabold">
            Name (optional)
          </label>
          <input id="contact-name" name="name" type="text" autoComplete="name" maxLength={80} className={field} />
        </div>
        <div>
          <label htmlFor="contact-email" className="text-sm font-extrabold">
            Email
          </label>
          <input
            id="contact-email"
            name="email"
            type="email"
            required
            autoComplete="email"
            maxLength={254}
            className={field}
          />
        </div>
        <div>
          <label htmlFor="contact-topic" className="text-sm font-extrabold">
            Topic
          </label>
          <select id="contact-topic" name="topic" required defaultValue="" className={field}>
            <option value="" disabled>
              Choose a topic
            </option>
            {CONTACT_TOPICS.map((topic) => (
              <option key={topic.value} value={topic.value}>
                {topic.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="contact-message" className="text-sm font-extrabold">
            Message
          </label>
          <textarea
            id="contact-message"
            name="message"
            required
            maxLength={4000}
            rows={6}
            className="mt-1 w-full rounded-3xl border-2 border-[#e8dfd2] bg-white px-4 py-3 text-base text-ink outline-none"
          />
        </div>
        <button
          type="submit"
          className="inline-flex min-h-12 items-center justify-center rounded-full bg-coral px-6 font-extrabold text-white"
        >
          Send message
        </button>
      </form>
    </div>
  );
}
