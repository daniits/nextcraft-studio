/**
 * The website's built-in DEMO gallery (PIN 123456, "Try Demo Portal").
 * Hearts in the demo are kept in this browser's localStorage only.
 * Real event galleries come from the database — see lib/gallery-client.ts.
 */
import { useSyncExternalStore } from "react";
import { SITE } from "./config";
import type { LiveGallery } from "./gallery-client";

export type StoredFav = { pin: string; index: number; at: string };

/** A gallery opened from the PIN modal: the demo, or a real event (`live`). */
export type GalleryEvent = { pin: string; title: string; place: string; live?: LiveGallery };

export const DEMO_EVENT: GalleryEvent = { pin: SITE.demoPin, title: "Ayesha & Hamza — Walima", place: "Rajanpur" };

const FAVS_KEY = "nk:demo:favs";
const CHANGE = "nk:store";
const EMPTY: never[] = [];
let cache: { raw: string | null; value: StoredFav[] } | null = null;

function read(): StoredFav[] {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(FAVS_KEY);
  } catch {
    /* storage blocked (private mode) */
  }
  if (cache && cache.raw === raw) return cache.value;
  let value: StoredFav[] = EMPTY;
  try {
    const parsed = raw ? JSON.parse(raw) : null;
    if (Array.isArray(parsed)) value = parsed;
  } catch {
    /* corrupted value */
  }
  cache = { raw, value };
  return value;
}

function subscribe(cb: () => void) {
  window.addEventListener("storage", cb);
  window.addEventListener(CHANGE, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(CHANGE, cb);
  };
}

export function useStoredFavs(): StoredFav[] {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}

export function toggleFav(pin: string, index: number) {
  const list = read();
  const exists = list.some((f) => f.pin === pin && f.index === index);
  const next = exists ? list.filter((f) => !(f.pin === pin && f.index === index)) : [{ pin, index, at: new Date().toISOString() }, ...list];
  try {
    window.localStorage.setItem(FAVS_KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new Event(CHANGE));
}
