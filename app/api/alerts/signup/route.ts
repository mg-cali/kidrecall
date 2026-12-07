import { connection } from "next/server";
import { handleSignup } from "@/lib/alerts/cron";
import { clientIp, readSignupPayload, respond, sameOriginPost } from "@/lib/alerts/http";

export async function POST(request: Request) {
  await connection();
  if (!sameOriginPost(request)) return respond(request, 403, "forbidden", "/alerts/requested");
  const payload = await readSignupPayload(request);
  const result = await handleSignup(payload, clientIp(request));
  return respond(request, result.status, result.code, "/alerts/requested");
}
