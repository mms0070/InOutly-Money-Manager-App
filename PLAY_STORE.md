# Publishing InOutly on Google Play

This is the step-by-step guide for releasing InOutly on Google Play, plus everything to paste into Play Console.

## What is ready

| Item | Where |
| --- | --- |
| Signed release bundle (upload to Play) | `android/app/build/outputs/bundle/release/app-release.aab` (build it with the commands below) |
| Upload key (signs the bundle) | `C:\Users\Musab\InOutly-keys\inoutly-upload.jks` + `KEEP-SAFE.txt` (outside the repo, never committed) |
| Signing settings for Gradle | `android/keystore.properties` (git-ignored) |
| App icon 512 × 512 | [play-store/icon-512.png](play-store/icon-512.png) |
| Feature graphic 1024 × 500 | [play-store/feature-graphic.png](play-store/feature-graphic.png) |
| 6 phone screenshots 1080 × 1920 | [play-store/screenshots/](play-store/screenshots/) (sample data only) |
| Privacy policy | [docs/privacy-policy.html](docs/privacy-policy.html), served by GitHub Pages |
| Store listing text and Play Console answers | below |

## Two warnings first

1. **Back up the keys folder now.** Copy `C:\Users\Musab\InOutly-keys\` to a USB drive and to one more safe place, such as a password manager. The password is in `KEEP-SAFE.txt`. Without this key you can't upload updates until Google support resets it, which takes days.
2. **Don't install the release build over the app on your phone.** The test app on your phone is signed with the debug key. Android refuses to update an app signed with a different key, and the only way around that is uninstalling, which deletes the data. Move your data with a backup instead, as described in [Moving your own phone to the Play version](#moving-your-own-phone-to-the-play-version).

## Step 1: Turn on the privacy policy page

1. Open <https://github.com/mms0070/InOutly-Money-Manager-App/settings/pages>.
2. Under **Build and deployment**, set **Source** to **Deploy from a branch**.
3. Choose the branch **master** and the folder **/docs**, then **Save**.
4. After a minute or two these pages work:
   - Home page: <https://mms0070.github.io/InOutly-Money-Manager-App/>
   - Privacy policy: <https://mms0070.github.io/InOutly-Money-Manager-App/privacy-policy.html>

The app's About screen already links to the privacy policy.

## Step 2: Google Cloud (Drive backup for the release app)

Each signing key needs its own **Android** OAuth client in the same Google Cloud project. The debug one already exists.

1. Open <https://console.cloud.google.com/> and select the InOutly project.
2. Go to **Google Auth Platform → Clients → Create client**.
3. Application type **Android**, name `InOutly upload key`, package name `com.musab.inoutly`.
4. SHA-1 certificate fingerprint: `47:11:4E:30:6E:26:77:89:70:EB:8E:90:4A:F8:B7:C9:57:E4:A5:C4`
5. **Create**.

Later, after your first upload to Play (step 5), add one more client the same way, named `InOutly Play signing`. Its SHA-1 is in Play Console under **Test and release → App integrity → App signing**, in the **App signing key certificate** box. The app installed from Google Play is signed with that key, so without this client, Drive backup fails in the Play version.

**Publish the Google sign-in screen.** While it is in "Testing", only the test users you listed can connect Drive, and they must sign in again about once a week. Go to **Google Auth Platform → Audience → Publish app** and confirm. InOutly only uses `drive.appdata`, which is not a sensitive scope, so Google normally doesn't need to review it. Don't upload a logo on the Branding page, because a logo makes Google require verification.

## Step 3: Create the Play Console account

1. Go to <https://play.google.com/console/signup> and sign in with the Google account you want to own the app.
2. Choose **Yourself** (personal account).
3. Pay the one-time US$25 fee and complete identity verification with your CNIC or passport. The legal name must match the document.
4. Verify a real Android phone with the **Play Console** app when asked.
5. Developer name: this is shown on Play under the app. The privacy policy says "developed by Malik Musab". If you choose a different developer name, change that line in [docs/privacy-policy.html](docs/privacy-policy.html) to match.

Verification can take a few days.

## Step 4: Build the release bundle

From the project folder (Node 24 or newer):

```powershell
npm run build
npx cap sync android
$env:JAVA_HOME = "C:\Program Files\Android\Android Studio\jbr"
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
cd android
.\gradlew.bat bundleRelease
```

The file to upload is `android\app\build\outputs\bundle\release\app-release.aab`.

**For every new upload**, raise `versionCode` by 1 in [android/app/build.gradle](android/app/build.gradle), and change `versionName` (shown to users, for example `1.0.1`) and the version on the About screen ([src/screens/About.tsx](src/screens/About.tsx)). Play rejects a bundle whose `versionCode` was already used.

## Step 5: Create the app and upload

1. Play Console → **Create app**.
   - App name: `InOutly – Daily Money Tracker`
   - Default language: English (United Kingdom)
   - App or game: **App**. Free or paid: **Free** (an app can't become paid later)
   - Tick the declarations.
2. **Test and release → Testing → Internal testing → Create new release.**
   - Accept **Play App Signing** (Google keeps the final signing key, and you keep the upload key).
   - Upload `app-release.aab`, add short release notes and roll out to internal testers. Add your own Gmail as a tester.
3. Now add the second OAuth client from step 2 (the Play signing SHA-1).
4. Install from the internal testing link on a phone and test Drive backup and restore.

## Step 6: App content (Policy and programmes → App content)

| Question | Answer |
| --- | --- |
| Privacy policy | `https://mms0070.github.io/InOutly-Money-Manager-App/privacy-policy.html` |
| App access | All functionality is available without special access (no login) |
| Ads | No, the app does not contain ads |
| Content rating | Category **Utility, Productivity, Communication or Other**. Answer **No** to everything (no violence, sexual content, gambling, user chat, or sharing location). Expected rating: Everyone / PEGI 3 |
| Target audience | **18 and over** only. Not designed for children |
| News app | No |
| Health apps | No health features |
| Government app | No |
| Financial features | InOutly only records money the user enters. It does not move money, give loans, connect to banks or trade. If the list has a budgeting or personal finance tracker option, pick that. Otherwise pick **My app doesn't provide any financial features** |
| Advertising ID | No, the app doesn't use an advertising ID |

