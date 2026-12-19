# Results

## Live words on the server in a crowd (19 Dec 2026)

`noise-bench.mjs`: the three Friday khutbah reference clips (juma start, middle and end, about 100 s each) with noise mixed in, streamed in real time. The score is the share of reference words right (draft references; hamza, ta marbuta and alif maqsura spellings count as the same word). "Hall" noise is fans, air conditioning and a far, muffled murmur. "Talking" is 7 people speaking out loud near the phone. Phone = Chrome's recogniser, as on a phone.

| Where the phone is | Phone | Speechmatics | **Speechmatics + volume filter 3.4 (shipped)** |
|---|---|---|---|
| Clean recording | 88% | 97% | **97%** |
| Next to the loudspeaker, hall noise 15 dB below | 60% | 84% | **92%** |
| Middle of the hall, noise 5 dB below | 53% | 80% | **96%** |
| Back of the hall, noise as loud as the imam, strong echo | 7% | 68% | 69% |
| People talking near the phone, 15 dB below | 59% | 77% | **91%** |
| People talking near the phone, 5 dB below | 42% | 73% | **92%** |
| People talking as loud as the imam | 3% | 52% | 50% |

- Without the filter, Speechmatics writes down quiet background speech, mostly in the imam's pauses (the sitting between the two khutbahs: 52 extra words of faint takbir). The filter (`audio_filtering_config.volume_threshold`) drops it.
- On the real masjid loudspeaker recordings the filter kept every word: masjid2 323 words with and without it, masjid1 134 and 131. The phone recogniser caught 156 and 18.
- Through the app end to end (`chrome/server-asr-check.mjs`, console on an Android phone, listener phone): masjid2 gave 341 words in 252 s with Al-Baqarah 2:2–5 shown in the exact text; the "people talking, 5 dB" clip gave 94% of words right.
- If the server's recogniser fails (wrong key, free hours used up), the console switches to the device's own recogniser by itself, says so, and tries the server again every minute (`EXPECT=fallback`).
- Free tier: 8 hours a month, 2 streams at once. This whole test used about 75 minutes.

## Accurate words on the imam's console (6 Dec 2026)

Cohere Transcribe Arabic, official weights made int8 with PyTorch (`app/asr/cohere_server.py`), fed the way the console feeds it: pieces cut at the imam's pauses (`console_pieces.py`, same rule as `app/src/lib/accurate.ts`). The score is the word difference from the full model (bf16, whole file on Kaggle), not a true error rate.

| File | Fixed 25 s pieces (int8) | Pause cuts, 25–40 s | **Pause cuts, 22–30 s (shipped)** | Time per audio second |
|---|---|---|---|---|
| juma (clean) | – | 0.032 | – | 0.89 (laptop under load) |
| masjid2 (loudspeaker) | 0.220 | 0.155 | **0.115** | 0.67 |
| masjid1 (loudspeaker, hard) | 0.649 (one phrase looped 20×) | 0.537 | **0.500** | 0.61 |

- Pieces over 30 s are split inside the model's processor (`max_audio_clip_s` 35 minus a 5 s search window); the short leftover lost about 20 words. So pieces stay at 22–30 s.
- A 3.4 s tail came back as the noise tag `@@@ضوضاء`: tags are removed and pieces under 3 s are not sent.
- Relative loudness can't find speech or pauses through a loudspeaker (masjid1: room 0.09 RMS, speech 0.13). The service skips only near-silence, and the console's pause is a dip near the bottom of the last 30 s.
- End to end in Chrome (`chrome/accurate-check.mjs`, masjid2 as the microphone): the browser's draft shows at once and the accurate words replace it about 36 s later, with the verse recognised and translated.

## Listening and coverage checks (4 Dec 2026)

**Which Arabic locale Chrome should use** (`locale-eval.mjs` over `chrome/run.mjs` with `CHROME_LANG`). Each run is scored against Whisper large-v3-turbo's transcript of the same file. That gives a word error rate for ranking the locales, not the true error rate.

| Locale | Runs | Pooled error rate vs Whisper |
|---|---|---|
| **ar-SA (kept)** | Juma ×2, Eid ×2, EMOTIONAL | **0.216** |
| ar-EG | Juma ×2, Eid ×2, EMOTIONAL | 0.219 |
| ar-AE | Juma, Eid | 0.182 (Juma and Eid only; ar-SA on the same two runs: 0.195) |
| ar-JO | Juma, Eid | 0.269 |

