"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { CalendarDays, Car, CheckCircle2, ChevronUp, PackagePlus, Plus, Printer, Receipt, RotateCcw, Save, Search, ShoppingCart, Tag, Trash2, User, UserPlus, Wrench, X, Droplets, Gauge, Package, Wallet , FileText , Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Input, NativeSelect } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ProductPicker, type ProductPickerHandle } from "@/components/product-picker";
import { DatePicker } from "@/components/date-picker";
import { ProductFields, emptyProduct, type ProductFormValue } from "@/components/product-fields";
import { notifyStockChanged } from "@/components/sidebar";
import { api, useApi, useDebounced } from "@/lib/api-client";
import { useBarcodeScanner } from "@/lib/use-barcode-scanner";
import { printReceipt, printServiceTag } from "@/lib/print-client";
import { detectFilters, isOil, salePricePerUnit, splitPacks, stockDisplay, stockUnits, typeLabel, type FilterChecks , productLabel } from "@/lib/stock";
import { cn, formatDate, formatNum, formatRs, round2, round3, toDateInput, phonesText, prettyPhone, splitPhones } from "@/lib/utils";

const daysFromNow = (n: number) => toDateInput(new Date(Date.now() + n * 86400000));
/** Udhaar without a promised return date */
const NO_DUE_DATE = "none";
import type { Customer, InvoiceWithItems, Product, Settings, Vehicle, Worker } from "@/lib/types";
import { filtersText, oilText, serviceSummary } from "@/lib/service";

interface CartLine {
  key: number;
  product: Product | null; // null = labour / service line
  name: string;
  quantity: string; // liters for oil
  unitPrice: string; // per liter / per piece
}

interface CustomerForm {
  customerId: number | null;
  customerName: string;
  phone: string;
  /** second mobile number (shown after pressing + next to Mobile) */
  phone2: string;
  vehicleNumber: string;
  vehicleModel: string;
  presentKm: string;
  nextKm: string;
  workerId: string;
}

/** "923001234567" → "0300-1234567" for the input box (saved back as 92… by the server) */
const localPhone = (n?: string | null) => prettyPhone(n);

const emptyCustomer = (): CustomerForm => ({ customerId: null, customerName: "", phone: "", phone2: "", vehicleNumber: "", vehicleModel: "", presentKm: "", nextKm: "", workerId: "" });

type VehicleWithLast = Vehicle & { invoices?: InvoiceWithItems[] };
type VehicleHit = VehicleWithLast & { customer: Customer | null };
type CustomerHit = Customer & { vehicles: VehicleWithLast[] };

let lineKey = 1;

const DRAFT_KEY = "pos.draft";
type Draft = {
  form: CustomerForm;
  known: { balance: number; lastVisit?: VehicleHit } | null;
  lines: CartLine[];
  discount: string;
  paid: string;
  paidTouched: boolean;
  labour: string;
  dueDate: string;
  billDate?: string;
};

