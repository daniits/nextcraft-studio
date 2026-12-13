import Image from "next/image";
import EventQr from "./EventQr";
import TiltCard from "./TiltCard";
import { PinButton } from "./ModalButtons";
import { IconBolt, IconHeart, IconLock, IconUsbOff, IconArrow } from "./Icons";

const FEATURES = [
  {
    icon: IconBolt,
    title: "Instant Access",
    text: "Guests scan the QR at the venue and photos appear on their phones while the event is still going.",
  },
  {
    icon: IconHeart,
    title: "Favorite Pics Selection",
    text: "Heart the frames you love — we design your album from your shortlist, no back-and-forth.",
  },
  {
    icon: IconUsbOff,
    title: "No USB Drives",
    text: "Full-resolution downloads straight from the cloud. Nothing to lose, nothing to copy.",
  },
  {
    icon: IconLock,
    title: "Private Client PIN",
    text: "Every event is locked behind its own 6-digit PIN, so only your family and guests can see it.",
  },
];

export default function LiveQr() {
  return (
    <section id="live-qr" className="section live">
      <div className="container">
        <div className="live__card" data-reveal>
          <div className="live__glow" aria-hidden />

          <div className="live__stage">
            <div className="live__orbit" aria-hidden />
            <div className="live__float live__float--a" aria-hidden>
              <Image src="/images/bride-veil.jpg" alt="" width={160} height={205} />
            </div>
            <div className="live__float live__float--b" aria-hidden>
              <Image src="/images/rings.jpg" alt="" width={190} height={127} />
            </div>

            <TiltCard className="phone" max={12}>
              <div className="phone__frame">
                <div className="phone__notch" aria-hidden />
                <div className="phone__screen">
                  <div className="phone__bar">
                    <Image src="/logo-sm.png" alt="" width={26} height={26} />
                    <span>NK Event Gallery</span>
                    <span className="phone__live">
                      <i /> LIVE
                    </span>
                  </div>
                  <p className="phone__event">Ayesha &amp; Hamza</p>
                  <p className="phone__sub">Walima · Rajanpur</p>
                  <div className="phone__qr">
                    <EventQr size={150} />
                    <span className="phone__scanline" aria-hidden />
                  </div>
                  <p className="phone__hint">Scan to open your gallery</p>
                  <div className="phone__pin">
                    PIN <b>• • • • • •</b>
                  </div>
                  <div className="phone__thumbs" aria-hidden>
                    <Image src="/images/bridal-portrait.jpg" alt="" width={60} height={60} />
                    <Image src="/images/mehndi-night.jpg" alt="" width={60} height={60} />
                    <Image src="/images/nikkah-details.jpg" alt="" width={60} height={60} />
                    <span>+248</span>
                  </div>
                </div>
              </div>
            </TiltCard>
          </div>

          <div className="live__copy">
            <span className="eyebrow">Live Event QR</span>
            <h2 className="section__title">
              Your photos, <span className="gold-text">on every phone</span> before the night ends
            </h2>
            <p className="section__lead">
              We place an elegant QR stand at your venue. Family and guests scan it, enter your private PIN and
              relive the moments — in full resolution — while the dhol is still playing.
            </p>

            <ul className="features">
              {FEATURES.map(({ icon: Icon, title, text }, i) => (
                <li key={title} data-reveal style={{ "--d": `${i * 80}ms` } as React.CSSProperties}>
                  <span className="features__icon">
                    <Icon />
                  </span>
                  <div>
                    <h3>{title}</h3>
                    <p>{text}</p>
                  </div>
                </li>
              ))}
            </ul>

            <div className="live__ctas">
              <PinButton demo className="btn btn--gold btn--lg">
                Try Demo Portal <IconArrow />
              </PinButton>
              <p className="live__note">
                Or scan the QR on the phone with your camera.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
