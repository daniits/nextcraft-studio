"use client";

import Image from "next/image";
import Link from "next/link";
import { signOut as authSignOut } from "next-auth/react";
import { QRCodeSVG } from "qrcode.react";
import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import Dialog from "../Dialog";
import { api, useDashboard } from "@/lib/admin-client";
import { balanceOf, isActiveBooking, dateParts, eventStatus, fmtDate, formatBytes, formatPin, galleryLink, lastDateOf, pkr, todayISO } from "@/lib/admin-data";
import type { Dashboard, DashEvent } from "@/lib/dashboard-types";
import TiltCard from "../TiltCard";
import {
  IconBox,
  IconCalendar,
  IconClose,
  IconCloud,
  IconDrone,
  IconExternal,
  IconGrid,
  IconLogout,
  IconMenu,
  IconPlus,
  IconQr,
  IconRefresh,
  IconSettings,
  IconUser,
  IconWhatsApp,
  IconCheck,
  IconWallet,
} from "../Icons";
import { EventQrModal, EventsView } from "./Events";
import { FavoritesTracker, RawUploader } from "./Uploader";
import { EventGallery } from "./EventGallery";
import { InventoryTable } from "./Inventory";
import { PaymentsView, SubscriptionView } from "./Billing";
import { AvatarStack, Badge, Meter, Panel, Toaster, notify } from "./ui";
import { APP_HOME_URL, isInsideNkApp } from "@/lib/native";

const subscribeNever = () => () => {};

const VIEWS = [
  { id: "overview", label: "Dashboard Overview", icon: IconGrid },
  { id: "events", label: "Events & Bookings", icon: IconCalendar },
  { id: "uploader", label: "Live QR & Raw Uploader", icon: IconQr },
  { id: "inventory", label: "Props & Gear Inventory", icon: IconBox },
  { id: "payments", label: "Payments & Billing", icon: IconWallet },
  { id: "plan", label: "SaaS Subscription Plan", icon: IconCloud },
] as const;
type ViewId = (typeof VIEWS)[number]["id"];

/* The current view lives in the URL hash (#events), so refresh & back button work. */
const subscribeHash = (cb: () => void) => {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
};
function useView(): { view: ViewId; param: string } {
  const hash = useSyncExternalStore(
    subscribeHash,
    () => window.location.hash.slice(1),
    () => "",
  );
  const [id, param = ""] = hash.split("/");
  return { view: (VIEWS.some((v) => v.id === id) ? id : "overview") as ViewId, param };
}

function signOut() {
  void authSignOut({ redirectTo: "/admin/login" });
}

type QrState = { key: number; mode: "create" | "view" | "edit"; event?: DashEvent } | null;

