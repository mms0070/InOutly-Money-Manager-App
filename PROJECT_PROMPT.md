# InOutly — Build Prompt

> **App name:** InOutly — Daily Money Tracker (Play Store title)
> **Package:** `com.musab.inoutly` · **Platform:** Android (Google Play) · **Price:** Free, no ads · **Language:** English · **Currency:** PKR default, changeable
> **Status:** Version 1 built (web: `npm run dev`). Android app created with Capacitor 9 (`android/`), with native back button, haptics, share sheet, splash/icon, native Google Drive sign-in and WorkManager background backups — see `ANDROID.md`. Next: Google Cloud OAuth client, release signing, Play Store listing. Version 1 = the **basic app only** (see "Later versions" for what is deliberately left out).

## Goal

Build an **offline-first Android finance app** for daily cash-book style bookkeeping: money in, money out, running and closing balance, daily/weekly/monthly reports, category-based entries, and scheduled **Google Drive backups**. The UI must feel **premium and luxurious**: smooth animations, tasteful sound effects and haptics, professional polish. Ship it free on the **Google Play Store**.

Use the **ui-ux-pro-max** skill for design decisions (style, palette, typography, UX rules) and the **21st.dev MCP** for high-quality React/Tailwind UI components.

---

## 0. App structure (navigation)

Bottom navigation with a raised center **Add** button:

| Tab | Contents |
|---|---|
| **Home** | Balance card, today / this month summary, accounts strip, recent entries, backup status |
| **Book** | Sub-tabs: **Daily** · **Calendar** · **Monthly** — the ledger views |
| **＋ Add** | Opens the Add Entry sheet (center button) |
| **Reports** | Charts and period reports (Daily / Weekly / Monthly / Custom) |
| **More** | Accounts, Categories, Backup & Restore, Settings, About |

Every ledger/report screen has the same header: **‹ Month Year ›** switcher, **Search**, **Filter**, and a sticky **summary bar** (In · Out · Balance).

## 1. Add / Edit Entry

- **Type toggle** at top: **In / Out / Transfer**. The whole form tints to match (e.g. green-gold for In, red for Out, neutral for Transfer).
- **Date & time** auto-filled with the current moment, shown with weekday (e.g. `Sat, 05 Dec 2026 · 8:28 PM`). Tap to change (backdated entries).
- **Amount** via a **custom in-app number pad** (big keys, `00` key, backspace, Done) — faster than the phone keyboard. Includes a small built-in **calculator** (`1200+350`).
- **Category** picker: bottom sheet **grid of icon tiles** + "Edit categories" shortcut.
- **Account** picker: bottom sheet grid (Cash, Bank, Mobile wallet…) + "Edit accounts" shortcut.
- **Note** with **smart autocomplete** from past notes (type "D" → "Dahi", "Desi Aata"…). Picking a suggestion also pre-fills its usual **category and account**.
- Buttons: **Save** (save and close) and **Save & Add Another** (save, keep date/account, clear amount/note — for entering many items in a row).
- Field flow: after picking amount → category sheet opens → account sheet opens → note focused. Minimum taps.
- Entries are placed by date-time and **displayed newest first** (latest entry on top; ties broken by creation time, latest created on top). A backdated entry automatically slots into its correct place.
- **Running balance** is recomputed whenever an entry is added, edited, deleted or backdated.
- **Auto-save** to the on-device database the moment Save is pressed.
- Edit and delete entries; delete goes to **Trash** with an **Undo** snackbar and restore.
- Money stored as **integer minor units** (paisa) — never floating point. Decimals hidden when `.00`.

## 2. Book → Daily (day-book, Roznamcha style)

