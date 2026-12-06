# DECISIONS.md

**Approved** decisions are binding.
**Proposed** decisions wait for the user's approval. Once approved, move them to Approved with the date.

## Approved (already in effect)

| # | Decision | Date | Why |
|---|---|---|---|
| A-1 | Keep the existing Expo / React Native app (iOS, Android, Web) as the product's frontend | 2026-10 | One codebase, already working |
| A-2 | Live khutbah layout: two continuous paragraphs (Arabic, then translation). "." at pauses, "…" while waiting. No cards or tafseer until the end | 2026-11-28 | User requirement: it should read like a khutbah, not a chat log |
| A-3 | Phone-mic mode recognises speech on the device (Web Speech / platform recogniser) with one continuous session that never stops by itself | 2026-11-28 | Free; measured 23/23 verses; listening never stopped early |
| A-4 | Qur'an verses are shown from canonical text matched against the speech, never from speech-to-text or machine translation. Khutbah formulas are filtered out of verse matching | 2026-11-28 | Never show an invented or garbled verse |
| A-5 | Translate the imam's own sentences on the server, behind a translation memory (SQLite today). The phrasebook covers fixed formulas instantly | 2026-11-28 | Speed and cost |
| A-6 | Paid APIs need the user's cost OK first. Secrets live only in `app/.env` | 2026-11-28 | User rule |
| A-7 | Harakat on the imam's words are opt-in, done on the device (CATT, Apache-2.0), and labelled automatic | 2026-11-30 | Accuracy honesty |
| A-8 | **Mosque broadcast (Phase 1):** the imam's console recognises speech in its own browser and prepares each sentence: verses matched to the verified text with their verified translations, and phrasebook formulas. The server shows the Arabic to every listener at once, then translates in the background and sends each translation when it is ready. Translation never delays the live text | 2026-12-01 | Works end to end with no paid ASR; keeps the live flow independent of slow work (AGENTS §13) |
| A-9 | One live khutbah per masjid: a new broadcast ends the previous one, and a broadcast whose console has been gone for 3 h ends by itself. Sentences sent while the console is offline are queued and resent; the server takes each one once | 2026-12-01 | Abandoned sessions were confusing the masjid page and its poster |
| A-10 | Directory: names and locations from OSM (ODbL, a separate attributed layer); prayer and Jumu'ah times only from the masjid itself, never guessed. A masjid's poster QR opens its directory page, so the same poster works every week | 2026-12-01 | Trust, and posters that don't expire |
| A-11 | *(Replaced by B-3 on 1 Dec 2026.)* Phase 1 auth stand-in: one admin token (`ADMIN_TOKEN`) protects starting broadcasts, session history and publishing timings. Each broadcast also gets its own random console key. Real mosque accounts and roles come in Phase 2 | 2026-12-01 | No auth system yet (Phase 2) |
| A-12 | Admin UI stays inside the Expo app (console, dashboard), as proposed in P-9 | 2026-12-01 | Approved with the Phase 1 scope |

## Phase 2 choices, built 1 Dec 2026 (open to review)

Made under the user's "first do everything, then we will think about it". Each can be changed. None commits to a paid provider: hosting (P-2) and how sign-in codes are delivered stay open.