export default function AdminApp() {
  const { view, param } = useView();
  const [menu, setMenu] = useState(false);
  const [qr, setQr] = useState<QrState>(null);
  const [settings, setSettings] = useState(false);
  // Opened from the NK Studio Android app → offer "Back to app" instead of the public website
  const inApp = useSyncExternalStore(subscribeNever, isInsideNkApp, () => false);
  const [galleryRefresh, setGalleryRefresh] = useState(0);
  const { data, error, reload } = useDashboard();
  const today = data ? todayISO(new Date(data.serverTime)) : "";

  const openCreate = useCallback(() => setQr({ key: Date.now(), mode: "create" }), []);
  const openView = useCallback((e: DashEvent) => setQr({ key: Date.now(), mode: "view", event: e }), []);
  const openEdit = useCallback((e: DashEvent) => setQr({ key: Date.now(), mode: "edit", event: e }), []);

  // Event shown in the uploader + gallery: from the URL (#uploader/<id>), else the latest event with photos
  const galleryEventId = useMemo(() => {
    if (!data?.events.length) return "";
    if (data.events.some((e) => e.id === param)) return param;
    const sorted = data.events.slice().sort((a, b) => b.eventDate.localeCompare(a.eventDate));
    return (sorted.find((e) => e.photoCount > 0) ?? sorted[0]).id;
  }, [data, param]);
  const selectGalleryEvent = useCallback((id: string) => {
    window.location.hash = `uploader/${id}`;
  }, []);

  const current = VIEWS.find((v) => v.id === view)!;
  const studio = data?.studio;

  return (
    <div className={`adm ${menu ? "is-menu" : ""}`}>
      {/* ---------------- Sidebar ---------------- */}
      <aside className="adm-side" aria-label="Studio navigation">
        <a href="#overview" className="adm-brand" onClick={() => setMenu(false)}>
          <Image src={studio?.logoUrl || "/logo-sm.png"} alt="" width={44} height={44} unoptimized={Boolean(studio?.logoUrl)} />
          <span>
            <b title={studio?.studioName}>{studio?.studioName ?? "Studio"}</b>
            <small>Studio Admin</small>
          </span>
        </a>

        <nav className="adm-nav">
          {VIEWS.map(({ id, label, icon: Icon }) => (
            <a key={id} href={`#${id}`} className={view === id ? "is-active" : ""} aria-current={view === id ? "page" : undefined} onClick={() => setMenu(false)}>
              <Icon /> <span>{label}</span>
            </a>
          ))}
        </nav>

        <a href="#plan" className="adm-storage" onClick={() => setMenu(false)}>
          <span className="adm-storage__head">
            <IconCloud /> {studio ? `${studio.planType[0]}${studio.planType.slice(1).toLowerCase()} plan` : "Storage"}
          </span>
          <Meter value={studio?.storageUsedBytes ?? 0} max={studio?.storageLimitBytes ?? 1} label="Cloud storage used" warnHigh />
          <small>
            <b>{formatBytes(studio?.storageUsedBytes ?? 0)}</b> / {studio ? formatBytes(studio.storageLimitBytes) : "—"} used
          </small>
        </a>

        <div className="adm-side__foot">
          <button type="button" className="adm-side__site" onClick={() => setSettings(true)} disabled={!data}>
            <IconSettings /> Studio settings
          </button>
          {inApp ? (
            <a href={APP_HOME_URL} className="adm-side__site">
              <IconExternal /> Back to app
            </a>
          ) : (
            <Link href="/" className="adm-side__site">
              <IconExternal /> View public website
            </Link>
          )}
          <button type="button" className="adm-side__site" onClick={signOut}>
            <IconLogout /> Sign out
          </button>
        </div>
      </aside>
      <button className="adm-scrim" aria-label="Close menu" tabIndex={menu ? 0 : -1} onClick={() => setMenu(false)} />

      {/* ---------------- Main ---------------- */}
      <div className="adm-main">
        <header className="adm-top">
          <button className="adm-icon-btn adm-top__menu" onClick={() => setMenu((m) => !m)} aria-label={menu ? "Close menu" : "Open menu"} aria-expanded={menu}>
            {menu ? <IconClose /> : <IconMenu />}
          </button>
          <div className="adm-top__title">
            <span className="adm-eyebrow">Studio Admin</span>
            <h1>{current.label}</h1>
          </div>
          <div className="adm-top__actions">
            {today && (
              <span className="adm-top__date">
                <IconCalendar /> {fmtDate(today, true)}
              </span>
            )}
            <button className="btn btn--gold btn--sm btn--glow" onClick={openCreate} disabled={!data}>
              <IconPlus /> <span>New Event</span>
            </button>
            <button type="button" className="adm-me" onClick={signOut} title="Sign out" aria-label="Sign out">
              <IconLogout />
            </button>
          </div>
        </header>

        <main className="adm-content" key={view}>
          {!data && !error && <LoadingState />}
          {!data && error && (
            <Panel eyebrow="Connection" title="Couldn't load your studio">
              <p className="adm-muted">{error}</p>
              <button className="btn btn--outline btn--sm adm-retry" onClick={() => void reload()}>
                <IconRefresh /> Try again
              </button>
            </Panel>
          )}
          {data && (
            <>
              {view === "overview" && <Overview d={data} today={today} onCreate={openCreate} onShowQr={openView} />}
              {view === "events" && <EventsView events={data.events} today={today} studioName={data.studio.studioName} onCreate={openCreate} onShowQr={openView} onEdit={openEdit} reload={reload} />}
              {view === "uploader" && (
                <div className="adm-stack">
                  <LiveGalleries events={data.events} today={today} selectedId={galleryEventId} onSelect={selectGalleryEvent} />
                  <div className="adm-grid-2 adm-grid-2--wide">
                    <RawUploader
                      events={data.events}
                      studioName={data.studio.studioName}
                      eventId={galleryEventId}
                      onEventChange={selectGalleryEvent}
                      onUploaded={() => setGalleryRefresh((n) => n + 1)}
                      reload={reload}
                    />
                    <FavoritesTracker favorites={data.favorites} events={data.events} />
                  </div>
                  <EventGallery
                    events={data.events.slice().sort((a, b) => b.eventDate.localeCompare(a.eventDate))}
                    eventId={galleryEventId}
                    onEventChange={selectGalleryEvent}
                    refreshKey={galleryRefresh}
                    reload={reload}
                  />
                </div>
              )}
              {view === "inventory" && <InventoryTable props={data.props} events={data.events} today={today} team={data.studio.team} studioName={data.studio.studioName} reload={reload} />}
              {view === "payments" && <PaymentsView events={data.events} today={today} studioName={data.studio.studioName} reload={reload} />}
              {view === "plan" && <SubscriptionView studio={data.studio} events={data.events} plans={data.plans} />}
            </>
          )}
        </main>
      </div>

      {settings && data && <StudioSettingsDialog studio={data.studio} onClose={() => setSettings(false)} onSaved={reload} />}
      {qr && data && (
        <EventQrModal
          key={qr.key}
          mode={qr.mode}
          initial={qr.event}
          today={today}
          studioName={data.studio.studioName}
          team={data.studio.team}
          onSaved={reload}
          onClose={() => setQr(null)}
        />
      )}
      <Toaster />
    </div>
  );
}

