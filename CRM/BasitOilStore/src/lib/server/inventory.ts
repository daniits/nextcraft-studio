import "server-only";
import type { Product } from "@prisma/client";
import { prisma, type Tx } from "./db";
import { ApiError } from "./api";
import { costPerUnit, isOil, packsToUnits, perLiter, stockUnits } from "@/lib/stock";
import { dayDate, round2, round3 } from "@/lib/utils";
import type { z } from "zod";
import type { productSchema, stockInSchema, stockOutSchema, supplierSchema } from "@/lib/schemas";

type ProductData = z.output<typeof productSchema>;

/** Derived columns: per-liter price for oil; clear oil-only fields for others. */
export function deriveProductFields(p: Pick<ProductData, "type" | "packSizeLiters" | "salePricePerPack">) {
  const oil = p.type === "OIL";
  return {
    packSizeLiters: oil ? p.packSizeLiters ?? null : null,
    salePricePerLiter: oil ? round2(perLiter(p.salePricePerPack, p.packSizeLiters)) : null,
  };
}

/** Code128-friendly internal barcode: BA + zero-padded id. */
export function internalBarcode(id: number) {
  return `BA${String(id).padStart(6, "0")}`;
}

export async function ensureBarcode(tx: Tx, product: Pick<Product, "id" | "barcode">) {
  if (product.barcode) return product.barcode;
  let code = internalBarcode(product.id);
  // extremely unlikely clash with a manufacturer code — add suffix if it happens
  for (let i = 1; await tx.product.findUnique({ where: { barcode: code } }); i++) code = `${internalBarcode(product.id)}-${i}`;
  await tx.product.update({ where: { id: product.id }, data: { barcode: code } });
  return code;
}

/**
 * Apply a signed stock change (base units) and write a StockMovement.
 * Throws if the result would go negative and `allowNegative` is false.
 */
export async function moveStock(
  tx: Tx,
  product: Product,
  delta: number,
  m: {
    type: string;
    unitCost?: number;
    reason?: string | null;
    supplierId?: number | null;
    supplierTransactionId?: number | null;
    invoiceId?: number | null;
    allowNegative?: boolean;
  },
) {
  const before = stockUnits(product);
  const after = round3(before + delta);
  if (after < -1e-9 && !m.allowNegative) {
    const unit = isOil(product) ? "L" : "pcs";
    throw new ApiError(409, `Not enough stock for "${product.name}": available ${round3(before)} ${unit}, requested ${round3(-delta)} ${unit}`);
  }
  const updated = await tx.product.update({
    where: { id: product.id },
    data: isOil(product) ? { totalLiters: after } : { stockQty: after },
  });
  const unitCost = m.unitCost ?? costPerUnit(product);
  await tx.stockMovement.create({
    data: {
      productId: product.id,
      type: m.type,
      quantity: round3(delta),
      unitCost: round2(unitCost),
      totalValue: round2(Math.abs(delta) * unitCost),
      stockAfter: after,
      reason: m.reason ?? null,
      supplierId: m.supplierId ?? null,
      supplierTransactionId: m.supplierTransactionId ?? null,
      invoiceId: m.invoiceId ?? null,
    },
  });
  return updated;
}

async function resolveSupplier(tx: Tx, supplierId?: number | null, newSupplier?: z.output<typeof supplierSchema> | null) {
  if (supplierId) {
    const s = await tx.supplier.findUnique({ where: { id: supplierId } });
    if (!s) throw new ApiError(404, "Supplier not found");
    return s;
  }
  if (newSupplier?.name) {
    const existing = await tx.supplier.findUnique({ where: { name: newSupplier.name } });
    if (existing) return existing;
    return tx.supplier.create({ data: newSupplier });
  }
  return null;
}

