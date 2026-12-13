"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { SITE, whatsappLink } from "@/lib/config";
import { isNativeApp, openExternal } from "@/lib/native";
import {
  CUSTOM_PACKAGE,
  DRONE_PER_FUNCTION,
  PACKAGES,
  crewLabel,
  customFunctionPrice,
  packageById,
  quoteBooking,
  pkr,
  type PackageFunction,
  type PackageId,
} from "@/lib/packages";
import { PREFILL_EVENT, type PrefillDetail } from "./PackageCta";
import { IconCalendar, IconCheck, IconClose, IconDrone, IconPin, IconPlus, IconSparkle, IconUser, IconWhatsApp } from "./Icons";

const CUSTOM_TYPES = ["Mehndi", "Barat", "Walima", "Nikkah", "Dholki", "Engagement", "Bridal Shoot", "Other"];
const CREW_OPTIONS = [0, 1, 2, 3, 4];
/** Drones per function — each one costs DRONE_PER_FUNCTION for that function */
const DRONE_OPTIONS = [0, 1, 2, 3];
const droneLabel = (n: number) => `${n} Drone${n === 1 ? "" : "s"}`;

type Row = { key: number; type: string; custom: string; date: string; time: string; photographers: number; videographers: number; drones: number };
type Errors = Partial<Record<"name" | "phone" | "location" | "functions", string>>;

let rowSeq = 0;
const rowFrom = (f: PackageFunction, keep?: Row): Row => ({
  key: ++rowSeq,
  type: f.type,
  custom: "",
  date: keep?.date ?? "",
  time: keep?.time ?? "",
  photographers: f.crew.photographers,
  videographers: f.crew.videographers,
  drones: keep?.drones ?? 0,
});

const subscribe = () => () => {};
function todayISO() {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
}

function prettyDate(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "long", year: "numeric" });
}

