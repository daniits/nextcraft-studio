"use client";

import { useCallback, useEffect, useState } from "react";
import { IconBriefcase, IconCheck, IconExternal, IconFile, IconMail, IconShield, IconSparkles, IconStar, IconTarget, IconUser } from "@/components/Icons";
import SkillsWizard from "@/components/SkillsWizard";
import { api, splitList, type EmailSettings, type Profile } from "@/lib/api";

type Field = { key: keyof Profile; label: string; hint?: string; area?: boolean };

const SECTIONS: { title: string; desc: string; icon: (p: { className?: string }) => JSX.Element; fields: Field[] }[] = [
  {
    title: "About you",
    desc: "How you introduce yourself in emails.",
    icon: IconUser,
    fields: [
      { key: "name", label: "Name" },
      { key: "headline", label: "One-line intro", hint: "Used in emails: \"I'm …\"" },
      { key: "portfolio_url", label: "Portfolio link" },
    ],
  },
  {
    title: "Matching",
    desc: "Drives the fit score on every job.",
    icon: IconTarget,
    fields: [
      { key: "skills", label: "Skills you want to match", hint: "Comma separated. Drives the fit score.", area: true },
      { key: "exclude_skills", label: "Skip jobs built on", hint: "Comma separated, e.g. php, laravel, java", area: true },
    ],
  },
  {
    title: "What the AI may say",
    desc: "The AI never claims anything that isn't listed here.",
    icon: IconShield,
    fields: [
      { key: "facts", label: "True facts the AI may use", hint: "One per line. The AI never claims anything that isn't here.", area: true },
      { key: "learning", label: "Learning (never claim as experience)", area: true },
    ],
  },
];

function SectionHead({ icon: Icon, title, desc, tone = "brand" }: { icon: (p: { className?: string }) => JSX.Element; title: string; desc: string; tone?: "brand" | "mint" }) {
  return (
    <div>
      <span className={`grid h-10 w-10 place-items-center rounded-xl ${tone === "mint" ? "bg-mint-500/15 text-mint-300" : "bg-brand-500/15 text-brand-300"}`}>
        <Icon className="h-5 w-5" />
      </span>
      <h2 className="mt-3 font-display text-lg font-semibold text-white">{title}</h2>
      <p className="mt-1 text-sm text-slate-400">{desc}</p>
    </div>
  );
}

