// Usage: DATABASE_URL=<empty, migrated database> npx tsx scripts/restore.ts <backup.json.gz | r2:latest>
// An encrypted file needs BACKUP_ENCRYPTION_KEY; r2:latest also needs the R2_* variables.
import { PrismaClient } from "@prisma/client";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { restoreSnapshot, type Snapshot } from "../src/backup";
import { decryptBackup, latestOffsite } from "../src/r2";

async function load(source: string) {
  if (source === "r2:latest") {
    const latest = await latestOffsite();
    console.log(`Dùng bản ${latest.key}`);
    return latest.file;
  }
  return decryptBackup(readFileSync(source));
}

const source = process.argv[2];
if (!source) throw new Error("Thiếu đường dẫn tới file sao lưu, hoặc r2:latest");
const client = new PrismaClient();
load(source)
  .then(file => JSON.parse(gunzipSync(file).toString("utf8")) as Snapshot)
  .then(async snapshot => {
    await restoreSnapshot(client, snapshot);
    console.log(`Đã khôi phục bản sao lưu lúc ${snapshot.createdAt}`);
  })
  .finally(() => client.$disconnect());
