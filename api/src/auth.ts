import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { db } from "./db";

const derive = promisify(scrypt) as (password: string, salt: Buffer, length: number) => Promise<Buffer>;

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  return `${salt.toString("base64")}.${(await derive(password, salt, 32)).toString("base64")}`;
}

export async function passwordMatches(password: string, stored: string) {
  const [salt, key] = stored.split(".").map(part => Buffer.from(part, "base64"));
  return timingSafeEqual(await derive(password, salt, key.length), key);
}

// Compares secrets without leaking their length or content through timing.
export function sameSecret(received: string, expected: string) {
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(received), digest(expected));
}

export const ownerName = "Chủ shop";
export type Actor = { name: string; owner: boolean };

// The web app proves it is trusted with the owner's Basic credentials and, for an employee,
// names the account in X-WULENS-Staff ("id.sessionVersion").
export async function resolveActor(staffHeader?: string): Promise<Actor | null> {
  if (!staffHeader) return { name: ownerName, owner: true };
  const match = /^(\d{1,9})\.(\d{1,9})$/.exec(staffHeader);
  if (!match) return null;
  const staff = await db.staffUser.findUnique({ where: { id: Number(match[1]) } });
  if (!staff?.isActive || staff.sessionVersion !== Number(match[2])) return null;
  return { name: staff.name, owner: false };
}