function EmailSection() {
  const [s, setS] = useState<EmailSettings | null>(null);
  const [user, setUser] = useState("");
  const [fromName, setFromName] = useState("");
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const apply = (e: EmailSettings) => {
    setS(e);
    setUser(e.smtp_user);
    setFromName(e.from_name);
    setPw("");
  };
  useEffect(() => {
    api<EmailSettings>("/api/settings/email").then(apply).catch(() => {});
  }, []);

  async function run(kind: string, fn: () => Promise<void>) {
    setBusy(kind);
    setMsg(null);
    try {
      await fn();
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Something went wrong" });
    } finally {
      setBusy("");
    }
  }

  const save = () =>
    run("save", async () => {
      apply(await api<EmailSettings>("/api/settings/email", { method: "PUT", body: JSON.stringify({ smtp_user: user, smtp_password: pw, from_name: fromName }) }));
      setMsg({ ok: true, text: "Saved. Click “Send test email” to check it works." });
    });
  const test = () =>
    run("test", async () => {
      const r = await api<{ sent_to: string }>("/api/settings/email/test", { method: "POST" });
      setMsg({ ok: true, text: `Test email sent to ${r.sent_to}. Check your inbox.` });
    });
  const remove = () =>
    run("remove", async () => {
      apply(await api<EmailSettings>("/api/settings/email", { method: "DELETE" }));
      setMsg({ ok: true, text: "Removed from the dashboard." });
    });

  const status = !s
    ? null
    : s.needs_password
      ? { cls: "border-amber-400/35 bg-amber-400/10 text-amber-300", text: "Paste the App Password again" }
      : s.source === "dashboard"
        ? { cls: "border-mint-400/35 bg-mint-400/10 text-mint-300", text: "Connected" }
        : s.source === "env"
          ? { cls: "border-sky-400/35 bg-sky-400/10 text-sky-300", text: "Connected (server .env)" }
          : { cls: "border-white/10 bg-white/[0.04] text-slate-400", text: "Not set up" };

  return (
    <section id="email" className="card grid scroll-mt-8 gap-6 p-6 md:grid-cols-[220px_1fr]">
      <div>
        <SectionHead icon={IconMail} title="Email sending" desc="Approved emails go out from your own Gmail, automatically at the time you pick." tone="mint" />
        {status && <span className={`chip mt-4 ${status.cls}`}><span className="h-1.5 w-1.5 rounded-full bg-current" />{status.text}</span>}
      </div>
      <div className="space-y-5">
        <ol className="space-y-2 rounded-2xl border border-white/[0.06] bg-white/[0.02] p-4 text-sm text-slate-400">
          <li><span className="mr-2 font-semibold text-brand-300">1</span>Turn on 2-Step Verification on your Google account.</li>
          <li>
            <span className="mr-2 font-semibold text-brand-300">2</span>Open{" "}
            <a href="https://myaccount.google.com/apppasswords" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-slate-200 underline decoration-white/20 underline-offset-2 hover:decoration-white">
              App Passwords <IconExternal className="h-3 w-3" />
            </a>
            , name it “CanApply” and click Create.
          </li>
          <li><span className="mr-2 font-semibold text-brand-300">3</span>Copy the 16-letter password Google shows and paste it below.</li>
        </ol>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label">Gmail address</label>
            <input className="input" type="email" placeholder="you@gmail.com" value={user} onChange={(e) => setUser(e.target.value)} autoComplete="off" />
          </div>
          <div>
            <label className="label">Sender name</label>
            <input className="input" placeholder="Your name" value={fromName} onChange={(e) => setFromName(e.target.value)} />
          </div>
        </div>
        <div>
          <label className="label">App Password</label>
          <input
            className="input font-mono tracking-wider"
            type="password"
            autoComplete="new-password"
            placeholder={s?.has_password && !s.needs_password ? "Saved. Paste a new one to replace it" : "abcd efgh ijkl mnop"}
            value={pw}
            onChange={(e) => setPw(e.target.value)}
          />
          <p className="mt-1.5 text-xs text-slate-500">Stored encrypted. It is never shown again or sent back to the browser. This is not your normal Gmail password.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="btn-primary" onClick={save} disabled={!!busy || !user || (!pw && !(s?.has_password && s.smtp_user === user))}>
            {busy === "save" ? "Saving…" : "Save"}
          </button>
          <button className="btn-ghost" onClick={test} disabled={!!busy || !s?.configured}>
            <IconMail /> {busy === "test" ? "Sending…" : "Send test email"}
          </button>
          {s?.source === "dashboard" && (
            <button className="btn-danger" onClick={remove} disabled={!!busy}>Remove</button>
          )}
        </div>
        {msg && (
          <p className={`rounded-xl border px-3 py-2 text-sm ${msg.ok ? "border-mint-400/25 bg-mint-400/10 text-mint-200" : "border-rose-400/25 bg-rose-500/10 text-rose-200"}`}>{msg.text}</p>
        )}
        {s && (
          <div className="flex items-start gap-3 rounded-2xl border border-brand-400/20 bg-brand-500/[0.07] p-4 text-sm text-slate-300">
            <IconSparkles className="mt-0.5 h-4 w-4 shrink-0 text-brand-300" />
            <p>
              Once connected, every email you <span className="font-semibold text-white">approve</span> in Outreach goes out by itself at its scheduled time
              {s.auto_send_minutes > 0 ? ` (checked every ${s.auto_send_minutes} minutes)` : ""}, up to {s.daily_limit} a day. Drafts you haven’t approved are never sent.
            </p>
          </div>
        )}
      </div>
    </section>
  );
}

