"use client";

import { useEffect } from "react";
import { isNativeApp } from "@/lib/native";

/** Registers the offline service worker on the website (not in dev, not inside the Android app). */
export default function PwaRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (isNativeApp() || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch((err) => {
      console.warn("[PWA] service worker registration failed", err);
    });
  }, []);

  return null;
}
