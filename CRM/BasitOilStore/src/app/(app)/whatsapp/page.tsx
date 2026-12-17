"use client";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  AlertCircle, BellRing, CalendarClock, Copy, Gauge, KeyRound, ScrollText, CheckCheck, Clock, Loader2, LogOut, MessageCircle, MessageSquarePlus, Plug, QrCode, Receipt, RefreshCw, RotateCcw, Send, Smartphone, Trash2,
} from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { PhoneFields, joinPhones } from "@/components/phone-fields";
import { Button } from "@/components/ui/button";
import { askConfirm } from "@/components/ui-guard";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/input";
import { api, useApi } from "@/lib/api-client";
import { cn, formatDate, formatDateTime, phoneList, prettyPhone } from "@/lib/utils";
import Link from "next/link";
import { Plate } from "@/components/service-history";
import type { Message } from "@/lib/types";

interface WAPackage { shopId: string; limit: number; used: number; remaining: number; renewedAt: string | null }

interface WAStatus {
  package: WAPackage;
  status: "DISCONNECTED" | "CONNECTING" | "QR" | "CONNECTED" | "LOGGED_OUT";
  qrDataUrl: string | null;
  me: { id: string; name?: string } | null;
  lastError: string | null;
  hasSession: boolean;
}

type QueueRow = Message & { invoice: { invoiceNo: string } | null };
type Upcoming = { id: number; number: string; model: string | null; nextKm: number | null; nextServiceDate: string; lastServiceDate: string | null; customer: { id: number; name: string; phone: string | null; phone2: string | null } | null };

