"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  LayoutDashboard, ShoppingCart, Wallet, Package, PackagePlus, PackageMinus, Truck, Users, Car, Barcode, MessageCircle, Settings, ScrollText, NotebookPen, Clock3,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { api } from "@/lib/api-client";

/** `tone`: colour of the small icon bubble */
const NAV = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard, tone: "text-sky-300 bg-sky-400/15" },
  { href: "/expenses", label: "Kharcha (Expenses)", icon: Wallet, tone: "text-orange-300 bg-orange-400/15" },
  { section: "Inventory" },
  { href: "/inventory", label: "Products & Stock", icon: Package, badge: "low", tone: "text-amber-300 bg-amber-400/15" },
  { href: "/inventory/stock-in", label: "Stock In (Maal aaya)", icon: PackagePlus, tone: "text-emerald-300 bg-emerald-400/15" },
  { href: "/inventory/stock-out", label: "Stock Out", icon: PackageMinus, tone: "text-rose-300 bg-rose-400/15" },
  { href: "/inventory/movements", label: "Stock Log", icon: ScrollText, tone: "text-violet-300 bg-violet-400/15" },
  { href: "/barcodes", label: "Barcode Labels", icon: Barcode, tone: "text-slate-300 bg-slate-400/15" },
  { section: "Khata" },
  { href: "/suppliers", label: "Supplier Khata", icon: Truck, tone: "text-blue-300 bg-blue-400/15" },
  { href: "/khata", label: "Customer Khata", icon: NotebookPen, tone: "text-green-300 bg-green-400/15" },
  { section: "Customers" },
  { href: "/history", label: "Vehicle History", icon: Car, tone: "text-cyan-300 bg-cyan-400/15" },
  { href: "/customers", label: "Customers", icon: Users, tone: "text-indigo-300 bg-indigo-400/15" },
  { section: "System" },
  { href: "/whatsapp", label: "WhatsApp", icon: MessageCircle, badge: "wa", tone: "text-emerald-300 bg-emerald-400/15" },
  { href: "/settings", label: "Settings", icon: Settings, tone: "text-zinc-300 bg-zinc-400/15" },
] as const;

const WEEK = ["Itwar", "Peer", "Mangal", "Budh", "Jumerat", "Jumma", "Hafta"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Live clock for the sidebar footer (browser only, so no server/browser mismatch). */
function Clock() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 15_000);
    return () => clearInterval(t);
  }, []);
  if (!now) return <div className="h-8" />;
  return (
    <div className="flex items-center gap-3">
      <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-amber-300"><Clock3 className="h-4 w-4" /></div>
      <div className="leading-tight">
        <div className="text-sm font-bold text-white">{now.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: true })}</div>
        <div className="text-[11px] text-sidebar-foreground/60">{WEEK[now.getDay()]}, {now.getDate()} {MONTHS[now.getMonth()]} {now.getFullYear()}</div>
      </div>
    </div>
  );
}

