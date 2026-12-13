"use client";

import Image from "next/image";
import { QRCodeSVG } from "qrcode.react";
import { useMemo, useRef, useState } from "react";
import Dialog from "../Dialog";
import { IconCalendar, IconCheck as IconCheckSmall, IconClock, IconClose, IconCopy, IconEdit, IconImage, IconPin, IconPlus, IconPrinter, IconQr, IconSearch, IconTrash, IconUser, IconWallet, IconWhatsApp } from "../Icons";
import { api } from "@/lib/admin-client";
import { ADMIN_EVENT_TYPES, bookingConfirmedMessage, isActiveBooking, dateParts, eventStatus, fmtDate, formatPin, galleryLink, pkr, waTo, type EventStatus } from "@/lib/admin-data";
import type { DashEvent } from "@/lib/dashboard-types";
import { isNativeApp } from "@/lib/native";
import { crewShort, fmtTime, normalizeSchedule, scheduleLabel, sortSchedule, type EventFunction } from "@/lib/schedule";
import { crewDutyMessage, type TeamMember } from "@/lib/team";
import { AvatarStack, Badge, Panel, notify, type Tone } from "./ui";

const STATUS_TONE: Record<EventStatus, Tone> = { Live: "green", Upcoming: "gold", Completed: "muted" };

export async function copyText(text: string, label = "Copied") {
  try {
    await navigator.clipboard.writeText(text);
    notify(`${label} ✓`);
  } catch {
    notify("Couldn't copy — please copy manually");
  }
}

/**
 * Opens a tab right away (inside the click, so pop-up blockers allow it) and points it at
 * the URL once it's known. Returns a function to call with the final URL.
 */
export function openLater(): (url: string | null) => void {
  if (isNativeApp())
    return (url) => {
      if (url) window.location.href = url;
    };
  const win = window.open("", "_blank");
  return (url: string | null) => {
    if (!win) {
      if (url) window.location.href = url;
      return;
    }
    if (url) win.location.href = url;
    else win.close();
  };
}

