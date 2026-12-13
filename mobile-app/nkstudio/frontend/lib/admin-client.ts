"use client";
/**
 * Browser-side data layer for the studio admin: API calls, the dashboard store and photo uploads.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import type { Dashboard } from "./dashboard-types";

export class ApiFailure extends Error {
  constructor(
    public status: number,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

/** JSON fetch against our API. Sends to /admin/login when the session has expired. */
export async function api<T = unknown>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(path, {
    method: init.method ?? (init.body ? "POST" : "GET"),
    headers: init.body ? { "Content-Type": "application/json" } : undefined,
    body: init.body ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && typeof window !== "undefined") {
    window.location.replace(`/admin/login?next=${encodeURIComponent(window.location.pathname)}`);
  }
  if (!res.ok) throw new ApiFailure(res.status, data.error ?? `Request failed (${res.status})`, data.details);
  return data as T;
}

/* ---------------- Dashboard store ---------------- */

/**
 * Loads GET /api/dashboard, refreshes every 30s while the tab is visible (live favourites),
 * and exposes reload() for after edits.
 */
export function useDashboard() {
  const [data, setData] = useState<Dashboard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);

  const reload = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      setData(await api<Dashboard>("/api/dashboard"));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      busy.current = false;
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial load
    void reload();
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") void reload();
    }, 30_000);
    const onFocus = () => void reload();
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearInterval(id);
      window.removeEventListener("focus", onFocus);
    };
  }, [reload]);

  return { data, error, reload, setData };
}

/* ---------------- Uploads (browser → R2 directly) ---------------- */

type Presigned = { fileName: string; key: string; uploadUrl: string; headers: Record<string, string> };

export type UploadProgress = (fileIndex: number, loaded: number, total: number) => void;

function putWithProgress(url: string, file: File, headers: Record<string, string>, onProgress: (loaded: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    for (const [k, v] of Object.entries(headers)) xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = (e) => onProgress(e.loaded);
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`Upload failed (${xhr.status})`)));
    xhr.onerror = () => reject(new Error("Network error while uploading"));
    xhr.send(file);
  });
}

/**
 * Uploads files for one event: presign (batches of 50) → PUT to R2 (4 at a time) → confirm.
 * Returns the number saved and a list of per-file errors.
 */
export async function uploadPhotos(eventId: string, files: File[], onProgress: UploadProgress, onFileDone: (i: number, ok: boolean, err?: string) => void) {
  let saved = 0;
  const errors: string[] = [];

  for (let start = 0; start < files.length; start += 50) {
    const batch = files.slice(start, start + 50);
    const { uploads } = await api<{ uploads: Presigned[] }>("/api/upload/presigned", {
      body: { eventId, files: batch.map((f) => ({ fileName: f.name, contentType: f.type, size: f.size })) },
    });

    const done: { key: string; fileName: string; index: number }[] = [];
    let next = 0;
    const worker = async () => {
      while (next < batch.length) {
        const i = next++;
        const global = start + i;
        try {
          await putWithProgress(uploads[i].uploadUrl, batch[i], uploads[i].headers, (loaded) => onProgress(global, loaded, batch[i].size));
          done.push({ key: uploads[i].key, fileName: batch[i].name, index: global });
        } catch (e) {
          errors.push(`${batch[i].name}: ${(e as Error).message}`);
          onFileDone(global, false, (e as Error).message);
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(4, batch.length) }, worker));

    if (done.length) {
      const res = await api<{ saved: { r2Key: string }[]; skipped: string[]; missing: string[] }>("/api/photos/confirm", {
        body: { eventId, files: done.map(({ key, fileName }) => ({ key, fileName })) },
      });
      const ok = new Set([...res.saved.map((s) => s.r2Key), ...res.skipped]);
      saved += res.saved.length;
      done.forEach((d) => onFileDone(d.index, ok.has(d.key), ok.has(d.key) ? undefined : "Not found after upload"));
    }
  }
  return { saved, errors };
}
