"use client";
import { useMemo, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Flame, ListChecks, Search, X } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { DatePicker } from "@/components/date-picker";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { MOVEMENT_TYPES, MovementsTable, type MovementRow } from "@/components/movements-table";
import { useApi, useDebounced } from "@/lib/api-client";
import { productLabel } from "@/lib/stock";
import { cn, formatNum, formatRs, toDateInput } from "@/lib/utils";
import { PageLoader } from "@/components/page-loader";

const TYPE_FILTERS = ["", "PURCHASE", "SALE", "SALE_RETURN", "RETURN_TO_SUPPLIER", "DAMAGE", "ADJUSTMENT"];
const ago = (n: number) => toDateInput(new Date(Date.now() - n * 86400000));
const RANGES = [
  { k: "all", l: "Sab", from: "", to: "" },
  { k: "today", l: "Aaj", from: ago(0), to: ago(0) },
  { k: "7", l: "7 din", from: ago(6), to: ago(0) },
  { k: "30", l: "30 din", from: ago(29), to: ago(0) },
];

export default function MovementsPage() {
  const [type, setType] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [q, setQ] = useState("");
  const dq = useDebounced(q);
  const { data, loading } = useApi<{ movements: MovementRow[]; totalValue: number }>(`/api/stock/movements?type=${type}&from=${from}&to=${to}`);

  // product search on this page (name / brand)
  const rows = useMemo(() => {
    const all = data?.movements ?? [];
    const s = dq.trim().toLowerCase();
    return s ? all.filter((m) => productLabel(m.product).toLowerCase().includes(s) || (m.reason ?? "").toLowerCase().includes(s)) : all;
  }, [data, dq]);
  const sum = useMemo(() => {
    let inV = 0, outV = 0, dmg = 0, inN = 0, outN = 0;
    for (const m of rows) {
      if (m.quantity > 0) { inV += m.totalValue; inN++; } else { outV += m.totalValue; outN++; }
      if (m.type === "DAMAGE") dmg += m.totalValue;
    }
    return { inV, outV, dmg, inN, outN };
  }, [rows]);
  const range = RANGES.find((r) => r.from === from && r.to === to)?.k;

  return (
    <div>
      <PageHeader title="Stock Log" description="Har stock ki aamad o raft: khareed, sale, wapas, damage aur adjustment" />
      <div className="space-y-5 p-6">
        {/* ---- summary ---- */}
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Sum icon={<ListChecks className="h-5 w-5" />} cls="bg-blue-500/10 text-blue-600" label="Entries" value={formatNum(rows.length)} sub={`${sum.inN} aaya · ${sum.outN} gaya`} />
          <Sum icon={<ArrowDownLeft className="h-5 w-5" />} cls="bg-emerald-500/10 text-emerald-600" label="Stock aaya (qeemat)" value={formatRs(sum.inV)} valueCls="text-success" />
          <Sum icon={<ArrowUpRight className="h-5 w-5" />} cls="bg-orange-500/10 text-orange-600" label="Stock gaya (qeemat)" value={formatRs(sum.outV)} />
          <Sum icon={<Flame className="h-5 w-5" />} cls="bg-rose-500/10 text-rose-600" label="Damage nuksan" value={formatRs(sum.dmg)} valueCls={sum.dmg ? "text-destructive" : ""} />
        </div>

        {/* ---- filters ---- */}
        <Card className="overflow-visible">
          <div className="space-y-3 p-3">
            <div className="flex flex-wrap gap-1.5">
              {TYPE_FILTERS.map((k) => {
                const t = k ? MOVEMENT_TYPES[k] : null;
                const on = type === k;
                return (
                  <button key={k || "all"} type="button" onClick={() => setType(k)}
                    className={cn("inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors", on ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-accent")}>
                    {t ? <span className={cn("flex h-5 w-5 items-center justify-center rounded-full [&_svg]:h-3 [&_svg]:w-3", on ? "bg-white/20" : t.cls)}>{t.icon}</span> : null}
                    {t ? t.label : "Sab kism"}
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex overflow-hidden rounded-xl border">
                {RANGES.map((r, i) => (
                  <button key={r.k} type="button" onClick={() => { setFrom(r.from); setTo(r.to); }}
                    className={cn("px-3.5 py-2 text-sm font-medium transition-colors", i > 0 && "border-l", range === r.k ? "bg-primary text-primary-foreground" : "bg-card hover:bg-accent")}>
                    {r.l}
                  </button>
                ))}
              </div>
              <DatePicker className="w-56" label="Se" value={from} max={to || toDateInput()} onChange={setFrom} />
              <DatePicker className="w-56" label="Tak" value={to} min={from || undefined} max={toDateInput()} onChange={setTo} />
              {(from || to) && (
                <button type="button" className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-muted-foreground hover:bg-accent" onClick={() => { setFrom(""); setTo(""); }}>
                  <X className="h-3.5 w-3.5" /> Tareekh hatayein
                </button>
              )}
              <div className="relative ml-auto min-w-56 flex-1 md:max-w-xs">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input className="h-10 pl-9" placeholder="Product ya wajah dhoondein…" value={q} onChange={(e) => setQ(e.target.value)} />
              </div>
            </div>
          </div>
        </Card>

        {loading && !data ? (
          <PageLoader className="min-h-[40vh] p-0" text="Stock log load ho raha hai" />
        ) : (
          <MovementsTable rows={rows} />
        )}
      </div>
    </div>
  );
}

function Sum({ icon, cls, label, value, sub, valueCls }: { icon: React.ReactNode; cls: string; label: string; value: string; sub?: string; valueCls?: string }) {
  return (
    <Card>
      <div className="flex items-start gap-4 p-5">
        <div className={cn("flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl", cls)}>{icon}</div>
        <div className="min-w-0">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</div>
          <div className={cn("mt-0.5 truncate text-2xl font-black", valueCls)}>{value}</div>
          {sub && <div className="mt-0.5 text-xs text-muted-foreground">{sub}</div>}
        </div>
      </div>
    </Card>
  );
}
