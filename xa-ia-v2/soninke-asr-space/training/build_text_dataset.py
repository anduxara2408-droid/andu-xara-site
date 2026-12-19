#!/usr/bin/env python3
"""Build a source-traceable Soninke instruction dataset from xa-ia/corpus.json.

No sentences are invented: every assistant target is copied exactly from the
existing corpus. Both translation directions for an entry stay in the same split.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import pathlib
import unicodedata
from collections import Counter


SYSTEM = (
    "Tu es XA·IA, une assistante spécialisée dans la langue soninké. "
    "Respecte exactement la forme soninkée et les signes fournis. "
    "Ne fabrique jamais une traduction absente de la référence. "
    "Quand une information manque, dis que la forme doit être vérifiée "
    "auprès d'un locuteur compétent. Les variantes régionales ne doivent "
    "pas être effacées ni attribuées à un lieu sans source."
)


def norm(value: str) -> str:
    return " ".join(unicodedata.normalize("NFC", value).casefold().split())


def split_for(key: str) -> str:
    number = int(hashlib.sha256(key.encode("utf-8")).hexdigest()[:8], 16) % 100
    if number < 80:
        return "train"
    if number < 90:
        return "validation"
    return "test"


def grouped_splits(rows: list[dict]) -> dict[tuple[str, str], tuple[str, int, str]]:
    """Keep shared Soninke or French forms in one split to prevent lexical leakage."""
    parent = list(range(len(rows)))

    def find(index: int) -> int:
        while parent[index] != index:
            parent[index] = parent[parent[index]]
            index = parent[index]
        return index

    def union(left: int, right: int) -> None:
        a, b = find(left), find(right)
        if a != b:
            parent[b] = a

    owner: dict[tuple[str, str], int] = {}
    for index, row in enumerate(rows):
        for side, value in (("son", norm(row["son"])), ("fr", norm(row["fr"]))):
            term = (side, value)
            if term in owner:
                union(index, owner[term])
            else:
                owner[term] = index

    components: dict[int, list[int]] = {}
    for index in range(len(rows)):
        components.setdefault(find(index), []).append(index)

    result: dict[tuple[str, str], tuple[str, int, str]] = {}
    for indices in components.values():
        component_keys = sorted(
            norm(rows[index]["son"]) + "\u241f" + norm(rows[index]["fr"])
            for index in indices
        )
        group_key = "\n".join(component_keys)
        split = split_for(group_key)
        group_id = hashlib.sha256(group_key.encode("utf-8")).hexdigest()[:16]
        for index in indices:
            row = rows[index]
            result[(norm(row["son"]), norm(row["fr"]))] = (split, len(indices), group_id)
    return result


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--corpus", required=True, type=pathlib.Path)
    parser.add_argument("--output", required=True, type=pathlib.Path)
    args = parser.parse_args()

    corpus_path = args.corpus.expanduser().resolve()
    output_dir = args.output.expanduser().resolve()
    data = json.loads(corpus_path.read_text(encoding="utf-8"))
    entries = data.get("entries")
    if not isinstance(entries, list):
        parser.error("Le corpus doit contenir une liste entries.")

    unique: dict[tuple[str, str], dict] = {}
    for item in entries:
        son = str(item.get("son") or "").strip()
        fr = str(item.get("fr") or "").strip()
        source = str(item.get("src") or "").strip()
        if not son or not fr or not source:
            continue
        key = (norm(son), norm(fr))
        if key not in unique:
            unique[key] = {
                "son": son,
                "fr": fr,
                "sources": [],
                "categories": [],
                "kinds": [],
                "ids": [],
            }
        row = unique[key]
        if source not in row["sources"]:
            row["sources"].append(source)
        for field in ("cat", "kind", "id"):
            value = str(item.get(field) or "").strip()
            target = {"cat": "categories", "kind": "kinds", "id": "ids"}[field]
            if value and value not in row[target]:
                row[target].append(value)

    split_assignments = grouped_splits(list(unique.values()))
    output_dir.mkdir(parents=True, exist_ok=True)
    records: dict[str, list[dict]] = {
        "train": [],
        "validation": [],
        "test": [],
    }
    for row in unique.values():
        split, split_group_size, split_group_id = split_assignments[
            (norm(row["son"]), norm(row["fr"]))
        ]
        base_meta = {
            "source_ids": row["ids"],
            "sources": row["sources"],
            "categories": row["categories"],
            "kinds": row["kinds"],
            "evidence_status": "source-backed-not-native-speaker-verified",
        }

        prompts = [
            (
                f"Que signifie exactement « {row['son']} » en français ? "
                "Utilise uniquement le sens de référence."
            , row["fr"]),
            (
                f"Comment dit-on « {row['fr']} » en soninké ? "
                "Respecte la graphie exacte de la référence."
            , row["son"]),
        ]
        for direction, (question, answer) in enumerate(prompts):
            records[split].append({
                "messages": [
                    {"role": "system", "content": SYSTEM},
                    {"role": "user", "content": question},
                    {"role": "assistant", "content": answer},
                ],
                "metadata": {
                    **base_meta,
                    "direction": "soninke-to-french" if direction == 0 else "french-to-soninke",
                    "soninke_reference": row["son"],
                    "french_reference": row["fr"],
                    "split_key": split_group_id,
                    "split_group_size": split_group_size,
                },
            })

    counts = Counter()
    for split, rows in records.items():
        path = output_dir / f"{split}.jsonl"
        with path.open("w", encoding="utf-8") as stream:
            for record in rows:
                stream.write(json.dumps(record, ensure_ascii=False) + "\n")
        counts[split] = len(rows)

    summary = {
        "source_corpus": str(corpus_path),
        "unique_pairs": len(unique),
        "examples": dict(counts),
        "split_method": "connected components of shared normalized Soninke/French terms; no exact lexical term crosses train/validation/test",
        "uses_synthetic_sentences": False,
        "evidence_status": "source-backed-not-native-speaker-verified",
        "excluded_files": [
            "soninke_dataset.csv (excluded: separate small dataset without matching review metadata)",
            "speaker audio references (evaluation-only unless separately consented for training)",
        ],
    }
    (output_dir / "dataset-summary.json").write_text(
        json.dumps(summary, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(json.dumps(summary, ensure_ascii=False, indent=2))
    print("Attention : ce corpus sert à l'alignement lexical et à la traduction de référence, pas à prouver une conversation fluide.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
