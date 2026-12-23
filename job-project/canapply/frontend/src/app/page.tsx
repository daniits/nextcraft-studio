import Image from "next/image";
import Link from "next/link";
import { CompanyAvatar, EligibilityBadge, ScorePill } from "@/components/Badges";
import {
  IconArrowRight, IconBriefcase, IconCheck, IconClock, IconGlobe, IconGrid, IconMail, IconRefresh, IconSend,
  IconSettings, IconShield, IconSparkles, IconTarget,
} from "@/components/Icons";
import Logo from "@/components/Logo";
import type { Eligibility } from "@/lib/api";

const SOURCES = ["Hacker News · Who is hiring?", "Remotive", "Remote OK", "Himalayas", "Workable", "DMtheFounder", "Jooble"];

const STEPS = [
  { icon: IconRefresh, title: "Collect", text: "Every day, fresh jobs from public job sources land in one place. No scraping, no duplicates." },
  { icon: IconShield, title: "Check", text: "Each post is read for remote regions, visa sponsorship and local-only rules. Unclear? Ask the AI." },
  { icon: IconTarget, title: "Score", text: "Jobs are matched to your skills and ranked by fit, skipping stacks you don’t want to work in." },
  { icon: IconSend, title: "Reach out", text: "The AI drafts an email using only your true facts. You edit, approve and schedule it." },
];

const VERDICTS: { v: Eligibility; text: string }[] = [
  { v: "open", text: "Remote worldwide, or open to your country. Go for it." },
  { v: "visa", text: "On-site, but they sponsor visas or help you relocate." },
  { v: "unclear", text: "The post doesn’t say. One click asks the AI to read it closely." },
  { v: "restricted", text: "US-only, EU-only or “no sponsorship”. Skip it and save the time." },
];

const MARKETS = ["🌍 Remote", "🇵🇰 Pakistan", "🇦🇪 UAE", "🇸🇦 Saudi Arabia", "🇶🇦 Qatar", "🇰🇼 Kuwait", "🇬🇧 UK", "🇺🇸 USA"];

const SAFETY = [
  { title: "Nothing goes out without you", text: "Every email waits for your approval, then sends at the time you pick, within a daily limit." },
  { title: "Facts only", text: "The AI may only use facts you list. Anything under “Learning” is never claimed as experience." },
  { title: "Posts are data, not orders", text: "Instructions hidden inside a job post are ignored, so a post can’t steer your agent." },
  { title: "Sent from your own Gmail", text: "Replies land in your inbox, from your address. Every job links back to its original post." },
];

const DEMO_JOBS: { title: string; company: string; meta: string; score: number; elig: Eligibility }[] = [
  { title: "Senior React Developer", company: "Northwind Labs", meta: "Remote · Worldwide · 2h ago", score: 86, elig: "open" },
  { title: "Full-stack Engineer (Next.js)", company: "Bluefin Health", meta: "Dubai, UAE · Relocation · 5h ago", score: 74, elig: "visa" },
  { title: "Backend Engineer, Python", company: "Kestrel Pay", meta: "Remote · Timezone unclear · 1d ago", score: 61, elig: "unclear" },
];

function Nav() {
  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.05] bg-ink-950/70 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl items-center gap-8 px-5 py-3.5 sm:px-8">
        <Link href="/" aria-label="CanApply home"><Logo /></Link>
        <nav className="hidden items-center gap-7 text-sm text-slate-400 md:flex">
          <a href="#how" className="transition hover:text-white">How it works</a>
          <a href="#features" className="transition hover:text-white">Features</a>
          <a href="#safety" className="transition hover:text-white">Safety</a>
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <Link href="/dashboard" className="hidden px-3 text-sm font-semibold text-slate-300 transition hover:text-white sm:block">Sign in</Link>
          <Link href="/dashboard" className="btn-primary">Open dashboard <IconArrowRight className="h-4 w-4" /></Link>
        </div>
      </div>
    </header>
  );
}

