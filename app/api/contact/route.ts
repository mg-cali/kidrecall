import { connection } from "next/server";
import { handleContactPost } from "@/lib/contact/post";
import { sameOriginContactPost } from "@/lib/contact/request";

export async function POST(request: Request) {
  await connection();
  if (!sameOriginContactPost(request)) {
    return new Response(null, { status: 403, headers: { "cache-control": "no-store" } });
  }
  return handleContactPost(request);
}
