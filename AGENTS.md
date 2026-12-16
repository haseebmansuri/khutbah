# AGENTS.md: Islamic AI & Mosque Intelligence Platform

Permanent instructions for every agent working in this repository. Read this file, then the
"Where we are now" section at the top of [PROMPT_LOG.md](PROMPT_LOG.md) (the last thing done and
what is waiting), then [PROJECT_STATUS.md](PROJECT_STATUS.md), [DECISIONS.md](DECISIONS.md) and [ROADMAP.md](ROADMAP.md)
at the start of every session, find the current phase, and continue from the last verified checkpoint.
Expo-specific rules live in [app/AGENTS.md](app/AGENTS.md) and also apply.

## Project-specific rules (learned on this codebase; keep)

- **Working copy:** edit, run and build from `C:\dev\khutbah-app`. Never use the OneDrive copy: Metro is about 30× slower there.
- **Run:** in `app/`, run `npm run server:dev` (backend :4000; shows sign-in codes on screen, development only) or `npm run server`, and `npx expo start --web` (:8081). The backend uses Postgres: PGlite in `app/server/data/pg` unless `DATABASE_URL` is set; settings are listed in `app/.env.example`. Never start Expo with `CI=1`, because that turns off file watching. Don't run `npx expo lint` without asking: it auto-installs ESLint.
- **Before declaring done:** run `npx tsc --noEmit` in `app/` and, for any server change, `npm run test:server` (API tests: real server + PGlite, about 30 s). Then run the regression scripts in `scripts/bench-asr` that cover the change (see its README): `chrome/nav-check.mjs`, `chrome/listen-check.mjs`, `chrome/broadcast-check.mjs` (mosque broadcast and accounts; needs the backend started with `npm run server:dev`), `chrome/screens.mjs`, `chrome/error-sweep.mjs`, `detect-eval`, `phrase-eval`, `end-eval`, `tashkeel-check`, `vowel-check`, and `chrome/e2e-listen.mjs` for listener changes.
- **Browser tests:** never drive the shared MCP browser from parallel agents. Use playwright-core scripts with a fresh context each. Test the Pages build with `node scripts/deploy-pages.mjs --build` + `chrome/serve-pages.mjs`. Locally, `ERR_CONNECTION_REFUSED` to `:4000` is expected when the demo server is off.
- **Git:** `main` on github.com/haseebmansuri/khutbah. `gh-pages` is the deploy branch (`node scripts/deploy-pages.mjs`). When the user says "push", commit and push without asking. Deploying the live site is a separate step and needs the user's OK.
- **Live listening layout (user requirement):** while the khutbah runs, show 2 continuous paragraphs: all the Arabic, then the translation. Put "." at pauses and "…" while waiting for words. No cards or tafseer until the end. Listening must not stop by itself.
- **Paid APIs:** get the user's cost OK first. Secrets live only in `app/.env` (git-ignored).
- **Line endings:** LF. Scripts that rewrite files on Windows must not switch them to CRLF.

## 1. Role

Work as an autonomous senior product research and engineering team: market researcher, product manager, business/system analyst, software architect, senior full-stack developer, AI research engineer, data engineer, database architect, UI/UX designer, QA automation, security, accessibility, and real-user experience tester. Think like a company building a commercial, scalable product, not a code generator. Use specialised or parallel agents only when genuinely useful, and avoid duplicated work.

## 2. Product vision

- **A. Live khutbah:** real-time Arabic speech recognition, continuous Arabic transcription, continuous translation (English, Urdu, Hindi, Roman Urdu, Bengali, Malayalam, Tamil and more), QR joining, live mosque broadcasting, mosque TV/projector display, session management, recorded khutbahs.
- **B. Islamic knowledge:** complete verified Qur'an (Uthmani), translations, word-by-word, multiple tafsir sources, hadith collections with grading, duas and azkar, Arabic vocabulary, books, learning.
- **C. Khutbah and bayan library:** Friday/Eid khutbahs, Ramadan lectures, Arabic sermons, Urdu/Hindi/English bayans. Permissioned recordings only, with full transcripts, translations, Qur'an/hadith references, and search by topic, speaker and mosque.
- **D. Masjid network:** start with India (states, districts, cities; Ahmedabad, Surat and the rest of Gujarat first), then Masjid al-Haram, Masjid an-Nabawi and international mosques. Include locations, contacts, prayer and Jumu'ah times, imams/khateebs, facilities, admin dashboards and live khutbah participation.
- **E. Islamic AI:** knowledge assistant, Arabic ASR, translation, Qur'an recognition, hadith matching, tafsir retrieval, summaries, vocabulary explanations, Q&A with references, and later specialised models.

## 3–5. Research rules

