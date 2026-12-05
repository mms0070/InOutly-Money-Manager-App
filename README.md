# InOutly — Daily Money Tracker

Offline-first cash book: money in, money out, and the **balance after every entry**, with daily/weekly/monthly reports, balance checks against bank statements, and backups.

## Run locally

```powershell
npm install
npm run dev
```

Open http://localhost:5173 (best viewed at phone width).

In development, the app loads `dev-data/money-manager-export.xls` (your real Money Manager export) on the first run so every screen shows real data. That folder is git-ignored and is never part of a production build.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the local dev server |
| `npm test` | Run unit tests (ledger, import, money, calculator) |
| `npm run typecheck` | TypeScript check |
| `npm run build` | Production web build (later wrapped for Android) |

## Project layout

```
src/
  lib/ledger.ts          Running balances, day groups, period summaries (pure, tested)
  lib/money.ts           Integer-paisa money formatting & parsing
  import/moneyManager.ts Money Manager import: opening balance, carry-forward detection, dedupe
  backup/                Backup file, Google Drive, scheduler, Excel/CSV/PDF export
  db/                    On-device database (IndexedDB via Dexie)
  state/                 Settings, navigation (with Back-button support), toasts
  components/            UI kit, entry sheet (number pad + calculator), ledger rows
  screens/               Home, Book, Reports, More, Accounts, Categories, Balance Check, …
```

## Google Drive backup

Needs a Google Cloud OAuth client. Create `.env.local` with:

```
VITE_GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
```

Until then, use **Save backup file** — it contains exactly the same data.

## Android

See [`ANDROID.md`](ANDROID.md) for building, running on the emulator/phone, and the one-time
Google Cloud setup that switches on Drive backup.

See `PROJECT_PROMPT.md` for the full specification.
