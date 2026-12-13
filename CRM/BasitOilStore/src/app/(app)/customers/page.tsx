"use client";
import { useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowRight, CalendarClock, NotebookPen, Pencil, Phone, Receipt, Search, Trash2, Users, Wallet, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { deleteCustomer, useCustomerEdit } from "@/components/customer-edit";
import { PageHeader } from "@/components/page-header";
import { PageLoader } from "@/components/page-loader";
import { Plate } from "@/components/service-history";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useApi, useDebounced } from "@/lib/api-client";
import { cn, formatDate, formatRs, prettyPhone } from "@/lib/utils";
import type { Customer } from "@/lib/types";

type Row = Customer & { vehicles: { id: number; number: string; model: string | null }[]; _count: { invoices: number } };

const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || "?";
const startOfToday = () => new Date().setHours(0, 0, 0, 0);

export default function CustomersPage() {
  const [q, setQ] = useState("");
  const [due, setDue] = useState(false);
  const dq = useDebounced(q);
  const { data: customers = [], loading, reload } = useApi<Row[]>(`/api/customers?q=${encodeURIComponent(dq)}${due ? "&due=1" : ""}`);
  const editor = useCustomerEdit(() => reload());
  const receivable = customers.reduce((s, c) => s + (c.balance > 0 ? c.balance : 0), 0);
  const withUdhaar = customers.filter((c) => c.balance > 0).length;
  const late = customers.filter((c) => c.balance > 0 && c.udhaarDueDate && new Date(c.udhaarDueDate).getTime() < startOfToday()).length;

  return (
    <div>
      <PageHeader title="Customers" description="Sab customers: un ki gaadiyan, visits aur udhaar" />
      <div className="space-y-5 p-6">
        {/* ---- summary ---- */}
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Sum icon={<Users className="h-5 w-5" />} cls="bg-blue-500/10 text-blue-600" label="Customers" value={String(customers.length)} />
          <Sum icon={<Wallet className="h-5 w-5" />} cls="bg-rose-500/10 text-rose-600" label="Kul udhaar (lena hai)" value={formatRs(receivable)} valueCls={receivable > 0 ? "text-destructive" : "text-success"} />
          <Sum icon={<Receipt className="h-5 w-5" />} cls="bg-amber-500/15 text-amber-600" label="Udhaar wale" value={`${withUdhaar} customer`} />
          <Sum icon={<AlertTriangle className="h-5 w-5" />} cls={late ? "bg-destructive text-white" : "bg-emerald-500/10 text-emerald-600"} label="Wapsi ki date guzar gayi" value={`${late}`} valueCls={late ? "text-destructive" : ""} />
        </div>

        {/* ---- toolbar ---- */}
        <Card>
          <div className="flex flex-wrap items-center gap-3 p-3">
            <div className="relative min-w-64 flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input className="h-10 pl-9 pr-9" placeholder="Naam, phone ya gaadi number dhoondein…" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
              {q && <button type="button" className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:bg-accent" onClick={() => setQ("")}><X className="h-4 w-4" /></button>}
            </div>
            <button type="button" onClick={() => setDue(!due)}
              className={cn("flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-medium transition-colors", due ? "border-destructive/40 bg-destructive/10 text-destructive" : "bg-card hover:bg-accent")}>
              <span className={cn("relative h-5 w-9 rounded-full transition-colors", due ? "bg-destructive" : "bg-muted-foreground/30")}>
                <span className={cn("absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all", due ? "left-[18px]" : "left-0.5")} />
              </span>
              Sirf udhaar wale
            </button>
          </div>
        </Card>

        {/* ---- list ---- */}
        {loading && !customers.length ? (
          <PageLoader className="min-h-[30vh] p-0" text="Customers load ho rahe hain" />
        ) : customers.length === 0 ? (
          <Card>
            <div className="flex flex-col items-center gap-2 px-6 py-16 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-muted"><Users className="h-8 w-8 text-muted-foreground" /></div>
              <div className="font-semibold">{dq || due ? "Koi customer nahi mila" : "Abhi koi customer nahi"}</div>
              <div className="text-sm text-muted-foreground">POS par bill banate waqt customer khud ban jata hai</div>
            </div>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
            {customers.map((c) => {
              const owes = c.balance > 0;
              const isLate = owes && c.udhaarDueDate && new Date(c.udhaarDueDate).getTime() < startOfToday();
              return (
                <Card key={c.id} className="group relative overflow-hidden transition-all hover:-translate-y-0.5 hover:shadow-md">
                  <span className={cn("absolute inset-y-0 left-0 w-1.5", owes ? "bg-destructive" : "bg-success")} />
                  <div className="space-y-4 p-5 pl-6">
                    <div className="flex items-start gap-3">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary text-lg font-bold text-primary-foreground shadow-sm">{initials(c.name)}</div>
                      <div className="min-w-0 flex-1">
                        <Link href={`/customers/${c.id}`} className="block truncate text-lg font-bold hover:text-primary hover:underline">{c.name}</Link>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-sm text-muted-foreground">
                          {c.phone || c.phone2 ? (
                            [c.phone, c.phone2].filter(Boolean).map((n, i) => (
                              <span key={i} className="flex items-center gap-1"><Phone className="h-3.5 w-3.5" /> {prettyPhone(n)}</span>
                            ))
                          ) : (
                            <span>No phone</span>
                          )}
                        </div>
                      </div>
                      <div className="flex gap-0.5">
                        <Button size="icon" variant="ghost" className="h-8 w-8" title="Edit" onClick={() => editor.open(c)}><Pencil /></Button>
                        <Button size="icon" variant="ghost" className="h-8 w-8 hover:bg-destructive/10 hover:text-destructive" title="Delete" onClick={async () => { if (await deleteCustomer(c)) reload(); }}><Trash2 /></Button>
                      </div>
                    </div>

                    {/* gaadiyan + visits */}
                    <div className="flex flex-wrap items-center gap-2">
                      {c.vehicles.map((v) => (
                        <Link key={v.id} href={`/vehicles/${v.id}`} className="flex items-center gap-1.5 transition-opacity hover:opacity-75" title={v.model ?? undefined}>
                          <Plate number={v.number} className="text-xs" />
                          {v.model && <span className="text-xs text-muted-foreground">{v.model}</span>}
                        </Link>
                      ))}
                      {c.vehicles.length === 0 && <span className="text-xs text-muted-foreground">Koi gaadi nahi</span>}
                      <span className="ml-auto rounded-full bg-muted px-2.5 py-0.5 text-xs font-semibold text-muted-foreground">{c._count.invoices} visit</span>
                    </div>

                    <div className={cn("flex items-center justify-between gap-3 rounded-xl px-4 py-3", owes ? "bg-destructive/10" : "bg-success/10")}>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-muted-foreground">{owes ? "Udhaar (lena hai)" : c.balance < 0 ? "Advance jama" : "Hisaab saaf"}</div>
                        <div className={cn("text-2xl font-black", owes ? "text-destructive" : "text-success")}>{formatRs(Math.abs(c.balance))}</div>
                        {owes && c.udhaarDueDate && (
                          <div className={cn("flex items-center gap-1 text-[11px]", isLate ? "font-bold text-destructive" : "text-muted-foreground")}>
                            <CalendarClock className="h-3 w-3" /> {isLate ? "Late! " : ""}{formatDate(c.udhaarDueDate)} tak
                          </div>
                        )}
                      </div>
                      <div className="flex shrink-0 flex-col gap-1.5">
                        <Button variant="outline" size="sm" className="bg-card" asChild>
                          <Link href={`/khata/${c.id}`}><NotebookPen /> Khata</Link>
                        </Button>
                        <Button variant="ghost" size="sm" asChild>
                          <Link href={`/customers/${c.id}`}>Detail <ArrowRight /></Link>
                        </Button>
                      </div>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>
      {editor.dialog}
    </div>
  );
}

function Sum({ icon, cls, label, value, valueCls }: { icon: React.ReactNode; cls: string; label: string; value: string; valueCls?: string }) {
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
