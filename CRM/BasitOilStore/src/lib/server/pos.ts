import "server-only";
import type { z } from "zod";
import { prisma, type Tx } from "./db";
import { ApiError } from "./api";
import { moveStock } from "./inventory";
import { bool, getSettings } from "./settings";
import { renderTemplate, shopTitle } from "./templates";
import type { checkoutSchema } from "@/lib/schemas";
import { costPerUnit, detectFilters, salePricePerUnit, unitLabel } from "@/lib/stock";
import { addMonths, entryDate, formatDate, formatPlate, formatRs, phoneList, phonesText, plateKey, round2, round3, splitPhones, toDateInput } from "@/lib/utils";

type CheckoutData = z.output<typeof checkoutSchema>;

async function nextInvoiceNo(tx: Tx) {
  // Continue from the last invoice *number* (not the row id), so numbering stays gap-free
  // even after test data is cleared (SQLite AUTOINCREMENT ids never reuse values).
  const last = await tx.invoice.findFirst({ orderBy: { id: "desc" }, select: { invoiceNo: true } });
  const n = Number(last?.invoiceNo.replace(/\D/g, "")) || 0;
  return `INV-${String(n + 1).padStart(6, "0")}`;
}

async function upsertCustomer(tx: Tx, input: CheckoutData) {
  // "0300… - 0311…" → first number + second number (WhatsApp goes to both)
  const [phone, phone2] = splitPhones(input.phone);
  const name = input.customerName?.trim();

  let customer = input.customerId ? await tx.customer.findUnique({ where: { id: input.customerId } }) : null;
  if (!customer && phone) customer = await tx.customer.findUnique({ where: { phone } });

  if (customer) {
    const data: { name?: string; phone?: string; phone2?: string | null } = {};
    if (name && name !== customer.name) data.name = name;
    if (phone && phone !== customer.phone) {
      const clash = await tx.customer.findUnique({ where: { phone } });
      if (!clash) data.phone = phone;
    }
    if (phone2 && phone2 !== customer.phone2 && phone2 !== (data.phone ?? customer.phone)) data.phone2 = phone2;
    // picked customer: POS showed both numbers, so a missing second number was removed there
    else if (input.customerId && phone && !phone2 && customer.phone2) data.phone2 = null;
    if (Object.keys(data).length) customer = await tx.customer.update({ where: { id: customer.id }, data });
    return customer;
  }
  if (name || phone) return tx.customer.create({ data: { name: name || "Walk-in Customer", phone, phone2 } });
  return null;
}