- The same locale varies by up to 0.03 between runs (ar-SA on Juma: 0.174 and 0.204), which is more than the gap between ar-SA, ar-EG and ar-AE.
- So there is no reason to switch. ar-JO is clearly worse.

**The imam's words inside a recited verse** (`leftover-eval.mjs`):
- A sentence that is mostly verse is shown as recitation.
- Its other words were never translated: about 1% of each khutbah.
  - Mostly formulas such as "قال الله عز وجل" and "أعوذ بالله".
  - Sometimes a du'a.
- They are translated now.

**Research on better listening** (summary; sources in the commit history):
- Chrome's on-device recognition and phrase biasing have no Arabic or Urdu, and on-device recognition doesn't run on Android at all, so they can't help.
- The best free upgrade is NVIDIA Nemotron-3.5 ASR Streaming 0.6B on the laptop:
  - Arabic and Hindi, about 12–13% error on the FLEURS test set.
  - OpenMDW licence.
  - Not tried yet.
- Hosted options, if paid is ever OK:
  - Soniox: about $0.06 per 30-minute khutbah, with Arabic, Urdu and Hindi.
  - Gemini Live: has a free tier.
  - Deepgram Nova-3 Arabic.
  - All of them need a small token server; a static page can't hold a key.

## Phases A–D: validation of the rebuilt "Listen with my phone" (29 Nov 2026)

The real screen (static web build) was fed each recording through its microphone path with Chrome's speech recognition (`chrome/e2e-listen.mjs`). Verse, phrasebook and end detection were also replayed on every transcript (`detect-eval.mjs`, `phrase-eval.mjs`, `end-eval.mjs`).

| Check | Before (Phase 0 app) | Now | Recording |
|---|---|---|---|
| Listening keeps going to the end | Stopped at 20:12 (restart limit) / 7:01 (network error) | Never stopped early; one 25 s outage of the speech service at 22:36 was retried and recovered (back-off now capped at 3 s) | EMOTIONAL / Eid |
| Words captured | 528 / 2,486 | **602 / 2,668** (Whisper: 598 / 2,605) | Juma / EMOTIONAL |
| Boundary words repeated | 2 / 5 | 0 / 2 | Juma / EMOTIONAL |
| 1–3 word fragments | 7 of 38 / 108 of 223 lines | 11 of 57 / 41 of 222 sentences | Juma / EMOTIONAL |
| Layout while live | One card per line, verse cards, Explain buttons | Two paragraphs; 0 cards while live | both |
| Qur'an verses shown / expected | 2/3 (+6:1, 16:98 wrong) / 17–19 of 23 (+formula false positives) | **3/3 / 23 of 23, 0 wrong** (+3 real quotations: 61:13, 2:197, 9:46) | Juma / EMOTIONAL |
| Verse text | Speech-to-text spelling | Tanzil Uthmani text, Amiri Quran mushaf font, ayah markers | both |
| End of khutbah | Never (manual Stop only) | Stopped by itself at 410 s / 1,571 s (recordings end at 399 s / 1,558 s); "THE KHUTBAH IS ENDING…" shown first; no stop at the first khutbah's end or during the sitting | Juma / EMOTIONAL |
| Console errors | — | 0 | both |
| Responsive | Not checked | **150/150 screens clean** (25 screens × 360, 390, 768, 1024, 1440 px and 1530×733): no sideways overflow, bottom controls always on screen, no page errors | all screens |

