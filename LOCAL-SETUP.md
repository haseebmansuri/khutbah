# Khutbah app: run it on your computer

Updated 28 Nov 2026. TypeScript passes with no errors, the web build exports, and the demo server answers on port 4000. "Listen with my phone" was tested end to end with real khutbah recordings, and every screen was checked from 360 px phones to 1530×733 desktop windows (`scripts/bench-asr/`).

> **Keep the project on a plain local folder** (for example `C:\dev\khutbah-app`), **not** in OneDrive or another synced folder. In a synced folder the dev server took 3.5 minutes to build and showed a blank page; locally it takes about 7 seconds.

## 1. What you need

- **Node.js 22.13 or newer** (LTS 22 or 24): https://nodejs.org. The backend keeps its data in Postgres, run inside Node by PGlite (no install), and anonymous diagnostics in Node's built-in SQLite.
- **For a real phone:** the **Expo Go** app from the App Store or Play Store, and the phone on the **same Wi-Fi** as your computer.
- **Optional:** Xcode (Mac only) for the iOS simulator, Android Studio for the Android emulator.
- **Optional:** Python 3, only if you want to rebuild the Qur'an/hadith data. The data is already built and included.

Nothing needs an API key to run. One optional key, `ANTHROPIC_API_KEY`, turns on translation of the imam's own sentences and the after-khutbah notes; see section 6.

## 2. Unzip and install

```bash
unzip khutbah-app-local.zip
cd khutbah-app/app

npm install                 # app packages (takes a few minutes)
cd server && npm install && cd ..   # demo server packages
```

## 3. Start it (two terminals)

**Terminal 1: the demo server** (sample live khutbah, recorded khutbah, TV page)

```bash
cd khutbah-app/app
npm run server
```
You should see `Demo server on http://localhost:4000 (database: pglite)`.

For the mosque dashboard and imam console, start it with `npm run server:dev` instead: the sign-in screen then shows each sign-in code (development only; a real server sends it by email or SMS). The server's operator can also sign in with `ADMIN_TOKEN` from `app/.env`. To make your own account a super-admin (who approves masjids), add `SUPER_ADMINS=you@example.org` to `app/.env`. All settings: `app/.env.example`.

Database commands (in `app/server`, with the server stopped): `npm run migrate`, `npm run rollback`, `npm run backup`, `node cli.mjs restore FILE`. Tests: `npm test`.

**Terminal 2: the app**

```bash
cd khutbah-app/app
npx expo start
```

Then press a key in that terminal:

