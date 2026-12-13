"use client";

import Image from "next/image";
import Link from "next/link";
import { signIn } from "next-auth/react";
import { useState } from "react";
import { IconArrow, IconCamera, IconLock, IconUser, IconWhatsApp } from "../Icons";

type Errors = Partial<Record<"studioName" | "email" | "password" | "whatsappNumber" | "form", string>>;

export default function RegisterForm() {
  const [form, setForm] = useState({ studioName: "", email: "", whatsappNumber: "", password: "" });
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});
    setBusy(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, whatsappNumber: form.whatsappNumber || undefined }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const next: Errors = {};
        for (const d of (data.details ?? []) as { path: string; message: string }[]) next[d.path as keyof Errors] ??= d.message;
        if (!Object.keys(next).length) next.form = data.error ?? "Couldn't create the account. Please try again.";
        setErrors(next);
        setBusy(false);
        return;
      }
      const login = await signIn("credentials", { email: form.email.trim(), password: form.password, redirect: false });
      window.location.replace(login && !login.error ? "/admin" : "/admin/login");
    } catch {
      setErrors({ form: "No connection. Check your internet and try again." });
      setBusy(false);
    }
  };

  const field = (
    id: keyof typeof form,
    label: string,
    icon: React.ReactNode,
    props: React.InputHTMLAttributes<HTMLInputElement> = {},
  ) => (
    <div className={`field ${errors[id] ? "has-error" : ""}`}>
      <label htmlFor={`rg-${id}`}>{label}</label>
      <div className={`field__control ${id === "password" ? "login__pass" : ""}`}>
        {icon}
        <input id={`rg-${id}`} value={form[id]} onChange={set(id)} disabled={busy} aria-invalid={!!errors[id]} {...props} />
        {id === "password" && (
          <button type="button" className="login__show" onClick={() => setShow((s) => !s)} aria-label={show ? "Hide password" : "Show password"}>
            {show ? "Hide" : "Show"}
          </button>
        )}
      </div>
      {errors[id] && <p className="field__error">{errors[id]}</p>}
    </div>
  );

  return (
    <main className="login">
      <div className="login__glow" aria-hidden />
      <form className="login__card" onSubmit={submit} noValidate>
        <Image src="/logo.png" alt="" width={80} height={80} className="login__logo" preload />
        <span className="adm-eyebrow">Studio SaaS</span>
        <h1 className="login__title">Create your studio</h1>
        <p className="login__text">Live QR galleries, bookings, gear and payments — in one dashboard.</p>

        {field("studioName", "Studio Name", <IconCamera />, { placeholder: "e.g. NK Studio & Films", autoComplete: "organization", autoFocus: true })}
        {field("email", "Owner Email", <IconUser />, { type: "email", inputMode: "email", autoComplete: "email", autoCapitalize: "none" })}
        {field("whatsappNumber", "WhatsApp (optional)", <IconWhatsApp />, { inputMode: "tel", placeholder: "0300 1234567", autoComplete: "tel" })}
        {field("password", "Password", <IconLock />, { type: show ? "text" : "password", autoComplete: "new-password", placeholder: "8+ characters, letters & numbers" })}

        <p className="login__error" role="alert" aria-live="assertive">
          {errors.form ?? ""}
        </p>

        <button type="submit" className="btn btn--gold btn--lg btn--block" disabled={busy}>
          {busy ? <span className="spinner" aria-hidden /> : null}
          {busy ? "Creating your studio…" : "Create Studio Account"} {!busy && <IconArrow />}
        </button>

        <p className="login__alt">
          Already have an account? <Link href="/admin/login">Sign in</Link>
        </p>
      </form>
    </main>
  );
}
