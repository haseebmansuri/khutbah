"""Cohere Transcribe Arabic on this CPU, as int8: the official model (CohereLabs, Apache-2.0)
quantized with PyTorch's built-in dynamic quantization (torch.ao.quantization.quantize_dynamic).

bf16 is emulated in software on this CPU (no AVX512-BF16), which made the original 13x slower than
real time. int8 linear layers run on the CPU's integer units; no third-party code is used.

  .venv/Scripts/python.exe cohere_cpu.py masjid1 masjid2 juma
  -> out/cohere-int8.<id>.json  (12 s pieces, as live captions would send them)
Needs ~9 GB free memory while loading (fp32, then quantized to ~3 GB): stop the translation server.
"""
import json
import os
import sys
import time
import wave

HERE = os.path.dirname(os.path.abspath(__file__))
for line in open(os.path.join(HERE, "..", "..", "app", ".env"), encoding="utf8"):
    if line.startswith("HF_TOKEN="):
        os.environ["HF_TOKEN"] = line.split("=", 1)[1].strip()
os.environ.setdefault("HF_HOME", os.path.join(HERE, "models", "hf"))

import numpy as np
import torch
from transformers import AutoProcessor, CohereAsrForConditionalGeneration

MID = "CohereLabs/cohere-transcribe-arabic-07-2026"
torch.set_num_threads(int(os.environ.get("THREADS", os.cpu_count() or 4)))
PIECE = float(os.environ.get("PIECE", 12))


def load(fid):
    with wave.open(os.path.join(HERE, "audio", f"{fid}.16k.wav")) as w:
        return np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float32) / 32768.0


t = time.perf_counter()
processor = AutoProcessor.from_pretrained(MID)
model = CohereAsrForConditionalGeneration.from_pretrained(MID, torch_dtype=torch.float32, low_cpu_mem_usage=True).eval()
if os.environ.get("QUANT", "1") == "1":
    model = torch.ao.quantization.quantize_dynamic(model, {torch.nn.Linear}, dtype=torch.qint8)
TAG = "cohere-int8" if os.environ.get("QUANT", "1") == "1" else "cohere-fp32"
print(f"loaded + quantized in {time.perf_counter() - t:.0f}s", flush=True)


def transcribe(audio):
    inputs = processor(audio=audio, sampling_rate=16000, return_tensors="pt", language="ar")
    idx = inputs.get("audio_chunk_index")
    with torch.inference_mode():
        out = model.generate(**inputs, max_new_tokens=256)
    kw = {"audio_chunk_index": idx, "language": "ar"} if idx is not None else {}
    text = processor.decode(out, skip_special_tokens=True, **kw)
    return (text[0] if isinstance(text, list) else text).strip()


transcribe(np.zeros(16000, np.float32))  # warm-up
for fid in sys.argv[1:]:
    audio = load(fid)
    dur = len(audio) / 16000
    pieces, n = [], int(PIECE * 16000)
    t = time.perf_counter()
    for i in range(0, len(audio), n):
        t0 = time.perf_counter()
        text = transcribe(audio[i:i + n])
        pieces.append({"start": round(i / 16000, 1), "ms": round((time.perf_counter() - t0) * 1000), "text": text})
        print(f"  {fid} {i / 16000:6.1f}s {pieces[-1]['ms']:6d} ms  {text[:70]}", flush=True)
    busy = time.perf_counter() - t
    out = {"provider": TAG, "file": fid, "duration": round(dur, 1), "piece": PIECE, "rtf": round(busy / dur, 3),
           "segments": pieces, "text": " ".join(p["text"] for p in pieces)}
    json.dump(out, open(os.path.join(HERE, "out", f"{TAG}.{fid}.json"), "w", encoding="utf8"), ensure_ascii=False, indent=1)
    print(f"{fid}: {dur:.0f}s audio in {busy:.0f}s (real-time factor {busy / dur:.2f})", flush=True)
