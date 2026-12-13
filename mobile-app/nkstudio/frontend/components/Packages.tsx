import Image from "next/image";
import TiltCard from "./TiltCard";
import PackageCta from "./PackageCta";
import { IconCamera, IconCheck, IconDrone, IconFilm, IconQr, IconSparkle } from "./Icons";
import { CUSTOM_PACKAGE, CUSTOM_RATES, DRONE_PER_FUNCTION, PACKAGES, crewLabel, pkr } from "@/lib/packages";

const ICONS = { classic: IconCamera, royal: IconSparkle, shahi: IconFilm } as const;

export default function Packages() {
  return (
    <section id="packages" className="section packages">
      <div className="container">
        <header className="section__head" data-reveal>
          <span className="eyebrow">Wedding Packages</span>
          <h2 className="section__title">
            Three days, <span className="gold-text">one unforgettable story</span>
          </h2>
          <p className="section__lead">
            Every package covers Mehndi, Barat &amp; Walima and includes a private Live QR gallery for your guests. Book your dates straight on
            WhatsApp.
          </p>
        </header>

        <div className="pkg-grid">
          {PACKAGES.map((p, i) => {
            const Icon = ICONS[p.id];
            return (
              <div key={p.id} data-reveal style={{ "--d": `${i * 110}ms` } as React.CSSProperties}>
                <TiltCard as="article" className={`pkg ${p.featured ? "pkg--featured" : ""}`} max={7}>
                  {p.featured && <span className="pkg__ribbon">Most Booked</span>}
                  <div className="pkg__media">
                    <Image src={p.image} alt="" fill sizes="(max-width: 900px) 100vw, 33vw" />
                    <span className="pkg__icon">
                      <Icon />
                    </span>
                  </div>
                  <div className="pkg__body">
                    <span className="pkg__deal">{p.deal} · 3-Day Coverage</span>
                    <h3 className="pkg__name">{p.name}</h3>
                    <p className="pkg__tagline">{p.tagline}</p>
                    <p className="pkg__price">
                      <b>{pkr(p.price)}</b>
                    </p>
                    <ul className="pkg__list">
                      {p.functions.map((f) => (
                        <li key={f.type}>
                          <IconCheck />
                          <span>
                            <b>{f.type}:</b> {crewLabel(f.crew)}
                          </span>
                        </li>
                      ))}
                      <li>
                        <IconQr /> Live QR photo gallery for guests
                      </li>
                      <li>
                        <IconDrone /> Drone: {pkr(DRONE_PER_FUNCTION)} per drone, per function
                      </li>
                    </ul>
                    <PackageCta pkgId={p.id} featured={p.featured} label="Book This Package" />
                  </div>
                </TiltCard>
              </div>
            );
          })}
        </div>

        <div className="pkg-custom" data-reveal>
          <span className="pkg-custom__icon">
            <IconSparkle />
          </span>
          <div className="pkg-custom__text">
            <span className="pkg__deal">Custom Package</span>
            <h3 className="pkg__name">{CUSTOM_PACKAGE.name}</h3>
            <p className="pkg-custom__lead">
              {CUSTOM_PACKAGE.tagline}. Only Nikkah? Add Dholki? Need 3 videographers on the Barat? Mix it your way — photographers from{" "}
              {pkr(CUSTOM_RATES.photographer)} and videographers from {pkr(CUSTOM_RATES.videographer)} per function.
            </p>
          </div>
          <PackageCta pkgId="custom" label="Build My Package" />
        </div>
      </div>
    </section>
  );
}
