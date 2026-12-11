import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import type { AddressInfo } from "node:net";
import path from "node:path";

const remoteOrigin = process.env.API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:4000";
let embedded: Promise<string> | undefined;

// With API_EMBEDDED=1 the Express API runs inside this function on a loopback port.
// Calls then skip the public network hop to the separate API deployment (~300 ms each).
function startEmbedded() {
  const entry = [process.cwd(), path.join(process.cwd(), "web")]
    .map(base => path.join(base, "..", "api", "dist", "src", "app.js"))
    .find(file => existsSync(file));
  if (!entry) throw new Error("Không tìm thấy bản build API trong web");
  const load = createRequire(entry);
  const app = load(entry).default as { listen: (port: number, host: string, ready: () => void) => import("node:http").Server };
  return new Promise<string>((resolve, reject) => {
    const server = app.listen(0, "127.0.0.1", () => resolve(`http://127.0.0.1:${(server.address() as AddressInfo).port}`));
    server.once("error", reject);
  });
}

async function apiOrigin() {
  if (process.env.API_EMBEDDED !== "1") return remoteOrigin;
  embedded ??= Promise.resolve().then(startEmbedded).catch(error => {
    embedded = undefined;
    throw error;
  });
  try {
    return await embedded;
  } catch (error) {
    console.error("API nội bộ không khởi động được, chuyển sang API riêng.", error);
    return remoteOrigin;
  }
}

export async function apiUrl(route: string) {
  return new URL((await apiOrigin()).replace(/\/+$/, "") + "/api" + route);
}
