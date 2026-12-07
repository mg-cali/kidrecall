export const CONTACT_ERRORS = {
  name: "Use a shorter name, or leave it blank.",
  email: "Enter a valid email address.",
  topic: "Choose a topic.",
  message: "Enter a message.",
  rate: "Please wait a little while, then try again.",
  busy: "We've reached today's message limit. Please try again tomorrow, or email support@kidrecall.com.",
  unconfigured: "Please email us instead",
  send: "We could not send that. Please email us instead",
} as const;

export type ContactNotice = keyof typeof CONTACT_ERRORS;

export function contactNotice(value: string): ContactNotice | null {
  if (Object.prototype.hasOwnProperty.call(CONTACT_ERRORS, value)) return value as ContactNotice;
  return null;
}
