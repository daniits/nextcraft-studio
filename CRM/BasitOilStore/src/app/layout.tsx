import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Basit Oil Store",
  description: "POS, Inventory & CRM for Basit Oil Store",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // suppressHydrationWarning: browser extensions inject attributes into <html>/<body>
    // (Grammarly, password managers, etc.), which otherwise shows a dev-only hydration warning.
    <html lang="en" suppressHydrationWarning>
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
