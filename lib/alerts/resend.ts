import type { MailMessage } from "@/lib/alerts/email-template";
import { logAlert } from "@/lib/alerts/log";
import { requireSecret } from "@/lib/secrets";

/** Sends one alert. Uses RESEND_API_KEY only, never a different secret. */
export async function sendWithResend(message: MailMessage, fetchImpl: typeof fetch = fetch): Promise<void> {
  const key = requireSecret("RESEND_API_KEY");
  const response = await fetchImpl("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      authorization: `Bearer ${key}`,
      "content-type": "application/json",
      "idempotency-key": message.idempotencyKey,
    },
    body: JSON.stringify({
      from: message.from,
      to: [message.to],
      subject: message.subject,
      html: message.html,
      text: message.text,
      headers: message.headers,
    }),
  });
  if (!response.ok) {
    logAlert("email_failed", { status: response.status });
    throw new Error("email_failed");
  }
}