**Newest first** — like a bank statement: today at the top, the latest entry at the top of each day, older entries going down. Days are also newest first. Each day block, top to bottom:
- Day header: big date number, weekday chip, month/year, **Total In**, **Total Out**
- **Closing balance** (end of that day) = Opening + In − Out
- Entries, **latest first**. Each row: category icon + name, note, account, amount (In / Out coloured) and — **on every single row** — the **balance left after this entry** (e.g. `Bal Rs 1,035,434`). This is a core requirement: the user reconciles against bank statements entry by entry.
- **No time on the rows** — the order already shows the sequence. Time is still saved (it decides the order) and is shown only when the entry is opened for viewing/editing.
- **Opening balance** at the bottom (= previous day's closing, carried forward automatically)
- Example (real data, 5 Dec), top to bottom: Closing 1,034,514.25 · Dahi −100 Bal 1,034,514.25 · UPS Wire −160 Bal 1,034,614.25 · Panjy −100 Bal 1,034,774.25 · Chicken −560 Bal 1,034,874.25 · Mom Test −1,100 Bal 1,035,434.25 · Opening 1,036,534.25
- The top entry's balance always equals the day's closing — easy to verify at a glance.

**Running balance rules**
- Computed oldest → newest in strict date-time order (seconds included; ties by creation order), then displayed newest first.
- **All accounts** view → running balance of the total. **Filtered to one account** (e.g. Bank) → running balance of **that account only**, so it can be compared line by line with that account's statement.
- Adding, editing, deleting or backdating any entry instantly recalculates every balance after it.
- Balances are always calculated from the entries — never typed in by hand — so they can't drift.

## 3. Book → Calendar

Month grid. Each day cell shows In (top), Out, and Net. Weekends tinted. Today highlighted. Tap a day → jumps to that day in the Daily view.

## 4. Book → Monthly

List of months for the selected year; each month shows In, Out, Net, and expands into its **weeks** (e.g. `02.11 ~ 08.11`) with the same totals. Current week highlighted.

## 5. Automatic carry-forward (important)

- Balance **carries forward automatically** from day to day and month to month. Users **never** need a manual "Old Month Carry Forward" income entry.
- Carry-forward is shown as **Opening balance**, never counted as income — so income totals and income charts stay accurate.
- Every period (day/week/month/custom) shows: **Opening · In · Out · Net · Closing**.

## 5b. Balance Check (reconciliation with bank statement) — v1

Purpose: when the app balance and the bank balance differ (e.g. by Rs 10), find **exactly where** the difference started instead of re-checking every entry.

- **Check balance** button on any account: enter the **real balance from the statement** and its date-time.
- App shows its own balance at that same moment and the **difference** (✓ matched, or ⚠ off by Rs X).
- Each check is saved as a **checkpoint** and shown inside the ledger at its date-time (green ✓ "Matched with statement: Rs X" / amber ⚠ "Off by Rs 10").
- With several checkpoints, the app highlights the **range where the difference first appears**: between the last ✓ and the first ⚠. Only the entries in that range need checking.
- **Mark entries as verified** (tick) while going through the statement; verified entries get a small ✓.
- If the difference can't be found, **Add adjustment entry** for the exact difference (category "Balance adjustment", **excluded from In/Out reports**) so the books match again.

## 6. Home (dashboard)

- Current **total balance** (big, animated count-up)
- Today: In / Out / Net; This month: In / Out / Net with **% change vs last month**
- Accounts strip (balance per account)
- Last 7–30 days mini trend chart
- Recent entries
- Backup status chip ("Last backup: today 9:00 PM ✓")

## 7. Categories

- Separate **In** and **Out** categories, each with icon + colour.
- Defaults — Out: Food, Groceries, Household, Transport, Bills & Utilities, Rent, Shopping, Health, Education, Family, Social, Gift, Other. In: Salary, Business, Bonus, Allowance, Gift, Other.
- Add / rename / reorder / recolour / archive.

## 8. Accounts

- Default: **Cash**, **Bank**, **Mobile Wallet** (JazzCash / Easypaisa etc.), each with an **opening balance**. Add / rename / archive.
- **Transfers** between accounts (not counted as In/Out).
- Accounts screen: total balance + per-account balance; tap an account → its own ledger.

## 9. Reports

- Period selector: **Daily · Weekly · Monthly · Custom range**, with ‹ › to step through periods.
- Each report: Opening, Total In, Total Out, Net, Closing.
- **In / Out donut charts** by category, plus a ranked list with % chips and amounts. Tap a category → its entries.
- In vs Out bar chart; balance trend line.
- **Comparison with previous period** (▲▼ %).
- **Export**: PDF, Excel (.xlsx), CSV — share via WhatsApp, email, Drive etc.

## 10. Search & filters

- Search by note / amount.
- Filter by date range, type, category, account.

## 11. Backup & Restore

- **Google Drive automatic backup** — schedule **Off / Daily / Weekly / Monthly** + time. Runs in the background via **Android WorkManager** (even when the app is closed), only when online (option: Wi-Fi only). Missed backups run as soon as the phone is back online.
- **Sign in with Google** (native Android) — used only for backup; the app works fully without it.
- Private app folder on Drive (`drive.appdata` / `drive.file` scope — non-sensitive, no long Google review).
- **Backup now** button; keep the **last N backups** (e.g. 10); backup history with success/failure; notification if a scheduled backup fails.
- **Restore** from any listed backup (preview date + entry count, then confirm). Offered on first launch after reinstall / new phone.
- **Backup / restore on device** (local file) and **share backup file** (email, WhatsApp).
- **Export to Excel** and **Import from Excel** (template provided).
- **Reset**: "Delete all entries (keep categories & accounts)" and "Complete reset" — both with strong confirmation.

## 11b. Import from Money Manager (v1)

Bring a user's full history over from the **Money Manager** app (Realbyte) using its **Excel export** (`.xlsx`).

- **More → Backup & Restore → Import from Money Manager** → pick the exported file.
- **Confirmed file format** (from a real export): the `.xls` is actually an **HTML table** (UTF-8). Columns: `Date` (`dd/MM/yyyy HH:mm:ss`) · `Account` · `Category` (emoji prefix, e.g. `🍜 Food`) · `Subcategory` · `Note` · `PKR` (amount) · `Income/Expense` · `Description` · `Amount` · `Currency` · `Account`. Rows are newest first in the file; balances are computed oldest → newest on import. Also accept a real `.xlsx` in case newer versions export that. Handle Transfer rows if present.
- Strip the emoji from category names and use it as the category icon.
- A row whose note is **"Opening Balance"** becomes the account's **opening balance**, not income.
- **Preview screen before anything is saved**: number of entries, date range, total In / Out, list of categories and accounts found.
- **Map categories and accounts**: auto-match by name to InOutly's; anything missing is created automatically (user can rename/merge on the preview).
- **Carry-forward detection**: find manual "carry forward" entries (note contains "carry forward", or a 1st-of-month income equal to the previous month's closing) and **skip them by default** — InOutly carries balances forward automatically, so importing them would double-count the balance. User can untick any that are real income.
- **Opening balance**: ask for each account's balance on the day before the first imported entry (default 0).
- **Duplicate protection**: re-importing the same file doesn't create duplicates.
- After import: show a summary (imported / skipped / created categories) and the resulting closing balance, so the user can compare it with their real balance.
- Import is one transaction: on any error, nothing is saved.

## 12. Settings

Currency (default PKR; searchable world list), number format (`125,000` or `1,25,000`), first day of week, theme (dark / light / system), sounds on/off + volume, haptics on/off, backup schedule, categories, accounts, privacy policy link, about / version, rate app, send feedback.

## 13. Look, feel & sound

- **Luxury aesthetic**: dark mode first (deep black/navy with gold/champagne accents) + light mode. Clean modern typography, generous spacing, rounded cards, subtle glass/blur on sheets.
- Smooth **animations**: screen transitions, bottom sheets, list enter/exit, number count-ups, success checkmarks, chart reveals. Respect Android "remove animations".
- **Sound effects** (short, subtle, professional): entry saved (In), entry saved (Out), delete, undo, backup success, error.
- **Haptic** feedback on key actions (save, delete, number pad).
- Animated **splash screen** and premium **adaptive app icon**.
- All phone sizes + tablets; accessible (contrast, ≥ 48dp touch targets, TalkBack labels); Android back button behaves correctly.

## 14. Offline-first

- All data stored on-device in **SQLite**. App opens and works fully with **no internet**.
- Internet only needed for Google sign-in and Drive backup/restore.

---

## What we learned from the current app (Money Manager)

**Keep (works well):**
- Income / Expense / Transfer toggle with colour-coded form
- Auto-filled date + time with weekday
- Custom number pad with `00`, calculator, Done
- Category & account pickers as bottom-sheet tile grids
- Note autocomplete from past notes
- Save + "Continue" (add another)
- Daily / Calendar / Monthly (with weekly breakdown) views, month switcher, sticky In/Out/Total bar
- Stats donut charts with % list
- "Compared to last month %" figure
- Google Drive daily backup, local backup, Excel export/import, two reset levels

**Do better:**
- **Automatic carry-forward** — the current app needs a manual "Old Month Carry Forward" entry, which wrongly counts the previous balance as income and inflates income charts.
- **Running balance + opening/closing per day** — the current app shows only daily In/Out totals.
- **Closing balance at the top of each day and opening at the bottom**, matching the newest-first order.
- **Premium modern design** with animations, sound and haptics — the current UI is flat and dated.
- **Note suggestion also fills category + account** — fewer taps.
- **Cleaner amounts** — hide `.00` decimals.

---

## Later versions (NOT in version 1)

Budgets · Recurring entries · Udhaar (lend/borrow) tracker · App lock (PIN / fingerprint) · Hide balances · Receipt photos · Tags & long description · Encrypted backups · Daily reminder notification · Favourite/template entries (one-tap common entries) · Credit card accounts & liabilities · Home-screen widget · PC/web access.

---

## Proposed tech stack

React web UI wrapped as a real native Android app with **Capacitor** — keeps 21st.dev + shadcn components usable while giving native Android features.

| Area | Choice |
|---|---|
| App shell | **Capacitor** (native Android project, built in Android Studio) |
| UI framework | React 19 + TypeScript + Vite |
| Styling / UI | Tailwind CSS v4, shadcn/ui, **21st.dev** components |
| Design guidance | **ui-ux-pro-max** skill |
| Animation | Motion (Framer Motion) |
| Local database | IndexedDB via Dexie.js (built in v1; works offline inside the Android WebView). Can move to SQLite later behind the same repo functions if needed. |
| State | Zustand |
| Charts | Recharts |
| Dates | date-fns |
| Sounds | Howler.js |
| Haptics / status bar / splash | `@capacitor/haptics`, `@capacitor/status-bar`, `@capacitor/splash-screen` |
| Google sign-in + Drive | Native Android Credential Manager + Google Authorization API, Drive API v3 |
| Scheduled backups | Small custom **Kotlin plugin** using **WorkManager** |
| Notifications | `@capacitor/local-notifications` (backup failure only in v1) |
| Files / share | `@capacitor/filesystem`, `@capacitor/share` |
| Export / import | jsPDF + autotable (PDF), SheetJS (Excel/CSV) |
| Testing | Vitest (logic: balances, carry-forward, ordering) + emulator + real phone |

## Google Play Store requirements

- **Google Play Console developer account** — one-time US$25 fee (you register it yourself).
- New personal developer accounts must run a **closed test with at least 12 testers for 14 days** before production release.
- Release as an **Android App Bundle (.aab)**, signed, with **Play App Signing**.
- Target the **latest Android API level** Google Play requires at release time.
- **Privacy policy** web page (we draft it; it needs a public URL).
- **Data safety** form (data stays on device; Drive backup is user-initiated).
- Store listing: title, short + full description (include keywords: hisaab, hisaab kitaab, khata, roznamcha, cash book), icon 512×512, feature graphic 1024×500, phone screenshots, content rating.
- **Google Cloud project** with OAuth consent screen + Android OAuth client (package name + SHA-1 of debug key and Play signing key).

## Build phases

1. Project setup: Vite + React + Capacitor Android, design system (ui-ux-pro-max), SQLite.
2. Add Entry (number pad, pickers, autocomplete) + Daily day-book + running balance + carry-forward.
3. Calendar and Monthly views, categories, accounts, transfers, search & filter, **Balance Check (reconciliation)**.
4. Home dashboard + Reports + charts + PDF/Excel/CSV export, Excel import, **Money Manager import**.
5. Google sign-in + Drive backup/restore + WorkManager scheduling + local backup + reset.
6. Animations, sounds, haptics, splash & icon, settings polish.
7. Testing on emulator + real phone.
8. Play Store prep: signing, privacy policy, store listing assets, closed testing, production release.

## Development environment (this PC)

- Node.js v22 ✓
- Android Studio + Android SDK installed ✓ (we'll point the build to Android Studio's bundled Java and set `ANDROID_HOME` during setup)
- A real Android phone with USB debugging is recommended for testing sounds, haptics and background backups.

---

## Decisions

1. **App name:** "InOutly – Daily Money Tracker" ✓
2. **Package name:** `com.musab.inoutly` ✓ (permanent)
3. **Language:** English ✓
4. **Currency:** PKR default, changeable in Settings ✓
5. **Extras:** none in v1 — basic app first ✓
6. **Price:** Free, no ads ✓
7. **Money Manager import:** included in v1 ✓ — sample export received: `C:\Users\Musab\Downloads\2026-09-01_2026-12-31.xls` (62 entries, 10 Oct – 5 Dec 2026)
8. **Running balance on every entry + Balance Check (reconciliation):** included in v1 ✓
9. **Development data:** during development, load the user's real export above so every screen shows real data. This file is personal data: keep it on this PC only, never bundle it into the Play Store build or upload it anywhere.
