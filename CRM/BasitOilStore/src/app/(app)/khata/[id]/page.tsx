"use client";
import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { ArrowDownLeft, ArrowLeft, ArrowUpRight, CalendarClock, Check, FileDown, FilePlus2, MapPin, NotebookPen, Pencil, Phone, Receipt, Trash2, User, Wallet } from "lucide-react";
import { Plate } from "@/components/service-history";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { askConfirm } from "@/components/ui-guard";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Field, Input, NativeSelect } from "@/components/ui/input";
import { api, useApi } from "@/lib/api-client";
import { buildLedgerPdf } from "@/lib/pdf";
import { cn, formatDate, formatRs, round2, toDateInput, phonesText, prettyPhone } from "@/lib/utils";
import type { Customer, Settings } from "@/lib/types";
import { PageLoader } from "@/components/page-loader";

type Row = {
  key: string;
  kind: "INVOICE" | "CHARGE" | "PAYMENT";
  id: number;
  date: string;
  billNo: string | null;
  detail: string;
  naam: number;
  jama: number;
  total: number;
  deletable: boolean;
  edit?: { amount: number; paid: number; note: string | null; method?: string };
};
type Khata = {
  customer: Customer & { vehicles: { id: number; number: string; model: string | null }[] };
  rows: Row[];
  totalNaam: number;
  totalJama: number;
};

/** Total: positive = lena hai (green), negative (minus) = dena hai / extra paise mile (red). */
const totalText = (b: number) => (b < 0 ? `- ${formatRs(-b)}` : formatRs(b));
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Entry type chip in the register (green = udhaar given / lena hai, red = money received). */
const KIND: Record<Row["kind"], { label: string; cls: string; icon: React.ReactNode }> = {
  INVOICE: { label: "POS bill", cls: "bg-success/10 text-success", icon: <Receipt className="h-3 w-3" /> },
  CHARGE: { label: "Udhaar diya", cls: "bg-success/10 text-success", icon: <ArrowUpRight className="h-3 w-3" /> },
  PAYMENT: { label: "Paise mile", cls: "bg-destructive/10 text-destructive", icon: <ArrowDownLeft className="h-3 w-3" /> },
};

function StatCard({ icon, tone, label, value, sub }: { icon: React.ReactNode; tone: "destructive" | "success"; label: string; value: string; sub?: string }) {
  return (
    <Card className={cn(tone === "destructive" ? "border-destructive/25" : "border-success/25")}>
      <div className="flex items-center gap-4 p-5">
        <div className={cn("flex h-12 w-12 shrink-0 items-center justify-center rounded-full", tone === "destructive" ? "bg-destructive/10 text-destructive" : "bg-success/10 text-success")}>{icon}</div>
        <div className="min-w-0">
          <div className="text-xs font-medium text-muted-foreground">{label}</div>
          <div className={cn("text-2xl font-black", tone === "destructive" ? "text-destructive" : "text-success")}>{value}</div>
          {sub && <div className="text-[11px] text-muted-foreground">{sub}</div>}
        </div>
      </div>
    </Card>
  );
}

