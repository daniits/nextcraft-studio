"use client";
import Link from "next/link";
import { Check, Droplets, Gauge, Wrench } from "lucide-react";
import { Card, Empty } from "./ui/card";
import { serviceSummary } from "@/lib/service";
import { cn, formatDate, formatNum, formatRs } from "@/lib/utils";
import type { InvoiceWithItems } from "@/lib/types";

/** Number-plate look for a vehicle number. */
export function Plate({ number, className }: { number?: string | null; className?: string }) {
  if (!number) return <span className="text-muted-foreground">-</span>;
  return (
    <span className={cn("inline-block rounded-md border-2 border-foreground/70 bg-white px-2 py-0.5 font-mono text-sm font-bold tracking-wider text-black shadow-sm", className)}>
      {number}
    </span>
  );
}

/** Filters changed on this visit (only the ticked ones). */
function FilterPills({ f }: { f: { oil: boolean; air: boolean; ac: boolean } }) {
  const done = ([["oil", "Oil"], ["air", "Air"], ["ac", "AC"]] as const).filter(([k]) => f[k]);
  if (!done.length) return <span className="text-xs text-muted-foreground">Koi filter nahi</span>;
  return (
    <div className="flex flex-wrap gap-1">
      {done.map(([k, l]) => (
        <span key={k} className="inline-flex items-center gap-0.5 rounded-full border border-success/40 bg-success/10 px-2 py-0.5 text-[11px] font-semibold text-success">
          <Check className="h-3 w-3" strokeWidth={3} /> {l}
        </span>
      ))}
    </div>
  );
}

/** Big "last time" card: which oil, how many liters, filters, KM. */
export function LastServiceCard({ invoice }: { invoice?: InvoiceWithItems }) {
  if (!invoice) return null;
  const s = serviceSummary(invoice);
  return (
    <Card className="overflow-hidden border-primary/30">
      <div className="flex items-center gap-2 border-b bg-primary px-5 py-2 text-primary-foreground">
        <Droplets className="h-4 w-4" />
        <span className="text-sm font-semibold uppercase tracking-wider">Last Service</span>
        <span className="ml-auto text-sm opacity-90">{formatDate(invoice.createdAt)}</span>
      </div>
      <div className="grid divide-y text-sm md:grid-cols-[auto_1.6fr_1fr_1fr] md:divide-x md:divide-y-0">
        <div className="flex flex-col justify-center gap-1.5 px-5 py-4">
          <div className="text-xs text-muted-foreground">Gaadi</div>
          <Plate number={invoice.vehicleNumber} className="text-base" />
          {invoice.vehicleModel && <div className="text-xs text-muted-foreground">{invoice.vehicleModel}</div>}
        </div>
        <div className="px-5 py-4">
          <div className="mb-1 flex items-center gap-1 text-xs text-muted-foreground"><Droplets className="h-3.5 w-3.5" /> Engine Oil</div>
          {s.oils.length ? (
            s.oils.map((o, i) => (
              <div key={i} className="flex items-center gap-2">
                <span className="text-base font-bold">{o.name}</span>
                <span className="rounded-md bg-amber-500 px-2 py-0.5 text-sm font-black text-white">{formatNum(o.liters, 2)} L</span>
              </div>
            ))
          ) : (
            <div className="text-muted-foreground">Is bill mein oil nahi</div>
          )}
          <div className="mt-2"><FilterPills f={s.filters} /></div>
        </div>
        <div className="px-5 py-4">
          <div className="mb-1 flex items-center gap-1 text-xs text-muted-foreground"><Gauge className="h-3.5 w-3.5" /> KM</div>
          <div className="text-base font-semibold">{invoice.presentKm != null ? formatNum(invoice.presentKm) : "-"}</div>
          <div className="mt-1 inline-flex items-center gap-1 rounded-md bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">
            Agla change: {invoice.nextKm != null ? `${formatNum(invoice.nextKm)} KM` : "-"}
          </div>
        </div>
        <div className="px-5 py-4">
          <div className="mb-1 flex items-center gap-1 text-xs text-muted-foreground"><Wrench className="h-3.5 w-3.5" /> Worker</div>
          <div className="text-base font-semibold">{invoice.workerName ?? "-"}</div>
          <div className="mt-1 text-xs text-muted-foreground">
            Bill <b className="text-foreground">{formatRs(invoice.total)}</b>
            {invoice.remaining > 0 && <span className="text-destructive"> · udhaar {formatRs(invoice.remaining)}</span>}
          </div>
        </div>
      </div>
    </Card>
  );
}

