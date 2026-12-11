import { NextResponse, type NextRequest } from "next/server";
import { authConfig, createSession, matchesLogin, matchesRequestOrigin, returnPath, sessionCookie, sessionSeconds } from "@/lib/auth";
import { apiUrl } from "@/lib/api-origin";

const noStore = { "Cache-Control": "private, no-store" };

export async function POST(request: NextRequest) {
  if (!matchesRequestOrigin(request.headers.get("origin"), request.nextUrl, request.headers.get("host"))) {
    return new NextResponse("Yêu cầu đăng nhập không hợp lệ", { status: 403, headers: noStore });
  }
  const type = request.headers.get("content-type")?.split(";")[0];
  if (type !== "application/x-www-form-urlencoded") {
    return new NextResponse("Yêu cầu đăng nhập không hợp lệ", { status: 415, headers: noStore });
  }

  const data = await request.formData();
  const auth = authConfig();
  const redirectTo = (path: string) => new NextResponse(null, { status: 303, headers: { ...noStore, Location: path } });
  const cookie = { httpOnly: true, sameSite: "lax" as const, path: "/", secure: request.nextUrl.protocol === "https:" };
  if (data.get("intent") === "logout") {
    const response = redirectTo("/login");
    response.cookies.set(sessionCookie, "", { ...cookie, maxAge: 0 });
    return response;
  }
  if (auth === false) return redirectTo("/");
  if (!auth) return new NextResponse("Cần cấu hình đăng nhập WULENS", { status: 503, headers: noStore });

  const username = data.get("username");
  const password = data.get("password");
  const next = returnPath(data.get("next"));
  const rejected = () => redirectTo("/login?" + new URLSearchParams({ error: "credentials", next }));
  if (typeof username !== "string" || typeof password !== "string" || username.length > 128 || password.length > 256) {
    return rejected();
  }
  let staff: { id: number; sessionVersion: number } | undefined;
  if (!matchesLogin(auth, username.trim(), password)) {
    const check = await fetch(await apiUrl("/auth/verify"), {
      method: "POST", cache: "no-store", signal: AbortSignal.timeout(10000),
      headers: { authorization: auth.authorization, "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });
    if (!check.ok) return rejected();
    staff = await check.json();
  }

  const response = redirectTo(next);
  response.cookies.set(sessionCookie, createSession(auth, staff), { ...cookie, maxAge: sessionSeconds });
  return response;
}
