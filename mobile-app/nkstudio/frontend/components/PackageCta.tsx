"use client";

import { IconArrow } from "./Icons";
import type { PackageId } from "@/lib/packages";

export type PrefillDetail = { pkgId: PackageId };
export const PREFILL_EVENT = "nk:prefill-booking";

/** Scrolls to the booking form and tells it which package was chosen. */
export default function PackageCta({ pkgId, featured, label = "Book Now" }: PrefillDetail & { featured?: boolean; label?: string }) {
  return (
    <a
      href="#book"
      className={`btn btn--block ${featured ? "btn--gold" : "btn--outline"}`}
      onClick={() => {
        window.dispatchEvent(new CustomEvent<PrefillDetail>(PREFILL_EVENT, { detail: { pkgId } }));
      }}
    >
      {label} <IconArrow />
    </a>
  );
}
