"""The free accurate recogniser: Cohere Transcribe Arabic (CohereLabs, Apache-2.0) on this computer's CPU.

The official weights, made int8 with PyTorch's own dynamic quantization: about 2x faster than real time
on a laptop CPU and close to the full model (scripts/bench-asr, 6 Dec 2026). No third-party model code.

  POST /transcribe   body: 16 kHz mono 16-bit little-endian PCM, 2 to 60 s   -> {"text", "ms", "skipped"?}
  GET  /health       -> {"ready", "model", "busy"}

The khutbah server talks to it through LOCAL_ASR_URL=http://localhost:8089 (app/.env).

  python app/asr/cohere_server.py            (port 8089; ASR_PORT to change)

First start: downloads the model (~4 GB, needs HF_TOKEN in app/.env if the model asks for it), makes it
int8 one layer at a time (peak ~5 GB memory) and keeps the result in app/asr/models/. Later starts load
that file (~3 GB) in under a minute.
"""
import json
import os
import re
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)  # app/
env_file = os.path.join(ROOT, ".env")
if os.path.exists(env_file):
    for line in open(env_file, encoding="utf8"):
        if line.startswith("HF_TOKEN=") and not os.environ.get("HF_TOKEN"):
            os.environ["HF_TOKEN"] = line.split("=", 1)[1].strip()
# Reuse the benchmark's download when it is there, so the model is not fetched twice.
bench_cache = os.path.join(ROOT, "..", "scripts", "bench-asr", "models", "hf")
os.environ.setdefault("HF_HOME", bench_cache if os.path.isdir(bench_cache) else os.path.join(HERE, "models", "hf"))

import numpy as np
import torch
from transformers import AutoProcessor, CohereAsrForConditionalGeneration
import transformers

MID = "CohereLabs/cohere-transcribe-arabic-07-2026"
PORT = int(os.environ.get("ASR_PORT", 8089))
SR = 16000
CACHE = os.path.join(HERE, "models", f"cohere-int8-torch{torch.__version__.split('+')[0]}-tf{transformers.__version__}.pt")
# Leave two cores for the khutbah server and the browser.
torch.set_num_threads(int(os.environ.get("ASR_THREADS", max(1, (os.cpu_count() or 4) - 2))))

# Pieces shorter than this are not sent to the model: on a second or two of sound it invents a sentence
# (6 Dec test: a 1.8 s tail became an unrelated line). Near-silent pieces are skipped too. Loudness is not
# compared within the piece: through a masjid loudspeaker the echo is nearly as loud as the speech.
MIN_SECONDS = 3.0
SILENT_RMS = 0.006
# Phrases the model writes from noise, never from a khutbah: removed from any answer.
STOCK_PHRASES = ["موسوعة النابلسي", "اشترك في القناة", "اشتركوا في القناة", "ترجمة نانسي قنقر", "شكرا للمشاهدة"]


def int8_model():
    """The model with every Linear layer in int8, made one layer at a time so memory stays low."""
    if os.path.exists(CACHE):
        try:
            m = torch.load(CACHE, weights_only=False)  # our own file, written below
            return m.eval()
        except Exception as e:  # made by another version: make it again
            print(f"cached model unusable ({e}); making it again", flush=True)
    import torch.ao.nn.quantized.dynamic as nnqd
    from torch.ao.quantization import default_dynamic_qconfig

    m = CohereAsrForConditionalGeneration.from_pretrained(MID, torch_dtype=torch.bfloat16, low_cpu_mem_usage=True).eval()

    def swap(parent):
        for name, child in parent.named_children():
            if type(child) is torch.nn.Linear:
                child = child.float()  # bf16 -> fp32 is exact, so this equals quantizing the fp32 model
                child.qconfig = default_dynamic_qconfig
                setattr(parent, name, nnqd.Linear.from_float(child))
            else:
                swap(child)

    swap(m)
    m = m.float()  # the rest (norms, convolutions, embeddings): bf16 is slow on CPUs without AVX512-BF16
    os.makedirs(os.path.dirname(CACHE), exist_ok=True)
    torch.save(m, CACHE)
    return m


