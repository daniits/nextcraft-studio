"use client";
import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { ArrowRight, MapPin, NotebookPen, Pencil, Phone, Plus, Search, Trash2, Truck, User, Wallet } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/input";
import { askConfirm } from "@/components/ui-guard";
import { api, useApi, useDebounced } from "@/lib/api-client";
import { cn, formatRs, prettyPhone } from "@/lib/utils";
import type { Supplier } from "@/lib/types";

const emptyForm = { name: "", contactPerson: "", phone: "", address: "" };
type Form = typeof emptyForm & { id?: number };

const balText = (b: number) => (b < 0 ? `- ${formatRs(-b)}` : formatRs(b));

export default function SuppliersPage() {
  const [q, setQ] = useState("");
  const dq = useDebounced(q);
  const { data: suppliers = [], reload, loading } = useApi<Supplier[]>(`/api/suppliers?q=${encodeURIComponent(dq)}`);
  const [form, setForm] = useState<Form | null>(null);
  const [saving, setSaving] = useState(false);
  const payable = suppliers.reduce((s, x) => s + (x.balance > 0 ? x.balance : 0), 0);
  const advance = suppliers.reduce((s, x) => s + (x.balance < 0 ? -x.balance : 0), 0);
  const owing = suppliers.filter((x) => x.balance > 0).length;

  const save = async () => {
    if (!form || saving) return;
    if (!form.name.trim()) return toast.error("Supplier ka naam likhein");
    setSaving(true);
    try {
      const { id, ...body } = form;
      if (id) await api(`/api/suppliers/${id}`, { method: "PATCH", body });
      else await api("/api/suppliers", { body });
      toast.success(id ? "Supplier update ho gaya" : "Supplier add ho gaya");
      setForm(null);
      reload();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const remove = async (s: Supplier) => {
    const msg = `"${s.name}" aur is ka poora khata delete ho jayega${s.balance ? ` (abhi ka hisaab ${balText(s.balance)})` : ""}.\n\nStock mein aaya maal waisa hi rahega.`;
    if (!(await askConfirm(msg, { okLabel: "Haan, delete", danger: true }))) return;
    try {
      await api(`/api/suppliers/${s.id}`, { method: "DELETE" });
      toast.success(`${s.name} delete ho gaya`);
      reload();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  return (
    <div>
      <PageHeader
        title="Suppliers & Khata"
        description="Jin se maal aata hai: un ka hisaab, payments aur bills"
        actions={<Button size="lg" onClick={() => setForm({ ...emptyForm })}><Plus /> Naya Supplier</Button>}
      />
      <div className="space-y-5 p-6">
        {/* ---- summary ---- */}
        <div className="grid gap-4 sm:grid-cols-3">
          <Sum icon={<Truck className="h-5 w-5" />} cls="bg-blue-500/10 text-blue-600" label="Suppliers" value={String(suppliers.length)} sub={`${owing} ka hisaab baqi`} />
          <Sum icon={<Wallet className="h-5 w-5" />} cls="bg-rose-500/10 text-rose-600" label="Kul dena hai" value={formatRs(payable)} valueCls={payable > 0 ? "text-destructive" : "text-success"} />
          <Sum icon={<Wallet className="h-5 w-5" />} cls="bg-emerald-500/10 text-emerald-600" label="Extra diye (advance)" value={formatRs(advance)} valueCls={advance > 0 ? "text-success" : ""} />
        </div>

        <Card>
          <div className="p-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input className="h-10 pl-9" placeholder="Supplier, banday ka naam ya phone dhoondein…" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
          </div>
        </Card>

        {!loading && suppliers.length === 0 ? (
          <Card>
            <div className="flex flex-col items-center gap-3 px-6 py-16 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-blue-500/10 text-blue-600"><Truck className="h-8 w-8" /></div>
              <div className="font-semibold">{dq ? "Koi supplier nahi mila" : "Abhi koi supplier nahi"}</div>
              {!dq && <Button onClick={() => setForm({ ...emptyForm })}><Plus /> Naya Supplier</Button>}
            </div>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
            {suppliers.map((s) => {
              const due = s.balance > 0;
              const adv = s.balance < 0;
              return (
                <Card key={s.id} className="group relative overflow-hidden transition-all hover:-translate-y-0.5 hover:shadow-md">
                  <span className={cn("absolute inset-y-0 left-0 w-1.5", due ? "bg-destructive" : "bg-success")} />
                  <div className="space-y-4 p-5 pl-6">
                    <div className="flex items-start gap-3">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary text-lg font-bold text-primary-foreground shadow-sm">
                        {s.name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || "?"}
                      </div>
                      <div className="min-w-0 flex-1">
                        <Link href={`/suppliers/${s.id}`} className="block truncate text-lg font-bold hover:text-primary hover:underline">{s.name}</Link>
                        <div className="mt-0.5 space-y-0.5 text-sm text-muted-foreground">
                          {s.contactPerson && <div className="flex items-center gap-1.5"><User className="h-3.5 w-3.5" /> {s.contactPerson}</div>}
                          <div className="flex items-center gap-1.5"><Phone className="h-3.5 w-3.5" /> {s.phone ? prettyPhone(s.phone) : "No phone"}</div>
                          {s.address && <div className="flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5" /> <span className="truncate">{s.address}</span></div>}
                        </div>
                      </div>
                      <div className="flex gap-0.5">
                        <Button size="icon" variant="ghost" className="h-8 w-8" title="Edit"
                          onClick={() => setForm({ id: s.id, name: s.name, contactPerson: s.contactPerson ?? "", phone: s.phone ?? "", address: s.address ?? "" })}>
                          <Pencil />
                        </Button>
                        <Button size="icon" variant="ghost" className="h-8 w-8 hover:bg-destructive/10 hover:text-destructive" title="Delete" onClick={() => remove(s)}>
                          <Trash2 />
                        </Button>
                      </div>
                    </div>

                    <div className={cn("flex items-center justify-between rounded-xl px-4 py-3", due ? "bg-destructive/10" : "bg-success/10")}>
                      <div>
                        <div className="text-xs font-semibold text-muted-foreground">{due ? "Dena hai" : adv ? "Extra diye (agle bill se katenge)" : "Hisaab saaf"}</div>
                        <div className={cn("text-2xl font-black", due ? "text-destructive" : "text-success")}>{balText(s.balance)}</div>
                      </div>
                      <Button variant="outline" size="sm" className="bg-card" asChild>
                        <Link href={`/suppliers/${s.id}`}><NotebookPen /> Khata <ArrowRight /></Link>
                      </Button>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      <Dialog open={!!form} onOpenChange={(o) => !o && !saving && setForm(null)}>
        <DialogContent>
          <DialogHeader>
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600">{form?.id ? <Pencil className="h-5 w-5" /> : <Truck className="h-5 w-5" />}</div>
              <div>
                <DialogTitle>{form?.id ? `Edit: ${form.name || "Supplier"}` : "Naya Supplier"}</DialogTitle>
                <DialogDescription>Company ka naam zaroori hai, baaki optional.</DialogDescription>
              </div>
            </div>
          </DialogHeader>
          {form && (
            <div className="grid grid-cols-2 gap-3" onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void save(); } }}>
              <Field label="Supplier / Company ka naam *" className="col-span-2"><Input autoFocus value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Zic, Shell distributor…" /></Field>
              <Field label="Banday ka naam"><Input value={form.contactPerson} onChange={(e) => setForm({ ...form, contactPerson: e.target.value })} placeholder="Asad Traders" /></Field>
              <Field label="Phone"><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="0300-1234567" /></Field>
              <Field label="Pata (address)" className="col-span-2"><Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} placeholder="DG Khan…" /></Field>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setForm(null)} disabled={saving}>Cancel</Button>
            <Button onClick={save} disabled={saving}>{saving ? "Saving…" : "Save"}</Button>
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
