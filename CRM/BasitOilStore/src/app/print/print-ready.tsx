"use client";
import { useEffect } from "react";

/** Signals Electron / iframe printer that the page is fully rendered. */
export function PrintReady() {
  useEffect(() => {
    // wait one frame so layout is final before height is measured
    requestAnimationFrame(() => {
      window.__PRINT_READY = true;
    });
  }, []);
  return null;
}
