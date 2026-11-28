# Khutbah app: starter

React Native (Expo SDK 57, TypeScript, Expo Router) app for iOS and Android, plus a small demo server that stands in for the real caption pipeline. See `PLAN.md` for scope and architecture.

## What's new (beige & green redesign, 24 Oct 2026)
- **New design:** parchment beige, deep emerald and antique gold, with an eight-pointed star (girih) pattern, a mihrab arch on Home, Marcellus titles and DM Sans text. Light and dark themes.
- **Five tabs:** Home, Khutbah, Qur'an, Duas, Learn (Settings opens from the language pill on Home).
- **Listen with my phone** (`src/app/listen.tsx`): big Start/Stop button, live Arabic captions from the microphone (browser speech recognition, `ar-SA`), Qur'an verses detected and shown from the verified text (`src/lib/verse-match.ts`, word-pair index over all 6,236 verses), other lines translated (`src/lib/translate.ts`: Claude via the published page's `sample` capability; a server translator can plug in there). A **Sample khutbah** mode shows the whole flow without a microphone. Phones need a speech-to-text service (e.g. a dev build with a speech module or the server pipeline) before the mic works natively.
- **Stop button** in the khutbah player, and Play / Pause / Stop in the Qur'an reader.
- **Full Qur'an:** 114 surahs, Arabic (Tanzil Simple), transliteration, and translations in English, Urdu (Mufti Taqi Usmani), Hindi, Bengali, Malayalam, Tamil. Search by name, number, `2:255`, or Arabic words. Ayah-by-ayah recitation (Mishary Alafasy via everyayah.com) that moves to the next ayah on its own.
- **Hadith books:** Sahih al-Bukhari (7,274), Sahih Muslim (7,360), 40 Nawawi, 40 Qudsi, 40 Dehlawi, by chapter, with gradings; Urdu for Bukhari and Muslim, Bengali for Nawawi.
- **Khutbah calendar** (`src/lib/content/calendar.ts`): today's Hijri date, all 12 months (meaning, why they matter, khutbah topics), 14 special days (Ashura, 12 Rabi' al-Awwal, Isra and Mi'raj, 15 Sha'ban, Ramadan, Badr, last ten nights, Eid al-Fitr, six of Shawwal, first ten of Dhul Hijjah, Arafah, Eid al-Adha, Tashriq) each with why, what to do, khutbah topics, ayat and hadith references, and notes where scholars differ. A moon-sighting note for India. "This Friday" suggests a topic from the season or from 17 general Jumu'ah topics. Sunnahs of Friday.
- **Duas:** 14 categories (morning and evening, sleep, food, home and mosque, travel, hardship, forgiveness, family, knowledge, health, loss, rizq, 23 Rabbana duas, salawat) plus the feelings and life moments library.
- **Learn:** five pillars, six articles of faith, wudu, salah, rak'ahs, fasting, zakat, Jumu'ah, 99 Names of Allah, 25 prophets.
- **Bayans:** 9 scholars (Urdu, Hindi and English) and 14 topics, linking to YouTube searches (no embeds, no endorsement).
- **Data:** `scripts/build_data.py` builds `public/data/` (Qur'an and hadith JSON); `scripts/curate_quran.py` builds `src/data/quran.json` with every verse the app references. Web reads `data/` next to the app; phones read `EXPO_PUBLIC_DATA_URL`, falling back to the fawazahmed0 CDN for the Qur'an.

**Needs review before launch:** hadith duas, calendar text and knowledge pages should be checked by a scholar; translation licences must be confirmed for commercial use.

## Earlier (India launch build, 24 Oct 2026)
- **New look and tabs:** Home (next Jumu'ah, join live, mood shortcuts, recent khutbahs), Library, Settings. Works on phones and on the web (content column capped at 760px on desktop).
- **Verse-style reading:** every khutbah line shows the Arabic, then the full translation underneath, like a Qur'an reader. Toggle **Line by line / Full translation** (the whole khutbah as running text, the spoken line highlighted).
- **Player bar:** seek, previous/next line, repeat line, speed (0.75x to 1.5x), share.
- **Tappable Qur'an references** open the verified verse (Tanzil text + translation) with its review status.
- **Library:** 8 feelings (sad, anxious, angry, grateful, lonely, lost, guilty, waiting) and 9 life moments (exams, marriage, parenthood, illness, grief, work, travel, new start, Ramadan), each with ayat, duas and bayans. Qur'an text and translations are fetched by `scripts/fetch_quran.py`; hadith duas are marked "Not yet reviewed" until a scholar checks them.
- **India languages:** English, Hindi, Urdu (Nastaliq font), Roman Urdu, Bengali, Malayalam, Tamil. Missing translations fall back to English with a note.
- **Settings saved on the device:** language, text size, view, show Arabic, show transliteration.
- **Live:** focus mode (screen stays on, everything else hidden), "Jump to live" when you scroll up.
- **Runs without a server:** if the API can't be reached (e.g. the web preview), the app uses the bundled demo khutbah and an in-app demo live stream.

Web build: `npx expo export -p web` (single-page app in `dist/`).

## What works now
- **Home:** join a live khutbah, pick your language (English, Urdu, Roman Urdu, Hindi), list of recorded khutbahs.
- **Join:** scan a mosque QR code with the camera, or type the code (`DEMO01`).
- **Live:** Arabic captions appear word by word, then the translation; late joiners see what was already said; auto-reconnect.
- **Recorded:** audio player with transcript that highlights and scrolls in sync, tap any line to jump there, Qur'an/Hadith reference badges with review status, summary and key lessons.
- **TV screen:** open `http://<server>:4000/tv/DEMO01` on a mosque TV for big captions plus the join QR (`?lang=ur` for Urdu).

The demo server loops one sample khutbah ("Sincerity of Intention", about 90 seconds) and serves silent placeholder audio. Its translations and references are sample data and must be reviewed by a scholar before real use.

## Run it
Requires Node 20+.

```bash
cd app
npm install
cd server && npm install && cd ..

npm run server        # demo API + live stream on port 4000
npx expo start        # then press i (iOS simulator), a (Android), or w (web)
```

On a real phone, install **Expo Go**, scan the QR code that `expo start` prints, and keep the phone on the same Wi-Fi as your computer. The app finds the demo server on your computer automatically; to point it somewhere else set `EXPO_PUBLIC_API_URL=http://<host>:4000`.

The camera scanner needs a real device. In the simulator, type `DEMO01`.

## Project layout
```
app/
  src/app/              screens (Expo Router)
    index.tsx           home
    join.tsx            QR scan / code entry
    live/[code].tsx     live captions
    khutbah/[id].tsx    recorded khutbah player + synced transcript
  src/components/       language picker, caption/segment card
  src/lib/              API client, live caption hook, languages, theme, types
  server/               demo backend (REST, WebSocket stream, TV page)
    data/demo-khutbah.json
```

## Next steps toward the pilot
1. Swap the demo stream for the real caption worker (LiveKit audio in, Azure/Speechmatics STT, Qur'an verse matcher, translation), keeping the same WebSocket messages (`hello`, `partial`, `final`, `ended`, `reset`).
2. Add accounts and saved khutbahs (Supabase auth + Postgres).
3. Generate summaries, lessons and Roman Urdu with Claude after each khutbah, then route them through the mosque's review queue.
4. Build with EAS: `npx eas-cli@latest build -p ios` / `-p android`. Replace `com.example.khutbah` in `app.json` with your bundle id first.

Production needs HTTPS for the API; the plain-HTTP setup here is for local development only.
