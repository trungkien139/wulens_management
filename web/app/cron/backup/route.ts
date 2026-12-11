import type { NextRequest } from "next/server";
import { apiUrl } from "@/lib/api-origin";

export const maxDuration = 60;

// Vercel Cron calls this daily with "Authorization: Bearer $CRON_SECRET"; the API checks it.
export async function GET(request: NextRequest) {
  const upstream = await fetch(await apiUrl("/cron/backup"), {
    cache: "no-store", headers: { authorization: request.headers.get("authorization") ?? "" },
  });
  return new Response(upstream.body, {
    status: upstream.status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}
