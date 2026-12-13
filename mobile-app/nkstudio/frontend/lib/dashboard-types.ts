/** Shapes returned by GET /api/dashboard (shared by the server route and the admin UI). */
import type { EventFunction } from "./schedule";
import type { TeamMember } from "./team";

export type PlanType = "FREE" | "PRO" | "ENTERPRISE";
export type PropStatus = "AVAILABLE" | "ON_EVENT" | "MAINTENANCE";

export type DashStudio = {
  id: string;
  studioName: string;
  slug: string;
  ownerEmail: string;
  whatsappNumber: string | null;
  logoUrl: string | null;
  planType: PlanType;
  storageUsedBytes: number;
  storageLimitBytes: number;
  /** Team (name + WhatsApp) for the gear dropdown and duty messages */
  team: TeamMember[];
};

export type DashEvent = {
  id: string;
  clientName: string;
  clientPhone: string | null;
  /** "Mehndi · Barat · Walima" */
  eventType: string;
  eventDate: string; // YYYY-MM-DD — first function's date
  /** Every function with its date & time, in order (never empty) */
  schedule: EventFunction[];
  venue: string;
  pinCode: string;
  paymentStatus: "PENDING" | "PAID";
  /** REQUEST = booked on the website, waiting for the studio to confirm */
  /** AWAITING_CLIENT = booked on the website, client hasn't confirmed on WhatsApp yet */
  bookingStatus: "AWAITING_CLIENT" | "REQUEST" | "CONFIRMED" | "CANCELLED";
  /** e.g. "Royal Shaadi (Deal 2)" for website bookings */
  packageName: string | null;
  autoWatermark: boolean;
  lockDownloads: boolean;
  totalAmount: number | null;
  paidAmount: number;
  photoCount: number;
  favoriteCount: number;
  storageBytes: number;
  /** Cameramen assigned to gear booked for this event */
  crew: string[];
  /** Gear & props going to this event */
  gear: { id: string; itemName: string; assignedTo: string | null }[];
  createdAt: string;
};

export type DashProp = {
  id: string;
  itemName: string;
  category: string;
  serial: string | null;
  note: string | null;
  status: PropStatus;
  assignedTo: string | null;
  eventId: string | null;
  eventLabel: string | null;
};

export type DashFavorite = {
  photoId: string;
  eventId: string;
  fileName: string;
  favoritedAt: string;
  thumbUrl: string | null;
};

export type DashPlan = { planType: PlanType; name: string; storageBytes: number };

export type Dashboard = {
  studio: DashStudio;
  events: DashEvent[];
  props: DashProp[];
  favorites: DashFavorite[];
  plans: DashPlan[];
  serverTime: string;
};
