import { Prisma, type PrismaClient } from "@prisma/client";
import { del, list, put } from "@vercel/blob";
import { gzipSync } from "node:zlib";
import { db, vnDate } from "./db";
import { listOffsite, r2Ready, uploadOffsite } from "./r2";

// Parents come before children so a restore never breaks a foreign key.
const tables = [
  "warehouse", "lensModel", "lensVariant", "accessory", "customer", "order", "orderItem",
  "orderGift", "stockMovement", "accessoryMovement", "viettelPostTracking", "staffUser", "orderExchange", "syncFailure",
] as const;
const sequences = [
  "Warehouse", "LensModel", "LensVariant", "Accessory", "Customer", "Order", "OrderItem",
  "StockMovement", "AccessoryMovement", "StaffUser", "OrderExchange", "SyncFailure",
];
const folder = "backups/";
const keep = 30;

type Rows = Record<string, unknown>[];
export type Snapshot = { version: 1; createdAt: string; tables: Record<(typeof tables)[number], Rows> };
type Delegate = { findMany(): Promise<Rows>; createMany(args: { data: Rows }): Promise<unknown>; count(): Promise<number> };
const table = (client: unknown, name: string) => (client as Record<string, Delegate>)[name];

export async function exportSnapshot(): Promise<Snapshot> {
  // One repeatable-read transaction, so stock and orders in the file agree with each other.
  const data = await db.$transaction(async tx => {
    const result = {} as Snapshot["tables"];
    for (const name of tables) result[name] = await table(tx, name).findMany();
    return result;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead, timeout: 30_000 });
  return { version: 1, createdAt: new Date().toISOString(), tables: data };
}

export const packSnapshot = (snapshot: Snapshot) => gzipSync(JSON.stringify(snapshot));
export const backupName = () => `wulens-${vnDate()}-${new Date().toISOString().slice(11, 19).replaceAll(":", "")}.json.gz`;

// Loads a snapshot into a freshly migrated, empty database. Refuses to touch existing data.
export async function restoreSnapshot(client: PrismaClient, snapshot: Snapshot) {
  if (snapshot.version !== 1) throw new Error("Bản sao lưu không đúng định dạng");
  await client.$transaction(async tx => {
    for (const name of tables.filter(name => name !== "warehouse")) {
      if (await table(tx, name).count()) throw new Error("Chỉ khôi phục vào database trống");
    }
    await tx.warehouse.deleteMany();
    for (const name of tables) {
      const rows = snapshot.tables[name] ?? [];
      for (let offset = 0; offset < rows.length; offset += 1000) {
        await table(tx, name).createMany({ data: rows.slice(offset, offset + 1000) });
      }
    }
    const [{ schema }] = await tx.$queryRaw<{ schema: string }[]>`SELECT current_schema()::text AS schema`;
    for (const name of sequences) {
      const target = `"${schema}"."${name}"`;
      await tx.$executeRawUnsafe(
        `SELECT setval(pg_get_serial_sequence('${target}', 'id'), COALESCE((SELECT MAX(id) FROM ${target}), 0) + 1, false)`,
      );
    }
  }, { timeout: 120_000 });
}

export const blobReady = () => !!(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);
export const backupStorageReady = () => blobReady() || r2Ready();

export async function listBackups() {
  const { blobs } = await list({ prefix: folder, limit: 1000 });
  return blobs
    .map(blob => ({ name: blob.pathname.slice(folder.length), size: blob.size, uploadedAt: blob.uploadedAt, url: blob.url }))
    .sort((a, b) => b.uploadedAt.getTime() - a.uploadedAt.getTime());
}

// Saves one backup to every store that is set up. A failure in one store is reported after the others were tried.
export async function saveBackup() {
  const file = packSnapshot(await exportSnapshot());
  const name = backupName();
  const result: { name: string; size: number; blob?: "ok"; offsite?: "ok"; errors: string[] } = { name, size: file.length, errors: [] };
  if (blobReady()) {
    try {
      // Private: the file holds customer names, phones and addresses.
      await put(folder + name, file, { access: "private", contentType: "application/gzip" });
      const old = (await listBackups()).slice(keep);
      if (old.length) await del(old.map(backup => backup.url));
      result.blob = "ok";
    } catch (error) {
      result.errors.push(`Vercel Blob: ${error instanceof Error ? error.message : error}`);
    }
  }
  if (r2Ready()) {
    try {
      await uploadOffsite(name, file);
      result.offsite = "ok";
    } catch (error) {
      result.errors.push(`R2: ${error instanceof Error ? error.message : error}`);
    }
  }
  return result;
}

export async function offsiteStatus() {
  if (!r2Ready()) return { configured: false as const };
  try {
    const [latest] = await listOffsite();
    return { configured: true as const, latest: latest ? { name: latest.key.replace(/^backups\//, ""), size: latest.size, uploadedAt: new Date(latest.time) } : null };
  } catch (error) {
    return { configured: true as const, latest: null, error: error instanceof Error ? error.message : String(error) };
  }
}
