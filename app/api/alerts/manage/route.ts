import { connection } from "next/server";
import { handleManageChange, handleManageLink } from "@/lib/alerts/cron";
import { clientIp, respond, sameOriginPost } from "@/lib/alerts/http";
import { manageFromForm } from "@/lib/alerts/validate";

function redirectManage(token: string, code: string): Response {
  const params = new URLSearchParams({ result: code });
  if (token && code !== "sent") params.set("token", token);
  return new Response(null, {
    status: 303,
    headers: {
      location: `/alerts/manage?${params.toString()}`,
      "cache-control": "no-store",
    },
  });
}

async function readBody(request: Request): Promise<unknown> {
  const raw = await request.text();
  if (raw.length > 16_000) return null;
  const contentType = (request.headers.get("content-type") ?? "").toLowerCase();
  if (contentType.includes("application/json")) {
    try {
      return JSON.parse(raw) as unknown;
    } catch {
      return null;
    }
  }
  const params = new URLSearchParams(raw);
  if (params.get("action") === "link") {
    return { action: "link", email: params.get("email") ?? "" };
  }
  return manageFromForm(params);
}

export async function POST(request: Request) {
  await connection();
  if (!sameOriginPost(request)) return respond(request, 403, "forbidden", "/alerts/manage");
  const payload = await readBody(request);
  const action =
    payload && typeof payload === "object" && !Array.isArray(payload)
      ? (payload as { action?: unknown }).action
      : undefined;
  if (action === "link") {
    const linkBody =
      payload && typeof payload === "object" && !Array.isArray(payload)
        ? { email: (payload as { email?: unknown }).email }
        : null;
    const result = await handleManageLink(linkBody, clientIp(request));
    return respond(request, result.status, result.code === "accepted" ? "sent" : result.code, "/alerts/manage");
  }
  const result = await handleManageChange(payload, clientIp(request));
  if ((request.headers.get("accept") ?? "").includes("application/json")) {
    return Response.json(
      { ok: result.status < 400, code: result.code },
      { status: result.status, headers: { "cache-control": "no-store" } },
    );
  }
  return redirectManage(result.token ?? "", result.code);
}
