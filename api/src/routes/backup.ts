import { HttpError, requireOwner, router } from "../http";
import { backupName, backupStorageReady, blobReady, exportSnapshot, listBackups, offsiteStatus, packSnapshot, saveBackup } from "../backup";
import { sameSecret } from "../auth";

const backup = router();
export const backupRouter = backup.instance;
const cron = router();
export const backupCronRouter = cron.instance;

// Called every 6 hours by a GitHub Actions schedule, and once a day by Vercel Cron as a second trigger.
cron.get("/", async (request, response) => {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret || !backupStorageReady()) throw new HttpError(404, "Sao lưu tự động chưa được cấu hình");
  if (!sameSecret(request.get("authorization") ?? "", `Bearer ${secret}`)) {
    throw new HttpError(401, "Token sao lưu không hợp lệ");
  }
  const saved = await saveBackup();
  // 502 makes the scheduler show a failed run, which is how a missed backup gets noticed.
  response.status(saved.errors.length ? 502 : 200).json({ ok: !saved.errors.length, ...saved });
});

backup.get("/", async (_request, response) => {
  requireOwner(response);
  if (!backupStorageReady()) return response.json({ automatic: false, backups: [], offsite: { configured: false } });
  const [backups, offsite] = await Promise.all([
    blobReady() ? listBackups().then(list => list.slice(0, 10).map(({ url: _url, ...item }) => item)) : [],
    offsiteStatus(),
  ]);
  response.json({ automatic: true, backups, offsite });
});

backup.post("/", async (_request, response) => {
  requireOwner(response);
  if (!backupStorageReady()) throw new HttpError(409, "Chưa kết nối kho lưu trữ cho sao lưu tự động");
  const saved = await saveBackup();
  if (saved.errors.length) throw new HttpError(502, saved.errors.join("; "));
  response.json(saved);
});

backup.get("/download", async (_request, response) => {
  requireOwner(response);
  response.set({
    "Content-Type": "application/gzip",
    "Content-Disposition": `attachment; filename="${backupName()}"`,
    "Cache-Control": "private, no-store",
  }).send(packSnapshot(await exportSnapshot()));
});
