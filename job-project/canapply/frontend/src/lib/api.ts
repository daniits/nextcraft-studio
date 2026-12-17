export const API_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000").replace(/\/$/, "");
const KEY = "canapply-token";

export const getToken = () => (typeof window === "undefined" ? "" : localStorage.getItem(KEY) || "");
export const setToken = (t: string) => localStorage.setItem(KEY, t);
export const clearToken = () => localStorage.removeItem(KEY);

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${getToken()}`);
  if (init.body && !(init.body instanceof FormData)) headers.set("Content-Type", "application/json");
  const res = await fetch(`${API_URL}${path}`, { ...init, headers, cache: "no-store" });
  if (!res.ok) {
    let msg = res.statusText;
    try {
      const j = await res.json();
      msg = typeof j.detail === "string" ? j.detail : JSON.stringify(j.detail ?? j);
    } catch {}
    throw new ApiError(res.status, msg);
  }
  return res.json() as Promise<T>;
}

export type Eligibility = "open" | "visa" | "unclear" | "restricted";

export type Job = {
  id: number;
  source: string;
  url: string;
  apply_url: string;
  title: string;
  company: string;
  location_text: string;
  remote: boolean;
  markets: string;
  contact_email: string;
  salary: string;
  posted_at: string | null;
  eligibility: Eligibility;
  eligibility_reason: string;
  fit_score: number;
  matched_skills: string;
  status: string;
  applied_at?: string | null;
  outcome?: Outcome;
  description?: string;
};

export type Outcome = "" | "replied" | "interview" | "offer" | "rejected";

export type Application = {
  job: Job;
  stage: "pending" | "applied" | "response";
  step: "saved" | "draft" | "scheduled" | "sending" | "failed" | "applied" | "email_sent" | Exclude<Outcome, "">;
  applied_at: string | null;
  email: { id: number; status: Draft["status"]; to_email: string; scheduled_at: string | null; sent_at: string | null; replied: boolean } | null;
  follow_ups: number;
};

export type Draft = {
  id: number;
  job_id: number | null;
  follow_up_of: number | null;
  to_email: string;
  subject: string;
  body: string;
  attach_cv: boolean;
  status: "draft" | "approved" | "sending" | "sent" | "failed" | "cancelled";
  scheduled_at: string | null;
  sent_at: string | null;
  replied: boolean;
  error: string;
  created_at: string;
  job_title: string;
  job_company: string;
};

export type Profile = {
  name: string;
  email: string;
  headline: string;
  portfolio_url: string;
  skills: string;
  exclude_skills: string;
  facts: string;
  learning: string;
  strong_skills: string;
  target_roles: string;
  cv_filename: string;
};

export type Facets = {
  eligibility: Record<string, number>;
  status: Record<string, number>;
  market: Record<string, number>;
  /** jobs posted within N days, keyed "1", "3", "5", "14"; "0" is any time */
  days?: Record<string, number>;
};

export type CvAnalysis = { skills: string[]; roles: string[]; all_roles: string[]; source: "ai" | "keywords" };

export type EmailSettings = {
  configured: boolean;
  source: "dashboard" | "env" | "none";
  smtp_user: string;
  from_name: string;
  has_password: boolean;
  needs_password: boolean;
  daily_limit: number;
  auto_send_minutes: number;
};

export const splitList = (s: string) => (s || "").split(",").map((x) => x.trim()).filter(Boolean);

export type Stats = {
  jobs: Record<string, number>;
  eligibility: Record<string, number>;
  drafts: Record<string, number>;
  replied: number;
  runs: { kind: string; started_at: string; finished_at: string | null; summary: string }[];
  config: { ai: boolean; smtp: boolean; jooble: boolean; daily_limit: number };
};

export function timeAgo(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso.endsWith("Z") || iso.includes("+") ? iso : iso + "Z");
  const s = (Date.now() - d.getTime()) / 1000;
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86400)}d ago`;
}
