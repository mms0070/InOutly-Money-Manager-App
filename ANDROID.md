# InOutly on Android

The Android app is the same React app wrapped with **Capacitor 9** (`android/` folder), plus a small
native module for Google Drive backup that runs in the background.

## Requirements (already on this PC)

- Node.js 24+ (`node --version`)
- Android Studio (its bundled Java 21 is used for builds) and the Android SDK
- An emulator (`Medium_Phone_API_36.1`) or a phone with USB debugging

## Everyday commands

```powershell
npm run build
npx cap sync android
```

Then either open the project in Android Studio and press Run:

```powershell
npx cap open android
```

…or build and install from the terminal:

```powershell
$env:JAVA_HOME = "C:\Program Files\Android\Android Studio\jbr"
cd android; .\gradlew.bat installDebug; cd ..
```

### Live reload while developing (optional)

```powershell
npm run dev
$env:CAP_SERVER_URL = "http://10.0.2.2:5173"; npx cap sync android
```

Run the app; it now loads from the dev server (10.0.2.2 is "this PC" from inside the emulator).
**Before any release build**, clear it again: `Remove-Item Env:CAP_SERVER_URL; npx cap sync android`.

## What is native

| Piece | Where | What it does |
|---|---|---|
| Back button | `src/App.tsx` | Closes the top sheet/screen → returns to Home → minimises the app |
| Haptics | `src/lib/feedback.ts` | Real haptic engine via `@capacitor/haptics` |
| Export / backup files | `src/native/platform.ts` | Opens the Android share sheet (Drive, WhatsApp, Files…) |
| System bars & splash | `capacitor.config.ts`, `res/values/styles.xml` | Edge-to-edge, dark status bar, gold splash mark |
| Google Drive sign-in | `backup/DriveBackupPlugin.java` | Native Google sign-in, `drive.appdata` scope only |
| Background backup | `backup/BackupWorker.java` + `BackupScheduler.java` | WorkManager job at the chosen time, even with the app closed; Wi-Fi-only option; keeps last N; notifies on failure |

The app writes an always-current snapshot to `files/backup/latest.json` (same format as a
backup file); the background job uploads that snapshot to the private Drive app folder.

Android's own silent cloud backup is **disabled** for privacy (`allowBackup=false`,
`data_extraction_rules.xml`); phone-to-phone transfer stays allowed.

## Turning on Google Drive backup (one-time Google Cloud setup)

Drive backup needs an OAuth client for this app in Google Cloud. Until it exists, tapping
"Back up now" shows *"Google sign-in isn't set up for this build yet"* — the backup **file**
works meanwhile.

1. Open <https://console.cloud.google.com/> and create a project named **InOutly** (free, no billing needed).
2. **APIs & Services → Library** → search **Google Drive API** → **Enable**.
3. **Google Auth Platform** (menu: APIs & Services → OAuth consent screen) → **Get started**:
   app name *InOutly*, your support email, Audience **External**, your contact email → Create.
4. **Data Access → Add or remove scopes** → tick `.../auth/drive.appdata` → Update → **Save**.
5. **Audience → Test users → Add users** → your Gmail (needed while the app is in *Testing*).
6. **Clients → Create client → Android**:
   - Name: `InOutly Android (debug)`
   - Package name: `com.musab.inoutly`
   - SHA-1: the debug key fingerprint below. Release builds need two more Android clients:
     one for the upload key and one for the **Play App Signing** key (see [PLAY_STORE.md](PLAY_STORE.md)).
7. No `google-services.json` or client secret is needed for this sign-in method.

While the app is in *Testing*, Google may ask you to approve Drive access again about once a
week. Before the Play Store release, press **Publish app** on the Audience page (`drive.appdata`
is non-sensitive, so no security review is required).

Debug SHA-1 on this PC: `42:AD:FD:16:22:A8:10:38:FC:2F:A4:DD:2E:68:3C:8F:27:72:9F:A1`
Upload key SHA-1 (release builds): `47:11:4E:30:6E:26:77:89:70:EB:8E:90:4A:F8:B7:C9:57:E4:A5:C4`
(public certificate fingerprints, not secrets). To read the debug one again:

```powershell
& "C:\Program Files\Android\Android Studio\jbr\bin\keytool.exe" -list -v -keystore "$env:USERPROFILE\.android\debug.keystore" -alias androiddebugkey -storepass android -keypass android | Select-String SHA1
```

`drive.appdata` is a non-sensitive scope, so Google's lengthy security review is not required.
