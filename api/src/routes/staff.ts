import { Prisma } from "@prisma/client";
import { z } from "zod";
import { hashPassword, passwordMatches } from "../auth";
import { db } from "../db";
import { HttpError, idParam, requireOwner, router } from "../http";

const staff = router();
export const staffRouter = staff.instance;
const auth = router();
export const authRouter = auth.instance;

const username = z.string().trim().toLowerCase().regex(/^[a-z0-9._-]{3,32}$/);
const password = z.string().min(8).max(128);
const visible = { id: true, username: true, name: true, isActive: true, createdAt: true } satisfies Prisma.StaffUserSelect;

// Used by the web login form.
auth.post("/verify", async (request, response) => {
  requireOwner(response);
  const input = z.object({ username: z.string().max(128), password: z.string().max(256) }).parse(request.body);
  const user = await db.staffUser.findUnique({ where: { username: input.username.trim().toLowerCase() } });
  if (!user?.isActive || !await passwordMatches(input.password, user.passwordHash)) {
    throw new HttpError(403, "Tên đăng nhập hoặc mật khẩu chưa đúng");
  }
  response.json({ id: user.id, sessionVersion: user.sessionVersion });
});

staff.get("/", async (_request, response) => {
  requireOwner(response);
  response.json(await db.staffUser.findMany({ select: visible, orderBy: [{ isActive: "desc" }, { id: "asc" }] }));
});

staff.post("/", async (request, response) => {
  requireOwner(response);
  const input = z.object({ name: z.string().trim().min(1).max(60), username, password }).safeParse(request.body);
  if (!input.success) {
    throw new HttpError(400, "Tên đăng nhập gồm 3–32 chữ thường không dấu hoặc số; mật khẩu từ 8 ký tự.");
  }
  if (input.data.username === process.env.WULENS_USER?.toLowerCase()) {
    throw new HttpError(409, "Tên đăng nhập này đã được sử dụng.");
  }
  try {
    const { password: secret, ...data } = input.data;
    response.status(201).json(await db.staffUser.create({
      data: { ...data, passwordHash: await hashPassword(secret) }, select: visible,
    }));
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new HttpError(409, "Tên đăng nhập này đã được sử dụng.");
    }
    throw error;
  }
});

staff.patch("/:id", async (request, response) => {
  requireOwner(response);
  const input = z.object({ isActive: z.boolean().optional(), password: password.optional() }).parse(request.body);
  response.json(await db.staffUser.update({
    where: { id: idParam.parse(request.params.id) },
    data: {
      isActive: input.isActive,
      ...(input.password && { passwordHash: await hashPassword(input.password) }),
      // Signs the employee out everywhere.
      sessionVersion: { increment: 1 },
    },
    select: visible,
  }));
});
