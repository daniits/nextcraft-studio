"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import Logo from "@/components/Logo";
import { IconArrowRight, IconBriefcase, IconCheck, IconGrid, IconListCheck, IconLogout, IconMenu, IconSend, IconSettings, IconShield, IconX } from "@/components/Icons";
import { API_URL, api, clearToken, getToken, setToken } from "@/lib/api";

const NAV = [
  { href: "/dashboard", label: "Overview", icon: IconGrid },
  { href: "/jobs", label: "Jobs", icon: IconBriefcase },
  { href: "/tracker", label: "Tracker", icon: IconListCheck },
  { href: "/outreach", label: "Outreach", icon: IconSend },
  { href: "/settings", label: "Settings", icon: IconSettings },
];

function Login({ onDone }: { onDone: () => void }) {
  const [token, setT] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    setToken(token.trim());
    try {
      await api("/api/stats");
      onDone();
    } catch (e) {
      clearToken();
      setErr(e instanceof Error ? e.message : "Could not sign in");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="relative grid min-h-screen place-items-center overflow-hidden px-4 py-10">
      <Backdrop />
      <div className="relative grid w-full max-w-4xl overflow-hidden rounded-3xl border border-white/[0.08] bg-ink-900/70 shadow-card backdrop-blur md:grid-cols-2">
        <div className="relative hidden flex-col justify-between overflow-hidden bg-brand-gradient-diag p-10 md:flex">
          <div className="absolute inset-0 bg-grid opacity-40" />
          <div className="relative">
            <Link href="/" className="inline-flex rounded-2xl bg-white px-4 py-2.5 shadow-lg">
              <Image src="/logo-full.png" alt="CanApply" width={815} height={228} className="h-8 w-auto" priority />
            </Link>
            <h2 className="mt-10 font-display text-3xl font-bold leading-tight text-white">Know before<br />you apply.</h2>
            <p className="mt-3 max-w-xs text-sm text-white/80">Your AI job agent checks every post for visa and location rules before you spend a minute on it.</p>
          </div>
          <ul className="relative space-y-2.5 text-sm text-white/90">
            {["Daily jobs from 5 public sources", "Eligibility check on every post", "Emails only go out after you approve"].map((t) => (
              <li key={t} className="flex items-center gap-2.5">
                <span className="grid h-5 w-5 place-items-center rounded-full bg-white/20"><IconCheck className="h-3 w-3" /></span>
                {t}
              </li>
            ))}
          </ul>
        </div>
        <form onSubmit={submit} className="p-8 sm:p-10">
          <div className="md:hidden"><Logo /></div>
          <p className="eyebrow mt-6 md:mt-0">Dashboard</p>
          <h1 className="mt-2 font-display text-2xl font-bold text-white">Welcome back</h1>
          <p className="mt-1 text-sm text-slate-400">Sign in with your admin token, or a read-only viewer key, to open the pipeline.</p>
          <label className="label mt-8">Admin token or viewer key</label>
          <input className="input py-2.5" type="password" placeholder="••••••••••••" value={token} onChange={(e) => setT(e.target.value)} autoFocus />
          {err && <p className="mt-3 rounded-lg border border-rose-400/25 bg-rose-500/10 px-3 py-2 text-sm text-rose-200">{err}</p>}
          <button className="btn-primary mt-6 w-full py-2.5" disabled={busy || !token}>
            {busy ? "Checking…" : <>Sign in <IconArrowRight /></>}
          </button>
          <div className="mt-6 flex items-center gap-2 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-[11px] text-slate-500">
            <IconShield className="h-3.5 w-3.5 shrink-0 text-mint-400" />
            <span className="break-all">API: {API_URL}</span>
          </div>
          <Link href="/" className="mt-6 inline-block text-xs text-slate-500 hover:text-slate-300">← Back to home</Link>
        </form>
      </div>
    </div>
  );
}

/** Soft brand-coloured glows behind the app. */
export function Backdrop() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-0 overflow-hidden">
      <div className="absolute -left-40 -top-40 h-[480px] w-[480px] rounded-full bg-brand-500/20 blur-[120px]" />
      <div className="absolute -right-40 top-1/3 h-[420px] w-[420px] rounded-full bg-mint-500/10 blur-[120px]" />
      <div className="absolute bottom-0 left-1/3 h-[300px] w-[300px] rounded-full bg-sea-500/10 blur-[120px]" />
    </div>
  );
}

