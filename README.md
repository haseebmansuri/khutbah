# Khutbah app: starter

React Native (Expo SDK 57, TypeScript, Expo Router) app for iOS and Android, plus a small demo server that stands in for the real caption pipeline. See `PLAN.md` for scope and architecture.

## What's new (mosques, accounts and a database, 1 Dec 2026)

- **Mosque broadcast:** an imam console (`/console`) sends the khutbah to every listener's phone (QR code, no app or account) and to a TV screen (`/tv/CODE`), with verified verses and translations arriving a moment after the Arabic. Printable QR poster.
- **Masjid directory** for Ahmedabad and Surat (`/masjids`), from OpenStreetMap plus masjids that add themselves, with the timings each masjid publishes and a "Live now" badge.
- **Mosque accounts:** committees sign in with a one-time code (email or phone), ask to manage their masjid (approved by a super-admin), publish timings, add committee members and see past broadcasts (`/mosque`).
- **Khutbah library** (`/khutbahs`) searches saved khutbahs and, on a server, everything said in mosque broadcasts.
- **Backend on Postgres** (PGlite locally, any Postgres via `DATABASE_URL`), with migrations, API tests (`npm run test:server`), backups and a CI workflow. Settings: `app/.env.example`.

## Earlier: fixes, accuracy and harakat (30 Nov 2026)

Every change here was tested in a browser: `scripts/bench-asr/chrome/nav-check.mjs` and `listen-check.mjs` (see `scripts/bench-asr/README.md`), plus two rounds of tap-testing every screen.

- **Calendar works on the live site.**
  - Home's Calendar, Coming up, topic and "All" links did nothing on GitHub Pages: the site lives under `/khutbah/`, which clashed with the `/khutbah` route. The tab is now `/jumuah` and recorded khutbahs are `/recorded/<id>`.
  - New Hijri month grid (`src/app/calendar/index.tsx`): Gregorian dates, today, Fridays, tappable special days (the specific day, e.g. Eid al-Adha rather than "first ten days"), and month arrows.
- **Live qibla compass** (`src/app/qibla.tsx`, `src/lib/compass.ts`).
  - It turns as the phone turns, smoothed, the short way round. It is correct when the phone is held flat; the old formula was off by tens of degrees there.
  - Android works without a tap. iPhone asks once and explains what to do if access is refused.
