import type { Metadata, Viewport } from "next";
import { Cinzel, Poppins } from "next/font/google";
import { SITE } from "@/lib/config";
import "./globals.css";

const cinzel = Cinzel({
  variable: "--font-cinzel",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
});

const poppins = Poppins({
  variable: "--font-poppins",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600"],
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  applicationName: "NK Studio",
  appleWebApp: { capable: true, title: "NK Studio", statusBarStyle: "black-translucent" },
  formatDetection: { telephone: false },
  title: "NK Studio & Films | Wedding Photography & Cinematography in Rajanpur",
  description:
    "Luxury wedding photography, 4K cinematography, bridal portraits, drone coverage and instant QR photo delivery in Rajanpur, Pakistan & beyond.",
  keywords: [
    "Rajanpur photographer",
    "wedding photography Pakistan",
    "wedding cinematography",
    "bridal shoot",
    "drone coverage",
    "NK Studio & Films",
  ],
  openGraph: {
    title: "NK Studio & Films",
    description: "Capturing timeless stories in Rajanpur & beyond.",
    images: ["/images/hero.jpg"],
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#0A0A0A",
  colorScheme: "dark",
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${cinzel.variable} ${poppins.variable}`}>
      <body>{children}</body>
    </html>
  );
}
