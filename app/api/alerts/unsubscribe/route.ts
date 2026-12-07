import { connection } from "next/server";
import { handleUnsubscribe } from "@/lib/alerts/cron";
import { sameOriginPost } from "@/lib/alerts/http";

function redirectToResult(code: string): Response {
  return new Response(null, {
    status: 303,
    headers: {
      location: `/alerts/unsubscribed?result=${code}`,
      "cache-control": "no-store",
    },
  });
}

function redirectToConfirmPage(token: string): Response {
  const location = `/alerts/unsubscribe?token=${encodeURIComponent(token)}`;
  return new Response(null, {
    status: 303,
    headers: {
      location,
      "cache-control": "no-store",
    },
  });
}

export async function GET(request: Request) {
  await connection();
  const token = new URL(request.url).searchParams.get("token") ?? "";
  return redirectToConfirmPage(token);
}

export async function POST(request: Request) {
  await connection();
  const contentType = (request.headers.get("content-type") ?? "").toLowerCase();
  if (!contentType.includes("application/x-www-form-urlencoded")) {
    return new Response(null, { status: 400, headers: { "cache-control": "no-store" } });
  }
  const raw = await request.text();
  if (raw.length > 2000) return new Response(null, { status: 400, headers: { "cache-control": "no-store" } });
  const params = new URLSearchParams(raw);

  if (params.get("List-Unsubscribe") === "One-Click") {
    const token = new URL(request.url).searchParams.get("token") ?? "";
    const result = await handleUnsubscribe(token);
    return new Response(null, {
      status: result.status === 200 ? 200 : 400,
      headers: { "cache-control": "no-store" },
    });
  }

  if (params.get("confirm") === "yes") {
    if (!sameOriginPost(request)) {
      return new Response(null, { status: 403, headers: { "cache-control": "no-store" } });
    }
    const token = params.get("token") ?? "";
    const result = await handleUnsubscribe(token);
    return redirectToResult(result.code);
  }

  return new Response(null, { status: 400, headers: { "cache-control": "no-store" } });
}
