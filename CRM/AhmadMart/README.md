# Ahmad Mart POS Boilerplate

Electron + React + Tailwind local POS scaffold with SQLite storage, barcode-first checkout, and silent 80mm Xprinter receipt printing.

## Stack

- Electron main process with secure preload bridge
- React 18 renderer with Tailwind CSS
- better-sqlite3 database at `userData/mart.db`
- electron-pos-printer for silent thermal printing

## Setup

1. Install dependencies with `npm install`
2. Optionally set environment variables before launch:
   - `POS_PRINTER_NAME=XP-80C`
   - `POS_CASH_DRAWER_TARGET=\\localhost\\XP-80C`
   - `POS_STORE_NAME=Ahmad Mart`
3. Start development with `npm run dev`

## Notes

- Barcode scans are captured in the Electron main process through `before-input-event`, so scans continue to work even when no input is focused.
- `POS_PRINTER_NAME` must match the installed Windows printer name. If it does not, the app now falls back to the default Windows printer instead of failing the sale.
- Cash drawer opening sends the Xprinter pulse bytes `1B 70 00 19 FA`. On Windows this requires a share target such as `\\localhost\\XP-80C` so the raw bytes can be copied directly to the printer queue.
- The database is auto-created and seeded with sample products on first run.
