"""Free, on-device candidates for live Arabic captions, run with sherpa-onnx on this CPU.

  cohere   : Cohere Transcribe Arabic, int8 (models/sherpa/cohere-ar-int8). Not streaming: Silero VAD
             cuts the speech at pauses and each piece is transcribed when it ends.
  nemotron : NVIDIA Nemotron 3.5 ASR Streaming 0.6B, int8 (models/sherpa/nemotron-int8). Streaming:
             audio is fed in 0.32 s chunks, as a microphone would.

  .venv/Scripts/python.exe sherpa_run.py cohere masjid1 masjid2 juma
  -> out/sherpa-<engine>.<id>.json { segments: [{start, end, text, ms}], rtf, ... }
"""
import json
import os
import sys
import time
import wave

import numpy as np
import sherpa_onnx

HERE = os.path.dirname(os.path.abspath(__file__))
M = os.path.join(HERE, "models", "sherpa")
THREADS = int(os.environ.get("THREADS", os.cpu_count() or 4))


def load(fid):
    with wave.open(os.path.join(HERE, "audio", f"{fid}.16k.wav")) as w:
        return np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float32) / 32768.0


def cohere(ids):
    d = os.path.join(M, "cohere-ar-int8")
    t = time.perf_counter()
    rec = sherpa_onnx.OfflineRecognizer.from_cohere_transcribe(
        encoder=os.path.join(d, "encoder.int8.onnx"), decoder=os.path.join(d, "decoder.int8.onnx"),
        tokens=os.path.join(d, "tokens.txt"), num_threads=THREADS, language="ar", use_punct=True, use_itn=False)
    print(f"cohere loaded in {time.perf_counter() - t:.1f}s", flush=True)
    for fid in ids:
        audio = load(fid)
        cfg = sherpa_onnx.VadModelConfig()
        cfg.silero_vad.model = os.path.join(M, "silero_vad.onnx")
        cfg.silero_vad.min_silence_duration = float(os.environ.get("VAD_SILENCE", 0.6))
        cfg.silero_vad.threshold = float(os.environ.get("VAD_THRESHOLD", 0.3))
        cfg.silero_vad.min_speech_duration = 0.25
        cfg.silero_vad.max_speech_duration = float(os.environ.get("VAD_MAX", 15))
        cfg.sample_rate = 16000
        vad = sherpa_onnx.VoiceActivityDetector(cfg, buffer_size_in_seconds=120)
        win = cfg.silero_vad.window_size
        segs, busy = [], 0.0

        def drain():
            nonlocal busy
            while not vad.empty():
                s = vad.front
                t0 = time.perf_counter()
                st = rec.create_stream()
                st.accept_waveform(16000, s.samples)
                rec.decode_stream(st)
                ms = (time.perf_counter() - t0) * 1000
                busy += ms / 1000
                start = s.start / 16000
                segs.append({"start": round(start, 2), "end": round(start + len(s.samples) / 16000, 2), "text": st.result.text.strip(), "ms": round(ms)})
                print(f"  {fid} {start:6.1f}s ({len(s.samples) / 16000:4.1f}s audio, {ms:5.0f} ms) {st.result.text.strip()[:70]}", flush=True)
                vad.pop()

        fixed = float(os.environ.get("FIXED", 0))  # seconds per piece, instead of the VAD
        if fixed:
            n = int(fixed * 16000)
            for i in range(0, len(audio), n):
                piece = audio[i:i + n]
                t0 = time.perf_counter()
                st = rec.create_stream()
                st.accept_waveform(16000, piece)
                rec.decode_stream(st)
                ms = (time.perf_counter() - t0) * 1000
                busy += ms / 1000
                segs.append({"start": round(i / 16000, 2), "end": round((i + len(piece)) / 16000, 2), "text": st.result.text.strip(), "ms": round(ms)})
                print(f"  {fid} {i / 16000:6.1f}s ({ms:5.0f} ms) {st.result.text.strip()[:70]}", flush=True)
        else:
            for i in range(0, len(audio), win):
                vad.accept_waveform(audio[i:i + win])
                drain()
            vad.flush()
            drain()
        dur = len(audio) / 16000
        save("cohere", fid, {"duration": dur, "rtf": round(busy / dur, 3), "segments": segs})


def nemotron(ids):
    d = os.path.join(M, "nemotron-int8")
    t = time.perf_counter()
    rec = sherpa_onnx.OnlineRecognizer.from_transducer(
        tokens=os.path.join(d, "tokens.txt"), encoder=os.path.join(d, "encoder.onnx"),
        decoder=os.path.join(d, "decoder.onnx"), joiner=os.path.join(d, "joiner.onnx"),
        num_threads=THREADS, sample_rate=16000, feature_dim=128, decoding_method="greedy_search",
        enable_endpoint_detection=True, rule1_min_trailing_silence=2.0, rule2_min_trailing_silence=0.8, rule3_min_utterance_length=15)
    print(f"nemotron loaded in {time.perf_counter() - t:.1f}s", flush=True)
    for fid in ids:
        audio = load(fid)
        st = rec.create_stream()
        step = int(0.32 * 16000)
        segs, busy, seg_start = [], 0.0, 0.0
        for i in range(0, len(audio) + step, step):
            chunk = audio[i:i + step]
            if len(chunk):
                st.accept_waveform(16000, chunk)
            else:
                st.input_finished()
            t0 = time.perf_counter()
            while rec.is_ready(st):
                rec.decode_stream(st)
            busy += time.perf_counter() - t0
            now = min(len(audio), i + step) / 16000
            if rec.is_endpoint(st) or not len(chunk):
                text = rec.get_result(st).strip()
                if text:
                    segs.append({"start": round(seg_start, 2), "end": round(now, 2), "text": text})
                    print(f"  {fid} {seg_start:6.1f}s {text[:80]}", flush=True)
                rec.reset(st)
                seg_start = now
        dur = len(audio) / 16000
        save("nemotron", fid, {"duration": dur, "rtf": round(busy / dur, 3), "segments": segs})


def save(engine, fid, data):
    data.update({"provider": f"sherpa-{engine}", "file": fid, "text": " ".join(s["text"] for s in data["segments"])})
    json.dump(data, open(os.path.join(HERE, "out", f"sherpa-{engine}.{fid}.json"), "w", encoding="utf8"), ensure_ascii=False, indent=1)
    print(f"{engine} {fid}: {data['duration']:.0f}s audio, real-time factor {data['rtf']}", flush=True)


if __name__ == "__main__":
    {"cohere": cohere, "nemotron": nemotron}[sys.argv[1]](sys.argv[2:])
