import type { Config } from "tailwindcss";

// Palette taken from the CanApply logo: indigo → blue → teal on a deep navy.
const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: {
          950: "#07061A",
          900: "#0C0B24",
          850: "#11102D",
          800: "#171637",
          700: "#222148",
          600: "#2E2D5E",
        },
        brand: { 200: "#C7C8FC", 300: "#A5A8FA", 400: "#8285F4", 500: "#6466ED", 600: "#4F4FD8", 700: "#3F3DB5" },
        sea: { 400: "#4A9BD0", 500: "#448CBE" },
        mint: { 200: "#A7F3DA", 300: "#5EE6BE", 400: "#2DD4A4", 500: "#1DB495" },
      },
      fontFamily: {
        sans: ["var(--font-sans)", "Inter", "Segoe UI", "system-ui", "sans-serif"],
        display: ["var(--font-display)", "var(--font-sans)", "system-ui", "sans-serif"],
      },
      backgroundImage: {
        "brand-gradient": "linear-gradient(90deg, #6466ED 0%, #448CBE 55%, #1DB495 100%)",
        "brand-gradient-diag": "linear-gradient(135deg, #6466ED 0%, #448CBE 55%, #1DB495 100%)",
      },
      boxShadow: {
        glow: "0 0 0 1px rgba(130,133,244,0.25), 0 10px 40px -10px rgba(100,102,237,0.55)",
        card: "0 1px 0 0 rgba(255,255,255,0.04) inset, 0 20px 50px -30px rgba(0,0,0,0.8)",
      },
      keyframes: {
        float: { "0%,100%": { transform: "translateY(0)" }, "50%": { transform: "translateY(-10px)" } },
        "fade-up": { from: { opacity: "0", transform: "translateY(12px)" }, to: { opacity: "1", transform: "translateY(0)" } },
        shimmer: { from: { backgroundPosition: "0% 50%" }, to: { backgroundPosition: "200% 50%" } },
      },
      animation: {
        float: "float 6s ease-in-out infinite",
        "fade-up": "fade-up .6s ease-out both",
        shimmer: "shimmer 6s linear infinite",
      },
    },
  },
  plugins: [],
};
export default config;
