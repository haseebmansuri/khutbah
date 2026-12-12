# PROJECT_STATUS.md

**Current phase:** Phases 0, 1 and 2 are built and tested (1 Dec 2026). Phase 2 was built without a paid provider, on the user's "first do everything, after that we will think about it". The choices it needed are recorded as DECISIONS B-1 to B-7 for review. Hosting, sign-in delivery (email or SMS), P-3/P-4 and P-6 are **still the user's decisions**. Phase 3 has not started.

**Launch prep: online, free, no laptop (13 Dec 2026):**
- **Prepared khutbah text** (`app/src/lib/script-follow.ts`, console). The imam or the masjid pastes the khutbah before starting. The browser's recogniser only finds where the imam is; listeners get the written sentences word for word as he finishes each one. Words he adds go out as recognised; parts he skips are never shown; a jump far ahead needs the next sentence to confirm it. The server's accurate recogniser, if running, only brings out sentences the browser missed.
  - `scripts/bench-asr/follow-eval.mjs`: 16/16 checks (follow, skip, asides, reload) on juma, eid, emotional and masjid2. Delay after the imam finishes a sentence: median 2–8 s.
  - Known limit: through a loudspeaker the browser hears so little that a short skipped part can still be shown (the catch-up that restores missed sentences also restores it). A cable from the mixer avoids this.
- **Free hosting ready** (`DEPLOY.md`): Railway free + Neon free Postgres + Brevo email API (300/day) for sign-in codes; Render as backup; Dockerfile; keep-awake on Fridays (GitHub cron + cron-job.org). Free hosts block SMTP, so email goes over Brevo's HTTPS API. Hugging Face Docker Spaces now need a paid plan.
- **CI fixed**: a committed `app/expo-types.d.ts` gives a fresh clone Expo's web style types (CI had failed since 4 Dec).
- **Needs the owner**: Neon, Brevo and Railway sign-ups and their keys; Vercel `EXPO_PUBLIC_API_URL`; a real Friday test.
- **Next for accuracy off the text**: Deepgram Nova-3 Arabic ($200 free credit, no card) and Speechmatics ($100) streaming, once signed up.

**Accurate words on the imam's console (6 Dec 2026, free):**
- The khutbah server can run Cohere Transcribe Arabic as int8 on its own CPU (`app/asr/cohere_server.py`, `LOCAL_ASR_URL`). About 3 GB of memory; 0.6–0.9 s of work per second of audio on this laptop, so it keeps up.
- The console records the microphone in 22–30 s pieces cut at the imam's pauses. Listeners see the browser's quick draft at once, then the accurate words replace it about half a minute later. If the recogniser is down, slow (over 60 s behind) or hears nothing, the browser's words go out instead.
- The imam can choose "Instant only". Through a masjid loudspeaker it is much better than Chrome (see `scripts/bench-asr/RESULTS.md`).
- Tests: API 27/27 (2 new), accurate-check 8/8, broadcast-check passes, typecheck clean.
- Open: no real masjid test yet; the saved database `app/server/data/pg` no longer opens (PGlite aborts at start); Deepgram and Speechmatics free credits not tested (need the user's sign-up).

**The demo's look across the whole app (4 Dec 2026, user's "demo UI UX in our app, exact"):**
- Tabs are now **Today · Live · Qur'an · Dhikr · You** in a floating glass bar. Duas and Learn moved to `/duas` and `/learn` (reached from Today's tiles and You > More). `/tasbih` links open the Dhikr tab.
- Colours follow the sky: the night palette (green-black and lantern gold) runs from Maghrib to sunrise, using the real prayer times for the chosen city. You > Theme sets Auto, Day or Night.
- Today: a sky that changes through the day (stars, sun or moon, swaying lanterns at night, mosque skyline), the next prayer with a live countdown, the day's prayer arc, the Jumuʿah card, the Friday checklist, the heart check-in, the ayah of the day, tiles and "continue reading".
- You: "Your sky" (each saved khutbah is a star), counts, the heart's week and private notes, theme and language, and links to everything else.
- Tests: wellbeing-check (now also tabs and theme), nav-check and listen-check pass on the dev server; wellbeing-check and nav-check pass on the Pages build.

