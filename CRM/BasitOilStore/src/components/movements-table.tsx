"use client";
import { productLabel } from "@/lib/stock";
import Link from "next/link";
import { ArrowDownLeft, ArrowUpRight, Flame, PackagePlus, RotateCcw, Scale, ShoppingCart, Undo2 } from "lucide-react";
import { Empty } from "./ui/card";
import { cn, formatNum, formatRs } from "@/lib/utils";
import type { StockMovement } from "@/lib/types";

export type MovementRow = StockMovement & {
  product: { id: number; name: string; brand: string | null; type: string; packSizeLiters: number | null };
  supplier: { id: number; name: string } | null;
  invoice: { id: number; invoiceNo: string } | null;
};

export const MOVEMENT_TYPES: Record<
  string,
  { label: string; variant: "success" | "destructive" | "warning" | "secondary" | "default"; icon: React.ReactNode; cls: string }
> = {
  PURCHASE: { label: "Stock In", variant: "success", icon: <PackagePlus className="h-4 w-4" />, cls: "bg-emerald-500/10 text-emerald-600" },
  SALE: { label: "Sale", variant: "default", icon: <ShoppingCart className="h-4 w-4" />, cls: "bg-blue-500/10 text-blue-600" },
  SALE_RETURN: { label: "Bill edit / delete (wapas)", variant: "secondary", icon: <Undo2 className="h-4 w-4" />, cls: "bg-teal-500/10 text-teal-600" },
  RETURN_TO_SUPPLIER: { label: "Supplier ko wapas", variant: "warning", icon: <RotateCcw className="h-4 w-4" />, cls: "bg-amber-500/15 text-amber-600" },
  RETURN: { label: "Supplier ko wapas", variant: "warning", icon: <RotateCcw className="h-4 w-4" />, cls: "bg-amber-500/15 text-amber-600" },
  DAMAGE: { label: "Damage / Kharab", variant: "destructive", icon: <Flame className="h-4 w-4" />, cls: "bg-rose-500/10 text-rose-600" },
  ADJUSTMENT: { label: "Adjustment", variant: "secondary", icon: <Scale className="h-4 w-4" />, cls: "bg-violet-500/10 text-violet-600" },
};

const WEEK = ["Itwar", "Peer", "Mangal", "Budh", "Jumerat", "Jumma", "Hafta"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
const time = (d: Date) => d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: true });

/** Stock movements grouped by day, newest first (as the API returns them). */
export function MovementsTable({ rows }: { rows: MovementRow[] }) {
  if (!rows.length) return <Empty>Koi entry nahi.</Empty>;

  const groups: { key: string; date: Date; items: MovementRow[] }[] = [];
  for (const m of rows) {
    const d = new Date(m.createdAt);
    const k = dayKey(d);
    const g = groups[groups.length - 1];
    if (g && g.key === k) g.items.push(m);
    else groups.push({ key: k, date: d, items: [m] });
  }
  const today = dayKey(new Date());
  const yesterday = dayKey(new Date(Date.now() - 86400000));

  return (
    <div className="space-y-4">
      {groups.map((g) => {
        const inQ = g.items.filter((m) => m.quantity > 0).length;
        const outQ = g.items.length - inQ;
        return (
          <div key={g.key} className="overflow-hidden rounded-xl border">
            <div className="flex flex-wrap items-center gap-2 border-b bg-muted/50 px-4 py-2 text-sm">
              <span className="font-bold">
                {g.key === today ? "Aaj" : g.key === yesterday ? "Kal" : WEEK[g.date.getDay()]}
              </span>
              <span className="text-muted-foreground">{g.date.getDate()} {MONTHS[g.date.getMonth()]} {g.date.getFullYear()}</span>
              <span className="ml-auto flex gap-1.5 text-xs">
                {inQ > 0 && <span className="rounded-full bg-success/10 px-2 py-0.5 font-semibold text-success">{inQ} aaya</span>}
                {outQ > 0 && <span className="rounded-full bg-destructive/10 px-2 py-0.5 font-semibold text-destructive">{outQ} gaya</span>}
              </span>
            </div>
            <div className="divide-y">
              {g.items.map((m) => {
                const t = MOVEMENT_TYPES[m.type] ?? { label: m.type, variant: "secondary" as const, icon: null, cls: "bg-muted text-muted-foreground" };
                const unit = m.product.type === "OIL" ? "L" : "pcs";
                const plus = m.quantity > 0;
                return (
                  <div key={m.id} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-4 py-2.5 transition-colors hover:bg-muted/30">
                    <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-lg", t.cls)}>{t.icon}</span>
                    <div className="min-w-48 flex-1">
                      <div className="truncate font-medium">{productLabel(m.product)}</div>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                        <span className={cn("rounded-full px-2 py-0.5 font-semibold", t.cls)}>{t.label}</span>
                        <span>{time(new Date(m.createdAt))}</span>
                        {m.invoice && <Link className="font-mono font-semibold text-primary hover:underline" href={`/history?invoice=${m.invoice.id}`}>{m.invoice.invoiceNo}</Link>}
                        {m.supplier && <Link className="font-semibold text-primary hover:underline" href={`/suppliers/${m.supplier.id}`}>{m.supplier.name}</Link>}
                        {m.reason && !m.invoice && <span className="truncate">· {m.reason}</span>}
                      </div>
                    </div>
                    <span className={cn("inline-flex items-center gap-0.5 rounded-lg px-2.5 py-1 text-sm font-black", plus ? "bg-success/10 text-success" : "bg-destructive/10 text-destructive")}>
                      {plus ? <ArrowDownLeft className="h-3.5 w-3.5" /> : <ArrowUpRight className="h-3.5 w-3.5" />}
                      {plus ? "+" : ""}{formatNum(m.quantity, 3)} {unit}
                    </span>
                    <div className="w-24 text-right">
                      <div className="text-sm font-semibold">{formatRs(m.totalValue)}</div>
                      <div className="text-[11px] text-muted-foreground">qeemat</div>
                    </div>
                    <div className="w-24 text-right">
                      <div className="text-sm font-semibold">{formatNum(m.stockAfter, 3)} {unit}</div>
                      <div className="text-[11px] text-muted-foreground">baad mein stock</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