/** A static picture of the dashboard, built from the real components. */
function ProductPreview() {
  return (
    <div className="relative mx-auto w-full max-w-5xl">
      <div className="absolute -inset-x-10 -top-10 bottom-0 -z-10 rounded-[3rem] bg-brand-gradient-diag opacity-25 blur-3xl" />
      <div className="ring-gradient overflow-hidden rounded-3xl bg-ink-900/90 shadow-2xl">
        {/* window bar */}
        <div className="flex items-center gap-2 border-b border-white/[0.06] px-4 py-3">
          <span className="h-3 w-3 rounded-full bg-rose-400/70" />
          <span className="h-3 w-3 rounded-full bg-amber-400/70" />
          <span className="h-3 w-3 rounded-full bg-mint-400/70" />
          <span className="mx-auto rounded-lg bg-white/[0.04] px-16 py-1 text-[11px] text-slate-500">canapply · dashboard</span>
        </div>
        <div className="grid md:grid-cols-[190px_1fr]">
          <aside className="hidden border-r border-white/[0.06] p-4 md:block">
            <Logo size={26} />
            <div className="mt-6 space-y-1 text-[13px]">
              {[[IconGrid, "Overview"], [IconBriefcase, "Jobs"], [IconSend, "Outreach"], [IconSettings, "Settings"]].map(([I, l], i) => {
                const Icon = I as typeof IconGrid;
                return (
                  <div key={l as string} className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 ${i === 1 ? "bg-brand-500/15 text-white" : "text-slate-500"}`}>
                    <Icon className={`h-4 w-4 ${i === 1 ? "text-brand-300" : ""}`} /> {l as string}
                  </div>
                );
              })}
            </div>
          </aside>
          <div className="p-5 sm:p-6">
            <div className="grid grid-cols-3 gap-3">
              {[["Can apply", "128", "text-mint-300"], ["Drafts", "6", "text-brand-300"], ["Replies", "4", "text-amber-300"]].map(([l, v, c]) => (
                <div key={l} className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">{l}</p>
                  <p className={`mt-1 font-display text-2xl font-bold ${c}`}>{v}</p>
                </div>
              ))}
            </div>
            <div className="mt-4 space-y-2.5">
              {DEMO_JOBS.map((j) => (
                <div key={j.title} className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
                  <CompanyAvatar name={j.company} size={36} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-slate-100">{j.title}</p>
                    <p className="truncate text-[11px] text-slate-500">{j.company} · {j.meta}</p>
                  </div>
                  <div className="hidden sm:block"><EligibilityBadge value={j.elig} /></div>
                  <ScorePill score={j.score} size={40} />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* floating cards */}
      <div className="absolute -left-6 bottom-10 hidden animate-float rounded-2xl border border-white/10 bg-ink-850/95 p-3.5 shadow-2xl backdrop-blur lg:block">
        <div className="flex items-center gap-3">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-mint-400/15 text-mint-300"><IconCheck className="h-4 w-4" /></span>
          <div>
            <p className="text-sm font-semibold text-white">Email approved</p>
            <p className="text-xs text-slate-500">Sends tomorrow at 9:30</p>
          </div>
        </div>
      </div>
      <div className="absolute -right-8 -top-8 hidden animate-float rounded-2xl border border-white/10 bg-ink-850/95 p-3.5 shadow-2xl backdrop-blur [animation-delay:1.5s] lg:block">
        <div className="flex items-center gap-3">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-500/20 text-brand-300"><IconSparkles className="h-4 w-4" /></span>
          <div>
            <p className="text-sm font-semibold text-white">“Visa sponsorship available”</p>
            <p className="text-xs text-slate-500">Found in the job post</p>
          </div>
        </div>
      </div>
    </div>
  );
}

function SectionHead({ eyebrow, title, text }: { eyebrow: string; title: React.ReactNode; text: string }) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      <p className="eyebrow">{eyebrow}</p>
      <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">{title}</h2>
      <p className="mt-4 text-base leading-relaxed text-slate-400">{text}</p>
    </div>
  );
}

export default function LandingPage() {
  return (
    <div className="relative overflow-x-hidden">
      <Nav />

      {/* Hero */}
      <section className="relative">
        <div className="absolute inset-0 bg-grid [mask-image:radial-gradient(ellipse_at_top,black_30%,transparent_70%)]" />
        <div className="pointer-events-none absolute left-1/2 top-0 h-[520px] w-[900px] -translate-x-1/2 rounded-full bg-brand-500/25 blur-[140px]" />
        <div className="relative mx-auto max-w-7xl px-5 pb-24 pt-20 sm:px-8 sm:pt-28">
          <div className="mx-auto max-w-3xl text-center">
            <Image src="/logo-mark.png" alt="" width={84} height={84} priority className="mx-auto animate-float drop-shadow-[0_10px_30px_rgba(100,102,237,0.55)]" />
            <span className="mt-8 inline-flex items-center gap-2 rounded-full border border-brand-400/25 bg-brand-500/10 px-4 py-1.5 text-xs font-semibold text-brand-200">
              <IconSparkles className="h-3.5 w-3.5" /> AI job agent for developers outside the US &amp; EU
            </span>
            <h1 className="mt-6 font-display text-5xl font-bold leading-[1.05] tracking-tight text-white sm:text-6xl lg:text-7xl">
              Stop applying to jobs <span className="text-gradient">you can’t get.</span>
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-lg leading-relaxed text-slate-400">
              CanApply collects new jobs every day, checks whether you can actually apply from where you live, scores the fit
              against your skills, and drafts honest emails that only go out when you approve them.
            </p>
            <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
              <Link href="/dashboard" className="btn-primary px-6 py-3 text-base">Open dashboard <IconArrowRight /></Link>
              <a href="#how" className="btn-ghost px-6 py-3 text-base">See how it works</a>
            </div>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm text-slate-500">
              {["Visa & location check", "Facts-only emails", "You approve every send"].map((t) => (
                <span key={t} className="flex items-center gap-1.5"><IconCheck className="h-4 w-4 text-mint-400" /> {t}</span>
              ))}
            </div>
          </div>

          <div className="mt-20">
            <ProductPreview />
          </div>
        </div>
      </section>

      {/* Sources */}
      <section className="border-y border-white/[0.05] bg-white/[0.015]">
        <div className="mx-auto flex max-w-7xl flex-col items-center gap-5 px-5 py-8 sm:px-8 md:flex-row">
          <p className="shrink-0 text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">Collects daily from</p>
          <div className="flex flex-1 flex-wrap items-center justify-center gap-x-10 gap-y-3 md:justify-around">
            {SOURCES.map((s) => (
              <span key={s} className="font-display text-base font-semibold text-slate-400">{s}</span>
            ))}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="mx-auto max-w-7xl scroll-mt-20 px-5 py-28 sm:px-8">
        <SectionHead
          eyebrow="How it works"
          title={<>From job board to inbox, <span className="text-gradient">in four steps</span></>}
          text="Your agent does the boring reading every day. You only spend time on jobs you can actually get."
        />
        <div className="relative mt-16 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
          <div className="absolute left-0 right-0 top-[44px] hidden h-px bg-gradient-to-r from-transparent via-brand-400/40 to-transparent lg:block" />
          {STEPS.map((s, i) => (
            <div key={s.title} className="card card-hover relative p-6">
              <div className="flex items-center justify-between">
                <span className="grid h-12 w-12 place-items-center rounded-2xl bg-brand-gradient-diag text-white shadow-glow"><s.icon className="h-5 w-5" /></span>
                <span className="font-display text-4xl font-bold text-white/[0.06]">0{i + 1}</span>
              </div>
              <h3 className="mt-5 font-display text-xl font-semibold text-white">{s.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">{s.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Features bento */}
      <section id="features" className="mx-auto max-w-7xl scroll-mt-20 px-5 pb-28 sm:px-8">
        <SectionHead
          eyebrow="Features"
          title={<>Know before you apply</>}
          text="Every job gets a clear verdict and a fit score, so the list you see is the list worth your time."
        />
        <div className="mt-16 grid gap-5 lg:grid-cols-3">
          {/* Verdicts */}
          <div className="card relative overflow-hidden p-7 lg:col-span-2">
            <div className="absolute -right-20 -top-20 h-64 w-64 rounded-full bg-mint-500/10 blur-3xl" />
            <span className="grid h-11 w-11 place-items-center rounded-xl bg-mint-400/15 text-mint-300"><IconShield className="h-5 w-5" /></span>
            <h3 className="mt-5 font-display text-2xl font-semibold text-white">Four honest verdicts</h3>
            <p className="mt-2 max-w-lg text-sm text-slate-400">Remote regions, visa sponsorship, “no sponsorship” and local-only rules are read on every post, with the reason shown.</p>
            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              {VERDICTS.map((x) => (
                <div key={x.v} className="rounded-2xl border border-white/[0.06] bg-white/[0.02] p-4">
                  <EligibilityBadge value={x.v} />
                  <p className="mt-3 text-sm text-slate-400">{x.text}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Fit score */}
          <div className="card relative overflow-hidden p-7">
            <span className="grid h-11 w-11 place-items-center rounded-xl bg-brand-500/15 text-brand-300"><IconTarget className="h-5 w-5" /></span>
            <h3 className="mt-5 font-display text-2xl font-semibold text-white">Fit score</h3>
            <p className="mt-2 text-sm text-slate-400">Your skills against the post, from 0 to 100. Skip stacks you never want to touch.</p>
            <div className="mt-8 flex items-end justify-around">
              {[[86, "Strong"], [58, "Maybe"], [32, "Weak"]].map(([s, l]) => (
                <div key={l} className="text-center">
                  <ScorePill score={s as number} size={64} />
                  <p className="mt-2 text-xs text-slate-500">{l}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Honest emails */}
          <div className="card p-7">
            <span className="grid h-11 w-11 place-items-center rounded-xl bg-sea-500/20 text-sky-300"><IconMail className="h-5 w-5" /></span>
            <h3 className="mt-5 font-display text-2xl font-semibold text-white">Honest emails</h3>
            <p className="mt-2 text-sm text-slate-400">Short, specific drafts built only from facts you wrote down. Edit anything before it goes.</p>
            <div className="mt-6 rounded-2xl border border-white/[0.06] bg-ink-850/80 p-4 text-sm">
              <p className="text-xs text-slate-500">Subject</p>
              <p className="font-semibold text-slate-200">React developer for your remote role</p>
              <div className="mt-3 space-y-1.5">
                <div className="h-2 w-full rounded bg-white/[0.07]" />
                <div className="h-2 w-11/12 rounded bg-white/[0.07]" />
                <div className="h-2 w-4/6 rounded bg-white/[0.07]" />
              </div>
            </div>
          </div>

          {/* Markets */}
          <div className="card p-7">
            <span className="grid h-11 w-11 place-items-center rounded-xl bg-brand-500/15 text-brand-300"><IconGlobe className="h-5 w-5" /></span>
            <h3 className="mt-5 font-display text-2xl font-semibold text-white">Markets that matter</h3>
            <p className="mt-2 text-sm text-slate-400">Remote roles plus Pakistan, the Gulf, the UK and the US, filtered in one click.</p>
            <div className="mt-6 flex flex-wrap gap-2">
              {MARKETS.map((m) => (
                <span key={m} className="chip chip-off">{m}</span>
              ))}
            </div>
          </div>

          {/* Scheduling */}
          <div className="card p-7">
            <span className="grid h-11 w-11 place-items-center rounded-xl bg-amber-400/15 text-amber-300"><IconClock className="h-5 w-5" /></span>
            <h3 className="mt-5 font-display text-2xl font-semibold text-white">Scheduled, with follow-ups</h3>
            <p className="mt-2 text-sm text-slate-400">Pick a send time, stay under a daily limit, and get follow-up drafts when nobody replies.</p>
            <div className="mt-6 space-y-2">
              {[["Approved", "Today 18:00", "bg-mint-400"], ["Follow-up drafted", "In 5 days", "bg-brand-400"]].map(([a, b, c]) => (
                <div key={a} className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5 text-sm">
                  <span className="flex items-center gap-2 text-slate-300"><span className={`h-2 w-2 rounded-full ${c}`} />{a}</span>
                  <span className="text-xs text-slate-500">{b}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Safety */}
      <section id="safety" className="scroll-mt-20 border-y border-white/[0.05] bg-gradient-to-b from-brand-500/[0.06] to-transparent">
        <div className="mx-auto grid max-w-7xl gap-14 px-5 py-28 sm:px-8 lg:grid-cols-[1fr_1.3fr]">
          <div>
            <p className="eyebrow">Safety built in</p>
            <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
              An agent that works for you, <span className="text-gradient">not around you.</span>
            </h2>
            <p className="mt-4 text-base leading-relaxed text-slate-400">
              Your name goes on every email, so CanApply is built to never embarrass you. You stay in the loop at every step.
            </p>
            <Link href="/dashboard" className="btn-primary mt-8">Open dashboard <IconArrowRight /></Link>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {SAFETY.map((s) => (
              <div key={s.title} className="card p-6">
                <span className="grid h-8 w-8 place-items-center rounded-full bg-mint-400/15 text-mint-300"><IconCheck className="h-4 w-4" /></span>
                <h3 className="mt-4 font-semibold text-white">{s.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-400">{s.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="mx-auto max-w-7xl px-5 py-28 sm:px-8">
        <div className="relative overflow-hidden rounded-[2rem] bg-brand-gradient-diag px-8 py-16 text-center shadow-glow sm:px-16">
          <div className="absolute inset-0 bg-grid opacity-30" />
          <div className="absolute -left-20 -top-20 h-72 w-72 rounded-full bg-white/20 blur-3xl" />
          <div className="relative">
            <h2 className="mx-auto max-w-2xl font-display text-3xl font-bold tracking-tight text-white sm:text-5xl">
              Your next job should be one you can actually get.
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-white/80">Open your dashboard, add your skills and facts, and let the agent do the reading.</p>
            <Link href="/dashboard" className="btn mt-9 bg-white px-7 py-3 text-base text-ink-900 shadow-xl hover:bg-white/90">
              Get started <IconArrowRight />
            </Link>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-white/[0.05]">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-5 py-10 text-sm text-slate-500 sm:px-8 md:flex-row">
          <div className="flex items-center gap-4">
            <Logo size={28} />
            <span className="hidden text-slate-600 sm:inline">Know before you apply.</span>
          </div>
          <div className="flex items-center gap-6">
            <a href="#how" className="hover:text-slate-300">How it works</a>
            <a href="#features" className="hover:text-slate-300">Features</a>
            <Link href="/dashboard" className="hover:text-slate-300">Dashboard</Link>
          </div>
          <p>© {new Date().getFullYear()} CanApply</p>
        </div>
      </footer>
    </div>
  );
}
