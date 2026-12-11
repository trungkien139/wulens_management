import { apiUrl } from "@/lib/api-origin";

export const dynamic = "force-dynamic";

// For uptime monitors: 200 when this site and its database both answer, 503 otherwise. No data is returned.
export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  try {
    const response = await fetch(await apiUrl("/healthz"), { cache: "no-store", signal: AbortSignal.timeout(20000) });
    return Response.json({ ok: response.ok }, { status: response.ok ? 200 : 503, headers });
  } catch {
    return Response.json({ ok: false }, { status: 503, headers });
  }
}
