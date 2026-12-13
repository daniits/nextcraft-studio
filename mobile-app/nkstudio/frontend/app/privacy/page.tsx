import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { SITE, whatsappLink } from "@/lib/config";

export const metadata: Metadata = {
  title: `Privacy Policy | ${SITE.name}`,
  description: `How ${SITE.name} collects, uses and protects your information when you book with us, chat on WhatsApp or use your private photo gallery.`,
};

const UPDATED = "17 November 2026";

/** Public privacy policy — also the Privacy Policy URL for the Meta (WhatsApp) app and the Play Store. */
export default function PrivacyPage() {
  const phone = `+${SITE.whatsappNumber.slice(0, 2)} ${SITE.whatsappNumber.slice(2, 5)} ${SITE.whatsappNumber.slice(5)}`;
  return (
    <main className="legal">
      <div className="container legal__wrap">
        <Link href="/" className="legal__brand">
          <Image src="/logo.png" alt={`${SITE.name} logo`} width={64} height={64} />
          <span>{SITE.name}</span>
        </Link>

        <h1 className="section__title">Privacy Policy</h1>
        <p className="legal__updated">Last updated: {UPDATED}</p>

        <p>
          {SITE.name} (&ldquo;we&rdquo;, &ldquo;us&rdquo;) is a wedding photography and cinematography studio in {SITE.city}, {SITE.country}. This
          policy explains what information we collect when you visit our website or app, book with us, chat with us on WhatsApp, or use your
          private event photo gallery — and how we use and protect it.
        </p>

        <h2>Information we collect</h2>
        <ul>
          <li>
            <b>Booking details</b> you give us on the website, in the app or on WhatsApp: your name, WhatsApp number, venue, the functions you
            book (e.g. Mehndi, Barat, Walima) with their dates and times, the package you choose and any add-ons such as drone coverage.
          </li>
          <li>
            <b>WhatsApp messages</b> you send to our business number ({phone}), including messages answered by our automated booking assistant,
            and your WhatsApp profile name.
          </li>
          <li>
            <b>Event photos and videos</b> we take at your event and upload to your private gallery, and the photos you mark as favourites.
          </li>
          <li>
            <b>Payment records</b> for your booking (package total and amounts received). We do not collect card or bank details on our website.
          </li>
          <li>
            <b>Basic technical data</b> such as your IP address, used only to keep the service secure (for example, to stop repeated wrong PIN
            attempts or spam bookings).
          </li>
        </ul>

        <h2>How we use your information</h2>
        <ul>
          <li>To check availability, record and confirm your booking, and plan the crew and equipment for your event.</li>
          <li>To reply to you on WhatsApp — including automated replies that take your booking details — and to send your booking confirmation.</li>
          <li>To deliver your photos through a private gallery protected by your event PIN.</li>
          <li>To keep track of payments for your booking.</li>
        </ul>
        <p>We do not sell your information and we do not use it for advertising.</p>

        <h2>WhatsApp</h2>
        <p>
          Our WhatsApp booking assistant uses the WhatsApp Business Platform provided by Meta Platforms, Inc. Messages you send to our business
          number are processed by Meta and delivered to our system so we can answer you. Your use of WhatsApp is also covered by{" "}
          <a href="https://www.whatsapp.com/legal/privacy-policy" target="_blank" rel="noopener noreferrer">
            WhatsApp&rsquo;s Privacy Policy
          </a>
          . You can type <b>agent</b> at any time to talk to a person instead of the assistant.
        </p>

        <h2>Who we share it with</h2>
        <p>Only with the service providers that run our website and messaging, and only as needed to provide the service:</p>
        <ul>
          <li>Meta (WhatsApp Business Platform) — sending and receiving WhatsApp messages.</li>
          <li>Vercel — website hosting.</li>
          <li>Neon — secure database for bookings.</li>
          <li>Cloudflare — secure storage for your event photos.</li>
        </ul>
        <p>We may also share information if required by law.</p>

        <h2>Your photo gallery</h2>
        <p>
          Each event has its own private gallery that opens only with its 6-digit PIN. Anyone you share the PIN or QR code with can view the
          photos, so please share it only with your family and guests.
        </p>

        <h2>How long we keep it</h2>
        <p>
          We keep booking records for as long as needed for your event, payments and our accounts. Event photos stay in your gallery until we
          deliver your final album or you ask us to remove them. You can ask us to delete your information at any time (see below).
        </p>

        <h2 id="data-deletion">Your choices and deleting your data</h2>
        <p>
          You can ask us to see, correct or delete your booking details, WhatsApp chat records or event photos. Send us a message on WhatsApp at{" "}
          <a href={whatsappLink("Assalam o Alaikum! Please delete my data. My name / booking reference is: ")} target="_blank" rel="noopener noreferrer">
            {phone}
          </a>{" "}
          with your name or booking reference, and we will delete it within 30 days, unless we must keep a record by law (for example, a
          payment record).
        </p>

        <h2>Children</h2>
        <p>Our booking services are meant for adults. Event photos may include children attending the event, as arranged by the family who booked.</p>

        <h2>Changes</h2>
        <p>If we update this policy we will change the date at the top of this page.</p>

        <h2>Contact</h2>
        <p>
          {SITE.name}, {SITE.city}, Punjab, {SITE.country} · WhatsApp:{" "}
          <a href={whatsappLink("Assalam o Alaikum NK Studio & Films!")} target="_blank" rel="noopener noreferrer">
            {phone}
          </a>
        </p>

        <p className="legal__back">
          <Link href="/" className="btn btn--outline btn--sm">
            ← Back to {SITE.name}
          </Link>
        </p>
      </div>
    </main>
  );
}
