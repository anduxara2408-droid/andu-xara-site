#!/usr/bin/env python3
"""Fine-tune a Soninke CTC model locally from consented audio/transcript pairs."""
from __future__ import annotations

import argparse
import pathlib
import re
import unicodedata

import numpy as np
import torch
from datasets import Audio, load_dataset
from transformers import (
    AutoModelForCTC,
    AutoProcessor,
    Trainer,
    TrainingArguments,
)


def words(text: str) -> list[str]:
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


class CTCDataCollator:
    def __init__(self, processor):
        self.processor = processor

    def __call__(self, features):
        input_features = [{"input_values": f["input_values"]} for f in features]
        label_features = [{"input_ids": f["labels"]} for f in features]
        batch = self.processor.pad(
            input_features, padding=True, return_tensors="pt"
        )
        with self.processor.as_target_processor():
            labels_batch = self.processor.pad(
                label_features, padding=True, return_tensors="pt"
            )
        batch["labels"] = labels_batch["input_ids"].masked_fill(
            labels_batch["attention_mask"].ne(1), -100
        )
        return batch


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data-dir", required=True, type=pathlib.Path)
    parser.add_argument("--output-dir", required=True, type=pathlib.Path)
    parser.add_argument("--model", default="basaltedr/wav2vec2-soninke")
    parser.add_argument("--epochs", type=int, default=10)
    parser.add_argument("--batch-size", type=int, default=2)
    parser.add_argument("--learning-rate", type=float, default=2e-5)
    parser.add_argument("--freeze-feature-encoder", action="store_true")
    args = parser.parse_args()

    data_dir = args.data_dir.expanduser().resolve()
    output_dir = args.output_dir.expanduser().resolve()
    train_csv = data_dir / "train.csv"
    if not train_csv.is_file() or len(train_csv.read_text(encoding="utf-8").splitlines()) < 2:
        parser.error("train.csv est vide. Prépare d'abord le corpus avec prepare_dataset.py.")

    data_files = {"train": str(train_csv)}
    for split in ("validation", "test"):
        candidate = data_dir / f"{split}.csv"
        if candidate.is_file() and len(candidate.read_text(encoding="utf-8").splitlines()) > 1:
            data_files[split] = str(candidate)
    raw = load_dataset("csv", data_files=data_files)
    for split in raw:
        raw[split] = raw[split].cast_column("audio", Audio(sampling_rate=16_000))

    processor = AutoProcessor.from_pretrained(args.model)
    model = AutoModelForCTC.from_pretrained(args.model)
    if args.freeze_feature_encoder and hasattr(model, "freeze_feature_encoder"):
        model.freeze_feature_encoder()

    def prepare(batch):
        audio = batch["audio"]
        encoded = processor(audio["array"], sampling_rate=16_000)
        batch["input_values"] = encoded.input_values[0]
        batch["labels"] = processor.tokenizer(batch["transcript"]).input_ids
        return batch

    tokenized = {}
    for split, dataset in raw.items():
        tokenized[split] = dataset.map(
            prepare,
            remove_columns=dataset.column_names,
            desc=f"Préparation {split}",
        )

    def compute_metrics(pred):
        pred_ids = np.argmax(pred.predictions, axis=-1)
        label_ids = pred.label_ids.copy()
        label_ids[label_ids == -100] = processor.tokenizer.pad_token_id
        hypotheses = processor.batch_decode(pred_ids)
        references = processor.batch_decode(label_ids, group_tokens=False)
        total_errors = 0
        total_words = 0
        for ref, hyp in zip(references, hypotheses):
            ref_words, hyp_words = words(ref), words(hyp)
            total_errors += edit_distance(ref_words, hyp_words)
            total_words += len(ref_words)
        return {"wer": total_errors / max(1, total_words)}

    cuda = torch.cuda.is_available()
    has_validation = "validation" in tokenized
    training_args = TrainingArguments(
        output_dir=str(output_dir / "checkpoints"),
        num_train_epochs=args.epochs,
        per_device_train_batch_size=args.batch_size,
        per_device_eval_batch_size=args.batch_size,
        gradient_accumulation_steps=8,
        learning_rate=args.learning_rate,
        warmup_ratio=0.05,
        weight_decay=0.01,
        logging_steps=10,
        save_strategy="epoch",
        evaluation_strategy="epoch" if has_validation else "no",
        load_best_model_at_end=has_validation,
        metric_for_best_model="wer" if has_validation else None,
        greater_is_better=False,
        save_total_limit=2,
        fp16=cuda,
        gradient_checkpointing=cuda,
        dataloader_num_workers=1,
        remove_unused_columns=False,
        report_to=[],
    )
    trainer = Trainer(
        model=model,
        args=training_args,
        train_dataset=tokenized["train"],
        eval_dataset=tokenized.get("validation"),
        data_collator=CTCDataCollator(processor),
        compute_metrics=compute_metrics if has_validation else None,
        tokenizer=processor.tokenizer,
    )

    print(f"Device : {'CUDA' if cuda else 'CPU'}")
    print(f"Train : {len(tokenized['train'])} exemples")
    print(f"Validation : {len(tokenized['validation']) if has_validation else 0} exemple(s)")
    if not cuda:
        print("AVERTISSEMENT : entraînement CPU lent. Un GPU est recommandé.")
    trainer.train()
    output_dir.mkdir(parents=True, exist_ok=True)
    trainer.save_model(str(output_dir))
    processor.save_pretrained(str(output_dir))

    if "test" in tokenized:
        result = trainer.evaluate(tokenized["test"], metric_key_prefix="test")
        print("Résultat test indépendant :", result)
    else:
        print("Pas de test indépendant : ajoute des locuteurs réservés au test avant toute conclusion.")
    print(f"Modèle affiné enregistré dans : {output_dir}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
