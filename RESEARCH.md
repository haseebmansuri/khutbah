# RESEARCH.md: Phase 0 research (1 Dec 2026)

Web research only. Every fact links to its source.
- **V** = seen on the linked page.
- **U** = unverified, second-hand, or inferred.

No competitor app was installed or tested. We know only what public pages, store listings and (for Tarjam) its public web code show.

Earlier research is still valid and is not repeated here:
- The khutbah-translation market (KhutbaLive, Bayaan, Fahm, Qudwah, KUDO, Clear Khutbah, RecitID, Baian, the Haramain/Qatar/Sharjah programmes, Mawaqit, Masjidbox) and fiqh opinions on following a translation: [RESEARCH-GLOBAL.md](RESEARCH-GLOBAL.md) (24 Oct 2026).
- Our speech benchmark on 3 real khutbahs: [scripts/bench-asr/RESULTS.md](scripts/bench-asr/RESULTS.md) (28–29 Nov 2026).

---

## 1. Tarjam / TarjamAI (deep study)

**Sources:** [App Store](https://apps.apple.com/us/app/tarjam/id6790815491) ([lookup](https://itunes.apple.com/lookup?id=6790815491&country=us), [reviews feed](https://itunes.apple.com/us/rss/customerreviews/page=1/id=6790815491/sortby=mostrecent/json)) · [Google Play](https://play.google.com/store/apps/details?id=com.tarjam.mobile) ([data safety](https://play.google.com/store/apps/datasafety?id=com.tarjam.mobile)) · [tarjam.ai](https://tarjam.ai/) · [pricing](https://tarjam.ai/pricing) · [privacy](https://tarjam.ai/legal/privacy) · [terms](https://tarjam.ai/legal/terms) · [Instagram](https://www.instagram.com/tarjam.ai/).

Rows marked **[JS]** come from tarjam.ai's public front-end code. That code shows what the web client is built to do; it is not documentation and does not prove the feature works.

**Company.** TARJAMAI INC, Brooklyn NY.
- The store seller is an individual developer.
- iOS 1.0 shipped on 12 Sep 2026, then 1.1.0 (13 Nov) and 1.1.1 (17 Nov).
- iOS: 5.0★ from 36 ratings. Play: 1K+ downloads.
- No press coverage was found. The scale claim ("masjids all across the US") is **U**.

**Two products:**
- **(A) A phone app**, which listens through the listener's own microphone.
- **(B) A masjid web product**, which takes the mosque's microphone, shows a TV display page, and serves a QR "listen" page that needs no app or account.

| Area | What Tarjam provides | Evidence |
|---|---|---|
| Audio source | (A) phone mic; (B) "plug in any microphone… streams to our servers" | V |
| Languages | "50+, any to any"; the picker shows FR, EN, AR, UR, TR, ES, BN, ID, FA, DE. No full list; **no Hindi, Malayalam or Tamil seen** | V (claim) |
| Latency | "Under 1 second" (masjid product); never measured publicly | V (claim) |
| ASR provider | Not disclosed. The dashboard code handles a `soniox_error` event | Soniox is **U** (inferred from JS) |
| Arabic display | "Line by line… with the original text right alongside". **RTL and letter joining were broken until v1.1.1** (their own release notes). No screenshot of the live screen exists | V |
| Spoken translation (TTS) | On the masjid QR page, "through their earphones" (`/api/tts`). Not mentioned for the app | V (web) / [JS] |
| QR / accounts | Masjid QR page: no app, no account. **The app requires sign-in** | V |
| TV display | Any smart-TV browser via tarjam.ai/admin, with a "scan to listen" QR | V |
| Qur'an recognition | "Recognises it in real time" and shows Sahih International in gold. The terms warn references "may contain errors" | V (claim) |
| Mosque admin | Start, pause and end a session; choose the mic; reconnect mic; pick languages; live viewer count; history; transcript; recording download; TV URL. **No scheduling, multi-imam support or analytics found** | Mostly [JS] |
| Listener pricing | 30-minute trial. Essential 120 min/month, Plus 300 min/month, minute packs $1.99–$9.99. Store IAPs $4.99–$99.99. **The prices conflict between screenshot, IAP list and terms** | V |
| Mosque pricing | Unlinked page: Starter $99/month, Growth $199, Pro $329, Enterprise custom. FAQ answers say "coming soon" | V |
| Privacy | App Store label: **"Data Not Collected"**. The privacy policy says audio, transcripts, IP and account data are collected and sent to service providers. The Play label omits audio. **The labels contradict the policy** | V |
| Reviews | All 20 written reviews are 5★, from 13–27 Nov. The only request is better saving of khutbahs | V (the pattern looks like a launch push: **U**) |
| Interruptions | Paused, stopped and ended states, a "↓ Live" jump button and "Reconnect Mic" in code. The FAQ "internet goes down during Jummah?" says "Answer coming soon" | [JS] / V |

**Where Tarjam is ahead of us:**
- A real mosque-feed path: mic → server → QR page and TV.
- Spoken translation on the QR page.
- A mosque dashboard and live viewer count.
- A commercial plan already priced.

**Where we are ahead, or can be:**
- Hindi, Malayalam and Tamil (not shown by Tarjam).
- **Two-paragraph continuous Arabic + translation**, rather than line by line.
- Measured verse detection: 23/23, 0 wrong.
- End-of-khutbah detection with saved notes. That answers Tarjam's only review complaint, saving.
- No account needed to listen on the phone.
- Opt-in harakat.
- A full Qur'an, hadith, tafsir and duas library.
- Honest privacy: our labels can match our policy.

**Unknown for Tarjam:** real latency, its providers, network-drop behaviour, retention in days, and any verifiable mosque customer.

## 2. Competitor comparison

Scale figures are from the stores on 1 Dec 2026 (**V**).

| Product | Category | Key features | Price | Scale | Khutbah translation | Qur'an recognition | Mosque directory |
|---|---|---|---|---|---|---|---|
| [Tarteel](https://play.google.com/store/apps/details?id=com.mmmoussa.iqra) | AI Qur'an memorisation | Mistake detection while reciting, voice search, Madani or Indo-Pak script, streaks | Free; Premium $12.99/month or $99/year ([iOS](https://apps.apple.com/us/app/id1391009396)) | 10M+ downloads, 4.7★ | No | **Yes (core)** | No |
| [Muslim Pro](https://play.google.com/store/apps/details?id=com.bitsmedia.android.muslimpro) | All-in-one | Prayer times, Qur'an, qibla, duas, video, halal/mosque finder, classes | $12.99/month or $34.99/year ([iOS](https://apps.apple.com/us/app/id388389451)) | 100M+ downloads, 4.2★ | No | No | Yes, via **Foursquare** ([V](https://support.muslimpro.com/hc/en-us/articles/200184899-Mosques-Halal-restaurant-in-Muslim-Pro-app)), no jamaat times |
| [Quran.com / Quran Foundation](https://quran.com/about-us) | Nonprofit Qur'an reader + API | Translations, tafsir, word-by-word, audio, reflections; [developer API](https://api-docs.quran.foundation/llms.txt) | Free | Android 50M+, 4.7★ | No | No | No |
| [IslamicFinder](https://www.islamicfinder.org/) | Web prayer times + content | City prayer times (incl. Ahmedabad), Qur'an, hadith, calendar | Free, ads | "76M Muslims" (ad pitch) | No | No | Not on the current homepage (**U**) |
| [Athan](https://play.google.com/store/apps/details?id=com.athan) | Prayer + habit | Azan, salah streaks, Qur'an in 45+ languages, Hijri calendar | Free; Pro removes ads | 10M+, 4.9★ | No | No | No |
| [Quranly](https://apps.apple.com/us/app/id1559233786) | Qur'an habit | Streaks, adaptive daily target, hasanat tracking | $4.99/month, $29.99/year | 1M+, 4.6★ | No | No | No |
| [Manarah](https://play.google.com/store/apps/details?id=com.nel.manarah) (new, Aug 2026) | Phone-mic khutbah translation | 15 languages incl. **Hindi, Urdu, Bengali**; recognised verses get named scholarly translations, never MT; hadith refs; saved transcripts | 1st khutbah/month free, then subscription (**U**) | 1K+ | Yes | Yes | No |
| [Clear Khutbah](https://play.google.com/store/apps/details?id=com.clearkhutbahtranslator.app) | Phone-mic + TV | 8 languages incl. Urdu, no Hindi; TV mode | Free (now) | small | Yes | Yes | No |
| [BeAware](https://beaware-khutbahcaptioning-web.pages.dev) | Mosque-side QR captions | 20–25+ languages, TV overlay | $50/day or $200/month | U | Yes | U | No |
| [Ummah Bridge](https://whop.com/ummah-bridge/) | Mosque-side | 21+ languages, "no audio stored", claims 100+ mosques (**U**) | Not shown | U | Yes | U | No |
| [Awqat e Salah](https://apps.apple.com/in/app/awqat-e-salah/id1485200275), [MosqueSync](https://apps.apple.com/us/app/id6756261195) | India masjid times | Masjid namaz and Jumu'ah times (Gujarat), volunteer editors | Free | 4.8★ from 446 ratings (Awqat) | No | No | **Yes, small** |

**Other notes:**
- Muslim Pro's location data reached a data broker that sold to US military contractors ([Al Jazeera 2020](https://www.aljazeera.com/news/2020/11/17/report-us-military-buying-location-data-on-popular-muslim-apps)). Its current iOS label still says location "may be used to track you".
- Tarteel trains on user recordings, and only Premium users can opt out ([V](https://support.tarteel.ai/en/articles/12414504-how-to-opt-out-of-ai-training)).
- Other new entrants: Jumu'ah Live Qur'an Translator (iOS), MinbarLive (GPL, Arabic→German), Tarjemy (**U**).

**Takeaways:**
1. No large incumbent (Muslim Pro, Tarteel, Quran.com, Athan, Quranly) translates khutbahs. Every khutbah product is small (1K–5K downloads), so distribution is still open.
2. **Hindi is almost absent**: only Manarah lists it. **No Indian khutbah-translation product was found.** India-first is open.
3. "Recognised verse → verified translation, never MT" is now table stakes (Manarah, Clear Khutbah, Tarjam). We must win on quality: Indo-Pak script, Urdu and Hindi tafsir, links into hadith and tafsir.
4. India has **no mosque directory with jamaat times at scale**. It is volunteer-run and fragmented, and Muslim Pro relies on Foursquare. A verified, India-first directory tied to "which mosque has live translation" is a real gap.
5. Mosque-side QR and TV are now common. Our edge is the combination: phone mic **and** mosque feed, plus the directory, plus verified knowledge.
6. Privacy is expected, not a lead. Still, ours must be provably honest, with store labels matching the policy and no training on users' audio without consent.

## 3. Users, journeys and failure points

These are **assumptions from desk research. No interviews were done.** Validate them in Phase 7 with real listeners, imams and administrators.

| Persona | Problem | Objective | Journey | Must-haves | Failure scenarios | Accessibility |
|---|---|---|---|---|---|---|
| **Listener (non-Arab)**, e.g. Urdu/Hindi speaker in an Arabic khutbah, or an expat in the Gulf | Can't follow the Arabic | Understand while it is spoken, then remember it | Open app → scan QR or tap "Listen with my phone" → pick language → read two paragraphs → notes afterwards | No sign-up, fast start, continuous text, verified verses, saved notes | Weak signal, PA echo, phone locks, battery, app switch | Large text, dark mode, screen reader for the translation, works one-handed |
| **Elder / low-literacy listener** | Small text; can't read fast | Hear the translation | QR → earphones → spoken translation | TTS in Urdu/Hindi/Bengali, big controls | No earphones, robotic voice | Audio first, high contrast |
| **Imam / khateeb** | Wants to be understood; fears mistranslation of verses and hadith | Trustworthy translation, little setup | Arrive → press Start on the console → khutbah → review the transcript | Verified Qur'an, glossary, correct before publishing | Mic not connected, network drop, wrong term shown live | Simple single-button console |
| **Mosque administrator** | Many languages in the congregation; managing screens and timings | Run Jumu'ah translation and keep the directory updated | Dashboard → schedule → TV and QR → share link → analytics | QR posters, TV URL, timings editor, permissions | Staff turnover, TV browser limits, no IT help | Works on cheap Android TV and phones |
| **Scholar / reviewer** | AI may misstate religion | Approve or correct content | Review queue → verify → publish | Source and grade shown, diff view, sign-off record | Backlog, unclear ownership | Arabic RTL editor |
| **Student** | Wants to study the khutbah's verses and hadith | Look things up, search past khutbahs | Notes → tap verse → tafsir and word-by-word → search the library | References, tafsir sources, search by topic or speaker | Wrong reference, missing source | Bilingual layout |

**Recovering from interruptions** (the gap Tarjam leaves undocumented; we must define it):
- Phone mic: auto-restart, which is built and tested.
- Mosque feed: listener reconnect with backfill (the demo already has auto-reconnect, and late joiners see earlier lines), a mic-lost alert on the console, and an offline banner.
- Always: keep everything heard so far, and save it.

## 4. Technical comparison

Prices are from official pricing pages read on 1 Dec 2026 unless marked U. Claude prices were also checked against Anthropic's model table.

**Streaming Arabic ASR, cost per real-time hour:**

| Provider | Price | Notes |
|---|---|---|
| [Soniox](https://soniox.com/pricing) | $0.12 | Free-text context and terms; no published Arabic WER |
| [ElevenLabs Scribe v2 RT](https://elevenlabs.io/pricing/api) | $0.22 | Real-time Arabic **U** |
| [AssemblyAI](https://www.assemblyai.com/pricing) | $0.30 | ar, hi, ur real-time |
| [Deepgram Nova-3](https://deepgram.com/pricing) | $0.35 | 16 ar-XX locales |
| [Speechmatics Melia](https://www.speechmatics.com/pricing) | $0.40 | Arabic incl. MSA plus `ar_en` bilingual; free plan allows only 2 concurrent streams |
| Gemini live transcribe | ~$0.54 | Only ar-EG listed |
| [Azure](https://azure.microsoft.com/en-us/pricing/details/cognitive-services/speech-services/) Central India | $1.00 | |
| OpenAI | $1.02 | |
| Google Chirp 3 | ~$0.96 | **U** |

No vendor publishes comparable Arabic or Qur'an WER, so **we must A/B them on our own 3 recordings**. The harness already exists (`scripts/bench-asr/paid.mjs`, est. $1.01 for all three providers).

**Open-weight ASR:**
- [NVIDIA FastConformer Arabic](https://huggingface.co/nvidia/stt_ar_fastconformer_hybrid_large_pcd_v1.0) (CC-BY-4.0, 115M parameters): FLEURS 12.9%, **EveryAyah 6.55%**, outputs diacritics. Not streaming.
- Whisper large-v3/turbo (MIT): batch only; on our CPU a 5 s chunk took 14–15 s.
- [Qwen3-ASR](https://github.com/QwenLM/Qwen3-ASR) (Apache-2.0): streaming, FLEURS-ar 17%. Needs a GPU.
- SeamlessM4T and NLLB are **CC-BY-NC**, so they cannot be used commercially.
- Leaderboard: [Open Universal Arabic ASR](https://github.com/Natural-Language-Processing-Elm/open_universal_arabic_asr_leaderboard).
- Self-hosting is not worth it at pilot scale.

**Translation (Arabic → en, ur, hi, Roman Urdu, bn, ml, ta):**
- **Claude Haiku 5.5: $0.10 / $0.50 per million tokens** (input/output). Claude Sonnet 5.5: $2 / $10, a quality reference.
- The demo server currently defaults to Claude Opus 5.5 ($4 / $20).
- Other APIs: GPT-5-nano/mini, Gemini Flash-Lite.
- Open models: Gemma 4 (Apache-2.0), Qwen3.
- IndicTrans2 (MIT) has no Arabic. NLLB is non-commercial.
- Roman Urdu needs an LLM, or transliteration of the Urdu output.
- No published sentence-level latency figures exist, so measure time-to-first-token. Run 7 parallel per-language calls.

**Embeddings:**
- [bge-m3](https://huggingface.co/BAAI/bge-m3) (MIT, dense + sparse, 100+ languages): the open candidate.
- multilingual-e5 (MIT, 512-token cap).
- jina-v3 is **CC-BY-NC**.
- Hosted: OpenAI text-embedding-3-small, $0.02 per million tokens.

**Database and search:**
- **PostgreSQL + [pgvector](https://github.com/pgvector/pgvector)** (HNSW; up to 2,000 dims for `vector`, 4,000 for `halfvec`). Iterative scans fix recall on filtered queries.
- Postgres has a Snowball **arabic** stemmer, plus hindi and tamil ([docs](https://www.postgresql.org/docs/current/textsearch-dictionaries.html)); none for bn, ml or ur. We need our own normalisation (harakat, alef forms, ta marbuta, ya) in a **separate search column**, never on the original text.
- OpenSearch has ar, bn and hi analyzers, but is a heavy extra service.
- **Redis is not needed** at pilot scale: in-process WebSocket rooms plus Postgres LISTEN/NOTIFY are enough.

**RAG:** plain SQL. Hybrid retrieval (tsvector + pgvector, fused with RRF), then one LLM call that must cite retrieved IDs and refuse without a source. No framework.

**Fine-tuning:**
- LoRA on Whisper large-v3: published runs used about 8 h of data to fix a new domain or dialect.
- Our estimate for khutbah domain adaptation: 10–30 h of corrected transcripts (**our judgement**).
- A ~20 h run on an A100 costs about $24 ([RunPod](https://www.runpod.io/pricing)).
- **Never fine-tune for Qur'an.** Match recognised Arabic to the canonical text instead.

**Hosting for the pilot:**
- [Supabase Pro](https://supabase.com/pricing): $25/month.
- [Neon](https://neon.com/pricing): usage-based.
- [Fly.io](https://docs.fly.io/about/pricing): shared-1x 1 GB, $6.70/month.
- [Render](https://render.com/pricing) and [Railway](https://railway.com/pricing): $5–25.

## 5. Data-source and licensing matrix

**Not legal advice.** Anything marked U needs written confirmation from the rights holder.

| Source | Provides | Commercial / store & redistribute / AI training / attribution | In our app today? | Risk → action |
|---|---|---|---|---|
| [Tanzil text](https://tanzil.net/docs/text_license) | Arabic Simple + Uthmani | Yes / **verbatim only, "changing it is not allowed"** / not addressed / name Tanzil, link to tanzil.net, keep the notice in files | Indirectly (via mirrors) | **Med**: no tanzil.net link; scripts drop the Bismillah from v1 and strip U+FFFD. Add the notice and link; keep the text verbatim |
| [Tanzil translations](https://tanzil.net/trans/) | Many | **"Non-commercial purposes only"**; otherwise ask the translator | Yes: hi Farooq Khan, bn Muhiuddin Khan, ta Jan Trust | **High** for a commercial product. Swap to QuranEnc |
| Taqi Usmani en/ur | Translation | U (assume all rights reserved) | Yes (en, ur) | **High**. Get permission or swap |
| [QuranEnc](https://quranenc.com/en/home/api/) | Translations + Al-Mukhtasar tafsir (en, ur, hi, bn, ml, ta) | Commercial U / re-publish allowed **unmodified**, with publisher, QuranEnc and version cited, updated to new versions / AI U / yes | No | **Low**. Recommended. Show "(AS)"-style honorifics in the UI, not by editing the text |
| [Quran Foundation API](https://api-docs.quran.foundation/legal/developer-terms/) (terms updated 20 Nov 2026) | Uthmani, word-by-word, translations, audio | Paid apps OK / **cache ≤1 week; "does not authorize… a prepackaged database or build-time bundle"**; offline only via Content Sync / **no ML training or evaluation**; RAG within the app allowed under the storage limits / credit QF and reciter | **Yes**: `quran-uthmani/*` and `study/wbw-*` are bundled and deployed | **High**. Take Uthmani from Tanzil; use Content Sync or a licensed source for word-by-word; credit QF. Whether the terms cover the public v4 endpoint is U, but treat them as applying |
| [fawazahmed0/quran-api](https://github.com/fawazahmed0/quran-api), [hadith-api](https://github.com/fawazahmed0/hadith-api) | Mirrors | The repos are Unlicense, but **that does not license the third-party translations**; some are OCR'd | Yes (Qur'an translations, hadith) | **High** for en, ur and bn hadith translations. Name each translator, get permission, or move to the Sunnah.com API |
| [spa5k/tafsir_api](https://github.com/spa5k/tafsir_api) | Tafsir mirror | Content licence not stated | Yes (`study/tafsir-*`; Urdu Ibn Kathir online) | **Med/High**. Take Al-Mukhtasar from QuranEnc; remove Urdu Ibn Kathir until its rights holder is known |
| [Sunnah.com API](https://github.com/sunnah-com/api) | Hadith with grades | Key by request / no mass reproduction / AI U / name the grader | No | Med. Request a key and written terms |
| everyayah.com | Recitation MP3s | No terms published | Yes (hotlinked) | Med. Credit the reciter; get permission or use QF audio with credit |
| [Amiri](https://github.com/aliftype/amiri) (OFL), [adhan-js](https://github.com/batoulapps/adhan-js) (MIT), [CATT](https://github.com/abjadai/catt) (Apache-2.0) | Fonts, prayer times, harakat model | Permissive; keep the licence texts | Yes | Low. Add a Licences screen |
| KFGQPC Uthmanic font | Mushaf font | No reproduction without written approval (**U**) | No | Keep using Amiri Quran |
| [OpenStreetMap](https://osmfoundation.org/wiki/Licence/Licence_and_Legal_FAQ) | Mosque POIs | ODbL: a derivative database stays ODbL; credit "© OpenStreetMap contributors" | No | Low/Med. Keep OSM data as a separate layer and attribute it |
| [Google Places](https://developers.google.com/maps/documentation/places/web-service/policies) | POIs | Only place_id may be stored | No | **Don't use** for the directory |
| [YouTube API](https://developers.google.com/youtube/terms/developer-policies) | Video | No download, caching or audio extraction | Search links only | Never use as an audio source |
| [Common Voice](https://blog.mozilla.org/en/mozilla/news/sharing-our-common-voices-mozilla-releases-the-largest-to-date-public-domain-transcribed-voice-dataset/) | Arabic speech | CC0 | No | Low. Usable for ASR evaluation |
| [Tarteel EveryAyah dataset](https://huggingface.co/datasets/tarteel-ai/everyayah) | Recitation audio | Card says CC BY 4.0 but "licensing of the individual recordings is not documented" | No | High for training without the reciters' consent |

**Coverage check (Phase 1, 1 Dec 2026):** OpenStreetMap has only **38 masjids** (31 in Ahmedabad, 7 in Surat; 35 of them named) inside the two cities' bounding boxes. Ahmedabad alone has far more masjids than that, so OSM can only seed the directory. Most entries must come from the masjids themselves (the dashboard) or from community verification. The seed is in `app/src/data/masjids-gujarat.json` (`scripts/fetch_masjids.mjs`, ODbL).

**Recommended sources for ingestion (Phase 3):**
- Tanzil text, verbatim.
- QuranEnc translations and Al-Mukhtasar, unmodified and versioned.
- QF Content Sync for word-by-word, with no ML use.
- Sunnah.com API for hadith, with a key and written terms.
- Our own dua translations, citing primary hadith numbers.
- OSM (ODbL layer) plus mosque-submitted data for the directory.
- For ASR evaluation and training: Common Voice plus our own consented khutbah recordings.