### Data safety

Google counts data as "collected" when it leaves the phone. The optional Drive backup sends the user's records to Google Drive, so the careful answer is to declare it:

| Question | Answer |
| --- | --- |
| Does your app collect or share any of the required user data types? | **Yes** |
| Is all of the user data collected by your app encrypted in transit? | **Yes** (HTTPS to Google Drive) |
| Which ways can users request deletion? | In the app (Delete all entries, Complete reset, uninstall), and Drive backups from Google Drive → Settings → Manage apps |
| Data type | **Financial info → Other financial info** (the entries, amounts and notes in the backup) |
| Collected or shared? | **Collected** only. Not shared: it goes to the user's own Drive, and the developer never receives it |
| Processed ephemerally? | No |
| Required or optional? | **Optional**: users choose whether to turn on Drive backup |
| Purpose | **App functionality** (backup and restore) |

Nothing else is collected: no location, contacts, identifiers, device IDs, analytics or crash logs.

## Step 7: Store listing (Grow users → Store presence → Main store listing)

**App name** (29 of 30 characters)

```
InOutly – Daily Money Tracker
```

**Short description** (74 of 80 characters)

```
Offline cash book: every rupee in and out, with a running balance. No ads.
```

**Full description**

```
InOutly is a simple, private cash book for your daily money. Write down every rupee that comes in and goes out, and always know exactly how much you have in cash, in the bank and in your mobile wallet.

It works like your hisaab kitaab notebook (khata or roznamcha), but it never makes an adding mistake. InOutly shows the running balance after every single entry, so you can check your records line by line against a bank statement.

RUNNING BALANCE AFTER EVERY ENTRY
• See the balance after each entry, for one account or for all of them together
• Opening and closing balance for every day and month
• Daily, calendar and monthly views of your day book

FAST ENTRY
• Money in, money out, or a transfer between your accounts
• Built-in calculator keypad
• Quick dates: now, yesterday, two days ago, or any date and time
• Categories with icons, and a note on every entry

MATCH YOUR BANK STATEMENT
• Balance Check compares your statement balance with InOutly's balance at that exact moment
• It shows where a difference started, so you can find the missing or wrong entry
• Mark entries as verified while you check them

REPORTS
• Today, last 7 days, last 30 days, month, year or any date range
• Totals, the change from the last period, average spent per day and where the money went
• Export to PDF, Excel or CSV: pick the columns, show In and Out separately or in one coloured column

BACKUP AND RESTORE
• Automatic backup to a private folder in your own Google Drive: daily, weekly or monthly
• Save a backup file and keep it anywhere
• Export everything to Excel, with the balance after each entry
• Import your old records from an Excel file

PRIVATE BY DESIGN
• Works fully offline
• No sign-up, no ads and no tracking
• Your data stays on your phone. Backups go only to your own Google Drive or to files you choose

MADE FOR YOU
• Pakistani Rupee by default, with 14 currencies to choose from
• 1,250,000 or 12,50,000 (lakh and crore) number formats
• Dark and light themes, soft sounds and gentle vibration, all optional

InOutly is made by an independent developer. Questions or ideas? Email musabsultan4553@gmail.com.
```

