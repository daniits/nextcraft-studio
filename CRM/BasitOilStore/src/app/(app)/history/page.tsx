"use client";
import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Car, Droplets, FileText, Gauge, Phone, Printer, Receipt, Search, Tag, TrendingUp, User, Wallet, Wrench, X } from "lucide-react";
import { DatePicker } from "@/components/date-picker";
import { Plate } from "@/components/service-history";
import { serviceSummary } from "@/lib/service";
import { PageHeader } from "@/components/page-header";
import { InvoiceActions } from "@/components/invoice-actions";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { api, useApi, useDebounced } from "@/lib/api-client";
import { printReceipt, printServiceTag } from "@/lib/print-client";
import { cn, formatNum, formatRs, prettyPhone, splitPhones, toDateInput } from "@/lib/utils";
import type { InvoiceWithItems } from "@/lib/types";
import { PageLoader } from "@/components/page-loader";

type Result = { invoices: InvoiceWithItems[]; summary: { count: number; total: number; paid: number; remaining: number } };

const itemsShort = (inv: InvoiceWithItems) =>
  inv.items.map((i) => `${i.name}${i.unit === "L" ? ` ${formatNum(i.quantity, 2)}L` : i.quantity !== 1 ? ` ×${formatNum(i.quantity)}` : ""}`).join(", ");

const doPrint = async (fn: (id: number) => Promise<{ ok: boolean; error?: string }>, id: number) => {
  const r = await fn(id);
  if (!r.ok) toast.error(r.error ?? "Print failed");
};

export default function HistoryPage() {
  return (
    <Suspense fallback={<PageLoader />}>
      <HistoryInner />
    </Suspense>
  );
}

