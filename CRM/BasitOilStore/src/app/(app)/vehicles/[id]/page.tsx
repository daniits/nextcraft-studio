"use client";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, Calendar, Car, Check, Droplets, FileDown, FileText, Filter, Gauge, Pencil, Phone, Printer, Tag, Trash2, User, Wrench } from "lucide-react";
import { InvoiceActions } from "@/components/invoice-actions";
import { deleteVehicle, useVehicleEdit } from "@/components/vehicle-edit";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useApi } from "@/lib/api-client";
import { buildVehicleHistoryPdf } from "@/lib/pdf";
import { printReceipt, printServiceTag } from "@/lib/print-client";
import { serviceSummary } from "@/lib/service";
import { cn, formatDate, formatNum, formatRs, prettyPhone } from "@/lib/utils";
import type { Customer, InvoiceWithItems, Settings, Vehicle } from "@/lib/types";
import { PageLoader } from "@/components/page-loader";

type VehicleDetail = Vehicle & { customer: Customer | null; invoices: InvoiceWithItems[] };

const doPrint = async (fn: (id: number) => Promise<{ ok: boolean; error?: string }>, id: number) => {
  const r = await fn(id);
  if (r.ok) toast.success("Sent to printer");
  else toast.error(r.error ?? "Print failed");
};

const time = (d: string) => new Date(d).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: true });

