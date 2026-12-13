/**
 * NK Studio's wedding packages (from the "Capture Your Moments" price flyer).
 * One source of truth for the website cards, the booking form and the WhatsApp booking message.
 * Update prices here.
 */

export type CrewSize = { photographers: number; videographers: number };
export type PackageFunction = { type: string; crew: CrewSize };

export type PackageId = "classic" | "royal" | "shahi" | "custom";

export type StudioPackage = {
  id: Exclude<PackageId, "custom">;
  deal: string;
  name: string;
  tagline: string;
  price: number;
  image: string;
  featured?: boolean;
  functions: PackageFunction[];
};

/** Drone add-on, per function (any package). */
export const DRONE_PER_FUNCTION = 5000;

/**
 * Custom package estimate, per function. Matches the deals:
 * 1 photographer + 1 videographer = 15,000 (Deal 1 ÷ 3), each extra photographer +5,000 (Deal 2).
 */
export const CUSTOM_RATES = { photographer: 5000, videographer: 10000 };

export const PACKAGES: StudioPackage[] = [
  {
    id: "classic",
    deal: "Deal 1",
    name: "Classic Shaadi",
    tagline: "Essential 3-day coverage — Mehndi, Barat & Walima",
    price: 45000,
    image: "/images/mehndi-night.jpg",
    functions: [
      { type: "Mehndi", crew: { photographers: 1, videographers: 1 } },
      { type: "Barat", crew: { photographers: 1, videographers: 1 } },
      { type: "Walima", crew: { photographers: 1, videographers: 1 } },
    ],
  },
  {
    id: "royal",
    deal: "Deal 2",
    name: "Royal Shaadi",
    tagline: "Premium coverage — two photographers every day",
    price: 60000,
    image: "/images/bride-veil.jpg",
    featured: true,
    functions: [
      { type: "Mehndi", crew: { photographers: 2, videographers: 1 } },
      { type: "Barat", crew: { photographers: 2, videographers: 1 } },
      { type: "Walima", crew: { photographers: 2, videographers: 1 } },
    ],
  },
  {
    id: "shahi",
    deal: "Deal 3",
    name: "Shahi Cinematic",
    tagline: "Grand cinematic film with a double video crew",
    price: 80000,
    image: "/images/bride-palace.jpg",
    functions: [
      { type: "Mehndi", crew: { photographers: 1, videographers: 1 } },
      { type: "Barat", crew: { photographers: 2, videographers: 2 } },
      { type: "Walima", crew: { photographers: 2, videographers: 2 } },
    ],
  },
];

export const CUSTOM_PACKAGE = {
  id: "custom" as const,
  name: "Build Your Own",
  tagline: "Pick your functions, crew size & drone — see the price instantly",
};

export const packageById = (id: PackageId) => PACKAGES.find((p) => p.id === id) ?? null;

export function pkr(n: number) {
  return "PKR " + Math.round(n).toLocaleString("en-US");
}

/** "2 Photographers + 1 Videographer" */
export function crewLabel({ photographers: p, videographers: v }: CrewSize) {
  const parts = [];
  if (p) parts.push(`${p} Photographer${p > 1 ? "s" : ""}`);
  if (v) parts.push(`${v} Videographer${v > 1 ? "s" : ""}`);
  return parts.join(" + ") || "No crew";
}

/** Price of a custom function before drone. */
export const customFunctionPrice = (c: CrewSize) => c.photographers * CUSTOM_RATES.photographer + c.videographers * CUSTOM_RATES.videographer;

export type BookingFunction = { type: string; photographers: number; videographers: number; drones: number };

/** Price of a booking — used by the form (live total) and the server (the saved bill). */
export function quoteBooking(pkgId: PackageId, functions: BookingFunction[]) {
  const pkg = packageById(pkgId);
  const drones = functions.reduce((s, f) => s + f.drones, 0);
  const base = pkg ? pkg.price : functions.reduce((s, f) => s + customFunctionPrice(f), 0);
  const droneTotal = drones * DRONE_PER_FUNCTION;
  return { base, drones, droneTotal, total: base + droneTotal };
}

/** "Royal Shaadi (Deal 2)" / "Build Your Own (Custom)" */
export const packageLabel = (pkgId: PackageId) => {
  const pkg = packageById(pkgId);
  return pkg ? `${pkg.name} (${pkg.deal})` : `${CUSTOM_PACKAGE.name} (Custom)`;
};
