"""Converts the base opus-mt models to CTranslate2 int8 (for run-ct2.py marian-base / marian-tuned).
Run with .tools/venv-train:  python convert.py
"""
import pathlib

import ctranslate2.converters
from transformers import MarianTokenizer

HERE = pathlib.Path(__file__).parent
cache = HERE / "models" / "hf-cache"
for name, hf_dir, ct2_dir in (
    ("Helsinki-NLP/opus-mt-ar-en", "opus-mt-ar-en-hf", "opus-mt-ar-en-ct2"),
    ("Helsinki-NLP/opus-mt-en-hi", "opus-mt-en-hi-hf", "opus-mt-en-hi-ct2"),
):
    MarianTokenizer.from_pretrained(name, cache_dir=cache).save_pretrained(HERE / "models" / hf_dir)
    out = HERE / "models" / ct2_dir
    ctranslate2.converters.TransformersConverter(name).convert(str(out), quantization="int8", force=True)
    for f in ("source.spm", "target.spm"):
        (out / f).write_bytes((HERE / "models" / hf_dir / f).read_bytes())
    print("converted", name, "->", out)
