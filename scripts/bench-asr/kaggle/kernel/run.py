# Cohere Transcribe Arabic on the khutbah benchmark clips (Kaggle). Writes cohere.json.
# Start it from the Kaggle editor (Save Version > Save & Run All): Kaggle gives secrets only to runs started there.
import subprocess, sys, json, os, time, glob
subprocess.run([sys.executable, "-m", "pip", "install", "-q", "transformers>=5.4.0", "soundfile", "librosa", "sentencepiece", "protobuf", "accelerate"], check=True)
import torch
import soundfile as sf
from transformers import AutoProcessor, CohereAsrForConditionalGeneration
from transformers.audio_utils import load_audio

def find(name):
    hits = glob.glob(f"/kaggle/input/**/{name}", recursive=True)
    return hits[0]

# The Hugging Face token is a Kaggle secret (Add-ons > Secrets > HF_TOKEN), never a file.
from kaggle_secrets import UserSecretsClient
os.environ["HF_TOKEN"] = UserSecretsClient().get_secret("HF_TOKEN")
MID = "CohereLabs/cohere-transcribe-arabic-07-2026"
t = time.time()
processor = AutoProcessor.from_pretrained(MID)
dtype = torch.float32
model = CohereAsrForConditionalGeneration.from_pretrained(MID, device_map="auto", torch_dtype=dtype)
print("loaded", time.time() - t, "s on", model.device, model.dtype, torch.cuda.get_device_name(0) if torch.cuda.is_available() else "cpu", flush=True)

def transcribe(path):
    audio = load_audio(path, sampling_rate=16000)
    inputs = processor(audio=audio, sampling_rate=16000, return_tensors="pt", language="ar")
    idx = inputs.get("audio_chunk_index")
    inputs.to(model.device, dtype=model.dtype)
    t = time.time()
    with torch.inference_mode():
        out = model.generate(**inputs, max_new_tokens=256)
    kw = {"audio_chunk_index": idx, "language": "ar"} if idx is not None else {}
    text = processor.decode(out, skip_special_tokens=True, **kw)
    text = text[0] if isinstance(text, list) else text
    return text, time.time() - t, len(audio) / 16000

# Files to transcribe this run (empty = every clip and full recording, plus the 5 s chunk timing).
ONLY = ["masjid1.16k.wav", "masjid2.16k.wav"]
res = {"model": MID, "files": {}}
# Short-window cost: what a chunked live caption would pay per update.
if not ONLY:
  clip = load_audio(find("juma.16k.wav"), sampling_rate=16000)[16000 * 30: 16000 * 35]
  sf.write("/tmp/chunk5.wav", clip, 16000)
  transcribe("/tmp/chunk5.wav")
  res["chunk5sMs"] = [round(transcribe("/tmp/chunk5.wav")[1] * 1000) for _ in range(5)]
names = ONLY or sorted(os.path.basename(p) for p in glob.glob("/kaggle/input/**/*.mp3", recursive=True)) + ["juma.16k.wav", "eid.16k.wav", "emotional.16k.wav"]
for name in names:
    text, sec, dur = transcribe(find(name))
    res["files"][name] = {"text": text, "seconds": round(sec, 2), "duration": round(dur, 2)}
    print(name, f"{dur:.0f}s audio in {sec:.1f}s", text[:120], flush=True)
    json.dump(res, open("/kaggle/working/cohere.json", "w"), ensure_ascii=False, indent=1)
print("done")
