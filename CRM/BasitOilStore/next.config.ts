import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Self-contained server bundle that Electron launches in production.
  output: "standalone",
  // Node-only packages that must not be bundled by webpack.
  serverExternalPackages: ["@whiskeysockets/baileys", "pino", "qrcode", "jspdf"],
  // Make sure the Prisma query engine for Windows ends up in the standalone folder.
  outputFileTracingIncludes: {
    "/**": ["./node_modules/.prisma/client/**/*", "./node_modules/@prisma/client/**/*"],
  },
  eslint: { ignoreDuringBuilds: true },
  devIndicators: false,
};

export default nextConfig;
