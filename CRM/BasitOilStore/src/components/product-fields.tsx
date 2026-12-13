"use client";
import { Droplets, Filter, Package, ScanBarcode } from "lucide-react";
import { Field, Input, NativeSelect } from "./ui/input";
import { COMMON_PACK_SIZES, FILTER_SUBTYPES, perLiter } from "@/lib/stock";
import { cn, formatRs } from "@/lib/utils";

export interface ProductFormValue {
  name: string;
  type: "OIL" | "FILTER" | "OTHER";
  subType: string;
  brand: string;
  barcode: string;
  packSizeLiters: string;
  purchasePricePerPack: string;
  salePricePerPack: string;
  minPacks: string;
}

export const emptyProduct = (): ProductFormValue => ({
  name: "", type: "OIL", subType: "", brand: "", barcode: "", packSizeLiters: "4", purchasePricePerPack: "", salePricePerPack: "", minPacks: "2",
});

export function toProductPayload(v: ProductFormValue) {
  return {
    name: v.name,
    type: v.type,
    subType: v.subType || null,
    brand: v.brand || null,
    barcode: v.barcode || null,
    packSizeLiters: v.type === "OIL" ? Number(v.packSizeLiters) : null,
    purchasePricePerPack: Number(v.purchasePricePerPack || 0),
    salePricePerPack: Number(v.salePricePerPack || 0),
    minPacks: Number(v.minPacks || 2),
  };
}

