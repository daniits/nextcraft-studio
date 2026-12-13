"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { AlertTriangle, ArrowRight, Barcode, Boxes, Droplets, Filter, Package, Pencil, Plus, PackagePlus, Scale, Search, Trash2, TrendingUp, Wallet } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { askConfirm } from "@/components/ui-guard";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/input";
import { ProductFields, emptyProduct, toProductPayload, type ProductFormValue } from "@/components/product-fields";
import { notifyStockChanged } from "@/components/sidebar";
import { api, useApi, useDebounced } from "@/lib/api-client";
import { isLowStock, isOil, stockDisplay, stockUnits, typeLabel, unitLabel } from "@/lib/stock";
import { cn, formatNum, formatRs } from "@/lib/utils";
import type { Product } from "@/lib/types";

const TYPES = [
  { v: "", l: "Sab", icon: <Boxes className="h-4 w-4" /> },
  { v: "OIL", l: "Oils", icon: <Droplets className="h-4 w-4" /> },
  { v: "FILTER", l: "Filters", icon: <Filter className="h-4 w-4" /> },
  { v: "OTHER", l: "Other", icon: <Package className="h-4 w-4" /> },
];

/** icon bubble per product type */
const KIND: Record<string, { cls: string; icon: React.ReactNode }> = {
  OIL: { cls: "bg-amber-500/15 text-amber-600", icon: <Droplets className="h-5 w-5" /> },
  FILTER: { cls: "bg-blue-500/10 text-blue-600", icon: <Filter className="h-5 w-5" /> },
  OTHER: { cls: "bg-violet-500/10 text-violet-600", icon: <Package className="h-5 w-5" /> },
};

const TONE = {
  blue: "bg-blue-500/10 text-blue-600",
  green: "bg-emerald-500/10 text-emerald-600",
  violet: "bg-violet-500/10 text-violet-600",
  red: "bg-rose-500/10 text-rose-600",
} as const;

function SumCard({ tone, icon, label, value, sub, active }: { tone: keyof typeof TONE; icon: React.ReactNode; label: string; value: string; sub?: string; active?: boolean }) {
  return (
    <Card className={cn("h-full transition-all hover:shadow-md", active && "ring-2 ring-destructive/40")}>
      <div className="flex items-start gap-4 p-5">
        <div className={cn("flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl", TONE[tone])}>{icon}</div>
        <div className="min-w-0">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</div>
          <div className={cn("mt-0.5 truncate text-2xl font-black", tone === "red" && "text-destructive")}>{value}</div>
          {sub && <div className="mt-0.5 truncate text-xs text-muted-foreground">{sub}</div>}
        </div>
      </div>
    </Card>
  );
}