/** Stock In / purchase entry. Creates or updates products, adds stock, posts supplier khata. */
export async function stockIn(input: z.output<typeof stockInSchema>) {
  return prisma.$transaction(async (tx) => {
    const supplier = await resolveSupplier(tx, input.supplierId, input.newSupplier);
    const date = dayDate(input.date);
    const totalBill = round2(input.items.reduce((s, it) => s + it.quantity * it.purchasePricePerPack, 0));
    const paid = round2(input.paidAmount);

    let txn = null;
    if (supplier) {
      const delta = round2(totalBill - paid);
      const balanceAfter = round2(supplier.balance + delta);
      txn = await tx.supplierTransaction.create({
        data: {
          supplierId: supplier.id,
          type: "PURCHASE",
          billNo: input.billNo,
          totalBill,
          paidAmount: paid,
          balanceDelta: delta,
          balanceAfter,
          note: input.note,
          date,
        },
      });
      await tx.supplier.update({ where: { id: supplier.id }, data: { balance: balanceAfter } });
    }

    const results = [];
    for (const it of input.items) {
      let product: Product | null = null;
      if (it.productId) product = await tx.product.findUnique({ where: { id: it.productId } });
      if (!product && it.barcode) product = await tx.product.findUnique({ where: { barcode: it.barcode } });

      const derived = deriveProductFields({
        type: it.type,
        packSizeLiters: it.packSizeLiters ?? null,
        salePricePerPack: it.salePricePerPack,
      });

      if (product) {
        // Update latest prices (and barcode if product had none)
        product = await tx.product.update({
          where: { id: product.id },
          data: {
            purchasePricePerPack: it.purchasePricePerPack,
            salePricePerPack: it.salePricePerPack,
            salePricePerLiter: isOil(product)
              ? round2(perLiter(it.salePricePerPack, product.packSizeLiters))
              : null,
            barcode: product.barcode ?? it.barcode ?? undefined,
            isActive: true,
          },
        });
      } else {
        product = await tx.product.create({
          data: {
            name: it.name,
            type: it.type,
            subType: it.subType,
            brand: it.brand,
            barcode: it.barcode,
            purchasePricePerPack: it.purchasePricePerPack,
            salePricePerPack: it.salePricePerPack,
            ...derived,
          },
        });
        await ensureBarcode(tx, product);
        product = await tx.product.findUniqueOrThrow({ where: { id: product.id } });
      }

      const units = packsToUnits(product, it.quantity);
      const updated = await moveStock(tx, product, units, {
        type: "PURCHASE",
        unitCost: costPerUnit({ ...product, purchasePricePerPack: it.purchasePricePerPack }),
        supplierId: supplier?.id,
        supplierTransactionId: txn?.id,
        reason: input.billNo ? `Bill ${input.billNo}` : null,
      });
      results.push(updated);
    }

    return { supplier, transaction: txn, totalBill, paid, remaining: round2(totalBill - paid), products: results };
  });
}

/** Stock Out type 2 (Return to Supplier) & type 3 (Damage / Wastage). */
export async function stockOut(input: z.output<typeof stockOutSchema>) {
  return prisma.$transaction(async (tx) => {
    const product = await tx.product.findUnique({ where: { id: input.productId } });
    if (!product) throw new ApiError(404, "Product not found");
    const unitCost = input.unitCost ?? costPerUnit(product);
    const value = round2(input.quantity * unitCost);

    let txn = null;
    if (input.type === "RETURN_TO_SUPPLIER") {
      const supplier = await tx.supplier.findUnique({ where: { id: input.supplierId! } });
      if (!supplier) throw new ApiError(404, "Supplier not found");
      if (input.adjustSupplierBalance) {
        const balanceAfter = round2(supplier.balance - value);
        txn = await tx.supplierTransaction.create({
          data: {
            supplierId: supplier.id,
            type: "RETURN",
            totalBill: value,
            paidAmount: 0,
            balanceDelta: -value,
            balanceAfter,
            note: `Returned ${round3(input.quantity)} ${isOil(product) ? "L" : "pcs"} of ${product.name}${input.reason ? ` — ${input.reason}` : ""}`,
          },
        });
        await tx.supplier.update({ where: { id: supplier.id }, data: { balance: balanceAfter } });
      }
    }

    const updated = await moveStock(tx, product, -input.quantity, {
      type: input.type,
      unitCost,
      reason: input.reason,
      supplierId: input.supplierId,
      supplierTransactionId: txn?.id,
    });
    return { product: updated, value, transaction: txn };
  });
}

export async function adjustStock(productId: number, actualStock: number, reason?: string | null) {
  return prisma.$transaction(async (tx) => {
    const product = await tx.product.findUnique({ where: { id: productId } });
    if (!product) throw new ApiError(404, "Product not found");
    const delta = round3(actualStock - stockUnits(product));
    if (delta === 0) return product;
    return moveStock(tx, product, delta, { type: "ADJUSTMENT", reason: reason ?? "Stock count correction" });
  });
}
