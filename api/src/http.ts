import express, { type Request, type Response } from "express";
import { z } from "zod";

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

type Handler = (request: Request, response: Response) => Promise<unknown>;

export function router() {
  const instance = express.Router();
  const register = (method: "get" | "post" | "patch") => (path: string, handler: Handler) => {
    instance[method](path, (request, response, next) => {
      Promise.resolve().then(() => handler(request, response)).catch(next);
    });
  };
  return { instance, get: register("get"), post: register("post"), patch: register("patch") };
}

export function requireOwner(response: Response) {
  if (!response.locals.actor?.owner) throw new HttpError(403, "Chỉ chủ shop được dùng chức năng này.");
}

// A model or accessory with this many pieces or fewer (but not zero) is running low.
export const LOW_STOCK_THRESHOLD = 10;
export const stockState = (total: number) => total === 0 ? "out" : total <= LOW_STOCK_THRESHOLD ? "low" : "ok";
export const MAX_INT = 2147483647;
export const idParam = z.coerce.number().int().positive().max(MAX_INT);
export const quantity = z.number().int().positive().max(MAX_INT);
export const nonnegative = z.number().int().min(0).max(MAX_INT);
export const piecePrice = z.number().min(0).max(MAX_INT).multipleOf(0.5);
export const lensPower = z.number().min(-99.99).max(99.99).multipleOf(0.01);

export function stockRange(delta: number) {
  return delta < 0 ? { gte: -delta } : { lte: MAX_INT - delta };
}
