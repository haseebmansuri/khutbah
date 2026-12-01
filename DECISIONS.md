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
| A-11 | Phase 1 auth stand-in: one admin token (`ADMIN_TOKEN`) protects starting broadcasts, session history and publishing timings. Each broadcast also gets its own random console key. Real mosque accounts and roles come in Phase 2 | 2026-12-01 | No auth system yet (Phase 2) |
| A-12 | Admin UI stays inside the Expo app (console, dashboard), as proposed in P-9 | 2026-12-01 | Approved with the Phase 1 scope |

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
| P-8 | **Training data policy:** use only Common Voice (CC0) and recordings with written consent from the mosque and imam. Never Quran Foundation content, YouTube, or reciter audio without consent | QF terms ban ML use; YouTube terms ban downloading | — |
| ~~P-9~~ | *Now A-12.* **Admin web UI stays inside the Expo app** (web routes behind auth) for Phase 1–2. Consider Next.js only if the admin needs outgrow it | Avoid a second frontend | Next.js admin now |
| P-10 | **Positioning:** India-first (Hindi/Urdu/Gujarati-region mosques), with both modes (phone mic **and** mosque feed), plus a verified knowledge library and a mosque directory. Privacy: no audio stored by default, no training without consent, store labels that match the policy | RESEARCH §1–2 | Compete on languages count (Tarjam claims 50+) |
