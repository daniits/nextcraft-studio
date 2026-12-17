# Basit Oil Store — POS, Inventory & CRM (Desktop)

Offline-first desktop app for an oil-change & auto-lube shop.
**Next.js 15 (App Router) · React 19 · TypeScript · Tailwind 4 · shadcn/ui · Prisma 6 + SQLite · Electron 37 · Baileys (WhatsApp) · jsPDF · JsBarcode**

## Setup

```bash
npm install                         # also runs `prisma generate`
npx prisma migrate dev              # creates prisma/dev.db from prisma/schema.prisma
npm run db:seed                     # optional demo products/workers/supplier

npm run dev                         # browser at http://localhost:3000 (printing uses the browser dialog)
npm run electron:dev                # same app in Electron (silent thermal printing)
npm run electron:build              # -> release/Basit Oil Store Setup 1.0.0.exe
```

> If Electron starts as plain Node (`require('electron')` errors), your shell has
> `ELECTRON_RUN_AS_NODE` set (VS Code does this). Run `set ELECTRON_RUN_AS_NODE=` first.

**Changing the schema:** edit `prisma/schema.prisma` → `npx prisma migrate dev --name <change>`.
The installed app applies new folders in `prisma/migrations` automatically on startup
(`src/lib/server/migrate.ts`), so shop data survives upgrades.

## Architecture

```
Electron main (electron/main.cjs)
 ├─ forks Next.js standalone server (resources/standalone/server.js) on 127.0.0.1:<free port>
 │    DATABASE_URL  = %APPDATA%/Basit Oil Store/basit.db
 │    BASIT_DATA_DIR= %APPDATA%/Basit Oil Store   (WhatsApp session, server.log)
 ├─ BrowserWindow → http://127.0.0.1:<port>
 └─ IPC "basit:print" → hidden window → webContents.print({silent, deviceName, pageSize})

Next.js server
 ├─ src/app/api/**            REST route handlers (zod-validated)
 ├─ src/lib/server/*          services: inventory, pos (checkout), whatsapp, reminders, migrate
 ├─ src/instrumentation.ts    boot: migrations → WhatsApp worker → daily reminder job
 └─ src/app/print/*           bare print pages: receipt (80mm), tag, barcode labels
```

| Area | Where |
|---|---|
| Loose oil / pack math (`stockDisplay`, `splitPacks`, `perLiter`, low stock) | `src/lib/stock.ts` |
| Stock in / return / damage / adjust | `src/lib/server/inventory.ts` |
| Checkout transaction (customer + vehicle upsert, invoice, stock, khata, WA queue) | `src/lib/server/pos.ts` |
| WhatsApp (Baileys + `MessageQueue` worker) | `src/lib/server/whatsapp.ts` |
| Oil-change reminder job | `src/lib/server/reminders.ts` |
| PDFs (invoice, vehicle history, ledgers) | `src/lib/pdf.ts` |
| Print bridge (Electron silent / browser iframe) | `src/lib/print-client.ts` |

## Business rules implemented

- **Oil** is stored as `totalLiters`. Sale price per liter = `salePricePerPack / packSizeLiters`.
  2 L from a 3 L pack at Rs 3,000 deducts 2.0 L and charges Rs 2,000. The UI shows *"4 Sealed Packs + 1.0 Liters Open"*.
- **Low stock** means stock is below `minPacks` packs (default 2); for oil that is `totalLiters < 2 × packSizeLiters`. It shows as a sidebar badge, a toast and desktop notification, and a dashboard card.
- **Stock out**: (1) sale via POS, (2) return to supplier, which deducts stock and the supplier balance, (3) damage, which is logged as a loss.
- **Supplier khata**: a purchase adds `totalBill − paid`. Payments and returns reduce it. `balanceAfter` is kept on every entry.
- **Customer khata**: an invoice's `remaining` adds to `Customer.balance`. Repayments are recorded in `CustomerPayment`.
  If a customer pays more than the bill, the extra settles their old balance first, and anything left over is shown as change.
- **Next service** is set to the visit date + 2.5 months (configurable). Each day the server queues one WhatsApp reminder per due vehicle (to both numbers when the customer has two), 15 s apart. A vehicle gets one reminder per service cycle.
- **WhatsApp**: messages go into `MessageQueue` inside the checkout transaction. They wait while offline and send once WhatsApp is connected, one at a time with a 15 s gap. A failed message is retried up to 3 times. A customer with two numbers gets the bill on both, as two messages.
- **WhatsApp package** (`src/lib/server/wa-package.ts`): a shop gets 1,000 sent messages, then sending stops and messages wait in the queue. Failed messages don't count.
  The owner renews it from home with the Owner Panel (`npm run owner:panel`, created outside the repo). The panel signs a code for that Shop ID and opens WhatsApp. When the code reaches the shop's linked WhatsApp, the app resets the counter by itself and replies. The code can also be pasted on the WhatsApp page.
- Prices, stock and totals are always recalculated on the server; the client's numbers are never trusted.

## Printer setup (Settings → Printing)

Pick the receipt, tag and label printers and set their paper sizes (defaults: receipt 80 mm, tag 58 mm, label 50×25 mm).
Roll paper height is measured from the printed content automatically. Install the printer's Windows driver,
and set "paper width" in the driver to match the size set here.
