import type { Eligibility } from "@/lib/api";

const ELIG: Record<Eligibility, { label: string; short: string; cls: string; dot: string; bar: string }> = {
  open: { label: "Can apply", short: "Can apply", cls: "border-mint-400/35 bg-mint-400/10 text-mint-300", dot: "bg-mint-400", bar: "#2DD4A4" },
  visa: { label: "Visa / relocation", short: "Visa", cls: "border-sky-400/35 bg-sky-400/10 text-sky-300", dot: "bg-sky-400", bar: "#38BDF8" },
  unclear: { label: "Unclear", short: "Unclear", cls: "border-amber-400/35 bg-amber-400/10 text-amber-300", dot: "bg-amber-400", bar: "#FBBF24" },
  restricted: { label: "Restricted", short: "Restricted", cls: "border-rose-400/35 bg-rose-400/10 text-rose-300", dot: "bg-rose-400", bar: "#FB7185" },
};

export function EligibilityBadge({ value, reason }: { value: Eligibility; reason?: string }) {
  const e = ELIG[value] ?? ELIG.unclear;
  return (
    <span title={reason} className={`chip whitespace-nowrap ${e.cls}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${e.dot}`} />
      {e.label}
    </span>
  );
}

export const ELIGIBILITY_LABELS = ELIG;

/** Fit score as a small ring: teal for strong fit, amber for maybe, grey for weak. */
export function ScorePill({ score, size = 46 }: { score: number; size?: number }) {
  const color = score >= 70 ? "#2DD4A4" : score >= 45 ? "#FBBF24" : "#64748B";
  const r = 18;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, score)) / 100;
  return (
    <span className="relative grid shrink-0 place-items-center" style={{ width: size, height: size }} title={`Fit score ${score}/100`}>
      <svg viewBox="0 0 44 44" className="absolute inset-0 -rotate-90">
        <circle cx="22" cy="22" r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="4" />
        <circle cx="22" cy="22" r={r} fill="none" stroke={color} strokeWidth="4" strokeLinecap="round" strokeDasharray={`${c * pct} ${c}`} />
      </svg>
      <span className="font-display text-sm font-bold text-white">{score}</span>
    </span>
  );
}

/** A coloured initial tile standing in for a company logo. */
export function CompanyAvatar({ name, size = 40 }: { name: string; size?: number }) {
  const hues = ["#6466ED", "#448CBE", "#1DB495", "#8B5CF6", "#0EA5E9", "#14B8A6"];
  const h = hues[[...(name || "?")].reduce((a, ch) => a + ch.charCodeAt(0), 0) % hues.length];
  return (
    <span
      className="grid shrink-0 place-items-center rounded-xl font-display font-bold text-white"
      style={{ width: size, height: size, background: `linear-gradient(135deg, ${h}, ${h}99)`, fontSize: size * 0.42 }}
    >
      {(name || "?").trim().charAt(0).toUpperCase()}
    </span>
  );
}