**Design prototype built into the app (4 Dec 2026, user's "turn the demo into full app so we will go live"):**
- **How is your heart today?** Home card with six feelings, "More feelings" (14 in four families), the week's check-ins and private notes. `/heart`: strength (a little / quite a lot / too much), then a verse revealed word by word, a dua, a hadith, one small step, breathing with dhikr, a private journal, and "How do you feel now?". "Too much", and grief, loneliness or overwhelm, show the Tele MANAS helpline (14416). Everything stays on the device.
- **Tasbih:** a library of 17 dhikr by occasion (for now, after salah, morning, evening, Jumuʿah, sleep, hard times, any time, Ramadan, Dhul-Ḥijjah), each with its virtue and source. Counts 7/11/33/99/100/1000/no limit or your own; fixed sequences stay as narrated. After salah offers both 33·33·33+1 (Muslim 597) and 33·33·34 (Muslim 596). The 80 salawat after Asr on Friday says its narration is graded weak by many scholars.
- **Qur'an:** Sunnah readings (Al-Kahf first on Friday), Surah / Juz / Saved tabs, and an "Aa" panel: both / Arabic only / translation only, transliteration, memorise, repeat each ayah 1/3/5×, text size.
- **Friday:** a Jumuʿah checklist on Home and a salawat banner in the tasbih, only on Fridays.
- Tests: typecheck clean; new `chrome/wellbeing-check.mjs` 51/51 on the dev server and the Pages build; nav-check passes; error sweep includes `/heart` and `/tasbih` links.
- Open: no scholar has reviewed the new duas, hadith references and dhikr counts; the new strings are English only in Hindi and Urdu mode.

**Free translation model (2 Dec 2026, user's "make a model, check accuracy before and after, free first, work in a loop"):**
- Without a paid key the app translated **none** of the imam's own words.
- The server now uses a free open model first: Gemma-4-E4B (Apache-2.0) through llama.cpp, `LOCAL_LLM_URL`, with 4 fixed examples per language plus glossary fixes.
- On 40 real khutbah sentences (chrF++, from 0): English **56**, Urdu **48**, Hindi **41**, Roman Urdu **44**. It takes about 6 s a sentence on this laptop's CPU.
- We also fine-tuned our own small model, khutbah-mt (opus-mt-ar-en, 0.4 s). English rises from 32 to 40. It is held back until P-6.
- Eight free options were measured; see `scripts/bench-mt/RESULTS.md` and DECISIONS C-1 to C-3.
- The server has a new test: 19/19 pass. The free path was checked end to end with the real model.
- Open:
  - a native and scholar check of the silver references;
  - which Hindi register to use (formal or Hindustani);
  - where the model runs for real users (P-2);
  - the speech-recognition accuracy loop (next).

**Full validation (2 Dec 2026):** Phases 1 and 2 are committed locally (`d10fed0`, `5799bea`), not pushed. Everything was re-run against a fresh static build:
- Typecheck is clean.
- API tests pass 18/18, including a new hostile-input test.
- Browser suites: nav-check 36/36, listen-check 36/36, broadcast-check 56/56.
- All 204 responsive screens are clean. The `notes` screen was re-run alone after the test tab crashed: it held one page open for 34 routes, so this was not an app fault.
- The error sweep found 0 errors.
- Offline evals match `RESULTS.md`: juma 3/3 and emotional 23/23 verses, end detection stops all 3 recordings, and tashkeel, vowel and phrase checks pass.

An independent code review of the two commits found 3 ways for anyone to crash the server. All three are **fixed**, with a regression test:
- a WebSocket upgrade with an unparseable URL;
- no `'error'` listener on sockets, so any frame over 64 KB crashed it;
- a console message of `null`.

It also fixed the admin-token comparison, which threw on non-ASCII input and leaked the token's length.

**The other 12 review findings, fixed 3 Dec 2026.** The server tests went from 19 to 25; the new ones are marked "test". nav-check, listen-check and broadcast-check pass against the new server.
1. **Proxy IP.** `TRUST_PROXY=N` now takes the N-th `X-Forwarded-For` entry from the right: the one the proxy added. Before, it took the left-most entry, which the client writes. (test)
2. **Sign-in lock-out.** The hourly cap now counts per address *and* network (5), plus 15 from everywhere. Any valid code works, so a stranger's request doesn't cancel the imam's code. Migration `002` adds `ip_hash`. (test)
   - Still possible: someone using 3 or more networks can use up the 15. That is the limit of what can be done without stricter checks.
3. **Code guesses.** A guess is counted and checked in one database statement, and a code can be used only once. Parallel guesses can no longer get more than 5 tries.
4. **Ended elsewhere.** When a broadcast ends (its own End, a newer broadcast at the masjid, or the 3-hour timer), the server tells every console and closes it. The console shows why it ended. A console reopening an ended broadcast is told the same. (test)
5. **Saved before acknowledged.** A sentence is acknowledged only after it is stored. A failed write is not acknowledged, so the console resends it and the write is retried.
6. **SUPER_ADMINS.** It is checked on every request, so taking an address off the list demotes it at once, including existing sign-ins. (test)
7. **End while offline.** After End, the console keeps reconnecting until the server confirms the end. It says "Sending the last sentences…" until then, and keeps the resume key.
8. **Last translations after the end.** Listeners stay connected after "ended" until every sentence has its translations, for up to 90 s.
9. **Restart.** A paused broadcast stays paused (`live_sessions.on_hold`). Sentences whose translation was still running are translated again after the restart. (test)
10. **Development mode.** A hosted database (`DATABASE_URL`) without `NODE_ENV=development` counts as production, so it needs `AUTH_SECRET` and gets strict CORS. Development sign-in codes are shown only to this computer or the local network. (test)
11. **Restore.** The backup is checked in memory first. If the restore still fails, the previous database is put back. (test)
12. **Backup password.** `pg_dump` gets the database password through `PGPASSWORD`, not on its command line.

**Previous checkpoint (1 Dec 2026):** Test results: typecheck clean; API tests 17/17; broadcast-check 56/56 (three runs, including the 15 new account checks); nav-check and listen-check (full) pass; all 204 responsive screens clean; error sweep clean on two runs in a row (37 routes × 3 languages; before the fix, the masjid page sometimes timed out waiting for OpenStreetMap's map server, so the sweep now stands in a blank map, and the app adds the map only after the page loads); live site sweep clean (the site is unchanged). The offline speech evals were not re-run: the recognition and verse-matching code did not change.

## Phase 2: what was built (1 Dec 2026)

| Item | Where | Notes |
|---|---|---|
| Postgres + pgvector | `app/server/pg.mjs`, `migrations/001_init.*.sql` | Any Postgres through `DATABASE_URL`; otherwise PGlite (Postgres 18 in WebAssembly) in `server/data/pg`. Tables: data sources and licences, users, masjids (OSM layer + masjid-added), committees, published profiles, sign-in codes, sessions, broadcasts, transcript sentences (original + normalised + search column), translation memory, notes, review queue (`verifications`), audit log. Migrations run up and down |
| Accounts and roles | `server/auth.mjs`, app `lib/account.ts`, `components/sign-in-card.tsx` | One-time codes to email or phone (hashed; tries and rates limited). Roles member / reviewer / super-admin; masjid committees (admin, member). `ADMIN_TOKEN` kept as the operator's break-glass sign-in. Delivery of codes is pluggable: development shows or logs them |
| Directory, claims, review queue | `server/directory.mjs`, app `components/mosque-admin.tsx`, `/mosque` | OSM layer loaded at start-up. A committee asks to manage a masjid or adds a missing one; a super-admin approves (recorded with who, when, why). Admins add and remove committee members. Approved masjid-added entries appear in the directory with their own attribution |
| Broadcasts in the database | `server/broadcast.mjs` | Only a masjid's committee (or a super-admin) can broadcast for it. Every sentence is stored as it happens. Live broadcasts come back after a restart (the console reconnects and resends its queue, nothing duplicated). Ended broadcasts open by their code from the database |
| Search | `GET /api/search`, library `/khutbahs` | Arabic without harakat (Arabic stemmer), English (stemmed) and every translation. The library shows "From mosque broadcasts". Opening an ended broadcast no longer saves it as "heard" unless asked |
| API hardening | `server/http.mjs`, `index.mjs` | Size limits and validation on every route, JSON errors, per-IP rate limits, CORS limited in production, one JSON log line per request, `/healthz`, graceful shutdown; production refuses to start without `AUTH_SECRET` |
| Backups | `server/backup.mjs`, `cli.mjs` | PGlite: daily gzipped copy, keep 7; `node cli.mjs restore FILE`. Hosted: the provider's backups, plus `pg_dump` when installed |
| Phase 1 data moved | `server/import-sqlite.mjs` | 10 broadcasts, 29 sentences and 1 published profile moved from SQLite; anonymous diagnostics stay in SQLite (B-5) |
| Tests and CI | `server/test/*.test.mjs` (17), `chrome/broadcast-check.mjs` (+15 account checks), `.github/workflows/ci.yml` | CI runs typecheck, API tests and three browser suites on every push (not run yet: it needs a push) |
| Settings | `app/.env.example`, `npm run server:dev`, `npm run test:server` | Every server setting listed, no secrets |

**Also fixed in this round:**
- **Server bug (since the first Listen version):** the server's Arabic normaliser removed every letter, so every Arabic sentence shared one translation-memory key. With a translation key set, the first stored translation could have been served for later sentences. Fixed, with a test. The local memory was empty, so nothing wrong was stored.
- The five code-review leftovers:
  - Qibla in landscape.
  - Translations arriving after leaving the Listen screen are added to the saved khutbah.
  - The Qur'an reading place is written when the page is hidden.
  - Reminders re-check blocked notifications every time one is turned on.
  - The desktop stall watchdog falls back to the phone rule when the loudness meter fails.
- The directory, masjid page, TV screen and khutbah library are now in Hindi, Urdu and Roman Urdu (53 new interface strings, machine-written, not yet reviewed by a native speaker).

**Phase 2 known issues and limits:**
- **Not hosted.** The database is PGlite on this computer; the live site (GitHub Pages) still has no backend. Hosting needs the user's choice (P-2).
- **Sign-in codes are not sent anywhere yet:** a development server shows them on screen (`server:dev`) or in its log. Production refuses to send them until email or SMS delivery is chosen and set up.
- **The console and mosque dashboard are English-only.** Listener screens are translated.
- **Rate limits live in memory** (one server). A second server instance would need a shared store.
- **The CI workflow has not run yet** (it runs after a push).
- **pgvector is enabled but unused** until Phase 4 (embeddings).
- **No reviewer screens yet** for content (Qur'an, hadith, phrasebook): the review queue holds masjid requests only. Content review is Phase 3.

## Phase 1: what was built (1 Dec 2026)

| Item | Where | Notes |
|---|---|---|
| Mosque broadcast server | `app/server/broadcast.mjs`, `translate.mjs` | Create a session (admin token): code + random console key. Console WebSocket in, listener/TV WebSocket out. Arabic sent at once, translations sent when ready (A-8). One live session per masjid; abandoned sessions end after 3 h (A-9). History in SQLite |
| Imam console | `/console` (`app/src/app/console.tsx`, `lib/broadcast.ts`) | Sign-in, masjid, title, imam, languages. Live view: Arabic preview, mic and network status, listener count, pause/resume, end with confirmation, QR, join link, TV link, poster link. Resumes after a browser reload. Sentences sent while offline are queued and resent. Warns when opened on `localhost` (phones can't reach it) |
| Mosque-mode listener | `/live/[code]` | Now the same two continuous paragraphs as Listen with my phone (`components/live-text.tsx`). Verified verse translations, translations arriving later, "mosque paused" notice, verses and notes after the end. The bottom bar says "Following live", not "Recording" |
| TV / projector | `/tv/[code]?lang=` | Big Arabic plus translation, scaled to the screen; language tabs; QR; live/paused/ended status; keeps the screen awake. Checked at 1920×1080 |
| QR poster | `/poster/[code]` | Printable. For a linked masjid the QR opens the masjid page, so the poster works every week (A-10) |
| Masjid directory | `/masjids`, `/masjids/[id]` | 35 OSM masjids in Ahmedabad and Surat (ODbL, attributed). Search, city filter, nearest first, "Live now", published timings, map, directions |
| Mosque dashboard | `/mosque` | Profile, directory link, Jumu'ah and jama'at times (validated), languages, facilities. Signed in, they are published for everyone (`server/profiles.mjs`). Live status with links; past broadcasts |
| Khutbah library | `/khutbahs` | Searches saved and recorded khutbahs by Arabic (harakat-insensitive) or translated words, topic chips, masjid and speaker filters |
| Credits & licences | `/credits` | Every source with its licence; 6 marked **under review** honestly (RESEARCH §5) |
| Navigation | Home (Masjids and Khutbah library tiles, "For masjids"), Jumu'ah tab (Search), Settings (sources, dashboard) | |
| Tests | `scripts/bench-asr/chrome/broadcast-check.mjs` (new); new routes added to `screens.mjs` and `error-sweep.mjs` | |

**Demo (local):**
- Run `npm run server` and `npx expo start --web` in `app/`.
- Open http://localhost:8081, or http://192.168.0.122:8081 from a phone on the same Wi-Fi.
- Imam console: `/console` (admin token = `ADMIN_TOKEN` in `app/.env`).
- TV: `/tv/<code>`. Directory: `/masjids`. Dashboard: `/mosque`.

**Phase 1 known issues and limits:**
- **No translation model is configured** (no `ANTHROPIC_API_KEY`). The imam's own sentences stay Arabic-only. Verses and known formulas are translated from verified text.
- **Speech recognition was tested with a fake recogniser in Chrome only.** No real microphone or mixer was tested, and no Android/iOS device. The Web Speech API can't choose a microphone; the console says to set the default one.
- **OSM coverage is thin:** 38 masjids in the two cities. Most masjids must add themselves (RESEARCH §5).
- **Auth is a single shared admin token** (A-11). Real accounts come in Phase 2. Sessions and profiles live on the demo server's SQLite, not a production database.
- **Some new UI text is English-only.** The Hindi and Urdu interface strings for the new screens have not been translated yet.
- The masjid page's OSM map iframe needs the internet. It was blank in a headless screenshot, but loads in a normal browser (not verified on a phone).
- The minor code-review leftovers in §3 are unchanged.

## 1. System audit (existing application)

### Stack
- **App:** Expo SDK 57, React Native 0.86, Expo Router, TypeScript. Builds for iOS, Android and Web from one codebase.
  - About 12k lines in `app/src`.
  - 26 routes in `app/src/app`.
  - Libraries in `app/src/lib`.
- **Demo server:** `app/server`, Node 22+, about 680 lines.
  - `node:http` with `ws` WebSocket rooms.
  - `node:sqlite` stores the translation memory and notes.
  - `@anthropic-ai/sdk` translates the imam's own sentences and writes notes. It needs `ANTHROPIC_API_KEY` and defaults to `claude-opus-5-5`.
  - Telemetry endpoint, plus an admin page behind `ADMIN_TOKEN`.
  - Server-rendered TV page at `/tv/:code` with a QR code.
  - QR generation.
- **Data:** 101 MB of static JSON in `app/public/data`.
  - Qur'an: Simple + Uthmani text and 6 translations.
  - Word-by-word and tafsir in en, hi, bn, ml and ta.
  - 5 hadith books.
  - A 21 MB CATT harakat ONNX model.
- **Hosting:**
  - GitHub Pages, static web only, with no server. Pages uses the built-in demo stream and has no model translation.
  - Native builds have **not** been tested on a real device in recent sessions.
- **Tests:** playwright-core scripts and evals in `scripts/bench-asr`.
  - Listed in [AGENTS.md](AGENTS.md).
  - No unit-test framework and no CI.

### Features and their state

| Area | What exists | State |
|---|---|---|
| Listen with my phone | Recogniser on the device: Web Speech on web, `expo-speech-recognition` on native.<br>One continuous session with restart, back-off, stall watchdog and resume after background.<br>Two-paragraph live layout.<br>On-device Qur'an matcher showing Tanzil Uthmani text.<br>Phrasebook for fixed formulas.<br>Server translation with translation memory.<br>End-of-khutbah detection with auto-stop.<br>Notes, read-aloud, opt-in harakat, share and copy. | **Working and benchmarked** (RESULTS.md: 49 sentences, 23/23 verses with 0 wrong, auto-stop). Real-mic testing on Android or iOS has **not** been performed. |
| Live by mosque code / QR | Join screen with QR scanner and code entry.<br>WebSocket captions, late-join backfill, reconnect.<br>TV page. | ~~Simulated only~~ **Phase 1: a real mosque broadcast path works end to end** (imam console → server → phones and TV). DEMO01 still loops the sample. |
| Recorded khutbahs | Player with synced transcript, reference badges, summary. | Demo data, silent placeholder audio. |
| Qur'an | 114 surahs, translations, word-by-word, tafsir, recitation (everyayah hotlink), progress. | Working. **Licensing issues**: see §3. |
| Hadith | 5 collections, gradings where the source gives them. | Working. **Licensing issues** for the translations. |
| Duas, learn, calendar, qibla, tasbih, reminders, prayer times | Hand-written content, Hijri calendar grid, live compass, adhan-js. | Working; QA'd 30 Nov. The phrasebook is "not yet reviewed" by a scholar. |
| Bayans | Links to YouTube search pages. | Placeholder. |
| Masjid directory | Phase 1: `/masjids`, 35 OSM masjids (Ahmedabad and Surat), published timings, live-now. | Seed only; most masjids must add themselves. |
| Mosque admin dashboard | Phase 1: `/mosque` and `/console`. Phase 2: accounts, committees, claims, review queue. | Working locally; not hosted. |
| Accounts / auth | Phase 2: sign-in by one-time code (email or phone), roles, masjid committees. Listeners need no account. | Working locally; code delivery (email/SMS) not chosen yet. |
| Central database | Phase 2: PostgreSQL (PGlite locally, any Postgres via `DATABASE_URL`), migrations, transcript search. Diagnostics stay in SQLite. | Not hosted yet; content (Qur'an, hadith) not ingested yet (Phase 3). |
| Islamic AI assistant / RAG | None. Notes come from the model with no retrieval. | **Missing.** |

### Architecture strengths to keep
- The live path runs entirely on the device for the phone-mic mode. It stays independent of slow knowledge lookups, as AGENTS.md §13 requires.
- Qur'an display comes from canonical text, never from the speech-to-text output.
- The translation memory makes repeated formulas instant and free.
- The regression scripts are real and catch bugs. They caught the 3 bugs fixed in `40a21ca`.

## 2. Gaps against the product vision

Ordered by impact:
1. **No real mosque broadcast path.** This means no imam console, no server ASR, no fan-out of real speech, and no mosque admin. It is Tarjam's core masjid product.
2. **Licensing of shipped data.** Quran Foundation content is bundled at build time, and several translations are non-commercial or of unclear rights. See [RESEARCH.md §5](RESEARCH.md#5-data-source-and-licensing-matrix).
3. **No masjid directory.** The India-first network is one of the three foundations.
4. **No backend database, accounts or permissions.** These are needed for mosques, the library, verification and search.
5. **No khutbah library search, and no verification workflow** in which scholars review and sign off.
6. **No knowledge assistant or RAG with citations.**
7. **Native app untested on devices.** There is no CI, and the store privacy labels are not prepared.

## 3. Known issues and risks

- **Licensing (high):** see RESEARCH.md §5. Nothing has been changed yet; the fixes need decisions (see [DECISIONS.md](DECISIONS.md) P-6).
- **Translation cost:** the server's default model is Opus 5.5. Haiku 5.5 costs 1/40th as much per token, but its quality on khutbah text has not been measured (DECISIONS P-3).
- **Paid STT providers never run** (no keys). The cost OK of about $1.01 is still pending from earlier.
- **Code-review leftovers (minor, 1 Dec):**
  - Qibla can be 90° off in landscape on web.
  - Leaving right after Stop saves sentences still being translated without their translations.
  - The Qur'an last-read position is lost if the tab closes within 1 s.
  - Reminders don't re-check blocked notifications.
  - The desktop stall watchdog is off when the loudness meter fails.
- **Older planning docs are superseded:** PLAN.md, ENHANCEMENT-PLAN.md and REVIEW-AND-PITCH.md. Keep them for history; ROADMAP.md is the current plan.