| # | Choice | Why |
|---|---|---|
| B-1 | **Provider-neutral Postgres.** The backend uses the `pg` driver when `DATABASE_URL` is set (any managed Postgres with pgvector) and **PGlite** (Postgres 18 in WebAssembly, Apache-2.0) otherwise, for local work and tests. SQL migrations, each with an up and a down file (`app/server/migrations`), run at start-up | Phase 2 work without choosing or paying for a host; the same SQL runs on both |
| B-2 | **Passwordless sign-in by one-time code** to an email address or a mobile number (10-digit Indian numbers get +91). Codes and session tokens are stored only as keyed hashes. 6 digits, 10 minutes, 5 tries per code, 5 codes per hour per address, 20 requests per hour per IP; sessions last 30 days. **Delivery is pluggable (`AUTH_DELIVERY`)**: development writes the code to the server log; the email or SMS provider is added once chosen | Mosque committees share phones and forget passwords; keeps the email-or-SMS decision open |
| B-3 | **Roles:** account role `member` / `reviewer` / `super_admin`; masjid rights from `masjid_members` (`admin` or `member`, `pending` until approved). A committee **claims** a listed masjid or **adds** a missing one; a super-admin approves after checking with the masjid. Every request and decision is kept in `verifications`, and changes in `audit_log`. Masjid admins add committee members directly. `ADMIN_TOKEN` stays as the operator's break-glass super-admin sign-in. Replaces A-11 | Only the masjid itself publishes its timings (A-10); trust needs a record of who approved what |
| B-4 | **Broadcast rights:** a broadcast for a masjid needs one of its committee; one without a masjid needs a super-admin. The console key is stored hashed. Each sentence is written as it happens (`transcript_segments`, original text never changed, plus a normalised copy and a generated search column: Arabic stemmer, English stemmer and plain words over every translation). Running broadcasts are restored after a server restart; ended ones still open by their code | Data survives restarts; the library can search what was said |
| B-5 | **Anonymous diagnostics stay in SQLite** (`telemetry.mjs`): high volume, 90-day retention, no mosque or account data | Its dashboard queries are SQLite-specific; moving it brings no product value now |
| B-6 | **API hardening:** request size limits and validation on every route, JSON errors, per-IP rate limits in memory (one instance; no Redis, P-2), CORS open in development and limited to `CORS_ORIGINS` in production, one JSON log line per request (no IPs, bodies or query strings), `/healthz`, graceful shutdown. Production refuses to start without `AUTH_SECRET` and never shows development codes | Ready for a hosted pilot without extra services |
| B-7 | **Backups:** PGlite writes a gzipped copy daily and keeps 7 (`server/data/backups`); restore with `node cli.mjs restore`. Hosted Postgres relies on the provider's daily backups and point-in-time recovery, plus `pg_dump` when installed | Tested: a backup restores with every row |

## Free translation model, built 2 Dec 2026 (open to review)

The user's rule (2 Dec): free first; pay only when nothing free works. Measured in `scripts/bench-mt` (RESULTS.md).

| # | Choice | Why |
|---|---|---|
| C-1 | **Free translator first.** The server translates the imam's own sentences with an open model on our own machine, behind any OpenAI-style API (`LOCAL_LLM_URL`; llama.cpp `llama-server`). The paid Claude API is used only when no local model is set up. Notes after the khutbah still need Claude | Translating the imam's own words had no free option: without a key they stayed Arabic-only |
| C-2 | **Model: Gemma-4-E4B** (Apache-2.0, Q4 GGUF, 5 GB), with 4 fixed phrasebook examples per language and the glossary fixes (`terms.mjs`). On real khutbah sentences, in chrF++: 56 English, 48 Urdu, 41 Hindi, 44 Roman Urdu. It takes about 6 s a sentence on this laptop's CPU | It scored best of the 8 free options tested, and is faster than the second best (Qwen3.5-4B) |
| C-3 | **Our own model, kept as the on-device fallback:** khutbah-mt, opus-mt-ar-en fine-tuned on Qur'an and hadith (CC-BY-4.0 base). It is 77M parameters and takes 0.4 s. It scores 40 in English (the base model scores 32). Not in the app yet | It could run in the phone's browser with no server. Its training data includes translations whose licence is still under review (P-6), so it ships only after P-6 |

## Free accurate recogniser, built 6 Dec 2026 (open to review)

| # | Choice | Why |
|---|---|---|
| E-1 | **Cohere Transcribe Arabic (Apache-2.0), int8 on the server's CPU**, official weights and PyTorch's own quantization only | Best measured on masjid loudspeaker audio; free; int8 runs faster than real time on a laptop. Third-party loader code was not used |
| E-2 | **"Fast, then best" for speech too:** the browser's words show at once as a draft, the accurate words replace them about 30–40 s later. The imam can pick "Instant only" | The recogniser needs 22–30 s pieces (shorter ones invent text), so it can't be instant |
| E-3 | **Console only, audio not kept:** only a running broadcast's console (code + key) can use it; the audio is sent half a minute at a time and not stored | One CPU-heavy model per server; privacy text on the console says so |

## Data for accuracy (user's decision, 5 Dec 2026)

| # | Decision | Notes |
|---|---|---|
| D-1 | **Use any publicly available data** (khutbah texts, translations, Arabic speech datasets) to measure and improve accuracy and to train models. The user chose this over "licensed data only" (P-8) and over a paid speech service | Copyright risk was explained and accepted by the user. We still respect robots.txt and rate limits, keep a source list (URL, date, licence where stated) for every dataset, and do not download from YouTube (its terms forbid it). Shipping a model trained on unlicensed data is still subject to the P-6 licence review before a commercial launch |
| D-2 | Chrome's speech recognition returns **one guess per Arabic sentence** (`maxAlternatives` is ignored: 3 of 3 finals had 1 alternative, `chrome/alts-probe.mjs`), so a khutbah language model cannot re-rank its guesses. Better listening through training means our own speech model | Measured 5 Dec 2026 |

