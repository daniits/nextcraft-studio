import { prisma } from "@/lib/server/db";
import { handle, idParam, ok, parseBody } from "@/lib/server/api";
import { workerSchema } from "@/lib/schemas";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = handle(async (req: Request, { params }: Ctx) => {
  const id = await idParam(params);
  const data = await parseBody(req, workerSchema.partial());
  return ok(await prisma.worker.update({ where: { id }, data }));
});

/** Deactivate (keeps worker name on old invoices). */
export const DELETE = handle(async (_req: Request, { params }: Ctx) => {
  const id = await idParam(params);
  return ok(await prisma.worker.update({ where: { id }, data: { isActive: false } }));
});