**Verse detection on every transcript** (`detect-eval.mjs`): Whisper is 3/3, 4/5 and 23/23; the app screen is 3/3 and 23/23. No formula is shown as a verse any more (isti'adha, takbir, khutbat al-hajah, "بارك الله لي ولكم…", "فاستغفروه إنه هو الغفور الرحيم").

**On-device phrasebook** (`phrase-eval.mjs`): it translates 3–19% of each khutbah's words (the fixed formulas) instantly and offline; every match was checked by hand. The rest goes to the translator: the demo server's model behind its translation memory, or Arabic only when no key is set.

**End detection replayed on Whisper's timed transcripts** (`end-eval.mjs`):

| Recording | Closing words heard | Stops at | Recording ends |
|---|---|---|---|
| Juma | 385 s | 406 s | 399 s |
| Eid | 497 s | 526 s | 531 s |
| EMOTIONAL | 1,551 s | 1,566 s | 1,558 s |

No early stops in any of them.

Not yet measured: model translation quality and the notes from the model (needs `ANTHROPIC_API_KEY`), and the paid speech providers (needs keys and your OK on the ~$1.01 estimate below).

---

## Phase 0 (28 Nov 2026)

Recordings: **Khutba e Juma** (6.6 min), **Eid ul Fitr** (8.9 min), **EMOTIONAL-1st-July** (26.0 min).

EMOTIONAL is an Arabic Friday khutbah, not a bayan. It opens with the khutbat al-hajah and recites 33:70–71 and 61:10–13. The body is Hajj-season admonition: the Ka'bah (2:125, 3:96–97), the virtues of Hajj, and those who stay behind (the Tabuk hadith; "يا أخي أشركنا في دعائك"). It reads close to Ibn Rajab's *Lata'if al-Ma'arif*. It closes with duas for the hujjaj and 16:90. All three recordings are in Arabic. Eid ends with a short Urdu announcement ("عید کا یہ اجتماع برخواست ہوا").

Providers run: **Chrome built-in speech** (what the app uses today) and **local Whisper** (`large-v3-turbo`, CPU). **Soniox, Speechmatics and Gemini were skipped: no keys in `app/.env`.** Their adapters are ready (`paid.mjs`). The estimated cost for all three on all three files is **$1.01** (Soniox $0.08, Speechmatics $0.55 covered by its free credit, Gemini $0.37).

## Results

| Provider | File | First words | Words after imam starts (median) | Line after pause (median / p90) | Verses found / expected | WER (corrected) | WER vs draft (provisional) | Cost |
|---|---|---|---|---|---|---|---|---|
| Chrome | Juma | 0.87 s | 0.91 s | 1.56 / 4.11 s | 2 / 3 | pending | 0.17 | free (web only) |
| Chrome | Eid | 1.96 s | 1.12 s | 1.99 / 5.62 s | 5 / 5 | pending | 0.20 | free |
| Chrome | EMOTIONAL | 1.06 s | 0.80 s | 1.75 / 4.40 s | 19 / 23 | pending | 0.16 | free |
| Whisper | Juma | no live mode | no live mode | batch | 3 / 3 | pending | 0.09 | free (CPU) |
| Whisper | Eid | no live mode | no live mode | batch | 4 / 5 | pending | 0.11 | free |
| Whisper | EMOTIONAL | no live mode | no live mode | batch | 22 / 23 | pending | 0.05 | free |
| Soniox / Speechmatics / Gemini | all | not run: no keys | | | | | | $0.08 / $0.55 / $0.37 |

- **WER (corrected)** waits for your corrections to `refs/`.
- **WER vs draft** is indicative only. The drafts were merged from these same two engines, mostly Whisper, so they favour Whisper.
- **Whisper is not usable live on this PC.** It runs at about real time over a whole file (real-time factor 0.75–1.0), but decoding one 5-second chunk takes **14–15 s**, because Whisper always processes a 30-second window. A phone would be slower still.

### Qur'an verses (whole recordings, app's own matcher)

| | Chrome | Whisper |
|---|---|---|
| Expected verses found (31 expected across the 3 files) | 26 (84%) | 29 (94%) |
| Wrong verses shown (checked by hand) | 3 of 34 hits | 8 of 40 hits |

- **Formula false positives:**
  - the isti'adha → 16:98
  - "ونفعنا وإياكم بما فيه من الآيات والذكر الحكيم" → 3:58
  - "فاستغفروه إنه هو الغفور الرحيم" → 12:98
  - "من يطع الله ورسوله فقد رشد" (hadith) → 33:71
  - takbir "لا إله إلا الله" → 37:35
  - "الحمد لله الذي خلق كل شيء" → 6:1
- **Wrong verse from a split line:** Whisper's short tail phrases are shared by several verses.
  - "ذلكم خير لكم إن كنتم تعلمون" → 9:41, should be 61:11
  - "والله يرزق من يشاء بغير حساب" → 2:212, should be 24:38
  - "وثبت أقدامنا وانصرنا…" → 2:250, should be 3:147
- **Missed because a line break cut the verse:** e.g. Chrome "إن أول بيت وضع | للذي ببكة مباركا" (3:96).
- "Expected" means a verse of 4 or more words heard in at least one engine's full transcript and checked against the mushaf in `public/data`. When verses share an opening (e.g. "يا أيها الذين آمنوا"), only the best-covered one counts. Partial quotes inside the imam's own sentence (9:46, 8:39, 2:197) are real and counted as correct when shown.

## Where the startup delay comes from

Chrome, measured in `chrome/run.mjs --startup` and the full runs:

| Step | Time | Notes |
|---|---|---|
| Tap → microphone open (`getUserMedia`) | 18–43 ms warm, 261 ms cold | First-ever use also shows the permission prompt |
| Audio context + level meter | 36–64 ms | |
| `start()` → audio reaching the recogniser | 200–530 ms | **Repeated at every line restart** on the real mic |
| **Tap → listening** (total handshake) | **0.25–0.85 s** | |
| Imam's first word → first words on screen | 0.87–1.96 s | Google's server round trip |
| Imam pauses → line closed | 1.56–1.99 s median, 4.1–5.6 s p90 | **1.3 s is the fixed pause timer**; plus 0.25–0.42 s recogniser lag and 0.13–0.83 s to finalise after `stop()` |
| First closed line → verse index ready | 20–40 ms fetch + 66–85 ms build | Desktop. **Phones without `EXPO_PUBLIC_DATA_URL` get no verse search at all** |
| Token fetch | none today | Browser speech needs no token. Paid providers need one per session (measured per adapter once keys exist) |
| Translation | starts only after the line closes | Not measurable locally: the Claude path runs only in the published page |

**So, for the listener:** each translation waits about **1.6–2.0 s after the imam pauses**, 1.3 s of which is the fixed timer. Before that, the first words take about 0.9–2 s to appear. The mic handshake (≤0.85 s) is small next to these.

## Problems in today's Listen flow (inputs to Phase A)

1. **It stops listening early on 2 of 3 khutbahs.**
   - EMOTIONAL: more than 8 restarts in 10 s trips "Speech recognition keeps stopping" at **20:12**, losing the last ~6 min including the closing duas.
   - Eid: one transient `network` error at **7:01** is treated as fatal, losing the last ~1.5 min.
2. **Restarting at every pause breaks the text.**
   - Boundary words are repeated at the start of the next line (2 / 8 / 5 times).
   - In EMOTIONAL, **108 of 223 lines are 1–3 words**, because the 32-word cap fires mid-sentence and is then hit again repeatedly.
   - Each fragment would get its own card and its own translation request.
3. **Line breaks cut verses**, so the per-line matcher misses them. Matching over the continuous text fixes this, which fits the two-paragraph design.
4. **Formula false positives** (listed above). Phase B needs a khutbah-formula stop-list and surah context.

## Recommendation (to confirm with the paid run)

- **Primary: Soniox `stt-rt-v6`.**
  - Cheapest at $0.12/h.
  - Real-time partials with word timestamps and its own endpoint detection, so no 1.3 s timer and no restarts.
  - 300-minute streams; Arabic, Urdu and Hindi; temporary keys for phones.
  - Needs the ~$0.08 benchmark run to confirm Arabic accuracy on these files.
- **Fallback: Speechmatics `enhanced`.**
  - "Global Arabic", partials, end-of-utterance trigger (0.5–0.8 s), 48 h sessions.
  - $0.80/h, and $100 free credit covers testing.
- **Not as primary: Gemini `gemini-3.5-transcribe-live`.**
  - 10-minute session cap: every khutbah here runs longer, so it needs reconnects.
  - Arabic only as `ar-EG` (experimental), no Urdu, no word timestamps.
  - Still worth the $0.37 test because its accuracy claims are strong.
- **Chrome Web Speech:** keep only as the free web fallback. It drops words (provisional WER 16–20%), restarts per line, and is not available to the native app.
- **Whisper:** not live. Best accuracy here (provisional WER 5–11%, 94% of verses), so use it (or a batch API) **after** the khutbah to clean the transcript for the summary, lessons and tafseer in Phase D. Watch for hallucinations in silence: it wrote "اشتركوا في القناة" during the sitting between the two Juma khutbahs.

## Segments to review

Each file in `refs/` has a clip in `audio/ref-clips/` with the same name. `[check: …]` marks where the two engines disagreed.

| Segment | Window | Checks |
|---|---|---|
| juma.start | 0–99 s | 3 |
| juma.middle | 148–248 s (includes the sitting) | 0 |
| juma.end | 305–399 s | 5 |
| eid.start | 0–104 s | 1 |
| eid.middle | 200–300 s (includes the sitting) | 1 |
| eid.end | 420–512 s | 1 |
| emotional.start | 0–101 s | 2 |
| emotional.middle | 732–832 s | 2 |
| emotional.end | 1455–1554 s | 2 |

Fix the text, change `# STATUS: DRAFT` to `# STATUS: CORRECTED`, then run `node score.mjs`.
