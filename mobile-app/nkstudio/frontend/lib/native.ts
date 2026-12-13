import { Capacitor } from "@capacitor/core";

/**
 * True when a page of the live website is shown inside the NK Studio app (e.g. the admin panel opened
 * from the app's menu) — the app adds "NKStudioApp" to its user agent.
 */
export function isInsideNkApp() {
  return typeof navigator !== "undefined" && navigator.userAgent.includes("NKStudioApp");
}

/** True when the website runs as the installed home-screen app (PWA), not in a browser tab. */
export function isInstalledWebApp() {
  return typeof window !== "undefined" && (window.matchMedia?.("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true);
}

/** Studio-only things (like the admin link) show in the Android app and the installed home-screen app — never in a browser tab. */
export function isStudioApp() {
  return isNativeApp() || isInstalledWebApp();
}

/** The app's own (bundled) home page, for "Back to app" from website pages opened inside the app. */
export const APP_HOME_URL = "https://localhost/";

/** True inside the Android/iOS app built with Capacitor, false on the website. */
export function isNativeApp() {
  return typeof window !== "undefined" && Capacitor.isNativePlatform();
}

/**
 * Opens an external link (WhatsApp, Instagram…).
 * In the app, navigating to an external URL hands it to Android, which opens WhatsApp directly.
 */
export function openExternal(url: string) {
  if (isNativeApp()) {
    window.location.href = url;
  } else {
    window.open(url, "_blank", "noopener,noreferrer");
  }
}
