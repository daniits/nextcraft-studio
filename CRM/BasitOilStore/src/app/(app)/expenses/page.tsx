"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Minus, Pencil, Plus, Printer, Receipt, Search, Trash2, Wallet } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { askConfirm } from "@/components/ui-guard";
import { Card, CardContent } from "@/components/ui/card";
import { DatePicker } from "@/components/date-picker";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, Input, NativeSelect } from "@/components/ui/input";
import { api, useApi, useDebounced } from "@/lib/api-client";
import { printExpenseBill, printExpenseSlip } from "@/lib/print-client";
import { EXPENSE_CATEGORIES } from "@/lib/schemas";
import { cn, formatDate, formatNum, formatRs, round2, toDateInput } from "@/lib/utils";
import type { Expense } from "@/lib/types";

interface ExpenseList {
  expenses: Expense[];
  unpaid: { category: string; paidTo: string | null; ids: number[]; qty: number; total: number; from: string; to: string }[];
  unpaidTotal: number;
  total: number;
  byCategory: { category: string; total: number; count: number; qty: number }[];
  usedCategories: string[];
}

interface FormValue {
  date: string;
  category: string;
  /** count × rate mode (chai, khana …) */
  useQty: boolean;
  qty: string;
  rate: string;
  /** direct amount mode (rent, bijli …) */
  amount: string;
  paidTo: string;
  method: string;
  note: string;
  /** on credit: paid later from Hisaab (chai parchi) */
  payLater: boolean;
  /** print a parchi after saving */
  printSlip: boolean;
}

const METHODS = ["CASH", "BANK", "EASYPAISA", "JAZZCASH"];

/** emoji per category (own categories get a generic one) */
const CAT_ICONS: Record<string, string> = {
  chai: "☕", khana: "🍛", "shop rent": "🏠", rent: "🏠", bijli: "⚡", gas: "🔥", salary: "👷",
  "petrol / transport": "⛽", petrol: "⛽", transport: "🚚", repair: "🔧", "mobile / internet": "📱", other: "📦",
};
const catIcon = (c: string) => CAT_ICONS[c.trim().toLowerCase()] ?? "🧾";
/** categories that are naturally counted: "2 chai", "3 khana" */
const QTY_CATEGORIES = ["Chai", "Khana"];
const QUICK_QTY = [1, 2, 3, 4, 5, 6, 8, 10];

/** Remember the last price-of-one per category (e.g. chai = Rs 50) on this computer. */
const rateKey = (c: string) => `expense.rate.${c.toLowerCase()}`;
const getRate = (c: string) => {
  try {
    return localStorage.getItem(rateKey(c)) ?? "";
  } catch {
    return "";
  }
};
const saveRate = (c: string, r: string) => {
  try {
    if (r) localStorage.setItem(rateKey(c), r);
  } catch {
    /* storage unavailable */
  }
};

const blank = (category = "Chai", date = toDateInput()): FormValue => ({
  date,
  category,
  useQty: QTY_CATEGORIES.includes(category),
  qty: "1",
  rate: "",
  amount: "",
  paidTo: "",
  method: "CASH",
  note: "",
  payLater: QTY_CATEGORIES.includes(category),
  printSlip: QTY_CATEGORIES.includes(category),
});

const totalOf = (v: FormValue) => (v.useQty ? round2(Number(v.qty || 0) * Number(v.rate || 0)) : Number(v.amount || 0));

/** Quick date ranges */
function range(kind: string): { from: string; to: string } {
  const now = new Date();
  const d = (y: number, m: number, day: number) => toDateInput(new Date(y, m, day));
  const today = toDateInput(now);
  switch (kind) {
    case "today":
      return { from: today, to: today };
    case "yesterday": {
      const y = toDateInput(new Date(now.getTime() - 86400000));
      return { from: y, to: y };
    }
    case "week": {
      const start = new Date(now);
      start.setDate(now.getDate() - 6);
      return { from: toDateInput(start), to: today };
    }
    case "lastMonth":
      return { from: d(now.getFullYear(), now.getMonth() - 1, 1), to: d(now.getFullYear(), now.getMonth(), 0) };
    case "month":
    default:
      return { from: d(now.getFullYear(), now.getMonth(), 1), to: today };
  }
}

const PERIODS = [
  { k: "today", l: "Aaj" },
  { k: "yesterday", l: "Kal" },
  { k: "week", l: "7 din" },
  { k: "month", l: "Is mahine" },
  { k: "lastMonth", l: "Pichla mahina" },
  { k: "custom", l: "Custom" },
];

