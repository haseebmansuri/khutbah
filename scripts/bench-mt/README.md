# Translation benchmark: free models on khutbah Arabic

Measures how well each **free** translation option turns the imam's Arabic (as the speech recogniser hands it over: no harakat, no punctuation, some recognition mistakes) into English, Urdu, Hindi and Roman Urdu. Nothing here changes the app.

Rule for this project: free first. Paid services (the Claude API, paid speech-to-text) are only used when no free option works, and only after the user OKs the cost.

## Test sets (`data/testset.json`, built by `build-testset.mjs`)

| Set | What | References |
|---|---|---|
| **real** | 40 of the imam's own sentences from the 3 real recordings (Juma, Eid, the Hajj khutbah), recogniser mistakes kept | **Silver:** written by Claude, to be checked by a native speaker and a scholar (`data/khutbah-real.json`) |
| hadith | Arabic hadith → English (Nawawi, Qudsi, Dehlawi) and → Urdu (Bukhari, Muslim) | The app's own translations (gold, but models may have seen them) |
| quran | verses → English, Urdu, Hindi | The app's own translations |
| formula | the phrasebook's 38 khutbah formulas → en, ur, hi, Roman Urdu | The app's phrasebook (not yet reviewed by a scholar) |

Splits: `dev` (about a quarter: for tuning prompts), `test`, `small` (a fixed part of `test` for slow models) and `real`. The few-shot examples and the fine-tuning data never include a `test` sentence or anything nearly the same as one.

**Metric:** chrF++ (sacrebleu), 0 to 100. It counts matching letter sequences and word pairs, so it is fair to Urdu, Hindi and Roman Urdu spelling variants. As a rough guide, chrF++ of 50 or more is usually a usable translation, 30 to 40 gets the gist, and under 25 is often misleading. An empty translation scores 0.

## Scripts

| Script | Does |
|---|---|
| `build-testset.mjs` | Builds `data/testset.json` (seeded, so it is the same every run) |
| `run-baseline.mjs` | **The app today, free:** the on-device phrasebook only; everything else stays Arabic |
| `run-opus.mjs` | opus-mt via transformers.js (the same ONNX models the app could run on the phone); Hindi via English |
| `run-ct2.py` | CTranslate2 on the CPU: `madlad` (MADLAD-400 3B), `marian-base` / `marian-tuned` (opus-mt, and our fine-tuned model; Urdu and Hindi via English), `opus-ur` |
| `run-llm.mjs` | Any chat model behind an OpenAI-style API: the local llama.cpp server (default), or a hosted free tier (`--base URL --model NAME --key-env VAR`). `--prompt khutbah\|plain\|gemma`, `--shots N` |
| `examples.mjs` | Few-shot examples: the most similar verified translations (Qur'an, hadith, phrasebook) |
| `glossary.mjs` | Terminology fixes after any model (God → Allah, ईश्वर → अल्लाह, خدا → اللہ …): `node glossary.mjs <run>` |
| `finetune.py` | Fine-tunes opus-mt-ar-en on Qur'an + hadith (CPU, about 2 hours) → `models/khutbah-mt-ar-en` and a CTranslate2 copy |
| `convert.py` | CTranslate2 copies of the base opus-mt models |
| `score.py <split>` | Scores every run in `out/`; writes `out/scores.<split>.md` |

## Setup (all free)

- Node 22+.
- `scripts/bench-asr/.venv` (Python 3.14 with ctranslate2), plus `pip install sacrebleu sentencepiece`.
- For `finetune.py` and `convert.py`, a separate `.tools/venv-train` (torch CPU, transformers).
- llama.cpp `llama-server` (CPU build) in `.tools/llama`.
- Models from Hugging Face in `models/`. These are git-ignored, and every licence allows commercial use:
  - opus-mt: CC-BY-4.0 / Apache-2.0
  - MADLAD-400: Apache-2.0
  - Qwen3.5: Apache-2.0
  - Gemma 4: Apache-2.0
  - TranslateGemma: Gemma terms
- Not used, because of their licences:
  - NLLB-200 (non-commercial)
  - Hunyuan-MT (territory limits)

```bash
node build-testset.mjs && node run-baseline.mjs
.tools/llama/llama-server.exe -m models/qwen3.5-4b/Qwen3.5-4B-Q4_K_M.gguf --port 8088 -t 6 -c 4096 --jinja --reasoning-budget 0
node run-llm.mjs qwen3.5-4b --split real
python score.py real
```

Results and the recommendation: [RESULTS.md](RESULTS.md).
