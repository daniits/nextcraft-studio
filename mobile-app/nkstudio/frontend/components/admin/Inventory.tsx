"use client";

import { useMemo, useState } from "react";
import Dialog from "../Dialog";
import { IconBox, IconCheck, IconEdit, IconPlus, IconSearch, IconTrash, IconUser, IconWhatsApp } from "../Icons";
import { api } from "@/lib/admin-client";
import { GEAR_CATEGORIES, eventOptionLabel, lastDateOf, waTo } from "@/lib/admin-data";
import { crewDutyMessage, type TeamMember } from "@/lib/team";
import type { DashEvent, DashProp, PropStatus } from "@/lib/dashboard-types";
import { AddItemsDialog, BulkDialog, TeamDialog } from "./InventoryDialogs";
import { Avatar, Badge, Panel, notify, type Tone } from "./ui";

const LABEL: Record<PropStatus, string> = { AVAILABLE: "Available", ON_EVENT: "On-Event", MAINTENANCE: "Maintenance" };
const TONE: Record<PropStatus, Tone> = { AVAILABLE: "green", ON_EVENT: "gold", MAINTENANCE: "red" };
const STATUSES: PropStatus[] = ["AVAILABLE", "ON_EVENT", "MAINTENANCE"];
const MANAGE_TEAM = "__manage_team__";

