#!/usr/bin/env python3
"""Transcribe Soninke locally with the dedicated wav2vec2-soninke model."""
from __future__ import annotations

import argparse
import pathlib
import re
import shutil
import subprocess
import sys
import unicodedata

import numpy as np
import torch
from transformers import AutoModelForCTC, AutoProcessor

DEFAULT_MODEL = "basaltedr/wav2vec2-soninke"
SAMPLE_RATE = 16_000
MAX_SECONDS = 180


def normalize_words(text: str) -> list[str]:
    text = unicodedata.normalize("NFC", (text or "").casefold())
    text = text.replace("ñ", "ɲ")
    text = re.sub(r"[^\wɲŋ]+", " ", text, flags=re.UNICODE)
    return text.split()


def edit_distance(reference: list[str], hypothesis: list[str]) -> int:
    previous = list(range(len(hypothesis) + 1))
    for i, ref in enumerate(reference, start=1):
        current = [i]
        for j, hyp in enumerate(hypothesis, start=1):
            current.append(min(
                current[j - 1] + 1,
                previous[j] + 1,
                previous[j - 1] + (ref != hyp),
            ))
        previous = current
    return previous[-1]


def load_audio(path: pathlib.Path) -> np.ndarray:
    if shutil.which("ffmpeg") is None:
        raise RuntimeError("FFmpeg absent. Installe-le : sudo apt install ffmpeg")
    command = [
        "ffmpeg", "-hide_banner", "-loglevel", "error", "-nostdin",
        "-i", str(path), "-vn", "-ac", "1", "-ar", str(SAMPLE_RATE),
        "-t", str(MAX_SECONDS), "-f", "f32le", "-acodec", "pcm_f32le", "pipe:1",
    ]
    result = subprocess.run(command, capture_output=True)
    if result.returncode:
        detail = result.stderr.decode("utf-8", errors="replace")[-1000:]
        raise RuntimeError("Décodage audio impossible : " + detail)
    audio = np.frombuffer(result.stdout, dtype=np.float32).copy()
    if not audio.size:
        raise RuntimeError("Le fichier audio est vide ou illisible.")
    duration = audio.size / SAMPLE_RATE
    if duration >= MAX_SECONDS:
        raise RuntimeError(f"Audio trop long : limite fixée à {MAX_SECONDS} secondes.")
    peak = float(np.max(np.abs(audio)))
    if peak > 0:
        audio /= max(1.0, peak)
    return audio


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("audio", type=pathlib.Path, help="Fichier audio : OPUS, OGG, WAV, MP3, M4A…")
    parser.add_argument("--model", default=DEFAULT_MODEL, help="Dossier local ou identifiant Hugging Face du modèle")
    parser.add_argument("--reference", default="", help="Référence complète de l'audio, si elle est disponible")
    parser.add_argument("--device", choices=("auto", "cpu", "cuda"), default="auto")
    args = parser.parse_args()

    audio_path = args.audio.expanduser().resolve()
    if not audio_path.is_file():
        parser.error(f"Fichier audio introuvable : {audio_path}")

    if args.device == "cuda" and not torch.cuda.is_available():
        parser.error("CUDA demandé mais aucun GPU CUDA n'est disponible.")
    device = (
        "cuda" if args.device == "cuda" or
        (args.device == "auto" and torch.cuda.is_available())
        else "cpu"
    )

    print(f"Chargement du modèle {args.model} sur {device}…", file=sys.stderr)
    processor = AutoProcessor.from_pretrained(args.model)
    model = AutoModelForCTC.from_pretrained(args.model).to(device)
    model.eval()

    audio = load_audio(audio_path)
    inputs = processor(audio, sampling_rate=SAMPLE_RATE, return_tensors="pt", padding=True)
    inputs = {key: value.to(device) for key, value in inputs.items()}
    with torch.inference_mode():
        logits = model(**inputs).logits
        predicted = torch.argmax(logits, dim=-1)
        text = processor.batch_decode(predicted)[0].strip()

    print(text or "(aucun texte reconnu)")
    print(f"\nDurée : {audio.size / SAMPLE_RATE:.2f} s | Modèle : {args.model} | Appareil : {device}", file=sys.stderr)

    if args.reference.strip():
        ref = normalize_words(args.reference)
        hyp = normalize_words(text)
        errors = edit_distance(ref, hyp)
        wer = errors / max(1, len(ref)) * 100
        print(
            f"WER sur la référence fournie : {wer:.1f}% "
            f"({errors} erreurs d'édition pour {len(ref)} mots).",
            file=sys.stderr,
        )
        print(
            "ATTENTION : ce score n'a de sens que si la référence couvre tout l'audio.",
            file=sys.stderr,
        )
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:
        print(f"ERREUR: {exc}", file=sys.stderr)
        raise SystemExit(2)