function prettyTime(t: string) {
  const [h, m] = t.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

const rowType = (r: Row) => (r.type === "Other" ? r.custom.trim() : r.type);

export default function BookingForm() {
  const [pkgId, setPkgId] = useState<PackageId>("royal");
  const [rows, setRows] = useState<Row[]>(() => packageById("royal")!.functions.map((f) => rowFrom(f)));
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [location, setLocation] = useState(SITE.city);
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [honeypot, setHoneypot] = useState("");
  /** After submit: the booking reference (null if it couldn't be saved online) + the WhatsApp text */
  const [result, setResult] = useState<{ reference: string | null; message: string; whatsappSent: boolean } | null>(null);
  const minDate = useSyncExternalStore(subscribe, todayISO, () => undefined);

  const pkg = packageById(pkgId);
  const isCustom = pkgId === "custom";

  /** Switch package — keeps dates already entered for the same function. */
  const choose = (id: PackageId) => {
    setPkgId(id);
    setErrors({});
    setRows((current) => {
      const byType = new Map(current.map((r) => [rowType(r), r]));
      const deal = packageById(id);
      if (deal) return deal.functions.map((f) => rowFrom(f, byType.get(f.type)));
      // Custom: start from what's on screen, now editable
      return current.map((r) => ({ ...r, key: ++rowSeq }));
    });
  };

  useEffect(() => {
    const onPrefill = (e: Event) => choose((e as CustomEvent<PrefillDetail>).detail.pkgId);
    window.addEventListener(PREFILL_EVENT, onPrefill);
    return () => window.removeEventListener(PREFILL_EVENT, onPrefill);
  }, []);

  const setRow = (key: number, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const addRow = () =>
    setRows((rs) => [
      ...rs,
      { key: ++rowSeq, type: "Nikkah", custom: "", date: "", time: "", photographers: 1, videographers: 1, drones: 0 },
    ]);

  /** Total drone-functions, e.g. 2 drones at Barat + 1 at Walima = 3 × PKR 5,000 */
  const { drones, total } = quoteBooking(pkgId, rows);

  const validate = (): Errors => {
    const e: Errors = {};
    if (name.trim().length < 2) e.name = "Please enter your name.";
    const digits = phone.replace(/\D/g, "");
    if (digits.length < 10 || digits.length > 13) e.phone = "Please enter your WhatsApp number, e.g. 0300 1234567.";
    if (!location.trim()) e.location = "Please enter the venue or city.";
    if (!rows.length) e.functions = "Add at least one function.";
    else if (rows.some((r) => rowType(r).length < 2)) e.functions = "Please name every function.";
    else if (rows.some((r) => !r.date)) e.functions = "Please choose a date for every function.";
    else if (minDate && rows.some((r) => r.date < minDate)) e.functions = "Please choose future dates.";
    else if (rows.some((r) => r.photographers + r.videographers === 0)) e.functions = "Each function needs at least one photographer or videographer.";
    return e;
  };

  const buildMessage = (reference: string | null) => {
    const sorted = [...rows].sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time));
    return [
      `Assalam o Alaikum ${SITE.name}! I'd like to book 📸`,
      ``,
      ...(reference ? [`*Booking ref:* ${reference}`] : []),
      `*Package:* ${pkg ? `${pkg.name} (${pkg.deal}) — ${pkr(pkg.price)}` : `${CUSTOM_PACKAGE.name} (custom)`}`,
      `*Name:* ${name.trim()}`,
      `*WhatsApp:* ${phone.trim()}`,
      `*Venue:* ${location.trim()}`,
      ``,
      `*Functions:*`,
      ...sorted.map(
        (r) =>
          `• ${rowType(r)} — ${prettyDate(r.date)}${r.time ? `, ${prettyTime(r.time)}` : ""} · ${crewLabel(r)}${r.drones ? ` · ${droneLabel(r.drones)} (${pkr(r.drones * DRONE_PER_FUNCTION)})` : ""}`,
      ),
      ...(drones ? [``, `*Drone charges:* ${drones} × ${pkr(DRONE_PER_FUNCTION)} = ${pkr(drones * DRONE_PER_FUNCTION)}`] : []),
      `*${isCustom ? "Estimated total" : "Total"}:* ${pkr(total)}`,
      ``,
      `Please confirm my booking and share the advance payment details. JazakAllah!`,
    ].join("\n");
  };

  /** Saves the booking in the studio dashboard, then offers the WhatsApp message (works offline too). */
  const onSubmit = async (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const e = validate();
    setErrors(e);
    setSubmitError("");
    if (Object.keys(e).length) {
      document.getElementById(e.name ? "bk-name" : e.phone ? "bk-phone" : e.location ? "bk-location" : "bk-functions")?.scrollIntoView({ block: "center", behavior: "smooth" });
      return;
    }

    setBusy(true);
    let reference: string | null = null;
    let whatsappSent = false;
    try {
      const res = await fetch(`${isNativeApp() ? SITE.url : ""}/api/bookings`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pkgId,
          name: name.trim(),
          phone: phone.trim(),
          venue: location.trim(),
          functions: rows.map((r) => ({
            type: rowType(r),
            date: r.date,
            time: r.time || null,
            photographers: r.photographers,
            videographers: r.videographers,
            drones: r.drones,
          })),
          website: honeypot,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        reference = data.reference ?? null;
        whatsappSent = Boolean(data.whatsappSent);
      }
      else if (res.status === 422 || res.status === 429) {
        // Something the client can fix (or slow down) — keep them on the form
        setSubmitError(data.details?.[0]?.message ?? data.error ?? "Please check your booking details.");
        setBusy(false);
        return;
      }
      // Other errors (server not set up, offline…): still let them book on WhatsApp
    } catch {
      /* offline — WhatsApp only */
    }
    setResult({ reference, message: buildMessage(reference), whatsappSent });
    setBusy(false);
    document.getElementById("book")?.scrollIntoView({ block: "start", behavior: "smooth" });
  };

  return (
    <section id="book" className="section book">
      <div className="container book__grid">
        <div className="book__intro" data-reveal>
          <span className="eyebrow">Direct Booking</span>
          <h2 className="section__title">
            Book your dates <span className="gold-text">in one minute</span>
          </h2>
          <p className="section__lead">
            Choose a package, add your Mehndi, Barat &amp; Walima dates and see your total instantly. Your complete booking goes straight to our
            WhatsApp.
          </p>
          <ul className="book__points">
            <li>
              <IconSparkle /> Clear prices — no hidden charges
            </li>
            <li>
              <IconPin /> Rajanpur, D.G. Khan, Multan &amp; destination events
            </li>
            <li>
              <IconCalendar /> Flexible advance &amp; easy instalments
            </li>
          </ul>
        </div>

        {/* The reveal animation sits on this wrapper: it stays mounted while the form and the
            "booking received" panel swap inside it (new [data-reveal] elements would stay invisible). */}
        <div className="book__side" data-reveal style={{ "--d": "120ms" } as React.CSSProperties}>
        {result ? (
          <div className="book__form bk-done" role="status">
            <span className="bk-done__icon">
              <IconCheck />
            </span>
            <h3 className="bk-done__title">{result.reference ? (result.whatsappSent ? "Check your WhatsApp!" : "One last step!") : "Almost done!"}</h3>
            {result.reference ? (
              <>
                <p className="bk-done__text">
                  Your booking is saved — reference <b>{result.reference}</b> · {pkr(total)}
                </p>
                {result.whatsappSent ? (
                  <ol className="bk-done__steps">
                    <li>
                      We&rsquo;ve sent your booking details to your WhatsApp <b>{phone.trim()}</b>.
                    </li>
                    <li>
                      Check them and tap <b>Yes, confirm</b>.
                    </li>
                    <li>{SITE.name} confirms your dates and sends the advance details and your gallery PIN on WhatsApp.</li>
                  </ol>
                ) : (
                  <ol className="bk-done__steps">
                    <li>
                      Tap <b>Confirm on WhatsApp</b> and press send.
                    </li>
                    <li>
                      Check your booking details in the reply and tap <b>✅ Confirm booking</b>.
                    </li>
                    <li>{SITE.name} confirms your dates and sends the advance details and your gallery PIN on WhatsApp.</li>
                  </ol>
                )}
              </>
            ) : (
              <p className="bk-done__text">We couldn&rsquo;t save it online just now — send it on WhatsApp and we&rsquo;ll book it for you.</p>
            )}
            <button
              type="button"
              className={`btn btn--block btn--wa ${result.whatsappSent ? "btn--outline" : "btn--gold btn--lg"}`}
              onClick={() =>
                openExternal(
                  result.reference
                    ? `https://wa.me/${SITE.whatsappBotNumber}?text=${encodeURIComponent(`Confirm my booking ${result.reference}`)}`
                    : whatsappLink(result.message),
                )
              }
            >
              <IconWhatsApp /> {result.reference ? (result.whatsappSent ? "Didn't get it? Confirm on WhatsApp" : "Confirm on WhatsApp") : "Send on WhatsApp"}
            </button>
            {result.reference && <p className="bk-done__hint">Your dates are held for you once you confirm on WhatsApp.</p>}
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => setResult(null)}>
              Make another booking
            </button>
          </div>
        ) : (
        <form className="book__form" noValidate onSubmit={onSubmit}>
          <p className="bk-step">
            <span>1</span> Choose your package
          </p>
          <div className="bk-pkgs" role="radiogroup" aria-label="Package">
            {[...PACKAGES, { id: "custom" as const, name: CUSTOM_PACKAGE.name, price: 0, deal: "Custom" }].map((p) => (
              <label key={p.id} className={`bk-pkg ${pkgId === p.id ? "is-active" : ""}`}>
                <input type="radio" name="package" value={p.id} checked={pkgId === p.id} onChange={() => choose(p.id)} />
                <span className="bk-pkg__deal">{p.deal}</span>
                <b className="bk-pkg__name">{p.name}</b>
                <span className="bk-pkg__price">{p.price ? pkr(p.price) : "Pick crew & days"}</span>
                <span className="bk-pkg__tick" aria-hidden>
                  <IconCheck />
                </span>
              </label>
            ))}
          </div>

          <p className="bk-step">
            <span>2</span> Your details
          </p>
          <div className="field-row">
            <div className={`field ${errors.name ? "has-error" : ""}`}>
              <label htmlFor="bk-name">Your Name</label>
              <div className="field__control">
                <IconUser />
                <input
                  id="bk-name"
                  name="name"
                  autoComplete="name"
                  placeholder="e.g. Ahmed Raza"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  aria-invalid={!!errors.name}
                  aria-describedby={errors.name ? "bk-name-err" : undefined}
                />
              </div>
              {errors.name && (
                <p className="field__error" id="bk-name-err">
                  {errors.name}
                </p>
              )}
            </div>
            <div className={`field ${errors.phone ? "has-error" : ""}`}>
              <label htmlFor="bk-phone">Your WhatsApp Number</label>
              <div className="field__control">
                <IconWhatsApp />
                <input
                  id="bk-phone"
                  name="phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="0300 1234567"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  aria-invalid={!!errors.phone}
                  aria-describedby={errors.phone ? "bk-phone-err" : undefined}
                />
              </div>
              {errors.phone && (
                <p className="field__error" id="bk-phone-err">
                  {errors.phone}
                </p>
              )}
            </div>
          </div>
          <div className="field-row field-row--single">
            <div className={`field ${errors.location ? "has-error" : ""}`}>
              <label htmlFor="bk-location">Venue / City</label>
              <div className="field__control">
                <IconPin />
                <input
                  id="bk-location"
                  name="location"
                  autoComplete="address-level2"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  aria-invalid={!!errors.location}
                  aria-describedby={errors.location ? "bk-location-err" : undefined}
                />
              </div>
              {errors.location && (
                <p className="field__error" id="bk-location-err">
                  {errors.location}
                </p>
              )}
            </div>
          </div>

          <p className="bk-step">
            <span>3</span> {isCustom ? "Your functions, crew & timings" : "Dates & timings"}
          </p>
          <div className={`bk-fns ${errors.functions ? "has-error" : ""}`} id="bk-functions">
            {rows.map((r, i) => (
              <div key={r.key} className="bk-fn">
                <div className="bk-fn__head">
                  {isCustom ? (
                    <select aria-label={`Function ${i + 1}`} value={r.type} onChange={(e) => setRow(r.key, { type: e.target.value })}>
                      {[...new Set([...CUSTOM_TYPES, r.type])].map((t) => (
                        <option key={t}>{t}</option>
                      ))}
                    </select>
                  ) : (
                    <b>{r.type}</b>
                  )}
                  {!isCustom && <span className="bk-fn__crew">{crewLabel(r)}</span>}
                  {isCustom && rows.length > 1 && (
                    <button type="button" className="bk-fn__del" aria-label={`Remove ${rowType(r) || "function"}`} onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}>
                      <IconClose />
                    </button>
                  )}
                </div>
                {isCustom && r.type === "Other" && (
                  <input className="bk-fn__input" aria-label="Function name" placeholder="Function name, e.g. Rukhsati" value={r.custom} onChange={(e) => setRow(r.key, { custom: e.target.value })} />
                )}
                <div className="bk-fn__when">
                  <label className="bk-mini">
                    <span>Date</span>
                    <input
                      className={`bk-fn__input ${errors.functions && !r.date ? "is-missing" : ""}`}
                      type="date"
                      aria-label={`${rowType(r) || "Function"} date`}
                      min={minDate}
                      value={r.date}
                      onChange={(e) => setRow(r.key, { date: e.target.value })}
                    />
                  </label>
                  <label className="bk-mini">
                    <span>Time (optional)</span>
                    <input className="bk-fn__input" type="time" aria-label={`${rowType(r) || "Function"} time (optional)`} value={r.time} onChange={(e) => setRow(r.key, { time: e.target.value })} />
                  </label>
                </div>
                {isCustom && (
                  <div className="bk-fn__when">
                    <select className="bk-fn__input" aria-label="Photographers" value={r.photographers} onChange={(e) => setRow(r.key, { photographers: Number(e.target.value) })}>
                      {CREW_OPTIONS.map((n) => (
                        <option key={n} value={n}>
                          {n} Photographer{n === 1 ? "" : "s"}
                        </option>
                      ))}
                    </select>
                    <select className="bk-fn__input" aria-label="Videographers" value={r.videographers} onChange={(e) => setRow(r.key, { videographers: Number(e.target.value) })}>
                      {CREW_OPTIONS.map((n) => (
                        <option key={n} value={n}>
                          {n} Videographer{n === 1 ? "" : "s"}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <label className="bk-fn__drone">
                  <IconDrone />
                  <select
                    aria-label={`Drones for ${rowType(r) || "this function"}`}
                    value={r.drones}
                    onChange={(e) => setRow(r.key, { drones: Number(e.target.value) })}
                  >
                    {DRONE_OPTIONS.map((n) => (
                      <option key={n} value={n}>
                        {n ? `${droneLabel(n)} (+${pkr(n * DRONE_PER_FUNCTION)})` : "No drone"}
                      </option>
                    ))}
                  </select>
                  <span className="bk-fn__price">
                    {isCustom ? (
                      <>
                        <small>
                          Crew {pkr(customFunctionPrice(r))}
                          {r.drones ? ` + Drone ${pkr(r.drones * DRONE_PER_FUNCTION)}` : ""} =
                        </small>{" "}
                        {pkr(customFunctionPrice(r) + r.drones * DRONE_PER_FUNCTION)}
                      </>
                    ) : r.drones ? (
                      <>
                        <small>Drone</small> +{pkr(r.drones * DRONE_PER_FUNCTION)}
                      </>
                    ) : (
                      ""
                    )}
                  </span>
                </label>
              </div>
            ))}
            {isCustom && (
              <button type="button" className="btn btn--outline btn--sm bk-fns__add" onClick={addRow} disabled={rows.length >= 8}>
                <IconPlus /> Add another function
              </button>
            )}
            {errors.functions && <p className="field__error">{errors.functions}</p>}
          </div>

          <div className="bk-total" aria-live="polite">
            <div>
              <span>{isCustom ? "Estimated total" : "Total"}</span>
              <small>
                {pkg ? pkg.name : `${rows.length} function${rows.length === 1 ? "" : "s"}`}
                {drones ? ` + drone ${pkr(drones * DRONE_PER_FUNCTION)}` : ""}
              </small>
            </div>
            <b className="gold-text">{pkr(total)}</b>
          </div>

          <input
            className="bk-hp"
            type="text"
            name="website"
            tabIndex={-1}
            autoComplete="off"
            aria-hidden="true"
            value={honeypot}
            onChange={(e) => setHoneypot(e.target.value)}
          />
          {submitError && (
            <p className="field__error" role="alert">
              {submitError}
            </p>
          )}
          <button type="submit" className="btn btn--gold btn--lg btn--block btn--wa" disabled={busy}>
            {busy ? <span className="spinner" aria-hidden /> : <IconWhatsApp />} {busy ? "Booking…" : "Book Now"}
          </button>
          <p className="book__fine">Your dates are saved instantly and confirmed on WhatsApp. No spam, ever.</p>
        </form>
        )}
        </div>
      </div>
    </section>
  );
}
