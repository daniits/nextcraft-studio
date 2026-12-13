"use client";
import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { ArrowRight, Droplets, Filter, Flame, Package, PackageMinus, ScrollText, ShoppingCart, Truck, X } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input, NativeSelect } from "@/components/ui/input";
import { ProductPicker } from "@/components/product-picker";
import { MovementsTable, type MovementRow } from "@/components/movements-table";
import { notifyStockChanged } from "@/components/sidebar";
import { api, useApi } from "@/lib/api-client";
import { costPerUnit, isOil, stockDisplay, stockUnits, unitLabel, productLabel } from "@/lib/stock";
import { cn, formatNum, formatRs, round2, round3 } from "@/lib/utils";
import type { Product, Supplier } from "@/lib/types";

type OutType = "RETURN_TO_SUPPLIER" | "DAMAGE";

const MODES = {
  RETURN_TO_SUPPLIER: {
    title: "Supplier ko wapas",
    sub: "Ghalat ya kharab maal wapas kiya",
    icon: <Truck className="h-5 w-5" />,
    bubble: "bg-blue-500/10 text-blue-600",
    on: "border-blue-500 bg-blue-50 ring-2 ring-blue-500/25",
    bar: "from-blue-600 to-sky-500",
    reasons: ["Ghalat grade", "Kharab maal", "Zyada aa gaya", "Expiry qareeb"],
  },
  DAMAGE: {
    title: "Damage / Kharab",
    sub: "Leak, toota ya expire maal (nuksan)",
    icon: <Flame className="h-5 w-5" />,
    bubble: "bg-rose-500/10 text-rose-600",
    on: "border-rose-500 bg-rose-50 ring-2 ring-rose-500/25",
    bar: "from-rose-600 to-orange-500",
    reasons: ["Leak ho gaya", "Expire", "Seal toota", "Gir kar toota", "Istemal (dukaan)"],
  },
} as const;

export default function StockOutPage() {
  const [tab, setTab] = useState<OutType>("RETURN_TO_SUPPLIER");
  const log = useApi<{ movements: MovementRow[]; totalValue: number }>(`/api/stock/movements?type=${tab}`);
  const m = MODES[tab];

  return (
    <div>
      <PageHeader title="Stock Out (Maal nikala)" description="Sale wala stock POS se khud kam hota hai. Yahan supplier ko wapas aur damage likhein." />
      <div className="space-y-5 p-6">
        {/* ---- what kind ---- */}
        <div className="grid gap-3 md:grid-cols-3">
          <Link href="/pos" className="flex items-center gap-3 rounded-2xl border border-dashed bg-card p-4 text-left opacity-70 transition-opacity hover:opacity-100">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600"><ShoppingCart className="h-5 w-5" /></span>
            <span className="min-w-0">
              <span className="block font-semibold">Sale</span>
              <span className="block text-xs text-muted-foreground">POS se khud kam hota hai: POS kholein →</span>
            </span>
          </Link>
          {(Object.keys(MODES) as OutType[]).map((k) => {
            const x = MODES[k];
            const on = tab === k;
            return (
              <button
                key={k}
                type="button"
                onClick={() => setTab(k)}
                className={cn("flex items-center gap-3 rounded-2xl border p-4 text-left transition-all", on ? x.on : "bg-card hover:-translate-y-0.5 hover:shadow-sm")}
              >
                <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-xl", x.bubble)}>{x.icon}</span>
                <span className="min-w-0">
                  <span className="block font-semibold">{x.title}</span>
                  <span className="block text-xs text-muted-foreground">{x.sub}</span>
                </span>
              </button>
            );
          })}
        </div>

        <StockOutForm key={tab} type={tab} onDone={log.reload} />

        {/* ---- log ---- */}
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center gap-3 border-b px-5 py-3.5">
            <div className={cn("flex h-9 w-9 items-center justify-center rounded-xl", m.bubble)}><ScrollText className="h-5 w-5" /></div>
            <div>
              <div className="font-bold">{tab === "DAMAGE" ? "Damage ki history" : "Supplier ko wapas ki history"}</div>
              <div className="text-xs text-muted-foreground">{log.data?.movements.length ?? 0} entries</div>
            </div>
            <span className={cn("ml-2 rounded-full px-3 py-1 text-sm font-bold", tab === "DAMAGE" ? "bg-destructive/10 text-destructive" : "bg-blue-500/10 text-blue-700")}>
              {tab === "DAMAGE" ? "Kul nuksan" : "Kul wapas"}: {formatRs(log.data?.totalValue)}
            </span>
            <Button variant="outline" size="sm" className="ml-auto" asChild><Link href="/inventory/movements">Poora stock log <ArrowRight /></Link></Button>
          </div>
          <div className="p-3">
            <MovementsTable rows={log.data?.movements ?? []} />
          </div>
        </Card>
      </div>
    </div>
  );
}