export function InventoryTable({
  props,
  events,
  today,
  team = [],
  studioName = "",
  reload,
  compact = false,
}: {
  props: DashProp[];
  events: DashEvent[];
  today: string;
  /** The studio's team (name + WhatsApp) */
  team?: TeamMember[];
  studioName?: string;
  reload?: () => Promise<void>;
  compact?: boolean;
}) {
  const [filter, setFilter] = useState<"All" | PropStatus>("All");
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState(false);
  const [editingItem, setEditingItem] = useState<DashProp | null>(null);
  const [bulk, setBulk] = useState(false);
  const [teamOpen, setTeamOpen] = useState(false);
  const editable = Boolean(reload) && !compact;

  /** Team first (in the order saved), then anyone else already assigned to gear */
  const crewNames = useMemo(() => {
    const names = team.map((m) => m.name);
    const others = props.map((p) => p.assignedTo).filter((n): n is string => Boolean(n) && !names.includes(n!));
    return [...names, ...[...new Set(others)].sort()];
  }, [props, team]);

  /** WhatsApp the cameraman: event, timings, venue + ALL gear they handle at that event. */
  const sendDuty = (g: DashProp) => {
    const ev = events.find((e) => e.id === g.eventId);
    if (!ev || !g.assignedTo) return;
    const person = g.assignedTo;
    const gear = props.filter((p) => p.eventId === ev.id && p.assignedTo === person).map((p) => `${p.itemName}${p.serial ? ` ${p.serial}` : ""}`);
    const phone = team.find((m) => m.name === person)?.phone ?? null;
    if (!phone) notify(`No WhatsApp number saved for ${person} — choose the chat, or add it in Team`);
    const text = crewDutyMessage({ person, clientName: ev.clientName, eventType: ev.eventType, schedule: ev.schedule, venue: ev.venue, gear, studioName });
    window.open(waTo(phone, text), "_blank", "noopener");
  };
  const eventOptions = useMemo(
    () => events.filter((e) => lastDateOf(e) >= today || props.some((p) => p.eventId === e.id)).sort((a, b) => a.eventDate.localeCompare(b.eventDate)),
    [events, props, today],
  );

  const rows = useMemo(() => {
    const term = q.trim().toLowerCase();
    return props.filter(
      (g) =>
        (filter === "All" || g.status === filter) &&
        (!term || [g.itemName, g.category, g.assignedTo ?? "", g.eventLabel ?? "", g.serial ?? "", g.note ?? ""].some((v) => v.toLowerCase().includes(term))),
    );
  }, [props, filter, q]);
  const shown = compact ? props.filter((g) => g.status !== "AVAILABLE") : rows;

  const save = async (g: DashProp, patch: Record<string, unknown>, message?: string) => {
    try {
      await api("/api/props", { method: "PATCH", body: { id: g.id, ...patch } });
      if (message) notify(message);
      await reload?.();
    } catch (e) {
      notify((e as Error).message);
    }
  };

  const remove = async (g: DashProp) => {
    if (!window.confirm(`Remove "${g.itemName}" from your inventory?`)) return;
    try {
      await api(`/api/props?id=${g.id}`, { method: "DELETE" });
      notify(`${g.itemName} removed`);
      await reload?.();
    } catch (e) {
      notify((e as Error).message);
    }
  };

  return (
    <Panel
      eyebrow="Inventory"
      title={compact ? "Gear Out & In Service" : "Props & Gear Inventory"}
      actions={
        compact ? (
          <a href="#inventory" className="adm-link">
            View all →
          </a>
        ) : (
          <>
            <button className="btn btn--ghost btn--sm" onClick={() => setTeamOpen(true)} title="Names shown in the cameraman dropdown">
              <IconUser /> Team ({team.length})
            </button>
            <button className="btn btn--ghost btn--sm" onClick={() => setBulk(true)}>
              <IconPlus /> Add several
            </button>
            <button className="btn btn--gold btn--sm" onClick={() => setAdding(true)}>
              <IconPlus /> Add Item
            </button>
          </>
        )
      }
    >
      {!compact && props.length > 0 && (
        <div className="adm-toolbar">
          <div className="adm-chips" role="tablist" aria-label="Filter by status">
            {(["All", ...STATUSES] as const).map((s) => (
              <button key={s} role="tab" aria-selected={filter === s} className={filter === s ? "is-active" : ""} onClick={() => setFilter(s)}>
                {s === "All" ? "All" : LABEL[s]} <span>{s === "All" ? props.length : props.filter((g) => g.status === s).length}</span>
              </button>
            ))}
          </div>
          <label className="adm-search">
            <IconSearch />
            <input placeholder="Search gear, crew or event" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search inventory" />
          </label>
        </div>
      )}

      <div className="adm-table-wrap">
        <table className="adm-table">
          <thead>
            <tr>
              <th>Equipment</th>
              {!compact && <th>Category</th>}
              <th>Status</th>
              {!compact && <th>Assigned Cameraman</th>}
              <th>Event / Note</th>
              {editable && <th aria-label="Actions" />}
            </tr>
          </thead>
          <tbody>
            {shown.map((g) => (
              <tr key={g.id}>
                <td>
                  <span className="adm-strong">{g.itemName}</span>
                  <span className="adm-sub">{compact ? g.assignedTo || g.serial || g.category : g.serial || "—"}</span>
                </td>
                {!compact && <td className="adm-muted">{g.category}</td>}
                <td>
                  {editable ? (
                    <select
                      className={`adm-status adm-status--${TONE[g.status]}`}
                      value={g.status}
                      aria-label={`Status of ${g.itemName}`}
                      onChange={(e) => void save(g, { status: e.target.value }, `${g.itemName} → ${LABEL[e.target.value as PropStatus]}`)}
                    >
                      {STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {LABEL[s]}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <Badge tone={TONE[g.status]}>{LABEL[g.status]}</Badge>
                  )}
                </td>
                {!compact && (
                  <td>
                    {editable ? (
                      <span className="adm-assignee">
                        {g.assignedTo && <Avatar name={g.assignedTo} size={28} />}
                        <select
                          className="adm-inline-select"
                          value={g.assignedTo ?? ""}
                          aria-label={`Cameraman for ${g.itemName}`}
                          onChange={(e) => {
                            if (e.target.value === MANAGE_TEAM) return setTeamOpen(true);
                            void save(g, { assignedTo: e.target.value || null });
                          }}
                        >
                          <option value="">Unassigned</option>
                          {crewNames.map((n) => (
                            <option key={n} value={n}>
                              {n}
                            </option>
                          ))}
                          <option value={MANAGE_TEAM}>＋ Add / edit team…</option>
                        </select>
                      </span>
                    ) : g.assignedTo ? (
                      <span className="adm-assignee">
                        <Avatar name={g.assignedTo} size={28} /> {g.assignedTo}
                      </span>
                    ) : (
                      <span className="adm-dim">—</span>
                    )}
                  </td>
                )}
                <td className="adm-muted">
                  {editable && g.status !== "MAINTENANCE" ? (
                    <select
                      className="adm-inline-select"
                      value={g.eventId ?? ""}
                      aria-label={`Event for ${g.itemName}`}
                      onChange={(e) => {
                        const eventId = e.target.value || null;
                        void save(g, { eventId, status: eventId ? "ON_EVENT" : "AVAILABLE" });
                      }}
                    >
                      <option value="">In studio</option>
                      {eventOptions.map((ev) => (
                        <option key={ev.id} value={ev.id}>
                          {eventOptionLabel(ev)}
                        </option>
                      ))}
                    </select>
                  ) : editable ? (
                    <input
                      className="adm-inline-select"
                      defaultValue={g.note ?? ""}
                      key={g.note ?? ""}
                      placeholder="What's being fixed?"
                      aria-label={`Maintenance note for ${g.itemName}`}
                      onBlur={(e) => {
                        const v = e.target.value.trim();
                        if (v !== (g.note ?? "")) void save(g, { note: v || null });
                      }}
                      onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
                    />
                  ) : (
                    (g.status === "MAINTENANCE" ? g.note : g.eventLabel) || "In studio"
                  )}
                </td>
                {editable && (
                  <td className="adm-right adm-nowrap">
                    {g.assignedTo && g.eventId && (
                      <button
                        className="adm-icon-btn adm-icon-btn--wa"
                        onClick={() => sendDuty(g)}
                        aria-label={`WhatsApp ${g.assignedTo} their duty`}
                        title={`WhatsApp ${g.assignedTo}: event, time & gear`}
                      >
                        <IconWhatsApp />
                      </button>
                    )}
                    <button className="adm-icon-btn" onClick={() => setEditingItem(g)} aria-label={`Edit ${g.itemName}`} title="Edit item">
                      <IconEdit />
                    </button>
                    <button className="adm-icon-btn" onClick={() => void remove(g)} aria-label={`Remove ${g.itemName}`} title="Remove item">
                      <IconTrash />
                    </button>
                  </td>
                )}
              </tr>
            ))}
            {shown.length === 0 && (
              <tr>
                <td colSpan={6} className="adm-empty">
                  {compact
                    ? "All gear is in the studio."
                    : props.length
                      ? "Nothing matches."
                      : "No gear yet — add your cameras, drones and props with “Add Item”."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {adding && <AddItemsDialog props={props} crewNames={crewNames} events={eventOptions} onManageTeam={() => setTeamOpen(true)} onClose={() => setAdding(false)} onSaved={reload} />}
      {bulk && <BulkDialog crewNames={crewNames} events={eventOptions} onClose={() => setBulk(false)} onSaved={reload} />}
      {teamOpen && <TeamDialog team={team} onClose={() => setTeamOpen(false)} onSaved={reload} />}
      {editingItem && <ItemDialog item={editingItem} crewNames={crewNames} events={eventOptions} onClose={() => setEditingItem(null)} onSaved={reload} />}
    </Panel>
  );
}

/** Edit one item (adding new items uses AddItemsDialog). */
function ItemDialog({
  item,
  crewNames,
  events,
  onClose,
  onSaved,
}: {
  item: DashProp;
  crewNames: string[];
  events: DashEvent[];
  onClose: () => void;
  onSaved?: () => Promise<void>;
}) {
  const [eventId, setEventId] = useState(item.eventId ?? "");
  const [form, setForm] = useState({
    itemName: item?.itemName ?? "",
    category: item?.category ?? "Camera",
    serial: item?.serial ?? "",
    assignedTo: item?.assignedTo ?? "",
    note: item?.note ?? "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.itemName.trim().length < 2) return setError("Enter the item name");
    setBusy(true);
    try {
      const fields = {
        itemName: form.itemName.trim(),
        category: form.category,
        serial: form.serial.trim() || null,
        assignedTo: form.assignedTo.trim() || null,
        note: form.note.trim() || null,
        eventId: eventId || null,
        // Linked to an event → On-Event; unlinked from one → back in the studio
        ...(eventId ? { status: "ON_EVENT" as const } : item.status === "ON_EVENT" ? { status: "AVAILABLE" as const } : {}),
      };
      await api("/api/props", { method: "PATCH", body: { id: item.id, ...fields } });
      notify(`${fields.itemName} updated ✓`);
      await onSaved?.();
      onClose();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <Dialog open onClose={onClose} labelledBy="add-item-title" className="adm-dialog adm-dialog--sm">
      <form className="adm-form" onSubmit={submit} noValidate>
        <span className="adm-eyebrow">Inventory</span>
        <h2 id="add-item-title" className="adm-panel__title">
          Edit Item
        </h2>
        <div className={`field ${error ? "has-error" : ""}`}>
          <label htmlFor="ai-name">Item Name</label>
          <div className="field__control">
            <IconBox />
            <input id="ai-name" autoFocus placeholder="e.g. Sony A7S III" value={form.itemName} onChange={(e) => setForm({ ...form, itemName: e.target.value })} />
          </div>
        </div>
        <div className="field-row">
          <div className="field">
            <label htmlFor="ai-cat">Category</label>
            <div className="field__control field__control--select">
              <IconBox />
              <select id="ai-cat" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                {[...new Set([...GEAR_CATEGORIES, form.category])].map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="field">
            <label htmlFor="ai-serial">Serial No.</label>
            <div className="field__control">
              <IconBox />
              <input id="ai-serial" placeholder="e.g. Body #2 · SN 4519" value={form.serial} onChange={(e) => setForm({ ...form, serial: e.target.value })} />
            </div>
          </div>
        </div>
        <div className="field">
          <label htmlFor="ai-crew">Usually handled by</label>
          <div className="field__control field__control--select">
            <IconUser />
            <select id="ai-crew" value={form.assignedTo} onChange={(e) => setForm({ ...form, assignedTo: e.target.value })}>
              <option value="">Nobody yet</option>
              {[...new Set([...crewNames, form.assignedTo].filter(Boolean))].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </div>
        </div>
        <div className="field">
          <label htmlFor="ai-event">Event</label>
          <div className="field__control field__control--select">
            <IconBox />
            <select id="ai-event" value={eventId} onChange={(e) => setEventId(e.target.value)}>
              <option value="">In studio (no event)</option>
              {events.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {eventOptionLabel(ev)}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="field">
          <label htmlFor="ai-note">Note</label>
          <div className="field__control">
            <IconBox />
            <input id="ai-note" placeholder="e.g. Battery grip, 2 spare batteries" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
          </div>
        </div>
        {error && <p className="field__error">{error}</p>}
        <div className="adm-form__actions">
          <button type="button" className="btn btn--ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn--gold" disabled={busy}>
            {busy ? <span className="spinner" aria-hidden /> : <IconCheck />} Save Changes
          </button>
        </div>
      </form>
    </Dialog>
  );
}