def near_silent(audio):
    """True when even the louder half of the piece is barely above digital silence."""
    n = int(0.03 * SR)
    frames = audio[: len(audio) // n * n].reshape(-1, n)
    if not len(frames):
        return True
    rms = np.sqrt((frames ** 2).mean(axis=1) + 1e-12)
    return float(np.percentile(rms, 75)) < SILENT_RMS


def collapse_loops(text, keep=2):
    """A phrase of 1 to 10 words said more than `keep` times in a row is the model stuck in a loop
    (6 Dec test: one phrase 20 times). Keep it `keep` times: "الله أكبر الله أكبر" stays."""
    words = text.split()
    out = []
    i = 0
    while i < len(words):
        cut = False
        for n in range(1, 11):
            if i + n * (keep + 1) > len(words):
                break
            unit = words[i:i + n]
            reps = 1
            while words[i + reps * n:i + (reps + 1) * n] == unit:
                reps += 1
            if reps > keep:
                out.extend(unit * keep)
                i += reps * n
                cut = True
                break
        if not cut:
            out.append(words[i])
            i += 1
    return " ".join(out)


def clean(text):
    # Tags the model writes for non-speech, e.g. "@@@ضوضاء" (noise) on a few seconds of hall sound.
    text = re.sub(r"@@@\S*", " ", text)
    text = re.sub(r"[\[(<](?:ضوضاء|موسيقى|صمت|تصفيق|noise|music|silence)[\])>]", " ", text, flags=re.I)
    for p in STOCK_PHRASES:
        text = text.replace(p, " ")
    text = collapse_loops(text)
    return re.sub(r"\s+", " ", text).strip()


print(f"loading {MID} (int8) ...", flush=True)
t0 = time.perf_counter()
processor = AutoProcessor.from_pretrained(MID)
model = int8_model()
lock = threading.Lock()
busy = 0


def transcribe(audio):
    inputs = processor(audio=audio, sampling_rate=SR, return_tensors="pt", language="ar")
    idx = inputs.get("audio_chunk_index")
    # About 6 words a second at most; a loop cannot run on much past the speech.
    budget = int(min(448, 24 + len(audio) / SR * 9))
    with torch.inference_mode():
        out = model.generate(**inputs, max_new_tokens=budget)
    kw = {"audio_chunk_index": idx, "language": "ar"} if idx is not None else {}
    text = processor.decode(out, skip_special_tokens=True, **kw)
    return (text[0] if isinstance(text, list) else text).strip()


transcribe(np.zeros(SR, np.float32))  # warm-up
print(f"ready in {time.perf_counter() - t0:.0f}s on port {PORT}", flush=True)


class Handler(BaseHTTPRequestHandler):
    def answer(self, status, obj):
        data = json.dumps(obj, ensure_ascii=False).encode("utf8")
        self.send_response(status)
        self.send_header("content-type", "application/json; charset=utf-8")
        self.send_header("content-length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if self.path == "/health":
            return self.answer(200, {"ready": True, "model": "cohere-transcribe-arabic-int8", "busy": busy})
        self.answer(404, {"error": "not found"})

    def do_POST(self):
        global busy
        if self.path != "/transcribe":
            return self.answer(404, {"error": "not found"})
        size = int(self.headers.get("content-length") or 0)
        if size <= 0 or size > 60 * SR * 2 or size % 2:
            return self.answer(400, {"error": "send 16 kHz 16-bit mono PCM, up to 60 s"})
        audio = np.frombuffer(self.rfile.read(size), np.int16).astype(np.float32) / 32768.0
        if len(audio) < MIN_SECONDS * SR or near_silent(audio):
            return self.answer(200, {"text": "", "ms": 0, "skipped": "too short or silent"})
        busy += 1
        try:
            with lock:  # one at a time: the model already uses every core it was given
                t = time.perf_counter()
                text = clean(transcribe(audio))
                ms = round((time.perf_counter() - t) * 1000)
        except Exception as e:
            print(f"transcribe failed: {e}", file=sys.stderr, flush=True)
            return self.answer(500, {"error": "the recogniser failed"})
        finally:
            busy -= 1
        print(f"{len(audio) / SR:5.1f}s audio in {ms / 1000:5.1f}s: {text[:60]}", flush=True)
        self.answer(200, {"text": text, "ms": ms})

    def log_message(self, *a):
        pass


ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
