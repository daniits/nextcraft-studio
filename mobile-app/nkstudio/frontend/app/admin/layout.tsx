import type { Metadata } from "next";
import "./admin.css";

export const metadata: Metadata = {
  title: "Studio Admin | NK Studio & Films",
  description: "Events, live QR galleries, gear inventory and payments for NK Studio & Films.",
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return children;
}
