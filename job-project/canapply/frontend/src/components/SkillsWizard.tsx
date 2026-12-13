"use client";

import { useEffect, useState } from "react";
import { IconArrowRight, IconBriefcase, IconCheck, IconSparkles, IconStar, IconTarget, IconX } from "@/components/Icons";
import { api, splitList, type CvAnalysis, type Profile } from "@/lib/api";

const MAX_STRONG = 4;
const MAX_ROLES = 3;

const STEPS = [
  { title: "Skills in your CV", icon: IconSparkles },
  { title: "Your 4 strongest", icon: IconStar },
  { title: "Jobs you want", icon: IconBriefcase },
];

function Toggle({ on, onClick, children, disabled }: { on: boolean; onClick: () => void; children: React.ReactNode; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`chip py-1.5 text-[13px] ${on ? "chip-on" : "chip-off"} disabled:cursor-not-allowed disabled:opacity-40`}
    >
      {on && <IconCheck className="h-3 w-3" />}
      {children}
    </button>
  );
}

function AddInput({ placeholder, onAdd }: { placeholder: string; onAdd: (v: string) => void }) {
  const [v, setV] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (v.trim()) onAdd(v.trim());
        setV("");
      }}
      className="flex gap-2"
    >
      <input className="input" placeholder={placeholder} value={v} onChange={(e) => setV(e.target.value)} />
      <button className="btn-ghost shrink-0" disabled={!v.trim()}>Add</button>
    </form>
  );
}