/* ======================= Events & Bookings view ======================= */
export function EventsView({
  events,
  today,
  studioName,
  onCreate,
  onShowQr,
  onEdit,
  reload,
}: {
  events: DashEvent[];
  today: string;
  studioName: string;
  onCreate: () => void;
  onShowQr: (e: DashEvent) => void;
  onEdit: (e: DashEvent) => void;
  reload: () => Promise<void>;
}) {
  type Filter = "All" | "Requests" | "Cancelled" | EventStatus;
  // Open on new website bookings when there are any
  const [filter, setFilter] = useState<Filter>(() => (events.some((e) => e.bookingStatus === "REQUEST") ? "Requests" : "All"));
  const [q, setQ] = useState("");

  const rows = useMemo(() => {
    const term = q.trim().toLowerCase();
    return events
      .filter((e) => {
        if (filter === "Requests" && e.bookingStatus !== "REQUEST") return false;
        if (filter === "Cancelled" && e.bookingStatus !== "CANCELLED") return false;
        // Upcoming / Live / Completed only include real bookings (not cancelled / unconfirmed by the client)
        if (!["All", "Requests", "Cancelled"].includes(filter) && (!isActiveBooking(e) || eventStatus(e, today) !== filter)) return false;
        if (!term) return true;
        return [e.clientName, e.eventType, e.venue, e.pinCode].some((v) => v.toLowerCase().includes(term));
      })
      .sort((a, b) => (filter === "Completed" ? b.eventDate.localeCompare(a.eventDate) : a.eventDate.localeCompare(b.eventDate)));
  }, [events, filter, q, today]);

  const count = (f: Filter) =>
    f === "All"
      ? events.length
      : f === "Requests"
        ? events.filter((e) => e.bookingStatus === "REQUEST").length
        : f === "Cancelled"
          ? events.filter((e) => e.bookingStatus === "CANCELLED").length
          : events.filter((e) => isActiveBooking(e) && eventStatus(e, today) === f).length;

  /** Confirm a website booking, then WhatsApp the client their confirmation + gallery PIN. */
  const confirmBooking = async (e: DashEvent) => {
    const go = openLater();
    try {
      const res = await api<{ whatsappSent?: boolean }>("/api/events", { method: "PATCH", body: { id: e.id, bookingStatus: "CONFIRMED" } });
      if (res.whatsappSent) {
        go(null);
        notify(`${e.clientName}'s booking confirmed ✓ — confirmation & PIN sent on WhatsApp automatically`);
      } else {
        notify(`${e.clientName}'s booking confirmed ✓`);
        go(waTo(e.clientPhone, bookingConfirmedMessage(e, studioName)));
      }
      await reload();
    } catch (err) {
      go(null);
      notify((err as Error).message);
    }
  };

  const remove = async (e: DashEvent) => {
    const msg = e.photoCount
      ? `Delete "${e.clientName} · ${e.eventType}" and its ${e.photoCount} photos? The gallery PIN stops working. This can't be undone.`
      : `Delete "${e.clientName} · ${e.eventType}"? The gallery PIN stops working.`;
    if (!window.confirm(msg)) return;
    try {
      await api(`/api/events?id=${e.id}`, { method: "DELETE" });
      notify(`${e.clientName} deleted`);
      await reload();
    } catch (err) {
      notify((err as Error).message);
    }
  };

  return (
    <Panel
      eyebrow="Bookings"
      title="Events & Bookings"
      actions={
        <button className="btn btn--gold btn--sm" onClick={onCreate}>
          <IconPlus /> New Event & QR
        </button>
      }
    >
      <div className="adm-toolbar">
        <div className="adm-chips" role="tablist" aria-label="Filter events">
          {(["All", "Requests", "Upcoming", "Live", "Completed", "Cancelled"] as const).map((f) => (
            <button key={f} role="tab" aria-selected={filter === f} className={filter === f ? "is-active" : ""} onClick={() => setFilter(f)}>
              {f} <span>{count(f)}</span>
            </button>
          ))}
        </div>
        <label className="adm-search">
          <IconSearch />
          <input placeholder="Search client, venue or PIN" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search events" />
        </label>
      </div>

      <div className="adm-table-wrap">
        <table className="adm-table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Client & Event</th>
              <th>Venue</th>
              <th>Crew</th>
              <th>Event PIN</th>
              <th>Status</th>
              <th aria-label="Actions" />
            </tr>
          </thead>
          <tbody>
            {rows.map((e) => {
              const s = eventStatus(e, today);
              const { day, month } = dateParts(e.eventDate);
              return (
                <tr key={e.id}>
                  <td>
                    <span className="adm-date">
                      <b>{day}</b>
                      {month}
                    </span>
                  </td>
                  <td>
                    <span className="adm-strong">{e.clientName}</span>
                    {e.packageName && <span className="adm-sub adm-pkg-name">{e.packageName}</span>}
                    <span className="adm-sub">
                      {e.eventType}
                      {e.photoCount ? ` · ${e.photoCount.toLocaleString("en-US")} photo${e.photoCount === 1 ? "" : "s"}` : ""}
                      {e.favoriteCount ? ` · ${e.favoriteCount} ❤` : ""}
                    </span>
                  </td>
                  <td className="adm-muted">{e.venue}</td>
                  <td>
                    <AvatarStack names={e.crew} />
                    {e.gear.length > 0 && (
                      <a className="adm-sub adm-gear-count" href="#inventory" title={e.gear.map((g) => g.itemName).join(", ")}>
                        {e.gear.length} item{e.gear.length === 1 ? "" : "s"} of gear
                      </a>
                    )}
                  </td>
                  <td>
                    <button className="adm-pin" onClick={() => copyText(e.pinCode, `PIN ${e.pinCode} copied`)} title="Copy PIN">
                      {formatPin(e.pinCode)} <IconCopy />
                    </button>
                  </td>
                  <td>
                    {e.bookingStatus === "CANCELLED" ? (
                      <Badge tone="red">Cancelled</Badge>
                    ) : e.bookingStatus === "AWAITING_CLIENT" ? (
                      <Badge tone="muted">Awaiting client</Badge>
                    ) : e.bookingStatus === "REQUEST" ? (
                      <Badge tone="amber" pulse>
                        New request
                      </Badge>
                    ) : (
                      <Badge tone={STATUS_TONE[s]} pulse={s === "Live"}>
                        {s}
                      </Badge>
                    )}
                  </td>
                  <td className="adm-right adm-nowrap">
                    {e.bookingStatus === "REQUEST" && (
                      <button
                        className="adm-icon-btn adm-icon-btn--confirm"
                        onClick={() => void confirmBooking(e)}
                        aria-label={`Confirm ${e.clientName}'s booking`}
                        title="Confirm booking & WhatsApp the client"
                      >
                        <IconCheckSmall />
                      </button>
                    )}
                    <button className="adm-icon-btn" onClick={() => onEdit(e)} aria-label={`Edit ${e.clientName}`} title="Edit event">
                      <IconEdit />
                    </button>
                    <a className="adm-icon-btn" href={`#uploader/${e.id}`} aria-label={`Photos of ${e.clientName}`} title="Photos & uploads">
                      <IconImage />
                    </a>
                    <button className="adm-icon-btn" onClick={() => onShowQr(e)} aria-label={`Show QR standee for ${e.clientName}`} title="QR standee">
                      <IconQr />
                    </button>
                    <button className="adm-icon-btn" onClick={() => remove(e)} aria-label={`Delete ${e.clientName}`} title="Delete event">
                      <IconTrash />
                    </button>
                  </td>
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr>
                <td colSpan={7} className="adm-empty">
                  {events.length ? "No events match. Try another filter or search." : "No events yet — tap “New Event & QR” to create the first one."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

/* ======================= Printable QR standee ======================= */
export function Standee({
  client,
  schedule,
  venue,
  pin,
  studioName,
}: {
  client: string;
  schedule: EventFunction[];
  venue: string;
  pin: string | null;
  studioName: string;
}) {
  const multi = schedule.length > 1;
  const one = schedule[0];
  return (
    <div className="standee">
      <div className="standee__frame">
        <Image src="/logo.png" alt={studioName} width={92} height={92} className="standee__logo" />
        <p className="standee__welcome">Welcome to the {multi ? "Celebrations" : one?.type || "Celebration"} of</p>
        <h3 className="standee__names">{client.trim() || "Client Name"}</h3>
        {multi ? (
          <>
            <ul className="standee__fns">
              {schedule.map((f, i) => (
                <li key={i}>
                  <b>{f.type || "Function"}</b> {f.date ? fmtDate(f.date, true) : "Date"}
                  {f.time ? ` · ${fmtTime(f.time)}` : ""}
                </li>
              ))}
            </ul>
            {venue && <p className="standee__meta">{venue}</p>}
          </>
        ) : (
          <p className="standee__meta">
            {one?.date ? fmtDate(one.date, true) : "Event date"}
            {one?.time ? ` · ${fmtTime(one.time)}` : ""}
            {venue ? ` · ${venue}` : ""}
          </p>
        )}
        <div className={`standee__qr ${pin ? "" : "is-pending"}`}>
          <QRCodeSVG
            value={pin ? galleryLink(pin) : galleryLink("000000")}
            size={172}
            level="H"
            marginSize={1}
            bgColor="#FFFFFF"
            fgColor="#0A0A0A"
            imageSettings={{ src: "/logo-sm.png", width: 38, height: 38, excavate: true }}
          />
          {!pin && <span className="standee__qr-note">QR appears after saving</span>}
        </div>
        <p className="standee__cta">Scan to view, heart &amp; download your photos</p>
        <div className="standee__pin">
          <span>Event PIN</span>
          <b>{pin ? formatPin(pin) : "••• •••"}</b>
        </div>
        <p className="standee__brand">{studioName}</p>
      </div>
    </div>
  );
}

/** Opens the standee alone in a new window and starts the browser's print dialog (or "Save as PDF"). */
function printStandee(node: HTMLElement | null) {
  if (!node) return;
  const win = window.open("", "_blank", "width=720,height=980");
  if (!win) {
    notify("Please allow pop-ups to print the standee");
    return;
  }
  const head = [...document.head.querySelectorAll('link[rel="stylesheet"], style')].map((el) => el.outerHTML).join("");
  win.document.write(`<!doctype html><html class="${document.documentElement.className}"><head>
    <base href="${window.location.origin}/"><meta charset="utf-8"><title>Event QR Standee</title>${head}
    <style>
      @page { size: A5 portrait; margin: 0; }
      html, body { background: #0A0A0A !important; margin: 0; }
      body { min-height: 100vh; display: grid; place-items: center; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      .standee { transform: scale(1.18); }
    </style></head><body>${node.outerHTML}</body></html>`);
  win.document.close();
  const go = () => {
    win.focus();
    win.print();
  };
  Promise.race([win.document.fonts?.ready, new Promise((r) => setTimeout(r, 1500))]).then(() => setTimeout(go, 400));
}

function whatsappMessage(e: { clientName: string; schedule: EventFunction[]; pinCode: string }, studioName: string) {
  const multi = e.schedule.length > 1;
  const label = scheduleLabel(e.schedule);
  return [
    `Assalam o Alaikum ${e.clientName}! 🎉`,
    ``,
    multi
      ? `Your private ${studioName} photo gallery for your ${label} is ready.`
      : `Your private ${studioName} photo gallery for your ${label} on ${fmtDate(e.schedule[0].date, true)} is ready.`,
    ...(multi ? [``, ...e.schedule.map((f) => `• ${f.type} — ${fmtDate(f.date, true)}${f.time ? `, ${fmtTime(f.time)}` : ""}`)] : []),
    ``,
    `📲 Open your gallery: ${galleryLink(e.pinCode)}`,
    `🔐 Your Event PIN: ${e.pinCode}`,
    ``,
    `Tap ❤ on your favourite photos and we'll design your album from your selection.`,
    `— ${studioName}`,
  ].join("\n");
}

/* ======================= Create / view / edit event modal ======================= */
/** Gear grouped by who handles it (unassigned last). */
function crewGroups(gear: DashEvent["gear"]) {
  const m = new Map<string | null, DashEvent["gear"]>();
  for (const g of gear) m.set(g.assignedTo, [...(m.get(g.assignedTo) ?? []), g]);
  return [...m.entries()].sort(([a], [b]) => (a === null ? 1 : b === null ? -1 : a.localeCompare(b)));
}

type ModalProps = {
  mode: "create" | "view" | "edit";
  initial?: DashEvent;
  today: string;
  studioName: string;
  /** Studio team (for WhatsApp duty messages) */
  team?: TeamMember[];
  onSaved: () => Promise<void>;
  onClose: () => void;
};

type Saved = {
  id: string;
  pinCode: string;
  clientName: string;
  eventType: string;
  eventDate: string;
  schedule: EventFunction[];
  clientPhone: string | null;
  venue?: string;
};

/** API rows carry the raw `schedule` JSON and an ISO timestamp for eventDate. */
type ApiEvent = Omit<Saved, "schedule"> & { schedule: unknown };
function toSaved(ev: ApiEvent): Saved {
  const eventDate = ev.eventDate.slice(0, 10);
  return { ...ev, eventDate, schedule: normalizeSchedule(ev.schedule, ev.eventType, eventDate) };
}

const digitsOnly = (v: string) => v.replace(/[^\d]/g, "");

/* ---- Functions (Mehndi, Barat, Walima… or any custom one), each with a date & time ---- */
const OTHER = "Other";
const PRESETS: readonly string[] = ADMIN_EVENT_TYPES;
/** Order in which the "+" button suggests the next function */
const NEXT_SUGGESTIONS = ["Mehndi", "Barat", "Walima", "Nikkah"];
const MAX_FUNCTIONS = 15;

/** `crew` keeps the photographers / videographers / drones booked for the function (website bookings). */
type FnRow = { key: number; preset: string; custom: string; date: string; time: string; crew: Pick<EventFunction, "photographers" | "videographers" | "drones"> };

let rowSeq = 0;
const blankRow = (preset = "Wedding", date = ""): FnRow => ({ key: ++rowSeq, preset, custom: "", date, time: "", crew: {} });
const toRow = (f: EventFunction): FnRow => {
  const known = PRESETS.includes(f.type);
  const { photographers, videographers, drones } = f;
  const crew = Object.fromEntries(Object.entries({ photographers, videographers, drones }).filter(([, v]) => v !== undefined));
  return { key: ++rowSeq, preset: known ? f.type : OTHER, custom: known ? "" : f.type, date: f.date, time: f.time ?? "", crew };
};
const rowType = (r: FnRow) => (r.preset === OTHER ? r.custom.trim() : r.preset);
const rowsToSchedule = (rows: FnRow[]): EventFunction[] => rows.map((r) => ({ ...r.crew, type: rowType(r), date: r.date, time: r.time || null }));

function addDays(iso: string, n: number) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

export function EventQrModal({ mode, initial, today, studioName, team = [], onSaved, onClose }: ModalProps) {
  const [client, setClient] = useState(initial?.clientName ?? "");
  const [phone, setPhone] = useState(initial?.clientPhone ?? "");
  const [rows, setRows] = useState<FnRow[]>(() => (initial ? initial.schedule.map(toRow) : [blankRow()]));
  const [venue, setVenue] = useState(initial?.venue ?? "Rajanpur");
  const [total, setTotal] = useState(initial?.totalAmount != null ? String(initial.totalAmount) : "");
  const [paid, setPaid] = useState(initial?.paidAmount ? String(initial.paidAmount) : "");
  const [saved, setSaved] = useState<Saved | null>(initial ?? null);
  const [editing, setEditing] = useState(mode === "edit");
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<{ client?: string; fns?: string; amount?: string }>({});
  const standeeRef = useRef<HTMLDivElement>(null);
  const isCreate = mode === "create" && !saved;
  const readOnly = !(isCreate || editing);
  const showAmounts = isCreate || editing;
  const pin = saved?.pinCode ?? null;
  const schedule = rowsToSchedule(rows);

  const updateRow = (key: number, patch: Partial<FnRow>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const removeRow = (key: number) => setRows((rs) => (rs.length > 1 ? rs.filter((r) => r.key !== key) : rs));
  const addRow = () =>
    setRows((rs) => {
      const used = new Set(rs.map(rowType));
      const last = rs[rs.length - 1];
      return [...rs, blankRow(NEXT_SUGGESTIONS.find((t) => !used.has(t)) ?? OTHER, last?.date ? addDays(last.date, 1) : "")];
    });

  const validate = () => {
    const e: typeof errors = {};
    if (client.trim().length < 2) e.client = "Enter the client's name";
    if (rows.some((r) => rowType(r).length < 2)) e.fns = "Name every function (pick a type, or type a name for “Other”)";
    else if (rows.some((r) => !r.date)) e.fns = "Pick a date for every function";
    const t = total ? Number(total) : null;
    const a = paid ? Number(paid) : 0;
    if (t !== null && a > t) e.amount = editing ? "Received can't be more than the total" : "Advance can't be more than the total";
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const create = async (): Promise<Saved | null> => {
    if (saved) return saved;
    if (!validate()) return null;
    setBusy(true);
    try {
      const res = await api<{ event: ApiEvent }>("/api/events", {
        body: {
          clientName: client.trim(),
          clientPhone: phone.trim() || undefined,
          schedule: sortSchedule(schedule),
          venue: venue.trim() || "Rajanpur",
          totalAmount: total ? Number(total) : undefined,
          paidAmount: paid ? Number(paid) : undefined,
        },
      });
      const ev = toSaved(res.event);
      setSaved(ev);
      setRows(ev.schedule.map(toRow));
      notify(`Event saved · PIN ${formatPin(ev.pinCode)} is active`);
      void onSaved();
      return ev;
    } catch (err) {
      notify((err as Error).message);
      return null;
    } finally {
      setBusy(false);
    }
  };

  const saveChanges = async () => {
    if (!saved || !validate()) return;
    setBusy(true);
    try {
      const res = await api<{ event: ApiEvent }>("/api/events", {
        method: "PATCH",
        body: {
          id: saved.id,
          clientName: client.trim(),
          clientPhone: phone.trim() || null,
          schedule: sortSchedule(schedule),
          venue: venue.trim() || "Rajanpur",
          totalAmount: total ? Number(total) : null,
          paidAmount: paid ? Number(paid) : 0,
        },
      });
      const ev = toSaved(res.event);
      setSaved(ev);
      setRows(ev.schedule.map(toRow));
      setEditing(false);
      notify("Event updated ✓");
      void onSaved();
    } catch (err) {
      notify((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const cancelEdit = () => {
    if (mode === "edit") return onClose();
    setClient(saved?.clientName ?? "");
    setPhone(saved?.clientPhone ?? "");
    setRows(saved ? saved.schedule.map(toRow) : [blankRow()]);
    setVenue(saved?.venue ?? initial?.venue ?? "Rajanpur");
    setErrors({});
    setEditing(false);
  };

  const send = async () => {
    const go = openLater();
    const ev = await create();
    if (!ev) return go(null);
    const msg = whatsappMessage({ clientName: client.trim() || ev.clientName, schedule: ev.schedule, pinCode: ev.pinCode }, studioName);
    go(waTo(phone || ev.clientPhone, msg));
  };

  const title = editing ? "Edit Event" : mode === "create" ? "Create Event & Auto-QR" : "QR Standee & PIN";
  const lead = editing
    ? "Change any detail — the PIN and QR stay the same, so printed standees keep working."
    : mode === "create"
      ? saved
        ? "Saved! The PIN below is live — print the standee or send it to the client."
        : "A unique 6-digit PIN and printable QR standee are generated when you save."
      : "Print the standee for the venue or send the gallery link and PIN to the client.";

  return (
    <Dialog open onClose={onClose} labelledBy="evq-title" className="adm-dialog">
      <div className="evq">
        <div className="evq__form">
          <span className="adm-eyebrow">{editing ? "Booking" : mode === "create" ? "New Booking" : "Event QR"}</span>
          <h2 id="evq-title" className="adm-panel__title">
            {title}
          </h2>
          <p className="adm-muted evq__lead">{lead}</p>
          {initial?.packageName && (
            <p className="evq__package">
              <Badge tone={initial.bookingStatus === "REQUEST" ? "amber" : initial.bookingStatus === "CANCELLED" ? "red" : "gold"}>
                {initial.bookingStatus === "REQUEST" ? "New booking request" : initial.bookingStatus === "CANCELLED" ? "Cancelled by client" : "Booked online"}
              </Badge>{" "}
              {initial.packageName}
            </p>
          )}

          <div className={`field ${errors.client ? "has-error" : ""}`}>
            <label htmlFor="evq-client">Client Name</label>
            <div className="field__control">
              <IconUser />
              <input id="evq-client" value={client} readOnly={readOnly} placeholder="e.g. Hira & Usman" onChange={(e) => setClient(e.target.value)} />
            </div>
            {errors.client && <p className="field__error">{errors.client}</p>}
          </div>

          <div className="field">
            <label htmlFor="evq-phone">Client WhatsApp</label>
            <div className="field__control">
              <IconWhatsApp />
              <input
                id="evq-phone"
                inputMode="tel"
                value={phone}
                readOnly={mode === "create" && Boolean(saved) && !editing}
                placeholder="0300 1234567 (optional)"
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>
          </div>

          <fieldset className="field evq-fns">
            <legend>Functions &amp; Timings</legend>
            {!readOnly && <p className="evq-fns__hint">Add Mehndi, Barat, Walima… with the + button, or pick “Other” for any custom function.</p>}
            {rows.map((r, i) => {
              const n = rows.length > 1 ? ` ${i + 1}` : "";
              const missingType = Boolean(errors.fns) && rowType(r).length < 2;
              const missingDate = Boolean(errors.fns) && !r.date;
              return (
                <div key={r.key} className={`evq-fn ${r.preset === OTHER ? "is-other" : ""}`}>
                  <div className="field evq-fn__type">
                    <div className="field__control field__control--select">
                      <IconCalendar />
                      <select aria-label={`Function${n} type`} value={r.preset} disabled={readOnly} onChange={(e) => updateRow(r.key, { preset: e.target.value })}>
                        {[...PRESETS, OTHER].map((t) => (
                          <option key={t}>{t}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                  {r.preset === OTHER && (
                    <div className={`field evq-fn__custom ${missingType ? "has-error" : ""}`}>
                      <div className="field__control">
                        <IconEdit />
                        <input
                          aria-label={`Function${n} name`}
                          value={r.custom}
                          maxLength={40}
                          readOnly={readOnly}
                          placeholder="e.g. Dholki, Rukhsati"
                          onChange={(e) => updateRow(r.key, { custom: e.target.value })}
                        />
                      </div>
                    </div>
                  )}
                  {!readOnly && rows.length > 1 && (
                    <button type="button" className="adm-icon-btn evq-fn__del" onClick={() => removeRow(r.key)} aria-label={`Remove function${n}`} title="Remove">
                      <IconClose />
                    </button>
                  )}
                  <div className={`field evq-fn__date ${missingDate ? "has-error" : ""}`}>
                    <div className="field__control">
                      <IconCalendar />
                      <input
                        type="date"
                        aria-label={`Function${n} date`}
                        min={isCreate ? today : undefined}
                        value={r.date}
                        readOnly={readOnly}
                        onChange={(e) => updateRow(r.key, { date: e.target.value })}
                      />
                    </div>
                  </div>
                  <div className="field evq-fn__time">
                    <div className="field__control">
                      <IconClock />
                      <input type="time" aria-label={`Function${n} time (optional)`} value={r.time} readOnly={readOnly} onChange={(e) => updateRow(r.key, { time: e.target.value })} />
                    </div>
                  </div>
                  {crewShort(r.crew as EventFunction) && <p className="evq-fn__crew">Booked crew: {crewShort(r.crew as EventFunction)}</p>}
                </div>
              );
            })}
            {errors.fns && <p className="field__error">{errors.fns}</p>}
            {!readOnly && (
              <button type="button" className="btn btn--ghost btn--sm evq-fns__add" onClick={addRow} disabled={rows.length >= MAX_FUNCTIONS}>
                <IconPlus /> Add another function
              </button>
            )}
          </fieldset>

          <div className="field">
            <label htmlFor="evq-venue">Venue</label>
            <div className="field__control">
              <IconPin />
              <input id="evq-venue" value={venue} readOnly={readOnly} onChange={(e) => setVenue(e.target.value)} />
            </div>
          </div>

          {initial && initial.gear.length > 0 && (
            <div className="field evq-gear">
              <span className="evq-gear__label">Gear &amp; team for this event ({initial.gear.length})</span>
              {crewGroups(initial.gear).map(([person, items]) => (
                <div key={person ?? "-"} className="evq-gear__who">
                  <span className="evq-gear__person">{person ?? "Not assigned"}</span>
                  <ul>
                    {items.map((g) => (
                      <li key={g.id}>
                        <b>{g.itemName}</b>
                      </li>
                    ))}
                  </ul>
                  {person && (
                    <button
                      type="button"
                      className="adm-icon-btn adm-icon-btn--wa"
                      title={`WhatsApp ${person}: event, time & gear`}
                      aria-label={`WhatsApp ${person} their duty`}
                      onClick={() => {
                        const phone = team.find((m) => m.name === person)?.phone ?? null;
                        if (!phone) notify(`No WhatsApp number saved for ${person} — choose the chat, or add it in Team`);
                        const text = crewDutyMessage({
                          person,
                          clientName: client.trim() || initial.clientName,
                          eventType: saved?.eventType ?? initial.eventType,
                          schedule: saved?.schedule ?? initial.schedule,
                          venue: venue.trim() || initial.venue,
                          gear: items.map((g) => g.itemName),
                          studioName,
                        });
                        window.open(waTo(phone, text), "_blank", "noopener");
                      }}
                    >
                      <IconWhatsApp />
                    </button>
                  )}
                </div>
              ))}
              <a className="adm-link" href="#inventory" onClick={onClose}>
                Change gear in Props &amp; Gear Inventory →
              </a>
            </div>
          )}

          {showAmounts && (
            <div className="field-row">
              <div className={`field ${errors.amount ? "has-error" : ""}`}>
                <label htmlFor="evq-total">Package Total (PKR)</label>
                <div className="field__control">
                  <IconWallet />
                  <input id="evq-total" inputMode="numeric" value={total} placeholder="Optional" onChange={(e) => setTotal(digitsOnly(e.target.value))} />
                </div>
              </div>
              <div className={`field ${errors.amount ? "has-error" : ""}`}>
                <label htmlFor="evq-advance">{editing ? "Received So Far (PKR)" : "Advance Paid (PKR)"}</label>
                <div className="field__control">
                  <IconWallet />
                  <input id="evq-advance" inputMode="numeric" value={paid} placeholder="Optional" onChange={(e) => setPaid(digitsOnly(e.target.value))} />
                </div>
              </div>
              {errors.amount && <p className="field__error evq__amount-error">{errors.amount}</p>}
            </div>
          )}
          {!showAmounts && total && (
            <p className="adm-muted evq__lead">
              Bill: {pkr(Number(total))} · received {pkr(Number(paid || 0))}
            </p>
          )}

          <div className="evq__pin">
            <div>
              <span className="adm-eyebrow">Unique Event PIN</span>
              <strong className="gold-text">{pin ? formatPin(pin) : "••• •••"}</strong>
            </div>
            {pin && (
              <button type="button" className="adm-icon-btn" onClick={() => copyText(`${galleryLink(pin)}  PIN: ${pin}`, "Gallery link & PIN copied")} aria-label="Copy link and PIN" title="Copy link & PIN">
                <IconCopy />
              </button>
            )}
          </div>
        </div>

        <div className="evq__preview">
          <span className="adm-eyebrow">Printable Standee Preview</span>
          <div ref={standeeRef} className="evq__standee">
            <Standee client={client} schedule={sortSchedule(schedule)} venue={venue} pin={pin} studioName={studioName} />
          </div>
        </div>

        <footer className="evq__actions">
          {editing ? (
            <>
              <button type="button" className="btn btn--ghost" onClick={cancelEdit} disabled={busy}>
                Cancel
              </button>
              <button type="button" className="btn btn--gold" onClick={() => void saveChanges()} disabled={busy}>
                {busy ? <span className="spinner" aria-hidden /> : <IconCheckSmall />} {busy ? "Saving…" : "Save Changes"}
              </button>
            </>
          ) : (
            <>
              {mode === "create" && !saved && (
                <button type="button" className="btn btn--outline" onClick={() => void create()} disabled={busy}>
                  {busy ? <span className="spinner" aria-hidden /> : null}
                  {busy ? "Saving…" : "Save Event"}
                </button>
              )}
              {saved && (
                <button type="button" className="btn btn--ghost" onClick={() => setEditing(true)}>
                  <IconEdit /> Edit Details
                </button>
              )}
              <button
                type="button"
                className="btn btn--ghost"
                disabled={!pin}
                title={pin ? undefined : "Save the event first"}
                onClick={() => printStandee(standeeRef.current?.firstElementChild as HTMLElement)}
              >
                <IconPrinter /> Print Standee
              </button>
              <button type="button" className="btn btn--gold" onClick={() => void send()} disabled={busy}>
                <IconWhatsApp /> Send QR &amp; PIN via WhatsApp
              </button>
            </>
          )}
        </footer>
      </div>
    </Dialog>
  );
}
