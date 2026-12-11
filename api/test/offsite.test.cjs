const assert = require("node:assert/strict");
const { test } = require("node:test");
require("tsx/cjs");
const { keepers, encryptBackup, decryptBackup } = require("../src/r2.ts");

test("off-site retention keeps 7 days in full, then one per day, then one per month", () => {
  const now = Date.parse("2026-12-12T12:00:00Z");
  const hours = h => now - h * 3_600_000;
  const items = [
    ...[0, 6, 12, 18, 24, 100].map(h => ({ key: `new-${h}`, time: hours(h) })),
    { key: "day-a", time: Date.parse("2026-11-20T01:00:00Z") },
    { key: "day-b", time: Date.parse("2026-11-20T19:00:00Z") },
    { key: "month-a", time: Date.parse("2026-08-02T01:00:00Z") },
    { key: "month-b", time: Date.parse("2026-08-20T01:00:00Z") },
    { key: "too-old", time: Date.parse("2025-01-02T01:00:00Z") },
  ];
  const keep = keepers(items, now);
  for (const h of [0, 6, 12, 18, 24, 100]) assert.ok(keep.has(`new-${h}`));
  assert.ok(keep.has("day-b") && !keep.has("day-a"), "latest of a day is kept");
  assert.ok(keep.has("month-b") && !keep.has("month-a"), "latest of a month is kept");
  assert.ok(!keep.has("too-old"));
});

test("encrypted backups round trip and refuse a wrong key", () => {
  process.env.BACKUP_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");
  const file = Buffer.from("du lieu sao luu");
  const sealed = encryptBackup(file);
  assert.notDeepEqual(sealed, file);
  assert.deepEqual(decryptBackup(sealed), file);
  process.env.BACKUP_ENCRYPTION_KEY = Buffer.alloc(32, 9).toString("base64");
  assert.throws(() => decryptBackup(sealed));
  delete process.env.BACKUP_ENCRYPTION_KEY;
  assert.deepEqual(encryptBackup(file), file);
});
