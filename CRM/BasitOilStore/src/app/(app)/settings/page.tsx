"use client";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Barcode, Cloud, DatabaseBackup, Download, Eye, HardDrive, MessageCircle, Plus, Printer, Receipt, Save, Search, ShieldCheck, Store, Tag, Users } from "lucide-react";
import { PageLoader } from "@/components/page-loader";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field, Input, NativeSelect } from "@/components/ui/input";
import { api, useApi } from "@/lib/api-client";
import { invalidatePrintSettings, isDesktop, printTest } from "@/lib/print-client";
import type { Settings, Worker } from "@/lib/types";

type Printer = { name: string; displayName: string; isDefault: boolean };

export default function SettingsPage() {
  const { data } = useApi<Settings>("/api/settings");
  const [s, setS] = useState<Settings>({});
  const [printers, setPrinters] = useState<Printer[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState("shop");
  /** last saved values (to show "not saved" when something changed) */
  const [saved, setSaved] = useState<Settings | null>(null);

  useEffect(() => {
    if (data) {
      setS(data);
      setSaved(data);
    }
  }, [data]);

  useEffect(() => {
    if (isDesktop()) window.basit!.listPrinters().then(setPrinters).catch(() => setPrinters([]));
    else
      api<{ name: string; isDefault: boolean }[]>("/api/print")
        .then((list) => setPrinters(list.map((p) => ({ ...p, displayName: p.name }))))
        .catch(() => setPrinters(null));
  }, []);

  const testPrint = async (target: "receipt" | "tag") => {
    await save();
    const r = await printTest(target);
    if (r.ok) toast.success("Test print sent");
    else toast.error(`Print failed: ${r.error}`);
  };

  const set = (k: string, v: string) => setS((p) => ({ ...p, [k]: v }));
  const text = (k: string, label: string, props: React.ComponentProps<typeof Input> = {}) => (
    <Field label={label}>
      <Input value={s[k] ?? ""} onChange={(e) => set(k, e.target.value)} {...props} />
    </Field>
  );
  const check = (k: string, label: string, sub?: string) => (
    <Toggle on={s[k] === "true"} onChange={(v) => set(k, v ? "true" : "false")} label={label} sub={sub} />
  );
  const printer = (k: string, label: string, icon: React.ReactNode) => (
    <div className="rounded-xl border bg-card p-3">
      <div className="mb-2 flex items-center gap-2 text-sm font-semibold">{icon} {label}</div>
      {printers ? (
        <NativeSelect value={s[k] ?? ""} onChange={(e) => set(k, e.target.value)}>
          <option value="">Windows default printer</option>
          {printers.map((p) => (
            <option key={p.name} value={p.name}>{p.displayName}{p.isDefault ? " (default)" : ""}</option>
          ))}
          {s[k] && !printers.some((p) => p.name === s[k]) && <option value={s[k]}>{s[k]} (nahi mila)</option>}
        </NativeSelect>
      ) : (
        <Input value={s[k] ?? ""} onChange={(e) => set(k, e.target.value)} placeholder="Printer ka naam" />
      )}
    </div>
  );

  const save = async () => {
    setSaving(true);
    try {
      const { lastReminderRun: _skip, reminder30Done: _skip2, ...values } = s;
      void _skip; void _skip2;
      const r = await api<Settings>("/api/settings", { method: "PUT", body: values });
      setS(r);
      setSaved(r);
      invalidatePrintSettings();
      toast.success("Settings save ho gayin");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  // unsaved changes? (ignore values the server writes by itself)
  const AUTO = ["lastReminderRun", "lastAutoBackupDay", "lastBackupAt", "lastBackupInfo", "reminder30Done"];
  const dirty = !!saved && Object.keys({ ...saved, ...s }).some((k) => !AUTO.includes(k) && (saved[k] ?? "") !== (s[k] ?? ""));

  const SECTIONS = [
    { k: "shop", l: "Dukaan", sub: "Naam, pata, phone", icon: <Store className="h-5 w-5" />, cls: "bg-blue-500/10 text-blue-600" },
    { k: "print", l: "Printing", sub: "Receipt, tag, label printer", icon: <Printer className="h-5 w-5" />, cls: "bg-violet-500/10 text-violet-600" },
    { k: "wa", l: "Service & WhatsApp", sub: "Reminders aur messages", icon: <MessageCircle className="h-5 w-5" />, cls: "bg-emerald-500/10 text-emerald-600" },
    { k: "workers", l: "Workers", sub: "Mechanic / karigar", icon: <Users className="h-5 w-5" />, cls: "bg-amber-500/15 text-amber-600" },
    { k: "backup", l: "Backup", sub: "Data mehfooz rakhein", icon: <DatabaseBackup className="h-5 w-5" />, cls: "bg-rose-500/10 text-rose-600" },
  ];
  const cur = SECTIONS.find((x) => x.k === tab) ?? SECTIONS[0];
  const pm = s.printMode || "RAW";

  return (
    <div>
      <PageHeader
        title="Settings"
        description="Dukaan, printer, WhatsApp, workers aur backup ki settings"
        actions={
          <div className="flex items-center gap-3">
            {dirty && <span className="flex items-center gap-1.5 rounded-full bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-700"><span className="h-2 w-2 animate-pulse rounded-full bg-amber-500" /> Badlaav save nahi hue</span>}
            <Button size="lg" onClick={save} disabled={saving || !data} className={cn(dirty && "shadow-lg ring-2 ring-amber-400/60")}><Save /> {saving ? "Saving…" : "Save Settings"}</Button>
          </div>
        }
      />
      {!data ? (
        <PageLoader text="Settings load ho rahi hain" />
      ) : (
        <div className="grid gap-5 p-6 lg:grid-cols-[260px_minmax(0,1fr)]">
          {/* ---- section list ---- */}
          <nav className="space-y-1.5 lg:sticky lg:top-6 lg:self-start">
            {SECTIONS.map((x) => (
              <button
                key={x.k}
                type="button"
                onClick={() => setTab(x.k)}
                className={cn("flex w-full items-center gap-3 rounded-xl border p-3 text-left transition-all", tab === x.k ? "border-primary bg-primary/5 shadow-sm ring-1 ring-primary/20" : "bg-card hover:border-primary/30 hover:bg-accent/40")}
              >
                <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", x.cls)}>{x.icon}</span>
                <span className="min-w-0">
                  <span className={cn("block font-semibold", tab === x.k && "text-primary")}>{x.l}</span>
                  <span className="block truncate text-xs text-muted-foreground">{x.sub}</span>
                </span>
              </button>
            ))}
          </nav>

          {/* ---- content ---- */}
          <div className="min-w-0 space-y-4">
            <div className="flex items-center gap-3">
              <span className={cn("flex h-11 w-11 items-center justify-center rounded-xl", cur.cls)}>{cur.icon}</span>
              <div>
                <h2 className="text-lg font-bold">{cur.l}</h2>
                <p className="text-sm text-muted-foreground">{cur.sub}</p>
              </div>
            </div>

            {tab === "shop" && (
              <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
                <Card><CardContent className="grid gap-3 pt-5 md:grid-cols-2">
                  {text("shopName", "Dukaan ka naam")}
                  {text("shopTagline", "Tagline (naam ke neeche)")}
                  {text("shopAddress", "Pata")}
                  {text("shopPhone", "Phone")}
                  <div className="md:col-span-2">{text("receiptFooter", "Receipt ke neeche ka message")}</div>
                </CardContent></Card>
                {/* live receipt preview */}
                <div>
                  <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground"><Eye className="h-3.5 w-3.5" /> Receipt aisi dikhegi</div>
                  <div className="mx-auto w-full max-w-[300px] rounded-sm bg-white px-5 py-6 font-mono text-[12px] text-black shadow-lg ring-1 ring-black/5">
                    <div className="text-center">
                      <div className="text-2xl font-black tracking-wider">{s.shopName || "BASIT"}</div>
                      <div className="text-sm font-bold">{s.shopTagline || ""}</div>
                      {s.shopAddress && <div className="mt-1 text-[11px]">{s.shopAddress}</div>}
                      {s.shopPhone && <div className="text-[11px]">Ph: {s.shopPhone}</div>}
                    </div>
                    <div className="my-2 border-t border-dashed border-black/60" />
                    <div className="flex justify-between"><span>Zic ATF 3 1L</span><span>2,275</span></div>
                    <div className="flex justify-between"><span>Oil Filter</span><span>350</span></div>
                    <div className="my-2 border-t border-dashed border-black/60" />
                    <div className="flex justify-between font-bold"><span>TOTAL</span><span>Rs 2,625</span></div>
                    <div className="my-2 border-t border-dashed border-black/60" />
                    <div className="text-center text-[11px]">{s.receiptFooter || ""}</div>
                  </div>
                </div>
              </div>
            )}

            {tab === "print" && (
              <div className="space-y-4">
                <Card><CardContent className="space-y-3 pt-5">
                  <div className="text-sm font-semibold">Receipt aur tag kaise print hon?</div>
                  <div className="grid gap-3 md:grid-cols-2">
                    {([
                      ["RAW", "Thermal ESC/POS", "Recommended: poori width, bold, auto-cut. Har driver ke saath chalta hai (Generic / Text Only bhi)."],
                      ["HTML", "Windows driver (graphics)", "Page Windows driver se print hota hai. Printer ka apna driver aur 80mm paper size chahiye."],
                    ] as const).map(([v, l, d]) => (
                      <button key={v} type="button" onClick={() => set("printMode", v)}
                        className={cn("rounded-xl border p-4 text-left transition-all", pm === v ? "border-primary bg-primary/5 ring-2 ring-primary/20" : "hover:bg-accent/40")}>
                        <div className="flex items-center gap-2 font-semibold">
                          <span className={cn("flex h-5 w-5 items-center justify-center rounded-full border-2", pm === v ? "border-primary" : "border-muted-foreground/40")}>
                            {pm === v && <span className="h-2.5 w-2.5 rounded-full bg-primary" />}
                          </span>
                          {l}
                        </div>
                        <div className="mt-1 pl-7 text-xs text-muted-foreground">{d}</div>
                      </button>
                    ))}
                  </div>
                </CardContent></Card>

                <Card><CardContent className="space-y-3 pt-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-sm font-semibold">Printers</div>
                    <div className="flex gap-2">
                      <Button size="sm" variant="outline" onClick={() => testPrint("receipt")}><Printer /> Receipt test</Button>
                      <Button size="sm" variant="outline" onClick={() => testPrint("tag")}><Tag /> Tag test</Button>
                    </div>
                  </div>
                  {!printers && <p className="text-xs text-muted-foreground">Printers ki list desktop app mein aati hai. Khali chhorein to Windows ka default printer.</p>}
                  <div className="grid gap-3 md:grid-cols-3">
                    {printer("receiptPrinter", "Receipt (80mm thermal)", <Receipt className="h-4 w-4 text-violet-600" />)}
                    {printer("tagPrinter", "Service tag", <Tag className="h-4 w-4 text-amber-600" />)}
                    {printer("labelPrinter", "Barcode label", <Barcode className="h-4 w-4 text-blue-600" />)}
                  </div>
                </CardContent></Card>

                <Card><CardContent className="space-y-3 pt-5">
                  <div className="text-sm font-semibold">Kaghaz ka size</div>
                  <div className="grid gap-3 md:grid-cols-5">
                    {text("receiptWidthMm", "Receipt width (mm)", { type: "number" })}
                    {text("receiptChars", "Ek line mein huroof", { type: "number", placeholder: "auto (80mm = 48)" })}
                    {text("tagWidthMm", "Tag width (mm)", { type: "number" })}
                    {text("labelWidthMm", "Label width (mm)", { type: "number" })}
                    {text("labelHeightMm", "Label height (mm)", { type: "number" })}
                  </div>
                </CardContent></Card>

                <Card><CardContent className="space-y-2 pt-5">
                  <div className="mb-1 text-sm font-semibold">Khud print</div>
                  {check("printReceiptOnCheckout", "Checkout par receipt khud print ho", "Har bill ke baad receipt")}
                  {check("printTagOnCheckout", "Checkout par service tag khud print ho", "Agle oil change ki parchi")}
                  {check("silentPrint", "Silent printing", "Print ki window nahi khulegi (desktop app)")}
                </CardContent></Card>
              </div>
            )}

            {tab === "wa" && (
              <div className="space-y-4">
                <Card><CardContent className="space-y-3 pt-5">
                  <div className="text-sm font-semibold">Agli service</div>
                  <div className="grid gap-3 md:grid-cols-3">
                    <Field label="Kitne din baad reminder / agli service" hint={`= ${(Number(s.serviceIntervalMonths || 1) * 30).toFixed(0)} din (naye bills par lagega)`}>
                      <div className="flex gap-1.5">
                        <Input type="number" min="1" step="1" className="min-w-0 flex-1"
                          value={s.serviceIntervalMonths ? String(Math.round(Number(s.serviceIntervalMonths) * 30)) : ""}
                          onChange={(e) => set("serviceIntervalMonths", e.target.value ? String(Math.max(1, Number(e.target.value)) / 30) : "")} />
                        {[30, 45, 60, 90].map((d) => (
                          <button key={d} type="button" onClick={() => set("serviceIntervalMonths", String(d / 30))}
                            className={cn("rounded-lg border px-2 text-xs font-semibold", Math.round(Number(s.serviceIntervalMonths) * 30) === d ? "border-primary bg-primary text-primary-foreground" : "hover:bg-accent")}>
                            {d}
                          </button>
                        ))}
                      </div>
                    </Field>
                    {text("kmIntervals", "Agle KM ke button (comma se)", { placeholder: "3000,5000" })}
                    {text("waDelaySeconds", "Messages ke beech waqfa (second)", { type: "number", min: "5" })}
                  </div>
                </CardContent></Card>
                <Card><CardContent className="space-y-2 pt-5">
                  <div className="mb-1 text-sm font-semibold">WhatsApp</div>
                  {check("waEnabled", "WhatsApp messages chalu", "Band karne se koi message nahi jayega")}
                  {check("waAutoBill", "Checkout par bill + PDF bhejein", "Customer ko bill WhatsApp par")}
                  {check("waAutoReminder", "Roz oil change ke reminders bhejein", "Jin gaadiyon ki date aa gayi")}
                </CardContent></Card>
                <TemplateEditor
                  title="Bill ka message"
                  sub="Checkout ke baad customer ko jata hai"
                  value={s.billTemplate ?? ""}
                  onChange={(v) => set("billTemplate", v)}
                  keys={["name", "shop", "invoiceNo", "vehicle", "total", "paid", "remaining", "nextKm", "nextDate"]}
                  sample={{ ...SAMPLE, shop: shopTitleOf(s) }}
                />
                <TemplateEditor
                  title="Reminder ka message"
                  sub="Oil change ki date aane par jata hai"
                  value={s.reminderTemplate ?? ""}
                  onChange={(v) => set("reminderTemplate", v)}
                  keys={["name", "vehicle", "model", "lastDate", "lastKm", "nextKm", "nextDate", "shop"]}
                  sample={{ ...SAMPLE, shop: shopTitleOf(s) }}
                />
              </div>
            )}

            {tab === "backup" && <BackupTab s={s} set={set} save={save} />}
            {tab === "workers" && <WorkersTab />}
          </div>
        </div>
      )}
    </div>
  );
}

/** Same rule as the server: shop name + tagline ("BASIT OIL STORE"). */
const shopTitleOf = (s: Settings) => {
  const name = (s.shopName ?? "").trim();
  const tag = (s.shopTagline ?? "").trim();
  return !tag || name.toLowerCase().includes(tag.toLowerCase()) ? name : `${name} ${tag}`;
};

/** Example values for the message preview. */
const SAMPLE: Record<string, string> = {
  name: "Daniyal Khan", invoiceNo: "INV-000123", vehicle: "LEA-1234", model: "City 2016", total: "Rs. 2,625", paid: "Rs. 2,000",
  remaining: "Rs. 625", nextKm: "13,000", nextDate: "15 Jan 2027", lastDate: "15 Oct 2026", lastKm: "10,000",
};
const KEY_LABEL: Record<string, string> = {
  name: "Naam", shop: "Dukaan", invoiceNo: "Bill no", vehicle: "Gaadi no", model: "Model", total: "Total", paid: "Diye",
  remaining: "Baqi", nextKm: "Agla KM", nextDate: "Agli date", lastDate: "Pichli date", lastKm: "Pichla KM",
};

/** WhatsApp *bold* / _italic_ → simple preview markup. */
function waPreview(text: string) {
  return text.split("\n").map((line, i) => (
    <div key={i} className="min-h-[1.2em]">
      {line.split(/(\*[^*\n]+\*|_[^_\n]+_)/g).map((part, j) =>
        part.startsWith("*") && part.endsWith("*") && part.length > 2 ? <b key={j}>{part.slice(1, -1)}</b>
        : part.startsWith("_") && part.endsWith("_") && part.length > 2 ? <i key={j}>{part.slice(1, -1)}</i>
        : <span key={j}>{part}</span>,
      )}
    </div>
  ));
}

/** Message template editor: click a chip to insert {placeholder} at the cursor; live WhatsApp-style preview. */
function TemplateEditor({ title, sub, value, onChange, keys, sample }: {
  title: string; sub: string; value: string; onChange: (v: string) => void; keys: string[]; sample: Record<string, string>;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const insert = (k: string) => {
    const el = ref.current;
    const tag = `{${k}}`;
    if (!el) return onChange(value + tag);
    const a = el.selectionStart ?? value.length;
    const b = el.selectionEnd ?? value.length;
    onChange(value.slice(0, a) + tag + value.slice(b));
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(a + tag.length, a + tag.length);
    });
  };
  const preview = value.replace(/\{(\w+)\}/g, (m, k: string) => sample[k] ?? m);
  return (
    <Card className="overflow-hidden">
      <div className="flex items-center gap-3 border-b px-5 py-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600"><MessageCircle className="h-5 w-5" /></div>
        <div>
          <div className="font-semibold">{title}</div>
          <div className="text-xs text-muted-foreground">{sub}</div>
        </div>
      </div>
      <div className="grid gap-4 p-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-2">
          <div className="flex flex-wrap gap-1.5">
            {keys.map((k) => (
              <button key={k} type="button" onClick={() => insert(k)} title={`{${k}} daalein`}
                className="rounded-full border bg-card px-2.5 py-1 text-xs font-medium transition-colors hover:border-primary hover:bg-primary/5 hover:text-primary">
                + {KEY_LABEL[k] ?? k}
              </button>
            ))}
          </div>
          <textarea
            ref={ref}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            rows={11}
            className="w-full resize-y rounded-xl border border-input bg-card px-3 py-2.5 font-mono text-[13px] leading-relaxed shadow-xs outline-none [scrollbar-width:thin] focus-visible:ring-2 focus-visible:ring-ring"
          />
          <div className="text-[11px] text-muted-foreground">Tip: <b>*bold*</b> aur <i>_italic_</i> WhatsApp par mote / tirchhe dikhte hain. Upar ke button dabane se cheez cursor ki jagah lag jati hai.</div>
        </div>
        {/* preview */}
        <div className="rounded-2xl bg-[#e7ddd3] p-3 [background-image:radial-gradient(rgba(0,0,0,0.04)_1px,transparent_1px)] [background-size:12px_12px]">
          <div className="mb-2 flex items-center gap-2 rounded-xl bg-[#075e54] px-3 py-2 text-white">
            <div className="flex h-7 w-7 items-center justify-center rounded-full bg-white/20 text-[10px] font-bold">DK</div>
            <div className="text-sm font-semibold">{sample.name}</div>
            <span className="ml-auto text-[10px] opacity-80">Namoona</span>
          </div>
          <div className="relative ml-auto max-w-[95%] rounded-xl rounded-tr-sm bg-[#dcf8c6] px-3 py-2 text-[13px] leading-snug text-black shadow-sm">
            {preview.trim() ? waPreview(preview) : <span className="text-black/50">Message khali hai</span>}
            <div className="mt-1 text-right text-[10px] text-black/45">9:15 pm ✓✓</div>
          </div>
        </div>
      </div>
    </Card>
  );
}

/** On/off switch row. */
function Toggle({ on, onChange, label, sub, disabled }: { on: boolean; onChange: (v: boolean) => void; label: string; sub?: string; disabled?: boolean }) {
  return (
    <button type="button" disabled={disabled} onClick={() => onChange(!on)}
      className={cn("flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors disabled:opacity-50", on ? "border-primary/30 bg-primary/5" : "bg-card hover:bg-accent/40")}>
      <span className={cn("relative h-6 w-11 shrink-0 rounded-full transition-colors", on ? "bg-primary" : "bg-muted-foreground/30")}>
        <span className={cn("absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all", on ? "left-[22px]" : "left-0.5")} />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-medium">{label}</span>
        {sub && <span className="block text-xs text-muted-foreground">{sub}</span>}
      </span>
    </button>
  );
}

type BackupResult = { at: string; reason: string; file: string; cloud: string | null; cloudError: string | null };

function BackupTab({ s, set, save }: { s: Settings; set: (k: string, v: string) => void; save: () => Promise<void> }) {
  const [found, setFound] = useState<{ label: string; path: string }[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState<BackupResult | null>(null);

  useEffect(() => {
    try {
      if (s.lastBackupInfo) setLast(JSON.parse(s.lastBackupInfo));
    } catch {
      /* ignore */
    }
  }, [s.lastBackupInfo]);

  const detect = async () => {
    const list = await api<{ label: string; path: string }[]>("/api/backup?detect=1");
    setFound(list);
    if (list.length === 1 && !s.backupCloudDir) set("backupCloudDir", list[0].path);
  };

  const backupNow = async () => {
    setBusy(true);
    try {
      await save();
      const r = await api<BackupResult>("/api/backup?reason=test", { method: "POST" });
      setLast(r);
      if (r.cloudError) toast.error(`Computer par backup ho gaya, lekin cloud folder mein nahi: ${r.cloudError}`);
      else toast.success(r.cloud ? "Backup ho gaya: computer + cloud folder" : "Backup ho gaya (sirf computer par)");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const on = s.autoBackup !== "false";
  const ago = last ? Math.round((Date.now() - new Date(last.at).getTime()) / 3600000) : null;
  return (
    <div className="space-y-4">
      {/* status */}
      <div className={cn("flex flex-wrap items-center gap-4 rounded-2xl p-5 text-white shadow-lg", last && !last.cloudError ? "bg-gradient-to-br from-emerald-600 to-teal-500" : "bg-gradient-to-br from-amber-500 to-orange-500")}>
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/20"><ShieldCheck className="h-7 w-7" /></div>
        <div className="min-w-0 flex-1">
          {last ? (
            <>
              <div className="text-sm opacity-90">Aakhri backup</div>
              <div className="text-xl font-black">{new Date(last.at).toLocaleString("en-PK")}</div>
              <div className="text-xs opacity-90">{ago !== null && (ago < 1 ? "Abhi abhi" : ago < 48 ? `${ago} ghante pehle` : `${Math.round(ago / 24)} din pehle`)} · {last.cloud ? "Computer + cloud dono par" : "Sirf is computer par"}</div>
            </>
          ) : (
            <>
              <div className="text-xl font-black">Abhi tak koi backup nahi hua</div>
              <div className="text-xs opacity-90">Neeche &quot;Save + abhi backup lo&quot; dabayein</div>
            </>
          )}
        </div>
        <Button size="lg" variant="secondary" className="bg-white font-bold text-foreground hover:bg-white/90" onClick={backupNow} disabled={busy}>
          <DatabaseBackup /> {busy ? "Backup ho raha hai…" : "Save + abhi backup lo"}
        </Button>
      </div>
      {last && (
        <Card><CardContent className="space-y-1 pt-4 text-xs">
          <div className="flex items-center gap-1.5"><HardDrive className="h-3.5 w-3.5 text-muted-foreground" /> Computer: <span className="truncate font-mono">{last.file}</span></div>
          {last.cloud && <div className="flex items-center gap-1.5 text-success"><Cloud className="h-3.5 w-3.5" /> Cloud: <span className="truncate font-mono">{last.cloud}</span></div>}
          {last.cloudError && <div className="text-destructive">Cloud copy nahi hui: {last.cloudError}</div>}
          {!last.cloud && !last.cloudError && <div className="text-destructive">Cloud folder set nahi: backup sirf isi computer par hai.</div>}
        </CardContent></Card>
      )}

      {/* daily */}
      <Card><CardContent className="space-y-3 pt-5">
        <div>
          <div className="text-sm font-semibold">Roz ka automatic backup</div>
          <p className="text-xs text-muted-foreground">
            Saara data (products, stock, bills, customers, khata, kharcha) roz set kiye waqt par aur app band karte waqt khud save hota hai.
            App us waqt band thi to agli dafa khulte hi. Aakhri 30 din computer par, 60 din cloud mein.
          </p>
        </div>
        <div className="grid gap-3 md:grid-cols-[1fr_auto] md:items-center">
          <Toggle on={on} onChange={(v) => set("autoBackup", v ? "true" : "false")} label="Automatic backup chalu" sub={on ? `Roz ${s.autoBackupTime || "19:00"} baje` : "Band hai: data khatre mein!"} />
          <Field label="Roz kis waqt">
            <Input type="time" className="w-36" value={s.autoBackupTime || "19:00"} onChange={(e) => set("autoBackupTime", e.target.value)} disabled={!on} />
          </Field>
        </div>
      </CardContent></Card>

      {/* cloud */}
      <Card><CardContent className="space-y-3 pt-5">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-500/10 text-sky-600"><Cloud className="h-5 w-5" /></div>
          <div>
            <div className="text-sm font-semibold">Online copy (Google Drive / OneDrive)</div>
            <p className="text-xs text-muted-foreground">
              Computer par <b>Google Drive for Desktop</b> install kar ke Gmail se sign in karein (free 15 GB), phir &quot;Drive dhoondo&quot; dabayein.
              Computer kharab ho jaye to bhi data drive.google.com par mehfooz rahega.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <Field label="Cloud folder" className="min-w-72 flex-1">
            <Input value={s.backupCloudDir ?? ""} onChange={(e) => set("backupCloudDir", e.target.value)} placeholder="e.g. G:\My Drive\Basit Oil Store Backup" />
          </Field>
          <Button variant="outline" onClick={detect}><Search /> Drive dhoondo</Button>
        </div>
        {found && (
          found.length === 0 ? (
            <p className="text-sm text-destructive">Is computer par Google Drive / OneDrive folder nahi mila. Pehle Google Drive for Desktop install kar ke sign in karein.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {found.map((f) => (
                <Button key={f.path} size="sm" variant={s.backupCloudDir === f.path ? "default" : "outline"} onClick={() => set("backupCloudDir", f.path)}>
                  {f.label}: {f.path}
                </Button>
              ))}
            </div>
          )
        )}
      </CardContent></Card>

      {/* manual */}
      <Card><CardContent className="flex flex-wrap items-center gap-3 pt-5">
        <div className="min-w-60 flex-1">
          <div className="text-sm font-semibold">USB mein copy</div>
          <p className="text-xs text-muted-foreground">Backup file download kar ke USB / doosre computer mein rakh lein.</p>
        </div>
        <Button variant="outline" onClick={() => { window.location.href = "/api/backup"; toast.success("Backup file ban rahi hai: save karne ki jagah chunein"); }}>
          <Download /> Backup file download
        </Button>
      </CardContent></Card>

      <p className="rounded-xl bg-muted/60 px-4 py-3 text-xs text-muted-foreground">
        <b>Data wapas lana ho:</b> app band karein, backup file (Drive ya backups folder se) ka naam <b>basit.db</b> kar ke
        <code className="mx-1 rounded bg-card px-1">%APPDATA%\Basit Oil Store\</code> folder mein purani file ki jagah rakh dein.
      </p>
    </div>
  );
}

function WorkersTab() {
  const { data: workers = [], reload } = useApi<Worker[]>("/api/workers?all=1");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");

  const add = async () => {
    if (!name.trim()) return;
    try {
      await api("/api/workers", { body: { name, phone: phone || null } });
      setName("");
      setPhone("");
      reload();
      toast.success("Worker add ho gaya");
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const toggle = async (w: Worker) => {
    await api(`/api/workers/${w.id}`, { method: "PATCH", body: { isActive: !w.isActive } });
    reload();
  };

  return (
    <div className="space-y-4">
      <Card><CardContent className="flex flex-wrap items-end gap-2 pt-5">
        <Field label="Worker / mechanic ka naam" className="min-w-56 flex-1"><Input value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} placeholder="Naam" /></Field>
        <Field label="Phone" className="w-56"><Input value={phone} onChange={(e) => setPhone(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} placeholder="optional" /></Field>
        <Button onClick={add}><Plus /> Worker add karein</Button>
      </CardContent></Card>
      {workers.length === 0 ? (
        <Card><div className="px-6 py-12 text-center text-sm text-muted-foreground">Abhi koi worker nahi</div></Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
          {workers.map((w) => (
            <Card key={w.id} className={cn("transition-all", !w.isActive && "opacity-60")}>
              <div className="flex items-center gap-3 p-4">
                <div className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sm font-bold", w.isActive ? "bg-amber-500 text-white" : "bg-muted text-muted-foreground")}>
                  {w.name.split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0]?.toUpperCase()).join("")}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold">{w.name}</div>
                  <div className="text-xs text-muted-foreground">{w.phone || "No phone"}</div>
                </div>
                <button type="button" onClick={() => toggle(w)} title={w.isActive ? "Band karein" : "Chalu karein"}
                  className={cn("flex items-center gap-2 rounded-full border px-2 py-1 text-xs font-semibold", w.isActive ? "border-success/40 bg-success/10 text-success" : "text-muted-foreground")}>
                  <span className={cn("relative h-5 w-9 rounded-full transition-colors", w.isActive ? "bg-success" : "bg-muted-foreground/30")}>
                    <span className={cn("absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all", w.isActive ? "left-[18px]" : "left-0.5")} />
                  </span>
                  {w.isActive ? "Active" : "Band"}
                </button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
