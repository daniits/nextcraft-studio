"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { CompanyAvatar, ELIGIBILITY_LABELS, EligibilityBadge, ScorePill } from "@/components/Badges";
import { IconArrowRight, IconBolt, IconBriefcase, IconCheck, IconClock, IconFile, IconInbox, IconMail, IconRefresh, IconSend, IconSparkles, IconStar } from "@/components/Icons";
import { api, splitList, timeAgo, type Eligibility, type Job, type Profile, type Stats } from "@/lib/api";

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

/** Collect runs store a JSON summary per source; show it as "hn 194 new · remotive 8 new". */
function runSummary(raw: string) {
  try {
    const o = JSON.parse(raw);
    if (o && typeof o === "object") {
      return Object.entries(o as Record<string, unknown>)
        .map(([k, v]) => {
          if (v && typeof v === "object") {
            const r = v as { new?: number; fetched?: number; error?: string };
            return `${k} ${r.new ?? 0} new${r.error ? " (error)" : ""}`;
          }
          return `${k}: ${v}`;
        })
        .join(" · ");
    }
  } catch {}
  return raw;
}

function Kpi({ label, value, sub, icon: Icon, accent }: { label: string; value: number | string; sub?: string; icon: (p: { className?: string }) => JSX.Element; accent: string }) {
  return (
    <div className="card card-hover relative overflow-hidden p-4 sm:p-5">
      <div className={`absolute -right-6 -top-6 h-24 w-24 rounded-full opacity-20 blur-2xl ${accent}`} />
      <div className="flex items-start justify-between">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 sm:text-xs">{label}</p>
        <span className={`grid h-9 w-9 place-items-center rounded-xl ${accent} bg-opacity-15 text-white`}>
          <Icon className="h-[18px] w-[18px]" />
        </span>
      </div>
      <p className="mt-3 font-display text-3xl font-bold sm:text-4xl tracking-tight text-white">{value}</p>
      {sub && <p className="mt-1 text-xs text-slate-500">{sub}</p>}
    </div>
  );
}

