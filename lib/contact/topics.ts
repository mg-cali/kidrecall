export const SUPPORT_EMAIL = "support@kidrecall.com";
export const CONTACT_FROM = "KidRecall <hello@kidrecall.com>";
export const PLEASE_EMAIL = "Please email us instead";
export const OR_EMAIL_LABEL = "Or email support@kidrecall.com";

export const CONTACT_TOPICS = [
  { value: "general", label: "General" },
  { value: "report a recall issue", label: "Report a recall issue" },
  { value: "press", label: "Press" },
  { value: "privacy request", label: "Privacy request" },
] as const;

export type ContactTopic = (typeof CONTACT_TOPICS)[number]["value"];

export function topicLabel(topic: ContactTopic): string {
  return CONTACT_TOPICS.find((item) => item.value === topic)?.label ?? topic;
}
