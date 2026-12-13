import Image from "next/image";
import { SITE, whatsappLink } from "@/lib/config";
import { IconArrow, IconFacebook, IconInstagram, IconPin, IconWhatsApp } from "./Icons";
import StaffLink from "./StaffLink";

export default function Footer() {
  return (
    <footer className="footer">
      <div className="container footer__grid">
        <div className="footer__brand">
          <Image src="/logo.png" alt="NK Studio & Films logo" width={120} height={120} />
          <p>
            Luxury wedding photography &amp; cinematography from the heart of South Punjab — telling your story with
            light, gold and emotion.
          </p>
        </div>

        <nav className="footer__col" aria-label="Footer">
          <h4>Explore</h4>
          <a href="#portfolio">Portfolio</a>
          <a href="#packages">Packages</a>
          <a href="#live-qr">Live Event QR</a>
          <a href="#book">Book Now</a>
          <a href="/privacy">Privacy Policy</a>
        </nav>

        <div className="footer__col">
          <h4>Studio</h4>
          <p>
            <IconPin /> {SITE.city}, Punjab, {SITE.country}
          </p>
          <a href={whatsappLink("Assalam o Alaikum NK Studio & Films!")} target="_blank" rel="noopener noreferrer">
            <IconWhatsApp /> WhatsApp us
          </a>
          <div className="footer__social">
            <a href={SITE.instagram} target="_blank" rel="noopener noreferrer" aria-label="Instagram">
              <IconInstagram />
            </a>
            <a href={SITE.facebook} target="_blank" rel="noopener noreferrer" aria-label="Facebook">
              <IconFacebook />
            </a>
          </div>
        </div>
      </div>
      <div className="container footer__bottom">
        <span>
          © {SITE.name}. All rights reserved. ·{" "}
          <StaffLink />
        </span>
        {SITE.developer.url ? (
          <a className="footer__credit" href={SITE.developer.url} target="_blank" rel="noopener">
            Designed &amp; Developed by <b>{SITE.developer.name}</b> <IconArrow />
          </a>
        ) : (
          <span className="footer__credit">
            Designed &amp; Developed by <b>{SITE.developer.name}</b>
          </span>
        )}
      </div>
    </footer>
  );
}
