/**
 * Public QR gallery API client (website + Android app).
 * The app is a static bundle with no server, so it calls the live website's API.
 */
import { SITE } from "./config";
import { isNativeApp } from "./native";

export type LivePhoto = { id: string; fileName: string; isFavorited: boolean; viewUrl: string | null; downloadUrl: string | null };

export type LiveGallery = {
  event: { id: string; clientName: string; eventType: string; eventDate: string; venue: string; autoWatermark: boolean };
  studio: { name: string; slug: string; logoUrl: string | null; whatsappNumber: string | null };
  paymentStatus: "PENDING" | "PAID";
  downloadsLocked: boolean;
  planType: "FREE" | "PRO" | "ENTERPRISE";
  showAds: boolean;
  photoCount: number;
  favoritesCount: number;
  photos: LivePhoto[];
  nextCursor: string | null;
};

export class GalleryError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

const base = () => (isNativeApp() ? SITE.url : "");

async function call<T>(path: string, method: string, body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(base() + path, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  } catch {
    throw new GalleryError(0, "No internet connection. Please try again.");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new GalleryError(res.status, data.error ?? "Something went wrong. Please try again.");
  return data as T;
}

export function verifyPin(pinCode: string, cursor?: string) {
  return call<LiveGallery>("/api/gallery/verify-pin", "POST", { pinCode, ...(cursor ? { cursor } : {}) });
}

export function setFavorite(pinCode: string, photoId: string, isFavorited: boolean) {
  return call<{ photoId: string; isFavorited: boolean }>("/api/gallery/favorite", "PATCH", { pinCode, photoId, isFavorited });
}

export type GallerySync = { version: string; photoCount: number; ids?: string[] };

/** Cheap "has anything changed?" check for an open gallery; `full` also returns every photo id in order. */
export function gallerySync(pinCode: string, full = false) {
  return call<GallerySync>("/api/gallery/sync", "POST", { pinCode, ...(full ? { full: true } : {}) });
}