export default function PosPage() {
  const { data: settings } = useApi<Settings>("/api/settings");
  const { data: workers = [] } = useApi<Worker[]>("/api/workers");
  const kmIntervals = useMemo(() => (settings?.kmIntervals ?? "3000,5000").split(",").map(Number).filter(Boolean), [settings]);

  const [form, setForm] = useState<CustomerForm>(emptyCustomer);
  const [kmStep, setKmStep] = useState<number | null>(null);
  const [known, setKnown] = useState<{ balance: number; lastVisit?: VehicleHit } | null>(null);
  const [lines, setLines] = useState<CartLine[]>([]);
  const [discount, setDiscount] = useState("");
  const [paid, setPaid] = useState("");
  const [paidTouched, setPaidTouched] = useState(false);
  const [opts, setOpts] = useState({ receipt: true, tag: false, whatsapp: true });
  const submitting = useRef(false);
  const autoPrinted = useRef<number | null>(null);
  /** Customer & vehicle fields are optional: hidden = walk-in sale saved without customer details. */
  const [showDetails, setShowDetailsState] = useState(false);
  /** true when the confirm dialog was opened from "Save" (save the bill, don't print). */
  const [saveOnly, setSaveOnly] = useState(false);
  /** how the last bill was finished: saved without print, or which slips were printed */
  const [doneHow, setDoneHow] = useState<{ saveOnly: boolean; receipt: boolean; tag: boolean }>({ saveOnly: false, receipt: false, tag: false });
  /** "Add Product" dialog — create a new product with stock without leaving POS. */
  const [newProd, setNewProd] = useState<{ value: ProductFormValue; qty: string; saving: boolean } | null>(null);

  useEffect(() => {
    try {
      if (localStorage.getItem("pos.showDetails") === "1") setShowDetailsState(true);
    } catch {
      /* storage unavailable */
    }
  }, []);
  const setShowDetails = (v: boolean) => {
    setShowDetailsState(v);
    try {
      localStorage.setItem("pos.showDetails", v ? "1" : "0");
    } catch {
      /* storage unavailable */
    }
  };
  const [busy, setBusy] = useState(false);
  /** which button started the current save (shows its spinner) */
  const [busyKind, setBusyKind] = useState<"save" | "checkout" | null>(null);
  /** when the "done" screen opened — keys/clicks in the first moment belong to the save that just finished */
  const doneAt = useRef(0);
  const [phone2Open, setPhone2Open] = useState(false);
  // Checkout confirmation: service checklist, labour, udhaar due date
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [checks, setChecks] = useState<FilterChecks>({ oil: false, air: false, ac: false });
  const [labour, setLabour] = useState("");
  const [dueDate, setDueDate] = useState("");
  /** "" = today; yyyy-mm-dd = bill of an earlier day */
  const [billDate, setBillDate] = useState("");
  const [done, setDone] = useState<{ invoiceId: number; invoiceNo: string; total: number; remaining: number; change: number; /** numbers the bill goes to */ whatsappQueued: number } | null>(null);
  /** "Stock add karein" from a cart line — top up a product's stock without leaving POS. */
  const [stockAdd, setStockAdd] = useState<{ product: Product; qty: string; price: string; saving: boolean } | null>(null);

  // ---- bill in progress survives switching to another page (cleared after the sale / New Sale) ----
  const draftLoaded = useRef(false);
  /** skip the save that runs in the same pass as the restore (state not applied yet → would store an empty bill) */
  const skipSave = useRef(false);
  useEffect(() => {
    skipSave.current = true;
    try {
      const raw = sessionStorage.getItem(DRAFT_KEY);
      if (raw) {
        const d = JSON.parse(raw) as Draft;
        if (d.form) setForm(d.form);
        if (d.known !== undefined) setKnown(d.known);
        if (Array.isArray(d.lines) && d.lines.length) {
          lineKey = Math.max(lineKey, ...d.lines.map((l) => l.key + 1));
          setLines(d.lines);
          // refresh stock / prices of the restored products
          for (const l of d.lines) {
            if (!l.product) continue;
            api<Product>(`/api/products/${l.product.id}`)
              .then((p) => setLines((ls) => ls.map((x) => (x.product?.id === p.id ? { ...x, product: p } : x))))
              .catch(() => {});
          }
        }
        setDiscount(d.discount ?? "");
        setPaid(d.paid ?? "");
        setPaidTouched(!!d.paidTouched);
        setLabour(d.labour ?? "");
        setDueDate(d.dueDate ?? "");
        setBillDate(d.billDate ?? "");
      }
    } catch {
      /* storage unavailable / bad draft */
    }
    draftLoaded.current = true;
  }, []);
  useEffect(() => {
    if (!draftLoaded.current) return;
    if (skipSave.current) {
      skipSave.current = false;
      return;
    }
    try {
      // sale saved → never bring this cart back (would sell it twice)
      if (done) return sessionStorage.removeItem(DRAFT_KEY);
      const draft: Draft = { form, known, lines, discount, paid, paidTouched, labour, dueDate, billDate };
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    } catch {
      /* storage unavailable */
    }
  }, [form, known, lines, discount, paid, paidTouched, labour, dueDate, billDate, done]);

  const picker = useRef<ProductPickerHandle>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  // barcode scanned while the cursor is anywhere on POS (customer name, KM, nothing…) → straight into the cart
  useBarcodeScanner((code) => void picker.current?.scan(code));

  useEffect(() => {
    if (settings) {
      setOpts({ receipt: settings.printReceiptOnCheckout === "true", tag: settings.printTagOnCheckout === "true", whatsapp: settings.waAutoBill === "true" });
      setKmStep(kmIntervals[0] ?? 3000);
    }
  }, [settings, kmIntervals]);

  const set = (patch: Partial<CustomerForm>) => setForm((f) => ({ ...f, ...patch }));
  const lastInvoice = known?.lastVisit?.invoices?.[0];

  /** Put the same oil (same liters), filters & other items as last visit into the cart, at today's prices. */
  const repeatLast = async () => {
    if (!lastInvoice) return;
    const added: string[] = [];
    const skipped: string[] = [];
    for (const it of lastInvoice.items) {
      if (it.productType === "SERVICE") {
        setLabour(String(it.total));
        continue;
      }
      if (!it.productId) continue;
      try {
        const p = await api<Product>(`/api/products/${it.productId}`);
        if (!p.isActive || stockUnits(p) <= 0) {
          skipped.push(it.name);
          continue;
        }
        setLines((ls) =>
          ls.some((l) => l.product?.id === p.id)
            ? ls
            : [
                ...ls,
                {
                  key: lineKey++,
                  product: p,
                  name: productLabel(p),
                  quantity: String(Math.min(it.quantity, stockUnits(p))),
                  unitPrice: String(round2(salePricePerUnit(p))),
                },
              ],
        );
        added.push(it.name);
      } catch {
        skipped.push(it.name);
      }
    }
    if (added.length) toast.success(`Added: ${added.join(", ")}`);
    if (skipped.length) toast.warning(`Out of stock / removed: ${skipped.join(", ")}`);
  };

  // ---- totals -------------------------------------------------------------
  const labourNum = Math.max(0, Number(labour || 0));
  const subtotal = round2(lines.reduce((s, l) => s + Number(l.quantity || 0) * Number(l.unitPrice || 0), 0) + labourNum);
  const disc = Math.min(Number(discount || 0), subtotal);
  const total = round2(subtotal - disc);
  const paidNum = paidTouched ? Number(paid || 0) : total;
  const remaining = round2(Math.max(0, total - paidNum));
  const pastBill = !!billDate && billDate !== daysFromNow(0);
  const excess = round2(Math.max(0, paidNum - total));
  const oldBalance = showDetails ? known?.balance ?? 0 : 0; // walk-in sale: no khata
  const oldPaid = Math.min(excess, oldBalance);
  const change = round2(excess - oldPaid);

  // ---- km auto-suggest ----------------------------------------------------
  const applyKm = (present: string, step: number | null) => {
    const p = Number(present);
    if (present && p >= 0 && step) set({ presentKm: present, nextKm: String(p + step) });
    else set({ presentKm: present });
  };

  // ---- customer smart search ---------------------------------------------
  /**
   * Returning vehicle: suggest Present KM = the KM it was due at last time (or last reading),
   * and Next KM = Present + selected interval. Both stay editable (click selects the value).
   */
  const kmFromVehicle = (v?: Vehicle | null) => {
    const present = v?.nextKm ?? v?.lastKm;
    if (present == null) return { presentKm: "", nextKm: "" };
    return { presentKm: String(present), nextKm: kmStep ? String(present + kmStep) : "" };
  };

  const fillFromVehicle = (v: VehicleHit) => {
    setForm((f) => ({
      ...f,
      customerId: v.customer?.id ?? null,
      customerName: v.customer?.name ?? "",
      phone: localPhone(v.customer?.phone),
      phone2: localPhone(v.customer?.phone2),
      vehicleNumber: v.number,
      vehicleModel: v.model ?? "",
      ...kmFromVehicle(v),
    }));
    setKnown({ balance: v.customer?.balance ?? 0, lastVisit: v });
    setShowDetails(true);
    picker.current?.focus();
  };
  const fillFromCustomer = (c: CustomerHit) => {
    const v = c.vehicles[0];
    setForm((f) => ({
      ...f,
      customerId: c.id,
      customerName: c.name,
      phone: localPhone(c.phone),
      phone2: localPhone(c.phone2),
      vehicleNumber: v?.number ?? f.vehicleNumber,
      vehicleModel: v?.model ?? f.vehicleModel,
      ...(v ? kmFromVehicle(v) : {}),
    }));
    setKnown({ balance: c.balance, lastVisit: v ? { ...v, customer: c } : undefined });
    setShowDetails(true);
  };

  // ---- cart ---------------------------------------------------------------
  const addProduct = (p: Product) => {
    setLines((ls) => {
      const existing = ls.find((l) => l.product?.id === p.id);
      if (existing && !isOil(p)) return ls.map((l) => (l === existing ? { ...l, quantity: String(Number(l.quantity) + 1) } : l));
      if (existing) return ls;
      return [
        ...ls,
        {
          key: lineKey++,
          product: p,
          name: productLabel(p),
          quantity: String(isOil(p) ? p.packSizeLiters ?? 1 : 1),
          unitPrice: String(round2(salePricePerUnit(p))),
        },
      ];
    });
  };
  /** Create product + its opening stock (stock-in without supplier), then put it in the cart. */
  const saveNewProduct = async () => {
    if (!newProd || newProd.saving) return;
    const v = newProd.value;
    const qty = Number(newProd.qty);
    if (!v.name.trim()) return toast.error("Product ka naam likhein");
    if (v.type === "OIL" && !(Number(v.packSizeLiters) > 0)) return toast.error("Oil ka pack size (liters) likhein");
    if (!(Number(v.salePricePerPack) > 0)) return toast.error("Sale price likhein");
    if (!(qty > 0)) return toast.error("Stock quantity likhein (kitne pack / pieces hain)");
    setNewProd({ ...newProd, saving: true });
    try {
      const res = await api<{ products: Product[] }>("/api/stock/in", {
        body: {
          supplierId: null,
          paidAmount: 0,
          note: "Added from POS",
          items: [
            {
              productId: null,
              name: v.name,
              type: v.type,
              subType: v.subType || null,
              brand: v.brand || null,
              barcode: v.barcode || null,
              packSizeLiters: v.type === "OIL" ? Number(v.packSizeLiters) : null,
              quantity: qty,
              purchasePricePerPack: Number(v.purchasePricePerPack || 0),
              salePricePerPack: Number(v.salePricePerPack),
            },
          ],
        },
      });
      const p = res.products[0];
      addProduct(p);
      notifyStockChanged();
      toast.success(`${p.name} added (${stockDisplay(p)}) and put in cart`);
      setNewProd(null);
    } catch (e) {
      toast.error((e as Error).message);
      setNewProd((n) => (n ? { ...n, saving: false } : n));
    }
  };

  /** Top up stock of a product already in the cart (stock-in without supplier), cart stays as it is. */
  const saveStockAdd = async () => {
    if (!stockAdd || stockAdd.saving) return;
    const p = stockAdd.product;
    const qty = Number(stockAdd.qty);
    if (!(qty > 0)) return toast.error(isOil(p) ? "Kitne pack aaye? likhein" : "Kitne pieces aaye? likhein");
    setStockAdd({ ...stockAdd, saving: true });
    try {
      const res = await api<{ products: Product[] }>("/api/stock/in", {
        body: {
          supplierId: null,
          paidAmount: 0,
          note: "Stock added from POS",
          items: [
            {
              productId: p.id,
              name: p.name,
              type: p.type,
              subType: p.subType || null,
              brand: p.brand || null,
              barcode: p.barcode || null,
              packSizeLiters: isOil(p) ? p.packSizeLiters : null,
              quantity: qty,
              purchasePricePerPack: Number(stockAdd.price || p.purchasePricePerPack || 0),
              salePricePerPack: p.salePricePerPack,
            },
          ],
        },
      });
      const updated = res.products[0];
      setLines((ls) => ls.map((l) => (l.product?.id === updated.id ? { ...l, product: updated } : l)));
      notifyStockChanged();
      toast.success(`${productLabel(updated)}: stock ab ${stockDisplay(updated)}`);
      setStockAdd(null);
    } catch (e) {
      toast.error((e as Error).message);
      setStockAdd((s) => (s ? { ...s, saving: false } : s));
    }
  };

  const addService = () => setLines((ls) => [...ls, { key: lineKey++, product: null, name: "Service / Labour", quantity: "1", unitPrice: "" }]);
  const updateLine = (key: number, patch: Partial<CartLine>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  const reset = useCallback(() => {
    setForm(emptyCustomer());
    setPhone2Open(false);
    setKnown(null);
    setLines([]);
    setDiscount("");
    setPaid("");
    setPaidTouched(false);
    setLabour("");
    setDueDate("");
    setBillDate("");
    setConfirmOpen(false);
    setDone(null);
    try {
      sessionStorage.removeItem(DRAFT_KEY);
    } catch {
      /* storage unavailable */
    }
    setTimeout(() => searchRef.current?.focus(), 50);
  }, []);

  // ---- checkout -----------------------------------------------------------
  const runPrints = async (invoiceId: number, which: { receipt: boolean; tag: boolean }) => {
    try {
      if (which.receipt) {
        const r = await printReceipt(invoiceId);
        if (!r.ok) toast.error(`Receipt print failed: ${r.error}`);
      }
      if (which.tag) {
        const r = await printServiceTag(invoiceId);
        if (!r.ok) toast.error(`Tag print failed: ${r.error}`);
      }
    } catch (e) {
      toast.error(`Print error: ${(e as Error).message}`);
    }
  };

  /**
   * Step 1 (Checkout / F9, or Save / Ctrl+S): validate cart, then ask filters, labour and udhaar date.
   * `onlySave` = save the bill without printing anything.
   */
  const startCheckout = (onlySave = false) => {
    if (busy) return;
    setSaveOnly(onlySave);
    if (!lines.length) return toast.error("Add at least one product");
    for (const l of lines) {
      if (!(Number(l.quantity) > 0)) return toast.error(`Enter quantity for ${l.name}`);
      if (l.product && Number(l.quantity) > stockUnits(l.product) + 1e-9)
        return toast.error(`${l.name}: sirf ${stockDisplay(l.product)} stock hai. Cart mein "Stock add karein" dabayein.`);
    }
    const detected = detectFilters(lines.map((l) => ({ subType: l.product?.subType, name: l.name })));
    // "Sirf save" (Ctrl+S): no confirm window — save straight away with what is on the screen
    if (onlySave) {
      void checkout({ onlySave: true, filters: detected, due: dueDate || daysFromNow(7) });
      return;
    }
    setChecks(detected);
    if (!dueDate) setDueDate(daysFromNow(7));
    setConfirmOpen(true);
  };

  /**
   * Step 2: confirmed in the dialog → save invoice and print.
   * `o` = straight save without the dialog (values that the dialog would have set).
   */
  const checkout = async (o?: { onlySave: boolean; filters: FilterChecks; due: string }) => {
    const isSaveOnly = o ? o.onlySave : saveOnly;
    const useFilters = o ? o.filters : checks;
    const useDue = o ? o.due : dueDate;
    // ref (not state) so Enter + click / F9 fired in the same instant can't submit twice
    if (busy || submitting.current) return;
    if (remaining > 0 && (!showDetails || (!form.customerName && !form.phone)))
      return toast.error("Udhaar ke liye Customer Details on kar ke naam ya phone likhein");
    if (remaining > 0 && !useDue) return toast.error("Udhaar wapsi ki date select karein");
    submitting.current = true;
    setBusy(true);
    setBusyKind(isSaveOnly ? "save" : "checkout");
    // Details hidden → walk-in sale: nothing about customer/vehicle is saved
    const c = showDetails ? form : emptyCustomer();
    try {
      const res = await api<NonNullable<typeof done>>("/api/invoices", {
        body: {
          customerId: c.customerId,
          customerName: c.customerName || null,
          // "first - second": the server stores the first as phone and the second as phone2
          phone: [c.phone, c.phone2 ?? ""].map((p) => p.trim()).filter(Boolean).join(" - ") || null,
          vehicleNumber: c.vehicleNumber || null,
          vehicleModel: c.vehicleModel || null,
          presentKm: c.presentKm ? Number(c.presentKm) : null,
          nextKm: c.nextKm ? Number(c.nextKm) : null,
          workerId: form.workerId ? Number(form.workerId) : null,
          items: [
            ...lines.map((l) => ({ productId: l.product?.id ?? null, name: l.name, quantity: Number(l.quantity), unitPrice: Number(l.unitPrice || 0) })),
            ...(labourNum > 0 ? [{ productId: null, name: "Labour Charges", quantity: 1, unitPrice: labourNum }] : []),
          ],
          discount: disc,
          paidAmount: paidNum,
          filters: useFilters,
          dueDate: remaining > 0 && useDue !== NO_DUE_DATE ? useDue : null,
          billDate: billDate && billDate !== daysFromNow(0) ? billDate : null,
          sendWhatsApp: opts.whatsapp && showDetails,
        },
      });
      setConfirmOpen(false);
      try {
        sessionStorage.removeItem(DRAFT_KEY);
      } catch {
        /* storage unavailable */
      }
      setDoneHow({ saveOnly: isSaveOnly, receipt: !isSaveOnly && opts.receipt, tag: !isSaveOnly && opts.tag });
      doneAt.current = Date.now();
      setDone(res);
      notifyStockChanged();
      if (isSaveOnly) toast.success(`${res.invoiceNo} save ho gaya (print nahi hua)`);
      else if (autoPrinted.current !== res.invoiceId) {
        autoPrinted.current = res.invoiceId; // never auto-print the same bill twice
        void runPrints(res.invoiceId, opts);
      }
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      submitting.current = false;
      setBusyKind(null);
      setBusy(false);
    }
  };

  // keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // a held / repeated key must never start a second save or jump to a new sale
      if (e.repeat && (e.key === "F9" || e.key === "Enter" || e.key.toLowerCase() === "s")) { e.preventDefault(); return; }
      if (busy && (e.key === "F9" || e.key === "Enter" || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s"))) { e.preventDefault(); return; }
      if (e.key === "F9") { e.preventDefault(); if (done) { if (Date.now() - doneAt.current > 700) reset(); } else if (confirmOpen) void checkout(); else startCheckout(false); }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); if (confirmOpen) void checkout({ onlySave: true, filters: checks, due: dueDate || daysFromNow(7) }); else if (!done) startCheckout(true); }
      if (e.key === "F4") { e.preventDefault(); picker.current?.focus(); }
      if (e.key === "F3") {
        e.preventDefault();
        if (!showDetails) setShowDetails(true); // F3 opens customer details, then focuses search
        setTimeout(() => searchRef.current?.focus(), 50);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // up to 2 numbers: "0300-1234567 - 0311-7654321" (WhatsApp goes to both)
  const validPhone = (v: string) => !v.trim() || /^92\d{10}$/.test(splitPhones(v)[0] ?? "");
  const phoneOk = validPhone(form.phone);
  const phone2Ok = validPhone(form.phone2 ?? "");
  /** second number box: opened with +, closed (and cleared) with − */
  const phone2Shown = phone2Open || !!form.phone2;

  return (
    <div className="grid min-h-full gap-4 p-4 xl:grid-cols-[minmax(0,1fr)_380px]">
      <div className="min-w-0 space-y-4">
        {/* Customer & vehicle */}
        <Card>
          <CardHeader className={cn("flex-row items-center justify-between", showDetails ? "pb-3" : "pb-4")}>
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600"><Car className="h-5 w-5" /></div>
              <div>
                <CardTitle>Customer & Vehicle</CardTitle>
                <div className="text-xs text-muted-foreground">
                  {showDetails ? (form.customerName || form.vehicleNumber ? [form.customerName, form.vehicleNumber.toUpperCase()].filter(Boolean).join(" · ") : "Gaadi number, naam ya phone se dhoondein (F3)") : "Walk-in sale: customer details ke baghair"}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {showDetails && form.customerId && <Badge variant="success"><User className="h-3 w-3" /> Returning customer</Badge>}
              <Button
                size="sm"
                variant={showDetails ? "secondary" : "default"}
                onClick={() => setShowDetails(!showDetails)}
                title="Customer, vehicle & KM details on/off"
              >
                {showDetails ? <><ChevronUp /> Hide details</> : <><UserPlus /> Customer details</>}
              </Button>
              <Button variant="ghost" size="sm" onClick={reset}><X /> Clear</Button>
            </div>
          </CardHeader>
          {/* Everything below (search, worker, vehicle, KM) only appears after "Customer details" is clicked */}
          {showDetails && (
          <CardContent className="space-y-3">
            <SmartSearch inputRef={searchRef} onVehicle={fillFromVehicle} onCustomer={fillFromCustomer} />
            {showDetails && (known?.lastVisit?.lastServiceDate || lastInvoice) && (() => {
              const s = lastInvoice ? serviceSummary(lastInvoice) : null;
              const lv = known?.lastVisit;
              return (
                <div className="overflow-hidden rounded-xl border border-primary/25 bg-primary/[0.04]">
                  <div className="flex flex-wrap items-center gap-2 px-3 py-2.5">
                    <span className="rounded-md bg-primary px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-primary-foreground">Pichli visit</span>
                    {lv?.lastServiceDate && <Chip icon={<CalendarDays className="h-3.5 w-3.5" />}>{formatDate(lv.lastServiceDate)}</Chip>}
                    {lv?.lastKm != null && <Chip icon={<Gauge className="h-3.5 w-3.5" />}>{formatNum(lv.lastKm)} KM</Chip>}
                    {lv?.nextKm != null && <Chip icon={<Gauge className="h-3.5 w-3.5" />} className="border-primary/30 text-primary">Due {formatNum(lv.nextKm)} KM</Chip>}
                    {oldBalance > 0 && <Chip icon={<Wallet className="h-3.5 w-3.5" />} className="border-destructive/30 bg-destructive/10 font-bold text-destructive">Purana udhaar {formatRs(oldBalance)}</Chip>}
                  </div>
                  {s && lastInvoice && (
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-primary/15 bg-card/60 px-3 py-2.5 text-sm">
                      <span className="flex items-center gap-1.5">
                        <Droplets className="h-4 w-4 text-amber-600" />
                        <span className="font-semibold">{oilText(s)}</span>
                      </span>
                      <span className="text-muted-foreground">{filtersText(s.filters)}</span>
                      {s.labour > 0 && <span className="text-muted-foreground">Labour {formatRs(s.labour)}</span>}
                      {lastInvoice.workerName && <span className="flex items-center gap-1 text-muted-foreground"><Wrench className="h-3.5 w-3.5" /> {lastInvoice.workerName}</span>}
                      <Button size="sm" className="ml-auto" onClick={repeatLast}>
                        <RotateCcw /> Repeat last service
                      </Button>
                    </div>
                  )}
                </div>
              );
            })()}
            {showDetails && (
            <div className="grid gap-3 lg:grid-cols-2">
              {/* Gaadi */}
              <div className="space-y-3 rounded-xl border bg-muted/20 p-3">
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground"><Car className="h-3.5 w-3.5" /> Gaadi</div>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Vehicle Number">
                    <Input className="h-10 font-mono font-bold uppercase tracking-wider" placeholder="LEA-1234" value={form.vehicleNumber} onChange={(e) => set({ vehicleNumber: e.target.value })} />
                  </Field>
                  <Field label="Vehicle Model">
                    <Input className="h-10" placeholder="Corolla 2018" value={form.vehicleModel} onChange={(e) => set({ vehicleModel: e.target.value })} />
                  </Field>
                  <Field label="Present KM">
                    <Input className="h-10 text-base font-semibold" type="number" min="0" placeholder="0" value={form.presentKm} onFocus={(e) => e.target.select()} onChange={(e) => applyKm(e.target.value, kmStep)} />
                  </Field>
                  <Field label="Next KM">
                    <Input className="h-10 border-primary/40 text-base font-semibold text-primary" type="number" min="0" placeholder="0" value={form.nextKm} onFocus={(e) => e.target.select()} onChange={(e) => set({ nextKm: e.target.value })} />
                  </Field>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs text-muted-foreground">Agla change:</span>
                  {kmIntervals.map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => { setKmStep(k); applyKm(form.presentKm, k); }}
                      className={cn("rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors", kmStep === k ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-accent")}
                    >
                      +{formatNum(k)} KM
                    </button>
                  ))}
                </div>
              </div>

              {/* Customer */}
              <div className="space-y-3 rounded-xl border bg-muted/20 p-3">
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground"><User className="h-3.5 w-3.5" /> Customer</div>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Customer Name">
                    <Input className="h-10" placeholder="Naam" value={form.customerName} onChange={(e) => set({ customerName: e.target.value })} />
                  </Field>
                  <Field
                    label="Mobile (WhatsApp)"
                    hint={
                      !phoneOk || !phone2Ok ? <span className="text-destructive">03XX-XXXXXXX likhein</span>
                      : form.phone && phone2Shown && form.phone2 ? "WhatsApp dono numbers par jayega"
                      : undefined
                    }
                  >
                    <div className="space-y-1.5">
                      <div className="flex gap-1.5">
                        <Input className="h-10 min-w-0" placeholder="0300-1234567" value={form.phone} onChange={(e) => set({ phone: e.target.value })} />
                        {!phone2Shown && (
                          <Button type="button" variant="outline" className="h-10 w-10 shrink-0 text-lg" title="Doosra number add karein" onClick={() => setPhone2Open(true)}>+</Button>
                        )}
                      </div>
                      {phone2Shown && (
                        <div className="flex gap-1.5">
                          <Input className="h-10 min-w-0" placeholder="Doosra number" autoFocus={phone2Open && !form.phone2} value={form.phone2 ?? ""} onChange={(e) => set({ phone2: e.target.value })} />
                          <Button type="button" variant="outline" className="h-10 w-10 shrink-0 text-lg" title="Doosra number hatayein" onClick={() => { setPhone2Open(false); set({ phone2: "" }); }}>−</Button>
                        </div>
                      )}
                    </div>
                  </Field>
                  <Field label="Changing Worker" className="col-span-2">
                    <NativeSelect className="h-10" value={form.workerId} onChange={(e) => set({ workerId: e.target.value })}>
                      <option value="">Mechanic chunein…</option>
                      {workers.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                    </NativeSelect>
                  </Field>
                </div>
              </div>
            </div>
            )}
          </CardContent>
          )}
        </Card>

        {/* Products */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600"><ShoppingCart className="h-5 w-5" /></div>
              <CardTitle className="flex items-center gap-2">
                Products <kbd className="rounded bg-muted px-1.5 text-[10px] font-normal">F4</kbd>
                {lines.length > 0 && <span className="rounded-full bg-primary px-2 py-0.5 text-xs font-bold text-primary-foreground">{lines.length} item</span>}
              </CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex gap-2">
              <ProductPicker ref={picker} className="flex-1" onPick={addProduct} onUnknownBarcode={(c) => toast.error(`Barcode ${c} ka koi product nahi`, { action: { label: "Naya product banayein", onClick: () => setNewProd({ value: { ...emptyProduct(), barcode: c }, qty: "1", saving: false }) } })} />
              <Button variant="outline" size="lg" onClick={() => setNewProd({ value: emptyProduct(), qty: "1", saving: false })}>
                <PackagePlus /> Add Product
              </Button>
              <Button variant="outline" size="lg" onClick={addService}><Wrench /> Labour</Button>
            </div>

            {lines.length === 0 ? (
              <div className="flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed bg-muted/20 px-6 py-12 text-center">
                <div className="flex h-16 w-16 items-center justify-center rounded-full bg-primary/10 text-primary"><ShoppingCart className="h-8 w-8" /></div>
                <div className="text-base font-semibold">Cart khali hai</div>
                <div className="text-sm text-muted-foreground">Barcode scan karein ya oil, oil filter, air filter, AC filter dhoondein</div>
                <div className="flex flex-wrap justify-center gap-2 text-xs text-muted-foreground">
                  <span className="rounded-full border bg-card px-2.5 py-1"><kbd className="font-semibold">F4</kbd> product search</span>
                  <span className="rounded-full border bg-card px-2.5 py-1"><kbd className="font-semibold">F3</kbd> customer search</span>
                  <span className="rounded-full border bg-card px-2.5 py-1"><kbd className="font-semibold">F9</kbd> checkout</span>
                </div>
              </div>
            ) : (
              <div className="divide-y rounded-lg border">
                {lines.map((l) => (
                  <CartRow
                    key={l.key} line={l}
                    onChange={(p) => updateLine(l.key, p)}
                    onRemove={() => setLines(lines.filter((x) => x.key !== l.key))}
                    onAddStock={() => l.product && setStockAdd({ product: l.product, qty: "", price: String(l.product.purchasePricePerPack || ""), saving: false })}
                  />
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Payment */}
      <div className="min-w-0">
        <Card className="sticky top-4 relative">
          {busy && (
            <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 rounded-xl bg-card/80 backdrop-blur-[2px]">
              <div className="relative h-14 w-14">
                <div className="absolute inset-0 rounded-full border-4 border-primary/15" />
                <div className="absolute inset-0 animate-spin rounded-full border-4 border-transparent border-r-amber-500 border-t-primary" />
              </div>
              <div className="text-sm font-semibold text-muted-foreground">{busyKind === "save" ? "Bill save ho raha hai…" : "Bill ban raha hai…"}</div>
            </div>
          )}
          <div className="h-1.5 rounded-t-xl bg-gradient-to-r from-primary to-blue-400" />
          <CardHeader className="pb-2">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600"><Receipt className="h-5 w-5" /></div>
              <CardTitle>Payment & Khata</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {/* bill date */}
            <div className="flex items-stretch gap-2">
              <DatePicker
                className="min-w-0 flex-1"
                label={pastBill ? "Bill ki date · pichli" : "Bill ki date"}
                tone={pastBill ? "warning" : "default"}
                max={daysFromNow(0)}
                value={billDate || daysFromNow(0)}
                onChange={(v) => setBillDate(v >= daysFromNow(0) ? "" : v)}
              />
              <div className="flex shrink-0 overflow-hidden rounded-lg border">
                {[0, 1].map((d) => {
                  const on = (billDate || daysFromNow(0)) === daysFromNow(-d);
                  return (
                    <button
                      key={d} type="button"
                      className={cn("px-3 text-xs font-semibold transition-colors", d && "border-l", on ? "bg-primary text-primary-foreground" : "bg-card hover:bg-accent")}
                      onClick={() => setBillDate(d ? daysFromNow(-d) : "")}
                    >
                      {d ? "Kal" : "Aaj"}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* subtotal + discount */}
            <div className="space-y-2 rounded-lg border p-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Subtotal</span>
                <span className="font-semibold">{formatRs(subtotal)}</span>
              </div>
              {labourNum > 0 && (
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>incl. Labour</span>
                  <span>{formatRs(labourNum)}</span>
                </div>
              )}
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted-foreground">Discount</span>
                <Input type="number" min="0" placeholder="0" className="h-9 w-32 min-w-0 text-right" value={discount} onChange={(e) => setDiscount(e.target.value)} />
              </div>
            </div>

            <div className="relative overflow-hidden rounded-xl bg-gradient-to-br from-primary to-blue-500 px-4 py-3.5 text-primary-foreground shadow-md">
              <div className="pointer-events-none absolute -right-6 -top-8 h-24 w-24 rounded-full bg-white/10" />
              <div className="relative flex items-end justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold uppercase tracking-widest opacity-80">Total</div>
                  <div className="truncate text-xs opacity-80">{lines.length} item{disc > 0 ? ` · discount ${formatRs(disc)}` : ""}</div>
                </div>
                <span className="truncate text-3xl font-black tracking-tight">{formatRs(total)}</span>
              </div>
            </div>

            <Field label="Paid Amount">
              <div className="flex gap-2">
                <Input
                  type="number" min="0" className="h-12 min-w-0 flex-1 text-xl font-semibold"
                  value={paidTouched ? paid : String(total)}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => { setPaidTouched(true); setPaid(e.target.value); }}
                />
                <div className="flex shrink-0 overflow-hidden rounded-lg border">
                  <button
                    type="button"
                    className={cn("px-3 text-sm font-semibold transition-colors", !paidTouched ? "bg-success text-white" : "bg-card hover:bg-accent")}
                    onClick={() => { setPaidTouched(false); setPaid(""); }}
                  >
                    Full
                  </button>
                  <button
                    type="button"
                    className={cn("border-l px-3 text-sm font-semibold transition-colors", paidTouched && paid === "0" ? "bg-destructive text-white" : "bg-card hover:bg-accent")}
                    onClick={() => { setPaidTouched(true); setPaid("0"); }}
                  >
                    Udhaar
                  </button>
                </div>
              </div>
            </Field>
            {total > 0 && (
              <div className={cn("flex items-center justify-between rounded-lg px-3 py-2 text-sm", remaining > 0 ? "bg-destructive/10 font-bold text-destructive" : "bg-success/10 font-semibold text-success")}>
                <span>{remaining > 0 ? "Remaining (Udhaar)" : "✓ Poora paid"}</span>
                <span>{formatRs(remaining)}</span>
              </div>
            )}
            {oldPaid > 0 && <Row label="Pays old balance" value={formatRs(oldPaid)} className="text-success" />}
            {change > 0 && <Row label="Change to return" value={formatRs(change)} className="font-bold" />}
            {oldBalance > 0 && <Row label="Customer total due after" value={formatRs(oldBalance + remaining - oldPaid)} className="text-muted-foreground" />}

            {/* what happens on checkout */}
            <div className="overflow-hidden rounded-xl border">
              <div className="border-b bg-muted/40 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Checkout par</div>
              <div className="divide-y">
                <OptRow on={opts.receipt} onChange={(v) => setOpts({ ...opts, receipt: v })} icon={<Receipt className="h-4 w-4" />} cls="bg-violet-500/10 text-violet-600" label="Receipt print (80mm)" />
                <OptRow on={opts.tag} onChange={(v) => setOpts({ ...opts, tag: v })} icon={<Tag className="h-4 w-4" />} cls="bg-amber-500/15 text-amber-600" label="Service tag slip" sub="optional" />
                {showDetails && (
                  <OptRow on={opts.whatsapp} onChange={(v) => setOpts({ ...opts, whatsapp: v })} icon={<span className="text-sm leading-none">💬</span>} cls="bg-[#25d366]/15 text-[#128c7e]" label="WhatsApp par bill" />
                )}
              </div>
            </div>

            {!lines.length && (
              <div className="rounded-xl border border-dashed px-3 py-2 text-center text-xs text-muted-foreground">Pehle cart mein product add karein</div>
            )}
            <Button
              size="xl"
              className={cn(
                "w-full text-white shadow-lg transition-all",
                lines.length ? "bg-gradient-to-r from-emerald-600 to-teal-500 hover:-translate-y-0.5 hover:from-emerald-600 hover:to-teal-600 hover:shadow-xl" : "bg-muted text-muted-foreground shadow-none",
              )}
              onClick={() => startCheckout(false)}
              disabled={busy || !lines.length}
            >
              {busyKind === "checkout" ? <Loader2 className="animate-spin" /> : <CheckCircle2 />}
              <span className="flex flex-col items-start leading-tight">
                <span>{opts.receipt || opts.tag ? "Checkout & Print" : "Checkout"}</span>
                {lines.length > 0 && <span className="text-[11px] font-medium opacity-85">{formatRs(total)} · {lines.length} item</span>}
              </span>
              <kbd className="ml-auto rounded bg-white/20 px-1.5 text-xs">F9</kbd>
            </Button>
            <Button size="lg" variant="outline" className={cn("w-full", busyKind === "save" && "border-primary/40 bg-primary/5 text-primary")} onClick={() => startCheckout(true)} disabled={busy || !lines.length}>
              {busyKind === "save" ? <Loader2 className="animate-spin" /> : <Save />}
              {busyKind === "save" ? "Save ho raha hai…" : "Sirf save (print nahi)"}
              <kbd className="ml-auto rounded bg-muted px-1.5 text-xs">Ctrl+S</kbd>
            </Button>
          </CardContent>
        </Card>
      </div>

      <Dialog open={!!stockAdd} onOpenChange={(o) => !o && !stockAdd?.saving && setStockAdd(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><PackagePlus /> Stock add karein</DialogTitle>
            <DialogDescription>
              {stockAdd && <>{productLabel(stockAdd.product)}: abhi stock <b>{stockDisplay(stockAdd.product)}</b>. Naya maal stock mein jama hoga; bill waisa hi rahega.</>}
            </DialogDescription>
          </DialogHeader>
          {stockAdd && (
            <div className="grid grid-cols-2 gap-3">
              <Field label={isOil(stockAdd.product) ? `Kitne pack aaye? (${stockAdd.product.packSizeLiters}L wale)` : "Kitne pieces aaye?"}>
                <Input type="number" min="0" autoFocus className="h-11 text-lg" value={stockAdd.qty}
                  onChange={(e) => setStockAdd({ ...stockAdd, qty: e.target.value })} onKeyDown={(e) => e.key === "Enter" && saveStockAdd()} />
              </Field>
              <Field label={isOil(stockAdd.product) ? "Khareed qeemat (1 pack)" : "Khareed qeemat (1 piece)"}>
                <Input type="number" min="0" className="h-11" value={stockAdd.price} onChange={(e) => setStockAdd({ ...stockAdd, price: e.target.value })} />
              </Field>
              <p className="col-span-2 text-xs text-muted-foreground">
                Supplier se udhaar par maal aaya ho to us ka hisaab Suppliers khate mein &quot;Bill Entry&quot; se likh dein.
              </p>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setStockAdd(null)} disabled={stockAdd?.saving}>Cancel</Button>
            <Button onClick={saveStockAdd} disabled={stockAdd?.saving}><PackagePlus /> {stockAdd?.saving ? "Saving…" : "Stock mein jama karein"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!newProd} onOpenChange={(o) => !o && !newProd?.saving && setNewProd(null)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><PackagePlus className="h-5 w-5" /> Add New Product</DialogTitle>
            <DialogDescription>Product aur us ka stock save hoga, aur seedha cart mein add ho jayega.</DialogDescription>
          </DialogHeader>
          {newProd && (
            <div className="space-y-4">
              <ProductFields value={newProd.value} onChange={(value) => setNewProd({ ...newProd, value })} />
              <div className="grid grid-cols-2 gap-3 rounded-lg bg-muted/60 p-3 md:grid-cols-4">
                <Field
                  label={newProd.value.type === "OIL" ? "Stock in hand (packs) *" : "Stock in hand (pieces) *"}
                  hint={
                    newProd.value.type === "OIL" && Number(newProd.value.packSizeLiters) > 0 && Number(newProd.qty) > 0
                      ? `= ${round2(Number(newProd.qty) * Number(newProd.value.packSizeLiters))} liters`
                      : undefined
                  }
                >
                  <Input
                    type="number" min="1" step="1" className="h-10 font-semibold"
                    value={newProd.qty}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => setNewProd({ ...newProd, qty: e.target.value })}
                    onKeyDown={(e) => e.key === "Enter" && void saveNewProduct()}
                  />
                </Field>
                <p className="col-span-1 self-end text-xs text-muted-foreground md:col-span-3">
                  Supplier ke saath stock khareeda ho to baad mein <b>Stock In</b> se bhi entry kar sakte hain.
                </p>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setNewProd(null)} disabled={newProd?.saving}>Cancel</Button>
            <Button onClick={saveNewProduct} disabled={newProd?.saving}>
              <PackagePlus /> {newProd?.saving ? "Saving…" : "Save & Add to Cart"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={confirmOpen} onOpenChange={(o) => !busy && setConfirmOpen(o)}>
        <DialogContent
          className="max-w-4xl gap-0 overflow-visible p-0 [&>button:last-child]:text-white [&>button:last-child]:opacity-90"
          onKeyDown={(e) => {
            if (e.key === "Enter" && !(e.target instanceof HTMLButtonElement)) {
              e.preventDefault();
              void checkout();
            }
          }}
        >
          {/* header + total */}
          <div className={cn("relative overflow-hidden rounded-t-xl px-6 py-5 text-white", saveOnly ? "bg-gradient-to-br from-primary to-blue-500" : "bg-gradient-to-br from-emerald-600 to-teal-500")}>
            <div className="pointer-events-none absolute -right-10 -top-14 h-44 w-44 rounded-full bg-white/10" />
            <div className="relative flex flex-wrap items-end gap-4 pr-8">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/20">{saveOnly ? <Save className="h-6 w-6" /> : <CheckCircle2 className="h-6 w-6" />}</div>
              <div className="min-w-0 flex-1">
                <DialogTitle className="text-xl font-bold text-white">{saveOnly ? "Bill save karein (print nahi)" : "Checkout"}</DialogTitle>
                <DialogDescription className="text-white/85">
                  {showDetails && (form.customerName || form.vehicleNumber) ? [form.customerName, form.vehicleNumber.toUpperCase()].filter(Boolean).join(" · ") : "Walk-in"} · {lines.length} item · check kar ke <b>Enter</b>
                </DialogDescription>
              </div>
              <div className="text-right">
                <div className="text-[11px] font-semibold uppercase tracking-widest opacity-85">Total</div>
                <div className="text-3xl font-black tracking-tight">{formatRs(total)}</div>
              </div>
            </div>
          </div>

          <div className="grid gap-5 p-6 md:grid-cols-2">
            {/* ---- left: service ---- */}
            <div className="space-y-4">
              <div>
                <div className="mb-1.5 text-xs font-semibold text-muted-foreground">Kaunse filter badle? <span className="font-normal">(tag par ✓ aayega)</span></div>
                <div className="grid grid-cols-3 gap-2">
                  {([["oil", "Oil"], ["air", "Air"], ["ac", "AC"]] as const).map(([k, label]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setChecks((c) => ({ ...c, [k]: !c[k] }))}
                      className={cn(
                        "flex h-11 items-center justify-center gap-1.5 rounded-xl border-2 text-sm font-semibold transition-colors",
                        checks[k] ? "border-success bg-success/10 text-success" : "border-input text-muted-foreground hover:bg-accent",
                      )}
                    >
                      <span className={cn("flex h-5 w-5 items-center justify-center rounded-md border-2 text-xs", checks[k] ? "border-success bg-success text-white" : "border-input")}>
                        {checks[k] && "✓"}
                      </span>
                      {label} Filter
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-1.5 text-xs font-semibold text-muted-foreground">Labour</div>
                <div className="flex gap-2">
                  <div className="flex h-11 min-w-0 flex-1 items-center overflow-hidden rounded-xl border bg-card focus-within:ring-2 focus-within:ring-ring">
                    <span className="border-r bg-muted/50 px-2.5 text-xs font-semibold leading-[2.75rem] text-muted-foreground">Rs</span>
                    <input type="number" min="0" placeholder="0" value={labour} onChange={(e) => setLabour(e.target.value)} className="h-full w-full min-w-0 bg-transparent px-3 text-lg font-semibold outline-none" />
                  </div>
                  <div className="flex shrink-0 overflow-hidden rounded-xl border">
                    {[0, 200, 300, 500].map((v, i) => (
                      <button key={v} type="button" onClick={() => setLabour(v ? String(v) : "")}
                        className={cn("px-2.5 text-sm font-semibold transition-colors", i > 0 && "border-l", labourNum === v ? "bg-primary text-primary-foreground" : "bg-card hover:bg-accent")}>
                        {v || "None"}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <div className={cn("mb-1.5 text-xs font-semibold", pastBill ? "text-warning" : "text-muted-foreground")}>Bill ki date{pastBill ? " (pichli date)" : ""}</div>
                <div className="flex gap-2">
                  <DatePicker
                    className="min-w-0 flex-1"
                    tone={pastBill ? "warning" : "default"}
                    max={daysFromNow(0)}
                    value={billDate || daysFromNow(0)}
                    onChange={(v) => setBillDate(v >= daysFromNow(0) ? "" : v)}
                  />
                  <div className="flex shrink-0 overflow-hidden rounded-xl border">
                    {[0, 1, 2].map((d, i) => (
                      <button key={d} type="button" onClick={() => setBillDate(d ? daysFromNow(-d) : "")}
                        className={cn("px-2.5 text-sm font-semibold transition-colors", i > 0 && "border-l", (billDate || daysFromNow(0)) === daysFromNow(-d) ? "bg-primary text-primary-foreground" : "bg-card hover:bg-accent")}>
                        {d === 0 ? "Aaj" : d === 1 ? "Kal" : "Parson"}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* ---- right: payment ---- */}
            <div className="space-y-3 rounded-2xl border bg-muted/30 p-4">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Total{disc > 0 ? ` (discount ${formatRs(disc)})` : ""}</span>
                <b className="text-base">{formatRs(total)}</b>
              </div>
              <div>
                <div className="mb-1.5 text-xs font-semibold text-muted-foreground">Kitne mile?</div>
                <div className="flex gap-2">
                  <Input
                    type="number" min="0" className="h-12 min-w-0 flex-1 rounded-xl text-xl font-black"
                    value={paidTouched ? paid : String(total)}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => { setPaidTouched(true); setPaid(e.target.value); }}
                  />
                  <div className="flex shrink-0 overflow-hidden rounded-xl border">
                    <button type="button" className={cn("px-3 text-sm font-semibold", !paidTouched ? "bg-success text-white" : "bg-card hover:bg-accent")} onClick={() => { setPaidTouched(false); setPaid(""); }}>Full</button>
                    <button type="button" className={cn("border-l px-3 text-sm font-semibold", paidTouched && paid === "0" ? "bg-destructive text-white" : "bg-card hover:bg-accent")} onClick={() => { setPaidTouched(true); setPaid("0"); }}>Udhaar</button>
                  </div>
                </div>
              </div>
              <div className={cn("flex items-center justify-between rounded-xl px-3 py-2.5 text-sm", remaining > 0 ? "bg-destructive/10 font-bold text-destructive" : "bg-success/10 font-semibold text-success")}>
                <span>{remaining > 0 ? "Udhaar (baqi)" : "✓ Poora paid"}</span>
                <span className="text-base">{formatRs(remaining)}</span>
              </div>
              {change > 0 && (
                <div className="flex items-center justify-between rounded-xl bg-amber-500/15 px-3 py-2.5 text-sm font-bold text-amber-800">
                  <span>Wapas dene hain (change)</span><span className="text-base">{formatRs(change)}</span>
                </div>
              )}

              {remaining > 0 && (
                <div className="space-y-2 border-t pt-3">
                  <div className="text-xs font-semibold text-destructive">{formatRs(remaining)} kab tak milenge?</div>
                  <div className="flex flex-wrap gap-1.5">
                    {[3, 7, 15, 30].map((d) => (
                      <button key={d} type="button" onClick={() => setDueDate(daysFromNow(d))}
                        className={cn("rounded-full border px-3 py-1 text-xs font-semibold transition-colors", dueDate === daysFromNow(d) ? "border-destructive bg-destructive text-white" : "bg-card hover:bg-accent")}>
                        {d} din
                      </button>
                    ))}
                    <button type="button" onClick={() => setDueDate(NO_DUE_DATE)}
                      className={cn("rounded-full border px-3 py-1 text-xs font-semibold transition-colors", dueDate === NO_DUE_DATE ? "border-foreground bg-foreground text-background" : "bg-card hover:bg-accent")}>
                      None
                    </button>
                  </div>
                  <DatePicker
                    align="right"
                    min={daysFromNow(0)}
                    value={dueDate === NO_DUE_DATE ? "" : dueDate}
                    onChange={setDueDate}
                    label="Wapsi ki date"
                  />
                  {(!showDetails || (!form.customerName && !form.phone)) && (
                    <div className="flex flex-wrap items-center gap-2 rounded-lg bg-destructive/10 px-2.5 py-2 text-xs text-destructive">
                      Udhaar ke liye customer ka naam ya phone zaroori hai.
                      <Button
                        type="button" size="sm" variant="outline" className="h-7 bg-card"
                        onClick={() => { setShowDetails(true); setConfirmOpen(false); setTimeout(() => searchRef.current?.focus(), 50); }}
                      >
                        <UserPlus /> Customer likhein
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* options + buttons */}
          <div className="flex flex-wrap items-center gap-2 rounded-b-xl border-t bg-muted/30 px-6 py-4">
            {saveOnly ? (
              <span className="mr-auto text-xs text-muted-foreground">Print nahi hoga: baad mein Vehicle History / Customers se reprint kar sakte hain.</span>
            ) : (
              <>
                <OptChip on={opts.receipt} onClick={() => setOpts({ ...opts, receipt: !opts.receipt })} icon={<Receipt className="h-4 w-4" />} label="Receipt" />
                <OptChip on={opts.tag} onClick={() => setOpts({ ...opts, tag: !opts.tag })} icon={<Tag className="h-4 w-4" />} label="Tag slip" />
              </>
            )}
            {showDetails && <OptChip on={opts.whatsapp} onClick={() => setOpts({ ...opts, whatsapp: !opts.whatsapp })} icon={<span className="text-sm leading-none">💬</span>} label="WhatsApp bill" />}
            <div className="ml-auto flex gap-2">
              <Button variant="outline" size="lg" onClick={() => setConfirmOpen(false)} disabled={busy}>Back</Button>
              <Button size="lg" variant={saveOnly ? "default" : "success"} className="min-w-48 shadow-md" onClick={() => void checkout()} disabled={busy}>
                {busy ? <Loader2 className="animate-spin" /> : saveOnly ? <Save /> : <CheckCircle2 />}
                {busy ? "Save ho raha hai…" : saveOnly ? "Save" : opts.receipt || opts.tag ? "Confirm & Print" : "Confirm & Save"}
                <kbd className="rounded bg-white/20 px-1.5 text-xs">Enter</kbd>
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!done} onOpenChange={(o) => { if (!o && Date.now() - doneAt.current > 700) reset(); }}>
        <DialogContent className="max-w-md gap-0 overflow-hidden p-0 [&>button:last-child]:top-3 [&>button:last-child]:right-3 [&>button:last-child]:rounded-full [&>button:last-child]:bg-white/20 [&>button:last-child]:p-1.5 [&>button:last-child]:text-white [&>button:last-child]:opacity-100 [&>button:last-child]:hover:bg-white/30">
          {/* success header */}
          <div className={cn("relative overflow-hidden px-6 pb-6 pt-7 text-center text-white", doneHow.saveOnly ? "bg-gradient-to-br from-primary to-blue-500" : done && done.remaining > 0 ? "bg-gradient-to-br from-amber-500 to-orange-500" : "bg-gradient-to-br from-emerald-600 to-teal-500")}>
            <div className="pointer-events-none absolute -left-10 -top-12 h-40 w-40 rounded-full bg-white/10" />
            <div className="pointer-events-none absolute -bottom-16 -right-8 h-40 w-40 rounded-full bg-white/10" />
            <div className="relative mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-white shadow-lg">
              {doneHow.saveOnly ? <Save className="h-9 w-9 text-primary" strokeWidth={2.5} /> : <CheckCircle2 className={cn("h-10 w-10", done && done.remaining > 0 ? "text-amber-500" : "text-success")} strokeWidth={2.5} />}
            </div>
            <DialogTitle className="relative mt-3 text-xl font-black text-white">{doneHow.saveOnly ? "Bill save ho gaya!" : "Sale ho gayi!"}</DialogTitle>
            <DialogDescription className="relative mt-0.5 font-mono text-sm text-white/90">{done?.invoiceNo}</DialogDescription>
            <div className="relative mt-3 text-4xl font-black tracking-tight">{formatRs(done?.total)}</div>
          </div>

          <div className="space-y-3 p-5">
            {/* status lines */}
            <div className="space-y-2">
              {done && done.remaining > 0 ? (
                <div className="flex items-center justify-between rounded-xl bg-destructive/10 px-4 py-2.5 text-sm font-bold text-destructive">
                  <span>Udhaar khate mein gaya</span><span className="text-base">{formatRs(done.remaining)}</span>
                </div>
              ) : (
                <div className="flex items-center justify-between rounded-xl bg-success/10 px-4 py-2.5 text-sm font-semibold text-success">
                  <span>✓ Poora paid</span><span>{formatRs(done?.total)}</span>
                </div>
              )}
              {done && done.change > 0 && (
                <div className="flex items-center justify-between rounded-xl bg-amber-500/15 px-4 py-2.5 text-sm font-bold text-amber-800">
                  <span>Customer ko wapas dein (change)</span><span className="text-lg">{formatRs(done.change)}</span>
                </div>
              )}
              <div className={cn("flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium", doneHow.saveOnly || (!doneHow.receipt && !doneHow.tag) ? "bg-muted/70 text-muted-foreground" : "bg-violet-500/10 text-violet-700")}>
                <Printer className="h-4 w-4" />
                {doneHow.saveOnly || (!doneHow.receipt && !doneHow.tag)
                  ? "Print nahi hua: chahiye to neeche se print karein"
                  : `${[doneHow.receipt && "Receipt", doneHow.tag && "Tag"].filter(Boolean).join(" + ")} print ho gaya`}
              </div>
              {!!done?.whatsappQueued && (
                <div className="flex items-center gap-2 rounded-xl bg-[#25d366]/10 px-4 py-2.5 text-sm font-medium text-[#128c7e]">
                  <span>💬</span> WhatsApp par bill bheja ja raha hai{done.whatsappQueued > 1 ? ` (${done.whatsappQueued} numbers par)` : ""}
                </div>
              )}
            </div>

            {/* actions */}
            <div className="grid grid-cols-3 gap-2">
              {[
                { l: "Receipt", icon: <Printer className="h-5 w-5" />, cls: "text-violet-600 bg-violet-500/10", on: () => done && runPrints(done.invoiceId, { receipt: true, tag: false }) },
                { l: "Tag", icon: <Tag className="h-5 w-5" />, cls: "text-amber-600 bg-amber-500/15", on: () => done && runPrints(done.invoiceId, { receipt: false, tag: true }) },
                { l: "PDF", icon: <FileText className="h-5 w-5" />, cls: "text-blue-600 bg-blue-500/10", on: () => done && window.open(`/api/invoices/${done.invoiceId}/pdf`, "_blank") },
              ].map((a) => (
                <button key={a.l} type="button" onClick={a.on}
                  className="flex flex-col items-center gap-1.5 rounded-xl border bg-card py-3 text-xs font-semibold transition-all hover:-translate-y-0.5 hover:shadow-sm">
                  <span className={cn("flex h-10 w-10 items-center justify-center rounded-xl", a.cls)}>{a.icon}</span>
                  {a.l === "PDF" ? "PDF kholein" : (a.l === "Receipt" ? doneHow.receipt : doneHow.tag) ? `${a.l} dobara` : `${a.l} print`}
                </button>
              ))}
            </div>

            <Button size="xl" className="w-full shadow-md" onClick={() => { if (Date.now() - doneAt.current > 700) reset(); }} autoFocus>
              <Plus /> Nayi Sale <kbd className="rounded bg-white/20 px-1.5 text-xs">F9</kbd>
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function CartRow({ line, onChange, onRemove, onAddStock }: { line: CartLine; onChange: (p: Partial<CartLine>) => void; onRemove: () => void; onAddStock: () => void }) {
  const p = line.product;
  const oil = p ? isOil(p) : false;
  const qty = Number(line.quantity || 0);
  const lineTotal = round2(qty * Number(line.unitPrice || 0));
  const over = p ? qty > round3(p.type === "OIL" ? p.totalLiters : p.stockQty) + 1e-9 : false;
  const split = oil && p?.packSizeLiters ? splitPacks(qty, p.packSizeLiters) : null;
  /** −/+ step: 0.5 L for oil, 1 for pieces / service */
  const step = oil ? 0.5 : 1;

  return (
    <div className={cn("flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3", over && "bg-destructive/[0.04]")}>
      <div className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-xl", oil ? "bg-amber-500/15 text-amber-600" : p ? "bg-blue-500/10 text-blue-600" : "bg-violet-500/10 text-violet-600")}>
        {oil ? <Droplets className="h-5 w-5" /> : p ? <Package className="h-5 w-5" /> : <Wrench className="h-5 w-5" />}
      </div>

      <div className="min-w-44 flex-1">
        {p ? (
          <>
            <div className="font-semibold leading-tight">{line.name}</div>
            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
              <span className="rounded-full bg-muted px-2 py-0.5 font-medium">{typeLabel(p)}</span>
              {oil && <span className="rounded-full bg-muted px-2 py-0.5">{p.packSizeLiters}L pack · {formatRs(p.salePricePerPack)}</span>}
              <span className={cn("rounded-full px-2 py-0.5", over ? "bg-destructive/10 font-semibold text-destructive" : "bg-success/10 text-success")}>Stock: {stockDisplay(p)}</span>
              {over && (
                <button type="button" onClick={onAddStock} className="inline-flex items-center gap-1 rounded-full border border-destructive px-2 py-0.5 font-semibold text-destructive hover:bg-destructive hover:text-white">
                  <PackagePlus className="h-3 w-3" /> Stock add karein
                </button>
              )}
            </div>
          </>
        ) : (
          <Input value={line.name} onChange={(e) => onChange({ name: e.target.value })} className="h-9" placeholder="Labour / service" />
        )}
      </div>

      <div className="flex flex-col items-center gap-1.5">
        <div className="flex items-center overflow-hidden rounded-lg border bg-card">
          <button type="button" className="h-9 w-9 text-lg font-semibold hover:bg-accent" title="Kam karein"
            onClick={() => onChange({ quantity: String(Math.max(0, round3(qty - step))) })}>−</button>
          <input type="number" min="0" step={oil ? "0.1" : "1"} value={line.quantity} onChange={(e) => onChange({ quantity: e.target.value })}
            onFocus={(e) => e.target.select()}
            className={cn("h-9 w-16 border-x bg-transparent text-center font-bold outline-none", over && "text-destructive")} />
          <button type="button" className="h-9 w-9 text-lg font-semibold hover:bg-accent" title="Barhayein"
            onClick={() => onChange({ quantity: String(round3(qty + step)) })}>+</button>
          <span className="border-l bg-muted/50 px-2 text-xs font-semibold leading-9 text-muted-foreground">{oil ? "L" : "pcs"}</span>
        </div>
        {oil && p?.packSizeLiters && (
          <div className="flex gap-1">
            {[1, 2, 3, 3.5, 4, p.packSizeLiters].filter((v, i, a) => a.indexOf(v) === i && v <= Math.max(p.packSizeLiters!, 5)).sort((a, b) => a - b).map((v) => (
              <button key={v} type="button" onClick={() => onChange({ quantity: String(v) })}
                className={cn("rounded-full border px-2 py-0.5 text-[11px] font-semibold transition-colors", qty === v ? "border-amber-500 bg-amber-500 text-white" : "bg-card hover:bg-accent")}>
                {v}L
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex items-center overflow-hidden rounded-lg border bg-card" title={oil ? "Price per liter" : "Price per unit"}>
        <span className="border-r bg-muted/50 px-2 text-xs font-semibold leading-9 text-muted-foreground">Rs</span>
        <input type="number" min="0" value={line.unitPrice} onChange={(e) => onChange({ unitPrice: e.target.value })} className="h-9 w-20 bg-transparent px-2 text-right font-semibold outline-none" />
        {oil && <span className="border-l bg-muted/50 px-2 text-xs leading-9 text-muted-foreground">/L</span>}
      </div>

      <div className="w-28 text-right">
        <div className="text-lg font-black">{formatRs(lineTotal)}</div>
        {split && (split.sealedPacks > 0 && split.openLiters > 0 ? (
          <div className="text-[11px] text-muted-foreground">{split.sealedPacks} pack + {split.openLiters}L loose</div>
        ) : split.sealedPacks === 0 ? (
          <div className="text-[11px] text-muted-foreground">loose (khula pack)</div>
        ) : null)}
      </div>
      <Button size="icon" variant="ghost" className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive" title="Hatayein" onClick={onRemove}><Trash2 /></Button>
    </div>
  );
}

function OptRow({ on, onChange, icon, cls, label, sub }: { on: boolean; onChange: (v: boolean) => void; icon: React.ReactNode; cls: string; label: string; sub?: string }) {
  return (
    <button type="button" onClick={() => onChange(!on)} className={cn("flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm transition-colors hover:bg-accent/40", !on && "text-muted-foreground")}>
      <span className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-lg", on ? cls : "bg-muted text-muted-foreground")}>{icon}</span>
      <span className="min-w-0 flex-1 font-medium">{label}{sub && <span className="ml-1 text-xs font-normal text-muted-foreground">({sub})</span>}</span>
      <span className={cn("relative h-5 w-9 shrink-0 rounded-full transition-colors", on ? "bg-primary" : "bg-muted-foreground/30")}>
        <span className={cn("absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all", on ? "left-[18px]" : "left-0.5")} />
      </span>
    </button>
  );
}

function OptChip({ on, onClick, icon, label }: { on: boolean; onClick: () => void; icon: React.ReactNode; label: string }) {
  return (
    <button type="button" onClick={onClick}
      className={cn("flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors", on ? "border-primary/40 bg-primary/10 text-primary" : "bg-card text-muted-foreground hover:bg-accent")}>
      <span className={cn("flex h-4 w-4 items-center justify-center rounded border text-[10px]", on ? "border-primary bg-primary text-white" : "border-muted-foreground/40")}>{on && "✓"}</span>
      {icon} {label}
    </button>
  );
}

function Chip({ icon, children, className }: { icon?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full border bg-card px-2.5 py-0.5 text-xs font-semibold", className)}>
      {icon}
      {children}
    </span>
  );
}

function SmartSearch({ inputRef, onVehicle, onCustomer }: { inputRef: React.RefObject<HTMLInputElement | null>; onVehicle: (v: VehicleHit) => void; onCustomer: (c: CustomerHit) => void }) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const dq = useDebounced(q, 200);
  const { data } = useApi<{ vehicles: VehicleHit[]; customers: CustomerHit[] }>(dq.length >= 2 ? `/api/pos/search?q=${encodeURIComponent(dq)}` : null);
  const vehicles = dq.length >= 2 ? data?.vehicles ?? [] : [];
  const vehicleCustomerIds = new Set(vehicles.map((v) => v.customerId));
  const customers = dq.length >= 2 ? (data?.customers ?? []).filter((c) => !vehicleCustomerIds.has(c.id)) : [];

  const choose = (fn: () => void) => {
    fn();
    setQ("");
    setOpen(false);
  };

  return (
    <div className="relative">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
      <input
        ref={inputRef}
        autoFocus
        value={q}
        onChange={(e) => { setQ(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && vehicles[0]) choose(() => onVehicle(vehicles[0]));
          else if (e.key === "Enter" && customers[0]) choose(() => onCustomer(customers[0]));
        }}
        placeholder="Search returning customer: vehicle no (LEA-1234), phone or name…  (F3)"
        className="h-11 w-full rounded-lg border border-input bg-muted/40 pl-10 pr-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      />
      {open && (vehicles.length > 0 || customers.length > 0) && (
        <div className="absolute z-40 mt-1 max-h-80 w-full overflow-y-auto rounded-lg border bg-popover shadow-lg">
          {vehicles.map((v) => (
            <button key={`v${v.id}`} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => choose(() => onVehicle(v))}
              className="flex w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-accent">
              <Car className="h-4 w-4 text-muted-foreground" />
              <span className="font-mono font-semibold">{v.number}</span>
              <span className="text-muted-foreground">{v.model}</span>
              {v.invoices?.[0] && (
                <span className="truncate text-xs text-primary" title="Last oil">
                  Last: {oilText(serviceSummary(v.invoices[0]))}
                </span>
              )}
              <span className="flex-1 text-right">{v.customer?.name} {v.customer?.phone && <span className="text-muted-foreground">· {phonesText(v.customer.phone, v.customer.phone2)}</span>}</span>
              {v.customer && v.customer.balance > 0 && <Badge variant="destructive">{formatRs(v.customer.balance)}</Badge>}
            </button>
          ))}
          {customers.map((c) => (
            <button key={`c${c.id}`} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => choose(() => onCustomer(c))}
              className="flex w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-accent">
              <User className="h-4 w-4 text-muted-foreground" />
              <span className="font-semibold">{c.name}</span>
              <span className="text-muted-foreground">{phonesText(c.phone, c.phone2)}</span>
              <span className="flex-1 text-right text-xs text-muted-foreground">{c.vehicles.map((v) => v.number).join(", ") || "no vehicle"}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Row({ label, value, className }: { label: string; value: string; className?: string }) {
  return (
    <div className={cn("flex items-center justify-between text-sm", className)}>
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}