function EligibilityMix({ e }: { e: Record<string, number> }) {
  const keys: Eligibility[] = ["open", "visa", "unclear", "restricted"];
  const total = keys.reduce((a, k) => a + (e[k] || 0), 0);
  return (
    <div className="card p-6">
      <div className="flex items-baseline justify-between">
        <h2 className="font-display text-lg font-semibold text-white">Eligibility mix</h2>
        <span className="text-xs text-slate-500">{total} jobs checked</span>
      </div>
      <p className="mt-1 text-sm text-slate-400">Where you can actually apply from your location.</p>
      <div className="mt-5 flex h-3 w-full gap-[2px] overflow-hidden rounded-full bg-white/[0.05]">
        {total > 0 &&
          keys.map((k) =>
            e[k] ? (
              <div
                key={k}
                title={`${ELIGIBILITY_LABELS[k].label}: ${e[k]} (${Math.round((e[k] / total) * 100)}%)`}
                className="h-full transition-all first:rounded-l-full last:rounded-r-full hover:brightness-125"
                style={{ width: `${(e[k] / total) * 100}%`, background: ELIGIBILITY_LABELS[k].bar }}
              />
            ) : null,
          )}
      </div>
      <ul className="mt-5 grid grid-cols-2 gap-3">
        {keys.map((k) => (
          <li key={k} className="rounded-xl border border-white/[0.05] bg-white/[0.02] px-3 py-2.5">
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <span className={`h-2 w-2 rounded-full ${ELIGIBILITY_LABELS[k].dot}`} />
              {ELIGIBILITY_LABELS[k].label}
            </div>
            <p className="mt-1 font-display text-xl font-semibold text-white">
              {e[k] || 0}
              <span className="ml-1.5 text-xs font-normal text-slate-500">{total ? Math.round(((e[k] || 0) / total) * 100) : 0}%</span>
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Funnel({ steps }: { steps: { label: string; value: number }[] }) {
  const max = Math.max(1, ...steps.map((s) => s.value));
  return (
    <div className="card p-6">
      <h2 className="font-display text-lg font-semibold text-white">Outreach funnel</h2>
      <p className="mt-1 text-sm text-slate-400">From collected jobs to replies.</p>
      <div className="mt-5 space-y-3.5">
        {steps.map((s) => (
          <div key={s.label} title={`${s.label}: ${s.value}`}>
            <div className="flex items-baseline justify-between text-sm">
              <span className="text-slate-300">{s.label}</span>
              <span className="font-display font-semibold text-white">{s.value}</span>
            </div>
            <div className="mt-1.5 h-2 w-full rounded-full bg-white/[0.05]">
              <div className="h-full rounded-full bg-brand-gradient transition-all duration-700" style={{ width: `${Math.max(s.value ? 2 : 0, (s.value / max) * 100)}%` }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const [s, setS] = useState<Stats | null>(null);
  const [top, setTop] = useState<Job[]>([]);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    setErr("");
    try {
      const p = new URLSearchParams({ market: "all", eligibility: "open,visa", status: "new", min_score: "0", limit: "6" });
      const [stats, jobs] = await Promise.all([api<Stats>("/api/stats"), api<{ items: Job[] }>(`/api/jobs?${p}`)]);
      setS(stats);
      setTop(jobs.items);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to load");
    }
  }, []);

  useEffect(() => {
    load();
    api<Profile>("/api/profile").then(setProfile).catch(() => {});
  }, [load]);

  async function run(path: string) {
    setBusy(path);
    setErr("");
    try {
      await api(path, { method: "POST" });
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Task failed");
    } finally {
      setBusy("");
    }
  }

  const j = s?.jobs ?? {}, d = s?.drafts ?? {}, e = s?.eligibility ?? {};
  const total = Object.values(j).reduce((a, b) => a + b, 0);
  const canApply = (e.open || 0) + (e.visa || 0);
  const drafted = Object.values(d).reduce((a, b) => a + b, 0);
  const sent = d.sent || 0;
  const replyRate = sent ? Math.round(((s?.replied || 0) / sent) * 100) : 0;
  const name = profile?.name.split(" ")[0] || "";

  // First-run checklist: shown until each step is done
  const nextSteps = !profile || !s ? [] : [
    !profile.cv_filename && { href: "/settings#cv", icon: IconFile, title: "Upload your CV", text: "We’ll read your skills from it." },
    profile.cv_filename && !splitList(profile.strong_skills).length && { href: "/settings", icon: IconStar, title: "Pick your 4 strongest skills", text: "And the jobs you want. Matching jobs rank higher." },
    !s.config.smtp && { href: "/settings#email", icon: IconMail, title: "Connect your Gmail", text: "So approved emails send themselves on time." },
  ].filter(Boolean) as { href: string; icon: typeof IconFile; title: string; text: string }[];

  return (
    <div className="animate-fade-up">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Overview</p>
          <h1 className="page-title mt-2">
            {greeting()}{name ? `, ${name}` : ""} <span className="inline-block animate-float">👋</span>
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            {s ? <>You have <span className="font-semibold text-white">{canApply}</span> jobs you can apply to and <span className="font-semibold text-white">{d.draft || 0}</span> drafts waiting for review.</> : "Loading your pipeline…"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="btn-ghost" disabled={!!busy} onClick={() => run("/api/tasks/followups")}>
            <IconSparkles /> {busy.includes("followups") ? "Working…" : "Make follow-ups"}
          </button>
          <button className="btn-ghost" disabled={!!busy} onClick={() => run("/api/tasks/send")}>
            <IconSend /> {busy.includes("send") ? "Sending…" : "Send due emails"}
          </button>
          <button className="btn-primary" disabled={!!busy} onClick={() => run("/api/tasks/collect")}>
            <IconRefresh className={`h-4 w-4 ${busy.includes("collect") ? "animate-spin" : ""}`} />
            {busy.includes("collect") ? "Collecting… (about a minute)" : "Collect new jobs"}
          </button>
        </div>
      </div>

      {err && <p className="mt-6 rounded-xl border border-rose-400/30 bg-rose-500/10 p-3 text-sm text-rose-200">{err}</p>}

      {nextSteps.length > 0 && (
        <div className="ring-gradient mt-8 rounded-2xl bg-gradient-to-r from-brand-500/[0.12] via-sea-500/[0.06] to-mint-500/[0.1] p-5">
          <p className="flex items-center gap-2 font-display font-semibold text-white"><IconSparkles className="h-4 w-4 text-brand-300" /> Finish setting up your agent</p>
          <div className="mt-4 grid gap-3 md:grid-cols-3">
            {nextSteps.map((n) => (
              <Link key={n.title} href={n.href} className="group flex items-center gap-3 rounded-xl border border-white/[0.07] bg-ink-900/60 p-3.5 transition hover:border-brand-400/40">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-gradient-diag text-white shadow-glow"><n.icon className="h-4 w-4" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-white">{n.title}</span>
                  <span className="block text-xs text-slate-400">{n.text}</span>
                </span>
                <IconArrowRight className="h-4 w-4 text-slate-500 transition group-hover:translate-x-0.5 group-hover:text-white" />
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* KPIs */}
      <div className="mt-8 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Kpi label="Can apply" value={canApply} sub={`${e.open || 0} open · ${e.visa || 0} with visa`} icon={IconBriefcase} accent="bg-mint-500" />
        <Kpi label="Drafts to review" value={d.draft || 0} sub={`${d.approved || 0} scheduled to send`} icon={IconMail} accent="bg-brand-500" />
        <Kpi label="Emails sent" value={sent} sub={d.failed ? `${d.failed} failed, check Outreach` : `Daily limit ${s?.config.daily_limit ?? "-"}`} icon={IconSend} accent="bg-sea-500" />
        <Kpi label="Replies" value={s?.replied ?? 0} sub={`${replyRate}% reply rate`} icon={IconInbox} accent="bg-amber-500" />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        {/* Top matches */}
        <div className="card p-6 xl:col-span-2">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-semibold text-white">Top matches for you</h2>
              <p className="mt-1 text-sm text-slate-400">New jobs you can apply to, best fit first.</p>
            </div>
            <Link href="/jobs" className="btn-ghost text-xs">View all <IconArrowRight className="h-3.5 w-3.5" /></Link>
          </div>
          <div className="mt-5 divide-y divide-white/[0.05]">
            {top.map((job) => (
              <Link key={job.id} href="/jobs" className="group flex items-center gap-4 rounded-xl px-2 py-3 transition hover:bg-white/[0.03]">
                <CompanyAvatar name={job.company} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-slate-100 group-hover:text-white">{job.title}</p>
                  <p className="mt-0.5 truncate text-xs text-slate-500">
                    {job.company} · {job.location_text || "Location not stated"} · {timeAgo(job.posted_at)}
                  </p>
                </div>
                <div className="hidden sm:block"><EligibilityBadge value={job.eligibility} reason={job.eligibility_reason} /></div>
                <ScorePill score={job.fit_score} size={42} />
              </Link>
            ))}
            {s && !top.length && (
              <div className="py-10 text-center text-sm text-slate-400">
                No new matches yet. Click <span className="font-semibold text-slate-200">Collect new jobs</span> to fetch today’s posts.
              </div>
            )}
            {!s && !err && [0, 1, 2, 3].map((i) => <div key={i} className="my-2 h-14 animate-pulse rounded-xl bg-white/[0.03]" />)}
          </div>
        </div>

        <EligibilityMix e={e} />

        <Funnel
          steps={[
            { label: "Jobs collected", value: total },
            { label: "Can apply", value: canApply },
            { label: "Emails drafted", value: drafted },
            { label: "Emails sent", value: sent },
            { label: "Replies", value: s?.replied || 0 },
          ]}
        />

        {/* Recent runs */}
        <div className="card p-6">
          <h2 className="font-display text-lg font-semibold text-white">Recent activity</h2>
          <p className="mt-1 text-sm text-slate-400">Runs daily on their own via GitHub Actions.</p>
          <ol className="relative mt-5 space-y-4 border-l border-white/[0.08] pl-5">
            {s?.runs.slice(0, 5).map((r, i) => (
              <li key={i} className="relative">
                <span className="absolute -left-[26px] top-1 grid h-3 w-3 place-items-center rounded-full bg-ink-900 ring-2 ring-brand-400" />
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className="font-semibold capitalize text-slate-200">{r.kind}</span>
                  <span className="flex items-center gap-1 text-xs text-slate-500"><IconClock className="h-3 w-3" />{timeAgo(r.started_at)}</span>
                </div>
                <p title={r.summary} className="mt-0.5 line-clamp-2 break-words text-xs text-slate-500">{r.summary ? runSummary(r.summary) : r.finished_at ? "Done" : "Running…"}</p>
              </li>
            ))}
            {s && !s.runs.length && <li className="text-sm text-slate-500">No runs yet.</li>}
          </ol>
        </div>

        {/* Setup */}
        <div className="card p-6">
          <h2 className="font-display text-lg font-semibold text-white">Setup</h2>
          <p className="mt-1 text-sm text-slate-400">What’s switched on for your agent.</p>
          <ul className="mt-5 space-y-2.5">
            {[
              { on: s?.config.ai, label: "AI drafts", off: "Template emails until AI_API_KEY is set" },
              { on: s?.config.smtp, label: "Email sending", off: "Add your Gmail in Settings → Email sending", href: "/settings#email" },
              { on: s?.config.jooble, label: "Jooble (Gulf, Pakistan)", off: "Optional: JOOBLE_API_KEY", optional: true },
            ].map((x) => (
              <li key={x.label} className="flex items-start gap-3 rounded-xl border border-white/[0.05] bg-white/[0.02] px-3 py-2.5">
                <span className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full ${x.on ? "bg-mint-400/15 text-mint-300" : x.optional ? "bg-white/[0.06] text-slate-400" : "bg-amber-400/15 text-amber-300"}`}>
                  {x.on ? <IconCheck className="h-3 w-3" /> : <span className="text-[10px] font-bold">{x.optional ? "–" : "!"}</span>}
                </span>
                <div className="text-sm">
                  <p className="font-medium text-slate-200">{x.label} <span className="text-xs font-normal text-slate-500">{x.on ? "on" : "off"}</span></p>
                  {!x.on && ("href" in x && x.href ? <Link href={x.href} className="text-xs text-brand-300 hover:text-brand-200">{x.off} →</Link> : <p className="text-xs text-slate-500">{x.off}</p>)}
                </div>
              </li>
            ))}
            <li className="flex items-center gap-3 rounded-xl border border-white/[0.05] bg-white/[0.02] px-3 py-2.5 text-sm text-slate-300">
              <span className="grid h-5 w-5 place-items-center rounded-full bg-brand-500/15 text-brand-300"><IconBolt className="h-3 w-3" /></span>
              Daily send limit: <span className="font-semibold text-white">{s?.config.daily_limit ?? "-"}</span>
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}
