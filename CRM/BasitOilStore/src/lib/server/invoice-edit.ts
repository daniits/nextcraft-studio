import "server-only";
import type { z } from "zod";
import { prisma, type Tx } from "./db";
import { ApiError } from "./api";
import { moveStock } from "./inventory";
import type { invoiceEditSchema } from "@/lib/schemas";
import { costPerUnit, unitLabel } from "@/lib/stock";
import { editedDate, formatPlate, phonesText, plateKey, round2, round3, splitPhones, toDateInput } from "@/lib/utils";

type EditInput = z.output<typeof invoiceEditSchema>;

/** Liters / pieces per product on a list of bill lines. */
function qtyByProduct(items: { productId: number | null; quantity: number }[]) {
  const m = new Map<number, number>();
  for (const it of items) if (it.productId) m.set(it.productId, round3((m.get(it.productId) ?? 0) + it.quantity));
  return m;
}

/**
 * Put the vehicle's "last service" back in line with its newest remaining bill
 * (after the newest bill was edited or deleted).
 */
async function syncVehicle(tx: Tx, vehicleId: number) {
  const latest = await tx.invoice.findFirst({ where: { vehicleId }, orderBy: [{ createdAt: "desc" }, { id: "desc" }] });
  await tx.vehicle.update({
    where: { id: vehicleId },
    data: latest
      ? { lastKm: latest.presentKm, nextKm: latest.nextKm, lastServiceDate: latest.createdAt, nextServiceDate: latest.nextServiceDate, ...(latest.vehicleModel ? { model: latest.vehicleModel } : {}) }
      : { lastKm: null, nextKm: null, lastServiceDate: null, nextServiceDate: null, lastReminderAt: null },
  });
}

async function isLatestOfVehicle(tx: Tx, vehicleId: number, invoiceId: number) {
  const latest = await tx.invoice.findFirst({ where: { vehicleId }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], select: { id: true } });
  return latest?.id === invoiceId;
}

/** Customer balance after a bill's udhaar changed; clears the promised date when nothing is due. */
async function setCustomerBalance(tx: Tx, customerId: number, change: number, dueDate?: Date | null) {
  const c = await tx.customer.findUnique({ where: { id: customerId } });
  if (!c) return;
  const balance = round2(c.balance + change);
  let udhaarDueDate = balance > 0 ? c.udhaarDueDate : null;
  if (balance > 0 && dueDate && (!udhaarDueDate || dueDate < udhaarDueDate)) udhaarDueDate = dueDate;
  await tx.customer.update({ where: { id: customerId }, data: { balance, udhaarDueDate } });
}

/**
 * Delete a POS bill: its stock comes back, its udhaar leaves the customer khata
 * (and old-balance money taken at that checkout goes back on the khata), unsent WhatsApp messages are dropped.
 */
export async function deleteInvoice(id: number) {
  return prisma.$transaction(async (tx) => {
    const inv = await tx.invoice.findUnique({ where: { id }, include: { items: true, payments: true } });
    if (!inv) throw new ApiError(404, "Bill nahi mila");

    // stock back
    for (const [productId, qty] of qtyByProduct(inv.items)) {
      const p = await tx.product.findUnique({ where: { id: productId } });
      if (!p || qty <= 0) continue;
      const unitCost = inv.items.find((i) => i.productId === productId)?.unitCost;
      await moveStock(tx, p, qty, { type: "SALE_RETURN", unitCost, reason: `${inv.invoiceNo} delete` });
    }

    // khata: remove this bill's udhaar, undo old balance paid at this checkout
    if (inv.customerId) {
      const paidOld = round2(inv.payments.reduce((s, p) => s + p.amount, 0));
      await tx.customerPayment.deleteMany({ where: { invoiceId: id } });
      await setCustomerBalance(tx, inv.customerId, round2(paidOld - inv.remaining));
    }

    await tx.messageQueue.deleteMany({ where: { invoiceId: id, status: { not: "SENT" } } });
    const wasLatest = inv.vehicleId ? await isLatestOfVehicle(tx, inv.vehicleId, id) : false;
    await tx.invoice.delete({ where: { id } });
    if (inv.vehicleId && wasLatest) await syncVehicle(tx, inv.vehicleId);
    return { deleted: true, invoiceNo: inv.invoiceNo };
  });
}