export async function checkout(input: CheckoutData) {
  const settings = await getSettings();

  const result = await prisma.$transaction(async (tx) => {
    // ---- Build lines with server-side pricing -------------------------------
    const productIds = input.items.map((i) => i.productId).filter((x): x is number => !!x);
    const products = new Map((await tx.product.findMany({ where: { id: { in: productIds } } })).map((p) => [p.id, p]));

    const lines = input.items.map((it) => {
      if (it.productId) {
        const p = products.get(it.productId);
        if (!p) throw new ApiError(404, `Product #${it.productId} not found`);
        const unitPrice = it.unitPrice ?? salePricePerUnit(p);
        const qty = round3(it.quantity);
        return {
          product: p,
          name: p.brand && !p.name.toLowerCase().includes(p.brand.toLowerCase()) ? `${p.brand} ${p.name}` : p.name,
          productType: p.type,
          subType: p.subType,
          quantity: qty,
          unit: unitLabel(p),
          unitPrice: round2(unitPrice),
          total: round2(qty * unitPrice),
          unitCost: round2(costPerUnit(p)),
        };
      }
      if (!it.name) throw new ApiError(400, "Custom line needs a name");
      const unitPrice = it.unitPrice ?? 0;
      return {
        product: null,
        name: it.name,
        productType: "SERVICE",
        subType: null,
        quantity: round3(it.quantity),
        unit: "pcs",
        unitPrice: round2(unitPrice),
        total: round2(it.quantity * unitPrice),
        unitCost: 0,
      };
    });

    const subtotal = round2(lines.reduce((s, l) => s + l.total, 0));
    const discount = round2(Math.min(input.discount, subtotal));
    const total = round2(subtotal - discount);
    const tendered = round2(input.paidAmount);
    const paidOnInvoice = Math.min(tendered, total);
    const remaining = round2(total - paidOnInvoice);
    const costTotal = round2(lines.reduce((s, l) => s + l.quantity * l.unitCost, 0));

    // ---- Customer & vehicle -------------------------------------------------
    const customer = await upsertCustomer(tx, input);
    if (remaining > 0 && !customer)
      throw new ApiError(400, "Customer name or phone is required to keep a remaining balance (udhaar)");

    // bill date chosen at checkout (earlier day = that day at noon; today = right now)
    if (input.billDate && input.billDate.slice(0, 10) > toDateInput()) throw new ApiError(400, "Aane wali date ka bill nahi ban sakta");
    const now = entryDate(input.billDate);
    const intervalMonths = Number(settings.serviceIntervalMonths) || 1;
    const nextServiceDate = input.nextServiceDate ? new Date(input.nextServiceDate) : addMonths(now, intervalMonths);

    let vehicle = null;
    if (input.vehicleNumber) {
      const key = plateKey(input.vehicleNumber);
      if (key) {
        const data = {
          number: formatPlate(input.vehicleNumber),
          model: input.vehicleModel ?? undefined,
          customerId: customer?.id ?? undefined,
          lastKm: input.presentKm ?? undefined,
          nextKm: input.nextKm ?? undefined,
          lastServiceDate: now,
          nextServiceDate,
          lastReminderAt: null,
        };
        vehicle = await tx.vehicle.upsert({ where: { plateKey: key }, create: { plateKey: key, ...data }, update: data });
      }
    }

    const worker = input.workerId ? await tx.worker.findUnique({ where: { id: input.workerId } }) : null;

    // Service checklist (confirmed at checkout, else detected from cart) & udhaar due date
    const filters = input.filters ?? detectFilters(lines.map((l) => ({ subType: l.subType, name: l.name })));
    const dueDate =
      // no date given = udhaar without a promised return date ("None" at checkout)
      remaining > 0 && input.dueDate ? new Date(`${input.dueDate.slice(0, 10)}T00:00:00`) : null;

    // ---- Invoice ------------------------------------------------------------
    const invoice = await tx.invoice.create({
      data: {
        invoiceNo: await nextInvoiceNo(tx),
        customerId: customer?.id,
        vehicleId: vehicle?.id,
        workerId: worker?.id,
        customerName: customer?.name ?? input.customerName,
        customerPhone: (customer ? phonesText(customer.phone, customer.phone2) : phonesText(...splitPhones(input.phone))) || null,
        vehicleNumber: vehicle?.number ?? null,
        vehicleModel: vehicle?.model ?? input.vehicleModel,
        workerName: worker?.name,
        presentKm: input.presentKm,
        nextKm: input.nextKm,
        nextServiceDate,
        subtotal,
        discount,
        total,
        paidAmount: paidOnInvoice,
        remaining,
        costTotal,
        oilFilter: filters.oil,
        airFilter: filters.air,
        acFilter: filters.ac,
        dueDate,
        note: input.note,
        createdAt: now,
        items: {
          create: lines.map((l) => ({
            productId: l.product?.id,
            name: l.name,
            productType: l.productType,
            subType: l.subType,
            quantity: l.quantity,
            unit: l.unit,
            unitPrice: l.unitPrice,
            total: l.total,
            unitCost: l.unitCost,
          })),
        },
      },
    });

    // ---- Stock out type 1: sale --------------------------------------------
    for (const l of lines) {
      if (!l.product) continue;
      const fresh = await tx.product.findUniqueOrThrow({ where: { id: l.product.id } });
      await moveStock(tx, fresh, -l.quantity, {
        type: "SALE",
        unitCost: l.unitCost,
        invoiceId: invoice.id,
        reason: invoice.invoiceNo,
      });
    }

    // ---- Khata --------------------------------------------------------------
    let previousBalancePaid = 0;
    if (customer) {
      let balance = round2(customer.balance + remaining);
      // Extra cash tendered beyond this bill settles old udhaar.
      const excess = round2(tendered - paidOnInvoice);
      if (excess > 0 && customer.balance > 0) {
        previousBalancePaid = round2(Math.min(excess, customer.balance));
        balance = round2(balance - previousBalancePaid);
        await tx.customerPayment.create({
          data: {
            customerId: customer.id,
            invoiceId: invoice.id,
            amount: previousBalancePaid,
            balanceAfter: balance,
            createdAt: now,
            note: `Old balance paid at checkout (${invoice.invoiceNo})`,
          },
        });
      }
      // Keep the earliest promised date while anything is outstanding; clear when settled.
      let udhaarDueDate: Date | null = null;
      if (balance > 0) {
        const existing = customer.balance > 0 ? customer.udhaarDueDate : null;
        udhaarDueDate = existing && dueDate ? (existing < dueDate ? existing : dueDate) : existing ?? dueDate;
      }
      await tx.customer.update({ where: { id: customer.id }, data: { balance, udhaarDueDate, ...(remaining > 0 ? { khata: true } : {}) } });
    }

    // ---- WhatsApp bill ------------------------------------------------------
    // one message per number, so each is sent, retried and counted on its own
    const phones = phoneList(customer?.phone, customer?.phone2);
    let queued = 0;
    if (input.sendWhatsApp && phones.length && bool(settings.waEnabled) && bool(settings.waAutoBill)) {
      const body = renderTemplate(settings.billTemplate, {
        name: customer?.name ?? "Customer",
        shop: shopTitle(settings),
        invoiceNo: invoice.invoiceNo,
        vehicle: vehicle?.number ?? "-",
        total: formatRs(total),
        paid: formatRs(paidOnInvoice),
        remaining: formatRs(remaining),
        dueDate: dueDate ? formatDate(dueDate) : "-",
        nextKm: input.nextKm ?? "-",
        nextDate: formatDate(nextServiceDate),
      });
      await tx.messageQueue.createMany({
        data: phones.map((phone) => ({ phone, type: "BILL", invoiceId: invoice.id, vehicleId: vehicle?.id, body })),
      });
      queued = phones.length;
    }

    return { invoiceId: invoice.id, invoiceNo: invoice.invoiceNo, total, remaining, previousBalancePaid, change: round2(tendered - paidOnInvoice - previousBalancePaid), whatsappQueued: queued };
  });

  return result;
}

export function getInvoice(id: number) {
  return prisma.invoice.findUnique({
    where: { id },
    include: { items: true, customer: true, vehicle: true, worker: true, payments: true },
  });
}
