import { DISCLAIMER_SHORT } from "@/lib/alerts/disclaimer";
import { ALERT_FROM } from "@/lib/alerts/config";
import { isOfficialHttpUrl } from "@/lib/text";

// Alert emails are informational safety notices. Adding commercial content
// (affiliate links, ads, or promotions) requires a postal address (CAN-SPAM).

export interface MailMessage {
  from: string;
  to: string;
  subject: string;
  text: string;
  html: string;
  headers: Record<string, string>;
  idempotencyKey: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function footer(postalAddress: string | null, manageUrl: string): string {
  const lines = ["KidRecall"];
  if (postalAddress) lines.push(postalAddress);
  lines.push("", `Manage or delete your alerts: ${manageUrl}`, "", DISCLAIMER_SHORT);
  return lines.join("\n");
}

function footerHtml(postalAddress: string | null, manageUrl: string): string {
  return `<p>${escapeHtml(footer(postalAddress, manageUrl)).replaceAll("\n", "<br>")}</p>`;
}

function listUnsubscribe(urls: string[]): Record<string, string> {
  return {
    "List-Unsubscribe": urls.map((url) => `<${url}>`).join(", "),
    "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
  };
}

export function confirmationMail(input: {
  to: string;
  followLabels: string[];
  confirmUrl: string;
  unsubscribes: Array<{ label: string; url: string; listUnsubscribeUrl: string }>;
  manageUrl: string;
  postalAddress: string | null;
  idempotencyKey: string;
}): MailMessage {
  const followLine = input.followLabels.join(", ");
  const unsubLines = input.unsubscribes.map(
    (follow) => `Unsubscribe from ${follow.label}: ${follow.url}`,
  );
  const text = [
    `Confirm your KidRecall alerts for ${followLine}.`,
    "",
    "Nothing is turned on until you confirm. This link expires in 48 hours.",
    input.confirmUrl,
    "",
    "A later notice is only a possible match unless it names your model number. Check the model number on your product.",
    "",
    "If you did not ask for this, ignore the email or use a one-click unsubscribe link:",
    ...unsubLines,
    "",
    footer(input.postalAddress, input.manageUrl),
  ].join("\n");

  const unsubHtml = input.unsubscribes
    .map(
      (follow) =>
        `<li><a href="${escapeHtml(follow.url)}">Unsubscribe from ${escapeHtml(follow.label)}</a></li>`,
    )
    .join("");
  const html = `<!DOCTYPE html><html><body>
<p>Confirm your KidRecall alerts for ${escapeHtml(followLine)}.</p>
<p>Nothing is turned on until you confirm. This link expires in 48 hours.</p>
<p><a href="${escapeHtml(input.confirmUrl)}">Confirm these alerts</a></p>
<p>A later notice is only a possible match unless it names your model number. Check the model number on your product.</p>
<p>If you did not ask for this, ignore the email or unsubscribe in one click:</p>
<ul>${unsubHtml}</ul>
${footerHtml(input.postalAddress, input.manageUrl)}
</body></html>`;

  return {
    from: ALERT_FROM,
    to: input.to,
    subject: "Confirm your KidRecall alerts",
    text,
    html,
    headers: listUnsubscribe(input.unsubscribes.map((follow) => follow.listUnsubscribeUrl)),
    idempotencyKey: input.idempotencyKey,
  };
}

export interface DigestRecall {
  title: string;
  dateLabel: string;
  recallUrl: string;
  officialUrl: string | null;
  severityLabel: string;
  /** Name-only and category hits stay a possible match. A model number hit is labeled on its own. */
  matchNote: "model" | "possible";
  /** A CPSC product safety warning, which is not a recall. */
  warning?: boolean;
}

function recallNote(note: DigestRecall["matchNote"]): string {
  if (note === "model") return "Model number match. Check the official notice and the number on your product.";
  return "Possible match. Please check the model number on your product.";
}

export function digestMail(input: {
  to: string;
  follows: Array<{ label: string; unsubscribeUrl: string; listUnsubscribeUrl: string }>;
  recalls: DigestRecall[];
  manageUrl: string;
  postalAddress: string | null;
  idempotencyKey: string;
}): MailMessage {
  const followLine = input.follows.map((follow) => follow.label).join(", ");
  const blocks = input.recalls.map((recall) => {
    const official =
      recall.officialUrl && isOfficialHttpUrl(recall.officialUrl) ? recall.officialUrl : null;
    return [
      recall.warning ? "CPSC warning (no recall)" : "",
      recallNote(recall.matchNote),
      `${recall.title}`,
      `${recall.severityLabel} · ${recall.dateLabel}`,
      recall.recallUrl,
      official ? `${recall.warning ? "Official CPSC warning" : "Official notice"}: ${official}` : "",
    ]
      .filter(Boolean)
      .join("\n");
  });
  const unsubLines = input.follows.map(
    (follow) => `Unsubscribe from ${follow.label}: ${follow.unsubscribeUrl}`,
  );
  const text = [
    `You follow: ${followLine}`,
    "",
    ...blocks.flatMap((block) => [block, ""]),
    ...unsubLines,
    "",
    footer(input.postalAddress, input.manageUrl),
  ].join("\n");

  const items = input.recalls
    .map((recall) => {
      const official =
        recall.officialUrl && isOfficialHttpUrl(recall.officialUrl)
          ? `<br><a href="${escapeHtml(recall.officialUrl)}">${recall.warning ? "Official CPSC warning" : "Official notice"}</a>`
          : "";
      const warningLine = recall.warning ? `${escapeHtml("CPSC warning (no recall)")}<br>` : "";
      return `<li>${warningLine}${escapeHtml(recallNote(recall.matchNote))}<br><a href="${escapeHtml(recall.recallUrl)}">${escapeHtml(recall.title)}</a><br>${escapeHtml(recall.severityLabel)} · ${escapeHtml(recall.dateLabel)}${official}</li>`;
    })
    .join("");
  const unsubHtml = input.follows
    .map(
      (follow) =>
        `<li><a href="${escapeHtml(follow.unsubscribeUrl)}">Unsubscribe from ${escapeHtml(follow.label)}</a></li>`,
    )
    .join("");
  const html = `<!DOCTYPE html><html><body>
<p>You follow: ${escapeHtml(followLine)}</p>
<ul>${items}</ul>
<ul>${unsubHtml}</ul>
${footerHtml(input.postalAddress, input.manageUrl)}
</body></html>`;

  const anyPossible = input.recalls.some((recall) => recall.matchNote !== "model");
  const subject = anyPossible
    ? input.recalls.length === 1
      ? "Possible recall match to check"
      : "Possible recall matches to check"
    : input.recalls.length === 1
      ? "Model number match to check"
      : "Model number matches to check";

  return {
    from: ALERT_FROM,
    to: input.to,
    subject,
    text,
    html,
    headers: listUnsubscribe(input.follows.map((follow) => follow.listUnsubscribeUrl)),
    idempotencyKey: input.idempotencyKey,
  };
}

export function manageLinkMail(input: {
  to: string;
  manageUrl: string;
  unsubscribes: Array<{ label: string; url: string; listUnsubscribeUrl: string }>;
  postalAddress: string | null;
  idempotencyKey: string;
}): MailMessage {
  const unsubLines = input.unsubscribes.map(
    (follow) => `Unsubscribe from ${follow.label}: ${follow.url}`,
  );
  const text = [
    "Use this link to add, remove, or delete your KidRecall alerts. It expires in 30 days.",
    input.manageUrl,
    "",
    "If you did not ask for this, you can ignore it.",
    ...unsubLines,
    "",
    footer(input.postalAddress, input.manageUrl),
  ].join("\n");
  const unsubHtml = input.unsubscribes
    .map(
      (follow) =>
        `<li><a href="${escapeHtml(follow.url)}">Unsubscribe from ${escapeHtml(follow.label)}</a></li>`,
    )
    .join("");
  const html = `<!DOCTYPE html><html><body>
<p>Use this link to add, remove, or delete your KidRecall alerts. It expires in 30 days.</p>
<p><a href="${escapeHtml(input.manageUrl)}">Manage alerts</a></p>
<p>If you did not ask for this, you can ignore it.</p>
<ul>${unsubHtml}</ul>
${footerHtml(input.postalAddress, input.manageUrl)}
</body></html>`;
  return {
    from: ALERT_FROM,
    to: input.to,
    subject: "Your KidRecall manage link",
    text,
    html,
    headers: listUnsubscribe(input.unsubscribes.map((follow) => follow.listUnsubscribeUrl)),
    idempotencyKey: input.idempotencyKey,
  };
}
