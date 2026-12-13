import Image from "next/image";
import GoldDust from "./GoldDust";
import { PinButton } from "./ModalButtons";
import { IconArrow, IconQr } from "./Icons";

export default function Hero() {
  return (
    <section id="home" className="hero" aria-label="Introduction">
      <div className="hero__media" aria-hidden>
        <Image
          src="/images/hero.jpg"
          alt=""
          fill
          preload
          sizes="100vw"
          className="hero__img"
        />
      </div>
      <div className="hero__overlay" aria-hidden />
      <GoldDust />
      <div className="hero__letterbox hero__letterbox--top" aria-hidden />
      <div className="hero__letterbox hero__letterbox--bottom" aria-hidden />

      <div className="hero__content container">
        <p className="eyebrow hero__eyebrow" data-reveal>
          <span className="rec-dot" aria-hidden /> Photography · Cinematography · Rajanpur
        </p>
        <h1 className="hero__title" data-reveal style={{ "--d": "80ms" } as React.CSSProperties}>
          <span className="gold-text">Capturing Timeless Stories</span>
          <span className="hero__title-sub">
            in Rajanpur <span className="amp">&amp;</span> Beyond
          </span>
        </h1>
        <p className="hero__lead" data-reveal style={{ "--d": "160ms" } as React.CSSProperties}>
          From the mehndi to the rukhsati, every frame reaches your family&rsquo;s phones within minutes — just scan
          your private event QR. No USB drives, no waiting weeks.
        </p>
        <div className="hero__ctas" data-reveal style={{ "--d": "240ms" } as React.CSSProperties}>
          <a href="#book" className="btn btn--gold btn--lg">
            Book Your Event <IconArrow />
          </a>
          <PinButton className="btn btn--outline btn--lg">
            <IconQr /> Access Raw Gallery via QR
          </PinButton>
        </div>

        <dl className="hero__stats" data-reveal style={{ "--d": "320ms" } as React.CSSProperties}>
          <div>
            <dt>4K</dt>
            <dd>Cinematic films</dd>
          </div>
          <div>
            <dt>Same Day</dt>
            <dd>QR photo delivery</dd>
          </div>
          <div>
            <dt>Aerial</dt>
            <dd>Drone &amp; FX props</dd>
          </div>
        </dl>
      </div>

      <a href="#portfolio" className="hero__scroll" aria-label="Scroll to portfolio">
        <span />
      </a>
    </section>
  );
}
