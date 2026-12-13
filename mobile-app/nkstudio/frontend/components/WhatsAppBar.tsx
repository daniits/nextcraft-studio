"use client";

import { useEffect, useState } from "react";
import { whatsappLink } from "@/lib/config";
import { IconWhatsApp } from "./Icons";

/** Floating glass bar. Slides in after the hero and steps aside while the booking form is on screen. */
export default function WhatsAppBar() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    const hero = document.getElementById("home");
    const book = document.getElementById("book");
    let pastHero = false;
    let onBook = false;
    const update = () => setShow(pastHero && !onBook);

    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.target === hero) pastHero = !e.isIntersecting || e.intersectionRatio < 0.6;
          if (e.target === book) onBook = e.isIntersecting;
        }
        update();
      },
      { threshold: [0, 0.6] },
    );
    if (hero) io.observe(hero);
    if (book) io.observe(book);
    return () => io.disconnect();
  }, []);

  return (
    <aside className={`wa-bar ${show ? "is-visible" : ""}`} aria-label="WhatsApp inquiry" aria-hidden={!show}>
      <span className="wa-bar__icon">
        <IconWhatsApp />
        <i className="wa-bar__ping" aria-hidden />
      </span>
      <span className="wa-bar__text">
        <b>Inquire on WhatsApp</b>
        <small>Typically replies within an hour</small>
      </span>
      <a
        className="btn btn--gold btn--sm"
        href={whatsappLink("Assalam o Alaikum NK Studio & Films! I'd like to know more about your packages.")}
        target="_blank"
        rel="noopener noreferrer"
        tabIndex={show ? 0 : -1}
      >
        Start Chat
      </a>
    </aside>
  );
}
