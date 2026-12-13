"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowRight, NotebookPen, Phone, Plus, Search, TrendingDown, TrendingUp, X } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { PageLoader } from "@/components/page-loader";
import { PhoneFields, joinPhones } from "@/components/phone-fields";
import { Plate } from "@/components/service-history";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/input";
import { api, useApi, useDebounced } from "@/lib/api-client";
import { cn, formatDate, formatRs, prettyPhone } from "@/lib/utils";
import type { Customer } from "@/lib/types";

type Row = Customer & { vehicles: { id: number; number: string; model: string | null }[] };

const totalText = (b: number) => (b < 0 ? `- ${formatRs(-b)}` : formatRs(b));
const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || "?";

/** Customer khata colours (as the shop asked): green = lena hai (we will receive), red = dena hai (extra received). */
export default function CustomerKhataListPage() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [all, setAll] = useState(false);
  const dq = useDebounced(q);
  // khata customers only, unless searching or "Sab customers" (so a POS customer's khata can be opened)
  const { data = [], loading } = useApi<Row[]>(`/api/customers?q=${encodeURIComponent(dq)}${all || dq ? "" : "&khata=1"}`);
  const rows = [...data].sort((a, b) => b.balance - a.balance || a.name.localeCompare(b.name));
  const lena = data.reduce((s, c) => s + (c.balance > 0 ? c.balance : 0), 0);
  const dena = data.reduce((s, c) => s + (c.balance < 0 ? -c.balance : 0), 0);
  const open = data.filter((c) => c.balance !== 0).length;
  const [form, setForm] = useState<{ name: string; phone: string; phone2: string; address: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const create = async () => {
    if (!form?.name.trim()) return toast.error("Naam likhein");
    setBusy(true);
    try {
      const c = await api<Customer>("/api/customers", { body: { name: form.name, phone: joinPhones(form.phone, form.phone2) || null, address: form.address, khata: true } });
      toast.success("Khata khul gaya");
      router.push(`/khata/${c.id}`);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Customer Khata"
        description="Customers ka udhaar register: maal diya (lena hai) aur paise mile"
        actions={<Button size="lg" onClick={() => setForm({ name: "", phone: "", phone2: "", address: "" })}><Plus /> Naya Khata</Button>}
      />
      <div className="space-y-5 p-6">
        {/* ---- summary ---- */}
        <div className="grid gap-4 sm:grid-cols-3">
          <Sum icon={<NotebookPen className="h-5 w-5" />} cls="bg-blue-500/10 text-blue-600" label="Khate" value={String(data.length)} sub={`${open} ka hisaab khula`} />
          <Sum icon={<TrendingUp className="h-5 w-5" />} cls="bg-emerald-500/10 text-emerald-600" label="Lena hai (customers se)" value={formatRs(lena)} valueCls="text-success" />
          <Sum icon={<TrendingDown className="h-5 w-5" />} cls="bg-rose-500/10 text-rose-600" label="Dena hai (extra mile)" value={formatRs(dena)} valueCls={dena > 0 ? "text-destructive" : ""} />
        </div>

        {/* ---- toolbar ---- */}
        <Card>
          <div className="flex flex-wrap items-center gap-3 p-3">
            <div className="relative min-w-64 flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input className="h-10 pl-9 pr-9" placeholder="Naam, phone ya gaadi number dhoondein…" value={q} onChange={(e) => setQ(e.target.value)} />
              {q && <button type="button" className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:bg-accent" onClick={() => setQ("")}><X className="h-4 w-4" /></button>}
            </div>
            <button type="button" onClick={() => setAll(!all)}
              className={cn("flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-medium transition-colors", all ? "border-primary/40 bg-primary/10 text-primary" : "bg-card hover:bg-accent")}>
              <span className={cn("relative h-5 w-9 rounded-full transition-colors", all ? "bg-primary" : "bg-muted-foreground/30")}>
                <span className={cn("absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all", all ? "left-[18px]" : "left-0.5")} />
              </span>
              Sab customers (POS wale bhi)
            </button>
          </div>
        </Card>

        {/* ---- list ---- */}
        {loading && !data.length ? (
          <PageLoader className="min-h-[30vh] p-0" text="Khate load ho rahe hain" />
        ) : rows.length === 0 ? (
          <Card>
            <div className="flex flex-col items-center gap-3 px-6 py-16 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-blue-500/10 text-blue-600"><NotebookPen className="h-8 w-8" /></div>
              <div className="font-semibold">{all || dq ? "Koi customer nahi mila" : "Abhi koi khata nahi"}</div>
              {!all && !dq && <Button onClick={() => setForm({ name: "", phone: "", phone2: "", address: "" })}><Plus /> Naya Khata</Button>}
            </div>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
            {rows.map((c) => {
              const lenaHai = c.balance > 0;
              const denaHai = c.balance < 0;
              return (
                <Link key={c.id} href={`/khata/${c.id}`} className="group block">
                  <Card className="relative h-full overflow-hidden transition-all group-hover:-translate-y-0.5 group-hover:shadow-md">
                    <span className={cn("absolute inset-y-0 left-0 w-1.5", lenaHai ? "bg-success" : denaHai ? "bg-destructive" : "bg-muted-foreground/30")} />
                    <div className="space-y-4 p-5 pl-6">
                      <div className="flex items-start gap-3">
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary text-lg font-bold text-primary-foreground shadow-sm">{initials(c.name)}</div>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-lg font-bold group-hover:text-primary">{c.name}</div>
                          <div className="mt-0.5 flex flex-wrap gap-x-3 text-sm text-muted-foreground">
                            {c.phone || c.phone2 ? (
                              [c.phone, c.phone2].filter(Boolean).map((n, i) => <span key={i} className="flex items-center gap-1"><Phone className="h-3.5 w-3.5" /> {prettyPhone(n)}</span>)
                            ) : (
                              <span>No phone</span>
                            )}
                          </div>
                        </div>
                        <ArrowRight className="h-5 w-5 shrink-0 text-muted-foreground/40 transition-all group-hover:translate-x-0.5 group-hover:text-primary" />
                      </div>

                      {c.vehicles.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                          {c.vehicles.map((v) => <Plate key={v.id} number={v.number} className="text-xs" />)}
                        </div>
                      )}

                      <div className={cn("flex items-center justify-between rounded-xl px-4 py-3", lenaHai ? "bg-success/10" : denaHai ? "bg-destructive/10" : "bg-muted/60")}>
                        <div>
                          <div className="text-xs font-semibold text-muted-foreground">{lenaHai ? "Lena hai" : denaHai ? "Dena hai (extra mile)" : "Hisaab saaf"}</div>
                          <div className={cn("text-2xl font-black", lenaHai ? "text-success" : denaHai ? "text-destructive" : "text-muted-foreground")}>{totalText(c.balance)}</div>
                          {lenaHai && c.udhaarDueDate && <div className="text-[11px] text-muted-foreground">Wapsi: {formatDate(c.udhaarDueDate)}</div>}
                        </div>
                        <span className="flex items-center gap-1 rounded-lg bg-card px-3 py-1.5 text-sm font-semibold shadow-sm"><NotebookPen className="h-4 w-4" /> Khata</span>
                      </div>
                    </div>
                  </Card>
                </Link>
              );
            })}
          </div>
        )}
      </div>

      <Dialog open={!!form} onOpenChange={(o) => !o && !busy && setForm(null)}>
        <DialogContent>
          <DialogHeader>
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600"><NotebookPen className="h-5 w-5" /></div>
              <div>
                <DialogTitle>Naya Khata</DialogTitle>
                <DialogDescription>POS wale customers pehle se maujood hain: un ka khata kholne ke liye search kar lein.</DialogDescription>
              </div>
            </div>
          </DialogHeader>
          {form && (
            <div className="grid gap-3" onKeyDown={(e) => { if (e.key === "Enter" && e.target instanceof HTMLInputElement) { e.preventDefault(); void create(); } }}>
              <Field label="Naam *"><Input autoFocus value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Customer ka naam" /></Field>
              <Field label="Mobile">
                <PhoneFields phone={form.phone} phone2={form.phone2} onChange={(phone, phone2) => setForm({ ...form, phone, phone2 })} />
              </Field>
              <Field label="Pata (address)"><Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} placeholder="optional" /></Field>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setForm(null)} disabled={busy}>Cancel</Button>
            <Button onClick={create} disabled={busy}><NotebookPen /> {busy ? "Khul raha hai…" : "Khata kholein"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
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
