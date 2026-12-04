# Translation results: free models on khutbah Arabic (2 Dec 2026)

**Question:** with no money to spend, how well can the app translate the imam's own words (everything that is not a Qur'an verse or a known formula) into English, Urdu, Hindi and Roman Urdu?

**Answer:** today, for free, it translates none of them. A free open model on our own computer, Gemma-4-E4B with fixed examples, gets these chrF++ scores on real khutbah sentences:

| Language | Today (free) | With Gemma-4-E4B |
|---|---|---|
| English | 0 | **56** |
| Urdu | 0 | **48** |
| Hindi | 0 | **41** |
| Roman Urdu | 0 | **44** |

It takes about 6 s per sentence on this laptop. It is now built into the server as the first choice (DECISIONS C-1 to C-3).

## The free translator, and "fast, then best" (4 Dec 2026)

The published app (GitHub Pages) has no server, so it now falls back on Google Translate's free web endpoint (`run-free.mjs`, `app/server/free-translate.mjs`), with the app's wording fixes.

| System (real khutbah, chrF++) | en | ur | hi | Roman Urdu | Time per sentence |
|---|---|---|---|---|---|
| Gemma-4-E4B + 4 fixed examples (laptop) | **56.1** | **47.9** | **40.6** | **44.0** | 6.2 s (28 s when the laptop is busy) |
| Free translator + wording fixes | 50.6 | 42.0 | 28.4 | 33.5 | 0.1–0.6 s |

- **Tried and dropped:** Hindi through Urdu (Arabic → Urdu → Hindi) scored 27.8, against 27.5 directly.
- **Kept, small gains:**
  - Hindi word fixes (धर्म → दीन, विश्वास → ईमान, the salutation → ﷺ): +1.0.
  - Roman Urdu spellings: +0.6.
- **What the app does now, "fast, then best":**
  - With the laptop's model, the free line shows at once and the model's better line replaces it when it comes. This applies to Listen with my phone and the mosque broadcast.
  - Without a server, only the free translator is used.
  - A model line that arrives late is still saved in the translation memory.
- **Every language pair works:**
  - Speakers: Arabic, Urdu, Hindi and English.
  - Listener languages: English, Urdu, Hindi, Roman Urdu, Bengali, Malayalam and Tamil.
  - 28 pairs tested, each under 2 s.

## Accuracy now and after

chrF++, 0 to 100. As a rough guide:
- 50 or more is a usable translation.
- 35 to 50 gets the meaning across with rough wording.
- Under 25 often misleads.

**Real khutbah:** the imam's own 40 sentences from the three recordings, with silver references. **Q+H:** Qur'an and hadith with the app's gold references, from the `small` split.

| System | Licence | Real en | Real ur | Real hi | Real Roman Urdu | Q+H en | Q+H ur | Q+H hi | Time per sentence (this laptop, CPU) |
|---|---|---|---|---|---|---|---|---|---|
| **App today, free** (phrasebook only) | — | 0 | 0 | 0 | 0 | 0 | 0 | 0 | — |
| **Gemma-4-E4B + 4 fixed examples** ✅ | Apache-2.0 | **56.1** | **47.9** | 40.6 | **44.0** | **48.8** | **37.2** | 35.1 | 6.2 s (7.1 s on longer Q+H) |
| Gemma-4-E4B + 3 retrieved examples | Apache-2.0 | 55.5 | 48.7 | **41.2** | 43.5 | | | | 10.4 s |
| Gemma-4-E4B, no examples | Apache-2.0 | 54.7 | 45.3 | 38.8 | 29.2 | | | | 5.2 s |
| Qwen3.5-4B | Apache-2.0 | 54.1 | 39.5 | 26.5 | 28.0 | | | | 7.4 s |
| Qwen3.5-4B + 3 retrieved examples | Apache-2.0 | 53.1 | 43.3 | 29.5 | 34.3 | | | | 14.0 s |
| MADLAD-400 3B | Apache-2.0 | 42.0 | 34.2 | 30.3 | — | | | | 5.1 s |
| **khutbah-mt (ours)**: opus-mt fine-tuned on Qur'an + hadith | CC-BY-4.0 base | 40.1 | 20.6 | 17.6 | — | 36.9 | 23.8 | **48.4** | **0.4 s** |
| TranslateGemma-4B | Gemma terms | 36.5 | 31.2 | 23.5 | — | | | | 6.6 s |
| opus-mt-ar-en base (ur, hi via English) | CC-BY / Apache | 32.3 | 20.1 | 16.6 | — | 30.6 | 26.3 | 45.6 | 0.9 s |

Every system scores 100 on the 38 formulas, since the phrasebook already translates them.

## What the loop tried, and what each step gave