/** Edit a saved POS bill. Stock moves by the quantity difference, the customer khata by the udhaar difference. */
export async function editInvoice(id: number, input: EditInput) {
  return prisma.$transaction(async (tx) => {
    const inv = await tx.invoice.findUnique({ where: { id }, include: { items: true } });
    if (!inv) throw new ApiError(404, "Bill nahi mila");
    if (input.billDate && input.billDate.slice(0, 10) > toDateInput()) throw new ApiError(400, "Aane wali date ka bill nahi ban sakta");

    const wasLatest = inv.vehicleId ? await isLatestOfVehicle(tx, inv.vehicleId, id) : false;
    const oldItems = new Map(inv.items.map((i) => [i.id, i]));
    const ids = [...new Set(input.items.map((i) => i.productId).filter((x): x is number => !!x))];
    const products = new Map((await tx.product.findMany({ where: { id: { in: ids } } })).map((p) => [p.id, p]));

    const lines = input.items.map((it) => {
      const old = it.id ? oldItems.get(it.id) : undefined;
      if (it.id && !old) throw new ApiError(400, "Bill ki line nahi mili, page refresh karein");
      const productId = old ? old.productId : (it.productId ?? null);
      const p = productId ? products.get(productId) : undefined;
      if (!old && productId && !p) throw new ApiError(404, `Product #${productId} nahi mila`);
      const quantity = round3(it.quantity);
      const unitPrice = round2(it.unitPrice);
      return {
        productId,
        name: it.name,
        productType: old?.productType ?? p?.type ?? "SERVICE",
        subType: old ? old.subType : (p?.subType ?? null),
        unit: old?.unit ?? (p ? unitLabel(p) : "pcs"),
        quantity,
        unitPrice,
        total: round2(quantity * unitPrice),
        unitCost: old ? old.unitCost : p ? round2(costPerUnit(p)) : 0,
      };
    });

    // stock follows the quantity difference per product
    const before = qtyByProduct(inv.items);
    const after = qtyByProduct(lines);
    for (const productId of new Set([...before.keys(), ...after.keys()])) {
      const diff = round3((after.get(productId) ?? 0) - (before.get(productId) ?? 0));
      if (!diff) continue;
      const p = await tx.product.findUnique({ where: { id: productId } });
      if (!p) continue;
      const unitCost = lines.find((l) => l.productId === productId)?.unitCost ?? inv.items.find((i) => i.productId === productId)?.unitCost;
      await moveStock(tx, p, -diff, { type: diff > 0 ? "SALE" : "SALE_RETURN", unitCost, invoiceId: id, reason: `${inv.invoiceNo} edit` });
    }

    const subtotal = round2(lines.reduce((s, l) => s + l.total, 0));
    const discount = round2(Math.min(input.discount, subtotal));
    const total = round2(subtotal - discount);
    const paidAmount = round2(Math.min(input.paidAmount, total));
    const remaining = round2(total - paidAmount);
    const costTotal = round2(lines.reduce((s, l) => s + l.quantity * l.unitCost, 0));
    if (remaining > 0 && !inv.customerId) throw new ApiError(400, "Is bill ke saath customer nahi hai: poori payment likhein (udhaar sirf customer par)");

    const createdAt = editedDate(input.billDate, inv.createdAt);
    const shift = createdAt.getTime() - inv.createdAt.getTime();
    const dueDate = remaining > 0 ? (input.dueDate ? new Date(`${input.dueDate.slice(0, 10)}T00:00:00`) : input.dueDate === undefined ? inv.dueDate : null) : null;
    const worker = input.workerId ? await tx.worker.findUnique({ where: { id: input.workerId } }) : null;

    // Gaadi number: same → nothing. Wrong number on a gaadi that has only this bill → that gaadi is renamed.
    // Otherwise the bill moves to the gaadi with the new number (existing, or a new one for this customer).
    let vehicleId = inv.vehicleId;
    let vehicleNumber = inv.vehicleNumber;
    let emptyOld: number | null = null;
    if (input.vehicleNumber !== undefined) {
      const key = input.vehicleNumber ? plateKey(input.vehicleNumber) : "";
      const cur = inv.vehicleId ? await tx.vehicle.findUnique({ where: { id: inv.vehicleId } }) : null;
      const others = cur ? await tx.invoice.count({ where: { vehicleId: cur.id, id: { not: id } } }) : 0;
      if (!key) {
        vehicleId = null;
        vehicleNumber = null;
        if (cur && !others) emptyOld = cur.id;
      } else if (cur && cur.plateKey === key) {
        vehicleNumber = cur.number;
      } else {
        const number = formatPlate(input.vehicleNumber!);
        const existing = await tx.vehicle.findUnique({ where: { plateKey: key } });
        if (existing) {
          vehicleId = existing.id;
          if (!existing.customerId && inv.customerId) await tx.vehicle.update({ where: { id: existing.id }, data: { customerId: inv.customerId } });
          if (cur && !others) emptyOld = cur.id;
          vehicleNumber = existing.number;
        } else if (cur && !others) {
          await tx.vehicle.update({ where: { id: cur.id }, data: { number, plateKey: key } });
          vehicleNumber = number;
        } else {
          const v = await tx.vehicle.create({
            data: { number, plateKey: key, model: input.vehicleModel ?? inv.vehicleModel, customerId: inv.customerId },
          });
          vehicleId = v.id;
          vehicleNumber = number;
        }
      }
    }

    await tx.invoiceItem.deleteMany({ where: { invoiceId: id } });
    const updated = await tx.invoice.update({
      where: { id },
      data: {
        subtotal,
        discount,
        total,
        paidAmount,
        remaining,
        costTotal,
        dueDate,
        createdAt,
        nextServiceDate: inv.nextServiceDate && shift ? new Date(inv.nextServiceDate.getTime() + shift) : inv.nextServiceDate,
        ...(input.customerName !== undefined ? { customerName: input.customerName } : {}),
        ...(input.phone !== undefined ? { customerPhone: phonesText(...splitPhones(input.phone)) || null } : {}),
        vehicleId,
        vehicleNumber,
        ...(input.vehicleModel !== undefined ? { vehicleModel: input.vehicleModel } : {}),
        ...(input.presentKm !== undefined ? { presentKm: input.presentKm } : {}),
        ...(input.nextKm !== undefined ? { nextKm: input.nextKm } : {}),
        ...(input.workerId !== undefined ? { workerId: worker?.id ?? null, workerName: worker?.name ?? null } : {}),
        ...(input.note !== undefined ? { note: input.note } : {}),
        items: { create: lines },
      },
    });
    if (shift) await tx.customerPayment.updateMany({ where: { invoiceId: id }, data: { createdAt } });

    if (inv.customerId && input.phone !== undefined) {
      // numbers typed on the bill also go on the customer (first = WhatsApp, second = phone2)
      const [ph, ph2] = splitPhones(input.phone);
      const c = await tx.customer.findUnique({ where: { id: inv.customerId } });
      if (c && ph) {
        const clash = ph !== c.phone ? await tx.customer.findUnique({ where: { phone: ph } }) : null;
        const phone = clash ? c.phone : ph;
        const phone2 = ph2 && ph2 !== phone ? ph2 : null;
        if (phone !== c.phone || phone2 !== c.phone2) await tx.customer.update({ where: { id: c.id }, data: { phone, phone2 } });
      }
    }
    if (inv.customerId) {
      await setCustomerBalance(tx, inv.customerId, round2(remaining - inv.remaining), dueDate);
      if (remaining > 0) await tx.customer.update({ where: { id: inv.customerId }, data: { khata: true } });
    }
    if (emptyOld) {
      // its only bill moved away → the empty gaadi record goes (unsent reminders with it)
      await tx.messageQueue.deleteMany({ where: { vehicleId: emptyOld, status: { not: "SENT" } } });
      await tx.vehicle.delete({ where: { id: emptyOld } });
    } else if (inv.vehicleId && inv.vehicleId !== vehicleId && wasLatest) {
      await syncVehicle(tx, inv.vehicleId);
    }
    if (vehicleId && ((vehicleId === inv.vehicleId && wasLatest) || (await isLatestOfVehicle(tx, vehicleId, id)))) await syncVehicle(tx, vehicleId);
    return updated;
  });
}
