"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { CompanyAvatar, EligibilityBadge, ScorePill } from "@/components/Badges";
import { Flag } from "@/components/Flags";
import { IconCheck, IconExternal, IconMail, IconRefresh, IconSparkles, IconStar, IconX } from "@/components/Icons";
import JobFilterPanel, { activeCount, DEFAULTS, type Filters } from "@/components/JobFilters";
import { api, splitList, timeAgo, type Draft, type Facets, type Job, type Profile } from "@/lib/api";

// v2: "Posted" now starts at 5 days, so older saved filters are not reused
const STORE = "canapply-job-filters-v2";

export default function JobsPage() {
  const router = useRouter();
  const [f, setF] = useState<Filters>(DEFAULTS);
  const [restored, setRestored] = useState(false);
  const [data, setData] = useState<{ total: number; items: Job[] }>({ total: 0, items: [] });
  const [facets, setFacets] = useState<Facets | null>(null);
  const [strong, setStrong] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [open, setOpen] = useState<Job | null>(null);
  const [busy, setBusy] = useState<string>("");
  const [err, setErr] = useState("");

  // Remember filters between visits
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE) || "null");
      if (saved) setF({ ...DEFAULTS, ...saved });
    } catch {}
    setRestored(true);
    api<Profile>("/api/profile").then((p) => setStrong(splitList(p.strong_skills).map((s) => s.toLowerCase()))).catch(() => {});
  }, []);
  useEffect(() => {
    if (restored) localStorage.setItem(STORE, JSON.stringify(f));
  }, [f, restored]);

  const params = useMemo(() => {
    const p = new URLSearchParams({ market: f.market, eligibility: f.elig, status: f.status, min_score: String(f.minScore), days: String(f.days), has_email: String(f.hasEmail) });
    if (f.q) p.set("q", f.q);
    return p;
  }, [f]);

  const load = useCallback(async () => {
    setErr("");
    try {
      const [list, fc] = await Promise.all([
        api<{ total: number; items: Job[] }>(`/api/jobs?${params}&sort=${f.sort}&limit=100`),
        api<Facets>(`/api/jobs/facets?${params}`),
      ]);
      setData(list);
      setFacets(fc);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to load");
    } finally {
      setLoaded(true);
    }
  }, [params, f.sort]);

  useEffect(() => {
    if (!restored) return;
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load, restored]);

  const active = activeCount(f);

  async function setJobStatus(job: Job, s: string) {
    await api(`/api/jobs/${job.id}`, { method: "PATCH", body: JSON.stringify({ status: s }) });
    setOpen(null);
    load();
  }

  async function expand(job: Job) {
    if (open?.id === job.id) return setOpen(null);
    setOpen(await api<Job>(`/api/jobs/${job.id}`));
  }

  async function draft(job: Job) {
    setBusy(`draft-${job.id}`);
    try {
      const d = await api<Draft>(`/api/jobs/${job.id}/draft`, { method: "POST" });
      router.push(`/outreach?draft=${d.id}`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Draft failed");
      setBusy("");
    }
  }

  async function aiCheck(job: Job) {
    setBusy(`ai-${job.id}`);
    try {
      const j = await api<Job>(`/api/jobs/${job.id}/ai-check`, { method: "POST" });
      setOpen((o) => (o && o.id === j.id ? { ...o, ...j } : o));
      load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "AI check failed");
    } finally {
      setBusy("");
    }
  }

  async function collect() {
    setBusy("collect");
    try {
      await api("/api/tasks/collect", { method: "POST" });
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Collect failed");
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="animate-fade-up">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Find</p>
          <h1 className="page-title mt-2">Jobs</h1>
          <p className="mt-1 text-sm text-slate-400">
            <span className="font-semibold text-white">{data.total}</span> jobs match your filters, sorted by {f.sort === "fit" ? "fit" : "newest first"}.
          </p>
        </div>
        <button className="btn-primary" onClick={collect} disabled={busy === "collect"}>
          <IconRefresh className={`h-4 w-4 ${busy === "collect" ? "animate-spin" : ""}`} />
          {busy === "collect" ? "Collecting… (about a minute)" : "Collect new jobs"}
        </button>
      </div>

      <JobFilterPanel f={f} setF={setF} facets={facets} total={data.total} />

      {err && <p className="mt-4 rounded-xl border border-rose-400/30 bg-rose-500/10 p-3 text-sm text-rose-200">{err}</p>}

      <div className="mt-6 space-y-3">
        {data.items.map((job) => {
          const isOpen = open?.id === job.id;
          return (
            <div key={job.id} className={`card overflow-hidden transition ${isOpen ? "ring-gradient border-transparent" : "card-hover"}`}>
              <button className="flex w-full items-center gap-4 p-4 text-left" onClick={() => expand(job)}>
                <CompanyAvatar name={job.company} size={44} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2">
                    <span className="font-semibold text-slate-100">{job.title}</span>
                    <span className="text-sm text-slate-400">· {job.company}</span>
                  </div>
                  <div className="mt-1 flex min-w-0 items-center gap-x-1.5 text-xs text-slate-500">
                    {job.markets && splitList(job.markets).map((m) => <Flag key={m} code={m} />)}
                    <span className="min-w-0 truncate">
                      {job.location_text || "Location not stated"} · {job.source} · {timeAgo(job.posted_at)}
                      {job.salary ? ` · ${job.salary}` : ""}
                    </span>
                    {job.contact_email && <span className="inline-flex shrink-0 items-center gap-1 text-mint-300/80"><IconMail className="h-3 w-3" />email</span>}
                  </div>
                  {job.matched_skills && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {splitList(job.matched_skills).slice(0, 7).map((sk) => {
                        const isStrong = strong.includes(sk.toLowerCase());
                        return (
                          <span key={sk} title={isStrong ? "One of your strongest skills" : undefined}
                            className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium ${isStrong ? "bg-mint-400/15 text-mint-200" : "bg-brand-500/10 text-brand-200"}`}>
                            {isStrong && <IconStar className="h-2.5 w-2.5" />}{sk}
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>
                <div className="hidden md:block"><EligibilityBadge value={job.eligibility} reason={job.eligibility_reason} /></div>
                <ScorePill score={job.fit_score} />
              </button>

              {isOpen && open && (
                <div className="border-t border-white/[0.06] bg-ink-950/30 p-5">
                  <div className="md:hidden"><EligibilityBadge value={job.eligibility} /></div>
                  <div className="mt-3 rounded-xl border border-white/[0.06] bg-white/[0.02] p-4 text-sm md:mt-0">
                    <span className="font-semibold text-slate-200">Why this verdict: </span>
                    <span className="text-slate-400">{open.eligibility_reason}</span>
                    {open.contact_email && (
                      <p className="mt-2 text-slate-400">
                        Contact in the post: <span className="text-slate-200">{open.contact_email}</span>
                      </p>
                    )}
                  </div>
                  <pre className="mt-4 max-h-72 overflow-auto whitespace-pre-wrap rounded-xl bg-ink-850/80 p-4 font-sans text-sm leading-relaxed text-slate-300">
                    {open.description}
                  </pre>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button className="btn-primary" onClick={() => draft(job)} disabled={!!busy}>
                      <IconMail /> {busy === `draft-${job.id}` ? "Writing…" : "Write email"}
                    </button>
                    <a className="btn-ghost" href={open.apply_url || open.url} target="_blank" rel="noreferrer">
                      Open post <IconExternal className="h-3.5 w-3.5" />
                    </a>
                    {(open.eligibility === "unclear" || open.eligibility === "restricted") && (
                      <button className="btn-ghost" onClick={() => aiCheck(job)} disabled={!!busy}>
                        <IconSparkles /> {busy === `ai-${job.id}` ? "Asking AI…" : "Ask AI: can I apply?"}
                      </button>
                    )}
                    <button className="btn-ghost" onClick={() => setJobStatus(job, "saved")}><IconStar /> Save</button>
                    <button className="btn-ghost" onClick={() => setJobStatus(job, "applied")}><IconCheck /> Mark applied</button>
                    <button className="btn-danger" onClick={() => setJobStatus(job, "skipped")}><IconX /> Skip</button>
                  </div>
                  <p className="mt-3 text-[11px] text-slate-500">
                    Source: {job.source === "remoteok" ? "Remote OK" : job.source}. Always read the original post before applying.
                  </p>
                </div>
              )}
            </div>
          );
        })}
        {!loaded && !err && [0, 1, 2, 3, 4].map((i) => <div key={i} className="card h-20 animate-pulse" />)}
        {loaded && !data.items.length && !err && (
          <div className="card p-12 text-center">
            <p className="font-display text-lg font-semibold text-white">No jobs match these filters yet</p>
            <p className="mt-1 text-sm text-slate-400">The numbers next to each filter show where the jobs are. Try another option, or collect new jobs.</p>
            {active > 0 && <button className="btn-ghost mt-5" onClick={() => setF(DEFAULTS)}>Reset filters</button>}
          </div>
        )}
      </div>
    </div>
  );
}
