"use client";
import { useState } from "react";
import { toast } from "sonner";
import { Pencil, Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, Input, NativeSelect } from "@/components/ui/input";
import { ProductPicker } from "@/components/product-picker";
import { PhoneFields, joinPhones, phoneInputs } from "@/components/phone-fields";
import { notifyStockChanged } from "@/components/sidebar";
import { askConfirm } from "@/components/ui-guard";
import { api, useApi } from "@/lib/api-client";
import { salePricePerUnit, unitLabel } from "@/lib/stock";
import { cn, formatRs, round2, toDateInput } from "@/lib/utils";
import type { InvoiceWithItems, Product, Worker } from "@/lib/types";

type Line = { key: number; id: number | null; productId: number | null; name: string; unit: string; quantity: string; unitPrice: string };
type Form = {
  billDate: string;
  customerName: string;
  phone: string;
  phone2: string;
  vehicleNumber: string;
  vehicleModel: string;
  presentKm: string;
  nextKm: string;
  workerId: string;
  discount: string;
  paid: string;
  dueDate: string;
  note: string;
  lines: Line[];
};

let seq = 1;
const today = () => toDateInput();

/** ✏️ edit + 🗑 delete buttons for one saved bill (Customers, Vehicle History). */
export function InvoiceActions({ invoice, onChanged, size = "icon" }: { invoice: InvoiceWithItems; onChanged: () => void; size?: "icon" | "sm" }) {
  const [form, setForm] = useState<Form | null>(null);
  const [saving, setSaving] = useState(false);
  const { data: workers = [] } = useApi<Worker[]>(form ? "/api/workers" : null);

  const open = () =>
    setForm({
      billDate: toDateInput(new Date(invoice.createdAt)),
      customerName: invoice.customerName ?? "",
      ...(([phone, phone2]) => ({ phone, phone2 }))(phoneInputs(invoice.customerPhone)),
      vehicleNumber: invoice.vehicleNumber ?? "",
      vehicleModel: invoice.vehicleModel ?? "",
      presentKm: invoice.presentKm != null ? String(invoice.presentKm) : "",
      nextKm: invoice.nextKm != null ? String(invoice.nextKm) : "",
      workerId: invoice.workerId ? String(invoice.workerId) : "",
      discount: invoice.discount ? String(invoice.discount) : "",
      paid: String(invoice.paidAmount),
      dueDate: invoice.dueDate ? toDateInput(new Date(invoice.dueDate)) : "",
      note: invoice.note ?? "",
      lines: invoice.items.map((i) => ({
        key: seq++, id: i.id, productId: i.productId, name: i.name, unit: i.unit, quantity: String(i.quantity), unitPrice: String(i.unitPrice),
      })),
    });

  const remove = async () => {
    const ok = await askConfirm(
      `Bill ${invoice.invoiceNo} (${formatRs(invoice.total)}) delete karna hai?\n\nIs ka stock wapas aa jayega${invoice.remaining > 0 ? ` aur ${formatRs(invoice.remaining)} udhaar khata se hat jayega` : ""}.`,
      { okLabel: "Haan, delete", danger: true },
    );
    if (!ok) return;
    try {
      await api(`/api/invoices/${invoice.id}`, { method: "DELETE" });
      toast.success(`${invoice.invoiceNo} delete ho gaya`);
      notifyStockChanged();
      onChanged();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const f = form;
  const set = (patch: Partial<Form>) => setForm((x) => (x ? { ...x, ...patch } : x));
  const setLine = (key: number, patch: Partial<Line>) => setForm((x) => (x ? { ...x, lines: x.lines.map((l) => (l.key === key ? { ...l, ...patch } : l)) } : x));
  const subtotal = f ? round2(f.lines.reduce((s, l) => s + Number(l.quantity || 0) * Number(l.unitPrice || 0), 0)) : 0;
  const total = round2(Math.max(0, subtotal - Number(f?.discount || 0)));
  const remaining = round2(Math.max(0, total - Number(f?.paid || 0)));

  const addProduct = (p: Product) => {
    const name = p.brand && !p.name.toLowerCase().includes(p.brand.toLowerCase()) ? `${p.brand} ${p.name}` : p.name;
    setForm((x) => (x ? { ...x, lines: [...x.lines, { key: seq++, id: null, productId: p.id, name, unit: unitLabel(p), quantity: "1", unitPrice: String(round2(salePricePerUnit(p))) }] } : x));
  };

  const save = async () => {
    if (!f || saving) return;
    if (!f.lines.length) return toast.error("Bill mein kam se kam ek item rakhein");
    for (const l of f.lines) {
      if (!l.name.trim()) return toast.error("Har line ka naam likhein");
      if (!(Number(l.quantity) > 0)) return toast.error(`${l.name}: quantity likhein`);
    }
    if (remaining > 0 && !invoice.customerId) return toast.error("Is bill ke saath customer nahi hai, is liye udhaar nahi reh sakta. Poori payment likhein.");
    setSaving(true);
    try {
      await api(`/api/invoices/${invoice.id}`, {
        method: "PATCH",
        body: {
          items: f.lines.map((l) => ({ id: l.id, productId: l.productId, name: l.name.trim(), quantity: Number(l.quantity), unitPrice: Number(l.unitPrice || 0) })),
          discount: Number(f.discount || 0),
          paidAmount: Number(f.paid || 0),
          billDate: f.billDate || null,
          customerName: f.customerName.trim() || null,
          phone: joinPhones(f.phone, f.phone2) || null,
          vehicleNumber: f.vehicleNumber.trim() || null,
          vehicleModel: f.vehicleModel.trim() || null,
          presentKm: f.presentKm ? Number(f.presentKm) : null,
          nextKm: f.nextKm ? Number(f.nextKm) : null,
          workerId: f.workerId ? Number(f.workerId) : null,
          dueDate: f.dueDate || null,
          note: f.note.trim() || null,
        },
      });
      toast.success(`${invoice.invoiceNo} update ho gaya`);
      setForm(null);
      notifyStockChanged();
      onChanged();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      {size === "icon" ? (
        <>
          <Button size="icon" variant="ghost" title="Bill edit karein" onClick={open}><Pencil /></Button>
          <Button size="icon" variant="ghost" title="Bill delete karein" className="text-destructive hover:text-destructive" onClick={remove}><Trash2 /></Button>
        </>
      ) : (
        <>
          <Button size="sm" variant="ghost" onClick={open}><Pencil /> Edit</Button>
          <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive" onClick={remove}><Trash2 /> Delete</Button>
        </>
      )}

      <Dialog open={!!f} onOpenChange={(o) => !o && !saving && setForm(null)}>
        <DialogContent className="max-h-[92vh] max-w-3xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Bill Edit: {invoice.invoiceNo}</DialogTitle>
            <DialogDescription>Quantity badlenge to stock bhi utna badlega; udhaar badlega to customer khata bhi.</DialogDescription>
          </DialogHeader>
          {f && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 items-start gap-3 md:grid-cols-4">
                <Field label="Bill ki date"><Input type="date" max={today()} value={f.billDate} onChange={(e) => set({ billDate: e.target.value })} /></Field>
                <Field label="Customer naam"><Input value={f.customerName} onChange={(e) => set({ customerName: e.target.value })} /></Field>
                <Field label="Mobile"><PhoneFields phone={f.phone} phone2={f.phone2} onChange={(phone, phone2) => set({ phone, phone2 })} /></Field>
                <Field label="Gaadi number"><Input className="font-mono uppercase" placeholder="LEA-1234" value={f.vehicleNumber} onChange={(e) => set({ vehicleNumber: e.target.value })} /></Field>
                <Field label="Gaadi model"><Input value={f.vehicleModel} onChange={(e) => set({ vehicleModel: e.target.value })} /></Field>
                <Field label="Present KM"><Input type="number" min="0" value={f.presentKm} onChange={(e) => set({ presentKm: e.target.value })} /></Field>
                <Field label="Next KM"><Input type="number" min="0" value={f.nextKm} onChange={(e) => set({ nextKm: e.target.value })} /></Field>
                <Field label="Worker">
                  <NativeSelect value={f.workerId} onChange={(e) => set({ workerId: e.target.value })}>
                    <option value="">-</option>
                    {invoice.workerId && !workers.some((w) => w.id === invoice.workerId) && <option value={invoice.workerId}>{invoice.workerName}</option>}
                    {workers.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                  </NativeSelect>
                </Field>
              </div>

              <div className="rounded-lg border">
                <div className="grid grid-cols-[1fr_90px_110px_100px_36px] gap-2 border-b bg-muted/40 px-3 py-2 text-xs font-semibold text-muted-foreground">
                  <span>Item</span><span>Qty</span><span>Rate (Rs)</span><span className="text-right">Total</span><span />
                </div>
                {f.lines.map((l) => (
                  <div key={l.key} className="grid grid-cols-[1fr_90px_110px_100px_36px] items-center gap-2 border-b px-3 py-1.5 last:border-b-0">
                    {l.productId ? (
                      <div className="text-sm font-medium">{l.name} <span className="text-xs text-muted-foreground">({l.unit})</span></div>
                    ) : (
                      <Input className="h-9" value={l.name} placeholder="Labour / service" onChange={(e) => setLine(l.key, { name: e.target.value })} />
                    )}
                    <Input className="h-9" type="number" min="0" step={l.unit === "L" ? "0.5" : "1"} value={l.quantity} onChange={(e) => setLine(l.key, { quantity: e.target.value })} />
                    <Input className="h-9" type="number" min="0" value={l.unitPrice} onChange={(e) => setLine(l.key, { unitPrice: e.target.value })} />
                    <div className="text-right text-sm font-semibold">{formatRs(Number(l.quantity || 0) * Number(l.unitPrice || 0))}</div>
                    <Button size="icon" variant="ghost" className="h-9 w-9 text-destructive" title="Line hatayein" onClick={() => set({ lines: f.lines.filter((x) => x.key !== l.key) })}><X /></Button>
                  </div>
                ))}
                <div className="flex flex-wrap gap-2 p-3">
                  <ProductPicker className="min-w-64 flex-1" placeholder="Product add karein…" onPick={addProduct} />
                  <Button variant="outline" onClick={() => set({ lines: [...f.lines, { key: seq++, id: null, productId: null, name: "Labour Charges", unit: "pcs", quantity: "1", unitPrice: "" }] })}>
                    <Plus /> Labour / Service
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                <Field label="Discount"><Input type="number" min="0" value={f.discount} onChange={(e) => set({ discount: e.target.value })} /></Field>
                <Field label="Paid Amount">
                  <div className="flex gap-1">
                    <Input type="number" min="0" value={f.paid} onChange={(e) => set({ paid: e.target.value })} />
                    <Button variant="outline" className="px-2" onClick={() => set({ paid: String(total) })}>Full</Button>
                  </div>
                </Field>
                <Field label="Udhaar wapsi date">
                  <Input type="date" disabled={remaining <= 0} value={remaining > 0 ? f.dueDate : ""} onChange={(e) => set({ dueDate: e.target.value })} />
                </Field>
                <Field label="Note"><Input value={f.note} onChange={(e) => set({ note: e.target.value })} /></Field>
              </div>

              <div className="flex flex-wrap justify-end gap-6 rounded-lg bg-muted/60 px-4 py-3 text-sm">
                <span>Subtotal <b>{formatRs(subtotal)}</b></span>
                <span>Total <b className="text-base">{formatRs(total)}</b></span>
                <span className={cn(remaining > 0 ? "font-bold text-destructive" : "text-success")}>Udhaar {formatRs(remaining)}</span>
                {round2(remaining - invoice.remaining) !== 0 && invoice.customerId && (
                  <span className="text-muted-foreground">Khata mein {remaining > invoice.remaining ? "+" : "−"}{formatRs(Math.abs(remaining - invoice.remaining))}</span>
                )}
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setForm(null)} disabled={saving}>Cancel</Button>
            <Button onClick={save} disabled={saving}>{saving ? "Saving…" : "Save Changes"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