/** Product master fields. `compact` hides the barcode / alert row (used inside stock-in rows). */
export function ProductFields({
  value, onChange, disabledIdentity, showPrices = true, compact = false,
}: {
  value: ProductFormValue;
  onChange: (v: ProductFormValue) => void;
  /** existing product: lock type/pack size */
  disabledIdentity?: boolean;
  showPrices?: boolean;
  compact?: boolean;
}) {
  const set = (patch: Partial<ProductFormValue>) => onChange({ ...value, ...patch });
  const isFilterPreset = FILTER_SUBTYPES.some((f) => f.value === value.subType);
  const oil = value.type === "OIL";
  const ppl = oil ? perLiter(Number(value.salePricePerPack || 0), Number(value.packSizeLiters || 0)) : 0;

  const buy = Number(value.purchasePricePerPack || 0);
  const sell = Number(value.salePricePerPack || 0);
  const margin = sell - buy;
  const marginPct = buy > 0 ? (margin / buy) * 100 : 0;
  const typeTiles = [
    { v: "OIL", l: "Oil", icon: <Droplets className="h-4 w-4" />, on: "border-amber-500 bg-amber-500 text-white" },
    { v: "FILTER", l: "Filter", icon: <Filter className="h-4 w-4" />, on: "border-blue-600 bg-blue-600 text-white" },
    { v: "OTHER", l: "Other", icon: <Package className="h-4 w-4" />, on: "border-violet-600 bg-violet-600 text-white" },
  ] as const;

  return (
    <div className="space-y-3">
      {/* type + identity */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-1 text-xs font-semibold text-muted-foreground">Kism:</span>
        <div className="flex overflow-hidden rounded-lg border">
          {typeTiles.map((t, idx) => {
            const on = value.type === t.v;
            return (
              <button
                key={t.v}
                type="button"
                disabled={disabledIdentity && !on}
                onClick={() => !disabledIdentity && set({ type: t.v, subType: t.v === "FILTER" ? "OIL_FILTER" : "" })}
                className={cn(
                  "flex items-center gap-1.5 px-3 py-1.5 text-sm font-semibold transition-colors",
                  idx > 0 && "border-l",
                  on ? t.on : "bg-card text-muted-foreground hover:bg-accent",
                  disabledIdentity && !on && "cursor-not-allowed opacity-40",
                )}
              >
                {t.icon} {t.l}
              </button>
            );
          })}
        </div>
        {oil && !disabledIdentity && (
          <div className="ml-auto flex items-center gap-1">
            <span className="text-xs text-muted-foreground">Pack:</span>
            {COMMON_PACK_SIZES.map((sz) => (
              <button
                type="button"
                key={sz}
                onClick={() => set({ packSizeLiters: String(sz) })}
                className={cn("rounded-full border px-2 py-0.5 text-[11px] font-semibold transition-colors", Number(value.packSizeLiters) === sz ? "border-amber-500 bg-amber-500 text-white" : "hover:bg-accent")}
              >
                {sz}L
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Field label="Product ka naam *" className="col-span-2">
          <Input className="font-semibold" value={value.name} onChange={(e) => set({ name: e.target.value })} placeholder="e.g. Helix HX7 10W-40" disabled={disabledIdentity} />
        </Field>
        <Field label="Company / Brand">
          <Input value={value.brand} onChange={(e) => set({ brand: e.target.value })} placeholder="Shell, Guard…" disabled={disabledIdentity} />
        </Field>
        {value.type === "FILTER" && (
          <Field label="Filter ki kism">
            <NativeSelect value={isFilterPreset ? value.subType : "__custom"} onChange={(e) => set({ subType: e.target.value === "__custom" ? "" : e.target.value })}>
              {FILTER_SUBTYPES.map((f) => (
                <option key={f.value} value={f.value}>{f.label}</option>
              ))}
              <option value="__custom">Custom…</option>
            </NativeSelect>
            {!isFilterPreset && <Input className="mt-1" placeholder="Custom filter type" value={value.subType} onChange={(e) => set({ subType: e.target.value })} />}
          </Field>
        )}
        {value.type === "OTHER" && (
          <Field label="Kism">
            <Input value={value.subType} onChange={(e) => set({ subType: e.target.value })} placeholder="Coolant, Grease…" />
          </Field>
        )}
        {oil && (
          <Field label="Pack size (L) *">
            <Input type="number" step="0.1" min="0.1" value={value.packSizeLiters} disabled={disabledIdentity} onChange={(e) => set({ packSizeLiters: e.target.value })} />
          </Field>
        )}

        {showPrices && (
          <>
            <Field label={oil ? "Khareed (1 pack)" : "Khareed (1 piece)"}>
              <MoneyInput value={value.purchasePricePerPack} onChange={(v) => set({ purchasePricePerPack: v })} />
            </Field>
            <Field label={oil ? "Sale (1 pack)" : "Sale (1 piece)"} hint={oil && ppl > 0 ? <>= <b>{formatRs(ppl)}</b> / liter</> : undefined}>
              <MoneyInput value={value.salePricePerPack} onChange={(v) => set({ salePricePerPack: v })} strong />
            </Field>
            <div className={cn("col-span-2 flex items-center justify-between gap-2 self-start rounded-lg px-3 py-2 md:mt-[22px]", buy && sell ? (margin >= 0 ? "bg-success/10" : "bg-destructive/10") : "bg-muted/50")}>
              <span className="text-xs font-semibold text-muted-foreground">Munafa ({oil ? "1 pack" : "1 piece"})</span>
              {buy && sell ? (
                <span className={cn("text-lg font-black", margin >= 0 ? "text-success" : "text-destructive")}>
                  {formatRs(margin)} <span className="text-xs font-semibold">({marginPct.toFixed(0)}%)</span>
                </span>
              ) : (
                <span className="text-xs text-muted-foreground">Dono qeematen likhein</span>
              )}
            </div>
          </>
        )}

        {!compact && (
          <>
        <Field label="Barcode (khali = app khud banayegi)" className="col-span-2 md:col-span-3">
          <div className="relative">
            <ScanBarcode className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input data-scan-target className="pl-9 font-mono" value={value.barcode} onChange={(e) => set({ barcode: e.target.value })} placeholder="Company ka barcode scan karein" />
          </div>
        </Field>
        <Field label={`Alert: ${oil ? "packs" : "pieces"} se kam`}>
          <Input type="number" min="0" step="1" value={value.minPacks} onChange={(e) => set({ minPacks: e.target.value })} />
        </Field>
          </>
        )}
      </div>
    </div>
  );
}

function MoneyInput({ value, onChange, strong }: { value: string; onChange: (v: string) => void; strong?: boolean }) {
  return (
    <div className="flex h-9 items-center overflow-hidden rounded-md border border-input bg-card focus-within:ring-2 focus-within:ring-ring">
      <span className="border-r bg-muted/50 px-2.5 text-xs font-semibold leading-9 text-muted-foreground">Rs</span>
      <input type="number" min="0" className={cn("h-full w-full min-w-0 bg-transparent px-3 outline-none", strong && "font-bold")} value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}
