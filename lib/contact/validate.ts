import { CONTACT_TOPICS, type ContactTopic } from "@/lib/contact/topics";

export interface ContactDraft {
  name: string;
  email: string;
  topic: ContactTopic;
  message: string;
}

export type ContactFieldError = "name" | "email" | "topic" | "message";

export type ParsedContact =
  | { ok: true; honeypot: true }
  | { ok: true; honeypot: false; value: ContactDraft }
  | { ok: false; error: ContactFieldError };

const TOPIC_VALUES = new Set<string>(CONTACT_TOPICS.map((item) => item.value));

function cleanLine(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function hasControlChars(value: string): boolean {
  return /[\u0000-\u001F\u007F]/.test(value);
}

export function validContactName(name: string): boolean {
  if (!name) return true;
  if (name.length > 80) return false;
  if (hasControlChars(name) || /[<>]/.test(name)) return false;
  return /^[\p{L}\p{M}\p{N} .,'’\-]+$/u.test(name);
}

export function validContactEmail(email: string): boolean {
  if (!email || email.length > 254) return false;
  if (hasControlChars(email) || /[<>\s]/.test(email)) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function validContactMessage(message: string): boolean {
  if (!message || message.length > 4000) return false;
  return !/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(message);
}

export function parseContactForm(params: URLSearchParams): ParsedContact {
  if (params.getAll("company").some((value) => value.trim() !== "")) {
    return { ok: true, honeypot: true };
  }

  const name = cleanLine(params.get("name") ?? "");
  const email = cleanLine(params.get("email") ?? "").toLowerCase();
  const topic = cleanLine(params.get("topic") ?? "");
  const message = (params.get("message") ?? "").trim();

  if (!validContactName(name)) return { ok: false, error: "name" };
  if (!validContactEmail(email)) return { ok: false, error: "email" };
  if (!TOPIC_VALUES.has(topic)) return { ok: false, error: "topic" };
  if (!validContactMessage(message)) return { ok: false, error: "message" };

  return {
    ok: true,
    honeypot: false,
    value: { name, email, topic: topic as ContactTopic, message },
  };
}
