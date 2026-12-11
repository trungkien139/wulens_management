import { exportRouter } from "./routes/export";
import { syncFailuresRouter } from "./routes/sync-failures";
import { idempotency } from "./idempotency";
import express from "express";
import cors from "cors";
import { createHash, timingSafeEqual } from "node:crypto";
import { Prisma } from "@prisma/client";
import { ZodError } from "zod";
import { dashboardRouter } from "./routes/dashboard";
import { stockRouter } from "./routes/stock";
import { ordersRouter } from "./routes/orders";
import { customersRouter } from "./routes/customers";
import { reportsRouter } from "./routes/reports";
import { HttpError } from "./http";
import { resolveActor, type Actor } from "./auth";
import { authRouter, staffRouter } from "./routes/staff";
import { backupCronRouter, backupRouter } from "./routes/backup";
import { db } from "./db";

const app = express();
const user = process.env.WULENS_USER;
const password = process.env.WULENS_PASSWORD;
const authRequired = process.env.NODE_ENV === "production" || !!user || !!password;
if (authRequired && (!user || !password || user.includes(":"))) {
  throw new Error("Cần cấu hình WULENS_USER và WULENS_PASSWORD hợp lệ");
}

const hash = (value: string) => createHash("sha256").update(value).digest();
const expected = hash(`Basic ${Buffer.from(`${user}:${password}`).toString("base64")}`);
// Public and minimal, for uptime monitors: says whether the database answers, and nothing else.
app.get("/api/healthz", async (_request, response) => {
  try {
    await db.$queryRaw`SELECT 1`;
    response.set("Cache-Control", "no-store").json({ ok: true });
  } catch {
    response.set("Cache-Control", "no-store").status(503).json({ ok: false });
  }
});
// Log server time per request so slow endpoints show up in Vercel runtime logs.
let coldStart = true;
app.use((request, response, next) => {
  const started = performance.now();
  const cold = coldStart;
  coldStart = false;
  response.on("finish", () => {
    const ms = Math.round(performance.now() - started);
    console.log(`[timing] ${request.method} ${request.path} ${response.statusCode} ${ms}ms${cold ? " cold" : ""}`);
  });
  next();
});
app.use("/api/cron/backup", backupCronRouter);
app.use(cors(), (request, response, next) => {
  if (!authRequired || timingSafeEqual(hash(request.get("authorization") ?? ""), expected)) {
    next();
    return;
  }
  response.set("WWW-Authenticate", 'Basic realm="WULENS", charset="UTF-8"');
  response.status(401).json({ error: "Vui lòng đăng nhập" });
}, express.json());

app.use(async (request, response, next) => {
  try {
    const actor = await resolveActor(request.get("x-wulens-staff"));
    if (!actor) {
      response.status(401).json({ error: "Tài khoản đã bị khóa hoặc đổi mật khẩu. Vui lòng đăng nhập lại." });
      return;
    }
    response.locals.actor = actor satisfies Actor;
    // Employees never receive purchase costs, whichever endpoint returns them.
    if (!actor.owner) {
      const send = response.json.bind(response);
      response.json = body => send(JSON.parse(JSON.stringify(body ?? null,
        (key, value) => key === "costPrice" || key === "unitCost" ? undefined : value)));
    }
    next();
  } catch (error) {
    next(error);
  }
});

app.use("/api", idempotency);

// Reject writes from already-open pages that still submit lens quantities as pairs.
const lensWritePaths = new Set(["/api/orders", "/api/stock/models", "/api/stock/movements", "/api/stock/count"]);
app.use((request, response, next) => {
  const path = request.path.toLowerCase().replace(/\/+$/, "");
  if (process.env.NODE_ENV === "production" && request.method === "POST" && lensWritePaths.has(path) &&
      request.get("X-WULENS-Lens-Unit") !== "piece") {
    response.status(409).json({ error: "Lens hiện được tính theo chiếc. Vui lòng tải lại trang và kiểm tra số lượng trước khi lưu." });
    return;
  }
  next();
});

// Lets the web app wake the function and the Neon compute before the user's first action.
app.get("/api/health", async (_request, response) => {
  await db.$queryRaw`SELECT 1`;
  response.set("Cache-Control", "no-store").json({ ok: true });
});
app.use("/api/dashboard", dashboardRouter);
app.use("/api/stock", stockRouter);
app.use("/api/orders", ordersRouter);
app.use("/api/customers", customersRouter);
app.use("/api/reports", reportsRouter);
app.use("/api/staff", staffRouter);
app.use("/api/auth", authRouter);
app.use("/api/backup", backupRouter);
app.use("/api/sync-failures", syncFailuresRouter);
app.use("/api/export", exportRouter);
app.use((_request, response) => response.status(404).json({ error: "Không tìm thấy đường dẫn" }));

const handleError: express.ErrorRequestHandler = (error, _request, response, next) => {
  if (response.headersSent) {
    next(error);
    return;
  }
  if (error instanceof ZodError) {
    response.status(400).json({ error: "Dữ liệu không hợp lệ", fields: error.flatten().fieldErrors });
    return;
  }
  if (error instanceof HttpError) {
    response.status(error.status).json({ error: error.message });
    return;
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2025" || error.code === "P2003") {
      response.status(404).json({ error: "Không tìm thấy dữ liệu liên quan" });
      return;
    }
    if (["P2002", "P2034"].includes(error.code)) {
      response.status(409).json({ error: "Dữ liệu bị trùng hoặc vừa được thay đổi. Vui lòng kiểm tra lại." });
      return;
    }
  }
  if (error.status === 400 || error.status === 413) {
    response.status(error.status).json({ error: "Nội dung yêu cầu không hợp lệ" });
    return;
  }
  console.error(error);
  response.status(500).json({ error: "Lỗi máy chủ" });
};
app.use(handleError);

export default app;
