"use client";
import { useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { ArrowDownLeft, ArrowLeft, ArrowUpRight, Check, FileDown, FilePlus2, MapPin, NotebookPen, PackagePlus, Pencil, Phone, RotateCcw, Trash2, Truck, User, Wallet } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { askConfirm } from "@/components/ui-guard";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/input";
import { api, useApi } from "@/lib/api-client";
import { buildLedgerPdf } from "@/lib/pdf";
import { cn, formatDate, formatNum, formatRs, prettyPhone, round2, toDateInput } from "@/lib/utils";
import type { Settings, StockMovement, Supplier, SupplierTransaction } from "@/lib/types";
import { PageLoader } from "@/components/page-loader";

type Txn = SupplierTransaction & {
  stockMovements: (StockMovement & { product: { name: string; brand: string | null; type: string; packSizeLiters: number | null } })[];
};
type SupplierDetail = Supplier & { transactions: Txn[] };
type Row = Txn & { naam: number; jama: number; baqaya: number; detail: string };

const itemsSummary = (t: Txn) =>
  t.stockMovements
    .map((m) => {
      const q = Math.abs(m.quantity);
      const oil = m.product.type === "OIL";
      const qty = oil && m.product.packSizeLiters ? `${formatNum(q / m.product.packSizeLiters, 2)}×${m.product.packSizeLiters}L` : `${formatNum(q, 2)} pcs`;
      return `${m.product.brand ? m.product.brand + " " : ""}${m.product.name} (${qty})`;
    })
    .join(", ");

/** Text for the "Tafseel" column, like the register. */
function detailOf(t: Txn) {
  const items = itemsSummary(t);
  if (t.type === "PURCHASE") {
    const parts = [items || t.note || "Maal / Bill"];
    if (items && t.note) parts.push(t.note);
    if (t.paidAmount > 0) parts.push(`(${formatRs(t.paidAmount)} usi waqt diye)`);
    return parts.join(" — ");
  }
  if (t.type === "PAYMENT") return `Payment${t.note ? ` — ${t.note}` : ""}`;
  if (t.type === "RETURN") return t.note ?? "Maal wapas";
  return t.note ?? "Adjustment";
}

/** Baqaya: positive = we owe the supplier, negative (minus) = extra paid, adjusted in the next bill. */
const baqayaText = (b: number) => (b < 0 ? `- ${formatRs(-b)}` : formatRs(b));

/** Entry type chip in the register. */
const KIND: Record<string, { label: string; cls: string; icon: React.ReactNode }> = {
  PURCHASE: { label: "Maal / Bill", cls: "bg-destructive/10 text-destructive", icon: <ArrowDownLeft className="h-3 w-3" /> },
  PAYMENT: { label: "Payment", cls: "bg-success/10 text-success", icon: <ArrowUpRight className="h-3 w-3" /> },
  RETURN: { label: "Maal wapas", cls: "bg-amber-500/15 text-amber-700", icon: <RotateCcw className="h-3 w-3" /> },
  ADJUSTMENT: { label: "Adjustment", cls: "bg-muted text-muted-foreground", icon: null },
};

function StatCard({ icon, tone, label, value, sub }: { icon: React.ReactNode; tone: "destructive" | "success"; label: string; value: string; sub?: string }) {
  return (
    <Card className={cn(tone === "destructive" ? "border-destructive/25" : "border-success/25")}>
      <CardContent className="flex items-center gap-4 pt-5">
        <div className={cn("flex h-12 w-12 shrink-0 items-center justify-center rounded-full", tone === "destructive" ? "bg-destructive/10 text-destructive" : "bg-success/10 text-success")}>
          {icon}
        </div>
        <div className="min-w-0">
          <div className="text-xs font-medium text-muted-foreground">{label}</div>
          <div className={cn("text-2xl font-black", tone === "destructive" ? "text-destructive" : "text-success")}>{value}</div>
          {sub && <div className="text-[11px] text-muted-foreground">{sub}</div>}
        </div>
      </CardContent>
    </Card>
  );
}

export default function SupplierDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { data: s, reload } = useApi<SupplierDetail>(`/api/suppliers/${id}`);
  const { data: settings } = useApi<Settings>("/api/settings");
  const router = useRouter();
  /** editId set = editing an existing entry (prev = its old effect on the balance) */
  const [pay, setPay] = useState<{ amount: string; note: string; date: string; editId?: number; prev?: number } | null>(null);
  const [bill, setBill] = useState<{ billNo: string; amount: string; paid: string; note: string; date: string; editId?: number; fromStock?: boolean; prev?: number } | null>(null);
  const [edit, setEdit] = useState<{ name: string; contactPerson: string; phone: string; address: string } | null>(null);
  const [del, setDel] = useState<Row | null>(null);
  const [busy, setBusy] = useState(false);

  /** Oldest first with running balance — same order as the khata register. */
  const { rows, totalNaam, totalJama } = useMemo(() => {
    if (!s) return { rows: [] as Row[], totalNaam: 0, totalJama: 0 };
    // by calendar day, then in the order the entries were made (same day = entry order)
    const day = (d: string) => {
      const x = new Date(d);
      return x.getFullYear() * 10000 + (x.getMonth() + 1) * 100 + x.getDate();
    };
    const asc = [...s.transactions].sort((a, b) => day(a.date) - day(b.date) || a.id - b.id);
    // start from whatever balance existed before the first entry, so the last row always equals the real balance
    let bal = round2(s.balance - asc.reduce((x, t) => x + t.balanceDelta, 0));
    let n = 0;
    let j = 0;
    const out = asc.map((t) => {
      const naam = t.type === "PURCHASE" ? t.totalBill : Math.max(t.balanceDelta, 0);
      const jama = round2(naam - t.balanceDelta);
      bal = round2(bal + t.balanceDelta);
      n += naam;
      j += jama;
      return { ...t, naam, jama, baqaya: bal, detail: detailOf(t) };
    });
    return { rows: out, totalNaam: round2(n), totalJama: round2(j) };
  }, [s]);

  if (!s) return <PageLoader text="Khata load ho raha hai" />;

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
    const body = { amount: Number(pay.amount), note: pay.note, date: pay.date };
    run(
      () => (pay.editId ? api(`/api/suppliers/${id}/transactions/${pay.editId}`, { method: "PATCH", body }) : api(`/api/suppliers/${id}/payments`, { body })),
      pay.editId ? "Payment theek ho gayi" : "Payment khata mein jama ho gayi",
      () => setPay(null),
    );
  };

  const submitBill = () => {
    if (!bill || !(Number(bill.amount) > 0)) return toast.error("Bill ki raqam likhein");
    const body = { billNo: bill.billNo, amount: Number(bill.amount), paid: Number(bill.paid) || 0, note: bill.note, date: bill.date };
    run(
      () => (bill.editId ? api(`/api/suppliers/${id}/transactions/${bill.editId}`, { method: "PATCH", body }) : api(`/api/suppliers/${id}/bills`, { body })),
      bill.editId ? "Bill theek ho gaya" : "Bill khata mein likh diya",
      () => setBill(null),
    );
  };

  /** open the matching dialog filled with this entry */
  const editEntry = (r: Row) => {
    const common = { note: r.note ?? "", date: toDateInput(new Date(r.date)), editId: r.id, prev: r.balanceDelta };
    if (r.type === "PAYMENT") setPay({ ...common, amount: String(r.paidAmount) });
    else setBill({ ...common, billNo: r.billNo ?? "", amount: String(r.totalBill), paid: r.paidAmount ? String(r.paidAmount) : "", fromStock: r.stockMovements.length > 0 });
  };

  const deleteSupplier = async () => {
    const msg = `"${s.name}" aur is ka poora khata (${rows.length} entries${s.balance ? `, total ${baqayaText(s.balance)}` : ""}) delete ho jayega. Stock mein aaya maal waisa hi rahega.`;
    if (!(await askConfirm(msg, { okLabel: "Supplier delete karein" }))) return;
    try {
      await api(`/api/suppliers/${id}`, { method: "DELETE" });
      toast.success("Supplier delete ho gaya");
      router.push("/suppliers");
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const submitEdit = () => {
    if (!edit) return;
    run(() => api(`/api/suppliers/${id}`, { method: "PATCH", body: edit }), "Supplier updated", () => setEdit(null));
  };

  const submitDelete = () => {
    if (!del) return;
    run(() => api(`/api/suppliers/${id}/transactions/${del.id}`, { method: "DELETE" }), "Entry delete ho gayi", () => setDel(null));
  };

  const exportPdf = () => {
    const doc = buildLedgerPdf(
      { title: "SUPPLIER KHATA", name: s.name, phone: s.phone, balance: s.balance, balanceLabel: s.balance < 0 ? "Extra diye (minus)" : "Total (Dena hai)" },
      rows.map((r) => ({
        date: r.date,
        description: `${r.billNo ? `Bill #${r.billNo} — ` : ""}${r.detail}`,
        debit: r.naam,
        credit: r.jama,
        balance: r.baqaya,
      })),
      { shopName: settings?.shopName ?? "BASIT OIL STORE", shopTagline: settings?.shopTagline, shopAddress: settings?.shopAddress, shopPhone: settings?.shopPhone },
      {
        debitLabel: "Naam (Maal)",
        creditLabel: "Jama (Paise)",
        showTotals: true,
        balanceColLabel: "Total",
        extra: [["Kul Maal", formatRs(totalNaam)], ["Kul Jama", formatRs(totalJama)]],
      },
    );
    doc.save(`khata-${s.name.replace(/[^\w-]+/g, "_")}.pdf`);
  };

  const payAmt = Number(pay?.amount) || 0;
  const billAmt = Number(bill?.amount) || 0;
  const billPaid = Number(bill?.paid) || 0;

  return (
    <div>
      <PageHeader
        title={`Khata: ${s.name}`}
        description={<Link href="/suppliers" className="inline-flex items-center gap-1 hover:underline"><ArrowLeft className="h-3 w-3" /> All suppliers</Link>}
        actions={
          <>
            <Button variant="outline" className="text-destructive hover:text-destructive" onClick={deleteSupplier}><Trash2 /> Delete</Button>
            <Button variant="outline" onClick={() => setEdit({ name: s.name, contactPerson: s.contactPerson ?? "", phone: s.phone ?? "", address: s.address ?? "" })}><Pencil /> Edit</Button>
            <Button variant="outline" onClick={exportPdf}><FileDown /> PDF</Button>
            <Button variant="destructive" onClick={() => setBill({ billNo: "", amount: "", paid: "", note: "", date: toDateInput() })}><FilePlus2 /> Bill Entry (Naam)</Button>
            <Button variant="success" onClick={() => setPay({ amount: "", note: "", date: toDateInput() })}><Wallet /> Payment (Jama)</Button>
          </>
        }
      />
      <div className="space-y-5 p-6">
        {/* ---- supplier + hisaab ---------------------------------------------- */}
        <div className="grid gap-4 lg:grid-cols-[1.1fr_1fr_1fr_1.3fr]">
          <Card>
            <CardContent className="flex items-start gap-4 pt-5">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-md">
                <Truck className="h-7 w-7" />
              </div>
              <div className="min-w-0 space-y-1 text-sm">
                <div className="truncate text-base font-bold">{s.name}</div>
                {s.contactPerson && <div className="flex items-center gap-1.5 text-muted-foreground"><User className="h-3.5 w-3.5" /> {s.contactPerson}</div>}
                <div className="flex items-center gap-1.5 font-medium"><Phone className="h-3.5 w-3.5 text-muted-foreground" /> {s.phone ? prettyPhone(s.phone) : <span className="text-muted-foreground">No phone</span>}</div>
                {s.address && <div className="flex items-center gap-1.5 text-muted-foreground"><MapPin className="h-3.5 w-3.5" /> {s.address}</div>}
              </div>
            </CardContent>
          </Card>

          <StatCard
            icon={<PackagePlus className="h-5 w-5" />}
            tone="destructive"
            label="Kul Maal Liya (Naam)"
            value={formatRs(totalNaam)}
            sub={`${rows.filter((r) => r.type === "PURCHASE").length} bill`}
          />
          <StatCard
            icon={<Wallet className="h-5 w-5" />}
            tone="success"
            label="Kul Paise Diye (Jama)"
            value={formatRs(totalJama)}
            sub={`${rows.filter((r) => r.type === "PAYMENT").length} payment`}
          />

          <Card className={cn("overflow-hidden", s.balance > 0 ? "border-destructive/40" : "border-success/40")}>
            <div className={cn("h-1.5", s.balance > 0 ? "bg-destructive" : "bg-success")} />
            <CardContent className={cn("space-y-2 pt-4", s.balance > 0 ? "tint-destructive" : "tint-success")}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium text-muted-foreground">
                  {s.balance > 0 ? "Total (Dena hai)" : s.balance < 0 ? "Extra diye" : "Hisaab saaf"}
                </span>
                <span
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold",
                    s.balance > 0 ? "bg-destructive/15 text-destructive" : "bg-success/15 text-success",
                  )}
                >
                  {s.balance > 0 ? "Baqi" : <><Check className="h-3 w-3" strokeWidth={3} /> {s.balance < 0 ? "Agle bill se katega" : "Clear"}</>}
                </span>
              </div>
              <div className={cn("text-3xl font-black", s.balance > 0 ? "text-destructive" : "text-success")}>{baqayaText(s.balance)}</div>
              {totalNaam > 0 && (
                <div>
                  <div className="h-2 overflow-hidden rounded-full bg-muted">
                    <div className="h-full rounded-full bg-success transition-all" style={{ width: `${Math.min(100, (totalJama / totalNaam) * 100)}%` }} />
                  </div>
                  <div className="mt-1 text-[11px] text-muted-foreground">{formatNum(Math.min(100, (totalJama / totalNaam) * 100), 0)}% ada ho chuka</div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* ---- khata register ------------------------------------------------- */}
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center gap-3 border-b px-5 py-3">
            <NotebookPen className="h-5 w-5 text-primary" />
            <div className="text-base font-bold">Khata</div>
            <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground">{rows.length} entries</span>
            <div className="ml-auto flex items-center gap-3 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-destructive" /> Naam = maal liya</span>
              <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-success" /> Jama = paise diye</span>
            </div>
          </div>

          {rows.length === 0 ? (
            <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-muted text-muted-foreground"><NotebookPen className="h-8 w-8" /></div>
              <div className="text-base font-semibold">Abhi koi entry nahi</div>
              <div className="text-sm text-muted-foreground">Maal liya ho to Bill Entry, paise diye hon to Payment se shuru karein.</div>
              <div className="flex gap-2">
                <Button variant="destructive" onClick={() => setBill({ billNo: "", amount: "", paid: "", note: "", date: toDateInput() })}><FilePlus2 /> Bill Entry</Button>
                <Button variant="success" onClick={() => setPay({ amount: "", note: "", date: toDateInput() })}><Wallet /> Payment</Button>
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
                    <th className="w-24 px-3 py-2.5">Bill No</th>
                    <th className="w-32 px-3 py-2.5 text-right text-destructive">Naam (Maal)</th>
                    <th className="w-32 px-3 py-2.5 text-right text-success">Jama (Paise)</th>
                    <th className="w-36 px-3 py-2.5 text-right">Total</th>
                    <th className="w-20 px-3 py-2.5" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => {
                    const kind = KIND[r.type] ?? KIND.ADJUSTMENT;
                    const d = new Date(r.date);
                    return (
                      <tr key={r.id} className="group border-t transition-colors odd:bg-card even:bg-muted/20 hover:bg-primary/5">
                        <td className="px-3 py-2.5 text-center text-xs text-muted-foreground">{i + 1}</td>
                        <td className="whitespace-nowrap px-3 py-2.5">
                          <div className="font-semibold">{d.getDate()} {d.toLocaleDateString("en-GB", { month: "short" })}</div>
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
                        <td className="px-3 py-2.5 text-right font-semibold text-destructive">{r.naam ? formatRs(r.naam, { prefix: false }) : ""}</td>
                        <td className="px-3 py-2.5 text-right font-semibold text-success">{r.jama ? formatRs(r.jama, { prefix: false }) : ""}</td>
                        <td className="px-3 py-2.5 text-right">
                          <span className={cn("inline-block rounded-md px-2 py-0.5 font-bold", r.baqaya > 0 ? "bg-destructive/10 text-destructive" : r.baqaya < 0 ? "bg-success/10 text-success" : "text-muted-foreground")}>
                            {baqayaText(r.baqaya)}
                          </span>
                          {r.baqaya < 0 && <div className="mt-0.5 text-[10px] text-success">agle bill se katenge</div>}
                        </td>
                        <td className="whitespace-nowrap px-2 py-2.5 text-right">
                          {(r.type === "PAYMENT" || r.type === "PURCHASE") && (
                            <button className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-primary/10 hover:text-primary" title="Entry theek karein (edit)" onClick={() => editEntry(r)}>
                              <Pencil className="h-4 w-4" />
                            </button>
                          )}
                          {r.stockMovements.length === 0 && (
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
                  <tr className={cn("border-t-2 font-bold", s.balance > 0 ? "tint-destructive" : "tint-success")}>
                    <td className="px-3 py-3" colSpan={4}>
                      <div className="text-sm uppercase tracking-wide">Total Hisaab</div>
                      <div className="text-[11px] font-normal text-muted-foreground">Sab entries ka jor (latest)</div>
                    </td>
                    <td className="px-3 py-3 text-right text-destructive">{formatRs(totalNaam, { prefix: false })}</td>
                    <td className="px-3 py-3 text-right text-success">{formatRs(totalJama, { prefix: false })}</td>
                    <td className="px-3 py-3 text-right">
                      <span className={cn("inline-block rounded-lg px-3 py-1 text-lg font-black text-white shadow-sm", s.balance > 0 ? "bg-destructive" : "bg-success")}>
                        {baqayaText(s.balance)}
                      </span>
                    </td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </Card>
      </div>

      {/* Payment (Jama) — no goods needed */}
      <Dialog open={!!pay} onOpenChange={(o) => !o && setPay(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{pay?.editId ? "Payment theek karein" : "Payment (Jama)"}: {s.name}</DialogTitle>
            <DialogDescription>{pay?.editId ? "Raqam, tareekh ya tafseel badlein. Total khud theek ho jayega." : "Baghair maal liye paise diye: raqam khate se kat jayegi."} Abhi baqaya: {baqayaText(s.balance)}</DialogDescription>
          </DialogHeader>
          {pay && (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Raqam *" className="col-span-2">
                <div className="flex gap-2">
                  <Input type="number" min="0" autoFocus className="h-11 text-lg" value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} onKeyDown={(e) => e.key === "Enter" && submitPay()} />
                  <Button variant="outline" className="h-11" onClick={() => setPay({ ...pay, amount: String(Math.max(0, s.balance)) })}>Pura baqaya</Button>
                </div>
              </Field>
              <Field label="Tareekh"><Input type="date" value={pay.date} onChange={(e) => setPay({ ...pay, date: e.target.value })} /></Field>
              <Field label="Tafseel"><Input value={pay.note} onChange={(e) => setPay({ ...pay, note: e.target.value })} placeholder="Cash / cheque # / bank" /></Field>
              {payAmt > 0 && (
                <div className="col-span-2 rounded-md bg-muted px-3 py-2 text-sm">
                  Payment ke baad baqaya: <b>{baqayaText(round2(s.balance - payAmt - (pay.prev ?? 0)))}</b>
                </div>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setPay(null)}>Cancel</Button>
            <Button variant="success" onClick={submitPay} disabled={busy}>{pay?.editId ? "Save" : "Jama karein"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Bill (Naam) — written straight into the khata, no stock-in */}
      <Dialog open={!!bill} onOpenChange={(o) => !o && setBill(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{bill?.editId ? "Bill theek karein" : "Bill Entry (Naam)"}: {s.name}</DialogTitle>
            <DialogDescription>
              {bill?.fromStock
                ? "Yeh bill Stock In se aaya hai: bill ki raqam maal se judi hai. Usi waqt diye paise, bill no, tareekh aur tafseel badal sakte hain."
                : bill?.editId
                  ? "Raqam, tareekh ya tafseel badlein. Total khud theek ho jayega."
                  : "Supplier ka bill seedha khate mein likhein, jaise purane register ki entry. Stock ke saath maal lena ho to Inventory → Stock In istemal karein."}
            </DialogDescription>
          </DialogHeader>
          {bill && (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Tareekh"><Input type="date" value={bill.date} onChange={(e) => setBill({ ...bill, date: e.target.value })} /></Field>
              <Field label="Bill No"><Input value={bill.billNo} onChange={(e) => setBill({ ...bill, billNo: e.target.value })} placeholder="e.g. 32464" /></Field>
              <Field label="Bill ki raqam *"><Input type="number" min="0" autoFocus={!bill.fromStock} disabled={bill.fromStock} className="h-11 text-lg" value={bill.amount} onChange={(e) => setBill({ ...bill, amount: e.target.value })} /></Field>
              <Field label="Usi waqt diye (agar diye)"><Input type="number" min="0" className="h-11 text-lg" value={bill.paid} onChange={(e) => setBill({ ...bill, paid: e.target.value })} placeholder="0" /></Field>
              <Field label="Tafseel" className="col-span-2">
                <Input value={bill.note} onChange={(e) => setBill({ ...bill, note: e.target.value })} placeholder="e.g. ZIC × 7 10W-40" />
              </Field>
              <div className="col-span-2 flex flex-wrap items-center gap-2">
                {!bill.editId && (
                  <Button size="sm" variant="outline" onClick={() => setBill({ ...bill, note: "Purana baqaya (register se)", billNo: "" })}>Purana baqaya (opening)</Button>
                )}
                {billAmt > 0 && (
                  <span className="ml-auto text-sm">
                    Entry ke baad baqaya: <b>{baqayaText(round2(s.balance + billAmt - billPaid - (bill.prev ?? 0)))}</b>
                  </span>
                )}
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setBill(null)}>Cancel</Button>
            <Button variant="destructive" onClick={submitBill} disabled={busy}>{bill?.editId ? "Save" : "Khate mein likhein"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!del} onOpenChange={(o) => !o && setDel(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Entry delete karein?</DialogTitle>
            <DialogDescription>
              {del && <>{formatDate(del.date)}: {del.detail} ({del.naam ? `Naam ${formatRs(del.naam)}` : `Jama ${formatRs(del.jama)}`}). Baqaya khud theek ho jayega.</>}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDel(null)}>Cancel</Button>
            <Button variant="destructive" onClick={submitDelete} disabled={busy}><Trash2 /> Delete</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!edit} onOpenChange={(o) => !o && setEdit(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Edit Supplier</DialogTitle></DialogHeader>
          {edit && (
            <div className="grid gap-3">
              <Field label="Supplier Name *"><Input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
              <Field label="Main Person Name"><Input value={edit.contactPerson} onChange={(e) => setEdit({ ...edit, contactPerson: e.target.value })} /></Field>
              <Field label="Supplier Contact"><Input value={edit.phone} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} /></Field>
              <Field label="Address"><Input value={edit.address} onChange={(e) => setEdit({ ...edit, address: e.target.value })} /></Field>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEdit(null)}>Cancel</Button>
            <Button onClick={submitEdit} disabled={busy}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
