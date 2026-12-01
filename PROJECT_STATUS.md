# PROJECT_STATUS.md

**Current phase:** Phase 1 (UI/UX and live demo) is built and tested as of 1 Dec 2026 and **awaiting review**. Phase 2 has not started; it needs the user's approval and the decisions listed in [ROADMAP.md](ROADMAP.md#recommended-phase-2-scope-database-and-backend).

**Last verified checkpoint (Phase 1, not yet committed):**
- Typecheck is clean.
- Regression results:
  - broadcast-check: 40 checks, all pass, on two runs.
  - nav-check and listen-check (full) pass.
  - All 204 responsive screens are clean (34 screens × 6 sizes).
  - The error sweep is clean (37 routes × 3 languages).
  - The offline evals are unchanged.
- The real-recognition e2e was not re-run: `listener.ts` was not changed in Phase 1.
- The live site (GitHub Pages) still runs the build before `40a21ca`. Deploying needs the user's OK. Mosque broadcasting needs the demo server, which Pages doesn't have.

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
| Mosque admin dashboard | Phase 1: `/mosque` and `/console`. | Demo auth (shared admin token). |
| Accounts / auth | None; no sign-up is needed. | Missing (needed for mosque admins). |
| Central database | SQLite translation memory only. | **No PostgreSQL**, no content database, no search index. |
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
