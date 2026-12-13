"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { CompanyAvatar } from "@/components/Badges";
import { IconCheck, IconClock, IconExternal, IconListCheck, IconMail, IconPlus, IconSearch, IconSend, IconX } from "@/components/Icons";
import { api, timeAgo, type Application, type Draft, type Outcome } from "@/lib/api";

const TABS = [
  ["all", "All"],
  ["pending", "Pending"],
  ["applied", "Applied"],
  ["response", "Responses"],
] as const;

const OUTCOMES: [Outcome, string][] = [["", "No reply yet"], ["replied", "Replied"], ["interview", "Interview"], ["offer", "Offer"], ["rejected", "Rejected"]];

const parseIso = (iso: string) => new Date(iso.endsWith("Z") || iso.includes("+") ? iso : iso + "Z");
const shortDate = (iso: string) => parseIso(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });
const shortTime = (iso: string) => parseIso(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/** What the row's badge says, and its colour. */
function stepBadge(a: Application): { text: string; cls: string } {
  const e = a.email;
  switch (a.step) {
    case "saved": return { text: "To apply", cls: "border-white/10 bg-white/[0.04] text-slate-300" };
    case "draft": return { text: "Email ready to review", cls: "border-brand-400/35 bg-brand-500/10 text-brand-200" };
    case "scheduled": return { text: `Email scheduled${e?.scheduled_at ? ` · ${shortTime(e.scheduled_at)}` : ""}`, cls: "border-sky-400/35 bg-sky-400/10 text-sky-300" };
    case "sending": return { text: "Sending…", cls: "border-sky-400/35 bg-sky-400/10 text-sky-300" };
    case "failed": return { text: "Email failed", cls: "border-rose-400/35 bg-rose-500/10 text-rose-300" };
    case "email_sent": return { text: "Applied by email", cls: "border-mint-400/35 bg-mint-400/10 text-mint-300" };
    case "applied": return { text: "Applied", cls: "border-mint-400/35 bg-mint-400/10 text-mint-300" };
    case "replied": return { text: "Replied", cls: "border-amber-400/35 bg-amber-400/10 text-amber-300" };
    case "interview": return { text: "Interview", cls: "border-violet-400/40 bg-violet-400/10 text-violet-300" };
    case "offer": return { text: "Offer 🎉", cls: "border-mint-300/60 bg-mint-400/20 text-mint-200" };
    case "rejected": return { text: "Rejected", cls: "border-white/10 bg-white/[0.04] text-slate-500" };
  }
}

function Tick({ on, disabled, onClick, title }: { on: boolean; disabled?: boolean; onClick: () => void; title: string }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      aria-label={title}
      aria-pressed={on}
      className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg border-2 transition ${
        on ? "border-transparent bg-brand-gradient-diag text-white shadow-glow" : "border-white/20 text-transparent hover:border-brand-400/70 hover:text-brand-300/60"
      } disabled:cursor-not-allowed`}
    >
      <IconCheck className="h-4 w-4" />
    </button>
  );
}

function AddForm({ onAdded, onCancel }: { onAdded: () => void; onCancel: () => void }) {
  const [title, setTitle] = useState("");
  const [company, setCompany] = useState("");
  const [url, setUrl] = useState("");
  const [applied, setApplied] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      await api("/api/applications", { method: "POST", body: JSON.stringify({ title, company, url, applied }) });
      onAdded();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not add");
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="ring-gradient card mt-6 p-5">
      <p className="font-display font-semibold text-white">Add a job you found somewhere else</p>
      <p className="mt-1 text-sm text-slate-400">LinkedIn, a company website, a friend’s referral… keep every application in one list.</p>
      <div className="mt-4 grid gap-3 md:grid-cols-[1fr_1fr_1.3fr]">
        <input className="input" placeholder="Job title, e.g. React Developer" value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
        <input className="input" placeholder="Company" value={company} onChange={(e) => setCompany(e.target.value)} />
        <input className="input" placeholder="Link to the post (optional)" value={url} onChange={(e) => setUrl(e.target.value)} />
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <div className="inline-flex rounded-xl border border-white/[0.08] bg-ink-850 p-0.5">
          {[[true, "Already applied"], [false, "Still to apply"]].map(([v, l]) => (
            <button key={String(v)} type="button" onClick={() => setApplied(v as boolean)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${applied === v ? "bg-brand-500/25 text-white shadow-[inset_0_0_0_1px_rgba(130,133,244,0.35)]" : "text-slate-400 hover:text-slate-200"}`}>
              {l as string}
            </button>
          ))}
        </div>
        <div className="ml-auto flex gap-2">
          <button type="button" className="btn-ghost" onClick={onCancel}>Cancel</button>
          <button className="btn-primary" disabled={busy || !title.trim() || !company.trim()}>{busy ? "Adding…" : "Add to tracker"}</button>
        </div>
      </div>
      {err && <p className="mt-3 text-sm text-rose-300">{err}</p>}
    </form>
  );
}

