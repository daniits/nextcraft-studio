"use client";

import { useModals } from "./ModalProvider";
import { SITE } from "@/lib/config";

type Props = { className?: string; children: React.ReactNode; demo?: boolean };

/** Opens the Event PIN modal. With `demo`, prefills the demo PIN so visitors see the full flow. */
export function PinButton({ className = "", children, demo = false }: Props) {
  const { openPin } = useModals();
  return (
    <button type="button" className={className} onClick={() => openPin(demo ? SITE.demoPin : "")}>
      {children}
    </button>
  );
}
