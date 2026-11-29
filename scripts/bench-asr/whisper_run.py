"""Local Whisper baseline (faster-whisper, CPU, int8).

Whisper has no live partials, so this measures:
  * the full transcript with word timestamps (for verse detection and WER),
  * real-time factor (processing seconds / audio seconds),
  * the cost of decoding one 5 s chunk, i.e. what a chunked "live" Whisper
    would add to every caption update on this machine.

  .venv/Scripts/python.exe whisper_run.py [juma eid emotional]
Writes out/whisper.<id>.json.
"""
import json
import os
import sys
import time
import wave

import numpy as np
from faster_whisper import WhisperModel

HERE = os.path.dirname(os.path.abspath(__file__))
AUDIO = os.path.join(HERE, "audio")
OUT = os.path.join(HERE, "out")
MODEL = os.environ.get("WHISPER_MODEL", "large-v3-turbo")
IDS = sys.argv[1:] or ["juma", "eid", "emotional"]


def load(path):
    with wave.open(path) as w:
        return np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float32) / 32768.0


def main():
    os.makedirs(OUT, exist_ok=True)
    t = time.perf_counter()
    model = WhisperModel(MODEL, device="cpu", compute_type="int8", cpu_threads=os.cpu_count() or 4,
                         download_root=os.path.join(HERE, "models"))
    load_s = time.perf_counter() - t
    print(f"model {MODEL} loaded in {load_s:.1f}s", flush=True)
    for fid in IDS:
        audio = load(os.path.join(AUDIO, f"{fid}.16k.wav"))
        dur = len(audio) / 16000
        t = time.perf_counter()
        segs, info = model.transcribe(audio, language=None, beam_size=5, word_timestamps=True,
                                      vad_filter=False, condition_on_previous_text=False)
        out = []
        for s in segs:
            out.append({"start": round(s.start, 2), "end": round(s.end, 2), "text": s.text.strip(),
                        "words": [[round(w.start, 2), round(w.end, 2), w.word.strip()] for w in (s.words or [])]})
            print(f"  {fid} {s.end:7.1f}/{dur:.0f}s", end="\r", flush=True)
        proc = time.perf_counter() - t
        # Per-chunk cost: decode five 5 s windows from the middle (greedy, as a live loop would).
        chunk_ms = []
        mid = len(audio) // 2
        for k in range(5):
            a = mid + k * 16000 * 5
            piece = audio[a:a + 16000 * 5]
            t = time.perf_counter()
            list(model.transcribe(piece, language=info.language, beam_size=1, vad_filter=False)[0])
            chunk_ms.append(round((time.perf_counter() - t) * 1000))
        res = {"provider": "whisper", "model": MODEL, "file": fid, "duration": round(dur, 2),
               "language": info.language, "languageProb": round(info.language_probability, 3),
               "processSeconds": round(proc, 1), "rtf": round(proc / dur, 3), "modelLoadSeconds": round(load_s, 1),
               "chunk5sMs": chunk_ms, "segments": out}
        with open(os.path.join(OUT, f"whisper.{fid}.json"), "w", encoding="utf-8") as f:
            json.dump(res, f, ensure_ascii=False, indent=1)
        print(f"{fid}: lang={info.language} ({info.language_probability:.2f}) {dur/60:.1f} min in {proc/60:.1f} min, "
              f"RTF {proc/dur:.2f}, 5 s chunk {int(np.median(chunk_ms))} ms", flush=True)


if __name__ == "__main__":
    main()
