"use client";
import { useEffect, useRef, useState } from "react";

/**
 * useState that survives switching to another page (kept in sessionStorage for this app session).
 * Restored after mount, so the server render and first client render still match.
 */
export function useSessionState<T>(key: string, initial: T | (() => T)) {
  const [value, setValue] = useState<T>(initial);
  const loaded = useRef(false);
  // the save effect runs in the same pass as the restore, before the restored value is applied:
  // skip it, otherwise it stores the initial value (and React dev mode's second mount reads that back)
  const skipSave = useRef(false);

  useEffect(() => {
    skipSave.current = true;
    try {
      const raw = sessionStorage.getItem(key);
      if (raw != null) setValue(JSON.parse(raw) as T);
    } catch {
      /* storage unavailable / bad value */
    }
    loaded.current = true;
  }, [key]);

  useEffect(() => {
    if (!loaded.current) return;
    if (skipSave.current) {
      skipSave.current = false;
      return;
    }
    try {
      sessionStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* storage unavailable */
    }
  }, [key, value]);

  return [value, setValue] as const;
}
