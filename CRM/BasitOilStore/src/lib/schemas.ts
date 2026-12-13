/** Zod schemas shared by API routes (validation) and client forms (types). */
import { z } from "zod";

const optStr = z
  .string()
  .trim()
  .max(200)
  .optional()
  .nullable()
  .transform((v) => (v ? v : null));

const money = z.coerce.number().min(0).max(100_000_000);

export const productSchema = z
  .object({
    name: z.string().trim().min(1, "Product name is required").max(150),
    type: z.enum(["OIL", "FILTER", "OTHER"]),
    subType: optStr,
    brand: optStr,
    barcode: optStr,
    packSizeLiters: z.coerce.number().positive().max(1000).optional().nullable(),
    purchasePricePerPack: money,
    salePricePerPack: money,
    minPacks: z.coerce.number().min(0).max(100000).default(2),
    isActive: z.boolean().optional(),
  })
  .superRefine((p, ctx) => {
    if (p.type === "OIL" && !p.packSizeLiters)
      ctx.addIssue({ code: "custom", path: ["packSizeLiters"], message: "Pack size (liters) is required for oil" });
  });
export type ProductInput = z.input<typeof productSchema>;

export const supplierSchema = z.object({
  name: z.string().trim().min(1, "Supplier name is required").max(150),
  contactPerson: optStr,
  phone: optStr,
  address: optStr,
});
export type SupplierInput = z.input<typeof supplierSchema>;

export const stockInItemSchema = z.object({
  productId: z.number().int().positive().optional().nullable(),
  name: z.string().trim().min(1).max(150),
  type: z.enum(["OIL", "FILTER", "OTHER"]),
  subType: optStr,
  brand: optStr,
  barcode: optStr,
  packSizeLiters: z.coerce.number().positive().max(1000).optional().nullable(),
  /** number of packs (oil) / pieces received */
  quantity: z.coerce.number().positive().max(1_000_000),
  purchasePricePerPack: money,
  salePricePerPack: money,
});
export type StockInItem = z.input<typeof stockInItemSchema>;

export const stockInSchema = z.object({
  supplierId: z.number().int().positive().optional().nullable(),
  newSupplier: supplierSchema.optional().nullable(),
  billNo: optStr,
  date: z.string().optional().nullable(),
  paidAmount: money.default(0),
  note: optStr,
  items: z.array(stockInItemSchema).min(1, "Add at least one item"),
});
export type StockInInput = z.input<typeof stockInSchema>;

export const stockOutSchema = z
  .object({
    type: z.enum(["RETURN_TO_SUPPLIER", "DAMAGE"]),
    productId: z.number().int().positive(),
    /** base units: liters for oil, pieces otherwise */
    quantity: z.coerce.number().positive().max(1_000_000),
    supplierId: z.number().int().positive().optional().nullable(),
    /** cost per base unit; defaults to product purchase cost */
    unitCost: z.coerce.number().min(0).optional().nullable(),
    adjustSupplierBalance: z.boolean().default(true),
    reason: optStr,
  })
  .superRefine((v, ctx) => {
    if (v.type === "RETURN_TO_SUPPLIER" && !v.supplierId)
      ctx.addIssue({ code: "custom", path: ["supplierId"], message: "Select the supplier to return to" });
  });
export type StockOutInput = z.input<typeof stockOutSchema>;

export const stockAdjustSchema = z.object({
  /** new actual stock in base units */
  actualStock: z.coerce.number().min(0).max(1_000_000),
  reason: optStr,
});

export const supplierPaymentSchema = z.object({
  amount: z.coerce.number().positive().max(100_000_000),
  note: optStr,
  date: z.string().optional().nullable(),
});

/** Supplier bill entered directly in the khata (no stock-in), e.g. old book entries. */
export const supplierBillSchema = z
  .object({
    billNo: optStr,
    amount: z.coerce.number().positive("Bill amount required").max(100_000_000),
    paid: z.coerce.number().min(0).max(100_000_000).default(0),
    note: optStr,
    date: z.string().optional().nullable(),
  })
  .refine((v) => v.paid <= v.amount, { path: ["paid"], message: "Paid cannot be more than the bill" });

/** Edit a khata entry (supplier or customer). Only the fields that apply to the entry are used. */
export const khataEntryEditSchema = z.object({
  amount: z.coerce.number().positive("Raqam likhein").max(100_000_000).optional(),
  paid: z.coerce.number().min(0).max(100_000_000).optional(),
  billNo: optStr,
  note: optStr,
  method: z.string().trim().max(30).optional(),
  date: z.string().optional().nullable(),
});

export const checkoutItemSchema = z.object({
  productId: z.number().int().positive().optional().nullable(),
  /** required for non-stock lines (labour etc.) */
  name: z.string().trim().max(150).optional().nullable(),
  /** liters for oil, pieces otherwise */
  quantity: z.coerce.number().positive().max(100_000),
  /** per liter / per piece. Defaults to product sale price. */
  unitPrice: z.coerce.number().min(0).optional().nullable(),
});

