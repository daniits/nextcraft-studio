"use client";
import { useEffect, useRef, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { cn, toDateInput } from "@/lib/utils";

const WEEK = ["Pe", "Ma", "Bu", "Jt", "Jm", "Ha", "It"]; // Mon … Sun (Peer, Mangal, Budh, Jumerat, Jumma, Hafta, Itwar)
const WEEK_FULL = ["Peer", "Mangal", "Budh", "Jumerat", "Jumma", "Hafta", "Itwar"];

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_FULL = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const parse = (s: string) => new Date(`${s}T12:00:00`);
const addDays = (s: string, n: number) => {
  const d = parse(s);
  d.setDate(d.getDate() + n);
  return toDateInput(d);
};

/**
 * Date picker with a clean calendar (instead of the browser's plain one).
 * value / onChange use yyyy-mm-dd. `max` blocks later days (e.g. no future bill).
 */
export function DatePicker({
  value, onChange, max, min, className, tone = "default", label, align = "left",
}: {
  value: string;
  onChange: (v: string) => void;
  max?: string;
  min?: string;
  className?: string;
  tone?: "default" | "warning";
  label?: React.ReactNode;
  /** which edge the calendar lines up with (use "right" near the right side of the screen) */
  align?: "left" | "right";
}) {
  const [open, setOpen] = useState(false);
  /** open upwards when there is no room below (e.g. near the bottom of a dialog) */
  const [up, setUp] = useState(false);
  const [view, setView] = useState(() => {
    const d = parse(value || toDateInput());
    return { y: d.getFullYear(), m: d.getMonth() };
  });
  const box = useRef<HTMLDivElement>(null);
  const today = toDateInput();

  // close on outside click / Esc
  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", down);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("mousedown", down);
      document.removeEventListener("keydown", key);
    };
  }, [open]);

  const toggle = () => {
    if (!open) {
      const r = box.current?.getBoundingClientRect();
      if (r) setUp(window.innerHeight - r.bottom < 350 && r.top > window.innerHeight - r.bottom);
      const d = parse(value || today);
      setView({ y: d.getFullYear(), m: d.getMonth() });
    }
    setOpen(!open);
  };
  const allowed = (s: string) => (!max || s <= max) && (!min || s >= min);
  const choose = (s: string) => {
    if (!allowed(s)) return;
    onChange(s);
    setOpen(false);
  };

  // 6 weeks grid, Monday first
  const first = new Date(view.y, view.m, 1, 12);
  const lead = (first.getDay() + 6) % 7;
  const cells = Array.from({ length: 42 }, (_, i) => {
    const d = new Date(view.y, view.m, 1 - lead + i, 12);
    return { s: toDateInput(d), day: d.getDate(), inMonth: d.getMonth() === view.m };
  });
  const shift = (n: number) => setView(({ y, m }) => ({ y: m + n < 0 ? y - 1 : m + n > 11 ? y + 1 : y, m: (m + n + 12) % 12 }));
  const nextBlocked = !!max && toDateInput(new Date(view.y, view.m + 1, 1, 12)) > max;

  const sel = value ? parse(value) : null;
  const warn = tone === "warning";

  return (
    <div ref={box} className={cn("relative", className)}>
      <button
        type="button"
        onClick={toggle}
        className={cn(
          "flex w-full items-center gap-2.5 rounded-lg border px-3 py-1.5 text-left transition-colors hover:border-primary/50",
          warn ? "border-warning bg-warning/10" : "bg-card",
          open && "border-primary ring-2 ring-primary/20",
        )}
      >
        <CalendarDays className={cn("h-4 w-4 shrink-0", warn ? "text-warning" : "text-primary")} />
        <div className="min-w-0 flex-1">
          {label && <div className={cn("text-[10px] font-semibold uppercase tracking-wide", warn ? "text-warning" : "text-muted-foreground")}>{label}</div>}
          <div className="truncate text-sm font-semibold">
            {sel ? `${WEEK_FULL[(sel.getDay() + 6) % 7]}, ${sel.getDate()} ${MONTHS[sel.getMonth()]} ${sel.getFullYear()}` : "Date chunein"}
          </div>
        </div>
      </button>

      {open && (
        <div className={cn("absolute z-50 w-72 rounded-xl border bg-popover p-3 shadow-xl", up ? "bottom-full mb-1.5" : "top-full mt-1.5", align === "right" ? "right-0" : "left-0")}>
          <div className="mb-2 flex items-center justify-between">
            <button type="button" className="rounded-md p-1.5 hover:bg-accent" onClick={() => shift(-1)} title="Pichla mahina"><ChevronLeft className="h-4 w-4" /></button>
            <div className="text-sm font-bold">{MONTHS_FULL[view.m]} {view.y}</div>
            <button type="button" className="rounded-md p-1.5 hover:bg-accent disabled:opacity-30" disabled={nextBlocked} onClick={() => shift(1)} title="Agla mahina"><ChevronRight className="h-4 w-4" /></button>
          </div>
          <div className="grid grid-cols-7 gap-0.5 text-center">
            {WEEK.map((w, i) => (
              <div key={i} className={cn("py-1 text-[10px] font-semibold uppercase text-muted-foreground", i === 4 && "text-success")}>{w}</div>
            ))}
            {cells.map((c) => {
              const isSel = c.s === value;
              const isToday = c.s === today;
              const ok = allowed(c.s);
              return (
                <button
                  key={c.s}
                  type="button"
                  disabled={!ok}
                  onClick={() => choose(c.s)}
                  className={cn(
                    "h-8 rounded-md text-sm transition-colors",
                    !c.inMonth && "text-muted-foreground/50",
                    ok ? "hover:bg-primary/10" : "cursor-not-allowed text-muted-foreground/25 line-through",
                    isToday && !isSel && "font-bold text-primary ring-1 ring-primary/40",
                    isSel && "bg-primary font-bold text-primary-foreground shadow hover:bg-primary",
                  )}
                >
                  {c.day}
                </button>
              );
            })}
          </div>
          <div className="mt-2 flex gap-1.5 border-t pt-2">
            {[["Aaj", 0], ["Kal", -1], ["Parson", -2]].map(([l, n]) => {
              const s = addDays(today, n as number);
              return (
                <button
                  key={l} type="button" disabled={!allowed(s)} onClick={() => choose(s)}
                  className={cn("flex-1 rounded-md border px-2 py-1 text-xs font-semibold transition-colors hover:bg-accent disabled:opacity-40", value === s && "border-primary bg-primary/10 text-primary")}
                >
                  {l}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