export default function VehiclePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { data: v, reload } = useApi<VehicleDetail>(`/api/vehicles/${id}`);
  const { data: settings } = useApi<Settings>("/api/settings");
  const vehicleEditor = useVehicleEdit(() => reload());

  if (!v) return <PageLoader text="Gaadi ki history load ho rahi hai" />;

  const totalLiters = v.invoices.reduce((s, inv) => s + serviceSummary(inv).totalLiters, 0);

  const removeVehicle = async () => {
    if (await deleteVehicle(v, v.invoices.length)) router.push("/history");
  };

  const exportPdf = () => {
    const doc = buildVehicleHistoryPdf(v, {
      shopName: settings?.shopName || "BASIT OIL STORE",
      shopTagline: settings?.shopTagline,
      shopAddress: settings?.shopAddress,
      shopPhone: settings?.shopPhone,
    });
    doc.save(`${v.number}-history.pdf`);
  };

  const last = v.invoices[0];
  const owner = v.customer;
  const overdue = v.nextServiceDate && new Date(v.nextServiceDate).getTime() < Date.now();

  return (
    <div>
      <PageHeader
        title="Gaadi ki History"
        description={<Link href="/history" className="inline-flex items-center gap-1 hover:underline"><ArrowLeft className="h-3 w-3" /> Sab gaadiyan / bills</Link>}
        actions={
          <>
            <Button variant="outline" onClick={() => vehicleEditor.open(v)}><Pencil /> Edit Gaadi</Button>
            <Button variant="outline" className="text-destructive hover:text-destructive" onClick={removeVehicle}><Trash2 /> Delete</Button>
            <Button onClick={exportPdf}><FileDown /> History PDF</Button>
          </>
        }
      />
      <div className="mx-auto max-w-6xl space-y-5 p-6">
        {/* ---- hero ---------------------------------------------------------- */}
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-primary via-primary to-blue-500 p-6 text-primary-foreground shadow-lg">
          <div className="pointer-events-none absolute -right-12 -top-16 h-56 w-56 rounded-full bg-white/10" />
          <div className="pointer-events-none absolute -bottom-20 right-48 h-44 w-44 rounded-full bg-white/5" />
          <div className="relative flex flex-wrap items-center gap-6">
            <div className="rounded-xl border-[3px] border-black/80 bg-white px-5 py-2.5 font-mono text-3xl font-black tracking-[0.2em] text-black shadow-lg">
              {v.number}
            </div>
            <div className="min-w-48 flex-1">
              <div className="flex items-center gap-2 text-xl font-bold"><Car className="h-5 w-5 opacity-80" /> {v.model || "Model nahi likha"}</div>
              {owner ? (
                <Link href={`/customers/${owner.id}`} className="mt-1 block w-fit rounded-lg bg-white/10 px-3 py-1.5 text-sm transition-colors hover:bg-white/20">
                  <span className="flex items-center gap-1.5 font-semibold"><User className="h-4 w-4" /> {owner.name}</span>
                  {(owner.phone || owner.phone2) && (
                    <span className="mt-0.5 flex items-center gap-1.5 text-xs opacity-90"><Phone className="h-3 w-3" /> {[owner.phone, owner.phone2].filter(Boolean).map((n) => prettyPhone(n)).join(" · ")}</span>
                  )}
                </Link>
              ) : (
                <div className="mt-1 text-sm opacity-80">Malik ka naam nahi</div>
              )}
            </div>
            {owner && owner.balance > 0 && (
              <Link href={`/khata/${owner.id}`} className="rounded-xl bg-white px-4 py-2.5 text-right shadow-md transition-transform hover:-translate-y-0.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Udhaar baqi</div>
                <div className="text-xl font-black text-destructive">{formatRs(owner.balance)}</div>
              </Link>
            )}
          </div>
        </div>

        {/* ---- numbers ------------------------------------------------------- */}
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Stat icon={<Calendar className="h-5 w-5" />} cls="bg-blue-500/10 text-blue-600" label="Visits" value={String(v.invoices.length)} sub={last ? `Pehli: ${formatDate(v.invoices[v.invoices.length - 1].createdAt)}` : undefined} />
          <Stat icon={<Droplets className="h-5 w-5" />} cls="bg-amber-500/15 text-amber-600" label="Kul oil lagaya" value={`${formatNum(totalLiters, 1)} L`} />
          <Stat icon={<Gauge className="h-5 w-5" />} cls="bg-violet-500/10 text-violet-600" label="Pichli service" value={formatDate(v.lastServiceDate)} sub={v.lastKm != null ? `${formatNum(v.lastKm)} KM par` : undefined} />
          <Card className={cn("overflow-hidden", overdue ? "border-destructive/40" : "border-primary/30")}>
            <div className={cn("flex items-start gap-4 p-5", overdue ? "tint-destructive" : "tint-primary")}>
              <div className={cn("flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl", overdue ? "bg-destructive text-white" : "bg-primary text-primary-foreground")}><Wrench className="h-5 w-5" /></div>
              <div className="min-w-0">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Agla oil change</div>
                <div className={cn("mt-0.5 text-2xl font-black", overdue ? "text-destructive" : "text-primary")}>{v.nextKm != null ? `${formatNum(v.nextKm)} KM` : "—"}</div>
                <div className={cn("text-xs", overdue ? "font-semibold text-destructive" : "text-muted-foreground")}>
                  {v.nextServiceDate ? `${overdue ? "Late! " : ""}${formatDate(v.nextServiceDate)} tak` : ""}
                </div>
              </div>
            </div>
          </Card>
        </div>

        {/* ---- visits timeline ----------------------------------------------- */}
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-muted-foreground"><Droplets className="h-4 w-4" /> Oil change history</h2>
          <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs text-muted-foreground">Naya upar</span>
        </div>
        {v.invoices.length === 0 && (
          <Card>
            <div className="flex flex-col items-center gap-2 px-6 py-14 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-muted"><Droplets className="h-8 w-8 text-muted-foreground" /></div>
              <div className="font-semibold">Abhi koi visit nahi</div>
            </div>
          </Card>
        )}

        <div className="relative space-y-5 pl-8">
          {v.invoices.length > 1 && <span className="absolute bottom-6 left-[11px] top-6 w-0.5 bg-gradient-to-b from-primary/50 to-muted" />}
          {v.invoices.map((inv, idx) => {
            const sv = serviceSummary(inv);
            const extras = inv.items.filter((i) => i.productType !== "OIL" && i.productType !== "SERVICE");
            const udhaar = inv.remaining > 0;
            const filters = ([["oil", "Oil Filter"], ["air", "Air Filter"], ["ac", "AC Filter"]] as const).filter(([k]) => sv.filters[k]);
            return (
              <div key={inv.id} className="relative">
                <span className={cn("absolute -left-8 top-5 flex h-6 w-6 items-center justify-center rounded-full border-4 border-background", idx === 0 ? "bg-primary" : "bg-muted-foreground/40")} />
                <Card className={cn("overflow-hidden", idx === 0 && "border-primary/40 shadow-md")}>
                  {/* header */}
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b bg-muted/30 px-5 py-3">
                    <div className="font-bold">{formatDate(inv.createdAt)}</div>
                    <div className="text-xs text-muted-foreground">{time(inv.createdAt)}</div>
                    <span className="rounded-md border bg-card px-2 py-0.5 font-mono text-xs">{inv.invoiceNo}</span>
                    {idx === 0 && <span className="rounded-full bg-success px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">Latest</span>}
                    {inv.workerName && <span className="inline-flex items-center gap-1 text-xs text-muted-foreground"><Wrench className="h-3.5 w-3.5" /> {inv.workerName}</span>}
                    <div className="ml-auto flex flex-wrap items-center gap-0.5">
                      <Button size="sm" variant="ghost" onClick={() => doPrint(printReceipt, inv.id)}><Printer /> Receipt</Button>
                      <Button size="sm" variant="ghost" onClick={() => doPrint(printServiceTag, inv.id)}><Tag /> Tag</Button>
                      <Button size="sm" variant="ghost" onClick={() => window.open(`/api/invoices/${inv.id}/pdf`, "_blank")}><FileText /> PDF</Button>
                      <InvoiceActions invoice={inv} onChanged={reload} size="sm" />
                    </div>
                  </div>

                  {/* body */}
                  <div className="grid gap-4 p-5 md:grid-cols-[1.5fr_1fr_1fr]">
                    <div className="flex items-start gap-3 rounded-xl bg-gradient-to-br from-amber-50 to-orange-50 p-4 ring-1 ring-amber-200">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white shadow-sm"><Droplets className="h-5 w-5" /></div>
                      <div className="min-w-0 flex-1">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-amber-700">Engine oil</div>
                        {sv.oils.length ? (
                          <div className="mt-1 space-y-1.5">
                            {sv.oils.map((o, i) => (
                              <div key={i} className="flex items-center justify-between gap-2">
                                <span className="truncate font-bold">{o.name}</span>
                                <span className="shrink-0 rounded-lg bg-amber-500 px-2.5 py-0.5 text-base font-black text-white">{formatNum(o.liters, 2)} L</span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="mt-1 text-sm text-muted-foreground">Is visit mein oil nahi</div>
                        )}
                        {extras.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1">
                            {extras.map((it) => (
                              <span key={it.id} className="rounded-full bg-white px-2 py-0.5 text-[11px] font-medium ring-1 ring-amber-200">{it.name}{it.quantity !== 1 ? ` ×${formatNum(it.quantity)}` : ""}</span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="rounded-xl border p-4">
                      <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground"><Gauge className="h-4 w-4" /> KM</div>
                      <div className="mt-1 flex items-baseline gap-2">
                        <span className="text-xl font-black">{inv.presentKm != null ? formatNum(inv.presentKm) : "—"}</span>
                        <span className="text-xs text-muted-foreground">par aayi</span>
                      </div>
                      <div className="mt-2 inline-flex items-center gap-1 rounded-lg bg-primary/10 px-2.5 py-1 text-sm font-bold text-primary">
                        <ArrowRight className="h-3.5 w-3.5" /> Agla {inv.nextKm != null ? `${formatNum(inv.nextKm)} KM` : "—"}
                      </div>
                    </div>

                    <div className="rounded-xl border p-4">
                      <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground"><Filter className="h-4 w-4" /> Filters badle</div>
                      {filters.length ? (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {filters.map(([k, l]) => (
                            <span key={k} className="inline-flex items-center gap-1 rounded-full bg-success/10 px-2.5 py-1 text-xs font-bold text-success"><Check className="h-3.5 w-3.5" strokeWidth={3} /> {l}</span>
                          ))}
                        </div>
                      ) : (
                        <div className="mt-2 text-sm text-muted-foreground">Koi filter nahi badla</div>
                      )}
                      {sv.labour > 0 && <div className="mt-2 text-xs text-muted-foreground">Labour {formatRs(sv.labour)}</div>}
                    </div>
                  </div>

                  {/* totals */}
                  <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t bg-muted/20 px-5 py-3 text-sm">
                    {sv.oils.length > 0 && (
                      <span className="text-xs text-muted-foreground">
                        Oil: {inv.items.filter((i) => i.productType === "OIL").map((i) => `${formatNum(i.quantity, 2)} L × ${formatRs(i.unitPrice)}`).join(" + ")}
                      </span>
                    )}
                    <div className="ml-auto flex flex-wrap items-center gap-4">
                      {inv.discount > 0 && <span className="text-muted-foreground">Discount {formatRs(inv.discount)}</span>}
                      <span>Total <b className="text-lg">{formatRs(inv.total)}</b></span>
                      <span className="text-muted-foreground">Diye {formatRs(inv.paidAmount)}</span>
                      {udhaar ? (
                        <span className="rounded-full bg-destructive px-3 py-1 text-xs font-bold text-white">Udhaar {formatRs(inv.remaining)}{inv.dueDate ? ` · ${formatDate(inv.dueDate)} tak` : ""}</span>
                      ) : (
                        <span className="rounded-full bg-success px-3 py-1 text-xs font-bold text-white">✓ Paid</span>
                      )}
                    </div>
                  </div>
                </Card>
              </div>
            );
          })}
        </div>
      </div>
      {vehicleEditor.dialog}
    </div>
  );
}

function Stat({ icon, cls, label, value, sub }: { icon: React.ReactNode; cls: string; label: string; value: string; sub?: string }) {
  return (
    <Card>
      <div className="flex items-start gap-4 p-5">
        <div className={cn("flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl", cls)}>{icon}</div>
        <div className="min-w-0">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</div>
          <div className="mt-0.5 truncate text-2xl font-black">{value}</div>
          {sub && <div className="mt-0.5 truncate text-xs text-muted-foreground">{sub}</div>}
        </div>
      </div>
    </Card>
  );
}
