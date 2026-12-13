<div align="center">

<img src="public/logo.png" alt="NK Studio & Films" width="120" />

# NK Studio & Films

### Wedding studio website · Live QR client galleries · WhatsApp AI booking assistant · Multi-tenant Studio SaaS · Android app

A complete, production platform for a wedding photography & cinematography studio in Rajanpur, Pakistan, from the first enquiry on WhatsApp to the couple downloading their photos.

**🌐 Live:** [www.nkstudiorjp.com](https://www.nkstudiorjp.com)

![Next.js](https://img.shields.io/badge/Next.js-16.4-black?logo=nextdotjs)
![React](https://img.shields.io/badge/React-19.3-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-7-2D3748?logo=prisma)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Neon-4169E1?logo=postgresql&logoColor=white)
![Auth.js](https://img.shields.io/badge/Auth.js-v5-purple)
![Cloudflare R2](https://img.shields.io/badge/Cloudflare-R2-F38020?logo=cloudflare&logoColor=white)
![WhatsApp](https://img.shields.io/badge/WhatsApp-Cloud%20API-25D366?logo=whatsapp&logoColor=white)
![Claude](https://img.shields.io/badge/AI-Claude-D97757)
![Capacitor](https://img.shields.io/badge/Capacitor-8-119EFF?logo=capacitor&logoColor=white)
![Vercel](https://img.shields.io/badge/Deployed%20on-Vercel-black?logo=vercel)

</div>

---

## ✨ Highlights

- 💍 **Luxury public website**: portfolio, three wedding packages, a *Build Your Own* package with a live price, and online booking.
- 📲 **Live QR gallery**: guests scan a QR standee at the wedding and see photos appear **live while the event is still going on**. The couple hearts favourites for the album, and high-res downloads unlock only after full payment.
- 🤖 **WhatsApp booking assistant**: books Mehndi / Barat / Walima in chat, checks date availability, shows booking status & balance, handles cancellations, and answers free-form questions in **English, Urdu & Roman Urdu with Claude AI**. It hands the chat to a human when needed.
- 🗂️ **Studio Admin dashboard**: events & bookings, printable QR standees, photo/RAW uploads, live client favourites, gear inventory, team duty messages, payments, and storage plans.
- 🏢 **Multi-tenant SaaS**: any studio can sign up, and every record is isolated by `studioId`.
- 📷 **Camera → gallery in seconds**: the native Android **Live Upload** service sends every new shot from Canon Camera Connect straight into the event gallery.
- 📱 **PWA + Android app** (Capacitor) with AdMob ads.

---

## 📸 Screenshots

### Public website
<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/home-hero.png" alt="Home — hero" /><br/><sub><b>Home</b>: hero section</sub></td>
    <td width="50%"><img src="docs/screenshots/portfolio.png" alt="Portfolio" /><br/><sub><b>Portfolio</b>: wedding gallery</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/live-qr.png" alt="Live Event QR" /><br/><sub><b>Live Event QR</b>: how the QR gallery works</sub></td>
    <td><img src="docs/screenshots/packages.png" alt="Packages" /><br/><sub><b>Packages</b>: Classic, Royal, Shahi</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/booking-form.png" alt="Booking form" /><br/><sub><b>Book Now</b>: live price, per-function dates</sub></td>
    <td><img src="docs/screenshots/footer.png" alt="Footer" /><br/><sub><b>Footer</b></sub></td>
  </tr>
</table>

### Live QR client gallery
<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/pin-modal.png" alt="Scan Event QR — PIN" /><br/><sub><b>Scan Event QR</b>: 6-digit PIN</sub></td>
    <td width="50%"><img src="docs/screenshots/client-gallery.png" alt="Client gallery" /><br/><sub><b>Private client gallery</b>: live photos & album favourites</sub></td>
  </tr>
</table>

### Mobile
<table>
  <tr>
    <td width="25%"><img src="docs/screenshots/mobile-home-hero.png" alt="Mobile home" /><br/><sub><b>Home</b></sub></td>
    <td width="25%"><img src="docs/screenshots/mobile-packages.png" alt="Mobile packages" /><br/><sub><b>Packages</b></sub></td>
    <td width="25%"><img src="docs/screenshots/mobile-booking-form.png" alt="Mobile booking" /><br/><sub><b>Booking</b></sub></td>
    <td width="25%"><img src="docs/screenshots/mobile-client-gallery.png" alt="Mobile gallery" /><br/><sub><b>Client gallery</b></sub></td>
  </tr>
</table>

### Studio Admin
<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/admin-login.png" alt="Studio login" /><br/><sub><b>Studio login</b></sub></td>
    <td width="50%"><img src="docs/screenshots/admin-register.png" alt="Studio sign-up" /><br/><sub><b>Studio sign-up</b> (multi-tenant)</sub></td>
  </tr>
</table>

<!-- Dashboard screenshots (overview, events, QR standee, uploader, inventory, payments, plan),
     the WhatsApp bot and the Android app can be added here: save them in docs/screenshots/. -->

More screenshots (privacy page, filled PIN, mobile versions of every section) are in [`docs/screenshots/`](docs/screenshots/).

---

## Table of contents

1. [All pages & screens](#1-all-pages--screens)
2. [Features in detail](#2-features-in-detail)
3. [Tech stack](#3-tech-stack)
4. [Architecture](#4-architecture)
5. [Project structure](#5-project-structure)
6. [Quick start (local development)](#6-quick-start-local-development)
7. [Environment variables](#7-environment-variables)
8. [Database](#8-database)
9. [End-to-end flows](#9-end-to-end-flows)
10. [WhatsApp booking assistant](#10-whatsapp-booking-assistant)
11. [API reference](#11-api-reference)
12. [Security model](#12-security-model)
13. [Deployment (go-live checklist)](#13-deployment-go-live-checklist)
14. [PWA (installable website)](#14-pwa-installable-website)
15. [Android app (Capacitor + AdMob + Live Upload)](#15-android-app-capacitor--admob--live-upload)
16. [Customising content & prices](#16-customising-content--prices)
17. [npm scripts](#17-npm-scripts)
18. [Troubleshooting](#18-troubleshooting)
19. [Known limits & next steps](#19-known-limits--next-steps)

---

## 1. All pages & screens

### 🌐 Public website: `/` (one-page site)

| Section / screen | Anchor | What's on it |
|---|---|---|
| **Navbar** | — | Logo, section links, *Scan Event QR* and *Book Now* buttons, mobile menu |
| **Hero** | `#home` | Full-screen intro with gold-dust animation, CTA to book and to scroll to the portfolio |
| **Portfolio** | `#portfolio` | Wedding photo gallery (Walima, Barat, Mehndi, Nikkah, bridal…) with 3D tilt cards |
| **Live Event QR** | `#live-qr` | Explains the live QR gallery and opens the **demo portal** (PIN `123456`) |
| **Packages** | `#packages` | Classic Shaadi (Deal 1), Royal Shaadi (Deal 2, most booked), Shahi Cinematic (Deal 3), Build Your Own |
| **Book Now** | `#book` | Booking form: package, date & time per function, photographers / videographers / drones, live total in PKR, confirmation on WhatsApp |
| **Footer** | — | Links, contact, privacy policy, developer credit |
| **WhatsApp bar** | — | Floating "chat on WhatsApp" button |
| **Ad banner** | — | AdMob banner (Android app only, never on the website) |

**Overlays on the home page**

| Screen | Opened by | What it does |
|---|---|---|
| **Scan Event QR / PIN modal** | Navbar button, or link `/?pin=XXXXXX` | 6-digit PIN entry with friendly errors and rate-limit messages |
| **Client gallery (portal)** | Correct PIN | Event title, live photo grid that refreshes every 8 s, *All / Favourites* tabs, ❤ hearts, downloads (locked until paid), studio watermark, load more |
| **Demo gallery** | PIN `123456` / *Try Demo Portal* | Same gallery with sample photos; hearts kept in the browser |
| **Photo viewer** | Tap a photo | Full-screen viewer with swipe/arrows, heart, download, watermark |

### 📄 Other public pages

| Route | Page |
|---|---|
| `/privacy` | Privacy policy (needed for Play Store & AdMob) |
| `/api/live/open?t=…` | Live Upload landing page on the studio phone: *Open NK Studio app*, *link expired*, or *install the app* help |
| any unknown URL | Next.js 404 page |

### 🔐 Studio Admin (`/admin`, login required)

| Route / screen | What's on it |
|---|---|
| `/admin/register` | Create a studio account (studio name, email, password, WhatsApp number) |
| `/admin/login` | Email + password sign-in (redirects back to the page you wanted) |
| `/admin` → **Dashboard Overview** | KPI cards (upcoming events, active live galleries, pending payments, props checked out), upcoming events, live client favourites feed, gear out, payments due |
| `/admin#events` → **Events & Bookings** | Search & filter (upcoming, past, requests…), booking requests with *Confirm booking & WhatsApp the client*, copy PIN, edit, photos, QR standee, delete |
| `/admin#uploader` → **Live QR & Raw Uploader** | Choose event, drag-and-drop photos/RAW with progress, Auto-Watermark & Lock-downloads toggles, client favourites tracker (copy selection list), **Photos by Event** gallery (thumbnails, favourites filter, download original, delete, open client view) |
| `/admin#inventory` → **Props & Gear Inventory** | Gear table with status (Available / On-Event / Maintenance), assigned cameraman and event, search & status filter, WhatsApp duty messages |
| `/admin#payments` → **Payments & Billing** | Bills, received amounts, balances, WhatsApp payment reminders, mark as paid |
| `/admin#plan` → **SaaS Subscription Plan** | Storage meter, Free / Pro / Enterprise plan cards |

**Admin dialogs**

| Dialog | Purpose |
|---|---|
| **New / Edit Event** | Client, phone, venue, multiple functions (Mehndi, Barat, Walima, Nikkah, custom) each with date & time, bill |
| **QR Standee** | Printable QR card with PIN, *Print Standee / Save as PDF*, *Send QR & PIN via WhatsApp*, copy link & PIN |
| **Live Upload from camera** | Creates a 24 h link + QR for the studio phone |
| **Bill / Payment** | Total amount, record an instalment, mark paid |
| **Add item / Add items / Bulk add** | Add one or many pieces of gear |
| **Team members** | Names & WhatsApp numbers for the cameraman dropdown and duty messages |
| **Studio profile** | Studio name and WhatsApp number |

### 💬 WhatsApp assistant (on the studio's business number)
Welcome menu with package list, date/time questions, drone buttons, booking summary with ✅ Confirm, *My booking* status, cancel flow, availability answers, AI answers, and hand-off to a person. Admins get *Confirm / Reject* buttons for new requests.

### 📱 Android app
| Screen | What it does |
|---|---|
| **Home** | The full public website bundled offline-first inside the app, with the AdMob banner |
| **Live Upload** (native) | Pick the Canon Camera Connect folder → Start/Stop. Shows status, uploaded count and network state, and runs as a background service with a notification |

---

## 2. Features in detail

| Area | What it does |
|---|---|
| **Online booking** | Package or custom crew → per-function dates/times → drones → server-side price → saved as a booking → client confirms on WhatsApp → studio confirms → client gets gallery link & PIN |
| **Live client gallery** | Signed, expiring photo URLs. New photos appear live, deleted ones disappear, hearts sync to the studio, downloads unlock after payment |
| **WhatsApp assistant** | State-machine booking flow + intent detection (English / Roman Urdu) + Claude AI for anything else, 24 h human hand-off |
| **Events** | Multi-function bookings (Mehndi · Barat · Walima) sharing one PIN/QR, booking statuses, bills & instalments |
| **Uploads** | Direct browser → Cloudflare R2 uploads (no server size limit), RAW support up to 200 MB/file, per-plan storage quota, idempotent confirm |
| **Gear & team** | Inventory with status & assignments, team list, WhatsApp duty messages (event, time, venue, gear) |
| **Payments** | Bill per event, instalments, auto PAID status, WhatsApp reminders |
| **SaaS** | Self sign-up, per-studio slug, FREE 5 GB / PRO 250 GB / ENTERPRISE 1 TB storage plans |
| **Live Upload** | Signed per-event token → Android foreground service → uploads every new shot over mobile data while the phone is on the camera's Wi-Fi |
| **PWA** | Installable, offline page cache, staff shortcut only inside the installed app |

---

## 3. Tech stack

| Layer | Technology |
|---|---|
| Framework | **Next.js 16.4** (App Router, Turbopack, `cacheComponents`), **React 19.3**, TypeScript |
| Auth | **Auth.js v5** (`next-auth@5 beta`): email + password (bcrypt), JWT sessions |
| Database | **PostgreSQL** on **Neon**, via **Prisma 7** with the `@prisma/adapter-pg` driver adapter |
| Validation | **zod 4** |
| File storage | **Cloudflare R2** via the AWS S3 SDK (presigned PUT/GET) |
| Messaging | **WhatsApp Cloud API** (Meta Graph API): interactive lists, buttons, templates |
| AI | **Anthropic SDK** with Claude for free-form WhatsApp answers |
| QR codes | `qrcode.react` |
| Mobile | **Capacitor 8** (Android), `@capacitor-community/admob`, native Java for Live Upload |
| Hosting | **Vercel** |

> ⚠️ This Next.js version has breaking changes compared to older releases (e.g. `middleware.ts` is now **`proxy`**). See [AGENTS.md](AGENTS.md) and `node_modules/next/dist/docs/` before changing framework-level code.

---

## 4. Architecture

```
                        ┌──────────────────────────── Vercel (Next.js) ─────────────────────────────┐
  Visitors ───────────► │  /            public site (Hero, Portfolio, Packages, BookingForm…)        │
  (browser / PWA)       │  /?pin=…      client gallery (PIN modal → PortalModal)                     │
                        │  /admin/*     studio dashboard  ── guarded by proxy.server.ts (Auth.js)    │
  Android app ────────► │  /api/*       route handlers (*.server.ts)                                 │
  (static bundle,       └───────┬───────────────┬──────────────────┬───────────────────┬─────────────┘
   calls the live API)          │               │                  │                   │
                                ▼               ▼                  ▼                   ▼
                        Neon PostgreSQL   Cloudflare R2     WhatsApp Cloud API    Anthropic API
                        (Prisma 7)        (photos, private, (bot replies,         (Claude answers
                                           presigned URLs)   templates, webhook)   client questions)
                                                ▲
  Camera ─► Canon Camera Connect ─► phone folder ─► NK app LiveUploadService ─┘  (Live Upload token)
```

**Two builds from one codebase**

| Build | Command | Output | Includes |
|---|---|---|---|
| Website | `npm run build` | Vercel server build | Everything: pages, `/admin`, all `*.server.ts` API routes and `proxy.server.ts` |
| Android app | `npm run build:app` | Static export in `out/` → copied into `android/` | Public site only. `*.server.ts` files are skipped ([next.config.ts](next.config.ts)) and `/admin` is deleted by [scripts/strip-admin.mjs](scripts/strip-admin.mjs). The app calls the live website's API. |

---

## 5. Project structure

```
frontend/
├── app/
│   ├── layout.tsx, page.tsx, globals.css   # Public site (fonts, metadata, sections)
│   ├── manifest.json, icon.png, apple-icon.png
│   ├── privacy/page.tsx                    # Privacy policy
│   ├── admin/                              # Studio dashboard: page, login/, register/, admin.css
│   └── api/                                # Route handlers (all *.server.ts → website build only)
│       ├── auth/[...nextauth], auth/register
│       ├── bookings, dashboard, studio
│       ├── events, events/photos, photos, photos/confirm, upload/presigned
│       ├── gallery/verify-pin, gallery/favorite, gallery/sync
│       ├── live/token, live/open
│       ├── props
│       └── whatsapp/webhook, whatsapp/templates
├── components/
│   ├── Navbar, Hero, Portfolio, LiveQr, Packages, PackageCta, BookingForm, Footer, WhatsAppBar
│   ├── PinModal, PortalModal, PhotoViewer, EventQr, ModalProvider, Dialog   # client gallery
│   ├── AdBanner, PwaRegister, StaffLink, ScrollReveal, TiltCard, GoldDust, Icons
│   └── admin/  AdminApp, Events, Uploader, LiveUpload, EventGallery, Inventory(+Dialogs),
│               Billing, LoginForm, RegisterForm, ui
├── lib/
│   ├── config.ts            # ★ Site settings: name, URL, WhatsApp numbers, address, demo PIN, AdMob, portfolio
│   ├── packages.ts          # ★ Packages, prices, drone & custom rates, quote calculation
│   ├── schedule.ts          # Multi-function events (Mehndi/Barat/Walima…) helpers
│   ├── team.ts              # Team members + WhatsApp "duty" message
│   ├── parse-when.ts        # Parses "4 Dec 7pm", "04/12", "5 december 7 baje"…
│   ├── admin-client.ts      # Dashboard data layer (fetch, 30 s refresh, uploads)
│   ├── admin-data.ts        # Formatting helpers, plan prices/features, message builders
│   ├── dashboard-types.ts   # Types for GET /api/dashboard
│   ├── gallery-client.ts    # Public gallery API client (website + app)
│   ├── demo-store.ts        # Built-in demo gallery (PIN 123456, hearts in localStorage)
│   ├── native.ts            # Capacitor / PWA detection, external links
│   └── server/              # Server-only code
│       ├── api.ts           # json(), parseBody(), requireStudio(), requireUploader(), CORS, plan limits
│       ├── db.ts            # Prisma client (lazy, pooled)
│       ├── r2.ts            # R2 presign PUT/GET, HEAD, delete, key builder
│       ├── rate-limit.ts    # In-memory fixed-window limiter
│       ├── booking.ts       # createBooking(), day-capacity checks
│       ├── booking-notify.ts# WhatsApp notifications for the booking flow
│       ├── whatsapp.ts      # Cloud API client, signature check, templates
│       ├── wa-bot.ts        # Booking conversation state machine
│       ├── wa-bot-extras.ts # Status, cancel, availability, FAQ, intent detection
│       ├── ai-assistant.ts  # Claude answers (with hand-off)
│       └── live-token.ts    # Signed Live Upload tokens + Android intent links
├── prisma/schema.prisma, prisma/migrations/
├── prisma7.config.ts        # Prisma CLI config (loads .env.local, uses DIRECT_DATABASE_URL)
├── auth.ts, auth.config.ts  # Auth.js (Credentials provider, JWT with studioId)
├── proxy.server.ts          # Protects /admin (redirects to /admin/login)
├── types/next-auth.d.ts     # Session typing (studioId, slug, planType)
├── public/                  # logo, icons/, images/, sw.js (service worker)
├── scripts/strip-admin.mjs  # Removes /admin from the app build
├── scripts/db-apply.mjs     # Migration fallback over node-postgres
├── r2-cors.json             # CORS policy to paste into the R2 bucket
├── capacitor.config.ts      # App id, name, allowed navigation hosts
├── android/                 # Native Android project (MainActivity, LiveUploadActivity, LiveUploadService)
├── resources/               # App icon & splash sources
├── docs/screenshots/        # README screenshots
└── generated/prisma/        # Generated Prisma client (git-ignored, created on install/build)
```

---

## 6. Quick start (local development)

**Requirements:** Node.js 20+, npm, and a PostgreSQL database (the Neon free tier works).

```bash
# 1. Install (also runs `prisma generate`)
npm install

# 2. Configure
cp .env.example .env.local      # fill in at least DATABASE_URL, DIRECT_DATABASE_URL, AUTH_SECRET
npx auth secret                 # generates an AUTH_SECRET

# 3. Create the tables
npm run db:deploy               # or: npm run db:deploy:pg  (see Troubleshooting)

# 4. Run
npm run dev                     # http://localhost:3000
```

Then:

1. Open **http://localhost:3000/admin/register** and create a studio account. If you want website and WhatsApp bookings to land in this account, use the email you put in `BOOKING_STUDIO_EMAIL`.
2. Log in at `/admin/login` and create an event. You get a PIN and a QR code.
3. Open `/?pin=<PIN>` to see the client gallery. PIN **`123456`** always opens the built-in demo gallery, with no database needed.

**What works without each service**

| Missing | Effect |
|---|---|
| R2 variables | Everything except photo upload/view/download (upload routes return 503) |
| WhatsApp variables | Bookings still save, but no WhatsApp messages are sent (the dashboard falls back to `wa.me` links) |
| `ANTHROPIC_API_KEY` | The bot hands free-form questions to the team instead of answering with AI |

Production build locally: `npm run build && npm start`.

---

## 7. Environment variables

Put them in `.env.local` for local dev **and** in Vercel → *Settings → Environment Variables*. Template: [.env.example](.env.example).

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | ✅ | Neon **pooled** connection string (host contains `-pooler`), used at runtime |
| `DIRECT_DATABASE_URL` | ✅ (migrations) | Neon **direct** connection string, used by `prisma migrate` |
| `AUTH_SECRET` | ✅ | Auth.js secret (32+ random chars). Also signs Live Upload tokens |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | for photos | R2 API token with *Object Read & Write* on the bucket |
| `R2_BUCKET` | for photos | Bucket name, e.g. `studio-photos` (keep it **private**) |
| `R2_PUBLIC_BASE_URL` | optional | Custom domain on the bucket. Leave empty to keep everything behind signed URLs |
| `NEXT_PUBLIC_SITE_URL` | ✅ | Public URL, e.g. `https://www.nkstudiorjp.com` (gallery links, WhatsApp messages, CORS) |
| `CORS_ALLOWED_ORIGINS` | optional | Extra comma-separated origins allowed to call the public gallery API |
| `BOOKING_STUDIO_EMAIL` | for bookings | Login email of the studio account that receives website & WhatsApp bookings |
| `MAX_BOOKINGS_PER_DAY` | optional | The bot treats a day as fully booked after this many bookings (default `2`) |
| `WHATSAPP_TOKEN` | for bot | Permanent System User access token |
| `WHATSAPP_PHONE_NUMBER_ID` | for bot | The *Phone number ID* from Meta's API Setup page (not the phone number itself) |
| `WHATSAPP_APP_SECRET` | for bot | Meta *App settings → Basic → App secret* (verifies webhook signatures). During a secret reset, list the new and old secrets separated by a comma |
| `WHATSAPP_VERIFY_TOKEN` | for bot | Any secret text; the same value goes into Meta's webhook settings. Also protects the health-check & template endpoints |
| `WHATSAPP_WABA_ID` | for templates | WhatsApp Business Account ID, used to create the message templates |
| `WHATSAPP_API_VERSION` | optional | Graph API version (default `v25.0`) |
| `ADMIN_WHATSAPP_NUMBERS` | for bot | Digits only, comma-separated. These numbers receive new booking requests. **Must not be the bot's own number** |
| `NEXT_PUBLIC_WHATSAPP_BOT_NUMBER` | optional | Number the website's "Confirm on WhatsApp" button opens (the bot's number; use Meta's test number while testing) |
| `ANTHROPIC_API_KEY` | optional | Enables AI answers in the WhatsApp bot (console.anthropic.com → API keys) |

> `NEXT_PUBLIC_*` values are baked in at build time, so redeploy after changing them.

---

## 8. Database

Schema: [prisma/schema.prisma](prisma/schema.prisma). Every tenant-owned row carries `studioId`.

| Model | Key fields |
|---|---|
| **Studio** (tenant) | `ownerEmail` (login), `passwordHash`, `studioName`, unique `slug`, `whatsappNumber`, `planType` (FREE/PRO/ENTERPRISE), `storageUsedBytes`, `team` (JSON `[{name, phone}]`) |
| **Event** (booking) | client name/phone, `eventType` label, `eventDate` (first function), `schedule` (JSON `[{type, date, time, photographers, videographers, drones}]`), `venue`, unique 6-digit `pinCode`, `paymentStatus` (PENDING/PAID), `totalAmount` / `paidAmount` (PKR), `autoWatermark`, `lockDownloads`, `bookingStatus`, `packageName` |
| **Photo** | `eventId`, `studioId`, `fileName`, unique `r2Key`, `isFavorited`, `favoritedAt`, `fileSizeBytes` |
| **PropItem** (gear) | `itemName`, `category`, `serial`, `note`, `status` (AVAILABLE/ON_EVENT/MAINTENANCE), `assignedTo`, optional `eventId` |
| **WaSession** | WhatsApp chat state per phone: `state`, `data`, `lastMessageId` (dedupe), `pausedUntil` (human hand-off) |

**Booking status lifecycle**

```
Website form ──► AWAITING_CLIENT ──(client taps ✅ on WhatsApp)──► REQUEST ──(studio confirms)──► CONFIRMED
                       │                                              │
                       └──(client taps ❌)──► CANCELLED ◄──(studio rejects / client cancels)──┘
WhatsApp bot booking ─────────────────────────────────────────────► REQUEST
Event created in the dashboard ───────────────────────────────────────────────────────────────► CONFIRMED
```

Only `REQUEST` and `CONFIRMED` events hold a date for availability checks. `paymentStatus` flips to `PAID` automatically when `paidAmount ≥ totalAmount`.

| Command | Use |
|---|---|
| `npm run db:migrate` | Create a new migration while developing (`prisma migrate dev`) |
| `npm run db:deploy` | Apply pending migrations (production / fresh DB) |
| `npm run db:deploy:pg` | Same, but through node-postgres. Use it when Prisma can't connect (IPv6 issue) |
| `npm run db:studio` | Browse the data in Prisma Studio |

---

## 9. End-to-end flows

### 9.1 Studio sign-up & login
1. `/admin/register` → `POST /api/auth/register` creates a **Studio** (bcrypt-hashed password, unique slug from the name).
2. The form signs in with Auth.js Credentials. The JWT (7 days) carries `studioId`, `slug` and `planType`.
3. [proxy.server.ts](proxy.server.ts) redirects any `/admin/*` request without a session to `/admin/login?next=…`. Every API route calls `requireStudio()` and filters by `studioId`.

### 9.2 Create an event → PIN & QR → send to the client
1. Dashboard → **New Event**: client, phone, venue, one or more functions (each with a date and optional time), and the bill.
2. `POST /api/events` creates the event with a unique **6-digit PIN** and returns `galleryUrl` (`/?pin=XXXXXX`) plus a ready-to-send WhatsApp message.
3. **Print Standee** prints the QR card for the venue. **Send QR & PIN via WhatsApp** opens the message for the client.

### 9.3 Upload photos (dashboard)
```ts
// 1. presigned URLs (checks file type, ≤200 MB/file, plan quota)
const { uploads } = await post("/api/upload/presigned", { eventId, files: files.map(f => ({ fileName: f.name, contentType: f.type, size: f.size })) });
// 2. upload straight to R2 (no Next.js body limit)
await Promise.all(uploads.map((u, i) => fetch(u.uploadUrl, { method: "PUT", headers: u.headers, body: files[i] })));
// 3. confirm → server HEADs each object for its real size, saves Photo rows, updates storage (idempotent)
await post("/api/photos/confirm", { eventId, files: uploads.map(u => ({ key: u.key, fileName: u.fileName })) });
```
Keys look like `studios/{studioId}/events/{eventId}/{uuid}-{safe-name}`, and the prefix is how the server checks ownership on confirm. Accepted files are any `image/*` plus RAW (`cr2 cr3 nef arw dng raf orf rw2 heic heif`).

### 9.4 Client gallery (website & app)
1. The guest scans the QR or opens `/?pin=XXXXXX` → PIN modal → `POST /api/gallery/verify-pin`.
2. Photos come back with signed `viewUrl`s that expire after 1 h. A `downloadUrl` is included only when downloads aren't locked. Downloads are locked when `lockDownloads` is on **and** the payment is still PENDING.
3. The open gallery polls `POST /api/gallery/sync` every 8 s, so photos uploaded during the event appear live.
4. Tapping ❤ calls `PATCH /api/gallery/favorite`, and the heart shows up in the dashboard's **Client Favourites** feed.
5. With *Auto-Watermark* on, the studio name is shown over the photos.
6. For FREE-plan studios `showAds` is `true`. The Android app shows its banner, which hides while the private gallery is open.

### 9.5 Online booking (website → WhatsApp → studio)
1. **Book Now** form: package, date & time per function, drones, name, WhatsApp number and venue. The price is calculated live from [lib/packages.ts](lib/packages.ts), and the server recalculates it; prices sent by the client are never used.
2. `POST /api/bookings` saves an Event as **AWAITING_CLIENT** in the studio set by `BOOKING_STUDIO_EMAIL`. It then sends the client the template **`nk_booking_confirm_request`** with *[Yes, confirm] [Cancel]* buttons.
3. When the client confirms, the status becomes **REQUEST** and every number in `ADMIN_WHATSAPP_NUMBERS` gets **`nk_booking_admin_request`** with *[Confirm booking] [Reject]* buttons.
4. When the studio confirms (on WhatsApp **or** in the dashboard), the status becomes **CONFIRMED** and the client automatically receives the confirmation with the gallery link & PIN (**`nk_booking_confirmed`** outside the 24 h window). On reject, the client is told.

### 9.6 Live Upload from the camera (Android)
1. Dashboard → **Live Upload from camera** → `POST /api/live/token` creates a signed token for that one event, valid for **24 h**.
2. Scan the QR with the studio phone → `/api/live/open` → **Open NK Studio app** (`nkstudiolive://` deep link).
3. In the app, pick the folder **Canon Camera Connect** saves into → **Start**.
4. `LiveUploadService` (a foreground service) uploads every **new** JPEG/HEIC/PNG via presign → PUT → confirm with `Authorization: Bearer <token>`. It uses mobile data while the phone is on the camera's Wi-Fi and retries network failures.
5. Guests see the photos appear in the live gallery within seconds.

---

## 10. WhatsApp booking assistant

Webhook: `https://<your-site>/api/whatsapp/webhook` (code: [wa-bot.ts](lib/server/wa-bot.ts), [wa-bot-extras.ts](lib/server/wa-bot-extras.ts), [ai-assistant.ts](lib/server/ai-assistant.ts)).

**Booking conversation:** `hi` → package list → date & time for each function (`4 Dec 7pm`, `04/12`, `5 december 7 baje`…) → drones → name → venue → summary → ✅ Confirm → saved as **REQUEST** and the admins are notified. If a day already has `MAX_BOOKINGS_PER_DAY` bookings, the bot asks for another date.

| Client types | Result |
|---|---|
| `menu`, `restart`, `new booking` | Package menu / start over |
| `my booking`, `status`, `meri booking` | Status, schedule, balance, gallery link & PIN |
| `cancel` | Cancel a booking (during a new booking, it stops that booking instead) |
| `agent`, `talk to`, `baat karni` | The bot pauses for **24 h** in that chat so a person can reply |
| "Is 5 Dec free?" | Availability for that date |
| location / advance / payment / drone / portfolio / prices | Quick built-in answers |
| Any other question | **Claude** answers using only the studio's facts, and passes the chat to the team when a person is needed |

**Message templates** (UTILITY, English): `nk_booking_confirm_request`, `nk_booking_admin_request`, `nk_booking_confirmed`.

```
GET /api/whatsapp/templates?check=<WHATSAPP_VERIFY_TOKEN>            # approval status
GET /api/whatsapp/templates?check=<WHATSAPP_VERIFY_TOKEN>&create=1   # submit missing templates
GET /api/whatsapp/webhook?check=<WHATSAPP_VERIFY_TOKEN>              # bot health check (no secrets returned)
```

---

## 11. API reference

All responses are JSON (`Cache-Control: no-store`), and errors look like `{ error, details? }`. *Studio* means a dashboard session is required. *Public* routes are CORS-enabled for the site, the app and `localhost:3000`.

| Method & route | Auth | Purpose |
|---|---|---|
| `POST /api/auth/register` | public (5/h per IP) | `{ studioName, email, password, whatsappNumber? }` → create a studio |
| `/api/auth/*` | — | Auth.js (sign in/out, session, CSRF) |
| `GET /api/dashboard` | studio | Studio + storage + team, events, gear, latest 40 favourites, plans |
| `PATCH /api/studio` | studio | `{ studioName?, whatsappNumber?, team? }` |
| `GET /api/events` | studio | List events with photo & favourite counts |
| `POST /api/events` | studio | `{ clientName, clientPhone?, venue, schedule: [{type, date, time?}], totalAmount?, paidAmount? }` → event + PIN + `galleryUrl` + `whatsappUrl` |
| `PATCH /api/events` | studio | `{ id, …details, schedule?, totalAmount?, paidAmount?, addPayment?, markPaid?, lockDownloads?, autoWatermark?, bookingStatus? }` |
| `DELETE /api/events?id=` | studio | Delete the event and its R2 photos, and free the storage |
| `GET /api/events/photos?eventId=&cursor=&favorites=1` | studio | An event's photos (60 per page) with thumbnail & download URLs |
| `DELETE /api/photos?id=` | studio | Delete one photo |
| `POST /api/upload/presigned` | studio **or** Live token | `{ eventId, files: [{ fileName, contentType, size }] }` → presigned PUT URLs (valid 15 min) |
| `POST /api/photos/confirm` | studio **or** Live token | `{ eventId, files: [{ key, fileName }] }` → verify in R2 and save (idempotent) |
| `POST /api/live/token` | studio | `{ eventId }` → `{ token, expiresAt, openUrl, appUrl }` |
| `GET /api/live/open?t=` | public | Landing page that opens the app's Live Upload screen |
| `GET/POST/PATCH/DELETE /api/props` | studio | Gear CRUD (`?status=`, `?id=`, bulk `{ items: [...] }`) |
| `POST /api/bookings` | public (6/h per IP, honeypot) | Website booking → `{ reference: "NK-XXXXXX", total, whatsappSent }` |
| `POST /api/gallery/verify-pin` | public, rate-limited | `{ pinCode, slug?, cursor?, take? }` → event, studio, payment, photos |
| `POST /api/gallery/sync` | public, rate-limited | `{ pinCode, full? }` → `{ version, photoCount, ids? }` |
| `PATCH /api/gallery/favorite` | public (240/min) | `{ pinCode, photoId, isFavorited? }` |
| `GET/POST /api/whatsapp/webhook` | Meta signature / verify token | Webhook verification and incoming messages |
| `GET /api/whatsapp/templates?check=` | verify token | Template status / creation |

---

## 12. Security model

- **Tenant isolation:** every dashboard query filters by the session's `studioId`, and linked records are checked against the same studio.
- **Passwords:** bcrypt (cost 12), at least 8 characters with both letters and numbers.
- **Private storage:** the R2 bucket stays private and galleries get 1-hour signed URLs, so "locked until paid" can't be bypassed. Presigned PUTs sign `Content-Type` and `Content-Length`.
- **Upload integrity:** file sizes come from R2 `HEAD`, never from the browser, and keys must sit under the studio/event prefix.
- **PIN brute force:** only *wrong* PINs count toward the limit (20 per 10 min per IP), so live galleries can keep polling.
- **Live Upload tokens:** HMAC-SHA256, one event only, 24 h expiry, constant-time comparison.
- **WhatsApp webhook:** `X-Hub-Signature-256` is verified on the raw bytes, and duplicate deliveries are ignored.
- **Admin:** `noindex`, `private, no-store`, and removed from the Android build.

---

## 13. Deployment (go-live checklist)

1. **Neon**: create a project at https://console.neon.tech. Put the *pooled* URL in `DATABASE_URL` (`sslmode=verify-full`) and the *direct* URL in `DIRECT_DATABASE_URL` (`sslmode=require`).
2. **Cloudflare R2**: create the private bucket `studio-photos` → *Settings → CORS policy* → paste [r2-cors.json](r2-cors.json) → create an API token with **Object Read & Write** → fill in the `R2_*` variables.
3. **Auth**: run `npx auth secret` and set `AUTH_SECRET`.
4. **Variables**: add everything from [§7](#7-environment-variables) to `.env.local` and to Vercel.
5. **Tables**: `npm run db:deploy` (or `npm run db:deploy:pg`).
6. **Deploy**: `npx vercel deploy --prod`, then open `/admin/register` and create the studio account with the `BOOKING_STUDIO_EMAIL` address.
7. **WhatsApp (Meta)**: developers.facebook.com → your app → WhatsApp.
   - Copy the *Phone number ID* and *WABA ID*, and create a permanent **System User** token with `whatsapp_business_messaging` + `whatsapp_business_management`.
   - Webhook callback URL: `https://www.nkstudiorjp.com/api/whatsapp/webhook`. Verify token: `WHATSAPP_VERIFY_TOKEN`. Subscribe to **messages**.
   - Create the templates with `/api/whatsapp/templates?check=<token>&create=1` and wait for approval.
   - Check `/api/whatsapp/webhook?check=<token>`: every line should say `ok`.
8. **AI answers (optional)**: add `ANTHROPIC_API_KEY`.
9. **Content**: replace the stand-in photos and set the social links ([§16](#16-customising-content--prices)).

If you move to a new domain, update `SITE.url` in [lib/config.ts](lib/config.ts), `NEXT_PUBLIC_SITE_URL`, [r2-cors.json](r2-cors.json), the CORS list in [lib/server/api.ts](lib/server/api.ts) and `allowNavigation` in [capacitor.config.ts](capacitor.config.ts).

---

## 14. PWA (installable website)

The site ships a manifest ([app/manifest.json](app/manifest.json)), icons in `public/icons/` and a service worker ([public/sw.js](public/sw.js)) that is registered in production only.

1. Chrome on Android → open the site → ⋮ → **Install app / Add to Home screen**.
2. On a laptop: DevTools → **Application** → *Manifest* and *Service workers* (status: activated).
3. DevTools → Network → *Offline* → reload: the page should still open.
4. DevTools → **Lighthouse** for PWA and performance scores.

> When you change `public/sw.js`, bump `VERSION` at the top so phones drop the old cache.

---

## 15. Android app (Capacitor + AdMob + Live Upload)

`android/` is a native project (`com.nkstudiofilms.app`, minSdk 24, targetSdk 36). It bundles the static site (`out/`), shows an AdMob banner, and contains the native **Live Upload** screen and service.

### One-time setup (Windows)
1. Install **Android Studio** from https://developer.android.com/studio and open it once so it finishes downloading the SDK.
2. On the phone: Settings → About phone → tap **Build number** 7× → Developer options → turn on **USB debugging** → connect by USB.

### Commands
| Command | What it does |
|---|---|
| `npm run build:app` | Static export to `out/`, strip `/admin`, copy into `android/` |
| `npm run android` | Build and open in Android Studio (then press ▶ Run) |
| `npm run android:run` | Build and install on a connected phone/emulator |
| `npm run apk` | Debug APK → `android/app/build/outputs/apk/debug/app-debug.apk` |
| `npm run aab` | Release bundle for the Play Store (needs a signing key) |

Run `npm run build:app` after **every** website change. The app calls the live API, so deploy API changes to Vercel first.

### Ads
- By default the app uses **Google's test IDs** (`ADS.testing = true` in [lib/config.ts](lib/config.ts)), which show a "Test Ad" banner that is safe to tap.
- To debug, open `chrome://inspect` in desktop Chrome and inspect the WebView (look for `[AdMob]` logs).
- To go live: create the app and a **Banner** unit at https://admob.google.com. Put the App ID in `android/app/src/main/res/values/strings.xml` (`admob_app_id`) and the unit ID in `ADS.bannerId`, then set `ADS.testing = false`. Add your own phone to `ADS.testingDevices` and **never click your own live ads**.

### Live Upload test
Install the APK (`npm run apk`) → in the dashboard, open **Live Upload from camera** → scan the QR → *Open NK Studio app* → allow notifications & background running → choose the Camera Connect folder → **Start** → take a photo. On Android 15+, data-sync services are limited to about 6 h per day.

### Publishing to Google Play
1. Android Studio → *Build → Generate Signed App Bundle*. **Back up the keystore and passwords**, because you can't update the app without them.
2. Google Play Console (one-time US$25) → create the app → upload the `.aab`.
3. Add the privacy policy URL (`https://www.nkstudiorjp.com/privacy`), fill in *Data safety* and answer *Ads: Yes*.
4. `appId` (`com.nkstudiofilms.app`) can't be changed after the first upload.
5. Before release, set `webContentsDebuggingEnabled: false` in [capacitor.config.ts](capacitor.config.ts).

---

## 16. Customising content & prices

| What | Where |
|---|---|
| Studio name, URL, WhatsApp numbers, address, call numbers, advance text, demo PIN, social links, footer credit | [lib/config.ts](lib/config.ts) → `SITE` |
| Portfolio photos | `public/images/` (currently Unsplash stand-ins; replace them with the studio's own work) or `GALLERY` in [lib/config.ts](lib/config.ts) |
| Packages, prices, crew, drone price, custom rates | [lib/packages.ts](lib/packages.ts) (used by the website, booking API, WhatsApp bot and AI) |
| AdMob IDs | `ADS` in [lib/config.ts](lib/config.ts) + `strings.xml` |
| Plan prices & features | `PLAN_PRICES`, `PLAN_FEATURES` in [lib/admin-data.ts](lib/admin-data.ts) |
| Plan storage limits | `PLAN_LIMIT_BYTES` in [lib/server/api.ts](lib/server/api.ts) |
| Event types & gear categories | `ADMIN_EVENT_TYPES`, `GEAR_CATEGORIES` in [lib/admin-data.ts](lib/admin-data.ts) |
| AI assistant instructions & model | [lib/server/ai-assistant.ts](lib/server/ai-assistant.ts) |
| App icon & splash | `resources/` |

---

## 17. npm scripts

| Script | Description |
|---|---|
| `dev` | Next.js dev server on :3000 |
| `build` | `prisma generate` + production website build |
| `start` | Serve the production build |
| `lint` | ESLint |
| `postinstall` | `prisma generate` |
| `db:migrate` / `db:deploy` / `db:deploy:pg` / `db:studio` | See [§8](#8-database) |
| `build:app` / `android` / `android:run` / `apk` / `aab` | See [§15](#15-android-app-capacitor--admob--live-upload) |

---

## 18. Troubleshooting

| Problem | Fix |
|---|---|
| `db:deploy` → **P1001 "Can't reach database server"** | Prisma tries IPv6 first, and some networks can't route it. Run `npm run db:deploy:pg` instead |
| `DATABASE_URL is not set` | Add it to `.env.local` (dev) or Vercel (prod) |
| Upload returns **503** | The `R2_*` variables are missing |
| Upload fails with a CORS error | Paste [r2-cors.json](r2-cors.json) into the bucket's CORS policy and add your origin |
| Upload returns **413** | The plan's storage limit has been reached |
| "Too many attempts" in the gallery | 20 wrong PINs in 10 min from one IP. Wait, or redeploy (the limits are kept in memory) |
| WhatsApp bot is silent | Open `/api/whatsapp/webhook?check=<token>`. A `401 Invalid signature` in the logs means `WHATSAPP_APP_SECRET` is wrong |
| Client got no confirmation | The templates aren't approved yet. Check `/api/whatsapp/templates?check=…` |
| Bookings return **503** | No studio account exists for `BOOKING_STUDIO_EMAIL` |
| App shows old content | Run `npm run build:app` again |
| Live Upload "link expired" | Tokens last 24 h, so create a new one |
| Phones keep an old cached site | Bump `VERSION` in `public/sw.js` |

---

## 19. Known limits & next steps

- **Watermarking & low-res previews** need an image-processing step (e.g. a Cloudflare Worker). For now the watermark is an overlay, and "locked" only withholds download links.
- **Rate limits** are per server instance. Use Upstash Redis / Vercel KV for global limits.
- **PINs** are 6 digits across all studios, so guessing is slowed but not stopped. Adding the studio `slug` to QR links (already supported by `verify-pin`) scopes them further.
- **Staff accounts / roles**: there is one login per studio for now.
- **Subscriptions** have no payment gateway yet; plans are changed by hand.
- **RAW files** are stored and can be downloaded, but browsers can't preview them.
- **Tests**: the backend was verified with a local end-to-end script (sign-up, login, tenant isolation, PIN lookup, slug scoping, locked/unlocked downloads, favourites, presign validation, quota, key-ownership guard, props CRUD, rate limits, sign-out). The repo doesn't have an automated test suite yet.

---

<div align="center">

Built for **NK Studio & Films**, Rajanpur 🇵🇰 · Developed by **CodeAxiis**

</div>
