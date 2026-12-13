"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { initials } from "@/lib/admin-data";

export type Tone = "gold" | "green" | "blue" | "amber" | "red" | "muted";

export function Badge({ tone = "muted", children, pulse = false }: { tone?: Tone; children: React.ReactNode; pulse?: boolean }) {
  return (
    <span className={`adm-badge adm-badge--${tone}`}>
      {pulse && <i className="adm-badge__dot" aria-hidden />}
      {children}
    </span>
  );
}

export function Avatar({ name, size = 30 }: { name: string; size?: number }) {
  return (
    <span className="adm-avatar" style={{ width: size, height: size, fontSize: size * 0.36 }} title={name} aria-hidden>
      {initials(name)}
    </span>
  );
}

export function AvatarStack({ names }: { names: string[] }) {
  if (!names.length) return <span className="adm-dim">Unassigned</span>;
  return (
    <span className="adm-avatars" aria-label={names.join(", ")}>
      {names.map((n) => (
        <Avatar key={n} name={n} size={28} />
      ))}
    </span>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  hint,
  icon,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  hint?: string;
  icon?: React.ReactNode;
}) {
  return (
    <label className={`adm-toggle ${checked ? "is-on" : ""}`}>
      {icon && <span className="adm-toggle__icon">{icon}</span>}
      <span className="adm-toggle__text">
        <b>{label}</b>
        {hint && <small>{hint}</small>}
      </span>
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="adm-toggle__track" aria-hidden>
        <span />
      </span>
    </label>
  );
}

export function Panel({
  title,
  eyebrow,
  actions,
  className = "",
  children,
}: {
  title: React.ReactNode;
  eyebrow?: string;
  actions?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={`adm-panel ${className}`}>
      <header className="adm-panel__head">
        <div>
          {eyebrow && <span className="adm-eyebrow">{eyebrow}</span>}
          <h2 className="adm-panel__title">{title}</h2>
        </div>
        {actions && <div className="adm-panel__actions">{actions}</div>}
      </header>
      {children}
    </section>
  );
}

/** Progress bar. `warnHigh` turns it red near the limit (storage); otherwise a full bar turns green (paid). */
export function Meter({ value, max, label, warnHigh = false }: { value: number; max: number; label?: string; warnHigh?: boolean }) {
  const pct = Math.min(100, (value / max) * 100);
  return (
    <div
      className={`adm-meter ${warnHigh && pct > 85 ? "is-high" : ""} ${!warnHigh && pct >= 100 ? "is-full" : ""}`}
      role="meter"
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      aria-label={label}
    >
      <span style={{ width: `${pct}%` }} />
    </div>
  );
}

/* A clock that ticks every 30s, for "5 min ago" labels. Returns 0 during server render. */
const subscribeClock = (cb: () => void) => {
  const id = window.setInterval(cb, 30000);
  return () => window.clearInterval(id);
};
export function useNow() {
  return useSyncExternalStore(
    subscribeClock,
    () => Math.floor(Date.now() / 30000) * 30000,
    () => 0,
  );
}

/* ---------- Toasts: call notify("Saved") from anywhere in the dashboard ---------- */
const TOAST_EVENT = "adm:toast";
export function notify(message: string) {
  window.dispatchEvent(new CustomEvent<string>(TOAST_EVENT, { detail: message }));
}

export function Toaster() {
  const [items, setItems] = useState<{ id: number; text: string }[]>([]);
  useEffect(() => {
    let n = 0;
    const onToast = (e: Event) => {
      const id = ++n;
      setItems((list) => [...list.slice(-2), { id, text: (e as CustomEvent<string>).detail }]);
      window.setTimeout(() => setItems((list) => list.filter((t) => t.id !== id)), 3200);
    };
    window.addEventListener(TOAST_EVENT, onToast);
    return () => window.removeEventListener(TOAST_EVENT, onToast);
  }, []);
  return (
    <div className="adm-toasts" role="status" aria-live="polite">
      {items.map((t) => (
        <div key={t.id} className="adm-toast">
          {t.text}
        </div>
      ))}
    </div>
  );
}
