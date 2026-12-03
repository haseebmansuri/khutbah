# Phase 0: speech-to-text benchmark on real khutbahs

Measures, for each speech provider, on real recordings:

- **First words:** seconds from the imam's first word to the first words on screen.
- **Words after the imam starts:** per stretch of speech, seconds until new words appear (median).
- **Line after a pause:** seconds from the end of speech to a finished line (median and p90). This is what the listener waits for before translation can start.
- **WER:** word error rate, only on reference segments a person has corrected.
- **Verses found / expected:** Qur'an detection on the full recordings, using the app's own matcher.
- **Cost:** list price per hour of streamed audio.

Nothing here changes the app. The Listen screen code is only read, never edited.

## Files

| File | What it does |
|---|---|
| `files.mjs` | The recordings under test (from `~/Downloads`, or `BENCH_AUDIO_DIR`) |
| `prep.mjs` | Decodes MP3 to 16 kHz and 48 kHz WAV, maps speech and pauses (`vad.mjs`) |
| `vad.mjs` | Energy-based speech map; threshold halfway between each file's quiet and loud level |
| `chrome/` | Chrome's built-in speech recognition, the engine the app uses today on the web |
| `whisper_run.py` | Local Whisper (faster-whisper `large-v3-turbo`, CPU int8) |
| `providers/` | Soniox, Speechmatics and Gemini streaming adapters |
| `paid.mjs` | Runs the paid providers; without `--yes` it only prints the cost estimate |
| `appmatch.mjs` | Loads the app's own `verse-match.ts`, `verse-detect.ts`, `phrasebook.ts`, `khutbah-end.ts` and `normalizeArabic` by transpiling them, so every score tracks the real app |
| `detect-eval.mjs` | Phases A/B: runs the app's verse detection sentence by sentence on each transcript; found vs expected, and every unexpected verse with its sentence |
| `phrase-eval.mjs` | Phase C: how much of each transcript the on-device phrasebook translates (`-v` prints every match) |
| `end-eval.mjs` | Phase D: replays the timed Whisper transcripts through end-of-khutbah detection; when listening would stop |
| `chrome/e2e-listen.mjs` | The real Listen screen fed a real recording through its microphone path; checks continuous listening, auto-stop, fragments, verse cards and errors; screenshots |
| `chrome/screens.mjs` | Responsive check of every screen at six window sizes: horizontal overflow, cut-off bottom controls, page errors |
| `chrome/wellbeing-check.mjs` | Heart check-in (feelings, strength, cards, journal, helpline), Friday checklist (on a fixed Friday and Thursday), tasbih library and counts, Qur'an Sunnah readings, Juz and Saved tabs, reading options (Arabic only, translation only, memorise) |
| `chrome/nav-check.mjs` | Links from Home (the `/khutbah/` base path), the calendar grid (months, special days, daylight saving) and the qibla compass driven by simulated phone sensors (Android, iPhone, denied, no compass) |
| `chrome/broadcast-check.mjs` | A mosque broadcast end to end: dashboard (profile, directory link, timings), imam console with a fake recogniser, a listener's phone and the TV at once (formula, verse, own words), pause, end and the saved notes, the masjid's "live now", the poster, the khutbah library (with server search), credits; then a mosque account: sign-in by code, a request to manage a masjid, the operator's approval, publishing, the committee, sign-out. Needs the backend on :4000 started with `npm run server:dev` |
| `app/server`: `npm test` | API tests: the real server on PGlite (in memory): migrations up and down, sign-in, roles, claims and approvals, committees, broadcasts, search, restarts, backups, validation, CORS and production settings |
| `chrome/listen-check.mjs` | The Listen screen with a fake recogniser (phone microphone released, repeated finals, short fragments, stall restart) and the sample (read aloud, save on leave/stop/error, pause length, diagnostics, fonts, view switch, text size, Copy, opt-in harakat) |
| `vowel-check.mjs` | A vowelled formula is shown only when the imam said it word for word (no added و or ال) |
| `chrome/serve-dist.mjs` | Serves a static `expo export -p web` build (port 8090) for long tests that hot reload must not disturb |
| `segments.mjs` | Picks the start, middle and end reference segments (about 100 s each) and cuts listening clips |
| `refs/` | Reference transcripts to correct by hand (plain text) |
| `score.mjs` | Scores every run in `out/`; writes `out/results.md` and `out/results.json` |
| `versehits.mjs` | Lists every verse the app matcher found, with the heard line and mushaf text (`out/verse-hits.json`) |
| `dump.mjs` | Prints each engine's text per reference segment (for drafting refs) |
| `RESULTS.md` | Phase 0 findings and recommendation |

`audio/`, `out/`, `models/`, `.cache/`, `.venv/` and `node_modules/` are git-ignored.

## Rerun

Needs Node 20+, Python 3.10+ and Google Chrome. Run from this folder.

