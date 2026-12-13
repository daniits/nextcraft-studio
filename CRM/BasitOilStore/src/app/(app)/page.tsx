"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle, ArrowRight, Car, CheckCircle2, Flame, MessageCircle, PackagePlus, Receipt, ShoppingCart, TrendingUp, Truck, Wallet, PiggyBank, CalendarDays,
} from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Plate } from "@/components/service-history";
import { Button } from "@/components/ui/button";
import { Badge, Card } from "@/components/ui/card";
import { useApi } from "@/lib/api-client";
import { stockDisplay, productLabel } from "@/lib/stock";
import { cn, formatDate, formatNum, formatRs, prettyPhone } from "@/lib/utils";
import type { Customer, Product, Vehicle } from "@/lib/types";

interface DashboardData {
  today: { sales: number; cash: number; profit: number; invoices: number };
  month: { sales: number; profit: number; invoices: number; damageLoss: number };
  expenses: { today: number; month: number; netProfitMonth: number };
  receivable: { amount: number; customers: number };
  payable: { amount: number; suppliers: number };
  lowStock: Product[];
  queue: Record<string, number>;
  dueVehicles: (Vehicle & { customer: Pick<Customer, "name" | "phone" | "phone2"> | null })[];
  udhaarDue: Pick<Customer, "id" | "name" | "phone" | "phone2" | "balance" | "udhaarDueDate">[];
  recent: { id: number; invoiceNo: string; customerName: string | null; vehicleNumber: string | null; total: number; remaining: number; createdAt: string }[];
  whatsapp: string;
}

/** colour per card: icon bubble + top accent */
const TONES = {
  blue: { bubble: "bg-blue-500/10 text-blue-600", bar: "bg-blue-500" },
  green: { bubble: "bg-emerald-500/10 text-emerald-600", bar: "bg-emerald-500" },
  violet: { bubble: "bg-violet-500/10 text-violet-600", bar: "bg-violet-500" },
  orange: { bubble: "bg-orange-500/10 text-orange-600", bar: "bg-orange-500" },
  red: { bubble: "bg-rose-500/10 text-rose-600", bar: "bg-rose-500" },
  amber: { bubble: "bg-amber-500/15 text-amber-600", bar: "bg-amber-500" },
  teal: { bubble: "bg-teal-500/10 text-teal-600", bar: "bg-teal-500" },
  slate: { bubble: "bg-slate-500/10 text-slate-600", bar: "bg-slate-500" },
} as const;

