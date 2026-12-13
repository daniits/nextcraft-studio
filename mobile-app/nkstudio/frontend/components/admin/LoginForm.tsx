"use client";

import Image from "next/image";
import Link from "next/link";
import { signIn } from "next-auth/react";
import { useRef, useState } from "react";
import { IconArrow, IconLock, IconUser } from "../Icons";

type Status = { kind: "idle" } | { kind: "busy" } | { kind: "error"; text: string };

/** Only allow redirects back into the admin (prevents open-redirect tricks). */
function safeNext() {
  const next = new URLSearchParams(window.location.search).get("next") || "/admin";
  return next.startsWith("/admin") && !next.startsWith("//") && !next.startsWith("/admin/login") ? next : "/admin";
}

export default function LoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const passRef = useRef<HTMLInputElement>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      setStatus({ kind: "error", text: "Enter your email and password." });
      return;
    }
    setStatus({ kind: "busy" });
    try {
      const res = await signIn("credentials", { email: email.trim(), password, redirect: false });
      if (res && !res.error) {
        window.location.replace(safeNext());
        return;
      }
      const text =
        res?.code === "too_many_attempts"
          ? "Too many wrong attempts. Please wait 15 minutes and try again."
          : res?.error === "CredentialsSignin"
            ? "Wrong email or password."
            : "Couldn't sign in right now. Please try again.";
      setStatus({ kind: "error", text });
      setPassword("");
      passRef.current?.focus();
    } catch {
      setStatus({ kind: "error", text: "No connection. Check your internet and try again." });
    }
  };

  const busy = status.kind === "busy";

  return (
    <main className="login">
      <div className="login__glow" aria-hidden />
      <form className="login__card" onSubmit={submit} noValidate>
        <Image src="/logo.png" alt="NK Studio & Films" width={96} height={96} className="login__logo" preload />
        <span className="adm-eyebrow">Studio Admin</span>
        <h1 className="login__title">Welcome back</h1>
        <p className="login__text">Sign in to manage events, live QR galleries, gear and payments.</p>

        <div className="field">
          <label htmlFor="lg-user">Email</label>
          <div className="field__control">
            <IconUser />
            <input
              id="lg-user"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              autoFocus
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={busy}
            />
          </div>
        </div>

        <div className="field">
          <label htmlFor="lg-pass">Password</label>
          <div className="field__control login__pass">
            <IconLock />
            <input
              ref={passRef}
              id="lg-pass"
              name="password"
              type={show ? "text" : "password"}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={busy}
            />
            <button type="button" className="login__show" onClick={() => setShow((s) => !s)} aria-label={show ? "Hide password" : "Show password"}>
              {show ? "Hide" : "Show"}
            </button>
          </div>
        </div>

        <p className="login__error" role="alert" aria-live="assertive">
          {status.kind === "error" ? status.text : ""}
        </p>

        <button type="submit" className="btn btn--gold btn--lg btn--block" disabled={busy}>
          {busy ? <span className="spinner" aria-hidden /> : null}
          {busy ? "Signing in…" : "Sign in"} {!busy && <IconArrow />}
        </button>

        <p className="login__alt">
          New studio? <Link href="/admin/register">Create an account</Link>
        </p>

        <Link href="/" className="login__back">
          ← Back to website
        </Link>
      </form>
    </main>
  );
}
