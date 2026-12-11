import type { NextRequest } from "next/server";
import { apiHeaders, authConfig, matchesRequestOrigin, sessionCookie } from "@/lib/auth";
import { apiUrl } from "@/lib/api-origin";

const names = new Set(["dashboard", "stock", "orders", "customers", "reports", "staff", "backup", "health", "sync-failures", "export"]);
const noStore = { "Cache-Control": "private, no-store" };

async function forward(request: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  const { path } = await context.params;
  if (!names.has(path[0]) || path.some(segment => !/^[a-zA-Z0-9_-]+$/.test(segment))) {
    return Response.json({ error: "Không tìm thấy đường dẫn" }, { status: 404, headers: noStore });
  }

  const config = authConfig();
  const identity = apiHeaders(config, request.headers.get("authorization"), request.cookies.get(sessionCookie)?.value);
  if (identity === null) {
    return Response.json({ error: config ? "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại." : "Cần cấu hình đăng nhập WULENS" },
      { status: config ? 401 : 503, headers: noStore });
  }

  const write = request.method !== "GET";
  const origin = request.headers.get("origin");
  if (write && origin && !matchesRequestOrigin(origin, request.nextUrl, request.headers.get("host"))) {
    return Response.json({ error: "Nguồn gửi yêu cầu không hợp lệ" }, { status: 403, headers: noStore });
  }
  if (write && request.headers.get("content-type")?.split(";")[0] !== "application/json") {
    return Response.json({ error: "Yêu cầu cần dữ liệu JSON" }, { status: 415, headers: noStore });
  }

  const lensUnit = request.headers.get("X-WULENS-Lens-Unit");
  // Writes queued on a phone carry these, so the API can apply each only once and log the ones it refuses.
  const passed = Object.fromEntries(["Idempotency-Key", "X-Wulens-Replay", "X-Wulens-Queued-At"]
    .flatMap(name => request.headers.get(name) ? [[name, request.headers.get(name)!]] : []));
  const url = await apiUrl("/" + path.join("/"));
  url.search = request.nextUrl.search;
  try {
    const started = performance.now();
    const upstream = await fetch(url, {
      method: request.method, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(25000),
      headers: { ...identity, ...(write && { "Content-Type": "application/json" }), ...(lensUnit && { "X-WULENS-Lens-Unit": lensUnit }), ...passed },
      body: write ? await request.text() : undefined,
    });
    const ms = Math.round(performance.now() - started);
    console.log(`[timing] backend ${request.method} /${path.join("/")} ${upstream.status} ${ms}ms`);
    const disposition = upstream.headers.get("content-disposition");
    return new Response(upstream.body, {
      status: upstream.status, headers: {
        ...noStore, "Content-Type": upstream.headers.get("content-type") ?? "application/json", "Server-Timing": `api;dur=${ms}`,
        ...(disposition && { "Content-Disposition": disposition }),
      },
    });
  } catch {
    return Response.json({ error: "Không kết nối được máy chủ" }, { status: 502, headers: noStore });
  }
}

export { forward as GET, forward as POST, forward as PATCH };
