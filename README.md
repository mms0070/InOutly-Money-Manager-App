# InOutly — Daily Money Tracker

An offline-first cash book for Android: money in, money out, and the **balance after every single entry**, so you can check your records against a bank statement line by line.

InOutly is a React + TypeScript app wrapped as a native Android app with Capacitor. All data stays on the phone. Backups go only where the user chooses: a private folder in their own Google Drive, or a file they save.

> **Status (24 December 2026):** Version 1.0 with a new design. The new design works in the browser and on the Android emulator, but has not been tried on a real phone yet. See [Pending tasks](#pending-tasks).

## Pending tasks

Work stopped here on 24 December 2026. The new design is on GitHub in its own branch, **`new-design`**. The main branch, `master`, still has the old design.

### Done so far

- New design on every screen, in dark and light: 3D gold coin (three.js), banknote line work, new charts, rolling figures.
- New opening animation. It now takes over from Android's splash screen without a black blink.
- Bugs fixed: the Monthly view showed a negative closing balance without its minus sign; white text on light-gold buttons was hard to read; the date picker's icon was invisible in the dark theme; weekends were not tinted in the Calendar.
- Removed because nothing uses them any more: the `recharts` library, the Inter font and `Sparkline.tsx`.
- Checked: all 52 unit tests pass. On the emulator, the main screens in the dark theme, saving an entry and the back button work.
- The old InOutly app was deleted from the emulator. It held sample data only. Nothing was changed on any phone.

### For you

- [ ] **Try the new app on your phone.** The file is `android/app/build/outputs/apk/debug/app-debug.apk`.
  1. In the app you have now, open **More → Files → Save backup file** (in older versions: **More → Backup & Restore → Save backup file**) and send the file to yourself. Write down your total balance.
  2. Copy the new app file to the phone and open it. It has the same signing key as the test app you have, so it should update it and keep your entries.
  3. If Android refuses to install it, stop there. **Don't uninstall the old app: that deletes its entries.**
  4. Check that the total balance is the same. Then look at the opening animation, the coin, saving an entry and scrolling the Book, and note anything that stutters or looks wrong.
- [ ] **Test on the phone what the emulator can't show:** sounds, vibration, connecting and signing out of Google Drive, and an automatic backup at its set time.
- [x] **Save the new design on GitHub.** Done on 24 December, in the branch `new-design`.
- [ ] **Make the new design the main version on GitHub**, once you are happy with it on your phone. Tell Claude: "merge new-design into master".
- [ ] **Allow one fix before Google Play.** The release settings in `android/app/build.gradle` contain `debuggable true // TEMP-VERIFY`, left over from an earlier test. Google Play does not accept an app built with it. The line is only in the project folder on your computer; it was left out of GitHub on purpose. Tell Claude: "remove the TEMP-VERIFY line".
- [ ] **Google Play steps**, explained in [PLAY_STORE.md](PLAY_STORE.md). These were open on 6 December, so skip any you have done since:
  - Back up the signing key folder
  - Turn on the privacy policy page (GitHub Pages)
  - Add the Google Cloud client for the upload key
  - Create the Play Console account
  - Find at least 12 testers for the 14-day closed test

### For Claude

Tell Claude: "continue the pending tasks in the README".

- [ ] **Make saving an entry smoother.** Home keeps being redrawn for over a second after a save (668 tiles, in 37 of 71 steps of 50 ms). The In and Out bars (`FlowLine` in `src/screens/Home.tsx`) are the likely cause, not confirmed. On the emulator, the entry form also closes without its slide.
- [ ] **See if two screens can open with less drawing:** Settings (822 tiles) and the entry form (291 tiles).
- [ ] **Opening animation:** one frame waits about 0.2 seconds as the coin takes off. Seen only on the emulator, which has slow graphics, so judge it on the phone first.
- [ ] **Finish the emulator check:** light theme, large system text, and the phone held sideways.
- [ ] **Repeat these checks after the latest changes:** the 17 gesture and coin checks; text contrast of the month label on Home (light theme) and of the currency sign and selected tile in the entry form; and that the blinking cursor in the entry form no longer redraws the screen all the time.
- [ ] **Make new Play Store screenshots.** The six in `play-store/screenshots/` still show the old design. The steps are at the end of [PLAY_STORE.md](PLAY_STORE.md).
- [ ] **Build again at the end:** the test app after any change, and a new release bundle for Google Play. Any bundle made before 24 December has the old design.

## Why InOutly

Most expense apps show daily totals only. When the app and the bank disagree by Rs 10, you have to re-check everything. InOutly is built around three ideas:

- **A running balance on every row.** Each entry shows the balance left after it, for all accounts together or for one account alone, so it lines up with that account's statement.
- **Automatic carry-forward.** Every day, week and month opens with the previous closing balance. There are no manual "carry forward" income entries that inflate income reports.
- **Balance Check.** Enter a statement balance at a date and time. InOutly compares it with its own balance at that moment, saves the check, and narrows down where a difference first appeared.

## Features

### Home
- Total balance in rolling digits, beside a 3D gold coin. The coin leans with the phone, turns under a finger, spins on a tap, and flips when an entry is saved: green glow for money in, red for money out, blue for a transfer
- A 30-day balance line. Slide along it to read the balance on any day
- Today's money in and out; this month's in, out and net, with spending compared to the same days last month
- Balance per account, recent entries and backup status

### Day book
- **Daily**, **Calendar** and **Monthly** views; the monthly view expands into weeks
- Newest first, like a bank statement: closing balance at the top of each day, opening balance at the bottom
- Every row shows category, note, account, amount and **`Bal`**, the balance after that entry
- Pick one account and every balance becomes that account's own running balance
- Month switcher and a summary bar with In, Out and Closing

### Adding entries
- Money In, Money Out or Transfer; the form is tinted to match
- Custom number pad with `00`, backspace and a built-in calculator (`1200+350`, `×`, `÷`)
- Category and account pickers as icon grids; new categories can be created on the spot
- Note autocomplete from past notes. Picking a suggestion also fills its usual category and account
- **Save**, or **Save & next** to enter many items in a row
- Backdate with a date-time picker or the Now / Yesterday / 2 days ago shortcuts
- Edit, delete to Trash with Undo, and restore from Trash

### Reports
- Day, last 7 days, last 30 days, Month, Year or a Custom date range, with ‹ › to step through periods
- Custom range shortcuts: Last month, Last 3 months, This year, All time
- Opening, Total in, Total out, Net and Closing, with % change against the same stretch of the previous period
- Average spent per day and the share of income saved
- Spending ring and ranked list by category. Tap a slice to read it in the middle of the ring; tap a category in the list to see its entries
- Biggest spends of the period, In and Out bars, and a balance line. Tap or slide along the bars and the line to read exact figures
- Export to **PDF**, **Excel (.xlsx)** or **CSV**, with a live preview. Date, Note and Balance are always included. You choose:
  - Time, Category and Account columns on or off
  - In and Out as two columns, or one signed Amount column (in green, out red) for a narrower table
  - Newest or oldest first, and everything, money in only or money out only
  - A totals-by-category table at the end
- Choices are remembered. On Android the file opens in the share sheet (WhatsApp, Drive, email…)

### Search
- Search by note, category, account or exact amount
- Filter by type, account, category and date range, with In and Out totals for the results

### Balance Check (reconciliation)
- Enter the statement balance and its date and time for an account
- See InOutly's balance at that exact moment and the difference
- Saved checks appear inside the day book: ✓ matched, or ⚠ off by Rs X
- InOutly shows the entries between the last matched check and the first mismatched one, so only those need checking. Tick entries as verified while you go
- If the difference can't be found, add an adjustment entry. It corrects the balance but stays out of income and spending reports

### Accounts and categories
- Default accounts: Cash, Bank and Mobile Wallet, each with an opening balance. Add, rename, recolour or archive
- Transfers between accounts change both balances but are not counted as income or spending
- Separate In and Out categories with icons and colours. Add, reorder, recolour or archive

### Import
- **From Money Manager** (the Realbyte app's Excel export):
  - A preview before anything is saved
  - Emoji in category names become icons
  - An "Opening Balance" row becomes the account's opening balance, not income
  - Manual carry-forward entries are detected and skipped by default; tick any that were real income
  - Re-importing the same file creates no duplicates
  - The whole import is one transaction: on any error, nothing is saved
- **From Excel** using InOutly's own template (Date, Type, Amount, Category, Account, To Account, Note)

### Backup and restore
- **Google Drive**: a private app folder (`drive.appdata` scope), Back up now, restore from a list of backups, keep the last 5, 10, 20 or 30
- **Google Drive screen** that shows at a glance whether Drive is connected, which Google account backups go to, and the last and next backup. **Sign out** stops backups and revokes the app's Drive access; backups already in Drive are kept
- The Home and More screens show the live Drive status ("Backed up 5 minutes ago" or "Not connected")
- **Automatic backup** Off, Daily, Weekly or Monthly at a chosen time. On Android it runs in the background with WorkManager, even when the app is closed, with an optional Wi-Fi-only setting and a notification if it fails. In the browser build, a due backup runs when the app is open
- **Backup file** (JSON) to save or share, and restore from it
- Backup history, and two reset levels (delete entries only, or complete reset), both with type-to-confirm

### Look and feel
- Dark-first design built on two ideas from real money: a struck gold coin and the fine engraved line work of banknotes. Light and system themes too; a theme change spreads out from the spot that was tapped
- Opening animation: the In and Out arrows are struck into a gold coin, which then flips into its place on Home
- More tab as a bento board: Drive status, accounts total and quick settings (theme, sounds, vibration, currency) as tiles
- Spring animations, rolling figures and swipe-down sheets. With the system "remove animations" setting on, movement is replaced by simple fades and the coin is a still picture
- The 3D coin draws only while it is moving, and pauses when it is off screen, covered or in the background. Phones without 3D support show a still picture of it
- Text contrast of at least 4.5:1 in both themes, large touch areas, and layouts for small phones, tablets and phones held sideways
- Short sound effects synthesised with Web Audio (no audio files) and haptic feedback; both can be turned off
- The Android back button closes the top sheet or screen first, then returns to Home, then minimises the app
- Any currency (default PKR), `1,250,000` or `12,50,000` number format, and a choice of week start day

## How balances work

- **Money is stored as whole numbers in minor units** (paisa): Rs 1,234.56 is stored as `123456`. No floating point. `.00` is hidden on screen.
- **Balances are never stored.** They are calculated from the entries every time: oldest to newest by date and time (ties broken by creation time), then shown newest first. Adding, editing, backdating or deleting an entry updates every balance after it.
- An account's **opening balance** is its balance before its first entry.
- **Transfers** move money between two accounts. The total doesn't change, and transfers are left out of In and Out.
- **Adjustments** (from Balance Check) change the balance but are left out of In and Out reports.
- Every period adds up: Opening + In − Out = Closing (plus adjustments, and transfers when viewing one account).

The ledger engine is [`src/lib/ledger.ts`](src/lib/ledger.ts): pure functions, covered by unit tests.

## Tech stack

| Area | Used |
|---|---|
| UI | React 19, TypeScript, Vite |
| Styling | Tailwind CSS v4 with semantic design tokens ([`src/index.css`](src/index.css)) |
| Animation | Motion, plus the browser's View Transitions for the theme change |
| 3D | three.js: the coin is built in code, with no model or texture files, and loads in the background while the app opens |
| Database | IndexedDB via Dexie (works offline inside the Android WebView) |
| State | Zustand |
| Charts | Own SVG charts ([`src/components/charts/`](src/components/charts/)): balance line, In and Out bars, spending ring |
| Dates | date-fns |
| Export | jsPDF + jspdf-autotable (PDF), SheetJS (Excel, CSV) |
| Icons and fonts | Phosphor Icons, Figtree, Playfair Display (all bundled, so they work offline) |
| Android | Capacitor 9, plus a custom Java plugin: Google Identity authorization, WorkManager scheduling and a Drive v3 REST client |
| Tests | Vitest |

## Getting started

### Requirements

- **Node.js 24 or newer** (the Capacitor 9 CLI requires it)
- For Android: Android Studio with the Android SDK (its bundled Java is used for builds)

### Run in the browser

```bash
npm install
npm run dev
```

Open <http://localhost:5173>. The layout is made for phone width, so use your browser's device toolbar.

The app starts with default accounts and categories and no entries. During development, if `dev-data/money-manager-export.xls` exists, it is imported automatically on the first run so every screen shows real data. That folder is git-ignored and is never part of a build.

### Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the dev server on port 5173 |
| `npm test` | Run the unit tests |
| `npm run typecheck` | TypeScript check |
| `npm run build` | Type-check, then build for production into `dist/` |
| `npm run preview` | Serve the production build locally |

### Android

```powershell
npm run build
npx cap sync android
npx cap open android   # then press Run in Android Studio
```

[ANDROID.md](ANDROID.md) has the full guide: emulator or phone, live reload, building from the terminal, and the Google Cloud setup.

## Google Drive setup

Drive backup needs an OAuth client in a Google Cloud project with the **Google Drive API** enabled and the `.../auth/drive.appdata` scope. Everything else works without it: use **Save backup file** instead, which holds exactly the same data.

- **Android:** create an *Android* OAuth client for package `com.musab.inoutly` with your signing key's SHA-1. No client ID or secret goes into the code. Step by step: [ANDROID.md](ANDROID.md#turning-on-google-drive-backup-one-time-google-cloud-setup).
- **Browser build:** create a *Web application* OAuth client and add `http://localhost:5173` (and any other address you serve the app from) under *Authorised JavaScript origins*. Then copy `.env.example` to `.env.local` and fill in:

  ```
  VITE_GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
  ```

## Project structure

```
src/
  App.tsx              App shell: tabs, pushed screens, Android back button, theme
  main.tsx             Entry point
  index.css            Design tokens (dark and light) and utilities
  lib/
    ledger.ts          Ledger engine: running balances, day groups, period summaries, note suggestions
    money.ts           Integer-paisa formatting and parsing, currencies
    calc.ts            Safe calculator for the number pad (no eval)
    dates.ts           Periods (day, week, month, custom) and labels
    feedback.ts        Sound effects (Web Audio) and haptics
    icons.tsx          Category and account icons, colour palette
    chart.ts           Chart maths: scales, smooth lines, ring slices
    digits.ts          Splits an amount into digits for the rolling figures
    guilloche.ts       Draws the banknote line patterns
    tilt.ts            Phone tilt for the coin and the light on Home
    themeSwitch.ts     The spreading theme change
  three/               The 3D coin: artwork, scene and lighting, and the stage that runs it
  assets/              Still pictures of the coin, shown until 3D is ready
  db/
    db.ts              Database schema (Dexie)
    types.ts           Data types and default settings
    repo.ts            Read and write functions: entries, accounts, categories, checks, reset
    defaults.ts        Default accounts and categories
  state/               Settings, navigation, toasts, live data provider, back-button stack, opening animation
  import/              Money Manager import: HTML table reader, preview plan, one-transaction apply
  backup/              Backup file, Google Drive (browser), scheduler, Excel/CSV/PDF export, Excel import
  native/              Capacitor helpers and the DriveBackup plugin interface
  components/          UI kit, charts, coin, opening animation, entry sheet (number pad, pickers),
                       ledger rows and day blocks, layout
  screens/             Home, Book, Reports, More, Accounts, Categories, Balance Check, Backup,
                       Import, Search, Settings, Trash, About
android/               Capacitor Android project
  app/src/main/java/com/musab/inoutly/
    MainActivity.java  Registers the native plugins; edge-to-edge display
    WindowBackgroundPlugin.java  Colours the strips behind the system bars to match the theme
    backup/            DriveBackupPlugin (JavaScript bridge), BackupScheduler and BackupWorker
                       (WorkManager), DriveRest (Drive v3 REST client)
docs/                  GitHub Pages site: home page and privacy policy
play-store/            Play Store icon, feature graphic, screenshots and the script that makes them
capacitor.config.ts    App id, splash screen, system bars, optional live-reload server
vite.config.ts         Vite, React and Tailwind; dev-only data loader
```

## Data and backups

The on-device database has these tables:

| Table | Holds |
|---|---|
| `entries` | Every in, out and transfer: amount (paisa), account, category, note, date and time, trash time, verified and adjustment flags, import key |
| `accounts` | Name, type, icon, colour, opening balance, order, archived |
| `categories` | In or Out, name, icon, colour, order, archived |
| `checkpoints` | Balance Check results: account, date and time, statement balance |
| `backups` | Backup history |
| `settings` | Currency, theme, sounds, backup schedule and other preferences |

A backup is one JSON file named `inoutly-backup-YYYY-MM-DD_HHmm.json`:

```json
{ "app": "InOutly", "format": 1, "exportedAt": 0, "accounts": [], "categories": [], "entries": [], "checkpoints": [], "settings": [] }
```

Device-only settings, such as the Drive connection and the last backup time, are left out. Google Drive stores the same format. On Android the app keeps a current snapshot at `files/backup/latest.json`, which the background job uploads. A restore replaces all data in one transaction.

## Privacy

- No server, no account, no ads and no analytics.
- Data lives in the app's on-device database, and the app works fully without internet.
- The internet is used only for Google sign-in and Drive backup and restore, and only after the user connects Drive.
- Drive access is limited to the app's own hidden folder (`drive.appdata`). InOutly cannot see any other Drive files.
- Android's automatic cloud backup is turned off (`allowBackup="false"`), so financial data never leaves the phone silently. Phone-to-phone transfer still works.
- Android permissions: `INTERNET` for Drive, `POST_NOTIFICATIONS` only to report a failed automatic backup, and `VIBRATE` for haptics. WorkManager adds `ACCESS_NETWORK_STATE`, `RECEIVE_BOOT_COMPLETED`, `WAKE_LOCK` and `FOREGROUND_SERVICE` so scheduled backups survive a restart.
- The public [privacy policy](https://mms0070.github.io/InOutly-Money-Manager-App/privacy-policy.html) is served by GitHub Pages from [`docs/`](docs/).

## Tests

`npm test` runs Vitest on the logic that must never be wrong:

- [`src/lib/ledger.test.ts`](src/lib/ledger.test.ts): running balances, backdated entries, day grouping, per-account balances, period summaries, note suggestions
- [`src/lib/money.test.ts`](src/lib/money.test.ts): formatting, parsing without rounding errors, the calculator
- [`src/lib/digits.test.ts`](src/lib/digits.test.ts) and [`src/lib/chart.test.ts`](src/lib/chart.test.ts): the figures and charts on screen show the right numbers
- [`src/import/moneyManager.test.ts`](src/import/moneyManager.test.ts): reading the export, opening balance, carry-forward detection, duplicate protection. One test uses a real export from `dev-data/` and is skipped automatically when that file isn't there

## Roadmap

Before the Play Store release:

- [x] Google Cloud OAuth client; Drive backup and restore tested on a real phone
- [ ] Test the automatic background backup on a real phone
- [ ] Check sounds and haptics on a real phone
- [x] Release signing with an upload key (Play App Signing is set up on the first upload)
- [x] Privacy policy page
- [x] Store listing text and graphics ([PLAY_STORE.md](PLAY_STORE.md))
- [ ] Closed test with 12 testers for 14 days

Planned for later versions: budgets, recurring entries, a lend and borrow (udhaar) tracker, app lock (PIN or fingerprint), hide balances, receipt photos, tags, encrypted backups, a daily reminder, favourite entries, credit card accounts, and a home-screen widget.

## More documentation

- [ANDROID.md](ANDROID.md): building, running and the Google Cloud setup
- [PLAY_STORE.md](PLAY_STORE.md): release signing, Play Console answers, store listing and the closed test
- [PROJECT_PROMPT.md](PROJECT_PROMPT.md): the full product specification and decisions

## Notes

InOutly is an independent project. It is not affiliated with Realbyte or the Money Manager app; its import feature only reads files that users export from that app themselves.

No license has been added to this repository yet.
