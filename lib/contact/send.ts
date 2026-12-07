import { CONTACT_FROM, SUPPORT_EMAIL, topicLabel } from "@/lib/contact/topics";
import type { ContactDraft } from "@/lib/contact/validate";

export type ContactSendResult = "sent" | "unconfigured" | "failed";

/** True only when the contact form can hand a message to Resend. */
export function contactMailReady(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim());
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function contactHtml(draft: ContactDraft, topic: string): string {
  return [
    `<p><strong>Topic:</strong> ${escapeHtml(topic)}</p>`,
    `<p><strong>Name:</strong> ${escapeHtml(draft.name || "(not given)")}</p>`,
    `<p><strong>Email:</strong> ${escapeHtml(draft.email)}</p>`,
    `<p>${escapeHtml(draft.message).replaceAll("\n", "<br>")}</p>`,
  ].join("");
}

/**
 * Sends one contact message. Nothing is written to a database.
 * A missing RESEND_API_KEY returns "unconfigured" and does not call Resend.
 */
export async function sendContactMail(
  draft: ContactDraft,
  fetchImpl: typeof fetch = fetch,
): Promise<ContactSendResult> {
  const key = process.env.RESEND_API_KEY?.trim() ?? "";
  if (!key) return "unconfigured";
  const topic = topicLabel(draft.topic);
  const text = [
    `Topic: ${topic}`,
    `Name: ${draft.name || "(not given)"}`,
    `Email: ${draft.email}`,
    "",
    draft.message,
  ].join("\n");
  let response: Response;
  try {
    response = await fetchImpl("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        authorization: `Bearer ${key}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        from: CONTACT_FROM,
        to: [SUPPORT_EMAIL],
        reply_to: draft.email,
        subject: `KidRecall contact: ${topic}`,
        text,
        html: contactHtml(draft, topic),
      }),
    });
  } catch {
    return "failed";
  }
  if (!response.ok) {
    console.info("contact email failed", response.status);
    return "failed";
  }
  return "sent";
}
