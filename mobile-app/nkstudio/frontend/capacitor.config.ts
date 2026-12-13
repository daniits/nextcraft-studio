import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  /**
   * Play Store package name. It can NEVER change after the first upload,
   * so pick the final one before publishing.
   */
  appId: "com.nkstudiofilms.app",
  appName: "NK Studio & Films",
  /** Static export produced by `npm run build:app` */
  webDir: "out",
  backgroundColor: "#0A0A0A",
  /** Lets the website (and the admin panel opened from the app) know it's running inside the app. */
  appendUserAgent: "NKStudioApp",
  server: {
    /** The studio admin panel lives on the website; these hosts open inside the app instead of the browser. */
    allowNavigation: ["www.nkstudiorjp.com", "nkstudiorjp.com", "nk-studio-films.vercel.app"],
  },
  android: {
    backgroundColor: "#0A0A0A",
    /** Lets you inspect the app in chrome://inspect while testing (debug builds only). */
    webContentsDebuggingEnabled: true,
  },
};

export default config;
