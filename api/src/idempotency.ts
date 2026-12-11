import type { RequestHandler } from "express";
import { Prisma } from "@prisma/client";
import { db } from "./db";

const keyPattern = /^[A-Za-z0-9_-]{8,100}$/;
const keepDays = 7;

// A write that carries an Idempotency-Key is applied once. Sending it again returns the first answer,
// so a phone can safely retry after losing its connection mid-request.
// A write marked X-Wulens-Replay came from the offline queue: if the server refuses it, the refusal is logged.
export const idempotency: RequestHandler = async (request, response, next) => {
  const key = request.get("Idempotency-Key");
  const replay = request.get("X-Wulens-Replay") === "1";
  if (request.method === "GET" || (!key && !replay)) return next();
  try {
    if (key) {
      if (!keyPattern.test(key)) {
        response.status(400).json({ error: "Khóa chống trùng không hợp lệ" });
        return;
      }
      try {
        await db.idempotencyKey.create({ data: { key, method: request.method, path: request.originalUrl.split("?")[0] } });
      } catch (error) {
        if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") throw error;
        const first = await db.idempotencyKey.findUnique({ where: { key } });
        if (!first || first.method !== request.method || first.path !== request.originalUrl.split("?")[0]) {
          response.status(422).json({ error: "Khóa chống trùng đã dùng cho yêu cầu khác" });
        } else if (first.status === null) {
          response.status(409).json({ error: "Yêu cầu này đang được xử lý, thử lại sau ít giây" });
        } else {
          response.set("Idempotent-Replay", "true").status(first.status).json(first.body);
        }
        return;
      }
      // Old keys are cleaned up now and then, not on every request.
      if (Math.random() < 0.02) {
        void db.idempotencyKey.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - keepDays * 86_400_000) } } }).catch(() => {});
      }
    }

    const send = response.json.bind(response);
    response.json = body => {
      const status = response.statusCode;
      const finish = async () => {
        if (key) {
          // A server error says nothing about the request, so it may be tried again.
          if (status >= 500) await db.idempotencyKey.delete({ where: { key } });
          else await db.idempotencyKey.update({ where: { key }, data: { status, body: (body ?? Prisma.JsonNull) as Prisma.InputJsonValue } });
        }
        if (replay && status >= 400 && status < 500) {
          await db.syncFailure.create({
            data: {
              actor: response.locals.actor?.name ?? null, method: request.method, path: request.originalUrl.split("?")[0], status,
              message: String((body as { error?: unknown } | null)?.error ?? "Yêu cầu bị từ chối").slice(0, 500),
              payload: (request.body ?? Prisma.JsonNull) as Prisma.InputJsonValue,
              queuedAt: Number(request.get("X-Wulens-Queued-At")) ? new Date(Number(request.get("X-Wulens-Queued-At"))) : null,
            },
          });
          console.error(`[sync-failure] ${request.method} ${request.originalUrl.split("?")[0]} ${status}`);
        }
      };
      finish().catch(error => console.error("[idempotency]", error)).finally(() => send(body));
      return response;
    };
    next();
  } catch (error) {
    next(error);
  }
};
