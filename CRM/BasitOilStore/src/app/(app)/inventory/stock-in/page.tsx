"use client";
import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Droplets, Filter, Package, PackagePlus, Plus, ScanBarcode, Trash2, Truck } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { DatePicker } from "@/components/date-picker";
import { Field, Input, NativeSelect } from "@/components/ui/input";
import { ProductPicker, type ProductPickerHandle } from "@/components/product-picker";
import { useBarcodeScanner } from "@/lib/use-barcode-scanner";
import { ProductFields, emptyProduct, type ProductFormValue } from "@/components/product-fields";
import { notifyStockChanged } from "@/components/sidebar";
import { api, useApi } from "@/lib/api-client";
import { stockDisplay } from "@/lib/stock";
import { cn, formatRs, prettyPhone, round2, toDateInput } from "@/lib/utils";
import { useSessionState } from "@/lib/use-session-state";
import type { Product, Supplier } from "@/lib/types";

interface Row {
  key: number;
  productId?: number;
  current?: string; // stock display of existing product
  value: ProductFormValue;
  quantity: string;
}

// unique across restored (sessionStorage) rows too
let keySeq = Date.now();

export default function StockInPage() {
  const { data: suppliers = [], reload: reloadSuppliers } = useApi<Supplier[]>("/api/suppliers");
  // form survives switching to another page (sessionStorage)
  const [supplierId, setSupplierId] = useSessionState<string>("stockin.supplierId", "");
  const [newSupplier, setNewSupplier] = useSessionState("stockin.newSupplier", { name: "", contactPerson: "", phone: "" });
  const [billNo, setBillNo] = useSessionState("stockin.billNo", "");
  const [date, setDate] = useState(toDateInput());
  const [paid, setPaid] = useSessionState("stockin.paid", "");
  const [note, setNote] = useSessionState("stockin.note", "");
  const [rows, setRows] = useSessionState<Row[]>("stockin.rows", []);
  const [saving, setSaving] = useState(false);
  const picker = useRef<ProductPickerHandle>(null);
  // barcode scanned with the cursor anywhere on the page (qty, price, note…) → same as scanning into the search box
  useBarcodeScanner((code) => void picker.current?.scan(code));

  const total = useMemo(
    () => round2(rows.reduce((s, r) => s + Number(r.quantity || 0) * Number(r.value.purchasePricePerPack || 0), 0)),
    [rows],
  );
  const remaining = round2(total - Number(paid || 0));
  /** Without a supplier the stock is simply added — no payment / khata. */
  const hasSupplier = !!supplierId && (supplierId !== "new" || !!newSupplier.name.trim());
  const supplier = suppliers.find((s) => String(s.id) === supplierId);

  const addExisting = (p: Product) => {
    const existing = rows.find((r) => r.productId === p.id);
    if (existing) {
      setRows(rows.map((r) => (r === existing ? { ...r, quantity: String(Number(r.quantity || 0) + 1) } : r)));
      return;
    }
    setRows([
      ...rows,
      {
        key: keySeq++,
        productId: p.id,
        current: stockDisplay(p),
        quantity: "1",
        value: {
          name: p.name, type: p.type as ProductFormValue["type"], subType: p.subType ?? "", brand: p.brand ?? "", barcode: p.barcode ?? "",
          packSizeLiters: String(p.packSizeLiters ?? ""), purchasePricePerPack: String(p.purchasePricePerPack), salePricePerPack: String(p.salePricePerPack),
          minPacks: String(p.minPacks),
        },
      },
    ]);
  };

  const addNew = (barcode = "") => {
    setRows([...rows, { key: keySeq++, quantity: "1", value: { ...emptyProduct(), barcode } }]);
    if (barcode) toast.info(`New barcode ${barcode} — fill in product details`);
  };

  const update = (key: number, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const save = async () => {
    if (!rows.length) return toast.error("Add at least one item");
    // No supplier is fine: stock is added, just no khata entry (no popup).
    if (supplierId === "new" && !newSupplier.name.trim()) return toast.error("New supplier ka naam likhein, ya '— No supplier —' chunein");
    setSaving(true);
    try {
      const res = await api<{ totalBill: number; remaining: number }>("/api/stock/in", {
        body: {
          supplierId: supplierId && supplierId !== "new" ? Number(supplierId) : null,
          newSupplier: supplierId === "new" && newSupplier.name ? newSupplier : null,
          billNo, date, paidAmount: hasSupplier ? Number(paid || 0) : 0, note,
          items: rows.map((r) => ({
            productId: r.productId ?? null,
            name: r.value.name,
            type: r.value.type,
            subType: r.value.subType || null,
            brand: r.value.brand || null,
            barcode: r.value.barcode || null,
            packSizeLiters: r.value.type === "OIL" ? Number(r.value.packSizeLiters) : null,
            quantity: Number(r.quantity),
            purchasePricePerPack: Number(r.value.purchasePricePerPack || 0),
            salePricePerPack: Number(r.value.salePricePerPack || 0),
          })),
        },
      });
      toast.success(
        hasSupplier
          ? `Stock added. Bill ${formatRs(res.totalBill)}, remaining ${formatRs(res.remaining)}`
          : `Stock added (${rows.length} item${rows.length > 1 ? "s" : ""}, value ${formatRs(res.totalBill)})`,
      );
      setRows([]); setBillNo(""); setPaid(""); setNote("");
      if (supplierId === "new") { setNewSupplier({ name: "", contactPerson: "", phone: "" }); setSupplierId(""); reloadSuppliers(); }
      notifyStockChanged();
      picker.current?.focus();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader title="Stock In (Maal aaya)" description="Barcode scan karein ya product dhoondein. Naya barcode ho to naya product ban jata hai." />
      <div className="grid gap-5 p-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-4">
          {/* ---- search ---- */}
          <Card>
            <div className="flex items-center gap-3 px-5 pb-1 pt-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600"><ScanBarcode className="h-5 w-5" /></div>
              <div>
                <div className="font-bold">Maal add karein</div>
                <div className="text-xs text-muted-foreground">Cursor kahin bhi ho, scanner se scan karein</div>
              </div>
              {rows.length > 0 && <span className="ml-auto rounded-full bg-primary px-2.5 py-0.5 text-xs font-bold text-primary-foreground">{rows.length} item</span>}
            </div>
            <CardContent className="flex gap-2 pt-3">
              <ProductPicker ref={picker} autoFocus className="flex-1" onPick={addExisting} onUnknownBarcode={addNew} placeholder="Barcode scan karein ya product dhoondein… (Enter)" />
              <Button variant="outline" size="lg" className="h-11" onClick={() => addNew()}><Plus /> Naya product</Button>
            </CardContent>
          </Card>

          {rows.length === 0 && (
            <div className="flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed bg-muted/20 px-6 py-16 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600"><PackagePlus className="h-8 w-8" /></div>
              <div className="text-base font-semibold">Abhi koi maal nahi</div>
              <div className="text-sm text-muted-foreground">Product ka barcode scan karein, ya <b>Naya product</b> dabayein</div>
              <div className="flex flex-wrap justify-center gap-2 text-xs text-muted-foreground">
                <span className="rounded-full border bg-card px-2.5 py-1">📦 Purana product: stock barhega</span>
                <span className="rounded-full border bg-card px-2.5 py-1">✨ Naya barcode: naya product</span>
              </div>
            </div>
          )}

          {rows.map((r, i) => {
            const oil = r.value.type === "OIL";
            const qty = Number(r.quantity || 0);
            const lineTotal = qty * Number(r.value.purchasePricePerPack || 0);
            const kind = r.value.type === "OIL"
              ? { cls: "bg-amber-500/15 text-amber-600", icon: <Droplets className="h-5 w-5" /> }
              : r.value.type === "FILTER"
                ? { cls: "bg-blue-500/10 text-blue-600", icon: <Filter className="h-5 w-5" /> }
                : { cls: "bg-violet-500/10 text-violet-600", icon: <Package className="h-5 w-5" /> };
            return (
              <Card key={r.key} className={cn("overflow-hidden", !r.productId && "border-amber-400/60")}>
                <div className="flex items-center gap-3 border-b bg-muted/30 px-4 py-2.5">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-foreground/80 text-[11px] font-bold text-background">{i + 1}</span>
                  <div className={cn("flex h-9 w-9 items-center justify-center rounded-lg", kind.cls)}>{kind.icon}</div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold">{r.value.name || <span className="text-muted-foreground">Naya product (detail likhein)</span>}</div>
                    <div className="text-xs">
                      {r.productId ? (
                        <span className="rounded-full bg-success/10 px-2 py-0.5 font-semibold text-success">Purana · abhi {r.current}</span>
                      ) : (
                        <span className="rounded-full bg-amber-500/15 px-2 py-0.5 font-semibold text-amber-700">✨ Naya product</span>
                      )}
                    </div>
                  </div>
                  <Button size="icon" variant="ghost" className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive" title="Hatayein" onClick={() => setRows(rows.filter((x) => x.key !== r.key))}><Trash2 /></Button>
                </div>
                <CardContent className="space-y-3 pt-4">
                  <ProductFields compact value={r.value} disabledIdentity={!!r.productId} onChange={(value) => update(r.key, { value })} />
                  {!r.productId && (
                    <Field label="Barcode (khali = app khud banayegi)">
                      <Input data-scan-target className="font-mono" value={r.value.barcode} placeholder="auto-generate" onChange={(e) => update(r.key, { value: { ...r.value, barcode: e.target.value } })} />
                    </Field>
                  )}
                </CardContent>
                <div className="flex flex-wrap items-center gap-4 border-t bg-emerald-500/[0.05] px-4 py-3">
                  <span className="text-sm font-semibold text-emerald-700">Kitne {oil ? "pack" : "pieces"} aaye?</span>
                  <div className="flex items-center overflow-hidden rounded-lg border bg-card">
                    <button type="button" className="flex h-9 w-9 items-center justify-center font-bold hover:bg-accent" onClick={() => update(r.key, { quantity: String(Math.max(1, qty - 1)) })}>−</button>
                    <input type="number" min="1" step="1" value={r.quantity} onFocus={(e) => e.target.select()} onChange={(e) => update(r.key, { quantity: e.target.value })}
                      className="h-9 w-16 border-x bg-transparent text-center text-lg font-black outline-none" />
                    <button type="button" className="flex h-9 w-9 items-center justify-center font-bold hover:bg-accent" onClick={() => update(r.key, { quantity: String(qty + 1) })}>+</button>
                  </div>
                  {oil && r.value.packSizeLiters && <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-700">= {round2(qty * Number(r.value.packSizeLiters))} liters</span>}
                  <div className="ml-auto text-right">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Line total</div>
                    <div className="text-lg font-black">{formatRs(lineTotal)}</div>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>

        <div className="space-y-4">
          {/* ---- supplier ---- */}
          <Card>
            <div className="flex items-center gap-3 px-5 pb-1 pt-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600"><Truck className="h-5 w-5" /></div>
              <div className="font-bold">Supplier</div>
            </div>
            <CardContent className="space-y-3 pt-3">
              <NativeSelect className="h-10" value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
                <option value="">Koi supplier nahi (sirf stock add karein)</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}{s.balance ? ` (baqi ${formatRs(s.balance)})` : ""}</option>
                ))}
                <option value="new">+ Naya supplier…</option>
              </NativeSelect>
              {supplierId === "new" && (
                <div className="space-y-2 rounded-lg border border-dashed p-2.5">
                  <Input placeholder="Supplier / company ka naam *" value={newSupplier.name} onChange={(e) => setNewSupplier({ ...newSupplier, name: e.target.value })} />
                  <Input placeholder="Banday ka naam" value={newSupplier.contactPerson} onChange={(e) => setNewSupplier({ ...newSupplier, contactPerson: e.target.value })} />
                  <Input placeholder="Phone" value={newSupplier.phone} onChange={(e) => setNewSupplier({ ...newSupplier, phone: e.target.value })} />
                </div>
              )}
              {supplier && (
                <div className="flex items-center gap-3 rounded-lg bg-muted/60 px-3 py-2 text-xs">
                  <div className="min-w-0 flex-1">
                    {supplier.contactPerson && <div className="font-medium">{supplier.contactPerson}</div>}
                    {supplier.phone && <div className="text-muted-foreground">{prettyPhone(supplier.phone)}</div>}
                  </div>
                  <div className="text-right">
                    <div className="text-muted-foreground">Pehle ka baqi</div>
                    <b className={supplier.balance > 0 ? "text-destructive" : "text-success"}>{formatRs(supplier.balance)}</b>
                  </div>
                </div>
              )}
              <div className="grid grid-cols-2 gap-2">
                <Field label="Bill No."><Input value={billNo} placeholder="optional" onChange={(e) => setBillNo(e.target.value)} /></Field>
                <Field label="Tareekh"><DatePicker align="right" value={date} max={toDateInput()} onChange={setDate} /></Field>
              </div>
              <Field label="Note"><Input value={note} placeholder="optional" onChange={(e) => setNote(e.target.value)} /></Field>
            </CardContent>
          </Card>

          {/* ---- summary ---- */}
          <Card className="sticky top-4 overflow-hidden">
            <div className="relative overflow-hidden bg-gradient-to-br from-emerald-600 to-teal-500 px-5 py-4 text-white">
              <div className="pointer-events-none absolute -right-8 -top-10 h-28 w-28 rounded-full bg-white/15" />
              <div className="relative flex items-end justify-between">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-widest opacity-90">{hasSupplier ? "Total Bill" : "Stock ki qeemat"}</div>
                  <div className="text-xs opacity-90">{rows.length} item</div>
                </div>
                <div className="text-3xl font-black tracking-tight">{formatRs(total)}</div>
              </div>
            </div>
            <CardContent className="space-y-3 pt-4">
              {hasSupplier ? (
                <>
                  <Field label="Abhi kitne diye?">
                    <div className="flex gap-2">
                      <Input type="number" min="0" placeholder="0" value={paid} onChange={(e) => setPaid(e.target.value)} className="h-11 min-w-0 flex-1 text-lg font-semibold" />
                      <div className="flex shrink-0 overflow-hidden rounded-lg border">
                        <button type="button" className={cn("px-3 text-sm font-semibold", Number(paid) === total && total > 0 ? "bg-success text-white" : "bg-card hover:bg-accent")} onClick={() => setPaid(String(total))}>Full</button>
                        <button type="button" className={cn("border-l px-3 text-sm font-semibold", !Number(paid) ? "bg-destructive text-white" : "bg-card hover:bg-accent")} onClick={() => setPaid("")}>Udhaar</button>
                      </div>
                    </div>
                  </Field>
                  <div className={cn("flex items-center justify-between rounded-lg px-3 py-2 text-sm", remaining > 0 ? "bg-destructive/10 font-bold text-destructive" : "bg-success/10 font-semibold text-success")}>
                    <span>{remaining > 0 ? "Supplier khate mein jayega" : "✓ Poora ada"}</span>
                    <span>{formatRs(remaining)}</span>
                  </div>
                </>
              ) : (
                <p className="rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
                  Bina supplier ke sirf products aur stock add honge, supplier khata entry nahi banegi.
                </p>
              )}
              {rows.some((r) => r.value.type === "OIL" && !r.value.packSizeLiters) && (
                <p className="text-xs text-destructive">Oil ke saath pack size likhein.</p>
              )}
              <Button size="xl" variant="success" className="w-full shadow-md" onClick={save} disabled={saving || !rows.length}>
                <PackagePlus /> {saving ? "Saving…" : hasSupplier ? "Purchase save karein" : "Stock add karein"}
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
