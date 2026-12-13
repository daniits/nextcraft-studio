/**
 * /api/props — studio gear & props inventory (protected, tenant-scoped CRUD).
 *   GET    /api/props?status=ON_EVENT        list (optional status filter)
 *   POST   /api/props                        { itemName, category, serial?, note?, status?, assignedTo?, eventId? }
 *                                            or { items: [ …same fields… ] } to add several at once (max 100)
 *   PATCH  /api/props   (or ?id=)            { id, ...fields to change }
 *   DELETE /api/props?id=<uuid>   (or body { id })
 */
import { z } from "zod";
import { ApiError, handle, json, parseBody, requireStudio } from "@/lib/server/api";
import { db } from "@/lib/server/db";

const STATUS = z.enum(["AVAILABLE", "ON_EVENT", "MAINTENANCE"]);

const fields = {
  itemName: z.string().trim().min(2).max(120),
  category: z.string().trim().min(2).max(40),
  serial: z.string().trim().max(80).nullable(),
  note: z.string().trim().max(160).nullable(),
  status: STATUS,
  assignedTo: z.string().trim().max(80).nullable(),
  eventId: z.string().uuid().nullable(),
};

const createSchema = z.object({
  itemName: fields.itemName,
  category: fields.category,
  serial: fields.serial.optional(),
  note: fields.note.optional(),
  status: fields.status.optional(),
  assignedTo: fields.assignedTo.optional(),
  eventId: fields.eventId.optional(),
});

const updateSchema = z
  .object({
    id: z.string().uuid().optional(),
    itemName: fields.itemName.optional(),
    category: fields.category.optional(),
    serial: fields.serial.optional(),
    note: fields.note.optional(),
    status: fields.status.optional(),
    assignedTo: fields.assignedTo.optional(),
    eventId: fields.eventId.optional(),
  })
  .refine((v) => Object.keys(v).some((k) => k !== "id"), "Nothing to update");

const select = {
  id: true,
  itemName: true,
  category: true,
  serial: true,
  note: true,
  status: true,
  assignedTo: true,
  eventId: true,
  event: { select: { clientName: true, eventType: true, eventDate: true } },
  createdAt: true,
  updatedAt: true,
} as const;

/** An item can only be linked to an event of the same studio. */
async function assertOwnEvent(studioId: string, eventId: string | null | undefined) {
  if (!eventId) return;
  const ok = await db.event.findFirst({ where: { id: eventId, studioId }, select: { id: true } });
  if (!ok) throw new ApiError(404, "Event not found");
}

function idFrom(req: Request, bodyId?: string) {
  const id = new URL(req.url).searchParams.get("id") ?? bodyId;
  if (!id || !z.string().uuid().safeParse(id).success) throw new ApiError(400, "A valid item id is required");
  return id;
}

export const GET = handle(async (req: Request) => {
  const { studioId } = await requireStudio();
  const statusParam = new URL(req.url).searchParams.get("status");
  const status = statusParam ? STATUS.safeParse(statusParam.toUpperCase()) : null;
  if (status && !status.success) throw new ApiError(400, "status must be AVAILABLE, ON_EVENT or MAINTENANCE");

  const items = await db.propItem.findMany({
    where: { studioId, ...(status?.success ? { status: status.data } : {}) },
    orderBy: [{ category: "asc" }, { itemName: "asc" }],
    select,
  });
  return json({ items });
});

const bulkSchema = z.object({ items: z.array(createSchema).min(1).max(100) });

export const POST = handle(async (req: Request) => {
  const { studioId } = await requireStudio();
  const raw = await req
    .clone()
    .json()
    .catch(() => null);

  if (raw && typeof raw === "object" && "items" in raw) {
    const { items } = await parseBody(req, bulkSchema);
    for (const id of new Set(items.map((i) => i.eventId).filter(Boolean))) await assertOwnEvent(studioId, id);
    const { count } = await db.propItem.createMany({ data: items.map((i) => ({ ...i, studioId })) });
    return json({ count }, { status: 201 });
  }

  const body = await parseBody(req, createSchema);
  await assertOwnEvent(studioId, body.eventId);
  const item = await db.propItem.create({ data: { ...body, studioId }, select });
  return json({ item }, { status: 201 });
});

export const PATCH = handle(async (req: Request) => {
  const { studioId } = await requireStudio();
  const { id: bodyId, ...data } = await parseBody(req, updateSchema);
  const id = idFrom(req, bodyId);
  await assertOwnEvent(studioId, data.eventId);
  // Back in the studio → no longer tied to an event
  if (data.status === "AVAILABLE" && data.eventId === undefined) data.eventId = null;

  const { count } = await db.propItem.updateMany({ where: { id, studioId }, data });
  if (!count) throw new ApiError(404, "Item not found");
  const item = await db.propItem.findUniqueOrThrow({ where: { id }, select });
  return json({ item });
});

export const DELETE = handle(async (req: Request) => {
  const { studioId } = await requireStudio();
  let bodyId: string | undefined;
  try {
    bodyId = (await req.json())?.id;
  } catch {
    /* id in the query string instead */
  }
  const id = idFrom(req, bodyId);
  const { count } = await db.propItem.deleteMany({ where: { id, studioId } });
  if (!count) throw new ApiError(404, "Item not found");
  return json({ deleted: id });
});