export default function ExpensesPage() {
  const [period, setPeriod] = useState("today");
  const [custom, setCustom] = useState(range("month"));
  const [catFilter, setCatFilter] = useState("");
  const [q, setQ] = useState("");
  const dq = useDebounced(q);
  const { from, to } = period === "custom" ? custom : range(period);
  const { data, reload } = useApi<ExpenseList>(
    `/api/expenses?from=${from}&to=${to}&category=${encodeURIComponent(catFilter)}&q=${encodeURIComponent(dq)}`,
  );

  const [form, setForm] = useState<FormValue>(blank());
  const [saving, setSaving] = useState(false);
  const [edit, setEdit] = useState<{ id: number; value: FormValue } | null>(null);
  const amountRef = useRef<HTMLInputElement>(null);
  const rateRef = useRef<HTMLInputElement>(null);

  // load remembered chai rate on first render
  useEffect(() => {
    setForm((f) => ({ ...f, rate: getRate(f.category) }));
  }, []);

  const categories = useMemo(() => {
    const extra = (data?.usedCategories ?? []).filter((c) => !(EXPENSE_CATEGORIES as readonly string[]).includes(c));
    return [...EXPENSE_CATEGORIES, ...extra];
  }, [data?.usedCategories]);

  const pickCategory = (c: string) => {
    const counted = QTY_CATEGORIES.includes(c);
    setForm((f) => ({ ...f, category: c, useQty: counted, qty: "1", rate: getRate(c), amount: "", payLater: counted, printSlip: counted }));
    setTimeout(() => (QTY_CATEGORIES.includes(c) ? (getRate(c) ? null : rateRef.current?.focus()) : amountRef.current?.focus()), 0);
  };

  const payload = (v: FormValue) => ({
    date: v.date,
    category: v.category.trim(),
    quantity: v.useQty ? Number(v.qty) : null,
    unitPrice: v.useQty ? Number(v.rate) : null,
    amount: totalOf(v),
    paidTo: v.paidTo || null,
    method: v.method,
    note: v.note || null,
    isPaid: !v.payLater,
  });

  const validate = (v: FormValue) => {
    if (!v.category.trim()) return "Category select karein";
    if (v.useQty) {
      if (!(Number(v.qty) > 0)) return "Ginti likhein (kitni?)";
      if (!(Number(v.rate) > 0)) return `Ek ${v.category} ki qeemat likhein`;
    } else if (!(Number(v.amount) > 0)) return "Raqam likhein";
    return null;
  };

  const save = async () => {
    const err = validate(form);
    if (err) return toast.error(err);
    setSaving(true);
    try {
      const created = await api<Expense>("/api/expenses", { body: payload(form) });
      if (form.useQty) saveRate(form.category, form.rate);
      toast.success(
        (form.useQty
          ? `${formatNum(Number(form.qty))} ${form.category} × ${formatRs(Number(form.rate))} = ${formatRs(totalOf(form))}`
          : `${form.category}: ${formatRs(totalOf(form))}`) + (form.payLater ? " — hisaab mein jama" : " — save"),
      );
      if (form.printSlip) {
        const r = await printExpenseSlip(created.id);
        if (!r.ok) toast.error(`Parchi print nahi hui: ${r.error}`);
      }
      // keep category, rate, date & options for the next quick entry
      setForm((f) => ({ ...blank(f.category, f.date), rate: f.rate, payLater: f.payLater, printSlip: f.printSlip, paidTo: f.paidTo }));
      reload();
      (form.useQty ? null : amountRef.current)?.focus();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const saveEdit = async () => {
    if (!edit) return;
    const err = validate(edit.value);
    if (err) return toast.error(err);
    try {
      await api(`/api/expenses/${edit.id}`, { method: "PATCH", body: payload(edit.value) });
      toast.success("Expense update ho gaya");
      setEdit(null);
      reload();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const remove = async (e: Expense) => {
    if (!(await askConfirm(`${e.category}: ${formatRs(e.amount)} delete karein?`, { okLabel: "Delete" }))) return;
    await api(`/api/expenses/${e.id}`, { method: "DELETE" });
    toast.success("Delete ho gaya");
    reload();
  };

  // ---- Hisaab (unpaid parchiyan) → pay ---------------------------------------
  type UnpaidGroup = ExpenseList["unpaid"][number];
  const [pay, setPay] = useState<{ group: UnpaidGroup; method: string; printBill: boolean; busy: boolean } | null>(null);

  const doPay = async () => {
    if (!pay) return;
    setPay({ ...pay, busy: true });
    try {
      const r = await api<{ paid: number; total: number; ids: number[] }>("/api/expenses/pay", {
        body: { ids: pay.group.ids, method: pay.method },
      });
      toast.success(`${pay.group.paidTo ?? pay.group.category} ko ${formatRs(r.total)} de diye (${r.paid} parchiyan PAID)`);
      if (pay.printBill) {
        const p = await printExpenseBill(r.ids);
        if (!p.ok) toast.error(`Bill print nahi hua: ${p.error}`);
      }
      setPay(null);
      reload();
    } catch (e) {
      toast.error((e as Error).message);
      setPay((p) => (p ? { ...p, busy: false } : p));
    }
  };

  const printBill = async (ids: number[]) => {
    const r = await printExpenseBill(ids);
    if (r.ok) toast.success("Hisaab ka bill print ho gaya");
    else toast.error(`Print nahi hua: ${r.error}`);
  };

  const printSlip = async (id: number) => {
    const r = await printExpenseSlip(id);
    if (r.ok) toast.success("Parchi print ho gayi");
    else toast.error(`Print nahi hua: ${r.error}`);
  };

  const maxCat = Math.max(1, ...(data?.byCategory.map((c) => c.total) ?? [1]));
  const qtyLabel = (c: string) => c.toLowerCase();

  return (
    <div>
      <PageHeader title="Expenses (Kharcha)" description="Dukaan ke rozana kharche: chai, rent, bijli, salary waghera" />
      <div className="space-y-5 p-6">
        {/* ---- Quick add ------------------------------------------------- */}
        <Card className="overflow-visible">
          <div className="h-1.5 rounded-t-xl bg-gradient-to-r from-orange-500 to-amber-400" />
          <div className="flex items-center gap-3 px-6 pb-2 pt-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-500/10 text-orange-600"><Plus className="h-5 w-5" /></div>
            <div>
              <div className="text-base font-bold">Naya Kharcha</div>
              <div className="text-xs text-muted-foreground">Category chunein, raqam likhein, Enter dabayein</div>
            </div>
          </div>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {categories.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => pickCategory(c)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-sm font-medium transition-all",
                    form.category === c ? "border-primary bg-primary text-primary-foreground shadow-md" : "bg-card hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-sm",
                  )}
                >
                  <span className="text-base leading-none">{catIcon(c)}</span> {c}
                </button>
              ))}
            </div>

            <div onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void save(); } }} className="space-y-4">
              {form.useQty ? (
                /* ---- Count × price (chai) ---- */
                <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-amber-300/70 bg-gradient-to-br from-amber-50 to-orange-50 p-4">
                  <div>
                    <div className="mb-1.5 text-xs font-semibold text-amber-800">Kitni {qtyLabel(form.category)}?</div>
                    <div className="flex items-center overflow-hidden rounded-xl border bg-white shadow-sm">
                      <button type="button" className="flex h-12 w-12 items-center justify-center hover:bg-amber-50"
                        onClick={() => setForm({ ...form, qty: String(Math.max(1, Number(form.qty || 1) - 1)) })}><Minus className="h-4 w-4" /></button>
                      <input type="number" min="1" className="h-12 w-16 border-x text-center text-2xl font-black outline-none" value={form.qty}
                        onFocus={(e) => e.target.select()} onChange={(e) => setForm({ ...form, qty: e.target.value })} />
                      <button type="button" className="flex h-12 w-12 items-center justify-center hover:bg-amber-50"
                        onClick={() => setForm({ ...form, qty: String(Number(form.qty || 0) + 1) })}><Plus className="h-4 w-4" /></button>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1">
                      {QUICK_QTY.map((n) => (
                        <button key={n} type="button" onClick={() => setForm({ ...form, qty: String(n) })}
                          className={cn("h-7 min-w-7 rounded-full border bg-white px-2 text-xs font-bold transition-colors", Number(form.qty) === n ? "border-amber-500 bg-amber-500 text-white" : "hover:bg-amber-50")}>
                          {n}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="text-3xl font-light text-amber-400">×</div>
                  <div>
                    <div className="mb-1.5 text-xs font-semibold text-amber-800">Ek {qtyLabel(form.category)} ki qeemat</div>
                    <div className="flex items-center overflow-hidden rounded-xl border bg-white shadow-sm">
                      <span className="border-r bg-amber-50 px-3 text-sm font-semibold leading-[3rem] text-amber-700">Rs</span>
                      <input ref={rateRef} type="number" min="0" className="h-12 w-28 px-3 text-xl font-bold outline-none" placeholder="50" value={form.rate}
                        onFocus={(e) => e.target.select()} onChange={(e) => setForm({ ...form, rate: e.target.value })} />
                    </div>
                    <div className="mt-2 text-[11px] text-amber-700/80">Yaad rahegi, har dafa likhni nahi padegi</div>
                  </div>
                  <div className="text-3xl font-light text-amber-400">=</div>
                  <div className="rounded-xl bg-white px-5 py-3 shadow-sm">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Total</div>
                    <div className="text-3xl font-black text-orange-600">{formatRs(totalOf(form))}</div>
                  </div>
                  <button type="button" className="ml-auto rounded-full border border-amber-300 bg-white px-3 py-1 text-xs font-medium text-amber-800 hover:bg-amber-50" onClick={() => setForm({ ...form, useQty: false })}>
                    Seedha raqam likhein
                  </button>
                </div>
              ) : (
                <div className="flex flex-wrap items-end gap-3 rounded-2xl border bg-muted/20 p-4">
                  <div>
                    <div className="mb-1.5 text-xs font-semibold text-muted-foreground">Raqam *</div>
                    <div className="flex items-center overflow-hidden rounded-xl border bg-card shadow-sm">
                      <span className="border-r bg-muted/50 px-3 text-sm font-semibold leading-[3rem] text-muted-foreground">Rs</span>
                      <input ref={amountRef} autoFocus type="number" min="0" className="h-12 w-44 bg-transparent px-3 text-2xl font-black outline-none" placeholder="0"
                        value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
                    </div>
                  </div>
                  <button type="button" className="mb-2 rounded-full border bg-card px-3 py-1 text-xs font-medium hover:bg-accent" onClick={() => setForm({ ...form, useQty: true, rate: form.rate || getRate(form.category) })}>
                    Ginti × qeemat se likhein
                  </button>
                </div>
              )}

              <div className="grid gap-3 md:grid-cols-[1fr_1fr_1fr_220px]">
                <Field label="Category *">
                  <Input className="h-11" list="expense-cats" value={form.category} placeholder="Chai, Rent… ya apni likhein"
                    onChange={(e) => setForm({ ...form, category: e.target.value })} />
                  <datalist id="expense-cats">{categories.map((c) => <option key={c} value={c} />)}</datalist>
                </Field>
                <Field label="Kis ko diya (optional)">
                  <Input className="h-11" value={form.paidTo} placeholder="Chai wala, landlord…" onChange={(e) => setForm({ ...form, paidTo: e.target.value })} />
                </Field>
                <Field label="Note (optional)">
                  <Input className="h-11" value={form.note} placeholder="Tafseel" onChange={(e) => setForm({ ...form, note: e.target.value })} />
                </Field>
                <Field label="Tareekh">
                  <DatePicker className="[&>button]:h-11" value={form.date} max={toDateInput()} onChange={(v) => setForm({ ...form, date: v })} />
                </Field>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 border-t pt-4">
              <div className="flex overflow-hidden rounded-xl border">
                <button type="button" onClick={() => setForm({ ...form, payLater: false })}
                  className={cn("flex items-center gap-1.5 px-3.5 py-2 text-sm font-semibold transition-colors", !form.payLater ? "bg-success text-white" : "bg-card text-muted-foreground hover:bg-accent")}>
                  <Wallet className="h-4 w-4" /> Paise abhi diye
                </button>
                <button type="button" onClick={() => setForm({ ...form, payLater: true })}
                  className={cn("flex items-center gap-1.5 border-l px-3.5 py-2 text-sm font-semibold transition-colors", form.payLater ? "bg-destructive text-white" : "bg-card text-muted-foreground hover:bg-accent")}>
                  <Receipt className="h-4 w-4" /> Baad mein (hisaab mein)
                </button>
              </div>
              {!form.payLater && (
                <div className="flex overflow-hidden rounded-xl border text-xs">
                  {METHODS.map((m, i) => (
                    <button key={m} type="button" onClick={() => setForm({ ...form, method: m })}
                      className={cn("px-2.5 py-2 font-semibold transition-colors", i > 0 && "border-l", form.method === m ? "bg-primary text-primary-foreground" : "bg-card hover:bg-accent")}>
                      {m}
                    </button>
                  ))}
                </div>
              )}
              <label className={cn("flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm transition-colors", form.printSlip ? "border-primary/40 bg-primary/5 text-primary" : "text-muted-foreground")}>
                <input type="checkbox" className="accent-[var(--primary)]" checked={form.printSlip} onChange={(e) => setForm({ ...form, printSlip: e.target.checked })} />
                <Printer className="h-4 w-4" /> Parchi print
              </label>
              <Button size="lg" className="ml-auto h-12 min-w-56 text-base shadow-md" onClick={save} disabled={saving}>
                <Receipt /> Save {formatRs(totalOf(form))} <kbd className="rounded bg-white/20 px-1.5 text-xs">Enter</kbd>
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* ---- Hisaab: unpaid parchiyan (e.g. chai wala) ---------------- */}
        {!!data?.unpaid.length && (
          <Card className="overflow-hidden border-destructive/40">
            <div className="flex flex-wrap items-center gap-3 border-b bg-destructive/10 px-5 py-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-destructive text-white"><Receipt className="h-5 w-5" /></div>
              <div>
                <div className="font-bold text-destructive">Hisaab baqi: {formatRs(data.unpaidTotal)}</div>
                <div className="text-xs text-muted-foreground">Parchiyan jin ke paise abhi dene hain</div>
              </div>
            </div>
            <div className="divide-y">
              {data.unpaid.map((g) => (
                <div key={`${g.category}|${g.paidTo ?? ""}`} className="flex flex-wrap items-center gap-x-6 gap-y-2 px-5 py-3">
                  <div className="flex min-w-56 items-center gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-muted text-xl">{catIcon(g.category)}</div>
                    <div>
                      <div className="text-base font-bold">
                        {g.category}{g.paidTo && <span className="font-normal text-muted-foreground"> · {g.paidTo}</span>}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {g.ids.length} parchiyan · {new Date(g.from).toDateString() === new Date(g.to).toDateString() ? formatDate(g.from) : `${formatDate(g.from)} — ${formatDate(g.to)}`}
                      </div>
                    </div>
                  </div>
                  {g.qty > 0 && (
                    <div className="rounded-full bg-amber-500/15 px-3 py-1 text-sm font-semibold text-amber-800">
                      {formatNum(g.qty)} {g.category.toLowerCase()}
                    </div>
                  )}
                  <div className="text-2xl font-black text-destructive">{formatRs(g.total)}</div>
                  <div className="ml-auto flex gap-2">
                    <Button variant="outline" onClick={() => printBill(g.ids)}><Printer /> Bill print</Button>
                    <Button variant="success" onClick={() => setPay({ group: g, method: "CASH", printBill: true, busy: false })}>
                      <Wallet /> Paise diye: {formatRs(g.total)}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        )}

        {/* ---- Filters --------------------------------------------------- */}
        <Card>
          <div className="flex flex-wrap items-end gap-3 p-3">
            <div className="flex overflow-hidden rounded-xl border">
              {PERIODS.map((p, i) => (
                <button key={p.k} onClick={() => setPeriod(p.k)}
                  className={cn("px-3.5 py-2 text-sm font-medium transition-colors", i > 0 && "border-l", period === p.k ? "bg-primary text-primary-foreground" : "bg-card hover:bg-accent")}>
                  {p.l}
                </button>
              ))}
            </div>
            {period === "custom" && (
              <>
                <Field label="From" className="w-52"><DatePicker value={custom.from} onChange={(v) => setCustom({ ...custom, from: v })} /></Field>
                <Field label="To" className="w-52"><DatePicker value={custom.to} onChange={(v) => setCustom({ ...custom, to: v })} /></Field>
              </>
            )}
            <NativeSelect className="h-10 w-48" value={catFilter} onChange={(e) => setCatFilter(e.target.value)}>
              <option value="">Sab categories</option>
              {categories.map((c) => <option key={c} value={c}>{c}</option>)}
            </NativeSelect>
            <div className="relative min-w-56 flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input className="h-10 pl-9" placeholder="Note ya naam se dhoondein…" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
          </div>
        </Card>

        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
          {/* ---- List ---------------------------------------------------- */}
          <Card className="overflow-hidden">
            {!data?.expenses.length ? (
              <div className="flex flex-col items-center gap-2 px-6 py-16 text-center">
                <div className="flex h-16 w-16 items-center justify-center rounded-full bg-muted text-3xl">🧾</div>
                <div className="font-semibold">Is waqt mein koi kharcha nahi</div>
                <div className="text-sm text-muted-foreground">Upar se naya kharcha likhein, ya doosra waqt chunein</div>
              </div>
            ) : (
              <div className="divide-y">
                {data.expenses.map((e) => (
                  <div key={e.id} className="group flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 transition-colors hover:bg-muted/30">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-orange-500/10 text-xl">{catIcon(e.category)}</div>
                    <div className="min-w-40 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold">{e.category}</span>
                        {e.quantity && e.unitPrice ? (
                          <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-semibold text-amber-800">{formatNum(e.quantity)} × {formatRs(e.unitPrice)}</span>
                        ) : null}
                      </div>
                      <div className="truncate text-xs text-muted-foreground">
                        {[e.paidTo, e.note].filter(Boolean).join(" · ") || "-"}
                      </div>
                    </div>
                    <div className="text-right text-xs text-muted-foreground">
                      <div className="font-medium text-foreground">{formatDate(e.date)}</div>
                      {new Date(e.createdAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: true })}
                    </div>
                    {e.isPaid ? (
                      <span className="rounded-full bg-success/10 px-2.5 py-1 text-[11px] font-bold text-success">PAID · {e.method}</span>
                    ) : (
                      <span className="rounded-full bg-destructive/10 px-2.5 py-1 text-[11px] font-bold text-destructive">UNPAID</span>
                    )}
                    <div className="w-28 text-right text-lg font-black text-destructive">{formatRs(e.amount)}</div>
                    <div className="flex gap-0.5">
                      <Button size="icon" variant="ghost" title="Edit"
                        onClick={() =>
                          setEdit({
                            id: e.id,
                            value: {
                              date: toDateInput(new Date(e.date)),
                              category: e.category,
                              useQty: !!(e.quantity && e.unitPrice),
                              qty: String(e.quantity ?? 1),
                              rate: String(e.unitPrice ?? ""),
                              amount: String(e.amount),
                              paidTo: e.paidTo ?? "",
                              method: e.method,
                              note: e.note ?? "",
                              payLater: !e.isPaid,
                              printSlip: false,
                            },
                          })
                        }>
                        <Pencil />
                      </Button>
                      <Button size="icon" variant="ghost" title="Parchi print" onClick={() => printSlip(e.id)}><Printer /></Button>
                      <Button size="icon" variant="ghost" title="Delete" className="hover:bg-destructive/10 hover:text-destructive" onClick={() => remove(e)}><Trash2 /></Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* ---- Summary ------------------------------------------------- */}
          <div className="space-y-4">
            <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-rose-500 to-orange-500 p-5 text-white shadow-lg">
              <div className="pointer-events-none absolute -right-8 -top-10 h-32 w-32 rounded-full bg-white/15" />
              <div className="relative">
                <div className="flex items-center gap-2 text-sm opacity-90"><Wallet className="h-4 w-4" /> Kul Kharcha</div>
                <div className="mt-1 text-4xl font-black tracking-tight">{formatRs(data?.total)}</div>
                <div className="mt-1 text-xs opacity-90">
                  {from === to ? formatDate(from) : `${formatDate(from)} — ${formatDate(to)}`} · {data?.expenses.length ?? 0} entries
                </div>
              </div>
            </div>
            <Card>
              <div className="border-b px-5 py-3 font-bold">Category ke hisaab se</div>
              <div className="space-y-3 p-5">
                {!data?.byCategory.length && <div className="text-sm text-muted-foreground">Abhi kuch nahi</div>}
                {data?.byCategory.map((c) => (
                  <button key={c.category} type="button" onClick={() => setCatFilter(catFilter === c.category ? "" : c.category)}
                    className={cn("block w-full rounded-lg p-2 text-left transition-colors hover:bg-muted/50", catFilter === c.category && "bg-primary/5 ring-1 ring-primary/30")}>
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <span className="flex items-center gap-2">
                        <span className="text-base">{catIcon(c.category)}</span>
                        <span className={cn("font-medium", catFilter === c.category && "font-bold text-primary")}>{c.category}</span>
                        <span className="text-xs text-muted-foreground">({c.qty > 0 ? `${formatNum(c.qty)} ${qtyLabel(c.category)}` : `${c.count}`})</span>
                      </span>
                      <b>{formatRs(c.total)}</b>
                    </div>
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted">
                      <div className="h-full rounded-full bg-gradient-to-r from-orange-400 to-rose-500" style={{ width: `${(c.total / maxCat) * 100}%` }} />
                    </div>
                  </button>
                ))}
              </div>
            </Card>
          </div>
        </div>
      </div>

      <Dialog open={!!edit} onOpenChange={(o) => !o && setEdit(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Kharcha Edit</DialogTitle></DialogHeader>
          {edit && (
            <div className="grid grid-cols-2 gap-3">
              {edit.value.useQty ? (
                <>
                  <Field label="Ginti"><Input type="number" min="1" value={edit.value.qty} onChange={(e) => setEdit({ ...edit, value: { ...edit.value, qty: e.target.value } })} /></Field>
                  <Field label="Ek ki qeemat (Rs)"><Input type="number" min="0" value={edit.value.rate} onChange={(e) => setEdit({ ...edit, value: { ...edit.value, rate: e.target.value } })} /></Field>
                  <div className="col-span-2 text-sm">Total: <b>{formatRs(totalOf(edit.value))}</b></div>
                </>
              ) : (
                <Field label="Raqam (Rs)" className="col-span-2"><Input type="number" min="0" value={edit.value.amount} onChange={(e) => setEdit({ ...edit, value: { ...edit.value, amount: e.target.value } })} /></Field>
              )}
              <Field label="Category"><Input list="expense-cats" value={edit.value.category} onChange={(e) => setEdit({ ...edit, value: { ...edit.value, category: e.target.value } })} /></Field>
              <Field label="Tareekh"><Input type="date" value={edit.value.date} onChange={(e) => setEdit({ ...edit, value: { ...edit.value, date: e.target.value } })} /></Field>
              <Field label="Kis ko diya"><Input value={edit.value.paidTo} onChange={(e) => setEdit({ ...edit, value: { ...edit.value, paidTo: e.target.value } })} /></Field>
              <Field label="Payment">
                <NativeSelect value={edit.value.method} onChange={(e) => setEdit({ ...edit, value: { ...edit.value, method: e.target.value } })}>
                  {METHODS.map((m) => <option key={m}>{m}</option>)}
                </NativeSelect>
              </Field>
              <Field label="Note" className="col-span-2"><Input value={edit.value.note} onChange={(e) => setEdit({ ...edit, value: { ...edit.value, note: e.target.value } })} /></Field>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEdit(null)}>Cancel</Button>
            <Button onClick={saveEdit}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!pay} onOpenChange={(o) => !o && !pay?.busy && setPay(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Paise diye — {pay?.group.paidTo ?? pay?.group.category}</DialogTitle></DialogHeader>
          {pay && (
            <div className="space-y-4">
              <div className="rounded-lg bg-muted/60 p-4 text-center">
                {pay.group.qty > 0 && (
                  <div className="text-sm text-muted-foreground">
                    {formatNum(pay.group.qty)} {pay.group.category.toLowerCase()} · {pay.group.ids.length} parchiyan
                  </div>
                )}
                <div className="text-4xl font-black text-success">{formatRs(pay.group.total)}</div>
              </div>
              <Field label="Kaise diye?">
                <div className="flex gap-2">
                  {METHODS.map((m) => (
                    <Button key={m} type="button" variant={pay.method === m ? "default" : "outline"} onClick={() => setPay({ ...pay, method: m })}>{m}</Button>
                  ))}
                </div>
              </Field>
              <label className="flex cursor-pointer items-center gap-2 text-sm">
                <input type="checkbox" checked={pay.printBill} onChange={(e) => setPay({ ...pay, printBill: e.target.checked })} />
                <Printer className="h-4 w-4" /> PAID hisaab ka bill print karein (saari parchiyon ki list + total)
              </label>
              <p className="text-xs text-muted-foreground">Ye saari parchiyan PAID ho jayengi. Chai wale se purani parchiyan wapas le lein.</p>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setPay(null)} disabled={pay?.busy}>Cancel</Button>
            <Button variant="success" size="lg" onClick={doPay} disabled={pay?.busy}>
              <Wallet /> {pay?.busy ? "Saving…" : `Haan, ${formatRs(pay?.group.total)} de diye`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