The listing doesn't name other apps on purpose. Play reviews listings that mention other brands, so the Money Manager import is described as "Import your old records from an Excel file".

**Graphics**

- App icon: `play-store/icon-512.png`
- Feature graphic: `play-store/feature-graphic.png`
- Phone screenshots: all six in `play-store/screenshots/`, in number order

**Categorisation and contact details**

- App category: **Finance**
- Tags: choose the closest ones, such as budget and expense tracking
- Email: `musabsultan4553@gmail.com`
- Website: `https://mms0070.github.io/InOutly-Money-Manager-App/`

## Step 8: Closed test, then production

New personal developer accounts must run a **closed test with at least 12 testers who stay opted in for 14 days in a row** before they can apply for production. Play Console shows the current rule on the Dashboard, because Google changes it from time to time.

1. **Test and release → Testing → Closed testing → Create track** (or use the default "Closed testing - Alpha").
2. Countries: Pakistan, plus any others you want.
3. Testers: create an email list with at least 12 Gmail addresses (family and friends). Aim for 15, in case someone drops out.
4. Upload the same bundle (or a newer one with a higher `versionCode`) and send it for review.
5. After approval, share the **opt-in link** with the testers. Each tester must open the link, tap **Become a tester**, then install InOutly from Play and keep it installed.
6. Ask them to use the app a little during the two weeks. Google asks what you learned from testing.
7. After 14 days: **Dashboard → Apply for production**, answer the questions, then create a production release.

## Moving your own phone to the Play version

Do this once the Play signing OAuth client from step 2 exists.

1. In the current app: **Back up now** on the Google Drive screen (older versions: More → Backup & Restore), and also **Save backup file** (More → Files) and send the file to yourself (Drive, WhatsApp or email).
2. Note your account balances.
3. Uninstall the old InOutly.
4. Install InOutly from the Play testing link.
5. **More → Google Drive → Connect Google account → Restore**, or **More → Files → Restore from backup file**.
6. Check that the balances match what you noted.

## Checklist for future updates

1. Raise `versionCode` and `versionName`, and update the version on the About screen.
2. `npm test`, `npm run build`, `npx cap sync android`, then `gradlew bundleRelease`.
3. Install the release APK (`gradlew assembleRelease`) on the emulator and check that it opens, that entries save, and that Back up now starts Google sign-in.
4. Upload to internal testing, check it on your phone, then promote it to production.

To remake the screenshots after the design changes, take 1080 × 2400 emulator screenshots with sample data only (never real data), name them `home.png`, `book.png`, `add.png`, `reports.png`, `check.png` and `about.png`, and run `python play-store/tools/make_graphics.py <folder>`.
