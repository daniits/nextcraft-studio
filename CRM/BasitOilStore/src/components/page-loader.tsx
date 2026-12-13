"use client";
import { cn } from "@/lib/utils";

/**
 * Full-page loading state: shop logo with a spinning ring, a short message and a faint page skeleton
 * (instead of a bare "Loading…").
 */
export function PageLoader({ text = "Load ho raha hai…", className }: { text?: string; className?: string }) {
  return (
    <div className={cn("relative min-h-[70vh] p-6", className)}>
      {/* skeleton of a typical page, behind the spinner */}
      <div className="pointer-events-none space-y-5 opacity-60" aria-hidden>
        <div className="space-y-2">
          <div className="h-7 w-64 animate-pulse rounded-lg bg-muted" />
          <div className="h-4 w-96 max-w-full animate-pulse rounded-lg bg-muted/70" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="flex items-center gap-4 rounded-xl border bg-card p-5">
              <div className="h-12 w-12 animate-pulse rounded-2xl bg-muted" />
              <div className="flex-1 space-y-2">
                <div className="h-3 w-24 animate-pulse rounded bg-muted" />
                <div className="h-6 w-32 animate-pulse rounded bg-muted" />
              </div>
            </div>
          ))}
        </div>
        <div className="space-y-3 rounded-xl border bg-card p-5">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="flex items-center gap-4">
              <div className="h-10 w-10 animate-pulse rounded-xl bg-muted" />
              <div className="h-4 flex-1 animate-pulse rounded bg-muted" style={{ maxWidth: `${70 - i * 8}%` }} />
              <div className="h-4 w-20 animate-pulse rounded bg-muted" />
            </div>
          ))}
        </div>
      </div>

      {/* spinner */}
      <div className="absolute inset-0 flex items-center justify-center">
        <div className="flex flex-col items-center gap-4 rounded-3xl border bg-card/95 px-10 py-8 shadow-xl backdrop-blur">
          <div className="relative h-20 w-20">
            <div className="absolute inset-0 rounded-full border-4 border-primary/15" />
            <div className="absolute inset-0 animate-spin rounded-full border-4 border-transparent border-r-amber-500 border-t-primary" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo-mark.png" alt="" className="absolute inset-3 h-14 w-14 object-contain" />
          </div>
          <div className="flex items-center gap-1.5 text-sm font-semibold text-muted-foreground">
            {text}
            <span className="flex gap-0.5">
              {[0, 1, 2].map((i) => (
                <span key={i} className="h-1.5 w-1.5 animate-bounce rounded-full bg-primary" style={{ animationDelay: `${i * 0.15}s` }} />
              ))}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
