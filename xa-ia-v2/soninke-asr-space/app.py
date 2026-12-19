import re
import unicodedata

import gradio as gr
import numpy as np
import spaces
import torch
from scipy.signal import resample_poly
from transformers import AutoModelForCTC, AutoProcessor

MODEL_ID = "basaltedr/wav2vec2-soninke"
DEVICE = "cuda"
MAX_SECONDS = 90

# ZeroGPU requires CUDA placement at module scope. The GPU is virtualized
# during startup and allocated only while a @spaces.GPU function is running.
torch.set_num_threads(2)
processor = AutoProcessor.from_pretrained(MODEL_ID)
model = AutoModelForCTC.from_pretrained(
    MODEL_ID,
    use_safetensors=True,
).to(DEVICE)
model.eval()


def normalize_words(text: str) -> list[str]:
    text = unicodedata.normalize("NFD", (text or "").casefold())
    text = "".join(ch for ch in text if unicodedata.category(ch) != "Mn")
    text = text.replace("ɲ", "n").replace("ñ", "n").replace("ŋ", "n")
    text = re.sub(r"[^\w]+", " ", text, flags=re.UNICODE)
    return text.split()


def edit_distance(reference: list[str], hypothesis: list[str]) -> int:
    previous = list(range(len(hypothesis) + 1))
    for i, ref_word in enumerate(reference, start=1):
        current = [i]
        for j, hyp_word in enumerate(hypothesis, start=1):
            current.append(min(
                current[j - 1] + 1,
                previous[j] + 1,
                previous[j - 1] + (ref_word != hyp_word),
            ))
        previous = current
    return previous[-1]


@spaces.GPU(duration=120)
def transcribe(audio, reference):
    if audio is None:
        raise gr.Error("Choisis un enregistrement audio.")
    sample_rate, waveform = audio
    waveform = np.asarray(waveform)
    if waveform.ndim == 2:
        waveform = waveform.mean(axis=1)
    if waveform.size == 0:
        raise gr.Error("L’enregistrement est vide.")

    duration = waveform.size / float(sample_rate)
    if duration > MAX_SECONDS:
        raise gr.Error(f"Durée maximale : {MAX_SECONDS} secondes.")
    if np.issubdtype(waveform.dtype, np.integer):
        scale = max(abs(np.iinfo(waveform.dtype).min), np.iinfo(waveform.dtype).max)
        waveform = waveform.astype(np.float32) / float(scale)
    else:
        waveform = waveform.astype(np.float32)

    if sample_rate != 16000:
        divisor = np.gcd(int(sample_rate), 16000)
        waveform = resample_poly(
            waveform, 16000 // divisor, int(sample_rate) // divisor
        ).astype(np.float32)

    inputs = processor(
        waveform,
        sampling_rate=16000,
        return_tensors="pt",
        padding=True,
    )
    inputs = {key: value.to(DEVICE) for key, value in inputs.items()}
    with torch.inference_mode():
        logits = model(**inputs).logits
        predicted_ids = torch.argmax(logits, dim=-1)
        transcript = processor.batch_decode(predicted_ids)[0].strip()

    ref_words = normalize_words(reference)
    hyp_words = normalize_words(transcript)
    if ref_words:
        errors = edit_distance(ref_words, hyp_words)
        rate = errors / len(ref_words) * 100
        score = (
            f"{errors} erreurs d’édition / {len(ref_words)} mots de référence "
            f"— WER : {rate:.1f} %"
        )
    else:
        score = "Ajoute la phrase de référence pour calculer le WER."

    return transcript or "(Aucun texte reconnu)", score, f"Audio analysé : {duration:.2f} s · modèle {MODEL_ID}"


with gr.Blocks(title="XA·IA — Reconnaissance soninké") as demo:
    gr.Markdown(
        "# ANDU-XARA · XA·IA V2\n"
        "## Test du moteur soninké indépendant\n"
        "Ce laboratoire utilise un modèle wav2vec2 affiné pour le soninké. "
        "Il ne remplace pas Sonex et ne garantit pas une transcription parfaite."
    )
    audio_input = gr.Audio(
        sources=["upload", "microphone"],
        type="numpy",
        label="Enregistrement soninké",
    )
    reference_input = gr.Textbox(
        label="Phrase de référence (ce que tu as réellement dit)",
        lines=3,
        value=(
            "Salam aleykum xa ia ne toxon ni cheikhou Diabira nga bakka "
            "mauritanie ndi an kuuñi lenki nguirin salli ɲa o kaman yirigana"
        ),
    )
    run_button = gr.Button("Tester le modèle soninké", variant="primary")
    transcript_output = gr.Textbox(label="Transcription en alphabet latin", lines=5)
    score_output = gr.Textbox(label="Comparaison avec la référence")
    status_output = gr.Textbox(label="Diagnostic")
    run_button.click(
        transcribe,
        inputs=[audio_input, reference_input],
        outputs=[transcript_output, score_output, status_output],
    )
    gr.Markdown(
        "**Confidentialité :** l’audio est traité en mémoire pour la transcription. "
        "Ce code ne l’ajoute à aucun jeu de données et ne l’enregistre pas volontairement. "
        "Évite néanmoins les paroles sensibles dans ce test hébergé."
    )

if __name__ == "__main__":
    demo.queue(max_size=8).launch()
