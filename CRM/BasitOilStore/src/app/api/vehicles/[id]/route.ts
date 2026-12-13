import { prisma } from "@/lib/server/db";
import { ApiError, handle, idParam, ok, parseBody } from "@/lib/server/api";
import { vehicleEditSchema } from "@/lib/schemas";
import { formatPlate, plateKey } from "@/lib/utils";

type Ctx = { params: Promise<{ id: string }> };

/** Complete oil-change history of one vehicle. */
export const GET = handle(async (_req: Request, { params }: Ctx) => {
  const id = await idParam(params);
  const vehicle = await prisma.vehicle.findUnique({
    where: { id },
    include: { customer: true, invoices: { orderBy: { createdAt: "desc" }, include: { items: true } } },
  });
  if (!vehicle) throw new ApiError(404, "Vehicle not found");
  return ok(vehicle);
});

/** Fix number / model / KM / next service date. A new number is also written on this vehicle's old bills. */
export const PATCH = handle(async (req: Request, { params }: Ctx) => {
  const id = await idParam(params);
  const b = await parseBody(req, vehicleEditSchema);
  const v = await prisma.vehicle.findUnique({ where: { id } });
  if (!v) throw new ApiError(404, "Vehicle not found");
  const key = plateKey(b.number);
  if (!key) throw new ApiError(400, "Gaadi ka number sahi likhein");
  if (key !== v.plateKey) {
    const clash = await prisma.vehicle.findUnique({ where: { plateKey: key } });
    if (clash) throw new ApiError(409, `${clash.number} pehle se maujood hai`);
  }
  const number = formatPlate(b.number);
  const nextServiceDate = b.nextServiceDate ? new Date(`${b.nextServiceDate.slice(0, 10)}T12:00:00`) : null;
  const updated = await prisma.$transaction(async (tx) => {
    const u = await tx.vehicle.update({
      where: { id },
      data: {
        number,
        plateKey: key,
        model: b.model ?? null,
        lastKm: b.lastKm ?? null,
        nextKm: b.nextKm ?? null,
        nextServiceDate,
        // new reminder date → allow a fresh reminder
        ...(nextServiceDate?.getTime() !== v.nextServiceDate?.getTime() ? { lastReminderAt: null } : {}),
      },
    });
    if (number !== v.number) await tx.invoice.updateMany({ where: { vehicleId: id }, data: { vehicleNumber: number } });
    return u;
  });
  return ok(updated);
});

/** Delete a vehicle. Its bills stay (sales & khata don't change) with the number printed on them. */
export const DELETE = handle(async (_req: Request, { params }: Ctx) => {
  const id = await idParam(params);
  if (!(await prisma.vehicle.findUnique({ where: { id } }))) throw new ApiError(404, "Vehicle not found");
  await prisma.$transaction([
    prisma.messageQueue.deleteMany({ where: { vehicleId: id, status: { not: "SENT" } } }),
    prisma.vehicle.delete({ where: { id } }),
  ]);
  return ok({ deleted: true });
});