function LoadingState() {
  return (
    <div className="adm-stack" aria-busy="true" aria-label="Loading your studio">
      <div className="kpis">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="kpi adm-skeleton" />
        ))}
      </div>
      <div className="adm-grid-2">
        <div className="adm-panel adm-skeleton adm-skeleton--tall" />
        <div className="adm-panel adm-skeleton adm-skeleton--tall" />
      </div>
    </div>
  );
}

/* ======================= Overview ======================= */
function Overview({ d, today, onCreate, onShowQr }: { d: Dashboard; today: string; onCreate: () => void; onShowQr: (e: DashEvent) => void }) {
  const month = today.slice(0, 7);
  const active = d.events.filter(isActiveBooking);
  const thisMonth = active.filter((e) => e.eventDate.startsWith(month));
  const ahead = active.filter((e) => lastDateOf(e) >= today).sort((a, b) => a.eventDate.localeCompare(b.eventDate));
  const live = d.events.filter((e) => eventStatus(e, today) === "Live");
  const due = d.events.filter((e) => balanceOf(e) > 0);
  const pending = due.reduce((s, e) => s + balanceOf(e), 0);
  const hearts = d.events.reduce((s, e) => s + e.favoriteCount, 0);
  const out = d.props.filter((p) => p.status === "ON_EVENT");
  const drones = out.filter((p) => p.category === "Drone").length;
  const others = out.filter((p) => p.category !== "Drone").map((p) => p.itemName.split(" (")[0]);
  const outText = [drones ? `${drones} Drone${drones > 1 ? "s" : ""}` : "", ...others.slice(0, 2)].filter(Boolean).join(" & ") + (others.length > 2 ? ` +${others.length - 2}` : "");

  const kpis = [
    { label: "Upcoming Events", value: String(thisMonth.length), sub: `Bookings this month · ${thisMonth.filter((e) => lastDateOf(e) >= today).length} still ahead`, icon: IconCalendar, href: "#events" },
    { label: "Active Live Galleries", value: String(live.length), sub: `Events live via QR · ${hearts} heart${hearts === 1 ? "" : "s"} so far`, icon: IconQr, href: "#uploader" },
    { label: "Pending Payments", value: pkr(pending), sub: due.length ? `Due from ${due.length} client${due.length > 1 ? "s" : ""}` : "Nothing due", icon: IconWallet, href: "#payments" },
    { label: "Props Checked-Out", value: String(out.length), sub: out.length ? `${outText} on-site` : "Everything is in the studio", icon: IconDrone, href: "#inventory" },
  ];

  const requests = d.events.filter((e) => e.bookingStatus === "REQUEST");

  return (
    <div className="adm-stack">
      {requests.length > 0 && (
        <a href="#events" className="adm-alert">
          <span className="adm-alert__dot" aria-hidden />
          <span>
            <b>
              {requests.length} new booking{requests.length === 1 ? "" : "s"} from your website
            </b>{" "}
            · {requests.slice(0, 3).map((e) => e.clientName).join(", ")}
            {requests.length > 3 ? ` +${requests.length - 3}` : ""}
          </span>
          <span className="adm-alert__cta">Review &amp; confirm →</span>
        </a>
      )}
      <div className="kpis">
        {kpis.map(({ label, value, sub, icon: Icon, href }, i) => (
          <a key={label} href={href} className="kpi-link" style={{ "--i": i } as React.CSSProperties}>
            <TiltCard className="kpi" max={6}>
              <span className="kpi__icon">
                <Icon />
              </span>
              <span className="kpi__label">{label}</span>
              <strong className={`kpi__value ${value.startsWith("PKR") ? "is-money" : ""}`}>{value}</strong>
              <span className="kpi__sub">{sub}</span>
            </TiltCard>
          </a>
        ))}
      </div>

      {d.events.length === 0 && (
        <Panel eyebrow="Welcome" title={`Let's set up ${d.studio.studioName}`}>
          <p className="adm-muted">
            Create your first event to get a 6-digit gallery PIN and a printable QR standee. Then upload photos from the Live QR &amp; Raw Uploader
            and send the link to your client on WhatsApp.
          </p>
          <button className="btn btn--gold btn--sm adm-retry" onClick={onCreate}>
            <IconPlus /> Create your first event
          </button>
        </Panel>
      )}

      <div className="adm-grid-2">
        <Panel
          eyebrow="Schedule"
          title="Upcoming Events"
          actions={
            <button className="btn btn--outline btn--sm" onClick={onCreate}>
              <IconPlus /> Create Event &amp; QR
            </button>
          }
        >
          <ul className="up-events">
            {ahead.slice(0, 6).map((e) => {
              const { day, month: m } = dateParts(e.eventDate);
              return (
                <li key={e.id}>
                  <span className="adm-date">
                    <b>{day}</b>
                    {m}
                  </span>
                  <span className="up-events__body">
                    <b>{e.clientName}</b>
                    <small>
                      {e.eventType} · {e.venue}
                    </small>
                  </span>
                  {e.crew.length > 0 && <AvatarStack names={e.crew} />}
                  <button className="adm-icon-btn" onClick={() => onShowQr(e)} aria-label={`QR for ${e.clientName}`} title={`PIN ${formatPin(e.pinCode)}`}>
                    <IconQr />
                  </button>
                </li>
              );
            })}
            {ahead.length === 0 && <li className="adm-empty">No upcoming events yet.</li>}
          </ul>
        </Panel>
        <FavoritesTracker favorites={d.favorites} events={d.events} compact />
      </div>

      <div className="adm-grid-2">
        <InventoryTable props={d.props} events={d.events} today={today} compact />
        <PaymentsView events={d.events} today={today} studioName={d.studio.studioName} compact />
      </div>
    </div>
  );
}