function HistoryInner() {
  const sp = useSearchParams();
  const [invoiceId, setInvoiceId] = useState(sp.get("invoice"));
  const [f, setF] = useState({ vehicle: "", phone: "", name: "", from: "", to: "", unpaid: false });
  const df = useDebounced(f, 300);
  const qs = new URLSearchParams({ vehicle: df.vehicle, phone: df.phone, name: df.name, from: df.from, to: df.to, ...(df.unpaid ? { unpaid: "1" } : {}) });
  const { data, loading, reload } = useApi<Result>(`/api/invoices?${qs}`);
  const { data: single, reload: reloadSingle } = useApi<InvoiceWithItems>(invoiceId ? `/api/invoices/${invoiceId}` : null);

  const changed = (id: number) => {
    reload();
    if (invoiceId && Number(invoiceId) === id) api(`/api/invoices/${id}`).then(() => reloadSingle(), () => setInvoiceId(null));
  };
  const rows = invoiceId && single ? [single] : data?.invoices ?? [];
  const s = data?.summary;

  const ranges = [
    { k: "all", l: "Sab", from: "", to: "" },
    { k: "today", l: "Aaj", from: ago(0), to: ago(0) },
    { k: "7", l: "7 din", from: ago(6), to: ago(0) },
    { k: "30", l: "30 din", from: ago(29), to: ago(0) },
  ];
  const range = ranges.find((r) => r.from === f.from && r.to === f.to)?.k;
  const filtered = !!(f.vehicle || f.phone || f.name || f.from || f.to || f.unpaid);

  return (
    <div>
      <PageHeader title="Vehicle History" description="Gaadi number, phone, naam ya tareekh se oil change ki history dhoondein" />
      <div className="space-y-5 p-6">
        {/* ---- search ---- */}
        <Card className="overflow-visible">
          <div className="space-y-3 p-4">
            <div className="grid gap-3 md:grid-cols-3">
              <IconInput icon={<Car className="h-4 w-4" />} autoFocus placeholder="Gaadi number (LEA-1234)" className="font-mono uppercase" value={f.vehicle} onChange={(v) => setF({ ...f, vehicle: v })} />
              <IconInput icon={<Phone className="h-4 w-4" />} placeholder="Phone (0300…)" value={f.phone} onChange={(v) => setF({ ...f, phone: v })} />
              <IconInput icon={<User className="h-4 w-4" />} placeholder="Customer ka naam" value={f.name} onChange={(v) => setF({ ...f, name: v })} />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex overflow-hidden rounded-xl border">
                {ranges.map((r, i) => (
                  <button key={r.k} type="button" onClick={() => setF({ ...f, from: r.from, to: r.to })}
                    className={cn("px-3.5 py-2 text-sm font-medium transition-colors", i > 0 && "border-l", range === r.k ? "bg-primary text-primary-foreground" : "bg-card hover:bg-accent")}>
                    {r.l}
                  </button>
                ))}
              </div>
              <DatePicker className="w-56" label="Se" value={f.from} max={f.to || toDateInput()} onChange={(v) => setF({ ...f, from: v })} />
              <DatePicker className="w-56" label="Tak" value={f.to} min={f.from || undefined} max={toDateInput()} onChange={(v) => setF({ ...f, to: v })} />
              <button type="button" onClick={() => setF({ ...f, unpaid: !f.unpaid })}
                className={cn("flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-medium transition-colors", f.unpaid ? "border-destructive/40 bg-destructive/10 text-destructive" : "bg-card hover:bg-accent")}>
                <span className={cn("relative h-5 w-9 rounded-full transition-colors", f.unpaid ? "bg-destructive" : "bg-muted-foreground/30")}>
                  <span className={cn("absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all", f.unpaid ? "left-[18px]" : "left-0.5")} />
                </span>
                Sirf udhaar wale
              </button>
              {filtered && (
                <Button variant="ghost" className="ml-auto" onClick={() => setF({ vehicle: "", phone: "", name: "", from: "", to: "", unpaid: false })}><X /> Saaf karein</Button>
              )}
            </div>
          </div>
        </Card>

        {invoiceId ? (
          <div className="flex items-center gap-3 rounded-xl border border-primary/30 bg-primary/5 px-4 py-2.5 text-sm">
            <Search className="h-4 w-4 text-primary" /> Sirf bill <b className="font-mono">{single?.invoiceNo ?? `#${invoiceId}`}</b> dikh raha hai
            <Button size="sm" variant="outline" className="ml-auto" onClick={() => setInvoiceId(null)}><X /> Sab bills dikhayein</Button>
          </div>
        ) : (
          s && (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Stat icon={<Receipt className="h-5 w-5" />} cls="bg-blue-500/10 text-blue-600" label="Bills" value={String(s.count)} />
              <Stat icon={<TrendingUp className="h-5 w-5" />} cls="bg-violet-500/10 text-violet-600" label="Kul sale" value={formatRs(s.total)} />
              <Stat icon={<Wallet className="h-5 w-5" />} cls="bg-emerald-500/10 text-emerald-600" label="Mil gaye" value={formatRs(s.paid)} valueCls="text-success" />
              <Stat icon={<Wallet className="h-5 w-5" />} cls="bg-rose-500/10 text-rose-600" label="Udhaar baqi" value={formatRs(s.remaining)} valueCls={s.remaining > 0 ? "text-destructive" : ""} />
            </div>
          )
        )}

        {/* ---- bills ---- */}
        {loading && !rows.length ? (
          <PageLoader className="min-h-[30vh] p-0" text="Bills load ho rahe hain" />
        ) : rows.length === 0 ? (
          <Card>
            <div className="flex flex-col items-center gap-2 px-6 py-16 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-muted"><Car className="h-8 w-8 text-muted-foreground" /></div>
              <div className="font-semibold">Koi bill nahi mila</div>
              <div className="text-sm text-muted-foreground">Search ya tareekh badal kar dekhein</div>
            </div>
          </Card>
        ) : (
          <div className="space-y-3">
            {rows.map((inv) => {
              const d = new Date(inv.createdAt);
              const sv = serviceSummary(inv);
              const udhaar = inv.remaining > 0;
              return (
                <div key={inv.id} className={cn("relative flex flex-wrap items-center gap-x-5 gap-y-3 overflow-hidden rounded-2xl border bg-card p-3 pr-4 shadow-sm transition-all hover:shadow-md", invoiceId && "ring-2 ring-primary/30")}>
                  <span className={cn("absolute inset-y-0 left-0 w-1.5", udhaar ? "bg-destructive" : "bg-success")} />

                  {/* date */}
                  <div className="ml-2 flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-xl bg-primary/10 leading-none text-primary">
                    <span className="text-2xl font-black">{d.getDate()}</span>
                    <span className="mt-1 text-[11px] font-semibold uppercase">{MONTHS[d.getMonth()]} {String(d.getFullYear()).slice(2)}</span>
                  </div>

                  {/* gaadi + bill */}
                  <div className="min-w-36 space-y-1.5">
                    {inv.vehicleId ? (
                      <Link href={`/vehicles/${inv.vehicleId}`} className="transition-opacity hover:opacity-75"><Plate number={inv.vehicleNumber} /></Link>
                    ) : (
                      <Plate number={inv.vehicleNumber} />
                    )}
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <span className="font-mono">{inv.invoiceNo}</span>
                      <span>· {d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: true })}</span>
                    </div>
                  </div>

                  {/* customer */}
                  <div className="min-w-40">
                    {inv.customerId ? (
                      <Link href={`/customers/${inv.customerId}`} className="font-semibold hover:text-primary hover:underline">{inv.customerName}</Link>
                    ) : (
                      <span className="font-semibold">{inv.customerName ?? "Walk-in"}</span>
                    )}
                    {inv.customerPhone && <div className="text-xs text-muted-foreground">{splitPhones(inv.customerPhone).filter(Boolean).map((n) => prettyPhone(n)).join(" · ")}</div>}
                    {inv.vehicleModel && <div className="text-xs text-muted-foreground">{inv.vehicleModel}</div>}
                  </div>

                  {/* oil + items */}
                  <div className="min-w-44 flex-1">
                    {sv.oils.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Droplets className="h-4 w-4 text-amber-600" />
                        {sv.oils.map((o, i) => (
                          <span key={i} className="text-sm font-semibold">{o.name} <span className="rounded bg-amber-500/15 px-1.5 text-xs font-bold text-amber-700">{formatNum(o.liters, 2)} L</span></span>
                        ))}
                      </div>
                    )}
                    <div className="mt-0.5 truncate text-xs text-muted-foreground">{sv.oils.length ? sv.others.join(", ") : itemsShort(inv)}</div>
                    {inv.workerName && <div className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground"><Wrench className="h-3 w-3" /> {inv.workerName}</div>}
                  </div>

                  {/* KM */}
                  <div className="min-w-24">
                    <div className="flex items-center gap-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground"><Gauge className="h-3.5 w-3.5" /> KM</div>
                    <div className="text-sm font-semibold">{inv.presentKm != null ? formatNum(inv.presentKm) : "-"}</div>
                    <div className="inline-flex rounded bg-primary/10 px-1.5 text-xs font-semibold text-primary">Agla {inv.nextKm != null ? formatNum(inv.nextKm) : "-"}</div>
                  </div>

                  {/* amount */}
                  <div className="ml-auto text-right">
                    <div className="text-lg font-black">{formatRs(inv.total)}</div>
                    {udhaar ? (
                      <span className="inline-flex rounded-full bg-destructive/10 px-2.5 py-0.5 text-xs font-bold text-destructive">Udhaar {formatRs(inv.remaining)}</span>
                    ) : (
                      <span className="inline-flex rounded-full bg-success/10 px-2.5 py-0.5 text-xs font-bold text-success">✓ Paid</span>
                    )}
                  </div>

                  {/* actions */}
                  <div className="flex gap-0.5 border-l pl-3">
                    <Button size="icon" variant="ghost" title="Receipt print" onClick={() => doPrint(printReceipt, inv.id)}><Printer /></Button>
                    <Button size="icon" variant="ghost" title="Tag print" onClick={() => doPrint(printServiceTag, inv.id)}><Tag /></Button>
                    <Button size="icon" variant="ghost" title="PDF" onClick={() => window.open(`/api/invoices/${inv.id}/pdf`, "_blank")}><FileText /></Button>
                    <InvoiceActions invoice={inv} onChanged={() => changed(inv.id)} />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const ago = (n: number) => toDateInput(new Date(Date.now() - n * 86400000));

function IconInput({ icon, value, onChange, placeholder, className, autoFocus }: { icon: React.ReactNode; value: string; onChange: (v: string) => void; placeholder?: string; className?: string; autoFocus?: boolean }) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">{icon}</span>
      <Input autoFocus={autoFocus} className={cn("h-10 pl-9", className)} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />
      {value && (
        <button type="button" className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:bg-accent" onClick={() => onChange("")}><X className="h-3.5 w-3.5" /></button>
      )}
    </div>
  );
}

function Stat({ icon, cls, label, value, valueCls }: { icon: React.ReactNode; cls: string; label: string; value: string; valueCls?: string }) {
  return (
    <Card>
      <div className="flex items-start gap-4 p-5">
        <div className={cn("flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl", cls)}>{icon}</div>
        <div className="min-w-0">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</div>
          <div className={cn("mt-0.5 truncate text-2xl font-black", valueCls)}>{value}</div>
        </div>
      </div>
    </Card>
  );
}
