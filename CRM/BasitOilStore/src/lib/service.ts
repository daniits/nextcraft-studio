/** What was done on a visit (oil, liters, filters, labour) — shared by POS, customer & vehicle screens. */
import { invoiceFilters, type FilterChecks } from "./stock";
import { round3 } from "./utils";

export interface ServiceItemLike {
  productId?: number | null;
  name: string;
  productType: string;
  subType?: string | null;
  quantity: number;
  unit: string;
  total: number;
}

export interface ServiceInvoiceLike {
  oilFilter?: boolean;
  airFilter?: boolean;
  acFilter?: boolean;
  items: ServiceItemLike[];
}

export interface ServiceSummary {
  oils: { name: string; liters: number }[];
  totalLiters: number;
  filters: FilterChecks;
  labour: number;
  others: string[];
}

export function serviceSummary(inv: ServiceInvoiceLike): ServiceSummary {
  const oils = inv.items.filter((i) => i.productType === "OIL").map((i) => ({ name: i.name, liters: i.quantity }));
  return {
    oils,
    totalLiters: round3(oils.reduce((s, o) => s + o.liters, 0)),
    filters: invoiceFilters(inv),
    labour: inv.items.filter((i) => i.productType === "SERVICE").reduce((s, i) => s + i.total, 0),
    others: inv.items.filter((i) => i.productType === "OTHER").map((i) => `${i.name}${i.quantity !== 1 ? ` ×${i.quantity}` : ""}`),
  };
}

/** "Shell Helix HX7 10W-40 — 3.5 L" (joined with " + " when two oils were mixed). */
export function oilText(s: ServiceSummary): string {
  if (!s.oils.length) return "No oil";
  return s.oils.map((o) => `${o.name} — ${o.liters} L`).join(" + ");
}

export function filtersText(f: FilterChecks): string {
  const list = [f.oil && "Oil", f.air && "Air", f.ac && "AC"].filter(Boolean);
  return list.length ? `${list.join(", ")} filter` : "No filter";
}
