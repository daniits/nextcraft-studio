import Image from "next/image";

/** The logo mark (C + paper plane) with the wordmark set in text, so it reads on dark backgrounds. */
export default function Logo({ size = 34, className = "", wordmark = true }: { size?: number; className?: string; wordmark?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <Image src="/logo-mark.png" alt={wordmark ? "" : "CanApply"} width={size} height={size} priority className="shrink-0 drop-shadow-[0_4px_14px_rgba(100,102,237,0.45)]" />
      {wordmark && (
        <span className="font-display font-semibold tracking-tight text-white" style={{ fontSize: size * 0.62 }}>
          Can<span className="text-gradient">Apply</span>
        </span>
      )}
    </span>
  );
}
