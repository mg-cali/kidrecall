import { createHmac, timingSafeEqual } from "node:crypto";

export type TokenPurpose = "confirm" | "unsubscribe" | "manage";

const CONFIRM_SECONDS = 60 * 60 * 48;
const UNSUBSCRIBE_SECONDS = 60 * 60 * 24 * 400;
const MANAGE_SECONDS = 60 * 60 * 24 * 30;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const ALERT_TOKEN_PATTERN = /^[A-Za-z0-9_-]{20,3000}\.[A-Za-z0-9_-]{20,200}$/;

export function confirmExpiry(now: Date): number {
  return Math.floor(now.getTime() / 1000) + CONFIRM_SECONDS;
}

export function unsubscribeExpiry(now: Date): number {
  return Math.floor(now.getTime() / 1000) + UNSUBSCRIBE_SECONDS;
}

export function manageExpiry(now: Date): number {
  return Math.floor(now.getTime() / 1000) + MANAGE_SECONDS;
}

function sign(body: string, secret: string): string {
  return createHmac("sha256", secret).update(body).digest("base64url");
}

export interface TokenClaims {
  purpose: TokenPurpose;
  sid?: string;
  sids?: string[];
  exp: number;
}

export function signAlertToken(payload: TokenClaims, secret: string): string {
  if (secret.length < 32) throw new Error("token secret is too short");
  const bodyObject: Record<string, unknown> = { v: 1, purpose: payload.purpose, exp: payload.exp };
  if (payload.purpose === "confirm" && payload.sids && payload.sids.length > 0) {
    bodyObject.sids = payload.sids;
  } else if (payload.sid) {
    bodyObject.sid = payload.sid;
  } else {
    throw new Error("token is missing a subject");
  }
  const body = Buffer.from(JSON.stringify(bodyObject), "utf8").toString("base64url");
  return `${body}.${sign(body, secret)}`;
}

export interface AlertToken {
  sid: string;
  sids: string[];
}

function readSids(parsed: { sid?: unknown; sids?: unknown }): string[] | null {
  if (Array.isArray(parsed.sids)) {
    if (parsed.sids.length < 1 || parsed.sids.length > 20) return null;
    const sids: string[] = [];
    for (const value of parsed.sids) {
      if (typeof value !== "string" || !UUID.test(value)) return null;
      sids.push(value);
    }
    return sids;
  }
  if (typeof parsed.sid === "string" && UUID.test(parsed.sid)) return [parsed.sid];
  return null;
}

export function readAlertToken(
  token: string,
  secret: string,
  purpose: TokenPurpose,
  now: Date,
  allowExpired = false,
): AlertToken | null {
  if (secret.length < 32) return null;
  if (token.length > 4000) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig || !/^[A-Za-z0-9_-]+$/.test(body) || !/^[A-Za-z0-9_-]+$/.test(sig)) return null;
  const expected = sign(body, secret);
  const actualBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expected);
  if (actualBuf.length !== expectedBuf.length || !timingSafeEqual(actualBuf, expectedBuf)) return null;
  let parsed: { v?: unknown; purpose?: unknown; sid?: unknown; sids?: unknown; exp?: unknown; email?: unknown };
  try {
    parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as typeof parsed;
  } catch {
    return null;
  }
  if (parsed.v !== 1 || parsed.purpose !== purpose) return null;
  if ("email" in parsed && parsed.email !== undefined) return null;
  const sids = readSids(parsed);
  if (!sids) return null;
  if (purpose === "confirm" && Array.isArray(parsed.sids) && parsed.sid !== undefined) return null;
  if (purpose !== "confirm" && Array.isArray(parsed.sids)) return null;
  if (typeof parsed.exp !== "number" || !Number.isFinite(parsed.exp)) return null;
  if (!allowExpired && parsed.exp < Math.floor(now.getTime() / 1000)) return null;
  return { sid: sids[0] ?? "", sids };
}
