import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const sessionCookie = "wulens_session";
export const sessionSeconds = 7 * 24 * 60 * 60;
type AuthConfig = { username: string; authorization: string };

export function basicAuthorization(username: string, password: string) {
  return "Basic " + Buffer.from(username + ":" + password, "utf8").toString("base64");
}

// false enables local development without credentials; null means production is misconfigured.
export function authConfig(): AuthConfig | false | null {
  const user = process.env.WULENS_USER;
  const password = process.env.WULENS_PASSWORD;
  if (!user && !password && process.env.NODE_ENV !== "production") return false;
  if (!user || !password || user.includes(":")) return null;
  return { username: user, authorization: basicAuthorization(user, password) };
}

export function sameCredential(a: string, b: string) {
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(a), digest(b));
}

export function matchesLogin(config: AuthConfig, username: string, password: string) {
  if (sameCredential(basicAuthorization(username, password), config.authorization)) return true;
  const cleaned = password.replace(/^[\u200b\ufeff]+|[\u200b\ufeff]+$/g, "");
  return cleaned !== password && sameCredential(basicAuthorization(username, cleaned), config.authorization);
}

function sign(config: AuthConfig, payload: string) {
  return createHmac("sha256", config.authorization).update("wulens-session-v1:" + payload).digest("base64url");
}

// Owner sessions are "expires.signature"; employee sessions are "expires.id.version.signature".
export function createSession(config: AuthConfig, staff?: { id: number; sessionVersion: number }) {
  const expires = String(Math.floor(Date.now() / 1000) + sessionSeconds);
  const payload = staff ? `${expires}.${staff.id}.${staff.sessionVersion}` : expires;
  return payload + "." + sign(config, payload);
}

function readSession(config: AuthConfig, session?: string) {
  const match = session?.match(/^((\d{1,12})(?:\.(\d{1,9}\.\d{1,9}))?)\.([A-Za-z0-9_-]{43})$/);
  if (!match) return null;
  const [, payload, expires, staff, signature] = match;
  if (Number(expires) <= Math.floor(Date.now() / 1000) || !sameCredential(signature, sign(config, payload))) return null;
  return { staff };
}

// Headers for calling the API on behalf of this visitor, or null if they are not signed in.
export function apiHeaders(config: AuthConfig | false | null, authorization: string | null, session?: string): Record<string, string> | null {
  if (config === false) return {};
  if (!config) return null;
  const found = readSession(config, session);
  if (found) return { authorization: config.authorization, ...(found.staff && { "x-wulens-staff": found.staff }) };
  if (authorization && sameCredential(authorization, config.authorization)) return { authorization: config.authorization };
  return null;
}

export function returnPath(value: unknown) {
  if (typeof value !== "string" || !value.startsWith("/") || /[\\\x00-\x1f\x7f]/.test(value)) return "/";
  const app = "https://wulens.invalid";
  const url = new URL(value, app);
  return url.origin === app && !url.pathname.startsWith("//") && !url.pathname.startsWith("/login") ? url.pathname + url.search : "/";
}

export function matchesRequestOrigin(origin: string | null, nextUrl: Pick<URL, "origin" | "protocol" | "hostname" | "port">, host: string | null) {
  if (origin === nextUrl.origin) return true;
  if (!origin || nextUrl.protocol !== "http:" || !["localhost", "127.0.0.1", "[::1]"].includes(nextUrl.hostname)) return false;
  try {
    const source = new URL(origin);
    return source.origin === origin && source.protocol === "http:" && source.host === host &&
      source.port === nextUrl.port && ["localhost", "127.0.0.1", "[::1]"].includes(source.hostname);
  } catch {
    return false;
  }
}
