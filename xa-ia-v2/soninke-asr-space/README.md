---
title: XA-IA Soninke ASR Lab
emoji: 🎙️
colorFrom: blue
colorTo: yellow
sdk: gradio
sdk_version: 5.31.0
app_file: app.py
pinned: false
---

# XA·IA — Soninke ASR test

Private evaluation interface for the Soninke-specific model
[`basaltedr/wav2vec2-soninke`](https://huggingface.co/basaltedr/wav2vec2-soninke).

## Hardware

Select **ZeroGPU** in the Space hardware settings. The model is a 0.3B-parameter
wav2vec2 CTC model; its weights are approximately 1.26 GB. ZeroGPU allocates a
GPU only while the transcription function runs.

## License

The selected model declares Apache-2.0. This app does not bundle or redistribute
the model weights; they are downloaded from the model repository at startup.

## Important

The model card reports a self-reported 18.29% WER on its own evaluation set.
That is not a guarantee for other accents, recording conditions, or speakers.
Always evaluate against real Soninke reference transcripts.
