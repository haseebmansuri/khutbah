# ROADMAP.md

Phases run one at a time. **Each phase stops for the user's approval before the next one starts** (AGENTS.md §17).

Status: Phase 0 ✅ (1 Dec 2026). Phase 1 ✅ built and tested (1 Dec 2026). Phase 2 ✅ built and tested without a paid provider (1 Dec 2026, on the user's "do everything"); hosting and sign-in delivery wait for the user's decisions (below). Phase 3 not started.

## Proposed architecture (target)

```
LIVE (must never wait on knowledge lookups)
 Phone-mic mode:  phone mic → on-device recogniser → sentence split → Qur'an matcher (on device)
                  → phrasebook / translation memory → server translation → 2-paragraph view
 Mosque mode:     imam console (browser/phone/mixer) → backend WS → streaming ASR (Soniox, failover)
                  → sentence split → Qur'an matcher → translation (Haiku, cached) → WS rooms
                  → listener phones (QR, no account) + TV/projector page (+ optional TTS)
AFTER THE KHUTBAH (background worker)
                  transcript → verse refs → hadith match → tafsir links → summary/lessons
                  → scholar review queue → published, searchable library
KNOWLEDGE
 PostgreSQL + pgvector: masjids, imams, khutbahs, transcripts, surahs/ayahs (verbatim), translations,
 tafsir, hadith (+grades, refs), duas, vocabulary, sources, licences, verification records, embeddings
 Search: original text kept; normalised columns for FTS; hybrid FTS + vector (RRF)
 Assistant: retrieve → answer with citations only from retrieved IDs → refuse when no source
```

Services stay minimal:
- Expo app.
- One Node backend (API + WebSocket relay + worker).
- Managed Postgres.
- Object storage, only once recordings are permitted.
- Pay-per-use ASR and LLM APIs.
- Python and GPUs only in Phase 5, if a benchmark justifies them.

## Prioritised MVP (the three foundations)

| Priority | Item | Foundation |
|---|---|---|
| P0 | Mosque live mode end to end: imam console → ASR → translation → QR listeners + TV, with reconnect and backfill | Live khutbah |
| P0 | Phone-mic mode (exists): keep it, device-test it on Android and iOS | Live khutbah |
| P0 | Licensing clean-up and a Credits & Licences screen (DECISIONS P-6) | Verified knowledge |
| P0 | Mosque admin: sign-in, sessions, QR poster, TV link, languages, Jumu'ah time | Mosque network |
| P1 | Masjid directory for Gujarat (Ahmedabad, Surat): map/list, Jumu'ah and jamaat times, "live translation here" badge, admin-verified edits | Mosque network |
| P1 | Saved khutbah library with search by topic, speaker and mosque; scholar review status per verse and hadith | Library |
| P1 | Translation A/B (Haiku vs Opus) and ASR A/B (Soniox / Speechmatics / ElevenLabs) | Live khutbah |
| P2 | Spoken translation (TTS) on QR listeners | Live khutbah |
| P2 | Knowledge assistant with citations (RAG) | Islamic AI |
| P2 | Expansion beyond Gujarat; Haramain and international mosques | Mosque network |

## Phases

| Phase | Scope | Exit criteria |
|---|---|---|
| **0** ✅ | Research and audit | RESEARCH / STATUS / DECISIONS / ROADMAP written |
| **1** | UI/UX and live demo (scope below) | Every new screen works in the browser at all 6 sizes; all regression scripts pass; demo URL |
| **2** | Postgres + pgvector, migrations, API with validation, auth and roles (listener / mosque admin / reviewer / super-admin), search, logging | Migrations run up and down; API tests pass; data survives restart; backups configured |
| **3** | Ingestion with licence records and a verification workflow: Tanzil, QuranEnc, Sunnah.com, own duas, OSM Gujarat, permissioned khutbahs | Every row has a source and licence; Qur'an text matches Tanzil byte for byte; a reviewer queue works |
| **4** | AI engine: hybrid search, RAG with citations, server-side Qur'an and hadith matching, translation pipeline | Benchmarks: verse precision and recall, citation accuracy, hallucination rate on a held-out set |
| **5** | Specialised models: ASR and translation benchmarks on consented data; LoRA only if it beats the APIs | Separate train / validation / test sets; measured WER and quality gain, or a documented decision not to proceed |
| **6** | Full integration: live mosque broadcasting on production infra, mobile builds, performance | Load test with 10 concurrent mosques; end-to-end latency p90 measured |
| **7** | Real-user testing (listeners, imams, admins), security, accessibility, store submission | Pilot in 2–3 mosques; issues fixed; launch checklist done |

## Phase 1 scope (approved 1 Dec 2026; built, see PROJECT_STATUS.md)

Build on the existing app and demo server. No Postgres yet. Seed data is local JSON.

1. **Imam / mosque console (web route):**
   - Start, pause and end a session; choose the microphone; pick languages.
   - Live viewer count; QR poster; TV link; reconnect-mic and network-lost states.
   - **For the demo it uses the browser's own recogniser on the imam's laptop.** The demo server relays the captions to listeners and the TV, so the mosque feed works end to end with no paid ASR. (Server ASR comes in Phase 6.)
2. **Listener live view for mosque mode:**
   - The same two-paragraph layout as phone-mic mode.
   - Reconnect with backfill, plus "Paused", "Ended" and "Jump to live" states.
3. **TV / projector display as an app route:**
   - Large Arabic and translation text, a QR code, a language switch.
   - Tested at 1920×1080 and 1280×720.
4. **Masjid directory UI:**
   - List and map for Ahmedabad and Surat; mosque page with Jumu'ah and jamaat times and a "live translation here" badge.
   - Seeded from a small, attributed OSM extract plus hand-checked records.
5. **Mosque dashboard UI** (no real auth yet; behind the demo admin token): sessions history, timings editor, languages, TV and QR links.
6. **Khutbah library UI:** search and filter saved and recorded khutbahs by topic, speaker and mosque, using local data.
7. **Credits & Licences screen** (no data swaps in Phase 1; those are Phase 3 unless the user wants them sooner).
8. **QA:**
   - Real-browser walk-throughs of every new journey.
   - Extend nav-check, listen-check and screens to cover the new routes.
   - Accessibility pass: contrast, screen-reader labels, RTL.

Out of Phase 1: Postgres, real auth, server ASR, paid APIs, data swaps, RAG, model training.

## Phase 2 (database and backend): built 1 Dec 2026

What was built is in [PROJECT_STATUS.md](PROJECT_STATUS.md) and the design choices in [DECISIONS.md](DECISIONS.md) (B-1 to B-7). Not done, because each needs a decision or money:
- **Hosting** the database and backend (Supabase / Neon; Fly.io / Render). The code takes any Postgres through `DATABASE_URL`.
- **Sending sign-in codes** by email or SMS (provider and account). Until then a server shows the code only in development.
- The CI workflow (`.github/workflows/ci.yml`) runs only after a push to GitHub.

### The scope as recommended before it was built

Goal: everything a mosque does is stored safely, shared across devices, and protected by real accounts, ready for a hosted pilot.

1. **PostgreSQL + pgvector**, with SQL migrations (up and down) and seed scripts. Tables:
   - masjids (OSM layer + mosque-submitted), mosque profiles and timings;
   - live sessions and transcripts;
   - translation memory;
   - data sources and licence records, verification records.
   Original text columns are never modified.
2. **Accounts and roles:** mosque admin (one masjid, several committee members), reviewer, super-admin. Listeners stay anonymous. Replaces the single admin token (A-11).
3. **API hardening:** request validation, rate limits on public endpoints, CORS restricted to our sites, structured logs, health check, backups.
4. **Search:** Arabic (normalised column) and English full-text over transcripts and the directory, behind the existing library and directory screens.
5. **Move the demo server's stores to Postgres:** SQLite translation memory, sessions and profiles. The live WebSocket relay stays in Node (P-1).
6. **API tests and a CI run** of typecheck plus the regression scripts on every push.

**Decisions still needed (Phase 2 was built without them):**
- **Hosting:** Supabase Pro ~$25/month (Postgres + auth + backups), or Neon free/usage-based + our own auth.
- **Sign-in for mosques:** email link or phone OTP.
- Whether to also **host the backend** in Phase 2 so the public site can run live broadcasts (Fly.io / Render, ~$7–15/month), or keep that for Phase 6.
- P-3, P-4 (quality A/B tests, ~$1–2) and P-6 (licensing clean-up) are still open.

## Recommended Phase 3 scope (ingestion and verification)

Needs P-6 (licensing) first: which Qur'an translations, tafsir and hadith editions to keep, replace or remove.
1. **Data sources and licences as rows** (`data_sources` exists): every Qur'an, translation, tafsir, hadith and dua row names its source, licence and status.
2. **Qur'an from Tanzil**, verbatim with its notice, checked byte for byte; translations from QuranEnc editions, unmodified (P-6 c, d).
3. **Hadith** with collection, number, grade and translator (or the Sunnah.com API) (P-6 e).
4. **Reviewer queue for content:** scholars review verses, hadith and phrasebook lines (the `verifications` table grows new kinds); "reviewed by" shown in the app.
5. **Mosque khutbahs into the library** only with the masjid's permission (a setting per masjid).
6. **OSM refresh** script for Gujarat with a diff for review.

## Risks and costs

| Risk | Likelihood / impact | Mitigation |
|---|---|---|
| Shipped data violates licence terms (QF bundling, non-commercial translations) | High / High | DECISIONS P-6 before any commercial or public launch |
| Verse or hadith mistranslated live | Medium / High | Canonical verse text only (A-4); hadith shown with source and grade; review queue; "automatic" labels |
| Imams or scholars reject AI translation on fiqh grounds | Medium / High | Show the fatwas allowing it (RESEARCH-GLOBAL §2); scholar advisory; imam can review before publishing |
| Mosque network or PA audio is poor | High / Medium | Phone-mic fallback; on-device recogniser; mixer input for mosque mode; reconnect and backfill |
| ASR accuracy on classical Arabic | Medium / High | A/B on our recordings; matching to canonical text; Phase 5 fine-tune only with evidence |
| Competitors move into India | Medium / Medium | Ship Hindi/Urdu plus the directory first; partner with mosques |
| Privacy or store-label mismatch (Tarjam's mistake) | Medium / Medium | No audio stored by default; labels written from the code |
| Native app untested on devices | High / Medium | Android and iOS device tests in Phase 6/7; EAS builds |

**Pilot running cost** (10 mosques × 1 h/week ≈ 43 h/month), from RESEARCH §4:

| Item | Monthly cost |
|---|---|
| Soniox ASR | ~$5 |
| Haiku translation (7 languages) | ~$16 |
| RAG questions | ~$1 |
| Supabase Pro | $25 |
| Backend (2 small instances) | ~$13 |
| **Total** | **~$62** |

Budget $80–120 to allow a second ASR provider, Sonnet quality sampling and egress. Phone-mic mode costs almost nothing beyond translation.