export default function CustomerKhataPage() {
  const { id } = useParams<{ id: string }>();
  const { data, reload } = useApi<Khata>(`/api/khata/${id}`);
  const { data: settings } = useApi<Settings>("/api/settings");
  const router = useRouter();
  /** editId set = editing an existing entry (prev = its old effect on the total) */
  const [pay, setPay] = useState<{ amount: string; method: string; note: string; date: string; editId?: number; prev?: number } | null>(null);
  const [charge, setCharge] = useState<{ billNo: string; amount: string; paid: string; note: string; date: string; editId?: number; prev?: number } | null>(null);
  const [del, setDel] = useState<Row | null>(null);
  const [busy, setBusy] = useState(false);

  if (!data) return <PageLoader text="Khata load ho raha hai" />;
  const { customer: c, rows, totalNaam, totalJama } = data;

  const run = async (fn: () => Promise<unknown>, msg: string, close: () => void) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
      toast.success(msg);
      close();
      reload();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const submitPay = () => {
    if (!pay || !(Number(pay.amount) > 0)) return toast.error("Raqam likhein");
    const body = { amount: Number(pay.amount), method: pay.method, note: pay.note, date: pay.date, allowAdvance: true };
    run(
      () =>
        pay.editId
          ? api(`/api/khata/${id}/entry?kind=PAYMENT&entryId=${pay.editId}`, { method: "PATCH", body })
          : api(`/api/customers/${id}/payments`, { body }),
      pay.editId ? "Payment theek ho gayi" : "Payment khate mein jama ho gayi",
      () => setPay(null),
    );
  };

  const submitCharge = () => {
    if (!charge || !(Number(charge.amount) > 0)) return toast.error("Udhaar ki raqam likhein");
    const body = { billNo: charge.billNo, amount: Number(charge.amount), paid: Number(charge.paid) || 0, note: charge.note, date: charge.date };
    run(
      () =>
        charge.editId
          ? api(`/api/khata/${id}/entry?kind=CHARGE&entryId=${charge.editId}`, { method: "PATCH", body })
          : api(`/api/khata/${id}/charges`, { body }),
      charge.editId ? "Udhaar entry theek ho gayi" : "Udhaar khate mein likh diya",
      () => setCharge(null),
    );
  };

  /** open the matching dialog filled with this entry */
  const editEntry = (r: Row) => {
    if (!r.edit) return;
    const date = toDateInput(new Date(r.date));
    const note = r.edit.note ?? "";
    if (r.kind === "PAYMENT") setPay({ amount: String(r.edit.amount), method: r.edit.method ?? "CASH", note, date, editId: r.id, prev: -r.edit.amount });
    else setCharge({ billNo: r.billNo ?? "", amount: String(r.edit.amount), paid: r.edit.paid ? String(r.edit.paid) : "", note, date, editId: r.id, prev: round2(r.edit.amount - r.edit.paid) });
  };

  const deleteCustomer = async () => {
    const msg = `"${c.name}" aur is ka poora khata (${rows.length} entries${c.balance ? `, total ${totalText(c.balance)}` : ""}) delete ho jayega. Purane bill aur gaari ki history naam ke saath rahegi.`;
    if (!(await askConfirm(msg, { okLabel: "Customer delete karein" }))) return;
    try {
      await api(`/api/customers/${id}`, { method: "DELETE" });
      toast.success("Customer delete ho gaya");
      router.push("/khata");
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const submitDelete = () => {
    if (!del) return;
    run(() => api(`/api/khata/${id}/entry?kind=${del.kind}&entryId=${del.id}`, { method: "DELETE" }), "Entry delete ho gayi", () => setDel(null));
  };

  const exportPdf = () => {
    const doc = buildLedgerPdf(
      { title: "CUSTOMER KHATA", name: c.name, phone: phonesText(c.phone, c.phone2) || null, balance: c.balance, balanceLabel: c.balance < 0 ? "Dena hai (minus)" : "Total (Lena hai)" },
      rows.map((r) => ({ date: r.date, description: `${r.billNo ? `${r.billNo}: ` : ""}${r.detail}`, debit: r.naam, credit: r.jama, balance: r.total })),
      { shopName: settings?.shopName ?? "BASIT OIL STORE", shopTagline: settings?.shopTagline, shopAddress: settings?.shopAddress, shopPhone: settings?.shopPhone },
      {
        debitLabel: "Udhaar Diya",
        creditLabel: "Paise Mile",
        balanceColLabel: "Total",
        showTotals: true,
        extra: [["Kul Udhaar Diya", formatRs(totalNaam)], ["Kul Paise Mile", formatRs(totalJama)]],
      },
    );
    doc.save(`khata-${c.name.replace(/[^\w-]+/g, "_")}.pdf`);
  };

  const payAmt = Number(pay?.amount) || 0;
  const chAmt = Number(charge?.amount) || 0;
  const chPaid = Number(charge?.paid) || 0;

  return (
    <div>
      <PageHeader
        title={`Khata: ${c.name}`}
        description={<Link href="/khata" className="inline-flex items-center gap-1 hover:underline"><ArrowLeft className="h-3 w-3" /> Sab khate</Link>}
        actions={
          <>
            <Button variant="outline" className="text-destructive hover:text-destructive" onClick={deleteCustomer}><Trash2 /> Delete</Button>
            <Button variant="outline" asChild><Link href={`/customers/${c.id}`}><User /> Profile</Link></Button>
            <Button variant="outline" onClick={exportPdf}><FileDown /> PDF</Button>
            <Button variant="success" onClick={() => setCharge({ billNo: "", amount: "", paid: "", note: "", date: toDateInput() })}><FilePlus2 /> Udhaar Diya (Lena hai)</Button>
            <Button onClick={() => setPay({ amount: "", method: "CASH", note: "", date: toDateInput() })}><Wallet /> Paise Mile (Jama)</Button>
          </>
        }
      />
      <div className="space-y-5 p-6">
        {/* ---- customer + hisaab ---- */}
        <div className="grid gap-4 lg:grid-cols-[1.1fr_1fr_1fr_1.3fr]">
          <Card>
            <div className="flex items-start gap-4 p-5">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-primary text-xl font-bold text-primary-foreground shadow-md">
                {c.name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || "?"}
              </div>
              <div className="min-w-0 space-y-1 text-sm">
                <div className="truncate text-base font-bold">{c.name}</div>
                {c.phone || c.phone2 ? (
                  [c.phone, c.phone2].filter(Boolean).map((n, i) => (
                    <div key={i} className="flex items-center gap-1.5 font-medium"><Phone className="h-3.5 w-3.5 text-muted-foreground" /> {prettyPhone(n)}</div>
                  ))
                ) : (
                  <div className="text-muted-foreground">No phone</div>
                )}
                {c.address && <div className="flex items-center gap-1.5 text-muted-foreground"><MapPin className="h-3.5 w-3.5" /> {c.address}</div>}
                {c.vehicles.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {c.vehicles.map((v) => <Link key={v.id} href={`/vehicles/${v.id}`} className="hover:opacity-75"><Plate number={v.number} className="text-xs" /></Link>)}
                  </div>
                )}
              </div>
            </div>
          </Card>

          <StatCard tone="success" icon={<ArrowUpRight className="h-5 w-5" />} label="Kul Udhaar Diya (Lena)" value={formatRs(totalNaam)} sub={`${rows.filter((r) => r.naam > 0).length} entries`} />
          <StatCard tone="destructive" icon={<ArrowDownLeft className="h-5 w-5" />} label="Kul Paise Mile (Jama)" value={formatRs(totalJama)} sub={`${rows.filter((r) => r.kind === "PAYMENT").length} payment`} />

          <Card className={cn("overflow-hidden", c.balance < 0 ? "border-destructive/40" : "border-success/40")}>
            <div className={cn("h-1.5", c.balance < 0 ? "bg-destructive" : "bg-success")} />
            <div className={cn("space-y-2 p-5 pt-4", c.balance < 0 ? "tint-destructive" : "tint-success")}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium text-muted-foreground">{c.balance > 0 ? "Total (Lena hai)" : c.balance < 0 ? "Dena hai (extra mile)" : "Hisaab saaf"}</span>
                <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold", c.balance < 0 ? "bg-destructive/15 text-destructive" : "bg-success/15 text-success")}>
                  {c.balance > 0 ? "Baqi" : c.balance < 0 ? "Agle udhaar se katega" : <><Check className="h-3 w-3" strokeWidth={3} /> Clear</>}
                </span>
              </div>
              <div className={cn("text-3xl font-black", c.balance < 0 ? "text-destructive" : "text-success")}>{totalText(c.balance)}</div>
              {c.balance > 0 && c.udhaarDueDate && (
                <div className={cn("flex items-center gap-1 text-xs", new Date(c.udhaarDueDate).getTime() < new Date().setHours(0, 0, 0, 0) ? "font-bold text-destructive" : "text-muted-foreground")}>
                  <CalendarClock className="h-3.5 w-3.5" /> Wapsi: {formatDate(c.udhaarDueDate)}
                </div>
              )}
              {totalNaam > 0 && (
                <div>
                  <div className="h-2 overflow-hidden rounded-full bg-muted">
                    <div className="h-full rounded-full bg-success transition-all" style={{ width: `${Math.min(100, (totalJama / totalNaam) * 100)}%` }} />
                  </div>
                  <div className="mt-1 text-[11px] text-muted-foreground">{Math.min(100, Math.round((totalJama / totalNaam) * 100))}% wasool ho chuka</div>
                </div>
              )}
            </div>
          </Card>
        </div>

        {/* ---- register ---- */}
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center gap-3 border-b px-5 py-3">
            <NotebookPen className="h-5 w-5 text-primary" />
            <div className="text-base font-bold">Khata</div>
            <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground">{rows.length} entries</span>
            <div className="ml-auto flex items-center gap-3 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-success" /> Udhaar diya = lena hai</span>
              <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-destructive" /> Paise mile</span>
            </div>
          </div>

          {rows.length === 0 ? (
            <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-muted text-muted-foreground"><NotebookPen className="h-8 w-8" /></div>
              <div className="text-base font-semibold">Abhi koi entry nahi</div>
              <div className="text-sm text-muted-foreground">Maal udhaar diya ho to Udhaar Diya, paise mile hon to Paise Mile se shuru karein.</div>
              <div className="flex gap-2">
                <Button variant="success" onClick={() => setCharge({ billNo: "", amount: "", paid: "", note: "", date: toDateInput() })}><FilePlus2 /> Udhaar Diya</Button>
                <Button onClick={() => setPay({ amount: "", method: "CASH", note: "", date: toDateInput() })}><Wallet /> Paise Mile</Button>
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-muted/60 text-left text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    <th className="w-10 px-3 py-2.5 text-center">#</th>
                    <th className="w-28 px-3 py-2.5">Tareekh</th>
                    <th className="px-3 py-2.5">Tafseel</th>
                    <th className="w-28 px-3 py-2.5">Bill No</th>
                    <th className="w-36 px-3 py-2.5 text-right text-success">Udhaar Diya</th>
                    <th className="w-32 px-3 py-2.5 text-right text-destructive">Paise Mile</th>
                    <th className="w-36 px-3 py-2.5 text-right">Total</th>
                    <th className="w-20 px-3 py-2.5" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => {
                    const kind = KIND[r.kind];
                    const d = new Date(r.date);
                    return (
                      <tr key={r.key} className="border-t transition-colors odd:bg-card even:bg-muted/20 hover:bg-primary/5">
                        <td className="px-3 py-2.5 text-center text-xs text-muted-foreground">{i + 1}</td>
                        <td className="whitespace-nowrap px-3 py-2.5">
                          <div className="font-semibold">{d.getDate()} {MONTHS[d.getMonth()]}</div>
                          <div className="text-[11px] text-muted-foreground">{d.getFullYear()}</div>
                        </td>
                        <td className="px-3 py-2.5">
                          <span className={cn("mb-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide", kind.cls)}>
                            {kind.icon} {kind.label}
                          </span>
                          <div className="text-xs leading-relaxed">{r.detail}</div>
                        </td>
                        <td className="px-3 py-2.5">
                          {r.billNo ? <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">{r.billNo}</span> : <span className="text-muted-foreground">-</span>}
                        </td>
                        <td className="px-3 py-2.5 text-right font-semibold text-success">{r.naam ? formatRs(r.naam, { prefix: false }) : ""}</td>
                        <td className="px-3 py-2.5 text-right font-semibold text-destructive">{r.jama ? formatRs(r.jama, { prefix: false }) : ""}</td>
                        <td className="px-3 py-2.5 text-right">
                          <span className={cn("inline-block rounded-md px-2 py-0.5 font-bold", r.total > 0 ? "bg-success/10 text-success" : r.total < 0 ? "bg-destructive/10 text-destructive" : "text-muted-foreground")}>
                            {totalText(r.total)}
                          </span>
                          {r.total < 0 && <div className="mt-0.5 text-[10px] text-destructive">agle udhaar se katega</div>}
                        </td>
                        <td className="whitespace-nowrap px-2 py-2.5 text-right">
                          {r.edit && (
                            <button className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-primary/10 hover:text-primary" title="Entry theek karein (edit)" onClick={() => editEntry(r)}>
                              <Pencil className="h-4 w-4" />
                            </button>
                          )}
                          {r.deletable && (
                            <button className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive" title="Ghalat entry delete karein" onClick={() => setDel(r)}>
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className={cn("border-t-2 font-bold", c.balance < 0 ? "tint-destructive" : "tint-success")}>
                    <td className="px-3 py-3" colSpan={4}>
                      <div className="text-sm uppercase tracking-wide">Total Hisaab</div>
                      <div className="text-[11px] font-normal text-muted-foreground">Sab entries ka jor (latest)</div>
                    </td>
                    <td className="px-3 py-3 text-right text-success">{formatRs(totalNaam, { prefix: false })}</td>
                    <td className="px-3 py-3 text-right text-destructive">{formatRs(totalJama, { prefix: false })}</td>
                    <td className="px-3 py-3 text-right">
                      <span className={cn("inline-block rounded-lg px-3 py-1 text-lg font-black text-white shadow-sm", c.balance < 0 ? "bg-destructive" : "bg-success")}>
                        {totalText(c.balance)}
                      </span>
                    </td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
          <p className="border-t bg-muted/20 px-5 py-2 text-xs text-muted-foreground">POS ke udhaar wale bill yahan khud aa jaate hain. Pura cash wale bill khate mein nahi aate.</p>
        </Card>
      </div>

      {/* Payment received (Jama) */}
      <Dialog open={!!pay} onOpenChange={(o) => !o && setPay(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{pay?.editId ? "Payment theek karein" : "Paise Mile (Jama)"}: {c.name}</DialogTitle>
            <DialogDescription>Customer se paise liye: raqam khate se kat jayegi. Abhi total: {totalText(c.balance)}</DialogDescription>
          </DialogHeader>
          {pay && (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Raqam *" className="col-span-2">
                <div className="flex gap-2">
                  <Input type="number" min="0" autoFocus className="h-11 text-lg" value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} onKeyDown={(e) => e.key === "Enter" && submitPay()} />
                  <Button variant="outline" className="h-11" onClick={() => setPay({ ...pay, amount: String(Math.max(0, c.balance)) })}>Pura total</Button>
                </div>
              </Field>
              <Field label="Tareekh"><Input type="date" value={pay.date} onChange={(e) => setPay({ ...pay, date: e.target.value })} /></Field>
              <Field label="Tareeqa">
                <NativeSelect value={pay.method} onChange={(e) => setPay({ ...pay, method: e.target.value })}>
                  <option value="CASH">Cash</option>
                  <option value="BANK">Bank</option>
                  <option value="JAZZCASH">JazzCash</option>
                  <option value="EASYPAISA">EasyPaisa</option>
                </NativeSelect>
              </Field>
              <Field label="Tafseel" className="col-span-2"><Input value={pay.note} onChange={(e) => setPay({ ...pay, note: e.target.value })} /></Field>
              {payAmt > 0 && (
                <div className="col-span-2 rounded-md bg-muted px-3 py-2 text-sm">
                  Payment ke baad total: <b>{totalText(round2(c.balance - payAmt - (pay.prev ?? 0)))}</b>
                </div>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setPay(null)}>Cancel</Button>
            <Button onClick={submitPay} disabled={busy}>{pay?.editId ? "Save" : "Jama karein"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Udhaar (Naam) written by hand */}
      <Dialog open={!!charge} onOpenChange={(o) => !o && setCharge(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{charge?.editId ? "Udhaar entry theek karein" : "Udhaar Diya (Lena hai)"}: {c.name}</DialogTitle>
            <DialogDescription>Udhaar seedha khate mein likhein, jaise purane register ki entry. Gaari ki service ka bill POS se banayein: us ka udhaar khud yahan aa jata hai.</DialogDescription>
          </DialogHeader>
          {charge && (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Tareekh"><Input type="date" value={charge.date} onChange={(e) => setCharge({ ...charge, date: e.target.value })} /></Field>
              <Field label="Bill No"><Input value={charge.billNo} onChange={(e) => setCharge({ ...charge, billNo: e.target.value })} /></Field>
              <Field label="Udhaar ki raqam *"><Input type="number" min="0" autoFocus className="h-11 text-lg" value={charge.amount} onChange={(e) => setCharge({ ...charge, amount: e.target.value })} /></Field>
              <Field label="Usi waqt liye (agar liye)"><Input type="number" min="0" className="h-11 text-lg" value={charge.paid} onChange={(e) => setCharge({ ...charge, paid: e.target.value })} placeholder="0" /></Field>
              <Field label="Tafseel" className="col-span-2">
                <Input value={charge.note} onChange={(e) => setCharge({ ...charge, note: e.target.value })} placeholder="e.g. 4L oil + filter" />
              </Field>
              <div className="col-span-2 flex flex-wrap items-center gap-2">
                {!charge.editId && (
                  <Button size="sm" variant="outline" onClick={() => setCharge({ ...charge, note: "Purana baqaya (register se)", billNo: "" })}>Purana baqaya (opening)</Button>
                )}
                {chAmt > 0 && (
                  <span className="ml-auto text-sm">
                    Entry ke baad total: <b>{totalText(round2(c.balance + chAmt - chPaid - (charge.prev ?? 0)))}</b>
                  </span>
                )}
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setCharge(null)}>Cancel</Button>
            <Button variant="success" onClick={submitCharge} disabled={busy}>{charge?.editId ? "Save" : "Khate mein likhein"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!del} onOpenChange={(o) => !o && setDel(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Entry delete karein?</DialogTitle>
            <DialogDescription>
              {del && <>{formatDate(del.date)}: {del.detail} ({del.naam ? `Udhaar ${formatRs(del.naam)}` : `Jama ${formatRs(del.jama)}`}). Total khud theek ho jayega.</>}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDel(null)}>Cancel</Button>
            <Button variant="destructive" onClick={submitDelete} disabled={busy}><Trash2 /> Delete</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