function Sidebar({ path, onSignOut, onNavigate, viewer }: { path: string; onSignOut: () => void; onNavigate?: () => void; viewer: boolean }) {
  return (
    <div className="flex h-full flex-col">
      <Link href="/" className="px-2" onClick={onNavigate}><Logo /></Link>
      <p className="mt-8 px-3 text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-500">Workspace</p>
      <nav className="mt-2 space-y-1">
        {NAV.filter((n) => !(viewer && n.href === "/settings")).map(({ href, label, icon: Icon }) => {
          const active = path === href || path.startsWith(href + "/");
          return (
            <Link
              key={href}
              href={href}
              onClick={onNavigate}
              className={`group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                active ? "bg-gradient-to-r from-brand-500/20 to-brand-500/[0.03] text-white" : "text-slate-400 hover:bg-white/[0.04] hover:text-slate-100"
              }`}
            >
              {active && <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-full bg-brand-gradient" />}
              <Icon className={`h-[18px] w-[18px] ${active ? "text-brand-300" : "text-slate-500 group-hover:text-slate-300"}`} />
              {label}
            </Link>
          );
        })}
      </nav>

      <div className="mt-auto space-y-3">
        <div className="ring-gradient rounded-2xl bg-gradient-to-br from-brand-500/15 to-mint-500/10 p-4">
          <p className="font-display text-sm font-semibold text-white">{viewer ? "Read-only demo" : "You stay in control"}</p>
          <p className="mt-1 text-xs leading-relaxed text-slate-400">
            {viewer ? "You can look around everything. Nothing can be sent or changed." : "Nothing is emailed until you approve it."}
          </p>
        </div>
        <button onClick={onSignOut} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-slate-400 transition hover:bg-white/[0.04] hover:text-slate-100">
          <IconLogout className="h-[18px] w-[18px] text-slate-500" /> Sign out
        </button>
      </div>
    </div>
  );
}

export default function Shell({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState<"checking" | "in" | "out">("checking");
  const [menu, setMenu] = useState(false);
  const [viewer, setViewer] = useState(false);
  const path = usePathname();
  useEffect(() => setReady(getToken() ? "in" : "out"), []);
  useEffect(() => {
    if (ready !== "in") return;
    api<{ role: string }>("/api/whoami").then((r) => setViewer(r.role === "viewer")).catch(() => setViewer(false));
  }, [ready]);
  useEffect(() => setMenu(false), [path]);

  if (ready === "checking") return null;
  if (ready === "out") return <Login onDone={() => setReady("in")} />;

  const signOut = () => {
    clearToken();
    setReady("out");
  };

  return (
    <div className="relative min-h-screen">
      <Backdrop />

      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-white/[0.06] bg-ink-950/80 px-4 py-6 backdrop-blur-xl lg:block">
        <Sidebar path={path} onSignOut={signOut} viewer={viewer} />
      </aside>

      {/* Mobile top bar + drawer */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-white/[0.06] bg-ink-950/85 px-4 py-3 backdrop-blur-xl lg:hidden">
        <Link href="/"><Logo size={30} /></Link>
        <button className="btn-ghost px-2.5" onClick={() => setMenu(true)} aria-label="Open menu"><IconMenu className="h-5 w-5" /></button>
      </header>
      {menu && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setMenu(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 border-r border-white/[0.08] bg-ink-950 px-4 py-6">
            <button className="absolute right-3 top-5 p-2 text-slate-400" onClick={() => setMenu(false)} aria-label="Close menu"><IconX className="h-5 w-5" /></button>
            <Sidebar path={path} onSignOut={signOut} onNavigate={() => setMenu(false)} viewer={viewer} />
          </aside>
        </div>
      )}

      <main className="relative z-10 lg:pl-64">
        {viewer && (
          <div className="border-b border-amber-300/20 bg-amber-400/10 px-4 py-2 text-center text-xs font-medium text-amber-100 sm:px-8">
            Read-only demo: you can open every page, but nothing can be sent, approved or changed.
          </div>
        )}
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-8 lg:py-10">{children}</div>
      </main>
    </div>
  );
}
