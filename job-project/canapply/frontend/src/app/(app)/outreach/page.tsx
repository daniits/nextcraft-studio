"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { CompanyAvatar } from "@/components/Badges";
import { IconCheck, IconClock, IconFile, IconMail, IconSend, IconX } from "@/components/Icons";
import { api, timeAgo, type Draft } from "@/lib/api";

const TABS = [["draft", "Drafts"], ["approved", "Scheduled"], ["sent", "Sent"], ["failed", "Failed"], ["cancelled", "Cancelled"]] as const;

const parseIso = (iso: string) => new Date(iso.endsWith("Z") || iso.includes("+") ? iso : iso + "Z");

function toLocalInput(iso: string | null) {
  const d = iso ? parseIso(iso) : new Date(Date.now() + 15 * 60000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function Editor({ draft, onChanged }: { draft: Draft; onChanged: (d: Draft | null) => void }) {
  const [d, setD] = useState(draft);
  const [when, setWhen] = useState(toLocalInput(draft.scheduled_at));
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setD(draft);
    setWhen(toLocalInput(draft.scheduled_at));
    setMsg("");
  }, [draft]);
  const locked = d.status === "sent";

  async function save(extra: Partial<Draft> & { scheduled_at?: string } = {}) {
    setBusy(true);
    setMsg("");
    try {
      const out = await api<Draft>(`/api/drafts/${d.id}`, {
        method: "PATCH",
        body: JSON.stringify({ to_email: d.to_email, subject: d.subject, body: d.body, attach_cv: d.attach_cv, ...extra }),
      });
      setD(out);
      onChanged(out);
      return out;
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Save failed");
    } finally {
      setBusy(false);
    }
  }

  async function sendNow() {
    const ok = await save({ status: "approved", scheduled_at: new Date().toISOString() });
    if (!ok) return;
    setBusy(true);
    try {
      const r = await api<{ result: { sent: number }; draft: Draft }>(`/api/drafts/${d.id}/send-now`, { method: "POST" });
      setD(r.draft);
      onChanged(r.draft);
      setMsg(r.draft.status === "sent" ? "Sent ✓" : r.draft.error || "Not sent");
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Send failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card overflow-hidden">
      <div className="flex items-center gap-3 border-b border-white/[0.06] bg-white/[0.02] px-6 py-4">
        <CompanyAvatar name={d.job_company || "Email"} size={36} />
        <div className="min-w-0">
          <p className="truncate font-semibold text-slate-100">{d.job_title || "Email"}</p>
          <p className="truncate text-xs text-slate-500">
            {d.follow_up_of ? "Follow-up · " : ""}
            {d.job_company || "No job linked"}
          </p>
        </div>
        <span className="chip chip-off ml-auto capitalize">{d.status === "approved" ? "scheduled" : d.status}</span>
      </div>
      <div className="p-6">
        <label className="label">To</label>
        <input className="input" placeholder="founder@company.com" value={d.to_email} disabled={locked} onChange={(e) => setD({ ...d, to_email: e.target.value })} />
        <label className="label mt-4">Subject</label>
        <input className="input" value={d.subject} disabled={locked} onChange={(e) => setD({ ...d, subject: e.target.value })} />
        <label className="label mt-4">Email</label>
        <textarea className="input min-h-[280px] leading-relaxed" value={d.body} disabled={locked} onChange={(e) => setD({ ...d, body: e.target.value })} />
        <div className="mt-4 flex flex-wrap items-center gap-3 text-sm">
          <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-white/10 bg-ink-850 px-3 py-2 text-slate-300">
            <input type="checkbox" checked={d.attach_cv} disabled={locked} onChange={(e) => setD({ ...d, attach_cv: e.target.checked })} className="accent-brand-500" />
            <IconFile className="h-4 w-4 text-slate-500" /> Attach CV
          </label>
          {!locked && (
            <label className="flex items-center gap-2 rounded-xl border border-white/10 bg-ink-850 py-1 pl-3 pr-1 text-slate-300">
              <IconClock className="h-4 w-4 text-slate-500" /> Send at
              <input type="datetime-local" className="input w-auto border-0 bg-transparent py-1 focus:ring-0" value={when} onChange={(e) => setWhen(e.target.value)} />
            </label>
          )}
        </div>

        {d.error && <p className="mt-3 rounded-lg border border-rose-400/25 bg-rose-500/10 px-3 py-2 text-sm text-rose-200">{d.error}</p>}
        {msg && <p className="mt-3 text-sm text-amber-200">{msg}</p>}

        {!locked ? (
          <div className="mt-5 flex flex-wrap gap-2">
            <button className="btn-primary" disabled={busy} onClick={() => save({ status: "approved", scheduled_at: new Date(when).toISOString() })}>
              <IconCheck /> Approve &amp; schedule
            </button>
            <button className="btn-ghost" disabled={busy} onClick={sendNow}><IconSend /> Send now</button>
            <button className="btn-ghost" disabled={busy} onClick={() => save({ status: "draft" })}>Save draft</button>
            <button className="btn-danger" disabled={busy} onClick={() => save({ status: "cancelled" })}><IconX /> Cancel</button>
          </div>
        ) : (
          <div className="mt-5 flex flex-wrap items-center gap-3 text-sm text-slate-400">
            Sent {timeAgo(d.sent_at)}.
            <label className="flex items-center gap-2 text-slate-200">
              <input type="checkbox" checked={d.replied} onChange={(e) => save({ replied: e.target.checked })} className="accent-brand-500" />
              They replied
            </label>
          </div>
        )}
        <p className="mt-5 text-[11px] text-slate-500">
          Nothing is sent until you approve it. Approved emails go out by themselves at their time, up to the daily limit (connect Gmail in Settings).
        </p>
      </div>
    </div>
  );
}

function Outreach() {
  const params = useSearchParams();
  const [tab, setTab] = useState<string>("draft");
  const [items, setItems] = useState<Draft[]>([]);
  const [sel, setSel] = useState<Draft | null>(null);

  const load = useCallback(async () => {
    const list = await api<Draft[]>(`/api/drafts?status=${tab}`);
    setItems(list);
    return list;
  }, [tab]);

  useEffect(() => {
    load().then((list) => {
      const want = Number(params.get("draft"));
      if (want) {
        const found = list.find((x) => x.id === want);
        if (found) setSel(found);
      }
    });
  }, [load, params]);

  return (
    <div className="animate-fade-up">
      <p className="eyebrow">Reach out</p>
      <h1 className="page-title mt-2">Outreach</h1>
      <p className="mt-1 text-sm text-slate-400">Read, edit, approve. You decide what goes out and when.</p>
      <div className="mt-6 inline-flex flex-wrap gap-1 rounded-2xl border border-white/[0.07] bg-ink-900/70 p-1">
        {TABS.map(([v, l]) => (
          <button
            key={v}
            onClick={() => { setTab(v); setSel(null); }}
            className={`rounded-xl px-4 py-1.5 text-sm font-semibold transition ${tab === v ? "bg-brand-500/20 text-white shadow-[inset_0_0_0_1px_rgba(130,133,244,0.35)]" : "text-slate-400 hover:text-slate-200"}`}
          >
            {l}
          </button>
        ))}
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-[360px_1fr]">
        <div className="space-y-2">
          {items.map((d) => (
            <button
              key={d.id}
              onClick={() => setSel(d)}
              className={`card flex w-full items-start gap-3 p-4 text-left transition ${sel?.id === d.id ? "ring-gradient border-transparent bg-brand-500/[0.06]" : "card-hover"}`}
            >
              <CompanyAvatar name={d.job_company || "?"} size={34} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold text-slate-100">{d.subject || "(no subject)"}</p>
                <p className="mt-0.5 truncate text-xs text-slate-500">{d.to_email || "no recipient yet"} · {d.job_company}</p>
                {d.status === "approved" && d.scheduled_at && (
                  <p className="mt-1.5 inline-flex items-center gap-1 text-xs text-mint-300"><IconClock className="h-3 w-3" /> {parseIso(d.scheduled_at).toLocaleString()}</p>
                )}
              </div>
            </button>
          ))}
          {!items.length && (
            <div className="card p-8 text-center text-sm text-slate-400">
              <IconMail className="mx-auto mb-3 h-6 w-6 text-slate-600" />
              Nothing here yet. Open a job and click “Write email”.
            </div>
          )}
        </div>
        <div>
          {sel ? (
            <Editor draft={sel} onChanged={() => load()} />
          ) : (
            <div className="card grid min-h-[320px] place-items-center p-10 text-center text-slate-500">
              <div>
                <IconSend className="mx-auto mb-3 h-8 w-8 text-slate-600" />
                Pick an email on the left.
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function OutreachPage() {
  return (
    <Suspense fallback={null}>
      <Outreach />
    </Suspense>
  );
}
