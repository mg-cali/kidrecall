import { connection } from "next/server";
import { handleConfirm } from "@/lib/alerts/cron";
import { clientIp, respond, sameOriginPost } from "@/lib/alerts/http";

export async function POST(request: Request) {
  await connection();
  if (!sameOriginPost(request)) return respond(request, 403, "forbidden", "/alerts/confirmed");
  const raw = await request.text();
  if (raw.length > 4000) return respond(request, 400, "invalid", "/alerts/confirmed");
  const contentType = (request.headers.get("content-type") ?? "").toLowerCase();
  let token = "";
  if (contentType.includes("application/json")) {
    try {
      const body = JSON.parse(raw) as { token?: unknown };
      token = typeof body.token === "string" ? body.token : "";
    } catch {
      token = "";
    }
  } else {
    token = new URLSearchParams(raw).get("token") ?? "";
  }
  const result = await handleConfirm(token, clientIp(request));
  return respond(request, result.status, result.code, "/alerts/confirmed");
}
