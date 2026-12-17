"use client";

import { useState } from "react";
import { ELIGIBILITY_LABELS } from "@/components/Badges";
import { Flag } from "@/components/Flags";
import { IconCheck, IconMail, IconSearch, IconX } from "@/components/Icons";
import type { Eligibility, Facets } from "@/lib/api";

export type Filters = { market: string; elig: string; status: string; minScore: number; q: string; sort: "fit" | "newest"; days: number; hasEmail: boolean };
export const DEFAULTS: Filters = { market: "all", elig: "open,visa", status: "new", minScore: 40, q: "", sort: "fit", days: 5, hasEmail: false };

const ELIG_KEYS: Eligibility[] = ["open", "visa", "unclear", "restricted"];
const ELIG_HINT: Record<Eligibility, string> = {
  open: "Open to you",
  visa: "They sponsor",
  unclear: "Post doesn’t say",
  restricted: "Not open to you",
};
const MARKETS: [string, string][] = [
  ["REMOTE", "Remote"], ["PK", "Pakistan"], ["AE", "UAE"], ["SA", "Saudi"], ["QA", "Qatar"], ["KW", "Kuwait"], ["UK", "UK"], ["US", "USA"],
];
const STATUS = [["new", "New"], ["saved", "Saved"], ["drafted", "Drafted"], ["applied", "Applied"], ["skipped", "Skipped"], ["all", "All"]] as const;
const FIT = [[0, "Any"], [40, "40+"], [60, "60+"], [75, "75+"]] as const;
const POSTED = [[1, "Today"], [3, "3 days"], [5, "5 days"], [14, "2 weeks"], [0, "Any time"]] as const;

/** "all" or a comma list -> the selected keys (empty set = everything). */
const parseSet = (v: string) => new Set(v === "all" ? [] : v.split(",").filter(Boolean));
const joinSet = (s: Set<string>, all: number) => (s.size === 0 || s.size === all ? "all" : [...s].join(","));

export const activeCount = (f: Filters) => (Object.keys(DEFAULTS) as (keyof Filters)[]).filter((k) => f[k] !== DEFAULTS[k]).length;

function Select<T extends string | number>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: readonly (readonly [T, string])[]; label: string }) {
  return (
    <label className="relative flex h-11 min-w-0 items-center rounded-xl border border-white/10 bg-ink-850/80 pl-3.5 text-xs text-slate-500 transition hover:border-white/20 focus-within:border-brand-400/60">
      {label}
      <select
        value={String(value)}
        onChange={(e) => onChange((typeof value === "number" ? Number(e.target.value) : e.target.value) as T)}
        className="h-full min-w-0 flex-1 cursor-pointer appearance-none truncate bg-transparent pl-2 pr-9 text-sm font-semibold text-slate-100 focus:outline-none"
      >
        {options.map(([v, l]) => (
          <option key={String(v)} value={String(v)} className="bg-ink-900">{l}</option>
        ))}
      </select>
      <svg viewBox="0 0 24 24" className="pointer-events-none absolute right-3 h-4 w-4 text-slate-500" fill="none" stroke="currentColor" strokeWidth={2}><path d="m6 9 6 6 6-6" /></svg>
    </label>
  );
}

function SectionLabel({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="mb-2.5 flex items-center justify-between">
      <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">{children}</span>
      {right}
    </div>
  );
}