export default function TrackerPage() {
  const router = useRouter();
  const [data, setData] = useState<{ items: Application[]; counts: Record<string, number> } | null>(null);
  const [tab, setTab] = useState<string>("all");
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState<number | null>(null);
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    try {
      setData(await api("/api/applications"));
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to load");
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  async function patchJob(a: Application, body: object) {
    setBusy(a.job.id);
    setErr("");
    try {
      await api(`/api/jobs/${a.job.id}`, { method: "PATCH", body: JSON.stringify(body) });
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Update failed");
    } finally {
      setBusy(null);
    }
  }

  async function writeEmail(a: Application) {
    setBusy(a.job.id);
    try {
      const d = await api<Draft>(`/api/jobs/${a.job.id}/draft`, { method: "POST" });
      router.push(`/outreach?draft=${d.id}`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not write the email");
      setBusy(null);
    }
  }

  const items = useMemo(() => {
    const all = data?.items ?? [];
    const needle = q.trim().toLowerCase();
    return all.filter((a) => (tab === "all" || a.stage === tab) && (!needle || `${a.job.title} ${a.job.company}`.toLowerCase().includes(needle)));
  }, [data, tab, q]);

  const c = data?.counts ?? { pending: 0, applied: 0, response: 0 };
  const total = c.pending + c.applied + c.response;
  const done = c.applied + c.response;

  return (
    <div className="animate-fade-up">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Track</p>
          <h1 className="page-title mt-2">Applications</h1>
          <p className="mt-1 text-sm text-slate-400">Every job you saved, emailed or applied to. Tick a job once you’ve applied.</p>
        </div>
        <button className="btn-primary" onClick={() => setAdding((v) => !v)}>
          <IconPlus className="h-4 w-4" /> Add a job from elsewhere
        </button>
      </div>

      {adding && <AddForm onCancel={() => setAdding(false)} onAdded={() => { setAdding(false); setTab("all"); load(); }} />}

      {/* Summary */}
      <div className="mt-6 grid grid-cols-3 gap-3 md:grid-cols-[1.4fr_1fr_1fr_1fr] md:gap-4">
        <div className="card col-span-3 p-5 md:col-span-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Progress</p>
          <p className="mt-2 font-display text-3xl font-bold text-white">
            {done}<span className="text-lg font-semibold text-slate-500"> / {total} applied</span>
          </p>
          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-white/[0.06]">
            <div className="h-full rounded-full bg-brand-gradient transition-all duration-700" style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
          </div>
        </div>
        {([
          ["pending", "Pending", "Not applied yet", IconClock, "text-slate-200"],
          ["applied", "Applied", "Waiting for a reply", IconSend, "text-mint-300"],
          ["response", "Responses", "Replies, interviews, offers", IconMail, "text-amber-300"],
        ] as const).map(([k, l, sub, Icon, tone]) => (
          <button key={k} onClick={() => setTab(tab === k ? "all" : k)}
            className={`card card-hover p-3.5 text-left sm:p-5 ${tab === k ? "ring-gradient border-transparent" : ""}`}>
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 sm:text-xs">{l}</p>
              <Icon className="hidden h-4 w-4 text-slate-500 sm:block" />
            </div>
            <p className={`mt-2 font-display text-3xl font-bold ${tone}`}>{c[k] ?? 0}</p>
            <p className="mt-0.5 hidden text-xs text-slate-500 sm:block">{sub}</p>
          </button>
        ))}
      </div>

      {/* Tabs + search */}
      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex flex-wrap gap-1 rounded-2xl border border-white/[0.07] bg-ink-900/70 p-1">
          {TABS.map(([v, l]) => (
            <button key={v} onClick={() => setTab(v)}
              className={`rounded-xl px-4 py-1.5 text-sm font-semibold transition ${tab === v ? "bg-brand-500/20 text-white shadow-[inset_0_0_0_1px_rgba(130,133,244,0.35)]" : "text-slate-400 hover:text-slate-200"}`}>
              {l}
              <span className="ml-1.5 text-xs text-slate-500">{v === "all" ? total : c[v] ?? 0}</span>
            </button>
          ))}
        </div>
        <div className="relative sm:w-72">
          <IconSearch className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input className="input pl-9" placeholder="Search company or title…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </div>

      {err && <p className="mt-4 rounded-xl border border-rose-400/30 bg-rose-500/10 p-3 text-sm text-rose-200">{err}</p>}

      {/* List */}
      <div className="card mt-4 overflow-hidden">
        <div className="hidden grid-cols-[44px_minmax(0,1fr)_230px_110px_210px] items-center gap-4 border-b border-white/[0.06] bg-white/[0.02] px-5 py-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500 md:grid">
          <span>Done</span><span>Job</span><span>Status</span><span>Date</span><span className="text-right">Actions</span>
        </div>
        {!data && !err && [0, 1, 2, 3].map((i) => <div key={i} className="m-3 h-14 animate-pulse rounded-xl bg-white/[0.03]" />)}
        {items.map((a) => {
          const applied = a.stage !== "pending";
          const lockTick = a.step === "email_sent" || a.stage === "response";
          const badge = stepBadge(a);
          return (
            <div key={a.job.id}
              className={`grid grid-cols-[44px_minmax(0,1fr)] items-center gap-x-4 gap-y-3 border-b border-white/[0.04] px-5 py-4 transition last:border-0 hover:bg-white/[0.02] md:grid-cols-[44px_minmax(0,1fr)_230px_110px_210px] ${busy === a.job.id ? "opacity-60" : ""}`}>
              <Tick
                on={applied}
                disabled={busy === a.job.id || lockTick}
                title={lockTick ? "Applied (the email was sent)" : applied ? "Untick: not applied yet" : "Tick: I've applied"}
                onClick={() => patchJob(a, { status: applied ? "saved" : "applied" })}
              />
              <div className="flex min-w-0 items-center gap-3">
                <CompanyAvatar name={a.job.company} size={38} />
                <div className="min-w-0">
                  <p className={`truncate font-semibold ${a.step === "rejected" ? "text-slate-500 line-through decoration-slate-600" : "text-slate-100"}`}>{a.job.title}</p>
                  <p className="truncate text-xs text-slate-500">
                    {a.job.company}
                    {a.job.source === "manual" ? " · added by you" : ""}
                    {a.email?.to_email ? ` · ${a.email.to_email}` : ""}
                    {a.follow_ups ? ` · ${a.follow_ups} follow-up${a.follow_ups > 1 ? "s" : ""}` : ""}
                  </p>
                </div>
              </div>
              <div className="col-start-2 flex flex-wrap items-center gap-2 md:col-start-auto">
                <span className={`chip whitespace-nowrap ${badge.cls}`}>{badge.text}</span>
                {applied && (
                  <select
                    value={a.job.outcome || ""}
                    onChange={(e) => patchJob(a, { outcome: e.target.value })}
                    className="cursor-pointer rounded-lg border border-white/10 bg-ink-850 px-2 py-1 text-xs text-slate-300 focus:border-brand-400/60 focus:outline-none"
                    aria-label="Response"
                  >
                    {OUTCOMES.map(([v, l]) => <option key={v} value={v} className="bg-ink-900">{l}</option>)}
                  </select>
                )}
              </div>
              <div className="col-start-2 text-xs text-slate-400 md:col-start-auto">
                {a.applied_at ? (
                  <>
                    <p className="font-semibold text-slate-200">{shortDate(a.applied_at)}</p>
                    <p className="text-slate-500">applied {timeAgo(a.applied_at)}</p>
                  </>
                ) : a.job.posted_at ? (
                  <p className="text-slate-500">posted {timeAgo(a.job.posted_at)}</p>
                ) : (
                  <p className="text-slate-600">-</p>
                )}
              </div>
              <div className="col-start-2 flex flex-wrap justify-start gap-1.5 md:col-start-auto md:justify-end">
                {a.email ? (
                  <Link href={`/outreach?draft=${a.email.id}`} className="btn-ghost px-3 py-1.5 text-xs"><IconMail className="h-3.5 w-3.5" /> Email</Link>
                ) : a.stage === "pending" && a.job.source !== "manual" ? (
                  <button className="btn-ghost px-3 py-1.5 text-xs" disabled={busy === a.job.id} onClick={() => writeEmail(a)}>
                    <IconMail className="h-3.5 w-3.5" /> Write email
                  </button>
                ) : null}
                {(a.job.apply_url || a.job.url) && (
                  <a href={a.job.apply_url || a.job.url} target="_blank" rel="noreferrer" className="btn-ghost px-3 py-1.5 text-xs" title="Open the job post">
                    <IconExternal className="h-3.5 w-3.5" />
                  </a>
                )}
                {a.stage === "pending" && (
                  <button className="btn-ghost px-2.5 py-1.5 text-xs text-slate-500 hover:text-rose-300" title="Remove from tracker (skip this job)"
                    disabled={busy === a.job.id} onClick={() => patchJob(a, { status: "skipped" })}>
                    <IconX className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
        {data && !items.length && (
          <div className="px-6 py-14 text-center">
            <IconListCheck className="mx-auto h-8 w-8 text-slate-600" />
            <p className="mt-3 font-display text-lg font-semibold text-white">{total ? "Nothing here" : "No applications yet"}</p>
            <p className="mt-1 text-sm text-slate-400">
              {total ? "Try another tab." : <>Save a job or write an email from <Link href="/jobs" className="text-brand-300 hover:text-brand-200">Jobs</Link>, or add one you applied to elsewhere.</>}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
