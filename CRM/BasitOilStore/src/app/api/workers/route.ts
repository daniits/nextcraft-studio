import { prisma } from "@/lib/server/db";
import { handle, ok, parseBody, searchParam } from "@/lib/server/api";
import { workerSchema } from "@/lib/schemas";

export const GET = handle(async (req: Request) => {
  const all = searchParam(req, "all") === "1";
  return ok(await prisma.worker.findMany({ where: all ? {} : { isActive: true }, orderBy: { name: "asc" } }));
});

export const POST = handle(async (req: Request) => {
  const data = await parseBody(req, workerSchema);
  return ok(await prisma.worker.create({ data }), { status: 201 });
});