export function Sidebar() {
  const pathname = usePathname();
  const [low, setLow] = useState(0);
  const [waLeft, setWaLeft] = useState<number | null>(null);
  const prevLow = useRef<number | null>(null);

  useEffect(() => {
    const check = async () => {
      try {
        const r = await api<{ lowStockCount: number; lowStock: { name: string }[]; waRemaining: number }>("/api/alerts");
        setLow(r.lowStockCount);
        setWaLeft(r.waRemaining);
        if (prevLow.current !== null && r.lowStockCount > prevLow.current) {
          const names = r.lowStock.slice(0, 3).map((p) => p.name).join(", ");
          toast.warning(`Low stock alert: ${r.lowStockCount} product(s)`, { description: names });
          if (typeof Notification !== "undefined" && Notification.permission === "granted")
            new Notification("Basit Oil Store — Low Stock", { body: `${r.lowStockCount} product(s) below 2 packs: ${names}` });
        }
        prevLow.current = r.lowStockCount;
      } catch {
        /* server starting */
      }
    };
    if (typeof Notification !== "undefined" && Notification.permission === "default") void Notification.requestPermission();
    void check();
    const t = setInterval(check, 30_000);
    window.addEventListener("basit:stock-changed", check);
    return () => {
      clearInterval(t);
      window.removeEventListener("basit:stock-changed", check);
    };
  }, []);

  // F2 anywhere → POS
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F2" && pathname !== "/pos") {
        e.preventDefault();
        window.location.href = "/pos";
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pathname]);

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname === href || (href !== "/inventory" && pathname.startsWith(href + "/"));
  const onPos = pathname === "/pos";

  return (
    <aside className="relative flex w-64 shrink-0 flex-col overflow-hidden bg-gradient-to-b from-[#0f1a33] via-sidebar to-[#0b1222] text-sidebar-foreground print:hidden">
      {/* soft glow behind the logo */}
      <div className="pointer-events-none absolute -left-16 -top-16 h-56 w-56 rounded-full bg-amber-500/10 blur-3xl" />
      <div className="pointer-events-none absolute -right-20 top-40 h-48 w-48 rounded-full bg-blue-500/10 blur-3xl" />

      <div className="relative px-4 pb-2 pt-3">
        <Link href="/" className="block transition hover:opacity-90" title="Basit Oil Store">
          {/* transparent PNG — sits directly on the dark sidebar */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="Basit Oil Store" className="mx-auto h-auto w-full max-w-[128px] drop-shadow-[0_4px_12px_rgba(0,0,0,0.45)]" draggable={false} />
        </Link>
      </div>

      {/* main action */}
      <div className="relative px-3 pb-2">
        <Link
          href="/pos"
          className={cn(
            "group flex items-center gap-3 rounded-xl px-3 py-2 font-bold text-white shadow-lg transition-all",
            onPos
              ? "bg-gradient-to-r from-amber-500 to-orange-500 ring-2 ring-amber-300/60"
              : "bg-gradient-to-r from-amber-500/90 to-orange-500/90 hover:-translate-y-0.5 hover:from-amber-500 hover:to-orange-500",
          )}
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/20"><ShoppingCart className="h-4 w-4" /></span>
          <span className="flex-1">POS Billing</span>
          <kbd className="rounded-md bg-black/20 px-1.5 py-0.5 text-[10px] font-semibold">F2</kbd>
        </Link>
      </div>

      <nav className="relative flex-1 space-y-px overflow-y-auto px-3 pb-3 [scrollbar-color:rgba(255,255,255,0.18)_transparent] [scrollbar-width:thin]">
        {NAV.map((item, i) =>
          "section" in item ? (
            <div key={i} className="flex items-center gap-2 px-2 pb-1 pt-3">
              <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-sidebar-foreground/40">{item.section}</span>
              <span className="h-px flex-1 bg-white/10" />
            </div>
          ) : (
            (() => {
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "group relative flex items-center gap-2.5 rounded-lg px-2 py-[5px] text-[13.5px] transition-all",
                    active ? "bg-white/[0.12] font-semibold text-white shadow-inner" : "text-sidebar-foreground/80 hover:bg-white/[0.06] hover:text-white",
                  )}
                >
                  {active && <span className="absolute -left-3 top-1 bottom-1 w-1 rounded-r-full bg-amber-400" />}
                  <span className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-md transition-transform group-hover:scale-105", item.tone, active && "ring-1 ring-white/20")}>
                    <item.icon className="h-[15px] w-[15px]" />
                  </span>
                  <span className="flex-1 truncate">{item.label}</span>
                  {"badge" in item && item.badge === "wa" && waLeft !== null && waLeft <= 100 && (
                    <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-bold text-white shadow", waLeft ? "bg-amber-500" : "bg-destructive")} title="Package mein baqi messages">
                      {waLeft ? `${waLeft} baqi` : "Khatam"}
                    </span>
                  )}
                  {"badge" in item && item.badge === "low" && low > 0 && (
                    <span className="rounded-full bg-destructive px-2 py-0.5 text-[10px] font-bold text-white shadow" title="Kam stock">
                      {low}
                    </span>
                  )}
                </Link>
              );
            })()
          ),
        )}
      </nav>

      <div className="relative border-t border-white/10 px-4 py-2.5">
        <Clock />
      </div>
    </aside>
  );
}

/** Call after any stock-changing action so the low-stock badge refreshes immediately. */
export const notifyStockChanged = () => window.dispatchEvent(new Event("basit:stock-changed"));
