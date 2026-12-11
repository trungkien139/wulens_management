import { AwsClient } from "aws4fetch";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

// Off-site copy of every backup, in a Cloudflare R2 bucket (S3 compatible) that does not depend on Vercel.
const folder = "backups/";
const magic = Buffer.from("WLB1");

export const r2Ready = () => !!(process.env.R2_ACCOUNT_ID && process.env.R2_ACCESS_KEY_ID && process.env.R2_SECRET_ACCESS_KEY && process.env.R2_BUCKET);

function client() {
  const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET } = process.env;
  return {
    http: new AwsClient({ accessKeyId: R2_ACCESS_KEY_ID!, secretAccessKey: R2_SECRET_ACCESS_KEY!, service: "s3", region: "auto" }),
    base: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com/${R2_BUCKET}`,
  };
}

// Optional: BACKUP_ENCRYPTION_KEY is 32 random bytes in base64. Without it the file is stored as is.
function encryptionKey() {
  const value = process.env.BACKUP_ENCRYPTION_KEY?.trim();
  if (!value) return null;
  const key = Buffer.from(value, "base64");
  if (key.length !== 32) throw new Error("BACKUP_ENCRYPTION_KEY phải là 32 byte mã hóa base64");
  return key;
}

export function encryptBackup(file: Buffer) {
  const key = encryptionKey();
  if (!key) return file;
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const body = Buffer.concat([cipher.update(file), cipher.final()]);
  return Buffer.concat([magic, iv, cipher.getAuthTag(), body]);
}

export function decryptBackup(file: Buffer) {
  if (!file.subarray(0, 4).equals(magic)) return file;
  const key = encryptionKey();
  if (!key) throw new Error("Bản sao lưu đã mã hóa, cần BACKUP_ENCRYPTION_KEY");
  const decipher = createDecipheriv("aes-256-gcm", key, file.subarray(4, 16));
  decipher.setAuthTag(file.subarray(16, 32));
  return Buffer.concat([decipher.update(file.subarray(32)), decipher.final()]);
}

type Item = { key: string; time: number };

// Every copy of the last 7 days, then one per day up to 30 days, then one per month up to a year.
export function keepers(items: Item[], now = Date.now()) {
  const day = 86_400_000;
  const keep = new Set<string>();
  const seen = new Set<string>();
  for (const item of [...items].sort((a, b) => b.time - a.time)) {
    const age = now - item.time;
    const date = new Date(item.time).toISOString();
    if (age <= 7 * day) keep.add(item.key);
    else if (age <= 30 * day) {
      if (!seen.has("d" + date.slice(0, 10))) { seen.add("d" + date.slice(0, 10)); keep.add(item.key); }
    } else if (age <= 366 * day) {
      if (!seen.has("m" + date.slice(0, 7))) { seen.add("m" + date.slice(0, 7)); keep.add(item.key); }
    }
  }
  return keep;
}

export async function listOffsite() {
  const { http, base } = client();
  const items: (Item & { size: number })[] = [];
  let token = "";
  do {
    const response = await http.fetch(`${base}?list-type=2&prefix=${folder}${token ? `&continuation-token=${encodeURIComponent(token)}` : ""}`);
    if (!response.ok) throw new Error(`R2 từ chối danh sách (HTTP ${response.status})`);
    const xml = await response.text();
    for (const match of xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)) {
      const part = (name: string) => match[1].match(new RegExp(`<${name}>([^<]*)</${name}>`))?.[1] ?? "";
      items.push({ key: part("Key"), time: Date.parse(part("LastModified")), size: Number(part("Size")) });
    }
    token = xml.match(/<NextContinuationToken>([^<]*)<\/NextContinuationToken>/)?.[1] ?? "";
  } while (token);
  return items.sort((a, b) => b.time - a.time);
}

export async function uploadOffsite(name: string, file: Buffer) {
  const { http, base } = client();
  const body = encryptBackup(file);
  const response = await http.fetch(`${base}/${folder}${name}`, { method: "PUT", body: new Uint8Array(body), headers: { "Content-Type": "application/gzip" } });
  if (!response.ok) throw new Error(`R2 từ chối bản sao lưu (HTTP ${response.status})`);
  const all = await listOffsite();
  const keep = keepers(all);
  for (const item of all) {
    if (!keep.has(item.key)) await http.fetch(`${base}/${item.key}`, { method: "DELETE" });
  }
  return { size: body.length, encrypted: !!encryptionKey() };
}

export async function latestOffsite() {
  const [latest] = await listOffsite();
  if (!latest) throw new Error("R2 chưa có bản sao lưu nào");
  const { http, base } = client();
  const response = await http.fetch(`${base}/${latest.key}`);
  if (!response.ok) throw new Error(`Không tải được ${latest.key} (HTTP ${response.status})`);
  return { key: latest.key, time: latest.time, file: decryptBackup(Buffer.from(await response.arrayBuffer())) };
}
