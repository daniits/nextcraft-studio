"use client";

import Image from "next/image";
import { useEffect, useState, useSyncExternalStore } from "react";
import { SITE } from "@/lib/config";
import { isNativeApp, isStudioApp } from "@/lib/native";
import { useModals } from "./ModalProvider";
import { IconClose, IconLock, IconMenu, IconQr } from "./Icons";

const noSubscribe = () => () => {};

const LINKS = [
  { href: "#home", label: "Home" },
  { href: "#portfolio", label: "Portfolio" },
  { href: "#packages", label: "Packages" },
  { href: "#live-qr", label: "Live Event QR" },
  { href: "#book", label: "Book Now" },
];

export default function Navbar() {
  const { openPin } = useModals();
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [active, setActive] = useState("#home");
  // Only in the Android app / installed home-screen app: a way into the studio admin (hidden in browser tabs)
  const inApp = useSyncExternalStore(noSubscribe, isStudioApp, () => false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });

    const sections = LINKS.map((l) => document.querySelector(l.href)).filter(Boolean) as Element[];
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) setActive(`#${e.target.id}`);
        });
      },
      { rootMargin: "-45% 0px -50% 0px" },
    );
    sections.forEach((s) => io.observe(s));

    return () => {
      window.removeEventListener("scroll", onScroll);
      io.disconnect();
    };
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle("menu-open", menuOpen);
  }, [menuOpen]);

  return (
    <header className={`nav ${scrolled ? "is-scrolled" : ""} ${menuOpen ? "is-open" : ""}`}>
      <div className="nav__inner container">
        <a href="#home" className="nav__brand" aria-label="NK Studio & Films — home" onClick={() => setMenuOpen(false)}>
          <Image src="/logo-sm.png" alt="" width={48} height={48} preload />
          <span className="nav__brand-text">
            <span className="nav__brand-nk">NK</span> Studio <span className="gold-text">&amp;</span> Films
          </span>
        </a>

        <nav className="nav__links" aria-label="Main">
          {LINKS.map((l) => (
            <a
              key={l.href}
              href={l.href}
              className={active === l.href ? "is-active" : ""}
              aria-current={active === l.href ? "true" : undefined}
              onClick={() => setMenuOpen(false)}
            >
              {l.label}
            </a>
          ))}
          {/* Always in the phone menu (and in the apps); hidden in the wide desktop bar, where the footer has "Studio login" */}
          <a
            href={inApp && isNativeApp() ? `${SITE.url}/admin` : "/admin"}
            className={`nav__admin ${inApp ? "is-app" : ""}`}
            rel="nofollow"
            onClick={() => setMenuOpen(false)}
          >
            <IconLock /> Studio Admin
          </a>
        </nav>

        <div className="nav__actions">
          <button type="button" className="btn btn--gold btn--glow btn--sm" onClick={() => openPin()}>
            <IconQr /> <span>Scan Event QR</span>
          </button>
          <button
            type="button"
            className="nav__toggle"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((v) => !v)}
          >
            {menuOpen ? <IconClose /> : <IconMenu />}
          </button>
        </div>
      </div>
    </header>
  );
}