- **Fewer missed words** (`src/lib/listener.ts`).
  - Phones no longer keep a second microphone stream open (Chromium mutes Android's recogniser while another stream records), so phones show "Hearing words" instead of a loudness meter.
  - Pauses after 1–3 words wait 2.5 s, so short fragments join their sentence.
  - A recogniser that goes silent is restarted, repeated text from some recognisers is dropped, and listening resumes when you come back to the app.
  - An "update Chrome" hint is shown on Android Chrome before 157.
- **Listen screen** (`src/app/listen.tsx`).
  - Read aloud reads every sentence (it read only verses).
  - Leaving mid-khutbah, stopping early or a microphone error keeps and saves what was heard, and a saved length leaves out pauses.
  - Arabic is in Amiri again (nested text had fallen back to the body font).
  - A paraphrased verse keeps the imam's words; word-for-word quotations still snap to the verified text.
  - From similar apps: Both / Arabic / Translation switch, A−/A+ up to 1.7×, and Share / Copy after the khutbah.
- **Harakat on the imam's own words (opt-in, off by default)** (`src/lib/tashkeel/`).
  - CATT-EO (Apache-2.0, 22 MB, runs in the browser; no server) plus a spelling lexicon. Qur'an verses and known formulas always keep their verified text.
  - Measured on Chrome-style Arabic: about 3% of words get a wrong mark on khutbah formulas and about 15% on modern Arabic, with unsure letters left bare. That is why it is opt-in and labelled automatic. Numbers and tools are in `scripts/diac/`.
  - The phrasebook no longer shows a vowelled formula with a و or ال the imam didn't say.
- **Other fixes from the tap-test:**
  - Notes ask before deleting, save the reflection while typing, copy when there is no share sheet, and give real lessons.
  - Recorded khutbahs: the seek bar works and scrolling stops auto-follow. The live sample stays ended.
  - Jumping to Ayat al-Kursi no longer freezes, and Qur'an search knows common spellings.
  - Settings labels aren't cut off, a not-found page was added, and stack screens opened by link get a Home button.
  - Word-by-word and tafseer data now ship with the site (`public/data/study`, from `scripts/fetch_study.mjs`).
- **Privacy:** Home and onboarding now say that anonymous diagnostics are on and can be turned off in Settings. Khutbah text is sent only with "Help improve accuracy".

## Earlier: "Listen with my phone" (28 Nov 2026)

Measured on three real khutbah recordings. See `scripts/bench-asr/RESULTS.md` for the numbers and `scripts/bench-asr/README.md` to rerun them.

- **Two paragraphs while the khutbah runs** (`src/app/listen.tsx`).
  - One continuous Arabic paragraph, with recitation inline, and one translation paragraph. No cards and no new line per sentence.
  - "." closes each sentence at the imam's pause, and "…" shows while waiting for his next words.
  - Phones stack the two panels; wide screens put them side by side. Each panel follows the newest words, with "Jump to live" after scrolling up.
- **Listening doesn't stop by itself** (`src/lib/listener.ts`).
  - One recogniser session is used throughout. Sentences are marked at pauses without stopping recognition, so no words are repeated or lost at sentence edges.
  - Drops and network errors are retried with back-off. Only permission or microphone errors end it.
  - The old version stopped at 20:12 of a 26-minute khutbah and at the first network error.
- **The end of the khutbah is detected** (`src/lib/khutbah-end.ts`).
  - Closing markers: 16:90 plus "فاذكروا الله… يذكركم", "والله يعلم ما تصنعون", or the iqamah. After 8 s of silence, listening stops and the notes appear.
  - The first khutbah's "أقول قولي هذا…" and the sitting are never taken as the end.
- **Qur'an snapped to the verified text** (`src/lib/verse-detect.ts`).
  - Recited verses are replaced by the Tanzil Uthmani text in the Amiri Quran mushaf font, with ayah markers, and their verified translation is shown once.
  - Verses split by a pause are matched across the pause.
  - Khutbah formulas (isti'adha, takbir, khutbat al-hajah, "بارك الله لي ولكم…") are no longer shown as verses.
  - On the test recordings: 3/3 verses in the Juma khutbah, 21/23 in the 26-minute one, 0 wrong verses.
- **After the khutbah:** both full paragraphs, each verse with a tafseer excerpt (Al-Mukhtasar, or Ibn Kathir for Urdu) and Words & tafseer, and the notes (summary, lessons, action).
- **Translation where it helps:**
  - Known khutbah formulas have ready translations on the device (`src/lib/content/phrasebook.ts`, not yet scholar-reviewed).
  - Qur'an verses use their verified translations.
  - Only the imam's own sentences go to the translator: the demo server's model (`server/claude.mjs`, needs `ANTHROPIC_API_KEY` in `app/.env`) behind a SQLite translation memory (`server/db.mjs`), so each sentence is translated once.
- **Responsive:** every screen is checked at 360 px, 390 px, 768 px, 1024 px, 1440 px and a short 1530×733 window (`scripts/bench-asr/chrome/screens.mjs`).
- **Credits:**
  - The Uthmani Qur'an text is © Tanzil Project (https://tanzil.net), CC BY 3.0. It is fetched from the Quran.com API by `scripts/fetch_uthmani.mjs` into `public/data/quran-uthmani/`.
  - The mushaf font is Amiri Quran (SIL Open Font License).
  - Harakat for the imam's words: CATT-EO by Abjad AI (Apache-2.0, `public/data/models/CATT-LICENSE.txt`), run with onnxruntime-web from jsDelivr.
  - Fallback word-by-word comes from Quran.com, and tafsir from spa5k/tafsir_api.

## Earlier: beige & green redesign (24 Oct 2026)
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

npm run server        # API + live stream on port 4000 (npm run server:dev shows sign-in codes)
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