function Stat({
  label, value, sub, icon, href, tone, valueTone,
}: { label: string; value: string; sub?: string; icon: React.ReactNode; href?: string; tone: keyof typeof TONES; valueTone?: "red" | "green" }) {
  const t = TONES[tone];
  const body = (
    <Card className={cn("group relative h-full overflow-hidden transition-all", href && "hover:-translate-y-0.5 hover:shadow-md")}>
      <span className={cn("absolute inset-x-0 top-0 h-1", t.bar)} />
      <div className="flex items-start gap-4 p-5">
        <div className={cn("flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl", t.bubble)}>{icon}</div>
        <div className="min-w-0 flex-1">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</div>
          <div className={cn("mt-0.5 truncate text-2xl font-black", valueTone === "red" && "text-destructive", valueTone === "green" && "text-success")}>{value}</div>
          {sub && <div className="mt-0.5 truncate text-xs text-muted-foreground">{sub}</div>}
        </div>
        {href && <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground/40 transition-all group-hover:translate-x-0.5 group-hover:text-primary" />}
      </div>
    </Card>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}

/** Card with a coloured icon title row. */
function Panel({
  icon, title, count, tone, action, children,
}: { icon: React.ReactNode; title: string; count?: number; tone: keyof typeof TONES; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <Card className="flex h-full flex-col overflow-hidden">
      <div className="flex items-center gap-3 border-b px-5 py-3.5">
        <div className={cn("flex h-9 w-9 items-center justify-center rounded-xl", TONES[tone].bubble)}>{icon}</div>
        <div className="font-bold">{title}</div>
        {count != null && <span className={cn("rounded-full px-2 py-0.5 text-xs font-bold text-white", TONES[tone].bar)}>{count}</span>}
        <div className="ml-auto">{action}</div>
      </div>
      <div className="flex-1">{children}</div>
    </Card>
  );
}

function EmptyState({ icon, text }: { icon: React.ReactNode; text: string }) {
  return (
    <div className="flex h-full min-h-40 flex-col items-center justify-center gap-2 p-6 text-center text-sm text-muted-foreground">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-muted">{icon}</div>
      {text}
    </div>
  );
}

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? "Subah bakhair" : h < 17 ? "Assalam o Alaikum" : "Shaam bakhair";
};

export default function DashboardPage() {
  const { data, reload } = useApi<DashboardData>("/api/dashboard");

  useEffect(() => {
    const t = setInterval(reload, 30_000);
    return () => clearInterval(t);
  }, [reload]);

  // date & greeting only in the browser (server and browser can format dates differently → hydration error)
  const [today, setToday] = useState({ date: "", hello: "" });
  useEffect(() => {
    setToday({ date: new Date().toLocaleDateString("en-GB", { weekday: "long", day: "2-digit", month: "long", year: "numeric" }), hello: greeting() });
  }, []);

  const now = Date.now();
  const wa = data?.whatsapp ?? "DISCONNECTED";

  return (
    <div>
      <PageHeader
        title="Dashboard"
        description={today.date || " "}
        actions={
          <Link href="/whatsapp" className="flex items-center gap-2 rounded-full border bg-card px-3 py-1.5 text-xs font-medium shadow-sm hover:bg-accent">
            <MessageCircle className="h-4 w-4" />
            <span className={cn("h-2 w-2 rounded-full", wa === "CONNECTED" ? "bg-success" : wa === "QR" || wa === "CONNECTING" ? "bg-warning" : "bg-destructive")} />
            WhatsApp {wa.toLowerCase().replace("_", " ")}
            {(data?.queue.PENDING ?? 0) > 0 && <Badge variant="warning">{data?.queue.PENDING} pending</Badge>}
            {(data?.queue.FAILED ?? 0) > 0 && <Badge variant="destructive">{data?.queue.FAILED} failed</Badge>}
          </Link>
        }
      />
      <div className="space-y-5 p-6">
        {/* ---- hero ---------------------------------------------------------- */}
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-primary via-primary to-blue-500 p-6 text-primary-foreground shadow-lg">
          <div className="pointer-events-none absolute -right-10 -top-16 h-56 w-56 rounded-full bg-white/10" />
          <div className="pointer-events-none absolute -bottom-20 right-40 h-48 w-48 rounded-full bg-white/5" />
          <div className="relative flex flex-wrap items-end justify-between gap-6">
            <div>
              <div className="min-h-5 text-sm opacity-90">{today.hello && `${today.hello} 👋`}</div>
              <div className="mt-1 text-xs uppercase tracking-widest opacity-75">Aaj ki sale</div>
              <div className="text-4xl font-black tracking-tight">{formatRs(data?.today.sales)}</div>
              <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm opacity-90">
                <span>{data?.today.invoices ?? 0} bill</span>
                <span>Cash {formatRs(data?.today.cash)}</span>
                <span>Munafa {formatRs(data?.today.profit)}</span>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="lg" variant="secondary" className="bg-white font-bold text-primary shadow-md hover:bg-white/90" asChild>
                <Link href="/pos"><ShoppingCart /> New Sale (F2)</Link>
              </Button>
              <Button size="lg" variant="outline" className="border-white/40 bg-white/10 text-white hover:bg-white/20 hover:text-white" asChild>
                <Link href="/inventory/stock-in"><PackagePlus /> Stock In</Link>
              </Button>
              <Button size="lg" variant="outline" className="border-white/40 bg-white/10 text-white hover:bg-white/20 hover:text-white" asChild>
                <Link href="/expenses"><Receipt /> Kharcha</Link>
              </Button>
            </div>
          </div>
        </div>

        {/* ---- numbers ------------------------------------------------------- */}
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Stat tone="blue" label="Aaj ki Sale" value={formatRs(data?.today.sales)} sub={`${data?.today.invoices ?? 0} bill · cash ${formatRs(data?.today.cash)}`} icon={<ShoppingCart className="h-5 w-5" />} href="/history" />
          <Stat tone="green" label="Aaj ka Munafa" value={formatRs(data?.today.profit)} valueTone="green" icon={<TrendingUp className="h-5 w-5" />} />
          <Stat tone="violet" label="Is Mahine ki Sale" value={formatRs(data?.month.sales)} sub={`${data?.month.invoices ?? 0} bill · munafa ${formatRs(data?.month.profit)}`} icon={<CalendarDays className="h-5 w-5" />} />
          <Stat
            tone="teal" label="Asal Munafa (Mahina)" value={formatRs(data?.expenses.netProfitMonth)} sub="Munafa − Kharcha"
            valueTone={(data?.expenses.netProfitMonth ?? 0) < 0 ? "red" : "green"} icon={<PiggyBank className="h-5 w-5" />}
          />
          <Stat tone="red" label="Udhaar (Lena hai)" value={formatRs(data?.receivable.amount)} sub={`${data?.receivable.customers ?? 0} customers`} valueTone="red" href="/khata" icon={<Wallet className="h-5 w-5" />} />
          <Stat tone="slate" label="Suppliers (Dena hai)" value={formatRs(data?.payable.amount)} sub={`${data?.payable.suppliers ?? 0} suppliers`} href="/suppliers" icon={<Truck className="h-5 w-5" />} />
          <Stat
            tone="orange" label="Kharcha (Mahina)" value={formatRs(data?.expenses.month)} sub={`Aaj ${formatRs(data?.expenses.today)}`}
            valueTone={(data?.expenses.month ?? 0) > 0 ? "red" : undefined} href="/expenses" icon={<Receipt className="h-5 w-5" />}
          />
          <Stat
            tone="amber" label="Damage Loss (Mahina)" value={formatRs(data?.month.damageLoss)}
            valueTone={(data?.month.damageLoss ?? 0) > 0 ? "red" : undefined} href="/inventory/stock-out" icon={<Flame className="h-5 w-5" />}
          />
        </div>

        {/* ---- alerts -------------------------------------------------------- */}
        <div className="grid gap-4 xl:grid-cols-2">
          {data && data.lowStock.length === 0 ? (
            <Panel tone="green" icon={<CheckCircle2 className="h-5 w-5" />} title="Stock">
              <EmptyState icon={<CheckCircle2 className="h-6 w-6 text-success" />} text="Sab stock theek hai" />
            </Panel>
          ) : (
            <Panel
              tone="red"
              icon={<AlertTriangle className="h-5 w-5" />}
              title="Kam Stock"
              count={data?.lowStock.length}
              action={<Button variant="outline" size="sm" asChild><Link href="/inventory">Inventory <ArrowRight /></Link></Button>}
            >
              {!data ? (
                <div className="p-5 text-sm text-muted-foreground">Stock check ho raha hai…</div>
              ) : (
                <div className="max-h-80 divide-y overflow-y-auto">
                  {data.lowStock.map((p) => {
                    const empty = (p.type === "OIL" ? p.totalLiters : p.stockQty) <= 0;
                    return (
                      <div key={p.id} className="flex items-center gap-3 px-5 py-2.5 text-sm hover:bg-muted/40">
                        <span className={cn("h-2 w-2 shrink-0 rounded-full", empty ? "bg-destructive" : "bg-amber-500")} />
                        <span className="min-w-0 flex-1 truncate font-medium">{productLabel(p)}{p.packSizeLiters ? ` · ${p.packSizeLiters}L` : ""}</span>
                        <span className={cn("shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold", empty ? "bg-destructive/10 text-destructive" : "bg-amber-500/15 text-amber-700")}>
                          {stockDisplay(p)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </Panel>
          )}

          <Panel tone="blue" icon={<Car className="h-5 w-5" />} title="Oil change due (7 din / late)" count={data?.dueVehicles.length || undefined}>
            {!data?.dueVehicles.length ? (
              <EmptyState icon={<Car className="h-6 w-6" />} text="Abhi koi gaadi due nahi" />
            ) : (
              <div className="max-h-80 divide-y overflow-y-auto">
                {data.dueVehicles.map((v) => {
                  const overdue = v.nextServiceDate && new Date(v.nextServiceDate).getTime() < now;
                  return (
                    <Link key={v.id} href={`/vehicles/${v.id}`} className="flex items-center gap-3 px-5 py-2.5 text-sm hover:bg-muted/40">
                      <Plate number={v.number} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-medium">{v.customer?.name ?? "-"}</div>
                        {v.customer?.phone && <div className="text-xs text-muted-foreground">{prettyPhone(v.customer.phone)}</div>}
                      </div>
                      <div className="text-right text-xs">
                        {v.nextKm != null && <div className="font-semibold">{formatNum(v.nextKm)} KM</div>}
                        <div className="text-muted-foreground">{formatDate(v.nextServiceDate)}</div>
                      </div>
                      {overdue ? <Badge variant="destructive">Late</Badge> : <Badge variant="warning">Jald</Badge>}
                    </Link>
                  );
                })}
              </div>
            )}
          </Panel>
        </div>

        {data && data.udhaarDue.length > 0 && (
          <Panel
            tone="red"
            icon={<Wallet className="h-5 w-5" />}
            title="Udhaar wapsi due (3 din / late)"
            count={data.udhaarDue.length}
            action={<Button variant="outline" size="sm" asChild><Link href="/khata">Customer Khata <ArrowRight /></Link></Button>}
          >
            <div className="max-h-80 divide-y overflow-y-auto">
              {data.udhaarDue.map((c) => {
                const overdue = c.udhaarDueDate && new Date(c.udhaarDueDate).getTime() < new Date().setHours(0, 0, 0, 0);
                return (
                  <Link key={c.id} href={`/customers/${c.id}`} className="flex items-center gap-3 px-5 py-2.5 text-sm hover:bg-muted/40">
                    <Avatar name={c.name} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-semibold">{c.name}</div>
                      <div className="text-xs text-muted-foreground">{prettyPhone(c.phone) || "-"}</div>
                    </div>
                    <span className="text-xs text-muted-foreground">{formatDate(c.udhaarDueDate)}</span>
                    {overdue ? <Badge variant="destructive">Late</Badge> : <Badge variant="warning">Jald</Badge>}
                    <span className="w-28 text-right font-black text-destructive">{formatRs(c.balance)}</span>
                  </Link>
                );
              })}
            </div>
          </Panel>
        )}

        {/* ---- recent bills ------------------------------------------------- */}
        <Panel
          tone="violet"
          icon={<Receipt className="h-5 w-5" />}
          title="Recent Bills"
          action={<Button variant="outline" size="sm" asChild><Link href="/history">Sab bills <ArrowRight /></Link></Button>}
        >
          {!data?.recent.length ? (
            <EmptyState icon={<Receipt className="h-6 w-6" />} text="Abhi koi sale nahi" />
          ) : (
            <div className="divide-y">
              {data.recent.map((i) => (
                <Link key={i.id} href={`/history?invoice=${i.id}`} className="flex items-center gap-3 px-5 py-3 text-sm hover:bg-muted/40">
                  <Avatar name={i.customerName ?? "Walk-in"} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold">{i.customerName ?? "Walk-in"}</div>
                    <div className="font-mono text-[11px] text-muted-foreground">
                      {i.invoiceNo} · {new Date(i.createdAt).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: true })}
                    </div>
                  </div>
                  {i.vehicleNumber && <Plate number={i.vehicleNumber} className="hidden sm:inline-block" />}
                  <div className="w-32 text-right">
                    <div className="font-black">{formatRs(i.total)}</div>
                    {i.remaining > 0 ? (
                      <span className="text-[11px] font-semibold text-destructive">Udhaar {formatRs(i.remaining)}</span>
                    ) : (
                      <span className="text-[11px] font-semibold text-success">Paid</span>
                    )}
                  </div>
                </Link>
              ))}
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}

function Avatar({ name }: { name: string }) {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || "?";
  return <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">{initials}</div>;
}
