import { firstSentences } from "@/lib/text";

export function whatToDoNow(remedyText: string): string {
  const sentence = firstSentences(remedyText, 1);
  if (sentence) return sentence;
  return "Check the official notice for what to do, and contact the manufacturer.";
}

export function remedyLabel(type: string): string {
  if (type === "refund") return "Refund";
  if (type === "repair") return "Repair";
  if (type === "replace") return "Replace";
  return "Other";
}
