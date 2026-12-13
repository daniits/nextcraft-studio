"use client";
import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { ArrowLeft, CalendarDays, Car, Droplets, FileDown, FileText, MapPin, NotebookPen, Pencil, Phone, Printer, Receipt, Tag, Trash2, Wallet } from "lucide-react";
import { InvoiceActions } from "@/components/invoice-actions";
import { deleteCustomer, useCustomerEdit } from "@/components/customer-edit";
import { deleteVehicle, useVehicleEdit } from "@/components/vehicle-edit";
import { LastServiceCard, ServiceHistoryTable } from "@/components/service-history";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, Empty, Table, TBody, TD, TH, THead, TR } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, Input, NativeSelect } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api, useApi } from "@/lib/api-client";
import { buildLedgerPdf } from "@/lib/pdf";
import { printReceipt, printServiceTag } from "@/lib/print-client";
import { cn, formatDate, formatDateTime, formatNum, formatRs, phonesText, prettyPhone } from "@/lib/utils";
import type { Customer, CustomerPayment, InvoiceWithItems, Settings, Vehicle } from "@/lib/types";
import { PageLoader } from "@/components/page-loader";

type LedgerRow = { date: string; description: string; debit: number; credit: number; balance: number };
type CustomerDetail = Customer & { vehicles: Vehicle[]; invoices: InvoiceWithItems[]; payments: CustomerPayment[]; ledger: LedgerRow[] };

const METHODS = ["CASH", "BANK", "EASYPAISA", "JAZZCASH"];

const itemsShort = (inv: InvoiceWithItems) =>
  inv.items.map((i) => `${i.name}${i.unit === "L" ? ` ${formatNum(i.quantity, 2)}L` : i.quantity !== 1 ? ` ×${formatNum(i.quantity)}` : ""}`).join(", ");

