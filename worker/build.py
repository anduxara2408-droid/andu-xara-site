#!/usr/bin/env python3
"""Génère worker/xa-ia-worker.js à partir du corpus général et du lexique dialectal.

Usage (depuis la racine du dépôt) : python3 worker/build.py
À relancer après toute modification de xa-ia/corpus.json ou xa-ia/dialect-lexicon.json.
"""
import json
import pathlib

root = pathlib.Path(__file__).resolve().parent.parent
corpus = json.loads((root / "xa-ia" / "corpus.json").read_text(encoding="utf-8"))
dialect = json.loads((root / "xa-ia" / "dialect-lexicon.json").read_text(encoding="utf-8"))

seen, rows = set(), []
for entry in corpus["entries"]:
    key = (entry["son"].strip().lower(), entry["fr"].strip().lower())
    if key in seen:
        continue
    seen.add(key)
    son = entry["son"].strip()
    if entry.get("ton") and entry["ton"] != entry["son"]:
        son += " [" + entry["ton"].strip() + "]"
    rows.append([son, entry["fr"].strip()])

dialect_rows = []
localities = {item["id"]: item for item in dialect.get("localities", [])}
for entry in dialect.get("entries", []):
    meaning = entry.get("meaning_fr", "").strip()
    for variant in entry.get("variants", []):
        form = variant.get("form", "").strip()
        locality = variant.get("locality", "localité non précisée")
        group = variant.get("group", "groupe non précisé")
        source = variant.get("source", "source non précisée")
        countries = ", ".join(localities.get(locality, {}).get("countries", []))
        country_label = f"; pays: {countries}" if countries else ""
        if form and meaning:
            dialect_rows.append([
                form,
                f"{meaning} — {locality} ({group}{country_label}; source: {source})"
            ])

src = (root / "worker" / "src.js").read_text(encoding="utf-8")
assert "/*__CORPUS__*/ []" in src
assert "/*__DIALECT__*/ []" in src
out = src.replace("/*__CORPUS__*/ []", json.dumps(rows, ensure_ascii=False, separators=(",", ":")))
out = out.replace("/*__DIALECT__*/ []", json.dumps(dialect_rows, ensure_ascii=False, separators=(",", ":")))
(root / "worker" / "xa-ia-worker.js").write_text(out, encoding="utf-8")
print(
    f"{len(rows)} entrées du corpus général et "
    f"{len(dialect_rows)} formes comparatives intégrées dans worker/xa-ia-worker.js"
)
