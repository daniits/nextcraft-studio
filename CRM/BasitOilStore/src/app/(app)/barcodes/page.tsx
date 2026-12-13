"use client";
import { useEffect, useMemo, useState } from "react";
import JsBarcode from "jsbarcode";
import { toast } from "sonner";
import { Barcode, Boxes, Check, CheckSquare, Droplets, Eye, Filter, Package, Plus, Printer, Search, Square, Tags, Wand2, X } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ProductFields, emptyProduct, toProductPayload, type ProductFormValue } from "@/components/product-fields";
import { notifyStockChanged } from "@/components/sidebar";
import { PageHeader } from "@/components/page-header";
import { PageLoader } from "@/components/page-loader";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { api, useApi } from "@/lib/api-client";
import { printLabels } from "@/lib/print-client";
import { isOil, typeLabel } from "@/lib/stock";
import { cn, formatRs } from "@/lib/utils";
import type { Product } from "@/lib/types";

/** Code128 barcode as an image (drawn off-screen, so React never fights with the drawing). */
function BarcodeImg({ value, className }: { value: string; className?: string }) {
  const [src, setSrc] = useState<string | null>(null);
  const [bad, setBad] = useState(false);
  useEffect(() => {
    try {
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      JsBarcode(svg, value, { format: "CODE128", height: 40, width: 1.6, fontSize: 13, margin: 4, textMargin: 2, background: "#ffffff" });
      setSrc(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`);
      setBad(false);
    } catch {
      setBad(true);
    }
  }, [value]);
  if (bad) return <span className="text-xs text-destructive">Barcode theek nahi: {value}</span>;
  // eslint-disable-next-line @next/next/no-img-element
  return src ? <img src={src} alt={value} className={cn("h-14 max-w-full object-contain", className)} /> : <div className={cn("h-14 animate-pulse rounded bg-muted", className)} />;
}

const TYPES = [
  { v: "", l: "Sab", icon: <Boxes className="h-4 w-4" /> },
  { v: "OIL", l: "Oils", icon: <Droplets className="h-4 w-4" /> },
  { v: "FILTER", l: "Filters", icon: <Filter className="h-4 w-4" /> },
  { v: "OTHER", l: "Other", icon: <Package className="h-4 w-4" /> },
];

export default function BarcodesPage() {
  const { data: products = [], reload, loading } = useApi<Product[]>("/api/products");
  const [q, setQ] = useState("");
  const [type, setType] = useState("");
  const [onlyMissing, setOnlyMissing] = useState(false);
  const [sel, setSel] = useState<Record<number, number>>({}); // id -> copies
  const [busy, setBusy] = useState(false);
  /** "Naya Label": new product (barcode is made automatically) → picked for printing */
  const [nl, setNl] = useState<{ value: ProductFormValue; stock: string; copies: string; printNow: boolean; saving: boolean } | null>(null);

  const saveNewLabel = async () => {
    if (!nl || nl.saving) return;
    if (!nl.value.name.trim()) return toast.error("Product ka naam likhein");
    if (nl.value.type === "OIL" && !(Number(nl.value.packSizeLiters) > 0)) return toast.error("Oil ka pack size likhein");
    const copies = Math.max(1, Math.floor(Number(nl.copies) || 1));
    const stock = Math.max(0, Number(nl.stock) || 0);
    setNl({ ...nl, saving: true });
    try {
      const body = toProductPayload(nl.value);
      const p = await api<Product>("/api/products", { body });
      if (stock > 0) {
        await api("/api/stock/in", { body: { supplierId: null, paidAmount: 0, note: "Naya product (Barcode Labels)", items: [{ productId: p.id, ...body, quantity: stock }] } });
        notifyStockChanged();
      }
      setSel((x) => ({ ...x, [p.id]: copies }));
      setNl(null);
      setQ(""); setType(""); setOnlyMissing(false);
      reload();
      if (nl.printNow) {
        const r = await printLabels([{ id: p.id, copies }]);
        if (r.ok) toast.success(`${p.name}: ${copies} label print ho gaye (barcode ${p.barcode})`);
        else toast.error(`Product ban gaya, lekin print nahi hua: ${r.error}`);
      } else {
        toast.success(`${p.name} ban gaya (barcode ${p.barcode}). Neeche "Print Labels" dabayein.`);
      }
    } catch (e) {
      toast.error((e as Error).message);
      setNl((x) => (x ? { ...x, saving: false } : x));
    }
  };

  const visible = useMemo(() => {
    const s = q.trim().toLowerCase();
    return products.filter(
      (p) =>
        (!type || p.type === type) &&
        (!onlyMissing || !p.barcode) &&
        (!s || [p.name, p.brand, p.barcode].some((x) => x?.toLowerCase().includes(s))),
    );
  }, [products, q, type, onlyMissing]);

  const missing = products.filter((p) => !p.barcode).length;
  const items = Object.entries(sel).map(([id, copies]) => ({ id: Number(id), copies })).filter((i) => i.copies > 0);
  const totalLabels = items.reduce((s, i) => s + i.copies, 0);

  const toggle = (p: Product) =>
    setSel((s) => {
      const n = { ...s };
      if (n[p.id] !== undefined) delete n[p.id];
      else n[p.id] = 1;
      return n;
    });
  const setCopies = (id: number, c: number) => setSel((s) => ({ ...s, [id]: Math.max(1, Math.min(999, Math.floor(c) || 1)) }));

  const withCode = visible.filter((p) => p.barcode);
  const allVisibleSelected = withCode.length > 0 && withCode.every((p) => sel[p.id] !== undefined);
  const selectAllVisible = (on: boolean) =>
    setSel((s) => {
      const n = { ...s };
      for (const p of withCode) {
        if (on) n[p.id] = n[p.id] || 1;
        else delete n[p.id];
      }
      return n;
    });

  const generate = async () => {
    try {
      const r = await api<{ generated: number }>("/api/barcodes/generate", { body: {} });
      toast.success(`${r.generated} naye barcode ban gaye`);
      setOnlyMissing(false);
      reload();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const qs = () => items.map((i) => `${i.id}:${i.copies}`).join(",");

  const print = async () => {
    setBusy(true);
    try {
      const r = await printLabels(items);
      if (r.ok) toast.success(`${totalLabels} label printer ko bhej diye`);
      else toast.error(`Print nahi hua: ${r.error}`);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (loading && !products.length) return <PageLoader text="Products load ho rahe hain" />;

  return (
    <div className="flex min-h-full flex-col">
      <PageHeader
        title="Barcode Labels"
        description="Jin cheezon par company ka barcode nahi, un ka barcode banayein aur sticker print karein"
        actions={
          <Button size="lg" onClick={() => setNl({ value: emptyProduct(), stock: "", copies: "1", printNow: false, saving: false })}>
            <Plus /> Naya Label
          </Button>
        }
      />
      <div className="flex-1 space-y-5 p-6">
        {/* ---- summary ---- */}
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Sum icon={<Boxes className="h-5 w-5" />} cls="bg-blue-500/10 text-blue-600" label="Products" value={String(products.length)} />
          <Sum icon={<Barcode className="h-5 w-5" />} cls="bg-emerald-500/10 text-emerald-600" label="Barcode wale" value={String(products.length - missing)} />
          <Card className={cn(missing > 0 && "border-amber-400/60")}>
            <div className="flex items-start gap-4 p-5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-600"><Wand2 className="h-5 w-5" /></div>
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Bina barcode</div>
                <div className={cn("mt-0.5 text-2xl font-black", missing > 0 && "text-amber-600")}>{missing}</div>
                {missing > 0 ? (
                  <div className="mt-1 flex gap-1.5">
                    <Button size="sm" className="h-7 bg-amber-500 text-white hover:bg-amber-600" onClick={generate}><Wand2 /> Sab ke bana dein</Button>
                    <Button size="sm" variant="outline" className="h-7" onClick={() => setOnlyMissing(!onlyMissing)}>{onlyMissing ? "Sab dikhayein" : "Dekhein"}</Button>
                  </div>
                ) : (
                  <div className="mt-0.5 text-xs text-success">Sab ke barcode hain ✓</div>
                )}
              </div>
            </div>
          </Card>
          <Sum icon={<Tags className="h-5 w-5" />} cls="bg-violet-500/10 text-violet-600" label="Print ke liye chune" value={`${totalLabels} label`} sub={`${items.length} product`} />
        </div>

        {/* ---- toolbar ---- */}
        <Card>
          <div className="flex flex-wrap items-center gap-3 p-3">
            <div className="relative min-w-64 flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input className="h-10 pl-9" placeholder="Naam, brand ya barcode dhoondein…" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <div className="flex overflow-hidden rounded-xl border">
              {TYPES.map((t, i) => (
                <button key={t.v} onClick={() => setType(t.v)}
                  className={cn("flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium transition-colors", i > 0 && "border-l", type === t.v ? "bg-primary text-primary-foreground" : "bg-card hover:bg-accent")}>
                  {t.icon} {t.l}
                </button>
              ))}
            </div>
            <Button variant="outline" className="h-10" disabled={!withCode.length} onClick={() => selectAllVisible(!allVisibleSelected)}>
              {allVisibleSelected ? <><X /> Sab hatayein</> : <><CheckSquare /> Sab chunein ({withCode.length})</>}
            </Button>
          </div>
        </Card>

        {/* ---- label cards ---- */}
        {visible.length === 0 ? (
          <Card>
            <div className="flex flex-col items-center gap-2 px-6 py-16 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-muted"><Barcode className="h-8 w-8 text-muted-foreground" /></div>
              <div className="font-semibold">Koi product nahi mila</div>
            </div>
          </Card>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {visible.map((p) => {
              const checked = sel[p.id] !== undefined;
              const copies = sel[p.id] ?? 1;
              return (
                <div
                  key={p.id}
                  role="button"
                  tabIndex={p.barcode ? 0 : -1}
                  onClick={() => p.barcode && toggle(p)}
                  onKeyDown={(e) => { if ((e.key === "Enter" || e.key === " ") && p.barcode) { e.preventDefault(); toggle(p); } }}
                  className={cn(
                    "group relative flex flex-col overflow-hidden rounded-2xl border bg-card shadow-sm transition-all",
                    p.barcode ? "cursor-pointer hover:-translate-y-0.5 hover:shadow-md" : "opacity-80",
                    checked && "border-primary ring-2 ring-primary/30",
                  )}
                >
                  {/* tick */}
                  <span className={cn("absolute right-3 top-3 flex h-6 w-6 items-center justify-center rounded-md border-2 transition-colors", checked ? "border-primary bg-primary text-white" : "border-muted-foreground/30 bg-card")}>
                    {checked ? <Check className="h-4 w-4" strokeWidth={3} /> : null}
                  </span>

                  <div className="space-y-1 p-4 pr-11">
                    <div className="truncate font-semibold">{p.name}</div>
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                      {p.brand && <span>{p.brand}</span>}
                      <span className="rounded-full bg-muted px-2 py-0.5 font-medium">{typeLabel(p)}{isOil(p) && ` · ${p.packSizeLiters}L`}</span>
                      <span className="font-bold text-foreground">{formatRs(p.salePricePerPack)}</span>
                    </div>
                  </div>

                  {/* sticker preview */}
                  <div className="mx-4 flex min-h-20 items-center justify-center rounded-xl border border-dashed bg-white px-2 py-2">
                    {p.barcode ? (
                      <BarcodeImg value={p.barcode} />
                    ) : (
                      <span className="flex items-center gap-1.5 text-xs font-medium text-amber-700"><Wand2 className="h-4 w-4" /> Barcode nahi: upar "Sab ke bana dein"</span>
                    )}
                  </div>

                  <div className="mt-auto flex items-center justify-between gap-2 p-4 pt-3" onClick={(e) => e.stopPropagation()}>
                    {checked ? (
                      <>
                        <span className="text-xs font-semibold text-muted-foreground">Kitne label?</span>
                        <div className="flex items-center overflow-hidden rounded-lg border">
                          <button type="button" className="h-8 w-8 font-bold hover:bg-accent" onClick={() => setCopies(p.id, copies - 1)}>−</button>
                          <input type="number" min="1" value={copies} onFocus={(e) => e.target.select()} onChange={(e) => setCopies(p.id, Number(e.target.value))}
                            className="h-8 w-12 border-x bg-transparent text-center text-sm font-bold outline-none" />
                          <button type="button" className="h-8 w-8 font-bold hover:bg-accent" onClick={() => setCopies(p.id, copies + 1)}>+</button>
                        </div>
                      </>
                    ) : (
                      <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        {p.barcode ? <><Square className="h-3.5 w-3.5" /> Chunne ke liye click karein</> : "Pehle barcode banayein"}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ---- print bar (stays at the bottom of the page) ---- */}
      <div className="sticky bottom-0 z-10 flex flex-wrap items-center gap-3 border-t bg-card/95 px-6 py-3 shadow-[0_-6px_16px_-8px_rgba(0,0,0,0.15)] backdrop-blur">
        <div className="mr-auto flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-500/10 text-violet-600"><Tags className="h-5 w-5" /></div>
          <div className="text-sm">
            <div><b className="text-lg">{totalLabels}</b> label print honge</div>
            <div className="text-xs text-muted-foreground">{items.length} product chune hue</div>
          </div>
          {items.length > 0 && (
            <button type="button" className="ml-2 rounded-lg px-2 py-1 text-xs text-muted-foreground hover:bg-accent" onClick={() => setSel({})}>
              <X className="mr-0.5 inline h-3.5 w-3.5" /> Saaf karein
            </button>
          )}
        </div>
        <Button variant="outline" size="lg" disabled={!items.length} onClick={() => window.open(`/print/labels?items=${qs()}`, "_blank")}>
          <Eye /> Preview
        </Button>
        <Button size="lg" className="min-w-44 shadow-md" disabled={!items.length || busy} onClick={print}>
          <Printer /> {busy ? "Print ho raha hai…" : "Print Labels"}
        </Button>
      </div>

      <Dialog open={!!nl} onOpenChange={(o) => !o && !nl?.saving && setNl(null)}>
        <DialogContent className="max-h-[94vh] max-w-3xl gap-3 overflow-y-auto">
          <DialogHeader>
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-500/10 text-violet-600"><Tags className="h-5 w-5" /></div>
              <div>
                <DialogTitle>Naya Label (naya product)</DialogTitle>
                <DialogDescription>Product save hote hi us ka barcode ban jayega aur label print ke liye chun liya jayega.</DialogDescription>
              </div>
            </div>
          </DialogHeader>
          {nl && (
            <>
              <ProductFields value={nl.value} onChange={(value) => setNl({ ...nl, value })} />
              <div className="flex flex-wrap items-center gap-4 rounded-xl border border-violet-400/40 bg-violet-500/[0.06] px-4 py-3">
                <label className="flex items-center gap-2 text-sm">
                  <span className="font-semibold">Kitne label?</span>
                  <input type="number" min="1" value={nl.copies} onFocus={(e) => e.target.select()} onChange={(e) => setNl({ ...nl, copies: e.target.value })}
                    className="h-9 w-20 rounded-lg border bg-card text-center font-bold outline-none focus:ring-2 focus:ring-ring" />
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <span className="font-semibold">Stock bhi daalein?</span>
                  <input type="number" min="0" placeholder="0" value={nl.stock} onChange={(e) => setNl({ ...nl, stock: e.target.value })}
                    className="h-9 w-20 rounded-lg border bg-card text-center font-bold outline-none focus:ring-2 focus:ring-ring" />
                  <span className="text-xs text-muted-foreground">{nl.value.type === "OIL" ? "pack" : "pcs"} (optional)</span>
                </label>
                <label className="ml-auto flex cursor-pointer items-center gap-2 text-sm">
                  <input type="checkbox" checked={nl.printNow} onChange={(e) => setNl({ ...nl, printNow: e.target.checked })} />
                  <Printer className="h-4 w-4" /> Save ke baad seedha print
                </label>
              </div>
            </>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setNl(null)} disabled={nl?.saving}>Cancel</Button>
            <Button size="lg" onClick={saveNewLabel} disabled={nl?.saving}>
              <Tags /> {nl?.saving ? "Ban raha hai…" : nl?.printNow ? "Save + Print" : "Save + label chunein"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Sum({ icon, cls, label, value, sub }: { icon: React.ReactNode; cls: string; label: string; value: string; sub?: string }) {
  return (
    <Card>
      <div className="flex items-start gap-4 p-5">
        <div className={cn("flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl", cls)}>{icon}</div>
        <div className="min-w-0">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</div>
          <div className="mt-0.5 truncate text-2xl font-black">{value}</div>
          {sub && <div className="mt-0.5 text-xs text-muted-foreground">{sub}</div>}
        </div>
      </div>
    </Card>
  );
}
