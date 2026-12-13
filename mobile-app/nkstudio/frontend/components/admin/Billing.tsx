"use client";

import { useState } from "react";
import Dialog from "../Dialog";
import { IconCheck, IconCloud, IconCrown, IconWallet, IconWhatsApp } from "../Icons";
import { api } from "@/lib/admin-client";
import { PLAN_FEATURES, PLAN_PRICES, balanceOf, isActiveBooking, fmtDate, formatBytes, payState, pkr, waTo, type PayState } from "@/lib/admin-data";
import type { DashEvent, DashPlan, DashStudio } from "@/lib/dashboard-types";
import { openExternal } from "@/lib/native";
import { Badge, Meter, Panel, notify, type Tone } from "./ui";

const TONE: Record<PayState, Tone> = { Paid: "green", Partial: "gold", Unpaid: "amber", Overdue: "red", "No bill": "muted" };

/* ======================= Payments & Billing ======================= */
export function PaymentsView({
  events,
  today,
  studioName,
  reload,
  compact = false,
}: {
  events: DashEvent[];
  today: string;
  studioName: string;
  reload?: () => Promise<void>;
  compact?: boolean;
}) {
  const [editing, setEditing] = useState<DashEvent | null>(null);
  // Bookings the client cancelled don't count towards billing
  events = events.filter(isActiveBooking);
  const billed = events.reduce((s, e) => s + (e.totalAmount ?? 0), 0);
  const collected = events.reduce((s, e) => s + e.paidAmount, 0);
  const due = events.reduce((s, e) => s + balanceOf(e), 0);
  const rows = (compact ? events.filter((e) => balanceOf(e) > 0) : events).slice().sort((a, b) => {
    const order = (e: DashEvent) => ["Overdue", "Partial", "Unpaid", "No bill", "Paid"].indexOf(payState(e, today));
    return order(a) - order(b) || a.eventDate.localeCompare(b.eventDate);
  });

  const remind = (e: DashEvent) => {
    const msg = [
      `Assalam o Alaikum ${e.clientName},`,
      ``,
      `A gentle reminder from ${studioName}: ${pkr(balanceOf(e))} is remaining for your ${e.eventType} booking on ${fmtDate(e.eventDate)}.`,
      `Your full-resolution downloads unlock as soon as the balance is cleared.`,
      ``,
      `JazakAllah — ${studioName}`,
    ].join("\n");
    openExternal(waTo(e.clientPhone, msg));
  };

  const markPaid = async (e: DashEvent) => {
    try {
      await api("/api/events", { method: "PATCH", body: { id: e.id, markPaid: true } });
      notify(`${e.clientName} marked as paid · downloads unlocked`);
      await reload?.();
    } catch (err) {
      notify((err as Error).message);
    }
  };

  return (
    <Panel
      eyebrow="Billing"
      title={compact ? "Payments Due" : "Payments & Billing"}
      actions={
        compact ? (
          <a href="#payments" className="adm-link">
            View all →
          </a>
        ) : undefined
      }
    >
      {!compact && (
        <div className="pay-sum">
          <div>
            <span>Total billed</span>
            <b>{pkr(billed)}</b>
          </div>
          <div>
            <span>Collected</span>
            <b className="is-green">{pkr(collected)}</b>
          </div>
          <div>
            <span>Outstanding</span>
            <b className="gold-text">{pkr(due)}</b>
          </div>
        </div>
      )}
      <div className="adm-table-wrap">
        <table className="adm-table">
          <thead>
            <tr>
              <th>Client</th>
              {!compact && <th>Bill</th>}
              {!compact && <th>Paid</th>}
              <th>Balance</th>
              <th>Status</th>
              <th aria-label="Actions" />
            </tr>
          </thead>
          <tbody>
            {rows.map((e) => {
              const s = payState(e, today);
              const balance = balanceOf(e);
              return (
                <tr key={e.id}>
                  <td>
                    <span className="adm-strong">{e.clientName}</span>
                    <span className="adm-sub">
                      {e.eventType} · {fmtDate(e.eventDate)}
                    </span>
                  </td>
                  {!compact && <td className="adm-num adm-muted">{e.totalAmount === null ? "—" : pkr(e.totalAmount)}</td>}
                  {!compact && (
                    <td>
                      <span className="adm-num">{pkr(e.paidAmount)}</span>
                      {e.totalAmount !== null && <Meter value={e.paidAmount} max={e.totalAmount || 1} label={`${e.clientName} paid`} />}
                    </td>
                  )}
                  <td className={balance ? "adm-num adm-strong adm-nowrap" : "adm-num adm-dim"}>
                    {balance ? pkr(balance) : "—"}
                    {compact && e.totalAmount !== null && <Meter value={e.paidAmount} max={e.totalAmount || 1} label={`${e.clientName} paid`} />}
                  </td>
                  <td>
                    <Badge tone={TONE[s]}>{s}</Badge>
                  </td>
                  <td className="adm-right adm-nowrap">
                    {balance > 0 && (
                      <button className="adm-icon-btn" onClick={() => remind(e)} aria-label={`Send WhatsApp reminder to ${e.clientName}`} title="WhatsApp reminder">
                        <IconWhatsApp />
                      </button>
                    )}
                    {!compact && reload && (
                      <>
                        <button className="adm-icon-btn" onClick={() => setEditing(e)} aria-label={`Edit bill for ${e.clientName}`} title={e.totalAmount === null ? "Add bill" : "Record payment / edit bill"}>
                          <IconWallet />
                        </button>
                        {e.paymentStatus !== "PAID" && (
                          <button className="adm-icon-btn" onClick={() => void markPaid(e)} aria-label={`Mark ${e.clientName} as paid`} title="Mark fully paid">
                            <IconCheck />
                          </button>
                        )}
                      </>
                    )}
                  </td>
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr>
                <td colSpan={6} className="adm-empty">
                  {compact ? "No payments due 🎉" : "No events yet — bills appear here once you create events."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {editing && <BillDialog event={editing} onClose={() => setEditing(null)} onSaved={reload} />}
    </Panel>
  );
}

function BillDialog({ event, onClose, onSaved }: { event: DashEvent; onClose: () => void; onSaved?: () => Promise<void> }) {
  const [total, setTotal] = useState(event.totalAmount === null ? "" : String(event.totalAmount));
  const [received, setReceived] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const t = total === "" ? null : Number(total);
  const after = event.paidAmount + (Number(received) || 0);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (t !== null && after > t) return setError("Received amount is more than the total");
    setBusy(true);
    try {
      await api("/api/events", { method: "PATCH", body: { id: event.id, totalAmount: t, addPayment: Number(received) || undefined } });
      notify(received ? `${pkr(Number(received))} recorded for ${event.clientName}` : "Bill updated");
      await onSaved?.();
      onClose();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <Dialog open onClose={onClose} labelledBy="bill-title" className="adm-dialog adm-dialog--sm">
      <form className="adm-form" onSubmit={submit} noValidate>
        <span className="adm-eyebrow">
          {event.eventType} · {fmtDate(event.eventDate)}
        </span>
        <h2 id="bill-title" className="adm-panel__title">
          {event.clientName}
        </h2>
        <p className="adm-muted">Received so far: {pkr(event.paidAmount)}</p>
        <div className="field-row">
          <div className="field">
            <label htmlFor="bill-total">Package Total (PKR)</label>
            <div className="field__control">
              <IconWallet />
              <input id="bill-total" inputMode="numeric" autoFocus value={total} placeholder="e.g. 250000" onChange={(e) => setTotal(e.target.value.replace(/[^\d]/g, ""))} />
            </div>
          </div>
          <div className="field">
            <label htmlFor="bill-received">New Payment Received</label>
            <div className="field__control">
              <IconWallet />
              <input id="bill-received" inputMode="numeric" value={received} placeholder="e.g. 50000" onChange={(e) => setReceived(e.target.value.replace(/[^\d]/g, ""))} />
            </div>
          </div>
        </div>
        {t !== null && (
          <p className="adm-muted">
            After saving: {pkr(after)} received · {after >= t ? "fully paid — downloads unlock" : `${pkr(t - after)} remaining`}
          </p>
        )}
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

/* ======================= SaaS Subscription ======================= */
export function SubscriptionView({ studio, events, plans }: { studio: DashStudio; events: DashEvent[]; plans: DashPlan[] }) {
  const used = studio.storageUsedBytes;
  const byEvent = events.filter((e) => e.storageBytes > 0).sort((a, b) => b.storageBytes - a.storageBytes);
  const max = Math.max(1, ...byEvent.map((e) => e.storageBytes));
  const currentName = plans.find((p) => p.planType === studio.planType)?.name ?? studio.planType;

  return (
    <div className="adm-stack">
      <Panel
        eyebrow="Your Plan"
        title={
          <>
            {currentName}{" "}
            <Badge tone="gold">
              <IconCrown /> Active
            </Badge>
          </>
        }
      >
        <div className="plan-usage">
          <div className="plan-usage__big">
            <IconCloud />
            <div>
              <b>
                {formatBytes(used)} <span>/ {formatBytes(studio.storageLimitBytes)}</span>
              </b>
              <small>
                {((used / studio.storageLimitBytes) * 100).toFixed(used ? 1 : 0)}% of cloud storage used · {events.reduce((s, e) => s + e.photoCount, 0).toLocaleString("en-US")} photos
              </small>
            </div>
          </div>
          <Meter value={used} max={studio.storageLimitBytes} label="Storage used" warnHigh />
          {byEvent.length > 0 ? (
            <ul className="plan-breakdown">
              {byEvent.slice(0, 8).map((e) => (
                <li key={e.id}>
                  <span>
                    {e.clientName} · {e.eventType}
                  </span>
                  <span className="plan-breakdown__bar">
                    <i style={{ width: `${(e.storageBytes / max) * 100}%` }} />
                  </span>
                  <b>{formatBytes(e.storageBytes)}</b>
                </li>
              ))}
            </ul>
          ) : (
            <p className="adm-muted">No photos uploaded yet.</p>
          )}
        </div>
      </Panel>

      <div className="plans">
        {plans.map((p) => {
          const current = p.planType === studio.planType;
          return (
            <article key={p.planType} className={`plan ${current ? "is-current" : ""}`}>
              {current && <span className="plan__tag">Current plan</span>}
              <h3>{p.name}</h3>
              <p className="plan__price">
                {PLAN_PRICES[p.planType] ? pkr(PLAN_PRICES[p.planType]) : "Free"} {PLAN_PRICES[p.planType] ? <span>/ month</span> : null}
              </p>
              <p className="plan__meta">{formatBytes(p.storageBytes)} cloud storage</p>
              <ul>
                {PLAN_FEATURES[p.planType].map((f) => (
                  <li key={f}>
                    <IconCheck /> {f}
                  </li>
                ))}
              </ul>
              <button className={`btn btn--block ${current ? "btn--ghost" : "btn--outline"}`} disabled={current} onClick={() => notify("Plan changes will be available once billing is connected")}>
                {current ? "Your plan" : "Upgrade"}
              </button>
            </article>
          );
        })}
      </div>
    </div>
  );
}