/** After a CV upload: confirm the skills found, pick the 4 strongest, and say which jobs you want. */
export default function SkillsWizard({ profile, onClose, onSaved }: { profile: Profile; onClose: () => void; onSaved: (p: Profile) => void }) {
  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(true);
  const [note, setNote] = useState("");
  const [source, setSource] = useState<CvAnalysis["source"] | "">("");
  const [found, setFound] = useState<string[]>([]);
  const [skills, setSkills] = useState<string[]>([]); // all options shown in step 1
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [strong, setStrong] = useState<string[]>(splitList(profile.strong_skills).map((s) => s.toLowerCase()));
  const [roleOptions, setRoleOptions] = useState<string[]>([]);
  const [suggested, setSuggested] = useState<string[]>([]);
  const [roles, setRoles] = useState<string[]>(splitList(profile.target_roles));
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    const current = splitList(profile.skills).map((s) => s.toLowerCase());
    api<CvAnalysis>("/api/profile/cv/analyze", { method: "POST" })
      .then((a) => {
        const fromCv = a.skills.map((s) => s.toLowerCase());
        setFound(fromCv);
        setSource(a.source);
        const all = [...new Set([...fromCv, ...current])];
        setSkills(all);
        setPicked(new Set(fromCv.length ? [...fromCv, ...current] : current));
        setSuggested(a.roles);
        setRoleOptions([...new Set([...a.roles, ...a.all_roles, ...splitList(profile.target_roles)])]);
        if (!splitList(profile.target_roles).length) setRoles(a.roles.slice(0, 2));
      })
      .catch((e) => {
        setNote(e instanceof Error ? e.message : "Could not read the CV");
        setSkills(current);
        setPicked(new Set(current));
        setRoleOptions(["Frontend Developer", "Full-stack Developer", "Backend Developer", "Software Engineer", "AI Engineer", "Mobile Developer", ...splitList(profile.target_roles)]);
      })
      .finally(() => setLoading(false));
    // Runs once when the wizard opens; the profile it was opened with is the starting point.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);

  const pickedList = skills.filter((s) => picked.has(s));
  const togglePick = (s: string) => {
    if (picked.has(s)) {
      setPicked((o) => { const n = new Set(o); n.delete(s); return n; });
      setStrong((st) => st.filter((x) => x !== s));
    } else setPicked((o) => new Set(o).add(s));
  };
  const toggleStrong = (s: string) => setStrong((o) => (o.includes(s) ? o.filter((x) => x !== s) : o.length < MAX_STRONG ? [...o, s] : o));
  const toggleRole = (r: string) => setRoles((o) => (o.includes(r) ? o.filter((x) => x !== r) : o.length < MAX_ROLES ? [...o, r] : o));

  async function save() {
    setSaving(true);
    setErr("");
    try {
      const ordered = [...strong, ...pickedList.filter((s) => !strong.includes(s))];
      const out = await api<Profile>("/api/profile", {
        method: "PUT",
        body: JSON.stringify({ ...profile, skills: ordered.join(", "), strong_skills: strong.join(", "), target_roles: roles.join(", ") }),
      });
      onSaved(out);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Save failed");
      setSaving(false);
    }
  }

  const canNext = step === 0 ? pickedList.length > 0 : step === 1 ? strong.length > 0 : roles.length > 0;

  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-4" role="dialog" aria-modal="true" aria-labelledby="wizard-title">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <div className="ring-gradient relative flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl bg-ink-900 shadow-2xl">
        {/* header */}
        <div className="border-b border-white/[0.06] px-6 pb-5 pt-6 sm:px-8">
          <button onClick={onClose} className="absolute right-4 top-4 rounded-lg p-2 text-slate-500 hover:bg-white/[0.05] hover:text-slate-200" aria-label="Close">
            <IconX className="h-4 w-4" />
          </button>
          <p className="eyebrow">Step {step + 1} of 3</p>
          <h2 id="wizard-title" className="mt-2 font-display text-2xl font-bold text-white">{STEPS[step].title}</h2>
          <div className="mt-4 grid grid-cols-3 gap-2">
            {STEPS.map((s, i) => (
              <div key={s.title} className={`h-1.5 rounded-full transition-all ${i <= step ? "bg-brand-gradient" : "bg-white/[0.07]"}`} />
            ))}
          </div>
        </div>

        {/* body */}
        <div className="flex-1 overflow-y-auto px-6 py-6 sm:px-8">
          {loading ? (
            <div className="flex flex-col items-center py-12 text-center">
              <span className="grid h-14 w-14 animate-pulse place-items-center rounded-2xl bg-brand-gradient-diag shadow-glow">
                <IconSparkles className="h-6 w-6 text-white" />
              </span>
              <p className="mt-4 font-semibold text-white">Reading your CV…</p>
              <p className="mt-1 text-sm text-slate-400">Finding the skills and roles that fit you.</p>
            </div>
          ) : step === 0 ? (
            <>
              <p className="text-sm text-slate-400">
                {found.length
                  ? <>We found <span className="font-semibold text-white">{found.length} skills</span> in your CV{source === "ai" ? " (read by AI)" : ""}. Untick anything you don’t want jobs for, or add what’s missing.</>
                  : "Tick the skills you want jobs for."}
              </p>
              {note && <p className="mt-3 rounded-xl border border-amber-400/25 bg-amber-400/10 px-3 py-2 text-sm text-amber-200">{note}</p>}
              <div className="mt-5 flex flex-wrap gap-2">
                {skills.map((s) => (
                  <Toggle key={s} on={picked.has(s)} onClick={() => togglePick(s)}>
                    {s}
                    {found.length > 0 && !found.includes(s) && <span className="text-[10px] font-normal text-slate-500">profile</span>}
                  </Toggle>
                ))}
              </div>
              <div className="mt-5">
                <AddInput
                  placeholder="Add a skill, e.g. graphql"
                  onAdd={(v) => {
                    const s = v.toLowerCase();
                    setSkills((o) => (o.includes(s) ? o : [...o, s]));
                    setPicked((o) => new Set(o).add(s));
                  }}
                />
              </div>
            </>
          ) : step === 1 ? (
            <>
              <p className="text-sm text-slate-400">
                Which <span className="font-semibold text-white">4 skills</span> are you strongest in? Jobs that ask for them rank higher, and they’re listed first in your profile.
              </p>
              <div className="mt-5 grid grid-cols-4 gap-2">
                {Array.from({ length: MAX_STRONG }, (_, i) => (
                  <div key={i} className={`flex h-12 items-center justify-center gap-1.5 rounded-xl border text-sm font-semibold ${strong[i] ? "border-mint-400/40 bg-mint-400/10 text-mint-200" : "border-dashed border-white/10 text-slate-600"}`}>
                    {strong[i] ? <><IconStar className="h-3.5 w-3.5" />{strong[i]}</> : i + 1}
                  </div>
                ))}
              </div>
              <div className="mt-5 flex flex-wrap gap-2">
                {pickedList.map((s) => (
                  <Toggle key={s} on={strong.includes(s)} onClick={() => toggleStrong(s)} disabled={!strong.includes(s) && strong.length >= MAX_STRONG}>
                    {s}
                  </Toggle>
                ))}
              </div>
              <p className="mt-4 text-xs text-slate-500">{strong.length}/{MAX_STRONG} picked{strong.length >= MAX_STRONG ? ". Untick one to change it." : "."}</p>
            </>
          ) : (
            <>
              <p className="text-sm text-slate-400">
                What kind of job do you want? Pick up to {MAX_ROLES}. Job titles that match get a bonus in the fit score.
              </p>
              <div className="mt-5 flex flex-wrap gap-2">
                {roleOptions.map((r) => (
                  <Toggle key={r} on={roles.includes(r)} onClick={() => toggleRole(r)} disabled={!roles.includes(r) && roles.length >= MAX_ROLES}>
                    {r}
                    {suggested.includes(r) && <span className="rounded bg-mint-400/15 px-1 text-[10px] font-semibold text-mint-300">fits your CV</span>}
                  </Toggle>
                ))}
              </div>
              <div className="mt-5">
                <AddInput
                  placeholder="Another role, e.g. Shopify Developer"
                  onAdd={(r) => {
                    setRoleOptions((o) => (o.includes(r) ? o : [...o, r]));
                    setRoles((o) => (o.includes(r) || o.length >= MAX_ROLES ? o : [...o, r]));
                  }}
                />
              </div>
              <div className="mt-6 rounded-2xl border border-white/[0.06] bg-white/[0.02] p-4 text-sm">
                <p className="flex items-center gap-2 font-semibold text-white"><IconTarget className="h-4 w-4 text-brand-300" /> Your summary</p>
                <p className="mt-2 text-slate-400">Strongest: <span className="text-slate-200">{strong.join(", ")}</span></p>
                <p className="mt-1 text-slate-400">Looking for: <span className="text-slate-200">{roles.join(", ") || "-"}</span></p>
                <p className="mt-1 text-slate-400">{pickedList.length} skills in total. Every job’s fit score is recalculated when you save.</p>
              </div>
            </>
          )}
          {err && <p className="mt-4 rounded-xl border border-rose-400/25 bg-rose-500/10 px-3 py-2 text-sm text-rose-200">{err}</p>}
        </div>

        {/* footer */}
        <div className="flex items-center justify-between gap-3 border-t border-white/[0.06] bg-ink-950/40 px-6 py-4 sm:px-8">
          <button className="btn-ghost" onClick={() => (step ? setStep(step - 1) : onClose())}>{step ? "Back" : "Later"}</button>
          {step < 2 ? (
            <button className="btn-primary" disabled={loading || !canNext} onClick={() => setStep(step + 1)}>
              Next <IconArrowRight className="h-4 w-4" />
            </button>
          ) : (
            <button className="btn-primary" disabled={saving || !canNext} onClick={save}>
              {saving ? "Saving…" : <><IconCheck /> Save and rescore jobs</>}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