export default function CustomerDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { data: c, reload } = useApi<CustomerDetail>(`/api/customers/${id}`);
  const { data: settings } = useApi<Settings>("/api/settings");
  const [pay, setPay] = useState<{ amount: string; method: string; note: string } | null>(null);
  const router = useRouter();
  const editor = useCustomerEdit((into) => (into ? router.push(`/customers/${into}`) : reload()));
  const vehicleEditor = useVehicleEdit(() => reload());

  if (!c) return <PageLoader text="Customer load ho raha hai" />;

  const submitPay = async () => {
    if (!pay || !(Number(pay.amount) > 0)) return toast.error("Enter amount");
    try {
      await api(`/api/customers/${id}/payments`, { body: { amount: Number(pay.amount), method: pay.method, note: pay.note } });
      toast.success("Payment received");
      setPay(null);
      reload();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };


  const exportLedger = () => {
    const doc = buildLedgerPdf(
      { title: "CUSTOMER LEDGER", name: c.name, phone: phonesText(c.phone, c.phone2) || null, balance: c.balance, balanceLabel: "Remaining Balance" },
      c.ledger,
      { shopName: settings?.shopName ?? "BASIT OIL STORE", shopTagline: settings?.shopTagline, shopAddress: settings?.shopAddress, shopPhone: settings?.shopPhone },
    );
    doc.save(`ledger-${c.name.replace(/[^\w-]+/g, "_")}.pdf`);
  };

  const print = async (fn: (id: number) => Promise<{ ok: boolean; error?: string }>, invId: number) => {
    const r = await fn(invId);
    if (!r.ok) toast.error(r.error ?? "Print failed");
  };

  return (
    <div>
      <PageHeader
        title={c.name}
        description={<Link href="/customers" className="inline-flex items-center gap-1 hover:underline"><ArrowLeft className="h-3 w-3" /> All customers</Link>}
        actions={
          <>
            <Button variant="outline" onClick={() => editor.open(c)}><Pencil /> Edit</Button>
            <Button variant="outline" className="text-destructive hover:text-destructive" onClick={async () => { if (await deleteCustomer(c)) router.push("/customers"); }}><Trash2 /> Delete</Button>
            <Button onClick={() => setPay({ amount: "", method: "CASH", note: "" })} disabled={c.balance <= 0}><Wallet /> Receive Payment</Button>
          </>
        }
      />
      <div className="space-y-4 p-6">
        <div className="grid gap-4 md:grid-cols-[1fr_340px]">
          <Card>
            <CardContent className="flex flex-wrap items-start gap-5 pt-5">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-primary text-xl font-bold text-primary-foreground">
                {c.name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || "?"}
              </div>
              <div className="grid flex-1 grid-cols-2 gap-x-6 gap-y-4 text-sm lg:grid-cols-4">
                <Info icon={<Phone className="h-3.5 w-3.5" />} label="Mobile">
                  {c.phone || c.phone2 ? (
                    <div className="space-y-0.5">
                      {c.phone && <div className="flex items-center gap-1.5 font-semibold">{prettyPhone(c.phone)} <span className="rounded bg-success/15 px-1 text-[10px] font-semibold text-success">WhatsApp</span></div>}
                      {c.phone2 && <div className="font-semibold">{prettyPhone(c.phone2)}</div>}
                    </div>
                  ) : (
                    "-"
                  )}
                </Info>
                <Info icon={<MapPin className="h-3.5 w-3.5" />} label="Address">{c.address || "-"}</Info>
                <Info icon={<Receipt className="h-3.5 w-3.5" />} label="Visits / Kharidari">
                  {c.invoices.length} <span className="font-normal text-muted-foreground">· {formatRs(c.invoices.reduce((t, i) => t + i.total, 0))}</span>
                </Info>
                <Info icon={<CalendarDays className="h-3.5 w-3.5" />} label="Customer since">
                  {formatDate(c.createdAt)}
                  {c.invoices[0] && <div className="text-xs font-normal text-muted-foreground">Aakhri visit {formatDate(c.invoices[0].createdAt)}</div>}
                </Info>
                {c.notes && <div className="col-span-full rounded-md bg-muted/60 px-3 py-2 text-muted-foreground">{c.notes}</div>}
              </div>
            </CardContent>
          </Card>
          <Card className={cn(c.balance > 0 ? "border-destructive/40 tint-destructive" : "border-success/40 tint-success")}>
            <CardContent className="flex h-full flex-col justify-between gap-3 pt-5">
              <div>
                <div className="text-sm font-medium text-muted-foreground">{c.balance > 0 ? "Udhaar baqi (lena hai)" : c.balance < 0 ? "Advance jama (dena hai)" : "Hisaab saaf"}</div>
                <div className={cn("text-3xl font-black", c.balance > 0 ? "text-destructive" : "text-success")}>{formatRs(Math.abs(c.balance))}</div>
                {c.balance > 0 && c.udhaarDueDate && (
                  <div className={cn("text-xs", new Date(c.udhaarDueDate).getTime() < new Date().setHours(0, 0, 0, 0) ? "font-semibold text-destructive" : "text-muted-foreground")}>
                    Wapsi ki date: {formatDate(c.udhaarDueDate)}
                  </div>
                )}
              </div>
              <div className="flex gap-2">
                {c.balance > 0 && <Button size="sm" onClick={() => setPay({ amount: "", method: "CASH", note: "" })}><Wallet /> Payment lein</Button>}
                <Button size="sm" variant="outline" asChild><Link href={`/khata/${c.id}`}><NotebookPen /> Khata</Link></Button>
              </div>
            </CardContent>
          </Card>
        </div>

        <LastServiceCard invoice={c.invoices[0]} />

        <Tabs defaultValue="service">
          <TabsList>
            <TabsTrigger value="service"><Droplets /> Service History ({c.invoices.length})</TabsTrigger>
            <TabsTrigger value="ledger"><Wallet /> Khata Ledger</TabsTrigger>
            <TabsTrigger value="invoices"><FileText /> Invoices ({c.invoices.length})</TabsTrigger>
            <TabsTrigger value="vehicles"><Car /> Vehicles ({c.vehicles.length})</TabsTrigger>
          </TabsList>

          <TabsContent value="service">
            <ServiceHistoryTable invoices={c.invoices} actions={(inv) => <InvoiceActions invoice={inv} onChanged={reload} />} />
          </TabsContent>

          <TabsContent value="ledger">
            <Card>
              <CardContent className="space-y-3 pt-4">
                <div className="flex justify-end">
                  <Button variant="outline" onClick={exportLedger}><FileDown /> Export Ledger PDF</Button>
                </div>
                <Table>
                  <THead>
                    <TR>
                      <TH>Date</TH>
                      <TH>Description</TH>
                      <TH className="text-right">Debit (Udhaar)</TH>
                      <TH className="text-right">Credit (Paid)</TH>
                      <TH className="text-right">Balance</TH>
                    </TR>
                  </THead>
                  <TBody>
                    {c.ledger.map((r, i) => (
                      <TR key={i}>
                        <TD className="whitespace-nowrap text-xs">{formatDateTime(r.date)}</TD>
                        <TD>{r.description}</TD>
                        <TD className="text-right text-destructive">{r.debit ? formatRs(r.debit) : ""}</TD>
                        <TD className="text-right text-success">{r.credit ? formatRs(r.credit) : ""}</TD>
                        <TD className="text-right font-semibold">{formatRs(r.balance)}</TD>
                      </TR>
                    ))}
                  </TBody>
                </Table>
                {c.ledger.length === 0 && <Empty>No udhaar history — all bills paid in full.</Empty>}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="invoices">
            <Card>
              <CardContent className="pt-4">
                <Table>
                  <THead>
                    <TR>
                      <TH>Date</TH>
                      <TH>Invoice</TH>
                      <TH>Vehicle</TH>
                      <TH>KM / Next</TH>
                      <TH>Items</TH>
                      <TH className="text-right">Total</TH>
                      <TH className="text-right">Remaining</TH>
                      <TH />
                    </TR>
                  </THead>
                  <TBody>
                    {c.invoices.map((inv) => (
                      <TR key={inv.id}>
                        <TD className="whitespace-nowrap text-xs">{formatDateTime(inv.createdAt)}</TD>
                        <TD className="font-mono text-xs">{inv.invoiceNo}</TD>
                        <TD className="font-mono">{inv.vehicleId ? <Link href={`/vehicles/${inv.vehicleId}`} className="hover:underline">{inv.vehicleNumber}</Link> : inv.vehicleNumber ?? "-"}</TD>
                        <TD className="text-xs">{inv.presentKm != null ? formatNum(inv.presentKm) : "-"} / {inv.nextKm != null ? formatNum(inv.nextKm) : "-"}</TD>
                        <TD className="max-w-xs text-xs">{itemsShort(inv)}</TD>
                        <TD className="text-right">{formatRs(inv.total)}</TD>
                        <TD className={cn("text-right", inv.remaining > 0 && "font-semibold text-destructive")}>{formatRs(inv.remaining)}</TD>
                        <TD>
                          <div className="flex justify-end gap-1">
                            <Button size="icon" variant="ghost" title="Reprint receipt" onClick={() => print(printReceipt, inv.id)}><Printer /></Button>
                            <Button size="icon" variant="ghost" title="Reprint tag" onClick={() => print(printServiceTag, inv.id)}><Tag /></Button>
                            <Button size="icon" variant="ghost" title="PDF" onClick={() => window.open(`/api/invoices/${inv.id}/pdf`, "_blank")}><FileText /></Button>
                            <InvoiceActions invoice={inv} onChanged={reload} />
                          </div>
                        </TD>
                      </TR>
                    ))}
                  </TBody>
                </Table>
                {c.invoices.length === 0 && <Empty>No invoices.</Empty>}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="vehicles">
            <div className="grid gap-3 md:grid-cols-3">
              {c.vehicles.map((v) => (
                <Link key={v.id} href={`/vehicles/${v.id}`}>
                  <Card className="transition-colors hover:bg-accent">
                    <CardContent className="pt-4">
                      <div className="flex items-start justify-between gap-2">
                        <div className="font-mono text-lg font-bold">{v.number}</div>
                        <div className="flex gap-1" onClick={(e) => { e.preventDefault(); e.stopPropagation(); }}>
                          <Button size="sm" variant="outline" onClick={() => vehicleEditor.open(v)}><Pencil /> Edit</Button>
                          <Button
                            size="icon" variant="ghost" title="Gaadi delete" className="h-8 w-8 text-destructive hover:text-destructive"
                            onClick={async () => { if (await deleteVehicle(v, c.invoices.filter((i) => i.vehicleId === v.id).length)) reload(); }}
                          >
                            <Trash2 />
                          </Button>
                        </div>
                      </div>
                      <div className="text-sm text-muted-foreground">{v.model ?? "-"}</div>
                      <div className="mt-2 text-xs">
                        Last: {formatDate(v.lastServiceDate)} {v.lastKm != null && `@ ${formatNum(v.lastKm)} KM`}
                        <br />
                        Next: {v.nextKm != null ? `${formatNum(v.nextKm)} KM` : "-"} / {formatDate(v.nextServiceDate)}
                      </div>
                    </CardContent>
                  </Card>
                </Link>
              ))}
              {c.vehicles.length === 0 && <Empty>No vehicles.</Empty>}
            </div>
          </TabsContent>
        </Tabs>
      </div>

      <Dialog open={!!pay} onOpenChange={(o) => !o && setPay(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Receive Payment — {c.name}</DialogTitle>
            <DialogDescription>Remaining balance: {formatRs(c.balance)}</DialogDescription>
          </DialogHeader>
          {pay && (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Amount *" className="col-span-2">
                <div className="flex gap-2">
                  <Input type="number" min="0" autoFocus className="h-11 text-lg" value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} />
                  <Button variant="outline" className="h-11" onClick={() => setPay({ ...pay, amount: String(c.balance) })}>Full</Button>
                </div>
              </Field>
              <Field label="Method">
                <NativeSelect value={pay.method} onChange={(e) => setPay({ ...pay, method: e.target.value })}>
                  {METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
                </NativeSelect>
              </Field>
              <Field label="Note"><Input value={pay.note} onChange={(e) => setPay({ ...pay, note: e.target.value })} /></Field>
              {Number(pay.amount) > 0 && (
                <p className="col-span-2 text-sm">Balance after: <b>{formatRs(Math.max(0, c.balance - Number(pay.amount)))}</b></p>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setPay(null)}>Cancel</Button>
            <Button onClick={submitPay}>Save Payment</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {editor.dialog}
      {vehicleEditor.dialog}
    </div>
  );
}

function Info({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-0.5 flex items-center gap-1 text-xs text-muted-foreground">{icon} {label}</div>
      <div className="font-semibold">{children}</div>
    </div>
  );
}
