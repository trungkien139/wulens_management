import { NextResponse, type NextRequest } from "next/server";
import { apiHeaders, authConfig, sessionCookie } from "@/lib/auth";

export function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  // Backend route handlers verify authentication before forwarding any request.
  if (path.startsWith("/backend/") || path === "/login" || path === "/login/session" ||
      path === "/wulens-avatar.jpg" || path === "/manifest.webmanifest" || path === "/sw.js" ||
      path === "/offline.html" || path === "/healthz" || path.startsWith("/icons/")) {
    return NextResponse.next();
  }

  const auth = authConfig();
  if (auth === false) return NextResponse.next();
  if (!auth) return new NextResponse("Cần cấu hình đăng nhập WULENS", { status: 503 });

  if (apiHeaders(auth, request.headers.get("authorization"), request.cookies.get(sessionCookie)?.value)) {
    return NextResponse.next();
  }
  const login = new URL("/login", request.url);
  login.searchParams.set("next", path + request.nextUrl.search);
  const response = NextResponse.redirect(login);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico|backend/|cron/).*)"] };
