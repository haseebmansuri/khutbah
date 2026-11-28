# Khutbah & Bayan Platform: MVP Plan

## Defaults chosen (change any of these)
- **One codebase for iOS and Android:** React Native with Expo and TypeScript. Builds and store submission go through EAS, so no Mac is needed for iOS builds.
- **MVP focus:** live khutbah translation (join by QR or code, live Arabic captions plus translation) and recorded khutbahs with synced transcripts. Qur'an/Hadith links and AI summaries ship in a light form; learning paths and the full mosque dashboard come later.
- **Launch languages:** Arabic (source), English, Urdu, Roman Urdu, Hindi. The data model takes any language code, so adding Bengali, Indonesian, Turkish, French etc. is config, not code.

## MVP scope (v1)
| # | Feature | In the starter app now |
|---|---------|------------------------|
| 1 | Join a live khutbah by scanning a mosque QR or typing a code | Yes |
| 2 | Live Arabic captions with live translation, language switch, RTL for Arabic/Urdu | Yes (demo stream) |
| 3 | Recorded khutbahs: play audio, transcript highlights in sync, tap a line to jump | Yes |
| 4 | Qur'an and Hadith references on the lines that cite them, with a review status badge | Yes (sample data) |
| 5 | Summary and key lessons after a khutbah | Yes (static sample, AI later) |
| 6 | Mosque broadcaster: start/stop a live session, get a QR, TV caption screen | TV/QR page on the demo server only |
| 7 | Accounts, saved khutbahs, notifications | Not yet |

## How it works (production architecture)
```
Mosque phone/mixer ──audio──▶ LiveKit room (WebRTC, low latency)
                                   │
                                   ├──▶ Listeners in app hear live audio
                                   │
                                   ▼
                        Caption worker (server agent)
              streaming Arabic STT ─▶ Qur'an verse matcher ─▶ translation
                                   │                         (en, ur, hi, ...)
                                   ▼
                     WebSocket fan-out to app + TV screens
                                   │
                         on end: recording (LiveKit egress → S3)
                                   ▼
          Post-processing: full re-transcribe, align, translate,
          link Qur'an/Hadith, AI summary → scholar review → archive
```

**Mobile app:** Expo Router, expo-audio (playback), expo-camera (QR), expo-notifications (reminders). Talks to the API over REST and to captions over WebSocket.

**Backend:** Node + TypeScript (Fastify) with Postgres. Supabase is a good fit for auth, Postgres, storage and row-level security for mosque accounts. pgvector for semantic search over transcripts.

**Mosque dashboard:** a separate Next.js web app on the same API (go live, QR poster, TV mode, archive, review queue).

## Services that fit
| Need | Recommended | Why / alternative |
|------|-------------|-------------------|
| Live audio transport | **LiveKit** (cloud or self-host) | RN SDK, server agents can subscribe to the mosque's track, built-in recording egress |
| Streaming Arabic speech-to-text | **Azure AI Speech** (speech translation) | Arabic STT and translation to en/ur/hi in one streaming call. Benchmark against **Speechmatics** and **Google Chirp** on real khutbah audio before committing; classical Arabic in a reverberant mosque is the hard case |
| Translation | Azure Translator (live), then **Claude** for the post-khutbah pass | Live: fast and cheap. After: higher-quality, context-aware translation of the full text |
| Roman Urdu | **Claude** transliteration from Urdu | No mainstream MT engine outputs Roman Urdu reliably |
| Qur'an text and translations | **Quran.com / Quran Foundation API** or Tanzil text | Recitation inside a khutbah is replaced with the canonical verse text and an established, licensed translation, never machine-translated |
| Hadith | **sunnah.com API** (key required) | Collection + number + grading shown on every hadith card |
| Summaries, lessons, Q&A | **Claude** via Anthropic API | Answers grounded only in the transcript and linked sources, with citations to transcript lines |
| Search | Postgres full-text + pgvector | One database, no extra service at MVP scale |

## Accuracy and trust (needed from day one)
- Live captions are labelled "automatic, may contain errors".
- Every Qur'an/Hadith link carries a status: **auto-suggested**, **scholar-reviewed** or **verified**. Only reviewed items are shown as authoritative.
- The mosque or an appointed reviewer approves the archived transcript and translations before they become public.
- AI answers refuse to give rulings (fatwa) and point to the khutbah text and the mosque.

## Roadmap
1. **MVP (this starter):** live captions, recorded khutbahs, references, summaries, QR join.
2. **Pilot with 2–3 mosques:** real STT pipeline, broadcaster mode in the app, mosque accounts, review queue, TV display, push reminders before Jumu'ah.
3. **Learning layer:** topic pages, related bayans, learning paths, daily reminders, personal reflections and bookmarks.
4. **Scale:** more languages, offline downloads, multi-speaker bayans, analytics for mosques.

## Running the starter
See `README.md` in this folder.
