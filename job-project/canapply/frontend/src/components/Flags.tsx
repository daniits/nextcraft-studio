// Small SVG flags. Windows does not draw flag emoji (it shows letters like "PK"), so we draw our own.
const W = 30, H = 20;

const FLAGS: Record<string, JSX.Element> = {
  PK: (
    <>
      <rect width={W} height={H} fill="#01411C" />
      <rect width="7.5" height={H} fill="#fff" />
      <circle cx="19.5" cy="10.5" r="5.4" fill="#fff" />
      <circle cx="21.2" cy="9.2" r="4.6" fill="#01411C" />
      <path d="m23.4 6.1.5 1.5h1.6l-1.3.9.5 1.5-1.3-.9-1.3.9.5-1.5-1.3-.9h1.6z" fill="#fff" />
    </>
  ),
  AE: (
    <>
      <rect width={W} height={H} fill="#fff" />
      <rect width={W} height="6.67" fill="#00843D" />
      <rect y="13.33" width={W} height="6.67" fill="#000" />
      <rect width="8" height={H} fill="#EF3340" />
    </>
  ),
  SA: (
    <>
      <rect width={W} height={H} fill="#006C35" />
      <path d="M8 7.2h14M9 9.4h12" stroke="#fff" strokeWidth="1.3" strokeLinecap="round" strokeDasharray="2 1.2" />
      <path d="M8.5 13.4h12.5l1.5-.8" stroke="#fff" strokeWidth="1.1" fill="none" strokeLinecap="round" />
    </>
  ),
  QA: (
    <>
      <rect width={W} height={H} fill="#8A1538" />
      <path d="M0 0h8l3 1.1-3 1.1 3 1.1-3 1.1 3 1.1-3 1.1 3 1.1-3 1.1 3 1.1-3 1.1 3 1.1-3 1.1 3 1.1-3 1.1 3 1.1-3 1.1 3 1.1-3 1.1H0z" fill="#fff" />
    </>
  ),
  KW: (
    <>
      <rect width={W} height="6.67" fill="#007A3D" />
      <rect y="6.67" width={W} height="6.67" fill="#fff" />
      <rect y="13.33" width={W} height="6.67" fill="#CE1126" />
      <path d="M0 0l8 6.67v6.66L0 20z" fill="#000" />
    </>
  ),
  UK: (
    <>
      <rect width={W} height={H} fill="#012169" />
      <path d="M0 0l30 20M30 0L0 20" stroke="#fff" strokeWidth="4" />
      <path d="M0 0l30 20M30 0L0 20" stroke="#C8102E" strokeWidth="1.4" />
      <path d="M15 0v20M0 10h30" stroke="#fff" strokeWidth="6" />
      <path d="M15 0v20M0 10h30" stroke="#C8102E" strokeWidth="3.4" />
    </>
  ),
  US: (
    <>
      <rect width={W} height={H} fill="#fff" />
      {Array.from({ length: 7 }, (_, i) => (
        <rect key={i} y={(i * 2 * H) / 13} width={W} height={H / 13} fill="#B22234" />
      ))}
      <rect width="13" height={(7 * H) / 13} fill="#3C3B6E" />
      {Array.from({ length: 12 }, (_, i) => (
        <circle key={i} cx={1.6 + (i % 4) * 3.2} cy={1.7 + Math.floor(i / 4) * 3.4} r="0.55" fill="#fff" />
      ))}
    </>
  ),
};

export function Flag({ code, className = "" }: { code: string; className?: string }) {
  if (code === "REMOTE") {
    return (
      <svg viewBox="0 0 24 24" className={`h-3.5 w-3.5 text-sky-300 ${className}`} fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
        <circle cx="12" cy="12" r="9" />
        <path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
      </svg>
    );
  }
  const f = FLAGS[code];
  if (!f) return null;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={`h-3 w-[18px] shrink-0 overflow-hidden rounded-[2px] ring-1 ring-white/15 ${className}`} aria-hidden>
      {f}
    </svg>
  );
}
