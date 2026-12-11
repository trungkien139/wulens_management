import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { apiHeaders, authConfig, sessionCookie } from "./auth";
import { apiUrl } from "./api-origin";

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function api<T = any>(path: string): Promise<T> {
  const [requestHeaders, requestCookies] = await Promise.all([headers(), cookies()]);
  const identity = apiHeaders(authConfig(), requestHeaders.get("authorization"), requestCookies.get(sessionCookie)?.value);
  if (identity === null) throw new ApiError(401, "Vui lòng đăng nhập");
  const started = performance.now();
  const res = await fetch(await apiUrl(path), {
    cache: "no-store",
    redirect: "error",
    headers: identity,
  });
  console.log(`[timing] render GET ${path.split("?")[0]} ${res.status} ${Math.round(performance.now() - started)}ms`);
  // An employee account that was locked or had its password changed.
  if (res.status === 401 && identity["x-wulens-staff"]) redirect("/login?error=expired");
  if (!res.ok) {
    throw new ApiError(res.status, (await res.json().catch(() => ({}))).error ?? "Không kết nối được máy chủ");
  }
  return res.json();
}