const dayDiff = (d: string) => Math.round((new Date(d).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86400000);

const TYPE_STYLE: Record<string, { label: string; cls: string; icon: React.ReactNode }> = {
  BILL: { label: "Bill", cls: "bg-blue-500/10 text-blue-600", icon: <Receipt className="h-4 w-4" /> },
  REMINDER: { label: "Reminder", cls: "bg-amber-500/15 text-amber-600", icon: <BellRing className="h-4 w-4" /> },
  CUSTOM: { label: "Message", cls: "bg-violet-500/10 text-violet-600", icon: <MessageCircle className="h-4 w-4" /> },
};
const STATUS_PILL: Record<string, { label: string; cls: string; icon: React.ReactNode }> = {
  SENT: { label: "Chala gaya", cls: "bg-success/10 text-success", icon: <CheckCheck className="h-3.5 w-3.5" /> },
  PENDING: { label: "Line mein", cls: "bg-amber-500/15 text-amber-700", icon: <Clock className="h-3.5 w-3.5" /> },
  SENDING: { label: "Ja raha hai", cls: "bg-blue-500/10 text-blue-600", icon: <Loader2 className="h-3.5 w-3.5 animate-spin" /> },
  FAILED: { label: "Nahi gaya", cls: "bg-destructive/10 text-destructive", icon: <AlertCircle className="h-3.5 w-3.5" /> },
};

export default function WhatsAppPage() {
  const { data: wa, reload: reloadStatus } = useApi<WAStatus>("/api/whatsapp");
  const [filter, setFilter] = useState("");
  // all messages once; filter on this page so the counts stay right
  const queue = useApi<QueueRow[]>("/api/whatsapp/queue?status=");
  const upcoming = useApi<Upcoming[]>("/api/whatsapp/upcoming");
  const [showLog, setShowLog] = useState(false);
  const log = useApi<string[]>(showLog ? "/api/whatsapp/log" : null);
  const [sendOpen, setSendOpen] = useState(false);
  const [msg, setMsg] = useState({ phone: "", phone2: "", body: "" });
  const [renewOpen, setRenewOpen] = useState(false);
  const [code, setCode] = useState("");

  useEffect(() => {
    const t = setInterval(() => {
      reloadStatus();
      queue.reload();
    }, 3000);
    return () => clearInterval(t);
  }, [reloadStatus, queue.reload]); // eslint-disable-line react-hooks/exhaustive-deps

  const all = useMemo(() => queue.data ?? [], [queue.data]);
  const count = (st: string) => all.filter((m) => (st === "PENDING" ? m.status === "PENDING" || m.status === "SENDING" : m.status === st)).length;
  const rows = filter ? all.filter((m) => (filter === "PENDING" ? m.status === "PENDING" || m.status === "SENDING" : m.status === filter)) : all;

  const conn = async (action: "connect" | "logout") => {
    if (action === "logout" && !(await askConfirm("WhatsApp log out karein? Dobara QR scan karna padega.", { okLabel: "Log out", danger: true }))) return;
    try {
      await api("/api/whatsapp", { body: { action } });
      reloadStatus();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const queueAction = async (body: Record<string, unknown>, success?: string) => {
    try {
      const r = await api<{ queued?: number }>("/api/whatsapp/queue", { body });
      if (body.action === "runReminders") {
        toast.success(`${r.queued ?? 0} reminder line mein lag gaye`);
        upcoming.reload();
      }
      else if (success) toast.success(success);
      queue.reload();
      return true;
    } catch (e) {
      toast.error((e as Error).message);
      return false;
    }
  };

  const renew = async () => {
    try {
      const r = await api<WAPackage>("/api/whatsapp/renew", { body: { code } });
      toast.success(`Package renew ho gaya: ${r.limit.toLocaleString("en-PK")} messages`);
      setCode("");
      setRenewOpen(false);
      reloadStatus();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const status = wa?.status ?? "DISCONNECTED";
  const connected = status === "CONNECTED";
  const meNumber = wa?.me ? wa.me.id.split(":")[0].split("@")[0] : "";

  return (
    <div>
      <PageHeader
        title="WhatsApp"
        description="Messages line mein lagte hain aur connect hone par khud jate hain (har message ke beech thora waqfa)"
        actions={<Button size="lg" onClick={() => setSendOpen(true)}><MessageSquarePlus /> Naya message</Button>}
      />
      <div className="space-y-5 p-6">
        {/* ---- connection ---- */}
        <div
          className={cn(
            "relative overflow-hidden rounded-2xl p-6 text-white shadow-lg",
            connected ? "bg-gradient-to-br from-[#128c7e] to-[#25d366]" : status === "QR" || status === "CONNECTING" ? "bg-gradient-to-br from-amber-500 to-orange-500" : "bg-gradient-to-br from-slate-600 to-slate-800",
          )}
        >
          <div className="pointer-events-none absolute -right-10 -top-14 h-52 w-52 rounded-full bg-white/10" />
          <div className="relative flex flex-wrap items-center gap-5">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white/20">
              {status === "QR" ? <QrCode className="h-8 w-8" /> : status === "CONNECTING" ? <Loader2 className="h-8 w-8 animate-spin" /> : <MessageCircle className="h-8 w-8" />}
            </div>
            <div className="min-w-56 flex-1">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest opacity-90">
                <span className={cn("h-2.5 w-2.5 rounded-full", connected ? "animate-pulse bg-white" : "bg-white/60")} />
                {connected ? "Connected" : status === "QR" ? "QR scan karein" : status === "CONNECTING" ? "Connect ho raha hai…" : "Connected nahi"}
              </div>
              {connected && wa?.me ? (
                <>
                  <div className="mt-1 text-2xl font-black">{prettyPhone(meNumber)}</div>
                  {wa.me.name && <div className="text-sm opacity-90">{wa.me.name}</div>}
                </>
              ) : (
                <div className="mt-1 text-lg font-bold">
                  {status === "QR" ? "Dukaan ke phone se neeche wala QR scan karein" : status === "CONNECTING" ? "Zara intezar karein…" : "Dukaan ka WhatsApp jodne ke liye Connect dabayein"}
                </div>
              )}
              {wa?.lastError && !connected && <div className="mt-1 text-xs opacity-90">{wa.lastError}</div>}
            </div>
            <div className="flex gap-2">
              {!connected && (
                <Button size="lg" variant="secondary" className="bg-white font-bold text-foreground hover:bg-white/90" onClick={() => conn("connect")} disabled={status === "CONNECTING" || status === "QR"}>
                  <Plug /> Connect
                </Button>
              )}
              <Button size="lg" variant="outline" className="border-white/40 bg-white/10 text-white hover:bg-white/20 hover:text-white" onClick={() => conn("logout")} disabled={!wa?.hasSession && !connected && status !== "QR"}>
                <LogOut /> Logout
              </Button>
            </div>
          </div>

          {status === "QR" && wa?.qrDataUrl && (
            <div className="relative mt-5 flex flex-wrap items-center gap-6 rounded-xl bg-white p-4 text-foreground">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={wa.qrDataUrl} alt="WhatsApp QR code" className="h-56 w-56 rounded-lg border p-2" />
              <ol className="space-y-3 text-sm">
                {["Dukaan ke phone mein WhatsApp kholein", "⋮ menu → Linked devices", "Link a device dabayein aur yeh QR scan karein"].map((t, i) => (
                  <li key={i} className="flex items-center gap-3">
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#25d366] text-sm font-bold text-white">{i + 1}</span> {t}
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>

        {wa?.package && <PackageCard p={wa.package} waiting={count("PENDING")} onRenew={() => setRenewOpen(true)} />}

        {/* ---- counts + actions ---- */}
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <CountCard label="Line mein" value={count("PENDING")} cls="bg-amber-500/15 text-amber-600" icon={<Clock className="h-5 w-5" />} active={filter === "PENDING"} onClick={() => setFilter(filter === "PENDING" ? "" : "PENDING")} />
          <CountCard label="Chale gaye" value={count("SENT")} cls="bg-emerald-500/10 text-emerald-600" icon={<CheckCheck className="h-5 w-5" />} active={filter === "SENT"} onClick={() => setFilter(filter === "SENT" ? "" : "SENT")} />
          <CountCard label="Nahi gaye" value={count("FAILED")} cls="bg-rose-500/10 text-rose-600" icon={<AlertCircle className="h-5 w-5" />} active={filter === "FAILED"} onClick={() => setFilter(filter === "FAILED" ? "" : "FAILED")} />
          <Card>
            <div className="flex h-full flex-col justify-center gap-2 p-4">
              <Button variant="outline" className="justify-start" onClick={() => queueAction({ action: "runReminders" })}><BellRing className="text-amber-600" /> Reminders abhi bhejein</Button>
              <Button variant="outline" className="justify-start" disabled={!count("FAILED")} onClick={() => queueAction({ action: "retryFailed" }, "Nahi gaye messages dobara line mein")}><RotateCcw className="text-rose-600" /> Nahi gaye dobara bhejein</Button>
            </div>
          </Card>
        </div>

        {/* ---- upcoming reminders ---- */}
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center gap-3 border-b px-5 py-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600"><CalendarClock className="h-5 w-5" /></div>
            <div>
              <div className="font-bold">Aane wale reminders</div>
              <div className="text-xs text-muted-foreground">Oil change ki date aate hi khud jayenge (din mein ek dafa check hota hai)</div>
            </div>
          </div>
          {!upcoming.data?.length ? (
            <div className="px-5 py-6 text-center text-sm text-muted-foreground">Abhi koi reminder baqi nahi</div>
          ) : (
            <div className="divide-y">
              {upcoming.data.map((v) => {
                const dd = dayDiff(v.nextServiceDate);
                const noPhone = !v.customer?.phone;
                return (
                  <div key={v.id} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-5 py-2.5 text-sm hover:bg-muted/30">
                    <Link href={`/vehicles/${v.id}`} className="hover:opacity-75"><Plate number={v.number} className="text-xs" /></Link>
                    <div className="min-w-40 flex-1">
                      <div className="font-semibold">{v.customer?.name ?? "-"}</div>
                      <div className="text-xs text-muted-foreground">{v.customer?.phone ? phoneList(v.customer.phone, v.customer.phone2).map((n) => prettyPhone(n)).join(" · ") : "Phone nahi: reminder nahi ja sakta"}</div>
                    </div>
                    {v.nextKm != null && <span className="text-xs text-muted-foreground">Agla {v.nextKm.toLocaleString("en-PK")} KM</span>}
                    <span className="text-xs">{formatDate(v.nextServiceDate)}</span>
                    <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-bold",
                      noPhone ? "bg-muted text-muted-foreground" : dd <= 0 ? "bg-destructive/10 text-destructive" : dd <= 7 ? "bg-amber-500/15 text-amber-700" : "bg-emerald-500/10 text-emerald-700")}>
                      {noPhone ? "Phone nahi" : dd < 0 ? `${-dd} din late: agle check par jayega` : dd === 0 ? "Aaj jayega" : dd === 1 ? "Kal jayega" : `${dd} din baad`}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        {/* ---- messages ---- */}
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center gap-3 border-b px-5 py-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600"><MessageCircle className="h-5 w-5" /></div>
            <div className="font-bold">Messages</div>
            <div className="ml-auto flex overflow-hidden rounded-xl border">
              {[["", "Sab", all.length], ["PENDING", "Line mein", count("PENDING")], ["SENT", "Chale gaye", count("SENT")], ["FAILED", "Nahi gaye", count("FAILED")]].map(([k, l, n], i) => (
                <button key={String(k)} onClick={() => setFilter(String(k))}
                  className={cn("flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium transition-colors", i > 0 && "border-l", filter === k ? "bg-primary text-primary-foreground" : "bg-card hover:bg-accent")}>
                  {l} <span className={cn("rounded-full px-1.5 text-[11px]", filter === k ? "bg-white/20" : "bg-muted")}>{n}</span>
                </button>
              ))}
            </div>
          </div>

          {rows.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-6 py-14 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-muted"><MessageCircle className="h-8 w-8 text-muted-foreground" /></div>
              <div className="font-semibold">{queue.loading && !queue.data ? "Load ho raha hai…" : "Koi message nahi"}</div>
            </div>
          ) : (
            <div className="divide-y">
              {rows.map((m) => {
                const t = TYPE_STYLE[m.type] ?? TYPE_STYLE.CUSTOM;
                const st = STATUS_PILL[m.status] ?? { label: m.status, cls: "bg-muted text-muted-foreground", icon: null };
                return (
                  <div key={m.id} className="flex flex-wrap items-start gap-x-4 gap-y-2 px-5 py-3 transition-colors hover:bg-muted/30">
                    <span className={cn("mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", t.cls)}>{t.icon}</span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-sm">
                        <span className="flex items-center gap-1 font-semibold"><Smartphone className="h-3.5 w-3.5 text-muted-foreground" /> {prettyPhone(m.phone)}</span>
                        <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-bold uppercase", t.cls)}>{t.label}</span>
                        {m.invoice && <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px]">{m.invoice.invoiceNo}</span>}
                        <span className="text-xs text-muted-foreground">{formatDateTime(m.sentAt ?? m.scheduledAt)}</span>
                      </div>
                      <div className="mt-1 line-clamp-2 max-w-3xl rounded-lg rounded-tl-sm bg-[#dcf8c6]/60 px-3 py-1.5 text-xs text-foreground/90" title={m.body}>{m.body}</div>
                      {m.lastError && m.status !== "SENT" && <div className="mt-1 text-[11px] text-destructive">{m.lastError}</div>}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold", st.cls)}>
                        {st.icon} {st.label}{m.attempts > 1 ? ` · ${m.attempts}x` : ""}
                      </span>
                      {m.status !== "SENT" && m.status !== "SENDING" && (
                        <Button size="icon" variant="ghost" className="h-8 w-8" title="Dobara bhejein" onClick={() => queueAction({ action: "retry", id: m.id }, "Dobara line mein")}><RefreshCw /></Button>
                      )}
                      <Button size="icon" variant="ghost" className="h-8 w-8 hover:bg-destructive/10 hover:text-destructive" title="Delete"
                        onClick={async () => (await askConfirm("Yeh message delete karein?", { okLabel: "Delete", danger: true })) && queueAction({ action: "delete", id: m.id })}>
                        <Trash2 />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
        {/* ---- log (to find problems on the shop's PC) ---- */}
        <Card className="overflow-hidden">
          <button type="button" onClick={() => setShowLog(!showLog)} className="flex w-full items-center gap-3 px-5 py-3 text-left hover:bg-muted/30">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-500/10 text-slate-600"><ScrollText className="h-5 w-5" /></div>
            <div>
              <div className="font-bold">WhatsApp log</div>
              <div className="text-xs text-muted-foreground">Message na jaye to yahan wajah likhi hoti hai (screenshot bhej dein)</div>
            </div>
            <span className="ml-auto text-xs font-semibold text-primary">{showLog ? "Band karein" : "Dekhein"}</span>
          </button>
          {showLog && (
            <div className="max-h-80 overflow-y-auto border-t bg-slate-950 px-4 py-3 font-mono text-[11px] leading-relaxed text-slate-200">
              {!log.data?.length ? (
                <div className="text-slate-400">{log.loading ? "Load ho raha hai…" : "Abhi kuch nahi likha"}</div>
              ) : (
                log.data.map((l, i) => (
                  <div key={i} className={cn(/fail|error|timeout|jawab nahi|nahi hai|close/i.test(l) ? "text-rose-300" : /sent|connected as|open/i.test(l) ? "text-emerald-300" : "")}>{l}</div>
                ))
              )}
              <button type="button" onClick={() => log.reload()} className="mt-2 rounded border border-slate-600 px-2 py-0.5 text-slate-300 hover:bg-slate-800">Refresh</button>
            </div>
          )}
        </Card>
      </div>

      <Dialog open={renewOpen} onOpenChange={setRenewOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Renewal code</DialogTitle>
            <DialogDescription>Code aam tor par WhatsApp par khud lag jata hai. Na lage to wahi code yahan paste karein.</DialogDescription>
          </DialogHeader>
          <textarea autoFocus rows={4} value={code} onChange={(e) => setCode(e.target.value)} placeholder="BOS1-…"
            className="w-full resize-none break-all rounded-xl border border-input bg-card px-3 py-2.5 font-mono text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring" />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRenewOpen(false)}>Cancel</Button>
            <Button disabled={!code.trim()} onClick={renew}><KeyRound /> Renew karein</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={sendOpen} onOpenChange={setSendOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#25d366]/15 text-[#128c7e]"><MessageSquarePlus className="h-5 w-5" /></div>
              <div>
                <DialogTitle>Naya message</DialogTitle>
                <DialogDescription>Line mein lagega aur WhatsApp connect hone par chala jayega.</DialogDescription>
              </div>
            </div>
          </DialogHeader>
          <Field label="Mobile number"><PhoneFields phone={msg.phone} phone2={msg.phone2} onChange={(phone, phone2) => setMsg({ ...msg, phone, phone2 })} /></Field>
          <Field label="Message">
            <textarea rows={5} value={msg.body} onChange={(e) => setMsg({ ...msg, body: e.target.value })} placeholder="Assalam o Alaikum…"
              className="w-full resize-y rounded-xl border border-input bg-card px-3 py-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" />
          </Field>
          {msg.body.trim() && (
            <div className="rounded-xl bg-[#e7ddd3] p-3">
              <div className="ml-auto max-w-[90%] whitespace-pre-wrap rounded-xl rounded-tr-sm bg-[#dcf8c6] px-3 py-2 text-[13px] text-black shadow-sm">{msg.body}</div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setSendOpen(false)}>Cancel</Button>
            <Button
              className="bg-[#128c7e] text-white hover:bg-[#0f7a6e]"
              disabled={!msg.phone || !msg.body}
              onClick={async () => {
                if (await queueAction({ action: "send", phone: joinPhones(msg.phone, msg.phone2), body: msg.body }, "Message line mein lag gaya")) {
                  setMsg({ phone: "", phone2: "", body: "" });
                  setSendOpen(false);
                }
              }}
            >
              <Send /> Bhejein
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Paid message package: how many messages are used / left, and the shop id needed to renew it. */
function PackageCard({ p, waiting, onRenew }: { p: WAPackage; waiting: number; onRenew: () => void }) {
  const over = p.remaining === 0;
  const low = !over && p.remaining <= 100;
  const n = (v: number) => v.toLocaleString("en-PK");
  const copyId = async () => {
    try {
      await navigator.clipboard.writeText(p.shopId);
      toast.success("Shop ID copy ho gayi");
    } catch {
      toast.error("Copy nahi hui, Shop ID khud likh lein");
    }
  };
  return (
    <Card className={cn(over && "border-destructive/50 bg-destructive/5", low && "border-amber-500/50 bg-amber-500/5")}>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-4 p-5">
        <div className={cn("flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl", over ? "bg-destructive/10 text-destructive" : low ? "bg-amber-500/15 text-amber-600" : "bg-emerald-500/10 text-emerald-600")}>
          <Gauge className="h-6 w-6" />
        </div>
        <div className="min-w-64 flex-1">
          <div className="flex flex-wrap items-baseline gap-x-2">
            <span className="text-2xl font-black">{n(p.used)}</span>
            <span className="text-sm text-muted-foreground">/ {n(p.limit)} messages bheje</span>
            <span className={cn("ml-auto text-sm font-bold", over ? "text-destructive" : low ? "text-amber-700" : "text-emerald-700")}>{over ? "Package khatam" : `${n(p.remaining)} baqi`}</span>
          </div>
          <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-muted">
            <div className={cn("h-full rounded-full transition-all", over ? "bg-destructive" : low ? "bg-amber-500" : "bg-emerald-500")} style={{ width: `${Math.min(100, (p.used / p.limit) * 100)}%` }} />
          </div>
          <div className={cn("mt-1.5 text-xs", over ? "font-semibold text-destructive" : "text-muted-foreground")}>
            {over
              ? `Messages ruk gaye hain${waiting ? ` (${n(waiting)} line mein)` : ""}. Package renew karwayein, phir khud jana shuru ho jayenge.`
              : p.renewedAt ? `Aakhri renew: ${formatDate(p.renewedAt)}` : "Pehla package"}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={copyId} title="Shop ID copy karein" className="rounded-xl border bg-card px-3 py-1.5 text-left hover:bg-accent">
            <span className="block text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Shop ID</span>
            <span className="flex items-center gap-1.5 font-mono text-sm font-bold">{p.shopId} <Copy className="h-3.5 w-3.5 text-muted-foreground" /></span>
          </button>
          <Button variant={over ? "default" : "outline"} onClick={onRenew}><KeyRound /> Code daalein</Button>
        </div>
      </div>
    </Card>
  );
}

function CountCard({ label, value, cls, icon, active, onClick }: { label: string; value: number; cls: string; icon: React.ReactNode; active?: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="text-left">
      <Card className={cn("h-full transition-all hover:-translate-y-0.5 hover:shadow-md", active && "ring-2 ring-primary/40")}>
        <div className="flex items-center gap-4 p-5">
          <div className={cn("flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl", cls)}>{icon}</div>
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</div>
            <div className="text-2xl font-black">{value}</div>
          </div>
        </div>
      </Card>
    </button>
  );
}
