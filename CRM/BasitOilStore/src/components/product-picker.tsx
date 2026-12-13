"use client";
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { ScanBarcode } from "lucide-react";
import { api, useDebounced } from "@/lib/api-client";
import { cn, formatRs } from "@/lib/utils";
import { isLowStock, isOil, salePricePerUnit, stockDisplay, typeLabel , productLabel } from "@/lib/stock";
import type { Product } from "@/lib/types";
import { Badge } from "./ui/card";

export interface ProductPickerHandle {
  focus: () => void;
  /** a barcode read by the page-wide scanner: exact barcode match only */
  scan: (code: string) => Promise<void>;
}

/**
 * Barcode scanners type the code + Enter: on Enter we first try an exact barcode lookup,
 * otherwise pick the highlighted search result.
 */
export const ProductPicker = forwardRef<
  ProductPickerHandle,
  { onPick: (p: Product) => void; onUnknownBarcode?: (code: string) => void; placeholder?: string; autoFocus?: boolean; className?: string; type?: string }
>(function ProductPicker({ onPick, onUnknownBarcode, placeholder, autoFocus, className, type }, ref) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Product[]>([]);
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const dq = useDebounced(q, 150);


  useEffect(() => {
    let cancelled = false;
    if (!dq.trim()) {
      setResults([]);
      return;
    }
    api<Product[]>(`/api/products?limit=15&q=${encodeURIComponent(dq.trim())}${type ? `&type=${type}` : ""}`).then((r) => {
      if (!cancelled) {
        setResults(r);
        setHi(0);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [dq, type]);

  const pick = (p: Product) => {
    onPick(p);
    setQ("");
    setResults([]);
    setOpen(false);
    input.current?.focus();
  };

  useImperativeHandle(ref, () => ({
    focus: () => input.current?.focus(),
    scan: async (code: string) => {
      const c = code.trim();
      if (!c) return;
      try {
        const { product } = await api<{ product: Product | null }>(`/api/products/lookup?barcode=${encodeURIComponent(c)}`);
        if (product) return pick(product);
      } catch {
        /* fall through */
      }
      onUnknownBarcode?.(c);
    },
  }));

  const onKeyDown = async (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHi((h) => Math.min(h + 1, results.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHi((h) => Math.max(h - 1, 0));
    } else if (e.key === "Escape") {
      setOpen(false);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const code = q.trim();
      if (!code) return;
      const { product } = await api<{ product: Product | null }>(`/api/products/lookup?barcode=${encodeURIComponent(code)}`);
      if (product) return pick(product);
      if (results[hi] && dq === q) return pick(results[hi]);
      // search not settled yet — fetch synchronously
      const r = await api<Product[]>(`/api/products?limit=1&q=${encodeURIComponent(code)}`);
      if (r[0]) return pick(r[0]);
      onUnknownBarcode?.(code);
      setQ("");
    }
  };

  return (
    <div className={cn("relative", className)}>
      <ScanBarcode className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
      <input
        ref={input}
        data-scan-target
        autoFocus={autoFocus}
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={onKeyDown}
        placeholder={placeholder ?? "Scan barcode or search product…"}
        className="h-11 w-full rounded-lg border border-input bg-card pl-10 pr-3 text-base shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      />
      {open && results.length > 0 && (
        <div className="absolute z-40 mt-1 max-h-80 w-full overflow-y-auto rounded-lg border bg-popover shadow-lg">
          {results.map((p, i) => (
            <button
              type="button"
              key={p.id}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(p)}
              onMouseEnter={() => setHi(i)}
              className={cn("flex w-full items-center gap-3 px-3 py-2 text-left text-sm", i === hi && "bg-accent")}
            >
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">
                  {productLabel(p)}
                  {isOil(p) && <span className="text-muted-foreground"> · {p.packSizeLiters}L pack</span>}
                </div>
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Badge variant="secondary">{typeLabel(p)}</Badge>
                  <span className={cn(isLowStock(p) && "font-semibold text-destructive")}>{stockDisplay(p)}</span>
                </div>
              </div>
              <div className="text-right text-sm font-semibold">
                {formatRs(salePricePerUnit(p))}
                <div className="text-[11px] font-normal text-muted-foreground">{isOil(p) ? "per liter" : "each"}</div>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
});
