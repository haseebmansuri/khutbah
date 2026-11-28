# Khutbah app: run it on your computer

Tested on 7 Nov 2026 from a clean copy: `npm ci` installs cleanly, TypeScript passes with no errors, the web build exports, the demo server answers on port 4000, and the web app opens on the onboarding screen with no console errors.

## 1. What you need

- **Node.js 20 or newer** (LTS 22 recommended): https://nodejs.org
- **For a real phone:** the **Expo Go** app from the App Store or Play Store, and the phone on the **same Wi-Fi** as your computer.
- **Optional:** Xcode (Mac only) for the iOS simulator, Android Studio for the Android emulator.
- **Optional:** Python 3, only if you want to rebuild the Qur'an/hadith data. The data is already built and included.

There are **no API keys or secret `.env` values** to set up. Two optional settings are listed in section 6.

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
You should see `Demo server on http://localhost:4000`.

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
4. **Listen with my phone:** use **Sample khutbah** mode to see the whole flow without a microphone.
5. **Qur'an tab:** search `2:255` or a surah name, tap play for recitation.
6. **Hadith, Duas, Learn, Calendar:** browse.
7. **Settings** (tap the language pill on Home): switch language (English, Hindi, Urdu, Roman Urdu, Bengali, Malayalam, Tamil), text size, light/dark.
8. **Mosque TV screen:** open http://localhost:4000/tv/DEMO01 in a browser (add `?lang=ur` for Urdu).

## 5. Known limits when testing locally

- **Live microphone captions do not work in Expo Go.** The speech recognition module needs a development build: `npx expo run:ios` or `npx expo run:android` (needs Xcode / Android Studio), or `npx eas-cli@latest build --profile development`. On the **web** (Chrome or Edge) the mic uses the browser's own speech recognition and works.
- **Hadith books, verse search and word by word need the data files on phones.** The web version reads them automatically. On a phone, see `EXPO_PUBLIC_DATA_URL` below. Without it, phones still get the Qur'an from a public CDN.
- **In "Listen with my phone", lines that are not Qur'an verses** are translated by Claude only when the app runs as a published page. Locally those lines show the Arabic with a note "Translation needs the app's translation service". Qur'an verses still show their verified translation. (The Join `DEMO01` live demo is fully translated, because the demo server sends sample translations.)
- **Camera QR scanning** needs a real phone. In a simulator, type `DEMO01`.
- Plain HTTP is for local testing only. Production needs HTTPS.

## 6. Optional settings

Put these in a file called `.env` inside `khutbah-app/app/`, then restart `npx expo start`.

```bash
# Use a demo server that isn't on this computer (normally found automatically)
EXPO_PUBLIC_API_URL=http://192.168.1.20:4000

# Let phones load hadith books and verse search from your computer
EXPO_PUBLIC_DATA_URL=http://192.168.1.20:8090/data/
```

For `EXPO_PUBLIC_DATA_URL`, serve the `public` folder in a third terminal:

```bash
cd khutbah-app/app
npx serve public -l 8090 --cors
```

Replace `192.168.1.20` with your computer's Wi-Fi IP (Mac: `ipconfig getifaddr en0`, Windows: `ipconfig`).

## 7. Other useful commands

```bash
npx tsc --noEmit          # typecheck
npx expo lint             # lint
npx expo-doctor           # check dependency versions if something breaks
npx expo export -p web    # static web build into dist/ (open with: npx serve -s dist)
```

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