/** Every visit: date, vehicle, KM, oil + liters, filters, labour, total. Newest first. */
export function ServiceHistoryTable({
  invoices,
  showVehicle = true,
  actions,
}: {
  invoices: InvoiceWithItems[];
  showVehicle?: boolean;
  /** extra buttons per bill (edit / delete) */
  actions?: (inv: InvoiceWithItems) => React.ReactNode;
}) {
  if (!invoices.length) return <Empty>No service history yet.</Empty>;
  return (
    <div className="space-y-3">
      {invoices.map((inv, idx) => {
        const s = serviceSummary(inv);
        const d = new Date(inv.createdAt);
        const latest = idx === 0;
        return (
          <div
            key={inv.id}
            className={cn(
              "group relative flex flex-wrap items-center gap-x-6 gap-y-3 overflow-hidden rounded-2xl border bg-card p-3 pr-4 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md",
              latest ? "border-primary/40 ring-1 ring-primary/20" : "hover:border-primary/30",
            )}
          >
            {/* left colour strip: red = udhaar, green = paid */}
            <span className={cn("absolute inset-y-0 left-0 w-1.5", inv.remaining > 0 ? "bg-destructive" : "bg-success")} />

            {/* date tile */}
            <div
              className={cn(
                "ml-2 flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-xl leading-none",
                latest ? "bg-primary text-primary-foreground shadow-md" : "bg-primary/10 text-primary",
              )}
            >
              <span className="text-2xl font-black">{d.getDate()}</span>
              <span className="mt-1 text-[11px] font-semibold uppercase tracking-wide">
                {d.toLocaleDateString("en-GB", { month: "short" })} {String(d.getFullYear()).slice(2)}
              </span>
            </div>

            {/* bill no + gaadi */}
            <div className="min-w-36 space-y-1.5">
              <div className="flex items-center gap-1.5">
                <Link className="font-mono text-xs text-muted-foreground hover:text-primary hover:underline" href={`/history?invoice=${inv.id}`}>{inv.invoiceNo}</Link>
                {latest && <span className="rounded-full bg-success px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">Latest</span>}
              </div>
              {showVehicle && (
                <div className="flex items-center gap-2">
                  {inv.vehicleId ? (
                    <Link href={`/vehicles/${inv.vehicleId}`} className="transition-opacity hover:opacity-75"><Plate number={inv.vehicleNumber} /></Link>
                  ) : (
                    <Plate number={inv.vehicleNumber} />
                  )}
                  {inv.vehicleModel && <span className="text-xs text-muted-foreground">{inv.vehicleModel}</span>}
                </div>
              )}
            </div>

            {/* oil */}
            <div className="flex min-w-44 flex-1 items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-600">
                <Droplets className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                {s.oils.length ? (
                  s.oils.map((o, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <span className="truncate font-semibold">{o.name}</span>
                      <span className="shrink-0 rounded-md bg-amber-500 px-1.5 py-0.5 text-xs font-black text-white">{formatNum(o.liters, 2)} L</span>
                    </div>
                  ))
                ) : (
                  <span className="text-sm text-muted-foreground">Oil nahi</span>
                )}
                <div className="mt-1"><FilterPills f={s.filters} /></div>
                {s.others.length > 0 && <div className="mt-0.5 truncate text-[11px] text-muted-foreground">+ {s.others.join(", ")}</div>}
              </div>
            </div>

            {/* KM */}
            <div className="min-w-32">
              <div className="flex items-center gap-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground"><Gauge className="h-3.5 w-3.5" /> KM</div>
              <div className="font-semibold">{inv.presentKm != null ? formatNum(inv.presentKm) : "-"}</div>
              <div className="mt-0.5 inline-flex rounded-md bg-primary/10 px-1.5 py-0.5 text-xs font-semibold text-primary">
                Agla {inv.nextKm != null ? formatNum(inv.nextKm) : "-"}
              </div>
            </div>

            {/* worker */}
            <div className="min-w-28">
              <div className="flex items-center gap-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground"><Wrench className="h-3.5 w-3.5" /> Worker</div>
              <div className="font-medium">{inv.workerName ?? "-"}</div>
              {s.labour > 0 && <div className="text-xs text-muted-foreground">Labour {formatRs(s.labour)}</div>}
            </div>

            {/* bill */}
            <div className="ml-auto text-right">
              <div className="text-lg font-black">{formatRs(inv.total)}</div>
              {inv.remaining > 0 ? (
                <span className="inline-flex rounded-full bg-destructive/10 px-2.5 py-0.5 text-xs font-bold text-destructive">Udhaar {formatRs(inv.remaining)}</span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-success/10 px-2.5 py-0.5 text-xs font-bold text-success"><Check className="h-3 w-3" strokeWidth={3} /> Paid</span>
              )}
            </div>

            {actions && <div className="flex gap-1 border-l pl-3">{actions(inv)}</div>}
          </div>
        );
      })}
    </div>
  );
}
