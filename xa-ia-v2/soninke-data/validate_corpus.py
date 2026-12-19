#!/usr/bin/env python3
"""Validate traceable, human-reviewed Soninke sentence records (JSONL)."""
from __future__ import annotations

import argparse
import json
import pathlib
import sys
import unicodedata
from collections import Counter

STATUSES = {"documented", "candidate", "reviewed", "validated"}
APPROVED = {"approved", "approve", "validé", "valide", "oui", "yes"}
TRAINING_LICENSES = {
    "cc0", "cc0-1.0", "cc-by-3.0", "cc-by-4.0",
    "public domain", "public-domain", "mit", "apache-2.0",
    "explicit_consent",
}


def validate(path: pathlib.Path) -> int:
    counts: Counter[str] = Counter()
    seen_ids: set[str] = set()
    seen_pairs: set[tuple[str, str, str]] = set()
    errors: list[str] = []
    eligible = 0

    for line_no, raw in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
        if not raw.strip() or raw.lstrip().startswith("#"):
            continue
        try:
            row = json.loads(raw)
        except json.JSONDecodeError as exc:
            errors.append(f"ligne {line_no}: JSON invalide ({exc.msg})")
            continue
        if not isinstance(row, dict):
            errors.append(f"ligne {line_no}: chaque enregistrement doit être un objet")
            continue

        required = ("id", "son", "fr", "source", "source_type", "license", "status", "consent", "reviewers")
        missing = [key for key in required if key not in row]
        if missing:
            errors.append(f"ligne {line_no}: champs manquants: {', '.join(missing)}")
            continue

        rid = str(row["id"]).strip()
        son = str(row["son"]).strip()
        fr = str(row["fr"]).strip()
        source = str(row["source"]).strip()
        license_name = str(row["license"]).strip()
        status = str(row["status"]).strip().lower()
        dialect = str(row.get("dialect") or "non précisé").strip()

        if not rid or not son or not fr or not source or not license_name:
            errors.append(f"ligne {line_no}: id, son, fr, source et license doivent être renseignés")
        if rid in seen_ids:
            errors.append(f"ligne {line_no}: identifiant dupliqué: {rid}")
        seen_ids.add(rid)
        if unicodedata.normalize("NFC", son) != son:
            errors.append(f"ligne {line_no}: son doit être normalisé en Unicode NFC")
        if status not in STATUSES:
            errors.append(f"ligne {line_no}: status doit être l'un de {', '.join(sorted(STATUSES))}")
        key = (" ".join(son.casefold().split()), fr.casefold().strip(), dialect.casefold())
        if key in seen_pairs:
            errors.append(f"ligne {line_no}: phrase et variante déjà présentes")
        seen_pairs.add(key)

        consent = row.get("consent") if isinstance(row.get("consent"), dict) else {}
        source_type = str(row.get("source_type") or "")
        if source_type in {"community_contribution", "locutor_correction"}:
            if consent.get("store") is not True:
                errors.append(f"ligne {line_no}: contribution privée sans consentement store=true")
            if consent.get("train") is not True and status == "validated":
                errors.append(f"ligne {line_no}: phrase validée mais consent.train n'est pas true")

        reviewers = row.get("reviewers") if isinstance(row.get("reviewers"), list) else []
        approved_native_ids = {
            str(item.get("reviewer_id", "")).strip()
            for item in reviewers
            if isinstance(item, dict)
            and str(item.get("decision", "")).strip().lower() in APPROVED
            and str(item.get("reviewer_role", "")).strip().lower() == "native_speaker"
            and str(item.get("reviewer_id", "")).strip()
        }
        if status in {"reviewed", "validated"} and not row.get("dialect"):
            errors.append(f"ligne {line_no}: une phrase revue doit indiquer sa variante/dialecte")
        if status == "reviewed" and len(approved_native_ids) < 1:
            errors.append(f"ligne {line_no}: status=reviewed exige un locuteur natif ayant approuvé")
        if status == "validated" and len(approved_native_ids) < 2:
            errors.append(f"ligne {line_no}: status=validated exige deux locuteurs natifs indépendants")

        if status == "validated" and consent.get("train") is True:
            if license_name.casefold() not in TRAINING_LICENSES:
                errors.append(
                    f"ligne {line_no}: licence non autorisée pour l'entraînement: {license_name}"
                )
            else:
                eligible += 1
        counts[status] += 1

    print(json.dumps({
        "file": str(path),
        "records": sum(counts.values()),
        "by_status": dict(counts),
        "training_eligible": eligible,
        "errors": errors,
        "valid": not errors,
    }, ensure_ascii=False, indent=2))
    return 1 if errors else 0


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("jsonl", type=pathlib.Path)
    args = parser.parse_args()
    if not args.jsonl.is_file():
        parser.error(f"Fichier introuvable: {args.jsonl}")
    return validate(args.jsonl)


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:
        print(f"ERREUR: {exc}", file=sys.stderr)
        raise SystemExit(2)
