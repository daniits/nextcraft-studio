/**
 * Site-wide settings. Update these before going live.
 */
export const SITE = {
  name: "NK Studio & Films",
  /** Public website address. Used for the event QR code (so it works from the app too) and share previews. */
  url: "https://www.nkstudiorjp.com",
  city: "Rajanpur",
  country: "Pakistan",
  /**
   * WhatsApp number in international format, digits only (no +, spaces or dashes).
   * Example: Pakistan 0300 1234567 -> "923001234567"
   */
  whatsappNumber: "923440691631", // NK Studio WhatsApp Business: +92 344 0691631 (bookings & enquiries)
  /**
   * Number the WhatsApp booking assistant runs on (Meta Cloud API) — website bookings are confirmed there.
   * While testing on Meta's test number set NEXT_PUBLIC_WHATSAPP_BOT_NUMBER=15551598958 in Vercel.
   */
  whatsappBotNumber: (process.env.NEXT_PUBLIC_WHATSAPP_BOT_NUMBER || "923440691631").replace(/\D/g, ""),
  /** Studio address and call numbers (from the price flyer) — used by the WhatsApp assistant. */
  address: "Near New Khan Bus Stand, Rajanpur",
  callNumbers: ["0334 3349191", "0308 6501256"],
  /** What the WhatsApp assistant says about the advance / payment. Put your exact amount & account details here. */
  advanceInfo:
    "To lock your dates we take an advance when we confirm your booking, and the rest is paid after the event. We share the exact amount with JazzCash / EasyPaisa / bank details in the confirmation message.",
  /** PIN that unlocks the demo client gallery. */
  demoPin: "123456",
  instagram: "https://instagram.com/",
  facebook: "https://facebook.com/",
  /** Developer credit in the footer. Add a URL to make it a link. */
  developer: { name: "CodeAxiis", url: "" },
};

/**
 * Google AdMob (Android app only — ads never show on the website).
 *
 * The IDs below are Google's official TEST IDs: they always show a "Test Ad" and are safe to click.
 * Before publishing to the Play Store:
 *   1. Create the app + a banner ad unit at https://admob.google.com
 *   2. Put the ad unit ID in `bannerId` below and set `testing: false`
 *   3. Put the App ID (ca-app-pub-...~...) in android/app/src/main/res/values/strings.xml -> admob_app_id
 * Never click real ads on your own phone — AdMob can suspend the account.
 */
export const ADS = {
  enabled: true,
  testing: true,
  bannerId: "ca-app-pub-3940256099942544/9214589741",
  /** Add your phone's test-device ID here (shown in Logcat) to see test ads while using real IDs. */
  testingDevices: [] as string[],
};

export function whatsappLink(message: string) {
  return `https://wa.me/${SITE.whatsappNumber}?text=${encodeURIComponent(message)}`;
}

export const EVENT_TYPES = ["Wedding", "Mehndi", "Bridal Shoot", "Corporate"] as const;
export type EventType = (typeof EVENT_TYPES)[number];

export const GALLERY = [
  { src: "/images/walima-couple.jpg", w: 900, h: 1350, title: "Walima Promenade", tag: "Wedding" },
  { src: "/images/bridal-portrait.jpg", w: 900, h: 1316, title: "The Barat Bride", tag: "Bridal" },
  { src: "/images/mehndi-night.jpg", w: 1100, h: 733, title: "Mehndi Night", tag: "Mehndi" },
  { src: "/images/nikkah-details.jpg", w: 900, h: 1350, title: "Nikkah Details", tag: "Wedding" },
  { src: "/images/bride-palace.jpg", w: 900, h: 1348, title: "Palace Portraits", tag: "Bridal" },
  { src: "/images/couple-garden.jpg", w: 900, h: 1350, title: "Garden Vows", tag: "Couple" },
  { src: "/images/bride-veil.jpg", w: 900, h: 1154, title: "Veil & Gold", tag: "Bridal" },
  { src: "/images/rings.jpg", w: 1100, h: 733, title: "Promises in Gold", tag: "Details" },
  { src: "/images/bride-red.jpg", w: 900, h: 1125, title: "Crimson Elegance", tag: "Bridal" },
];