1. **Baseline:** 0 on every language. Without a paid key, the imam's own words stay in Arabic.
2. **opus-mt:** small enough for the phone's browser. Real-khutbah scores: English 30, Urdu 20, Hindi 16. It says "God" for Allah.
3. **Glossary fixes** (God → Allah, ईश्वर → अल्लाह, خدا → اللہ): +2.1 English on opus-mt. They change nothing on Gemma, which already says Allah. They stay in the server as a safety net.
4. **Our own model.** We fine-tuned opus-mt on 6,363 pairs: 5,603 Qur'an verses and 760 hadith, with no test sentences. Training took 2 epochs, about 2 h on the CPU.
   - English rose from 32.3 to **40.1** on real sentences and from 30.6 to 36.9 on gold.
   - It takes 0.4 s a sentence, and it is the best for formal Hindi.
   - Urdu and Hindi still pass through general English → Urdu/Hindi models, so they stay weak.
5. **MADLAD-400 3B:** a step up (English 42), but 18 s per sentence on long Qur'an/hadith text.
6. **Small chat models:**
   - Gemma-4-E4B beats Qwen3.5-4B, by 12 in Hindi.
   - TranslateGemma comes last of the three and needs regional language codes (`ur-PK`).
   - The Vulkan build on the laptop's integrated graphics was **slower** than the CPU (5–21 s against 3.6–7 s).
7. **Retrieved examples** (the 3 most similar verified translations from the Qur'an, hadith and phrasebook):
   - Urdu +3.4, Hindi +2.4, Roman Urdu **+14.3**.
   - The cost is double the time.
8. **Fixed examples** (the same 4 phrasebook lines every time):
   - The same gain as retrieved examples, at a fraction of the cost, because llama-server reuses its cached work for an unchanging prompt start.
   - Use one slot per language (`-np 4`). Keep `-c 8192`: 16k ran this 14 GB laptop out of memory, and everything slowed down.

## Where the free model lives in the app

`app/server/local-llm.mjs`, used by `translate.mjs` before Claude whenever `LOCAL_LLM_URL` is set (see `app/.env.example`). Both "Listen with my phone" and mosque broadcasts use it. The translation memory still answers repeated sentences instantly: 38 ms against 6–7 s.

Three server tests cover it:
- the model is called;
- terms are fixed;
- the second request comes from memory;
- a remark such as "(No discernible speech detected)" is never shown as a caption.

I checked end to end with the real server and Gemma: all four languages, then memory.

Example (real sentence emo-60, "وقد كان السلف يواظبون في الحج على نوافل الطاعات"):
- **en:** And the early generations used to be diligent in Hajj in the voluntary acts of worship.
- **ur:** اور سلف صالحین حج میں نفل عبادات پر عمل کرتے تھے۔
- **hi:** और सलेफ़ (पहले के लोग) हज में इबादतों की सुन्नतें (नवाफिल) करने में बहुत ज़्यादा ध्यान देते थे।
- **Roman Urdu:** Aur asal mein, salaf (pichle du'a) hajj mein nafil ibadat par lagataar amal karte thay.

The Roman Urdu shows what a score near 44 means: understandable, with mistakes.

## Limits (be careful with these numbers)

- **The real-khutbah references are silver.** Claude wrote them, and an LLM-written reference may favour LLM-style output. On the gold Qur'an and hadith references the ranking for English and Urdu is the same, which is reassuring. A native Urdu and Hindi speaker and a scholar should still check `data/khutbah-real.json`.
- **Hindi has two registers.**
  - The app's Qur'an Hindi is formal, Sanskrit-heavy Hindi (यातना, सामर्थ्य). On that reference opus-mt scores 45–48 and Gemma 35.
  - On everyday Hindustani (the real-khutbah references, अज़ाब, ताक़त) Gemma scores 41 and opus-mt 17.
  - Which register listeners want is a product decision.
- **Only 40 real sentences.** Differences under about 2 points are noise.
- **Speed is this laptop's.** It is a Ryzen 5 7530U (6 cores, 14 GB RAM, no GPU).
  - Gemma-4-E4B needs about 6–7 GB of RAM and takes about 6 s a sentence. The first call per language takes 7–19 s while that language's examples are cached.
  - The app shows the Arabic at once and each translation when ready, so this works, but it lags behind the imam.
- **khutbah-mt is trained on translations whose licence is still under review (P-6).** It stays out of the app until P-6 is decided.

## Not done (needs money, or a decision)

- **Hosting the free model for real users.** It needs a machine that is on during Jumu'ah, with 8 GB of RAM or more. Options:
  - the masjid's own PC or laptop;
  - this laptop;
  - a free-tier cloud machine (Oracle Cloud's Always Free tier offers 4 ARM cores and 24 GB, but its speed is not measured). This is part of hosting decision P-2.
- **Free hosted APIs** (Groq, Gemini free tiers) were not measured: they need you to sign up for a free key. `run-llm.mjs --base … --model … --key-env …` is ready for them.
- **Paid options** (Claude) were not run, per the free-first rule.