export default function JobFilterPanel({ f, setF, facets, total }: { f: Filters; setF: (f: Filters) => void; facets: Facets | null; total: number }) {
  const [allMarkets, setAllMarkets] = useState(false);
  const set = <K extends keyof Filters>(k: K, v: Filters[K]) => setF({ ...f, [k]: v });
  const active = activeCount(f);

  // Eligibility: multi-select cards
  const elig = parseSet(f.elig);
  const eligOn = (k: Eligibility) => elig.size === 0 || elig.has(k);
  const toggleElig = (k: Eligibility) => {
    const s = elig.size === 0 ? new Set<string>(ELIG_KEYS) : new Set(elig);
    if (s.has(k)) s.delete(k);
    else s.add(k);
    set("elig", joinSet(s, ELIG_KEYS.length));
  };
  const eligTotal = facets ? ELIG_KEYS.reduce((a, k) => a + (facets.eligibility[k] || 0), 0) : 0;

  // Market: multi-select pills, empty markets folded away
  const market = parseSet(f.market);
  const toggleMarket = (m: string) => {
    const s = new Set(market);
    if (s.has(m)) s.delete(m);
    else s.add(m);
    set("market", joinSet(s, MARKETS.length));
  };
  const withJobs = MARKETS.filter(([m]) => !facets || (facets.market[m] || 0) > 0 || market.has(m));
  const empty = MARKETS.length - withJobs.length;
  const shownMarkets = allMarkets ? MARKETS : withJobs;

  const statusCount = (v: string) => (facets ? (v === "all" ? Object.values(facets.status).reduce((a, b) => a + b, 0) : facets.status[v] || 0) : null);

  return (
    <div className="card mt-6 overflow-hidden">
      {/* Status tabs */}
      <div className="flex items-center gap-4 border-b border-white/[0.06] bg-white/[0.015] px-3 sm:px-5">
        <div className="-mb-px flex flex-1 gap-1 overflow-x-auto [scrollbar-width:none]">
          {STATUS.map(([v, l]) => {
            const on = f.status === v;
            const n = statusCount(v);
            return (
              <button
                key={v}
                onClick={() => set("status", v)}
                className={`flex shrink-0 items-center gap-2 border-b-2 px-3 py-3.5 text-sm font-semibold transition ${
                  on ? "border-brand-400 text-white" : "border-transparent text-slate-500 hover:text-slate-200"
                }`}
              >
                {l}
                {n !== null && (
                  <span className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${on ? "bg-brand-500/25 text-brand-100" : "bg-white/[0.05] text-slate-500"}`}>{n}</span>
                )}
              </button>
            );
          })}
        </div>
        {active > 0 && (
          <button onClick={() => setF(DEFAULTS)} className="hidden shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-400 transition hover:bg-white/[0.05] hover:text-white sm:inline-flex">
            <IconX className="h-3.5 w-3.5" /> Reset {active}
          </button>
        )}
      </div>

      <div className="space-y-6 p-5">
        {/* Search + selects */}
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <IconSearch className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input className="input h-11 bg-ink-850/80 pl-10 pr-9" placeholder="Search title, company or stack…" value={f.q} onChange={(e) => set("q", e.target.value)} />
            {f.q && (
              <button className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-500 hover:text-slate-200" onClick={() => set("q", "")} aria-label="Clear search">
                <IconX className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <div className="flex">
            <Select label="Sort" value={f.sort} onChange={(v) => set("sort", v)} options={[["fit", "Best fit"], ["newest", "Newest"]] as const} />
          </div>
        </div>

        {/* Can I apply? */}
        <div>
          <SectionLabel right={elig.size !== 0 && elig.size !== ELIG_KEYS.length ? (
            <button onClick={() => set("elig", "all")} className="text-xs font-semibold text-slate-500 hover:text-slate-200">Show all</button>
          ) : null}>
            Can I apply?
          </SectionLabel>
          <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
            {ELIG_KEYS.map((k) => {
              const on = eligOn(k);
              const n = facets?.eligibility[k] || 0;
              const meta = ELIGIBILITY_LABELS[k];
              return (
                <button
                  key={k}
                  onClick={() => toggleElig(k)}
                  aria-pressed={on}
                  className={`group relative overflow-hidden rounded-xl border p-3 text-left transition ${
                    on ? "border-white/15 bg-white/[0.05]" : "border-white/[0.06] bg-transparent opacity-55 hover:opacity-90"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-sm font-semibold text-slate-100">
                      <span className={`h-2 w-2 rounded-full ${meta.dot}`} />
                      {meta.short}
                    </span>
                    <span className={`grid h-5 w-5 place-items-center rounded-md border transition ${on ? "border-transparent bg-brand-gradient-diag text-white" : "border-white/20 text-transparent"}`}>
                      <IconCheck className="h-3 w-3" />
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-baseline gap-1.5">
                    <span className="font-display text-xl font-bold text-white tabular-nums">{facets ? n : "–"}</span>
                    <span className="truncate text-xs text-slate-500">{ELIG_HINT[k]}</span>
                  </div>
                  {/* share of all checked jobs */}
                  <div className="mt-2.5 h-1 w-full rounded-full bg-white/[0.06]">
                    <div className="h-full rounded-full transition-all duration-500" style={{ width: `${eligTotal ? Math.max(n ? 3 : 0, (n / eligTotal) * 100) : 0}%`, background: meta.bar }} />
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Where */}
        <div>
          <SectionLabel>Where</SectionLabel>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => set("market", "all")}
              className={`chip h-9 px-3.5 ${market.size === 0 ? "chip-on" : "chip-off"}`}
            >
              Anywhere
              {facets && <span className="text-[11px] font-bold tabular-nums opacity-70">{facets.market.all ?? 0}</span>}
            </button>
            <span className="mx-1 h-5 w-px bg-white/10" />
            {shownMarkets.map(([m, l]) => {
              const on = market.has(m);
              const n = facets?.market[m] ?? 0;
              return (
                <button key={m} onClick={() => toggleMarket(m)} aria-pressed={on}
                  className={`chip h-9 px-3.5 ${on ? "chip-on" : "chip-off"} ${facets && n === 0 && !on ? "opacity-50" : ""}`}>
                  <Flag code={m} />
                  {l}
                  {facets && <span className="text-[11px] font-bold tabular-nums opacity-70">{n}</span>}
                </button>
              );
            })}
            {empty > 0 && (
              <button onClick={() => setAllMarkets((v) => !v)} className="h-9 rounded-full px-3 text-xs font-semibold text-slate-500 transition hover:bg-white/[0.04] hover:text-slate-200">
                {allMarkets ? "Hide empty" : `+${empty} more with no jobs`}
              </button>
            )}
          </div>
        </div>

        {/* Posted: how fresh */}
        <div>
          <SectionLabel>Posted</SectionLabel>
          <div className="inline-flex max-w-full flex-wrap gap-1 rounded-xl border border-white/[0.08] bg-ink-850 p-1">
            {POSTED.map(([d, l]) => {
              const on = f.days === d;
              const n = facets?.days?.[String(d)];
              return (
                <button key={d} onClick={() => set("days", d)} aria-pressed={on}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    on ? "bg-brand-500/25 text-white shadow-[inset_0_0_0_1px_rgba(130,133,244,0.35)]" : "text-slate-400 hover:bg-white/[0.04] hover:text-slate-200"
                  } ${n === 0 && !on ? "opacity-50" : ""}`}>
                  {d === 1 && <span className={`h-1.5 w-1.5 rounded-full ${n ? "bg-mint-400 animate-pulse" : "bg-slate-600"}`} />}
                  {l}
                  {n !== undefined && <span className="text-[11px] font-bold tabular-nums opacity-70">{n}</span>}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Footer: fit, email, summary */}
      <div className="flex flex-col gap-3 border-t border-white/[0.06] bg-ink-950/30 px-5 py-3.5 sm:flex-row sm:items-center">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">Fit</span>
          <div className="inline-flex rounded-xl border border-white/[0.08] bg-ink-850 p-0.5">
            {FIT.map(([v, l]) => (
              <button
                key={v}
                onClick={() => set("minScore", v)}
                className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${f.minScore === v ? "bg-brand-500/25 text-white shadow-[inset_0_0_0_1px_rgba(130,133,244,0.35)]" : "text-slate-400 hover:text-slate-200"}`}
              >
                {l}
              </button>
            ))}
          </div>
          <button
            onClick={() => set("hasEmail", !f.hasEmail)}
            role="switch"
            aria-checked={f.hasEmail}
            title="Only jobs whose post gives an email you can write to"
            className="inline-flex items-center gap-2 rounded-xl px-2 py-1 text-xs font-semibold text-slate-300 transition hover:bg-white/[0.04]"
          >
            <span className={`relative h-5 w-9 rounded-full transition ${f.hasEmail ? "bg-brand-gradient" : "bg-white/15"}`}>
              <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${f.hasEmail ? "left-[18px]" : "left-0.5"}`} />
            </span>
            <IconMail className="h-3.5 w-3.5 text-slate-500" /> Has contact email
          </button>
        </div>
        <div className="flex items-center gap-3 sm:ml-auto">
          <p className="text-sm text-slate-400">
            <span className="font-display text-base font-bold text-white">{total}</span> {total === 1 ? "job" : "jobs"}
          </p>
          {active > 0 && (
            <button onClick={() => setF(DEFAULTS)} className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-white sm:hidden">
              <IconX className="h-3.5 w-3.5" /> Reset
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
