/**
 * Loose-oil & pack conversion logic — shared by server (API) and client (UI).
 *
 * OIL products:   stock lives in `totalLiters`. A sale of 2.0 L from a 3 L pack priced
 *                 Rs. 3,000 deducts 2.0 from totalLiters and charges 2.0 × (3000 / 3) = Rs. 2,000.
 * Other products: stock lives in `stockQty` (pieces). One pack = one piece.
 */
import { round2, round3 } from "./utils";

export const PRODUCT_TYPES = ["OIL", "FILTER", "OTHER"] as const;
export type ProductType = (typeof PRODUCT_TYPES)[number];

export const FILTER_SUBTYPES = [
  { value: "OIL_FILTER", label: "Oil Filter" },
  { value: "AIR_FILTER", label: "Air Filter" },
  { value: "AC_FILTER", label: "AC Filter" },
  { value: "FUEL_FILTER", label: "Fuel Filter" },
] as const;

export const COMMON_PACK_SIZES = [0.7, 1, 3, 3.5, 4, 5];

export interface FilterChecks {
  oil: boolean;
  air: boolean;
  ac: boolean;
}

/** Which filters are on a bill — by product sub-type, or by name for custom lines. */
export function detectFilters(items: { subType?: string | null; name: string }[]): FilterChecks {
  const has = (sub: string, re: RegExp) => items.some((i) => i.subType === sub || re.test(i.name));
  return {
    oil: has("OIL_FILTER", /oil\s*filter/i),
    air: has("AIR_FILTER", /air\s*filter/i),
    ac: has("AC_FILTER", /a\.?c\.?\s*filter|cabin\s*filter/i),
  };
}

/** Tag checkboxes for a saved invoice: confirmed checklist OR detected from items (older invoices). */
export function invoiceFilters(inv: { oilFilter?: boolean; airFilter?: boolean; acFilter?: boolean; items: { subType?: string | null; name: string }[] }): FilterChecks {
  const d = detectFilters(inv.items);
  return { oil: !!inv.oilFilter || d.oil, air: !!inv.airFilter || d.air, ac: !!inv.acFilter || d.ac };
}

export interface StockLike {
  type: string;
  packSizeLiters?: number | null;
  totalLiters?: number | null;
  stockQty?: number | null;
  purchasePricePerPack?: number | null;
  salePricePerPack?: number | null;
  minPacks?: number | null;
}

export const isOil = (p: { type: string }) => p.type === "OIL";

/** "Shell Helix HX7" — brand + name, without repeating the brand when the name already has it. */
export function productLabel(p: { brand?: string | null; name: string }): string {
  if (!p.brand) return p.name;
  return p.name.toLowerCase().includes(p.brand.toLowerCase()) ? p.name : `${p.brand} ${p.name}`;
}

export function subTypeLabel(subType?: string | null): string {
  if (!subType) return "";
  const f = FILTER_SUBTYPES.find((s) => s.value === subType);
  return f ? f.label : subType;
}

export function typeLabel(p: { type: string; subType?: string | null }): string {
  if (p.type === "OIL") return "Oil";
  if (p.subType) return subTypeLabel(p.subType);
  return p.type === "FILTER" ? "Filter" : "Other";
}

/** salePricePerLiter = salePricePerPack / packSizeLiters */
export function perLiter(pricePerPack: number, packSizeLiters?: number | null): number {
  if (!packSizeLiters || packSizeLiters <= 0) return 0;
  return pricePerPack / packSizeLiters;
}

/** Current stock in base units (liters for oil, pieces otherwise). */
export function stockUnits(p: StockLike): number {
  return isOil(p) ? Number(p.totalLiters ?? 0) : Number(p.stockQty ?? 0);
}

export function unitLabel(p: { type: string }): "L" | "pcs" {
  return isOil(p) ? "L" : "pcs";
}

/** Base units contained in N packs (liters for oil). */
export function packsToUnits(p: StockLike, packs: number): number {
  return isOil(p) ? round3(packs * Number(p.packSizeLiters ?? 0)) : packs;
}

/** Sale price per base unit (per liter for oil, per piece otherwise). */
export function salePricePerUnit(p: StockLike): number {
  return isOil(p) ? perLiter(Number(p.salePricePerPack ?? 0), p.packSizeLiters) : Number(p.salePricePerPack ?? 0);
}

/** Cost per base unit (per liter for oil, per piece otherwise). */
export function costPerUnit(p: StockLike): number {
  return isOil(p) ? perLiter(Number(p.purchasePricePerPack ?? 0), p.packSizeLiters) : Number(p.purchasePricePerPack ?? 0);
}

/** Price for selling `qty` base units (liters for oil). */
export function lineTotal(p: StockLike, qty: number): number {
  return round2(qty * salePricePerUnit(p));
}

/**
 * Split total liters into sealed packs + open liters.
 * 10 L of a 3 L oil -> { sealedPacks: 3, openLiters: 1 }.
 */
export function splitPacks(totalLiters: number, packSizeLiters?: number | null) {
  const total = Math.max(0, round3(totalLiters));
  if (!packSizeLiters || packSizeLiters <= 0) return { sealedPacks: 0, openLiters: total };
  // epsilon guards against 8.999999 / 3 -> 2
  const sealedPacks = Math.floor(total / packSizeLiters + 1e-9);
  const openLiters = round3(total - sealedPacks * packSizeLiters);
  return { sealedPacks, openLiters };
}

/** "3 Sealed Packs + 1.0 Liters Open" / "12 pcs" */
export function stockDisplay(p: StockLike): string {
  if (!isOil(p)) {
    const q = Number(p.stockQty ?? 0);
    return `${round3(q)} pcs`;
  }
  const total = Number(p.totalLiters ?? 0);
  if (total < 0) return `${round3(total)} L (negative)`;
  const { sealedPacks, openLiters } = splitPacks(total, p.packSizeLiters);
  const packs = `${sealedPacks} Sealed Pack${sealedPacks === 1 ? "" : "s"}`;
  return `${packs} + ${openLiters.toFixed(1)} Liters Open`;
}

/** Low stock when below minPacks packs (oil: totalLiters < minPacks × packSizeLiters). */
export function lowStockThreshold(p: StockLike): number {
  const minPacks = Number(p.minPacks ?? 2);
  return isOil(p) ? minPacks * Number(p.packSizeLiters ?? 0) : minPacks;
}

export function isLowStock(p: StockLike): boolean {
  return stockUnits(p) < lowStockThreshold(p) - 1e-9;
}
