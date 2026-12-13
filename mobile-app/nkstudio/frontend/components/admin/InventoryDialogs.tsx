"use client";

import { useMemo, useState } from "react";
import Dialog from "../Dialog";
import { IconBox, IconCalendar, IconCheck, IconClock, IconEdit, IconPlus, IconTrash, IconUser, IconWhatsApp } from "../Icons";
import { api } from "@/lib/admin-client";
import { GEAR_CATEGORIES, eventOptionLabel, fmtDate } from "@/lib/admin-data";
import type { DashEvent, DashProp } from "@/lib/dashboard-types";
import { fmtTime } from "@/lib/schedule";
import type { TeamMember } from "@/lib/team";
import { notify } from "./ui";

/* ======================= Team (name + WhatsApp, + to add more) ======================= */

type MemberRow = { key: number; name: string; phone: string };
let memberSeq = 0;
const memberRow = (m?: TeamMember): MemberRow => ({ key: ++memberSeq, name: m?.name ?? "", phone: m?.phone ? `+${m.phone}` : "" });

export function TeamDialog({ team, onClose, onSaved }: { team: TeamMember[]; onClose: () => void; onSaved?: () => Promise<void> }) {
  const [rows, setRows] = useState<MemberRow[]>(() => (team.length ? team.map(memberRow) : [memberRow()]));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const setRow = (key: number, patch: Partial<MemberRow>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const filled = rows.filter((r) => r.name.trim());

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (filled.some((r) => r.name.trim().length < 2)) return setError("Each name needs at least 2 letters");
    if (filled.some((r) => r.phone && r.phone.replace(/\D/g, "").length < 10)) return setError("Check the WhatsApp numbers — e.g. 0300 1234567");
    setBusy(true);
    try {
      const members = filled.map((r) => ({ name: r.name.replace(/\s+/g, " ").trim(), phone: r.phone.trim() || null }));
      await api("/api/studio", { method: "PATCH", body: { team: members } });
      notify(`Team saved · ${members.length} member${members.length === 1 ? "" : "s"}`);
      await onSaved?.();
      onClose();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <Dialog open onClose={onClose} labelledBy="team-title" className="adm-dialog bulk-dialog">
      <form className="adm-form" onSubmit={submit} noValidate>
        <span className="adm-eyebrow">Inventory</span>
        <h2 id="team-title" className="adm-panel__title">
          Your Team
        </h2>
        <p className="adm-muted">Names appear in the cameraman dropdowns. Add a WhatsApp number to send each person their event, timings and gear in one tap.</p>

        <fieldset className="field team-rows">
          <legend>Team members ({filled.length})</legend>
          {rows.map((r, i) => (
            <div key={r.key} className="team-row">
              <div className="field">
                <div className="field__control">
                  <IconUser />
                  <input aria-label={`Member ${i + 1} name`} placeholder="Name, e.g. Waqar Bablu" value={r.name} maxLength={80} onChange={(e) => setRow(r.key, { name: e.target.value })} />
                </div>
              </div>
              <div className="field">
                <div className="field__control">
                  <IconWhatsApp />
                  <input
                    aria-label={`Member ${i + 1} WhatsApp number`}
                    inputMode="tel"
                    placeholder="0300 1234567"
                    value={r.phone}
                    maxLength={20}
                    onChange={(e) => setRow(r.key, { phone: e.target.value })}
                  />
                </div>
              </div>
              <button
                type="button"
                className="adm-icon-btn"
                aria-label={`Remove ${r.name || `member ${i + 1}`}`}
                title="Remove"
                onClick={() => setRows((rs) => (rs.length > 1 ? rs.filter((x) => x.key !== r.key) : [memberRow()]))}
              >
                <IconTrash />
              </button>
            </div>
          ))}
          <button type="button" className="btn btn--ghost btn--sm gear-rows__add" onClick={() => setRows((rs) => [...rs, memberRow()])} disabled={rows.length >= 100}>
            <IconPlus /> Add member
          </button>
        </fieldset>

        {error && <p className="field__error">{error}</p>}
        <div className="adm-form__actions">
          <button type="button" className="btn btn--ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn--gold" disabled={busy}>
            {busy ? <span className="spinner" aria-hidden /> : <IconCheck />} Save Team
          </button>
        </div>
      </form>
    </Dialog>
  );
}

/* ======================= Add / send gear (rows: gear · category · person, + to add more) ======================= */

const NEW_ITEM = "__new__";
const MANAGE_TEAM = "__team__";
const STATUS_NOTE: Record<DashProp["status"], string> = { AVAILABLE: "in studio", ON_EVENT: "on event", MAINTENANCE: "maintenance" };

/** A row is either an existing inventory item (propId) or a brand-new one (propId = NEW_ITEM). */
type ItemRow = { key: number; propId: string; itemName: string; category: string; categoryTouched: boolean; assignedTo: string };
let itemSeq = 0;
const blankItem = (hasInventory: boolean): ItemRow => ({
  key: ++itemSeq,
  propId: hasInventory ? "" : NEW_ITEM,
  itemName: "",
  category: "Camera",
  categoryTouched: false,
  assignedTo: "",
});

export function AddItemsDialog({
  props,
  crewNames,
  events,
  onManageTeam,
  onClose,
  onSaved,
}: {
  /** Current inventory — offered in each row's gear dropdown */
  props: DashProp[];
  crewNames: string[];
  events: DashEvent[];
  onManageTeam: () => void;
  onClose: () => void;
  onSaved?: () => Promise<void>;
}) {
  const hasInventory = props.length > 0;
  const [eventId, setEventId] = useState("");
  const [rows, setRows] = useState<ItemRow[]>(() => [blankItem(hasInventory)]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const byId = useMemo(() => new Map(props.map((p) => [p.id, p])), [props]);
  const groups = useMemo(() => {
    const m = new Map<string, DashProp[]>();
    for (const p of [...props].sort((a, b) => a.itemName.localeCompare(b.itemName) || (a.serial ?? "").localeCompare(b.serial ?? ""))) {
      m.set(p.category, [...(m.get(p.category) ?? []), p]);
    }
    return [...m.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [props]);
  const event = events.find((e) => e.id === eventId) ?? null;

  const setRow = (key: number, patch: Partial<ItemRow>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const pickGear = (r: ItemRow, value: string) => {
    if (value === NEW_ITEM || value === "") return setRow(r.key, { propId: value });
    const p = byId.get(value);
    setRow(r.key, { propId: value, category: p?.category ?? r.category, assignedTo: r.assignedTo || p?.assignedTo || "" });
  };

  const existing = rows.filter((r) => r.propId && r.propId !== NEW_ITEM);
  const fresh = rows.filter((r) => r.propId === NEW_ITEM && r.itemName.trim());
  const count = existing.length + fresh.length;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!count) return setError(hasInventory ? "Choose at least one item" : "Enter at least one item name");
    if (fresh.some((r) => r.itemName.trim().length < 2)) return setError("New item names need at least 2 letters");
    setBusy(true);
    try {
      const status = eventId ? ("ON_EVENT" as const) : undefined;
      // Existing gear: send it to the event / change who handles it
      for (const r of existing) {
        await api("/api/props", {
          method: "PATCH",
          body: { id: r.propId, assignedTo: r.assignedTo || null, ...(eventId ? { eventId, status } : {}) },
        });
      }
      // New gear: add to the inventory
      if (fresh.length) {
        await api("/api/props", {
          body: {
            items: fresh.map((r) => ({
              itemName: r.itemName.trim(),
              category: r.category,
              assignedTo: r.assignedTo || null,
              eventId: eventId || null,
              status: status ?? "AVAILABLE",
            })),
          },
        });
      }
      notify(event ? `${count} item${count === 1 ? "" : "s"} going to ${event.clientName}` : `${count} item${count === 1 ? "" : "s"} saved`);
      await onSaved?.();
      onClose();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <Dialog open onClose={onClose} labelledBy="add-items-title" className="adm-dialog bulk-dialog">
      <form className="adm-form" onSubmit={submit} noValidate>
        <span className="adm-eyebrow">Inventory</span>
        <h2 id="add-items-title" className="adm-panel__title">
          Add / Send Gear
        </h2>

        <div className="field">
          <label htmlFor="ai-event">Event</label>
          <div className="field__control field__control--select">
            <IconCalendar />
            <select id="ai-event" value={eventId} onChange={(e) => setEventId(e.target.value)}>
              <option value="">Keep in studio (no event)</option>
              {events.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {eventOptionLabel(ev)}
                </option>
              ))}
            </select>
          </div>
          {event && (
            <ul className="gear-when">
              {event.schedule.map((f, i) => (
                <li key={i}>
                  <IconClock /> <b>{f.type}</b> · {fmtDate(f.date, true)}
                  {f.time ? ` · ${fmtTime(f.time)}` : " · time not set"}
                </li>
              ))}
              <li className="gear-when__venue">{event.venue}</li>
            </ul>
          )}
        </div>

        <fieldset className="field gear-rows">
          <legend>Gear &amp; who handles it</legend>
          {rows.map((r, i) => {
            const n = rows.length > 1 ? ` ${i + 1}` : "";
            const isNew = r.propId === NEW_ITEM;
            const takenElsewhere = new Set(rows.filter((x) => x.key !== r.key).map((x) => x.propId));
            return (
              <div key={r.key} className={`gear-row ${isNew ? "is-new" : ""}`}>
                <div className="field gear-row__name">
                  <div className="field__control field__control--select">
                    <IconBox />
                    <select aria-label={`Gear${n}`} value={r.propId} onChange={(e) => pickGear(r, e.target.value)}>
                      {hasInventory && (
                        <option value="" disabled>
                          Choose gear…
                        </option>
                      )}
                      {groups.map(([cat, items]) => (
                        <optgroup key={cat} label={cat}>
                          {items.map((p) => (
                            <option key={p.id} value={p.id} disabled={takenElsewhere.has(p.id)}>
                              {p.itemName}
                              {p.serial ? ` ${p.serial}` : ""} — {p.status === "ON_EVENT" && p.eventLabel ? `at ${p.eventLabel}` : STATUS_NOTE[p.status]}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                      <option value={NEW_ITEM}>＋ New item (not in inventory yet)</option>
                    </select>
                  </div>
                </div>
                {isNew && (
                  <div className="field gear-row__new">
                    <div className="field__control">
                      <IconEdit />
                      <input
                        aria-label={`New item${n} name`}
                        autoFocus
                        placeholder="Name, e.g. Sony A7S III"
                        value={r.itemName}
                        maxLength={120}
                        onChange={(e) =>
                          setRow(r.key, { itemName: e.target.value, ...(r.categoryTouched ? {} : { category: guessCategory(e.target.value) }) })
                        }
                      />
                    </div>
                  </div>
                )}
                {rows.length > 1 && (
                  <button
                    type="button"
                    className="adm-icon-btn gear-row__del"
                    aria-label={`Remove row${n}`}
                    title="Remove"
                    onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}
                  >
                    <IconTrash />
                  </button>
                )}
                <div className="field gear-row__cat">
                  <div className="field__control field__control--select">
                    <IconBox />
                    <select
                      aria-label={`Gear${n} category`}
                      value={r.category}
                      disabled={!isNew}
                      onChange={(e) => setRow(r.key, { category: e.target.value, categoryTouched: true })}
                    >
                      {[...new Set([...GEAR_CATEGORIES, r.category])].map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="field gear-row__crew">
                  <div className="field__control field__control--select">
                    <IconUser />
                    <select
                      aria-label={`Gear${n} handled by`}
                      value={r.assignedTo}
                      onChange={(e) => (e.target.value === MANAGE_TEAM ? onManageTeam() : setRow(r.key, { assignedTo: e.target.value }))}
                    >
                      <option value="">Nobody yet</option>
                      {[...new Set([...crewNames, r.assignedTo].filter(Boolean))].map((p) => (
                        <option key={p}>{p}</option>
                      ))}
                      <option value={MANAGE_TEAM}>＋ Add / edit team…</option>
                    </select>
                  </div>
                </div>
              </div>
            );
          })}
          <button
            type="button"
            className="btn btn--ghost btn--sm gear-rows__add"
            onClick={() => setRows((rs) => [...rs, blankItem(hasInventory)])}
            disabled={rows.length >= 50}
          >
            <IconPlus /> Add another item
          </button>
        </fieldset>

        {error && <p className="field__error">{error}</p>}
        <div className="adm-form__actions">
          <button type="button" className="btn btn--ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn--gold" disabled={busy}>
            {busy ? <span className="spinner" aria-hidden /> : <IconCheck />}{" "}
            {event ? `Send to ${event.clientName}${count ? ` (${count})` : ""}` : `Save ${count > 1 ? `${count} items` : "item"}`}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

/* ======================= Add several items at once ======================= */

/** Best guess of the category from the item name (can be changed before saving). */
export function guessCategory(name: string) {
  const n = name.toLowerCase();
  if (/\b(drone|dji|mavic|avata|phantom)\b/.test(n)) return "Drone";
  if (/\b(lens|sigma|tamron|samyang|viltrox|yongnuo \d{2}mm)\b|\d{2,3} ?mm\b/.test(n)) return "Lens";
  if (/\b(flash|flashgun|flash gun|speedlite|godox|ad ?\d{3}|light|led|softbox|strobe)/.test(n)) return "Lighting";
  if (/\b(gimbal|ronin|crane|stabili[sz]er|tripod|monopod|slider)/.test(n)) return "Stabilizer";
  if (/\b(mic|rode|audio|recorder|lav|boya)/.test(n)) return "Audio";
  if (/\b(camera|canon|sony|nikon|fuji|fujifilm|panasonic|lumix|eos|a7\w*|a6\d{3}|\d{1,2}d)\b/.test(n)) return "Camera";
  return "Props";
}

type BulkRow = { key: number; itemName: string; qty: number; category: string };

/** "Canon RP x2", "2x Canon RP", "Flash gun ×3", "Canon RP (2)" → name + quantity */
export function parseGearLine(line: string): { itemName: string; qty: number } | null {
  let name = line.replace(/^[\s\-•*]+/, "").trim();
  let qty = 1;
  const tail = name.match(/\s*(?:[x×]\s*(\d{1,2})|\((\d{1,2})\))\s*$/i);
  const head = name.match(/^(\d{1,2})\s*[x×]\s+/i);
  if (tail && tail.index !== undefined) {
    qty = Number(tail[1] ?? tail[2]);
    name = name.slice(0, tail.index).trim();
  } else if (head) {
    qty = Number(head[1]);
    name = name.slice(head[0].length).trim();
  }
  if (name.length < 2) return null;
  return { itemName: name.slice(0, 120), qty: Math.min(20, Math.max(1, qty)) };
}

let bulkSeq = 0;

export function BulkDialog({
  crewNames,
  events,
  onClose,
  onSaved,
}: {
  crewNames: string[];
  events: DashEvent[];
  onClose: () => void;
  onSaved?: () => Promise<void>;
}) {
  const [text, setText] = useState("");
  const [rows, setRows] = useState<BulkRow[] | null>(null);
  const [eventId, setEventId] = useState("");
  const [assignedTo, setAssignedTo] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const preview = () => {
    const parsed = text
      .split(/\r?\n/)
      .map(parseGearLine)
      .filter((r): r is { itemName: string; qty: number } => Boolean(r))
      .map((r) => ({ ...r, key: ++bulkSeq, category: guessCategory(r.itemName) }));
    if (!parsed.length) return setError("Paste at least one item — one per line");
    setError("");
    setRows(parsed);
  };

  const total = rows?.reduce((s, r) => s + r.qty, 0) ?? 0;
  const setRow = (key: number, patch: Partial<BulkRow>) => setRows((rs) => rs && rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const save = async () => {
    if (!rows?.length) return;
    if (rows.some((r) => r.itemName.trim().length < 2)) return setError("Every item needs a name");
    setBusy(true);
    try {
      const items = rows.flatMap((r) =>
        Array.from({ length: r.qty }, (_, i) => ({
          itemName: r.itemName.trim(),
          category: r.category,
          serial: r.qty > 1 ? `#${i + 1}` : null,
          assignedTo: assignedTo || null,
          eventId: eventId || null,
          status: eventId ? ("ON_EVENT" as const) : ("AVAILABLE" as const),
        })),
      );
      const res = await api<{ count: number }>("/api/props", { body: { items } });
      notify(`${res.count} item${res.count === 1 ? "" : "s"} added to your inventory`);
      await onSaved?.();
      onClose();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <Dialog open onClose={onClose} labelledBy="bulk-title" className="adm-dialog bulk-dialog">
      <div className="adm-form">
        <span className="adm-eyebrow">Inventory</span>
        <h2 id="bulk-title" className="adm-panel__title">
          Add Several Items
        </h2>

        {!rows ? (
          <>
            <p className="adm-muted">
              One item per line. Add <b>x2</b>, <b>x3</b>… for more than one (they get #1, #2…). Categories are filled in for you — you can change them on the next step.
            </p>
            <div className={`field ${error ? "has-error" : ""}`}>
              <label htmlFor="bulk-text">Items</label>
              <textarea
                id="bulk-text"
                className="adm-textarea"
                rows={10}
                autoFocus
                placeholder={"DJI Air 2S\nGodox AD200\nFlash Gun x3\nCanon EOS RP x2\nSigma 85mm Lens"}
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
            </div>
            {error && <p className="field__error">{error}</p>}
            <div className="adm-form__actions">
              <button type="button" className="btn btn--ghost" onClick={onClose}>
                Cancel
              </button>
              <button type="button" className="btn btn--gold" onClick={preview}>
                Next: check items
              </button>
            </div>
          </>
        ) : (
          <>
            <ul className="bulk-list">
              {rows.map((r) => (
                <li key={r.key}>
                  <input className="adm-inline-select" value={r.itemName} aria-label="Item name" onChange={(e) => setRow(r.key, { itemName: e.target.value })} />
                  <select className="adm-inline-select" value={r.category} aria-label={`Category of ${r.itemName}`} onChange={(e) => setRow(r.key, { category: e.target.value })}>
                    {[...new Set([...GEAR_CATEGORIES, r.category])].map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                  <input
                    className="adm-inline-select bulk-list__qty"
                    type="number"
                    min={1}
                    max={20}
                    value={r.qty}
                    aria-label={`How many ${r.itemName}`}
                    onChange={(e) => setRow(r.key, { qty: Math.min(20, Math.max(1, Number(e.target.value) || 1)) })}
                  />
                  <button type="button" className="adm-icon-btn" aria-label={`Remove ${r.itemName}`} onClick={() => setRows((rs) => rs && rs.filter((x) => x.key !== r.key))}>
                    <IconTrash />
                  </button>
                </li>
              ))}
            </ul>

            <div className="field-row">
              <div className="field">
                <label htmlFor="bulk-event">Send to event (optional)</label>
                <div className="field__control field__control--select">
                  <IconBox />
                  <select id="bulk-event" value={eventId} onChange={(e) => setEventId(e.target.value)}>
                    <option value="">Keep in studio</option>
                    {events.map((ev) => (
                      <option key={ev.id} value={ev.id}>
                        {eventOptionLabel(ev)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="field">
                <label htmlFor="bulk-crew">Handled by (optional)</label>
                <div className="field__control field__control--select">
                  <IconUser />
                  <select id="bulk-crew" value={assignedTo} onChange={(e) => setAssignedTo(e.target.value)}>
                    <option value="">Nobody yet</option>
                    {crewNames.map((n) => (
                      <option key={n}>{n}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {error && <p className="field__error">{error}</p>}
            <div className="adm-form__actions">
              <button type="button" className="btn btn--ghost" onClick={() => setRows(null)} disabled={busy}>
                Back
              </button>
              <button type="button" className="btn btn--gold" onClick={() => void save()} disabled={busy || !rows.length}>
                {busy ? <span className="spinner" aria-hidden /> : <IconPlus />} Add {total} item{total === 1 ? "" : "s"}
              </button>
            </div>
          </>
        )}
      </div>
    </Dialog>
  );
}