export const checkoutSchema = z.object({
  customerId: z.number().int().positive().optional().nullable(),
  customerName: optStr,
  phone: optStr,
  vehicleNumber: optStr,
  vehicleModel: optStr,
  presentKm: z.coerce.number().int().min(0).optional().nullable(),
  nextKm: z.coerce.number().int().min(0).optional().nullable(),
  nextServiceDate: z.string().optional().nullable(),
  workerId: z.number().int().positive().optional().nullable(),
  items: z.array(checkoutItemSchema).min(1, "Add at least one item"),
  discount: money.default(0),
  paidAmount: money,
  /** Service checklist confirmed at checkout. Omitted → detected from cart filter items. */
  filters: z.object({ oil: z.boolean(), air: z.boolean(), ac: z.boolean() }).optional().nullable(),
  /** Promised payment date for the remaining balance (yyyy-mm-dd). Defaults to +7 days if udhaar. */
  dueDate: z.string().optional().nullable(),
  /** yyyy-mm-dd: bill of an earlier day (empty / today = now) */
  billDate: z.string().optional().nullable(),
  note: optStr,
  sendWhatsApp: z.boolean().default(true),
});
export type CheckoutInput = z.input<typeof checkoutSchema>;

/** Edit a saved POS bill: lines (stock follows the change), discount, paid, date, KM, worker, note. */
export const invoiceEditSchema = z.object({
  items: z
    .array(
      z.object({
        /** existing line id (keeps its cost price); empty = new line */
        id: z.number().int().positive().optional().nullable(),
        productId: z.number().int().positive().optional().nullable(),
        name: z.string().trim().min(1).max(150),
        quantity: z.coerce.number().positive().max(100_000),
        unitPrice: z.coerce.number().min(0),
      }),
    )
    .min(1, "Bill mein kam se kam ek item rakhein"),
  discount: money.default(0),
  paidAmount: money,
  billDate: z.string().optional().nullable(),
  customerName: optStr,
  phone: optStr,
  /** gaadi number on this bill (empty = no vehicle) */
  vehicleNumber: optStr,
  vehicleModel: optStr,
  presentKm: z.coerce.number().int().min(0).optional().nullable(),
  nextKm: z.coerce.number().int().min(0).optional().nullable(),
  workerId: z.number().int().positive().optional().nullable(),
  dueDate: z.string().optional().nullable(),
  note: optStr,
});

/** Edit a vehicle record (Vehicle History). */
export const vehicleEditSchema = z.object({
  number: z.string().trim().min(1, "Gaadi ka number likhein").max(30),
  model: optStr,
  lastKm: z.coerce.number().int().min(0).optional().nullable(),
  nextKm: z.coerce.number().int().min(0).optional().nullable(),
  nextServiceDate: z.string().optional().nullable(),
});

export const customerPaymentSchema = z.object({
  amount: z.coerce.number().positive().max(100_000_000),
  method: z.string().trim().max(30).default("CASH"),
  note: optStr,
  date: z.string().optional().nullable(),
  /** khata: allow taking more than the balance (shows as minus / advance) */
  allowAdvance: z.boolean().default(false),
});

/** Udhaar written straight into the customer khata (no POS bill). */
export const customerChargeSchema = z
  .object({
    billNo: optStr,
    amount: z.coerce.number().positive("Raqam likhein").max(100_000_000),
    paid: z.coerce.number().min(0).max(100_000_000).default(0),
    note: optStr,
    date: z.string().optional().nullable(),
  })
  .refine((v) => v.paid <= v.amount, { path: ["paid"], message: "Paid cannot be more than the amount" });

export const customerCreateSchema = z.object({
  name: z.string().trim().min(1, "Naam likhein").max(150),
  phone: optStr,
  address: optStr,
  /** opened from Customer Khata */
  khata: z.boolean().default(false),
});

export const EXPENSE_CATEGORIES = [
  "Chai",
  "Khana",
  "Shop Rent",
  "Bijli",
  "Gas",
  "Salary",
  "Petrol / Transport",
  "Repair",
  "Mobile / Internet",
  "Other",
] as const;

export const expenseSchema = z.object({
  date: z.string().optional().nullable(),
  category: z.string().trim().min(1, "Category select karein").max(60),
  /** optional: count × price-of-one (e.g. 3 chai × Rs 50). When both given, amount is computed. */
  quantity: z.coerce.number().positive().max(100_000).optional().nullable(),
  unitPrice: z.coerce.number().positive().max(10_000_000).optional().nullable(),
  amount: z.coerce.number().positive("Raqam likhein").max(100_000_000),
  paidTo: optStr,
  method: z.string().trim().max(30).default("CASH"),
  note: optStr,
  /** false = on credit (chai parchi) — settled later via /api/expenses/pay */
  isPaid: z.boolean().default(true),
});
export type ExpenseInput = z.input<typeof expenseSchema>;

export const expensePaySchema = z.object({
  /** expense ids to settle */
  ids: z.array(z.number().int().positive()).min(1, "Koi parchi select nahi"),
  method: z.string().trim().max(30).default("CASH"),
});

export const workerSchema = z.object({
  name: z.string().trim().min(1).max(100),
  phone: optStr,
  isActive: z.boolean().optional(),
});