## Proposed (Phase 0 recommendations, awaiting approval)

| # | Proposal | Evidence | Alternatives considered |
|---|---|---|---|
| P-1 | **Keep Node/TypeScript for the backend.** Grow `app/server` into the real API and live relay. Add a Python worker (FastAPI or a plain job runner) only for ML jobs (ASR benchmarks, embeddings, fine-tuning), and only when needed | One language with the app; the live relay already works; the WebSocket fan-out is small | FastAPI for everything: rewrites working code for no measured gain |
| P-2 | **PostgreSQL + pgvector** (managed: Supabase Pro ~$25/month, or Neon) as the central database from Phase 2. SQL migrations. Original text columns are never modified; normalised search columns sit alongside them. **No Redis** until there is more than one backend instance | RESEARCH §4: Arabic Snowball stemmer, HNSW, hybrid search in one place | OpenSearch (heavy), Typesense/Meilisearch (weak Arabic stemming, an extra service) |
| P-3 | **Translation model: A/B Claude Haiku 5.5 against the current Opus 5.5** on our 3 recordings, scored blind with Sonnet 5.5 plus a human spot check. Switch the default to Haiku only if quality holds | Haiku is $0.10/$0.50 per M tokens vs Opus $4/$20; pilot translation ≈ $16/month on Haiku | NLLB/SeamlessM4T (non-commercial), IndicTrans2 (no Arabic) |
| P-4 | **Mosque-feed ASR: Soniox as primary candidate, A/B against Speechmatics and ElevenLabs** on our recordings (needs ~$1–2 cost OK). Keep the runner-up as failover. Phone-mic mode stays on the device | Cheapest at $0.12/h; Tarjam appears to use it (U); no vendor publishes Arabic WER | Self-hosted Whisper / Qwen3-ASR / NVIDIA FastConformer: GPU ops, not streaming, or unproven live; revisit in Phase 5 |
| P-5 | **RAG with plain SQL**: hybrid tsvector + pgvector with RRF, an answer must cite retrieved IDs, and it refuses when there is no source. Embeddings: benchmark bge-m3 (MIT) against a hosted API on ~50 real ur/hi/ar queries | Minimal code, no framework churn | LlamaIndex / LangChain / Haystack |
| P-6 | **Licensing clean-up before any public or commercial launch:**<br>(a) Credits and Licences screen.<br>(b) Uthmani text from Tanzil, verbatim with its notice.<br>(c) Stop bundling Quran Foundation content (word-by-word via Content Sync or another licensed source).<br>(d) Move translations and Al-Mukhtasar to QuranEnc editions, unmodified.<br>(e) Name the hadith translators or move to the Sunnah.com API.<br>(f) Remove Urdu Ibn Kathir until its rights holder is known.<br>(g) Credit the reciter for audio | RESEARCH §5 | Ask each publisher for permission and keep the current editions (slower; possible) |
| P-7 | **Mosque directory data:** OSM (ODbL, kept as a separate attributed layer) plus mosque-submitted, admin-verified records. Gujarat first (Ahmedabad, Surat), then the rest of India. Never Google Places | RESEARCH §5 | Google Places (storage barred), scraping (barred) |
| ~~P-8~~ | *Replaced by D-1 on 5 Dec 2026.* **Training data policy:** use only Common Voice (CC0) and recordings with written consent from the mosque and imam. Never Quran Foundation content, YouTube, or reciter audio without consent | QF terms ban ML use; YouTube terms ban downloading | — |
| ~~P-9~~ | *Now A-12.* **Admin web UI stays inside the Expo app** (web routes behind auth) for Phase 1–2. Consider Next.js only if the admin needs outgrow it | Avoid a second frontend | Next.js admin now |
| P-10 | **Positioning:** India-first (Hindi/Urdu/Gujarati-region mosques), with both modes (phone mic **and** mosque feed), plus a verified knowledge library and a mosque directory. Privacy: no audio stored by default, no training without consent, store labels that match the policy | RESEARCH §1–2 | Compete on languages count (Tarjam claims 50+) |
