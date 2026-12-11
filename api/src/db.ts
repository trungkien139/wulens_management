import { PrismaClient } from "@prisma/client";
import { z } from "zod";

export const db = new PrismaClient();
export const monthParam = z.string().regex(/^[1-9]\d{3}-(0[1-9]|1[0-2])$/, "Tháng phải có dạng YYYY-MM");

export const dateParam = z.string().date().regex(/^[1-9]\d{3}-/);
export const yearParam = z.string().regex(/^[1-9]\d{3}$/);

const vnCalendar = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Ho_Chi_Minh",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export const vnDate = (date = new Date()) => vnCalendar.format(date);

export function vnDayStart(date: string, offset = 0) {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + offset, -7));
}

export function vnMonthStart(month = vnDate().slice(0, 7), offset = 0) {
  const [year, number] = month.split("-").map(Number);
  return new Date(Date.UTC(year, number - 1 + offset, 1, -7));
}