/* ======================= Live galleries strip ======================= */
function LiveGalleries({ events, today, selectedId, onSelect }: { events: DashEvent[]; today: string; selectedId: string; onSelect: (id: string) => void }) {
  const live = useMemo(() => events.filter((e) => eventStatus(e, today) === "Live"), [events, today]);
  return (
    <Panel
      eyebrow="Live via QR"
      title={
        <>
          Active Galleries{" "}
          <Badge tone="green" pulse>
            {live.length} live
          </Badge>
        </>
      }
    >
      {live.length === 0 ? (
        <p className="adm-empty">Galleries go live as soon as you upload the first photos for an event.</p>
      ) : (
        <div className="live-strip">
          {live.map((e) => (
            <button key={e.id} className={`live-card ${e.id === selectedId ? "is-selected" : ""}`} onClick={() => onSelect(e.id)} title="Show this event's photos">
              <span className="live-card__qr">
                <QRCodeSVG value={galleryLink(e.pinCode)} size={64} marginSize={1} bgColor="#FFFFFF" fgColor="#0A0A0A" />
              </span>
              <span className="live-card__body">
                <b>{e.clientName}</b>
                <small>
                  {e.eventType} · {e.photoCount.toLocaleString("en-US")} photo{e.photoCount === 1 ? "" : "s"}
                </small>
                <span className="live-card__pin">PIN {formatPin(e.pinCode)}</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </Panel>
  );
}

/* ======================= Studio settings ======================= */
function StudioSettingsDialog({ studio, onClose, onSaved }: { studio: Dashboard["studio"]; onClose: () => void; onSaved: () => Promise<void> }) {
  const [name, setName] = useState(studio.studioName);
  const [phone, setPhone] = useState(studio.whatsappNumber ? `+${studio.whatsappNumber}` : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) return setError("Studio name is too short");
    setBusy(true);
    try {
      await api("/api/studio", { method: "PATCH", body: { studioName: name.trim(), whatsappNumber: phone.trim() || null } });
      notify("Studio profile saved ✓");
      await onSaved();
      onClose();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <Dialog open onClose={onClose} labelledBy="studio-title" className="adm-dialog adm-dialog--sm">
      <form className="adm-form" onSubmit={submit} noValidate>
        <span className="adm-eyebrow">Studio settings</span>
        <h2 id="studio-title" className="adm-panel__title">
          Your Studio Profile
        </h2>
        <p className="adm-muted">Shown in your dashboard, on QR standees, in client galleries and WhatsApp messages.</p>
        <div className={`field ${error ? "has-error" : ""}`}>
          <label htmlFor="st-name">Studio Name</label>
          <div className="field__control">
            <IconUser />
            <input id="st-name" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. NK Studio & Films" />
          </div>
        </div>
        <div className="field">
          <label htmlFor="st-phone">Studio WhatsApp</label>
          <div className="field__control">
            <IconWhatsApp />
            <input id="st-phone" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0344 0691631" />
          </div>
        </div>
        <p className="adm-dim">Login email: {studio.ownerEmail}</p>
        {error && <p className="field__error">{error}</p>}
        <div className="adm-form__actions">
          <button type="button" className="btn btn--ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn--gold" disabled={busy}>
            {busy ? <span className="spinner" aria-hidden /> : <IconCheck />} Save
          </button>
        </div>
      </form>
    </Dialog>
  );
}
