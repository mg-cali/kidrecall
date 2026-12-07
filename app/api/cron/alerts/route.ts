import { connection } from "next/server";
import { handleCron } from "@/lib/alerts/cron";

export async function GET(request: Request) {
  await connection();
  return handleCron(request);
}
