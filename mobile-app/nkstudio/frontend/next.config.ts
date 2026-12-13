import type { NextConfig } from "next";

/**
 * `npm run build`      -> normal website build (Vercel).
 * `npm run build:app`  -> static export into /out, bundled inside the Android app by Capacitor.
 */
const isAppBuild = process.env.BUILD_TARGET === "app" || process.env.npm_lifecycle_event === "build:app";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  /**
   * Server-only files (admin login proxy + API routes) are named *.server.ts.
   * The website build includes them; the static app build leaves them out (it has no server).
   */
  pageExtensions: isAppBuild ? ["tsx", "ts", "jsx", "js"] : ["tsx", "ts", "jsx", "js", "server.ts"],
  ...(isAppBuild && {
    output: "export",
    // Partial prerendering needs a server; the app is a plain static bundle.
    cacheComponents: false,
    partialPrefetching: false,
    // No image server inside the app — serve the (already optimised) files directly.
    images: { unoptimized: true },
  }),
};

export default nextConfig;