```bash
npm install
python -m venv .venv && .venv/Scripts/python -m pip install faster-whisper   # Windows path

node prep.mjs                       # decode audio + speech map  (~20 s)
node chrome/run.mjs --startup 5     # startup delay breakdown     (~30 s)
node chrome/run.mjs                 # Chrome, all files at once, real time (~26 min)
.venv/Scripts/python whisper_run.py # local Whisper on CPU (first run downloads ~1.6 GB)
node segments.mjs                   # reference segments + clips
node paid.mjs                       # cost estimate only
node paid.mjs --yes soniox          # run a paid provider (after approving the cost)
node score.mjs                      # results table

# Phases A-D (the app's own code)
node detect-eval.mjs                # Qur'an verses shown vs expected, per transcript
node phrase-eval.mjs -v             # on-device phrasebook coverage and matches
node end-eval.mjs                   # when listening would stop at the end of each khutbah

# The real screen (build first: cd ../../app && npx expo export -p web --output-dir ../scripts/bench-asr/.cache/dist)
node chrome/serve-dist.mjs &        # static build on :8090; the demo server must run on :4000
APP_URL=http://localhost:8090 node chrome/e2e-listen.mjs juma phone       # ~7 min, real time
APP_URL=http://localhost:8090 node chrome/e2e-listen.mjs emotional wide   # ~27 min
node chrome/screens.mjs http://localhost:8090                             # every screen, six sizes
node chrome/nav-check.mjs http://localhost:8096/khutbah                  # links, calendar, compass (Pages-style build)
node chrome/listen-check.mjs http://localhost:8096/khutbah               # Listen behaviour; add "quick" to skip the 25 s stall test
node chrome/broadcast-check.mjs http://localhost:8096/khutbah            # mosque broadcast and accounts (backend: npm run server:dev)
```

Any step takes file ids to limit it, e.g. `node chrome/run.mjs juma`.

## Keys (paid providers only)

Put them in `app/.env`. That file is git-ignored, and the scripts never print key values.

```
SONIOX_API_KEY=...
SPEECHMATICS_API_KEY=...
GEMINI_API_KEY=...
```

A provider whose key is missing is skipped. Each adapter times the **token fetch** (the short-lived key a phone would ask our server for) and the **connect** handshake separately.

| Provider | Model / endpoint | Price | Notes from the docs (checked 28 Nov 2026) |
|---|---|---|---|
| Soniox | `stt-rt-v6`, `wss://stt-rt.soniox.com/transcribe-websocket` | $0.12/h | Endpoint detection gives `<end>` tokens; temporary keys via `POST /v1/auth/temporary-api-key`; v5 retires 15 Dec 2026 |
| Speechmatics | `enhanced`, `wss://eu.rt.speechmatics.com/v2` | $0.80/h ($100 free credit) | Partials on, `end_of_utterance_silence_trigger` 0.8 s, `max_delay` 2 s; JWT via `mp.speechmatics.com/v1/jwts` |
| Gemini | `gemini-3.5-transcribe-live`, Gemini API Live | ≈$0.54/h (25 audio tokens/s) | **10-minute session cap**: the adapter reconnects and logs the gap. Arabic listed only as `ar-EG` (experimental), Urdu not listed: auto-detect used |

Sources: docs.soniox.com, docs.speechmatics.com, aistudio.google.com/docs/live-api/live-transcribe and the providers' pricing pages.

## Reference transcripts

`refs/<file>.<start|middle|end>.txt` are drafts built from the best provider outputs. To correct one:

1. Listen to `audio/ref-clips/<same name>.mp3`.
2. Fix the Arabic text. Words in `[brackets]` are notes and are ignored when scoring.
3. Change `# STATUS: DRAFT` to `# STATUS: CORRECTED`.
4. Run `node score.mjs` again.

WER is only reported for segments marked CORRECTED. Text is normalised the same way the app normalises Arabic for verse matching (no diacritics; alif, ya, ta marbuta unified).

## How each number is measured

- **Chrome** gets the audio through `SpeechRecognition.start(track)` from a WebAudio player. That gives one continuous clock, and the app's restarts don't rewind the file the way a fake-mic file would. The harness copies the app's line logic exactly (1.3 s pause timer, 32-word cap, restart on end).
- **Paid providers** get 100 ms PCM chunks at real-time speed. Lines are the provider's own endpointing (Soniox `<end>`, Speechmatics `EndOfUtterance`, Gemini final `inputTranscription`).
- **Whisper** is batch only: no live partials. It reports the real-time factor and the cost of decoding one 5 s chunk on this PC (an estimate of a chunked "live" Whisper).
- **Verses expected:** any verse of 4 or more words found within 25% word edit distance in any provider's full transcript, checked against the mushaf text in `public/data`. **Found** means the app's matcher found it, line by line, as the Listen screen does. Found verses that no transcript supports strictly are listed as "unverified".