export default function SettingsPage() {
  const [p, setP] = useState<Profile | null>(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [wizard, setWizard] = useState(false);
  useEffect(() => {
    api<Profile>("/api/profile").then(setP);
  }, []);
  const closeWizard = useCallback(() => setWizard(false), []);
  if (!p) return <div className="card h-96 animate-pulse" />;

  async function save() {
    setBusy(true);
    setMsg("");
    try {
      setP(await api<Profile>("/api/profile", { method: "PUT", body: JSON.stringify(p) }));
      setMsg("Saved. Fit scores were recalculated.");
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Save failed");
    } finally {
      setBusy(false);
    }
  }

  async function upload(file: File) {
    const fd = new FormData();
    fd.append("file", file);
    setUploading(true);
    setMsg("");
    try {
      setP(await api<Profile>("/api/profile/cv", { method: "POST", body: fd }));
      setWizard(true); // next: confirm skills, pick the strongest 4, choose target roles
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  const strong = splitList(p.strong_skills);
  const roles = splitList(p.target_roles);

  return (
    <>
      <div className="max-w-4xl animate-fade-up pb-24">
        <p className="eyebrow">Profile</p>
        <h1 className="page-title mt-2">Settings</h1>
        <p className="mt-1 text-sm text-slate-400">Your profile drives the fit score and every email the AI writes.</p>

        <div className="mt-8 space-y-6">
          {/* CV */}
          <section id="cv" className="card grid scroll-mt-8 gap-6 p-6 md:grid-cols-[220px_1fr]">
            <SectionHead icon={IconFile} title="CV" desc="We read your skills from it, and attach it to emails when you tick “Attach CV”." tone="mint" />
            <label className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-white/10 bg-white/[0.02] p-8 text-center transition hover:border-brand-400/40 hover:bg-brand-500/[0.04] ${uploading ? "pointer-events-none opacity-60" : ""}`}>
              <IconFile className="h-8 w-8 text-slate-500" />
              <span className="mt-3 text-sm font-semibold text-slate-200">{uploading ? "Uploading…" : p.cv_filename || "No CV uploaded"}</span>
              <span className="mt-1 text-xs text-slate-500">Click to {p.cv_filename ? "replace" : "upload"} · PDF only · under 5 MB</span>
              <input type="file" accept="application/pdf" className="hidden" onChange={(e) => { if (e.target.files?.[0]) upload(e.target.files[0]); e.target.value = ""; }} />
            </label>
          </section>

          {/* Strengths & goals */}
          <section className="card grid gap-6 p-6 md:grid-cols-[220px_1fr]">
            <SectionHead icon={IconStar} title="Strengths & goals" desc="Your 4 strongest skills and the jobs you want. Both push matching jobs up." />
            <div className="space-y-5">
              <div>
                <p className="label">Strongest skills</p>
                <div className="flex flex-wrap gap-2">
                  {strong.length
                    ? strong.map((s) => <span key={s} className="chip border-mint-400/35 bg-mint-400/10 text-mint-200"><IconStar className="h-3 w-3" />{s}</span>)
                    : <span className="text-sm text-slate-500">Not picked yet.</span>}
                </div>
              </div>
              <div>
                <p className="label">Jobs you want</p>
                <div className="flex flex-wrap gap-2">
                  {roles.length
                    ? roles.map((r) => <span key={r} className="chip chip-on"><IconBriefcase className="h-3 w-3" />{r}</span>)
                    : <span className="text-sm text-slate-500">Not picked yet.</span>}
                </div>
              </div>
              <button className="btn-ghost" onClick={() => setWizard(true)}>
                <IconSparkles /> {p.cv_filename ? "Pick from my CV" : "Pick by hand"}
              </button>
            </div>
          </section>

          {SECTIONS.map((s) => (
            <section key={s.title} className="card grid gap-6 p-6 md:grid-cols-[220px_1fr]">
              <SectionHead icon={s.icon} title={s.title} desc={s.desc} />
              <div className="space-y-5">
                {s.fields.map((f) => (
                  <div key={f.key}>
                    <label className="label">{f.label}</label>
                    {f.area ? (
                      <textarea className="input min-h-[100px] leading-relaxed" value={p[f.key]} onChange={(e) => setP({ ...p, [f.key]: e.target.value })} />
                    ) : (
                      <input className="input" value={p[f.key]} onChange={(e) => setP({ ...p, [f.key]: e.target.value })} />
                    )}
                    {f.hint && <p className="mt-1.5 text-xs text-slate-500">{f.hint}</p>}
                  </div>
                ))}
              </div>
            </section>
          ))}

          <EmailSection />
        </div>
      </div>

      {/* Sticky save bar (kept outside the animated wrapper so "fixed" works) */}
      <div className="fixed bottom-0 left-0 right-0 z-20 border-t border-white/[0.06] bg-ink-950/85 backdrop-blur-xl lg:left-64">
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-3 sm:px-8">
          <button className="btn-primary" disabled={busy} onClick={save}>{busy ? "Saving…" : "Save profile"}</button>
          {msg && <span className="flex items-center gap-1.5 text-sm text-amber-200">{msg.startsWith("Saved") && <IconCheck className="h-4 w-4 text-mint-300" />}{msg}</span>}
        </div>
      </div>

      {wizard && (
        <SkillsWizard
          profile={p}
          onClose={closeWizard}
          onSaved={(np) => {
            setP(np);
            setWizard(false);
            setMsg("Saved. Fit scores were recalculated with your strongest skills.");
          }}
        />
      )}
    </>
  );
}
