#!/usr/bin/env python3
"""Prepare a consented local Soninke ASR corpus without uploading audio."""
from __future__ import annotations

import argparse
import csv
import hashlib
import pathlib
import shutil
import subprocess
import sys
from collections import defaultdict

SPLITS = ("train", "validation", "test")
YES = {"yes", "y", "oui", "true", "1"}


def digest(path: pathlib.Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--manifest", required=True, type=pathlib.Path)
    parser.add_argument("--output", required=True, type=pathlib.Path)
    args = parser.parse_args()

    manifest = args.manifest.expanduser().resolve()
    output = args.output.expanduser().resolve()
    if not manifest.is_file():
        parser.error(f"Manifeste introuvable : {manifest}")
    if shutil.which("ffmpeg") is None:
        parser.error("FFmpeg manque. Installe-le avec : sudo apt install ffmpeg")

    with manifest.open("r", encoding="utf-8-sig", newline="") as stream:
        reader = csv.DictReader(stream)
        required = {"audio", "transcript", "consent", "speaker_id", "coverage"}
        missing = required.difference(reader.fieldnames or [])
        if missing:
            parser.error("Colonnes obligatoires manquantes : " + ", ".join(sorted(missing)))
        rows = list(reader)

    output.mkdir(parents=True, exist_ok=True)
    audio_dir = output / "audio"
    audio_dir.mkdir(exist_ok=True)
    prepared: dict[str, list[dict[str, str]]] = defaultdict(list)
    speaker_splits: dict[str, str] = {}
    audio_hashes: dict[str, tuple[str, str]] = {}
    skipped = 0
    skipped_partial = 0

    for line_no, row in enumerate(rows, start=2):
        if (row.get("consent") or "").strip().casefold() not in YES:
            skipped += 1
            continue
        coverage = (row.get("coverage") or "").strip().casefold()
        if coverage != "full":
            skipped_partial += 1
            print(f"Attention ligne {line_no}: transcription partielle/inconnue, exclue de l'entraînement ASR.")
            continue
        transcript = (row.get("transcript") or "").strip()
        audio_value = (row.get("audio") or "").strip()
        speaker = (row.get("speaker_id") or "").strip()
        split = (row.get("split") or "train").strip().casefold()
        if not transcript or not audio_value or not speaker:
            raise ValueError(f"Ligne {line_no}: audio, transcript et speaker_id sont obligatoires.")
        if split not in SPLITS:
            raise ValueError(f"Ligne {line_no}: split doit être train, validation ou test.")
        previous_split = speaker_splits.setdefault(speaker, split)
        if previous_split != split:
            raise ValueError(
                f"Fuite entre partitions : {speaker} apparaît dans {previous_split} et {split}. "
                "Un même locuteur doit rester dans une seule partition."
            )

        audio_path = pathlib.Path(audio_value).expanduser()
        if not audio_path.is_absolute():
            audio_path = (manifest.parent / audio_path).resolve()
        if not audio_path.is_file():
            raise FileNotFoundError(f"Ligne {line_no}: audio introuvable : {audio_path}")

        audio_digest = digest(audio_path)
        if audio_digest in audio_hashes:
            previous_id, previous_text = audio_hashes[audio_digest]
            if previous_text != transcript:
                raise ValueError(
                    f"Ligne {line_no}: même audio déjà présent ({previous_id}) avec un autre texte."
                )
            print(f"Attention ligne {line_no}: audio dupliqué, ignoré.")
            continue

        sample_id = f"snk-{audio_digest[:16]}"
        wav_path = audio_dir / f"{sample_id}.wav"
        command = [
            "ffmpeg", "-hide_banner", "-loglevel", "error", "-nostdin", "-y",
            "-i", str(audio_path), "-vn", "-ac", "1", "-ar", "16000",
            "-c:a", "pcm_s16le", str(wav_path),
        ]
        result = subprocess.run(command, capture_output=True, text=True)
        if result.returncode != 0:
            raise RuntimeError(f"Conversion impossible ligne {line_no}: {result.stderr[-800:]}")

        audio_hashes[audio_digest] = (sample_id, transcript)
        prepared[split].append({
            "audio": str(wav_path),
            "transcript": transcript,
            "speaker_id": speaker,
            "dialect": (row.get("dialect") or "").strip(),
            "locality": (row.get("locality") or "").strip(),
            "sample_id": sample_id,
        })

    fields = ["audio", "transcript", "speaker_id", "dialect", "locality", "sample_id"]
    for split in SPLITS:
        csv_path = output / f"{split}.csv"
        with csv_path.open("w", encoding="utf-8", newline="") as stream:
            writer = csv.DictWriter(stream, fieldnames=fields)
            writer.writeheader()
            writer.writerows(prepared.get(split, []))

    counts = {split: len(prepared.get(split, [])) for split in SPLITS}
    print(f"Préparation terminée : {sum(counts.values())} audio(s), {skipped} ignoré(s) sans consentement, {skipped_partial} exclu(s) car transcription partielle/inconnue.")
    print(" / ".join(f"{key}: {value}" for key, value in counts.items()))
    print(f"Manifeste préparé : {output}")
    if not counts["validation"]:
        print("ATTENTION : aucun jeu validation. Les métriques ne permettront pas encore de choisir un meilleur modèle.")
    if not counts["test"]:
        print("ATTENTION : aucun jeu test indépendant.")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:
        print(f"ERREUR: {exc}", file=sys.stderr)
        raise SystemExit(2)
