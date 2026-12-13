"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import PinModal from "./PinModal";
import PortalModal from "./PortalModal";
import { DEMO_EVENT, type GalleryEvent } from "@/lib/demo-store";

type ModalKind = null | "pin" | "portal";

type Ctx = {
  /** Which modal is open right now (null = none). */
  active: ModalKind;
  /** True while a real gallery of a FREE-plan studio is open (ads allowed there). */
  galleryAds: boolean;
  openPin: (prefill?: string) => void;
  openPortal: (event?: GalleryEvent) => void;
  close: () => void;
};

const ModalContext = createContext<Ctx | null>(null);

export function useModals() {
  const ctx = useContext(ModalContext);
  if (!ctx) throw new Error("useModals must be used inside <ModalProvider>");
  return ctx;
}

export default function ModalProvider({ children }: { children: React.ReactNode }) {
  const [modal, setModal] = useState<ModalKind>(null);
  const [prefill, setPrefill] = useState("");
  const [event, setEvent] = useState<GalleryEvent>(DEMO_EVENT);

  const openPin = useCallback((pin = "") => {
    setPrefill(pin);
    setModal("pin");
  }, []);
  const openPortal = useCallback((ev: GalleryEvent = DEMO_EVENT) => {
    setEvent(ev);
    setModal("portal");
  }, []);
  const close = useCallback(() => setModal(null), []);

  // Guests arriving from a scanned event QR land on /?pin=XXXXXX
  useEffect(() => {
    const pin = new URLSearchParams(window.location.search).get("pin");
    if (pin && /^\d{6}$/.test(pin)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time read of the URL on mount
      openPin(pin);
      window.history.replaceState(null, "", window.location.pathname + window.location.hash);
    }
  }, [openPin]);

  const value = useMemo(
    () => ({ active: modal, galleryAds: modal === "portal" && Boolean(event.live?.showAds), openPin, openPortal, close }),
    [modal, event, openPin, openPortal, close],
  );

  return (
    <ModalContext.Provider value={value}>
      {children}
      <PinModal open={modal === "pin"} prefill={prefill} onClose={close} onSuccess={openPortal} />
      <PortalModal open={modal === "portal"} event={event} onClose={close} />
    </ModalContext.Provider>
  );
}