function StockOutForm({ type, onDone }: { type: OutType; onDone: () => void }) {
  const { data: suppliers = [] } = useApi<Supplier[]>("/api/suppliers");
  const [product, setProduct] = useState<Product | null>(null);
  const [qty, setQty] = useState("");
  const [unit, setUnit] = useState<"pack" | "base">("pack");
  const [supplierId, setSupplierId] = useState("");
  const [unitCost, setUnitCost] = useState("");
  const [adjust, setAdjust] = useState(true);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const m = MODES[type];

  const oil = product ? isOil(product) : false;
  const baseQty = product ? round3(oil && unit === "pack" ? Number(qty || 0) * (product.packSizeLiters ?? 0) : Number(qty || 0)) : 0;
  const cost = unitCost !== "" ? Number(unitCost) : product ? costPerUnit(product) : 0;
  const value = round2(baseQty * cost);
  const left = product ? round3(stockUnits(product) - baseQty) : 0;
  const tooMuch = !!product && left < -1e-9;

  const submit = async () => {
    if (!product || baseQty <= 0) return toast.error("Product aur quantity likhein");
    if (type === "RETURN_TO_SUPPLIER" && !supplierId) return toast.error("Supplier chunein");
    setBusy(true);
    try {
      await api("/api/stock/out", {
        body: {
          type, productId: product.id, quantity: baseQty,
          supplierId: supplierId ? Number(supplierId) : null,
          unitCost: unitCost !== "" ? Number(unitCost) : null,
          adjustSupplierBalance: adjust, reason,
        },
      });
      toast.success(type === "DAMAGE" ? `Damage likh diya: nuksan ${formatRs(value)}` : `Supplier ko wapas: ${formatRs(value)}`);
      setProduct(null); setQty(""); setReason(""); setUnitCost("");
      onDone();
      notifyStockChanged();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const kind = product?.type === "OIL"
    ? { cls: "bg-amber-500/15 text-amber-600", icon: <Droplets className="h-5 w-5" /> }
    : product?.type === "FILTER"
      ? { cls: "bg-blue-500/10 text-blue-600", icon: <Filter className="h-5 w-5" /> }
      : { cls: "bg-violet-500/10 text-violet-600", icon: <Package className="h-5 w-5" /> };
  const step = oil && unit === "base" ? 0.5 : 1;
  const q = Number(qty || 0);

  return (
    <Card className="overflow-visible">
      <div className={cn("h-1.5 rounded-t-xl bg-gradient-to-r", m.bar)} />
      <div className="space-y-4 p-5">
        <div className="flex items-center gap-3">
          <span className={cn("flex h-10 w-10 items-center justify-center rounded-xl", m.bubble)}>{m.icon}</span>
          <div>
            <div className="font-bold">{m.title}</div>
            <div className="text-xs text-muted-foreground">Product scan karein ya dhoondein</div>
          </div>
        </div>

        {!product ? (
          <ProductPicker autoFocus onPick={(p) => { setProduct(p); setUnit(isOil(p) ? "pack" : "base"); setQty("1"); }} />
        ) : (
          <div className="flex items-center gap-3 rounded-xl border bg-muted/30 px-4 py-3">
            <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-xl", kind.cls)}>{kind.icon}</span>
            <div className="min-w-0 flex-1">
              <div className="truncate font-semibold">{productLabel(product)}{oil && ` · ${product.packSizeLiters}L`}</div>
              <span className="mt-0.5 inline-block rounded-full bg-success/10 px-2 py-0.5 text-xs font-semibold text-success">Stock: {stockDisplay(product)}</span>
            </div>
            <Button variant="outline" size="sm" onClick={() => setProduct(null)}><X /> Badlein</Button>
          </div>
        )}

        {product && (
          <>
            <div className="grid gap-4 md:grid-cols-[auto_1fr_1fr]">
              <div>
                <div className="mb-1.5 text-xs font-semibold text-muted-foreground">Kitna nikalna hai?</div>
                <div className="flex items-center gap-2">
                  <div className="flex items-center overflow-hidden rounded-xl border bg-card">
                    <button type="button" className="flex h-11 w-11 items-center justify-center text-lg font-bold hover:bg-accent" onClick={() => setQty(String(Math.max(0, round3(q - step))))}>−</button>
                    <input type="number" min="0" step={step} value={qty} autoFocus onFocus={(e) => e.target.select()} onChange={(e) => setQty(e.target.value)}
                      className={cn("h-11 w-20 border-x bg-transparent text-center text-xl font-black outline-none", tooMuch && "text-destructive")} />
                    <button type="button" className="flex h-11 w-11 items-center justify-center text-lg font-bold hover:bg-accent" onClick={() => setQty(String(round3(q + step)))}>+</button>
                  </div>
                  {oil ? (
                    <div className="flex overflow-hidden rounded-xl border text-sm">
                      {(["pack", "base"] as const).map((u, i) => (
                        <button key={u} type="button" onClick={() => setUnit(u)}
                          className={cn("px-3 py-2.5 font-semibold transition-colors", i > 0 && "border-l", unit === u ? "bg-primary text-primary-foreground" : "bg-card hover:bg-accent")}>
                          {u === "pack" ? "Pack" : "Liter"}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <span className="text-sm font-semibold text-muted-foreground">pcs</span>
                  )}
                </div>
              </div>

              {type === "RETURN_TO_SUPPLIER" ? (
                <Field label="Supplier *">
                  <NativeSelect className="h-11" value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
                    <option value="">Supplier chunein…</option>
                    {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </NativeSelect>
                </Field>
              ) : <div className="hidden md:block" />}

              <Field label={`Qeemat (1 ${unitLabel(product) === "L" ? "liter" : "piece"})`} hint={`Khud: ${formatRs(costPerUnit(product))}`}>
                <div className="flex h-11 items-center overflow-hidden rounded-md border border-input bg-card focus-within:ring-2 focus-within:ring-ring">
                  <span className="border-r bg-muted/50 px-2.5 text-xs font-semibold leading-[2.75rem] text-muted-foreground">Rs</span>
                  <input type="number" min="0" placeholder={String(round2(costPerUnit(product)))} value={unitCost} onChange={(e) => setUnitCost(e.target.value)} className="h-full w-full min-w-0 bg-transparent px-3 outline-none" />
                </div>
              </Field>
            </div>

            <div>
              <Field label="Wajah / Note">
                <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder={type === "DAMAGE" ? "Leak, expire, toota seal…" : "Ghalat grade, kharab…"} />
              </Field>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {m.reasons.map((r) => (
                  <button key={r} type="button" onClick={() => setReason(r)}
                    className={cn("rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors", reason === r ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-accent")}>
                    {r}
                  </button>
                ))}
              </div>
            </div>

            {type === "RETURN_TO_SUPPLIER" && (
              <button type="button" onClick={() => setAdjust(!adjust)}
                className={cn("flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left text-sm transition-colors", adjust ? "border-blue-500/40 bg-blue-50" : "bg-card")}>
                <span className={cn("relative h-5 w-9 shrink-0 rounded-full transition-colors", adjust ? "bg-blue-600" : "bg-muted-foreground/30")}>
                  <span className={cn("absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all", adjust ? "left-[18px]" : "left-0.5")} />
                </span>
                <span><b>{formatRs(value)}</b> supplier ke khate (baqi) se kaat dein</span>
              </button>
            )}

            <div className="flex flex-wrap items-center gap-4 rounded-xl bg-muted/50 px-4 py-3">
              <div className="flex items-center gap-2 text-sm">
                <span className="text-muted-foreground">Stock</span>
                <b>{stockDisplay(product)}</b>
                <ArrowRight className="h-4 w-4 text-muted-foreground" />
                <b className={tooMuch ? "text-destructive" : ""}>{tooMuch ? "stock se zyada!" : `${formatNum(left, 2)} ${unitLabel(product)}`}</b>
              </div>
              <div className="text-sm">
                {type === "DAMAGE" ? "Nuksan" : "Wapas qeemat"}: <b className={type === "DAMAGE" ? "text-destructive" : "text-blue-700"}>{formatRs(value)}</b>
              </div>
              <Button size="lg" className="ml-auto" variant={type === "DAMAGE" ? "destructive" : "default"} onClick={submit} disabled={busy || tooMuch || baseQty <= 0}>
                <PackageMinus /> {busy ? "Saving…" : type === "DAMAGE" ? "Damage likhein" : "Supplier ko wapas karein"}
              </Button>
            </div>
          </>
        )}
      </div>
    </Card>
  );
}