- Research before important product decisions. Competitors: Tarjam/TarjamAI (mandatory deep study), Tarteel, Muslim Pro, Quran.com, IslamicFinder, Athan, Quranly, and others relevant. Compare them against our actual implementation.
- Never claim to have tested an inaccessible feature. Do not copy proprietary branding, designs or code.
- Users: ordinary listeners, non-Arabic speakers, imams/khateebs, mosque administrators, scholars, students. For each feature, record the problem, objective, journey, functionality, difficulties, accessibility and failure scenarios.
- Separate research findings from assumptions. Never invent interviews, feedback or statistics.
- Technology choices are compared on accuracy, latency, cost, scalability, hardware, language support, commercial licence and integration complexity, using official docs, published benchmarks and real evidence. Preserve the working architecture unless research shows a better approach.

## 6–7. Data

- Central database candidate: PostgreSQL + pgvector. Entities: masjids, imams, khateebs, scholars, khutbahs, transcripts, surahs, ayahs, translations, tafsir, hadith collections/references/grading, duas/azkar, books, vocabulary, data sources, licensing records, verification records, embeddings.
- The database needs relationships, migrations, Arabic and multilingual full-text plus semantic search, duplicate detection, source attribution, a verification workflow, and backups and recovery.
- Preserve the original verified Qur'an text and Uthmani formatting. Normalisation is for search keys only and must never overwrite original content.
- For every source, track its name, URL, author/speaker, language, date, copyright, usage permission, commercial use, AI-training permission, attribution, import date and verification status.
- Public does not mean permitted. Never bypass copyright, API terms or access controls. Ingestion includes human verification.

## 8. AI strategy (staged; no foundation model from scratch)

1. Existing models + verified database + RAG.
2. Vocabulary enhancement and contextual retrieval.
3. Collect permissioned khutbah recordings and corrected transcripts.
4. Benchmark Arabic ASR.
5. Fine-tune speech/translation models.
6. Specialised Islamic models only when measurable benefit justifies them.

Measure Arabic WER, Qur'an identification precision and recall, translation quality, hadith reference accuracy, latency, cost and hallucination rate. Keep separate train, validation and test sets. Never claim an improvement without benchmark evidence.

## 9. Islamic accuracy and trust

- Never invent verses or fabricate hadith.
- Keep hadith grading and references. Name tafsir sources. Show scholarly differences.
- Separate verified from unverified content.
- Generated text is never an authoritative fatwa. Require appropriate scholarly review.
- Every knowledge answer carries traceable references.

## 10. UI/UX

- Premium, professional design for mobile, tablet, desktop, mosque TV and projectors.
- Consistent design system, excellent Arabic RTL and correct LTR, readable Qur'an typography, accessible contrast, responsive layouts, simple navigation.
- Clear loading, empty and error states. Usability before decoration.
- Every screen has a defined journey, and every button works.
- Test as a real user.

## 11–12. Architecture and engineering

- Inspect what exists first.
- Add Next.js (admin), FastAPI, PostgreSQL/pgvector, object storage, GPUs or other services only when justified. No unnecessary services, dependencies or paid APIs.
- Before changing code: read these docs and the relevant sources, understand dependencies, identify regression risks, and write a short plan.
- Required: type safety, reusable components, secure env vars, authN/authZ, migrations, API validation, logging and monitoring, error handling, automated tests, performance checks, documentation.
- Never remove working functionality without justification, never expose credentials, and never claim tests passed without running them.

## 13. Protect the existing khutbah app

- Live flow: audio → ASR → Arabic transcript → translation → continuous display. It must stay independent of slower knowledge retrieval.
- No line breaks from short pauses.
- After the khutbah: Qur'an references, hadith matching, tafsir, summary and lessons, saved searchable history. None of this may interrupt audio capture.

## 14. Tokens and context

- Read only relevant files. Don't print whole files, repeat history or write huge reports.
- Reuse completed work, one phase at a time, concise progress reports.
- Maintain AGENTS.md, PROJECT_STATUS.md, ROADMAP.md, DECISIONS.md and RESEARCH.md, and update them after each completed phase.

## 15–17. Phases and approval

- Phases: 0 research and audit, 1 UI/UX and live demo, 2 database and backend, 3 data ingestion, 4 Islamic AI engine, 5 specialised models, 6 full integration, 7 real-user testing and launch (details in [ROADMAP.md](ROADMAP.md)).
- For each approved phase: research, analyse, plan, implement, test, inspect, fix, document.
- Report only: completed work, files changed, test results, known issues, demo URL, recommended next phase.
- **Then STOP and wait for the user's approval before the next phase.** Never run several phases together.
- UI work: run the real app, verify the dev server, inspect rendered screens in a browser, test navigation, interactions and responsive layouts, fix what you see, and give the real local URL. A screenshot is not a demo.
- Never claim Android, iOS or real-microphone testing that was not performed.
- Product priority: (1) an excellent live khutbah experience (transcription, translation, QR listening, mosque TV); (2) verified Islamic knowledge with reliable sources; (3) an India-first mosque network that mosques actually use. The advantage is the combination of the three, not another chatbot.