export default function InventoryPage() {
  const [q, setQ] = useState("");
  const [type, setType] = useState("");
  const [lowOnly, setLowOnly] = useState(false);
  const dq = useDebounced(q);
  const { data: products = [], reload, loading } = useApi<Product[]>(
    `/api/products?q=${encodeURIComponent(dq)}&type=${type}${lowOnly ? "&low=1" : ""}`,
  );
  /** addQty: packs (oil) / pieces to add to stock on save (stock-in without supplier) */
  const [edit, setEdit] = useState<{ id?: number; product?: Product; value: ProductFormValue; addQty: string; focusStock?: boolean } | null>(null);
  const [saving, setSaving] = useState(false);
  const [adjust, setAdjust] = useState<Product | null>(null);

  const lowCount = useMemo(() => products.filter(isLowStock).length, [products]);
  const counts = useMemo(
    () => ({
      oil: products.filter((p) => p.type === "OIL").length,
      filter: products.filter((p) => p.type === "FILTER").length,
      other: products.filter((p) => p.type !== "OIL" && p.type !== "FILTER").length,
    }),
    [products],
  );
  const saleValue = useMemo(
    () => products.reduce((s, p) => s + (isOil(p) ? p.totalLiters * (p.salePricePerLiter || p.salePricePerPack / (p.packSizeLiters || 1)) : p.stockQty * p.salePricePerPack), 0),
    [products],
  );
  const stockValue = useMemo(
    () => products.reduce((s, p) => s + (isOil(p) ? (p.totalLiters / (p.packSizeLiters || 1)) * p.purchasePricePerPack : p.stockQty * p.purchasePricePerPack), 0),
    [products],
  );

  const save = async () => {
    if (!edit || saving) return;
    const addQty = Number(edit.addQty || 0);
    if (addQty < 0) return toast.error("Stock mein manfi (minus) nahi daal sakte. Kam karna ho to ⚖ Adjust istemal karein.");
    setSaving(true);
    try {
      const body = toProductPayload(edit.value);
      const p = edit.id
        ? await api<Product>(`/api/products/${edit.id}`, { method: "PATCH", body })
        : await api<Product>(`/api/products`, { body });
      if (addQty > 0) {
        // new stock arrives like a Stock In without supplier (logged in Stock Log)
        await api("/api/stock/in", {
          body: { supplierId: null, paidAmount: 0, note: "Stock added from Products", items: [{ productId: p.id, ...body, quantity: addQty }] },
        });
      }
      toast.success(
        addQty > 0
          ? `${edit.id ? "Product updated" : "Product created"} · stock +${addQty} ${body.type === "OIL" ? "pack" : "pcs"}`
          : edit.id ? "Product updated" : "Product created",
      );
      setEdit(null);
      reload();
      notifyStockChanged();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const remove = async (p: Product) => {
    if (!(await askConfirm(`"${p.name}" ko products se hata dein? Purani history rahegi.`, { okLabel: "Hata dein" }))) return;
    await api(`/api/products/${p.id}`, { method: "DELETE" });
    reload();
    notifyStockChanged();
  };

  return (
    <div>
      <PageHeader
        title="Products & Stock"
        description="Saara maal, us ka stock aur qeemat"
        actions={
          <>
            <Button variant="outline" onClick={() => setEdit({ value: emptyProduct(), addQty: "" })}>
              <Plus /> New Product
            </Button>
            <Button asChild>
              <Link href="/inventory/stock-in"><PackagePlus /> Stock In</Link>
            </Button>
          </>
        }
      />
      <div className="space-y-5 p-6">
        {/* ---- summary ------------------------------------------------------ */}
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <SumCard tone="blue" icon={<Boxes className="h-5 w-5" />} label="Products" value={formatNum(products.length)} sub={`${counts.oil} oil · ${counts.filter} filter · ${counts.other} other`} />
          <SumCard tone="green" icon={<Wallet className="h-5 w-5" />} label="Stock ki qeemat (khareed)" value={formatRs(stockValue)} sub="Jo maal abhi dukaan mein hai" />
          <SumCard tone="violet" icon={<TrendingUp className="h-5 w-5" />} label="Bechne par (andaza)" value={formatRs(saleValue)} sub={`Munafa ~ ${formatRs(saleValue - stockValue)}`} />
          <button type="button" onClick={() => setLowOnly(!lowOnly)} className="text-left">
            <SumCard
              tone={lowCount ? "red" : "green"}
              icon={<AlertTriangle className="h-5 w-5" />}
              label="Kam stock"
              value={`${lowCount} product`}
              sub={lowOnly ? "Sirf kam stock dikh raha hai · sab dekhne ke liye click" : lowCount ? "Click: sirf yeh dikhayein" : "Sab theek hai"}
              active={lowOnly}
            />
          </button>
        </div>

        {/* ---- toolbar ------------------------------------------------------ */}
        <Card>
          <div className="flex flex-wrap items-center gap-3 p-3">
            <div className="relative min-w-64 flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input className="h-10 pl-9" placeholder="Naam, brand ya barcode se dhoondein…" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <div className="flex overflow-hidden rounded-xl border">
              {TYPES.map((t, i) => (
                <button key={t.v} onClick={() => setType(t.v)}
                  className={cn("flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium transition-colors", i > 0 && "border-l", type === t.v ? "bg-primary text-primary-foreground" : "bg-card hover:bg-accent")}>
                  {t.icon} {t.l}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setLowOnly(!lowOnly)}
              className={cn("flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-medium transition-colors", lowOnly ? "border-destructive/40 bg-destructive/10 text-destructive" : "bg-card hover:bg-accent")}
            >
              <span className={cn("relative h-5 w-9 rounded-full transition-colors", lowOnly ? "bg-destructive" : "bg-muted-foreground/30")}>
                <span className={cn("absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all", lowOnly ? "left-[18px]" : "left-0.5")} />
              </span>
              Sirf kam stock
            </button>
          </div>
        </Card>

        {/* ---- list --------------------------------------------------------- */}
        <Card className="overflow-hidden">
          <div className="hidden grid-cols-[minmax(0,2.2fr)_minmax(0,1.3fr)_110px_120px_minmax(0,1fr)_auto] gap-4 border-b bg-muted/50 px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground lg:grid">
            <span>Product</span>
            <span>Stock</span>
            <span className="text-right">Khareed</span>
            <span className="text-right">Sale</span>
            <span>Barcode</span>
            <span className="w-[164px]" />
          </div>
          <div className="divide-y">
            {products.map((p) => {
              const low = isLowStock(p);
              const oil = isOil(p);
              const units = stockUnits(p);
              const empty = units <= 0;
              // bar: full at 4× the low-stock limit
              const limit = (p.minPacks || 2) * (oil ? p.packSizeLiters || 1 : 1);
              const pct = Math.max(0, Math.min(100, (units / (limit * 4)) * 100));
              const kind = KIND[p.type] ?? KIND.OTHER;
              return (
                <div
                  key={p.id}
                  className={cn(
                    "grid grid-cols-1 items-center gap-x-4 gap-y-2 px-4 py-3 transition-colors hover:bg-muted/30 lg:grid-cols-[minmax(0,2.2fr)_minmax(0,1.3fr)_110px_120px_minmax(0,1fr)_auto]",
                    low && "bg-destructive/[0.03]",
                  )}
                >
                  {/* product */}
                  <div className="flex min-w-0 items-center gap-3">
                    <div className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-xl", kind.cls)}>{kind.icon}</div>
                    <div className="min-w-0">
                      <div className="truncate font-semibold">{p.name}</div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                        {p.brand && <span>{p.brand}</span>}
                        <span className="rounded-full bg-muted px-2 py-0.5 font-medium">{typeLabel(p)}</span>
                        {oil && <span className="rounded-full bg-amber-500/15 px-2 py-0.5 font-medium text-amber-700">{p.packSizeLiters}L pack</span>}
                      </div>
                    </div>
                  </div>

                  {/* stock */}
                  <div className="min-w-0">
                    <div className={cn("flex items-center gap-1.5 text-sm font-semibold", empty ? "text-destructive" : low ? "text-amber-700" : "text-foreground")}>
                      {(empty || low) && <AlertTriangle className="h-3.5 w-3.5 shrink-0" />}
                      <span className="truncate">{stockDisplay(p)}</span>
                    </div>
                    <div className="mt-1 flex items-center gap-2">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                        <div className={cn("h-full rounded-full", empty ? "bg-destructive" : low ? "bg-amber-500" : "bg-success")} style={{ width: `${Math.max(pct, empty ? 0 : 4)}%` }} />
                      </div>
                      {oil && <span className="shrink-0 text-[11px] text-muted-foreground">{formatNum(p.totalLiters, 1)} L</span>}
                    </div>
                  </div>

                  {/* prices */}
                  <div className="text-right text-sm">
                    <div className="text-muted-foreground">{formatRs(p.purchasePricePerPack)}</div>
                    <div className="text-[11px] text-muted-foreground/70">{oil ? "/pack" : "/piece"}</div>
                  </div>
                  <div className="text-right text-sm">
                    <div className="font-bold">{formatRs(p.salePricePerPack)}</div>
                    <div className="text-[11px] text-muted-foreground">{oil ? `${formatRs(p.salePricePerLiter)}/L` : "/piece"}</div>
                  </div>

                  {/* barcode */}
                  <div className="min-w-0">
                    {p.barcode ? (
                      <span className="inline-flex max-w-full items-center gap-1 rounded-md border bg-muted/40 px-2 py-0.5 font-mono text-xs">
                        <Barcode className="h-3.5 w-3.5 shrink-0 text-muted-foreground" /> <span className="truncate">{p.barcode}</span>
                      </span>
                    ) : (
                      <span className="text-xs text-muted-foreground">-</span>
                    )}
                  </div>

                  {/* actions */}
                  <div className="flex items-center justify-end gap-1">
                    <Button size="sm" variant="outline" className="h-8 border-success/40 text-success hover:bg-success/10 hover:text-success" title="Stock barhayein"
                      onClick={() => setEdit({ id: p.id, product: p, value: fromProduct(p), addQty: "", focusStock: true })}>
                      <PackagePlus /> Stock
                    </Button>
                    <Button size="icon" variant="ghost" className="h-8 w-8" title="Edit" onClick={() => setEdit({ id: p.id, product: p, value: fromProduct(p), addQty: "" })}><Pencil /></Button>
                    <Button size="icon" variant="ghost" className="h-8 w-8" title="Stock gin kar theek karein (adjust)" onClick={() => setAdjust(p)}><Scale /></Button>
                    <Button size="icon" variant="ghost" className="h-8 w-8 hover:bg-destructive/10 hover:text-destructive" title="Hatayein" onClick={() => remove(p)}><Trash2 /></Button>
                  </div>
                </div>
              );
            })}
          </div>
          {!loading && products.length === 0 && (
            <div className="flex flex-col items-center gap-2 px-6 py-16 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-muted"><Boxes className="h-8 w-8 text-muted-foreground" /></div>
              <div className="font-semibold">Koi product nahi mila</div>
              <div className="text-sm text-muted-foreground">Search badlein, ya naya product banayein</div>
            </div>
          )}
        </Card>
      </div>

      <Dialog open={!!edit} onOpenChange={(o) => !o && !saving && setEdit(null)}>
        <DialogContent className="max-h-[94vh] max-w-3xl gap-3 overflow-y-auto">
          <DialogHeader>
            <div className="flex items-center gap-3">
              <div className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", edit?.id ? "bg-primary/10 text-primary" : "bg-success/10 text-success")}>
                {edit?.id ? <Pencil className="h-5 w-5" /> : <Plus className="h-5 w-5" />}
              </div>
              <div className="min-w-0">
                <DialogTitle className="truncate">{edit?.id ? `Edit: ${edit.product?.name ?? "Product"}` : "Naya Product"}</DialogTitle>
                <DialogDescription>Kam karna ho (ginti ki ghalti) to ⚖ Adjust istemal karein.</DialogDescription>
              </div>
            </div>
          </DialogHeader>
          {edit && <ProductFields value={edit.value} onChange={(value) => setEdit({ ...edit, value })} />}
          {edit && (() => {
            const oilType = edit.value.type === "OIL";
            const unit = oilType ? "pack" : "pcs";
            const add = Number(edit.addQty || 0);
            const pack = Number(edit.value.packSizeLiters || 0);
            const before = edit.product ? (oilType ? stockUnits(edit.product) / (pack || 1) : stockUnits(edit.product)) : 0;
            return (
              <div className="flex flex-wrap items-center gap-3 rounded-xl border border-success/40 bg-success/[0.06] px-3 py-2.5">
                <div className="flex items-center gap-1.5 text-sm font-bold text-success">
                  <PackagePlus className="h-4 w-4" /> {edit.id ? "Stock barhayein" : "Shuru ka stock"}
                </div>
                <div className="flex items-center overflow-hidden rounded-lg border bg-card">
                  <button type="button" className="flex h-9 w-9 items-center justify-center font-bold hover:bg-accent" onClick={() => setEdit({ ...edit, addQty: String(Math.max(0, add - 1) || "") })}>−</button>
                  <input
                    type="number" min="0" placeholder="0"
                    className="h-9 w-14 border-x bg-transparent text-center text-lg font-black outline-none"
                    autoFocus={edit.focusStock}
                    value={edit.addQty}
                    onChange={(e) => setEdit({ ...edit, addQty: e.target.value })}
                    onKeyDown={(e) => e.key === "Enter" && save()}
                  />
                  <button type="button" className="flex h-9 w-9 items-center justify-center font-bold hover:bg-accent" onClick={() => setEdit({ ...edit, addQty: String(add + 1) })}>+</button>
                </div>
                <div className="flex gap-1">
                  {[1, 5, 10, 12, 24].map((n) => (
                    <button key={n} type="button" onClick={() => setEdit({ ...edit, addQty: String(n) })}
                      className={cn("rounded-full border px-2 py-0.5 text-[11px] font-semibold transition-colors", add === n ? "border-success bg-success text-white" : "bg-card hover:bg-accent")}>
                      +{n}
                    </button>
                  ))}
                </div>
                <div className="ml-auto flex items-center gap-2 text-sm">
                  <span className="text-muted-foreground">Abhi</span>
                  <b>{edit.product ? stockDisplay(edit.product) : `0 ${unit}`}</b>
                  {add > 0 && (
                    <>
                      <ArrowRight className="h-4 w-4 text-success" />
                      <b className="text-success">
                        {formatNum(before + add, 2)} {unit}
                        {oilType && pack > 0 && <span className="ml-1 text-xs font-semibold">(+{formatNum(add * pack, 2)} L)</span>}
                      </b>
                    </>
                  )}
                </div>
              </div>
            );
          })()}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEdit(null)} disabled={saving}>Cancel</Button>
            <Button size="lg" onClick={save} disabled={saving}>
              {saving ? "Saving…" : Number(edit?.addQty) > 0 ? `Save + ${edit?.addQty} ${edit?.value.type === "OIL" ? "pack" : "pcs"} stock` : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AdjustDialog product={adjust} onClose={() => setAdjust(null)} onDone={() => { reload(); notifyStockChanged(); }} />
    </div>
  );
}

function fromProduct(p: Product): ProductFormValue {
  return {
    name: p.name,
    type: p.type as ProductFormValue["type"],
    subType: p.subType ?? "",
    brand: p.brand ?? "",
    barcode: p.barcode ?? "",
    packSizeLiters: String(p.packSizeLiters ?? ""),
    purchasePricePerPack: String(p.purchasePricePerPack),
    salePricePerPack: String(p.salePricePerPack),
    minPacks: String(p.minPacks),
  };
}

function AdjustDialog({ product, onClose, onDone }: { product: Product | null; onClose: () => void; onDone: () => void }) {
  const [packs, setPacks] = useState("");
  const [loose, setLoose] = useState("");
  const [reason, setReason] = useState("");
  if (!product) return null;
  const oil = isOil(product);
  const actual = oil ? Number(packs || 0) * (product.packSizeLiters ?? 0) + Number(loose || 0) : Number(packs || 0);

  const submit = async () => {
    try {
      await api(`/api/products/${product.id}/adjust`, { body: { actualStock: actual, reason } });
      toast.success("Stock adjusted");
      setPacks(""); setLoose(""); setReason("");
      onClose();
      onDone();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Adjust Stock — {product.name}</DialogTitle>
          <DialogDescription>Current: {stockDisplay(product)} ({formatNum(stockUnits(product), 3)} {unitLabel(product)}). Enter the physically counted stock.</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <Field label={oil ? "Sealed packs" : "Pieces"}>
            <Input type="number" min="0" value={packs} onChange={(e) => setPacks(e.target.value)} autoFocus />
          </Field>
          {oil && (
            <Field label="Open liters">
              <Input type="number" min="0" step="0.1" value={loose} onChange={(e) => setLoose(e.target.value)} />
            </Field>
          )}
          <Field label="Reason" className="col-span-2">
            <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Physical count correction" />
          </Field>
        </div>
        <p className="text-sm">New stock: <b>{formatNum(actual, 3)} {unitLabel(product)}</b> (change {formatNum(actual - stockUnits(product), 3)})</p>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={submit}>Save Adjustment</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
