"""Cohere Transcribe Arabic on this PC (CPU, bfloat16 to fit in memory).

Reads HF_TOKEN from app/.env (the model is gated). Stop the local translation server first:
the model needs about 5 GB of free memory.
  .venv/Scripts/python.exe cohere_local.py masjid1 masjid2   -> out/cohere.<id>.json
"""
import json
import os
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
ENV = os.path.join(HERE, "..", "..", "app", ".env")
for line in open(ENV, encoding="utf8"):
    if line.startswith("HF_TOKEN="):
        os.environ["HF_TOKEN"] = line.split("=", 1)[1].strip()

import torch
from transformers import AutoProcessor, CohereAsrForConditionalGeneration
from transformers.audio_utils import load_audio

MID = "CohereLabs/cohere-transcribe-arabic-07-2026"
torch.set_num_threads(os.cpu_count() or 4)
t = time.time()
processor = AutoProcessor.from_pretrained(MID)
model = CohereAsrForConditionalGeneration.from_pretrained(MID, torch_dtype=torch.bfloat16)
model.eval()
print(f"loaded in {time.time() - t:.0f}s", flush=True)

for fid in sys.argv[1:]:
    audio = load_audio(os.path.join(HERE, "audio", f"{fid}.16k.wav"), sampling_rate=16000)
    inputs = processor(audio=audio, sampling_rate=16000, return_tensors="pt", language="ar")
    idx = inputs.get("audio_chunk_index")
    inputs.to(model.device, dtype=model.dtype)
    t = time.time()
    with torch.inference_mode():
        out = model.generate(**inputs, max_new_tokens=256)
    kw = {"audio_chunk_index": idx, "language": "ar"} if idx is not None else {}
    text = processor.decode(out, skip_special_tokens=True, **kw)
    text = text[0] if isinstance(text, list) else text
    sec, dur = time.time() - t, len(audio) / 16000
    json.dump({"provider": "cohere", "model": MID, "file": fid, "duration": round(dur, 2), "seconds": round(sec, 1), "text": text},
              open(os.path.join(HERE, "out", f"cohere.{fid}.json"), "w", encoding="utf8"), ensure_ascii=False, indent=1)
    print(f"{fid}: {dur:.0f}s audio in {sec:.0f}s", flush=True)