| Key | Opens |
|---|---|
| `w` | Web browser (quickest way to test everything, including Qur'an and hadith) |
| `i` | iOS simulator (Mac with Xcode) |
| `a` | Android emulator (Android Studio running) |
| scan the QR code | Expo Go on your phone |

If your phone cannot connect, the Wi-Fi may be blocking local traffic. Run `npx expo start --tunnel` instead.

## 4. What to try

1. Go through the 4 onboarding steps.
2. **Join a live khutbah:** tap Join and type `DEMO01` (the camera QR scanner only works on a real phone). Captions appear word by word, then the translation.
3. **Recorded khutbah:** open "Sincerity of Intention" from Home. The transcript highlights as it plays (the audio is silent placeholder audio).
4. **Listen with my phone:** use **Try a sample** to see the whole flow without a microphone, or **Microphone** in Chrome or Edge.
   - While it runs there are just two paragraphs: the Arabic, with Qur'an verses in the mushaf font, and the translation.
   - When the khutbah ends (or you tap Stop & save) you get the full text, each verse with its tafseer, and **See notes & lessons**.
5. **Qur'an tab:** search `2:255` or a surah name, tap play for recitation.
6. **Hadith, Duas, Learn, Calendar:** browse.
7. **Settings** (tap the language pill on Home): switch language (English, Hindi, Urdu, Roman Urdu, Bengali, Malayalam, Tamil), text size, light/dark.
8. **Mosque TV screen:** open http://localhost:4000/tv/DEMO01 in a browser (add `?lang=ur` for Urdu).

## 5. Known limits when testing locally

- **Live microphone captions do not work in Expo Go.** The speech recognition module needs a development build: `npx expo run:ios` or `npx expo run:android` (needs Xcode / Android Studio), or `npx eas-cli@latest build --profile development`. On the **web** (Chrome or Edge) the mic uses the browser's own speech recognition and works.
- **Hadith books, verse search and word by word need the data files on phones.** The web version reads them automatically. On a phone, see `EXPO_PUBLIC_DATA_URL` below. Without it, phones still get the Qur'an from a public CDN.
- **In "Listen with my phone", what gets translated without any key:**
  - Qur'an verses, with their verified translation.
  - Known khutbah formulas (the opening, shahada, salawat, closing dhikr and du'as), translated on the device.
  - The imam's own sentences only when `ANTHROPIC_API_KEY` is set (section 6) or the app runs as a published page. Otherwise those sentences show in Arabic with a short note.
  - The Join `DEMO01` live demo is fully translated, because the demo server sends sample translations.
- **Words & tafseer** read the local `study/` files when they are built (`scripts/build_study.py`). Otherwise they load from Quran.com and the tafsir CDN, which needs internet.
- **Camera QR scanning** needs a real phone. In a simulator, type `DEMO01`.
- Plain HTTP is for local testing only. Production needs HTTPS.

## 6. Optional settings

Put these in a file called `.env` inside `khutbah-app/app/`, then restart `npx expo start`.

```bash
# Use a demo server that isn't on this computer (normally found automatically)
EXPO_PUBLIC_API_URL=http://192.168.1.20:4000

# Let phones load hadith books and verse search from your computer
EXPO_PUBLIC_DATA_URL=http://192.168.1.20:8090/data/

# Translate the imam's own sentences and write the after-khutbah notes (read by the demo server only;
# never printed or committed - .env is git-ignored). Restart `npm run server` after adding it.
ANTHROPIC_API_KEY=...
# Optional: another model (default claude-opus-5-5)
# ANTHROPIC_MODEL=...
```

With the key, the demo server translates each new sentence once and stores it in its database (a translation memory), so repeated lines are instant and free. Check what it can do at http://localhost:4000/api/capabilities.

For `EXPO_PUBLIC_DATA_URL`, serve the `public` folder in a third terminal:

```bash
cd khutbah-app/app
npx serve public -l 8090 --cors
```

Replace `192.168.1.20` with your computer's Wi-Fi IP (Mac: `ipconfig getifaddr en0`, Windows: `ipconfig`).

## 7. Other useful commands

```bash
npx tsc --noEmit          # typecheck
npx expo-doctor           # check dependency versions if something breaks
npx expo export -p web    # static web build into dist/ (open with: npx serve -s dist)
node --dns-result-order=ipv4first ../scripts/fetch_uthmani.mjs   # rebuild public/data/quran-uthmani (Tanzil Uthmani text)
```

Notes:
- **Linting isn't set up in this project.** Running `npx expo lint` installs ESLint into `package.json` the first time.
- **Don't start the dev server with `CI=1`.** It turns off file watching, so your edits won't show.

## Share a live link (GitHub Pages)

The web app is published at **https://haseebmansuri.github.io/khutbah/**. Anyone can open it on a phone or computer, with no install and no account.

**To update the live app after changes,** run from `C:\dev\khutbah-app`:

```bash
node scripts/deploy-pages.mjs     # builds the web app for /khutbah/ and pushes it to the gh-pages branch
```

The site refreshes 1–2 minutes later. The first time only, GitHub must be told to serve it: in the repository, Settings → Pages → "Deploy from a branch" → `gh-pages` / `(root)` → Save.

**What the hosted app does and doesn't do:**
- There's no demo server online, so Join `DEMO01` and the recorded khutbah use the built-in demo.
- Listen with my phone works fully. Use Chrome on Android; on iPhone, Safari needs Siri/Dictation turned on.
- Qur'an verses and khutbah formulas are translated. The imam's own sentences stay in Arabic until a translation server with a key is hosted.

## 8. If something goes wrong

- **"Incompatible versions" or a red screen after install:** run `npx expo install --fix`, then `npx expo start -c` (the `-c` clears the cache).
- **Expo Go says the SDK version is not supported:** this project uses Expo SDK 57. Update Expo Go from the store.
- **Port 4000 or 8081 already in use:** close the other program, or run the server with `PORT=4001 npm run server` and set `EXPO_PUBLIC_API_URL=http://localhost:4001`.
- **Phone can't find the server:** check both are on the same Wi-Fi, allow Node through your firewall, or set `EXPO_PUBLIC_API_URL` to your computer's IP.

## What's in the zip

```
khutbah-app/
  LOCAL-SETUP.md          this guide
  README.md, PLAN.md, ENHANCEMENT-PLAN.md, RESEARCH-GLOBAL.md, REVIEW-AND-PITCH.md
  scripts/                Python data builders (optional)
  screenshots/
  app/
    src/                  screens (src/app), components, lib, content
    server/               demo backend on port 4000
    public/data/          Qur'an and hadith JSON
    assets/, app.json, package.json, package-lock.json
```
