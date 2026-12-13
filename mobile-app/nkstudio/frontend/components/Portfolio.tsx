import Image from "next/image";
import TiltCard from "./TiltCard";
import { GALLERY } from "@/lib/config";

const PICKS = [0, 1, 2, 3, 4, 7];

const MOMENTS = ["Mehndi", "Barat", "Nikkah", "Walima", "Bridal Shoot", "Pre-Wedding", "Engagement", "Corporate"];

export default function Portfolio() {
  return (
    <section id="portfolio" className="section portfolio">
      <div className="marquee" aria-hidden>
        <div className="marquee__track">
          {[...MOMENTS, ...MOMENTS].map((m, i) => (
            <span key={i}>
              {m} <i>✦</i>
            </span>
          ))}
        </div>
      </div>

      <div className="container">
        <header className="section__head" data-reveal>
          <span className="eyebrow">Selected Work</span>
          <h2 className="section__title">
            Frames that feel like <span className="gold-text">heirlooms</span>
          </h2>
          <p className="section__lead">
            Candid emotion, regal portraits and every glittering detail — crafted with cinema lighting and a
            storyteller&rsquo;s eye.
          </p>
        </header>

        <div className="masonry">
          {PICKS.map((idx, n) => {
            const g = GALLERY[idx];
            return (
              <div key={g.src} className="masonry__cell" data-reveal style={{ "--d": `${(n % 3) * 90}ms` } as React.CSSProperties}>
                <TiltCard as="figure" className="shot" max={6}>
                  <Image src={g.src} alt={`${g.title} — ${g.tag} photography by NK Studio & Films`} width={g.w} height={g.h} sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw" />
                  <figcaption>
                    <span className="shot__tag">{g.tag}</span>
                    <span className="shot__title">{g.title}</span>
                  </figcaption>
                </TiltCard>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
