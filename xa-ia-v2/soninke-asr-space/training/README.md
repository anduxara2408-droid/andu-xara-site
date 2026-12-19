# XA·IA V2 — apprentissage vocal Soninké local

Ce dossier ajoute une voie locale et reproductible pour entraîner ou adapter un moteur de reconnaissance du Soninké. Il ne remplace ni le corpus xa-ia/corpus.json, ni le lexique dialectal, ni le Worker actif.

## Principe : écouter, transcrire, corriger, apprendre

1. Un même enregistrement passe dans Sonex et Whisper depuis voice-lab.html.
2. Un locuteur corrige la transcription en gardant exactement les mots prononcés.
3. Le navigateur peut exporter une référence JSONL. Rien n'est envoyé au dépôt par le bouton d'export.
4. L'audio et sa référence sont réunis localement dans un manifeste avec consentement explicite.
5. Le script prépare des fichiers WAV mono 16 kHz, puis le modèle Soninké existant est affiné localement.
6. Les évaluations sont séparées par locuteur pour éviter de mesurer le modèle sur la voix qu'il vient d'apprendre.

C'est une boucle d'apprentissage humain-dans-la-boucle : le modèle propose, un locuteur confirme ou corrige, et seule la correction validée nourrit l'entraînement.

## Pourquoi ne pas entraîner un grand modèle depuis zéro ?

Un grand modèle acoustique ou conversationnel entraîné depuis une initialisation aléatoire exige beaucoup de voix et de textes ainsi qu'une infrastructure coûteuse. Pour démarrer, le transfert d'apprentissage est plus réaliste : le modèle basaltedr/wav2vec2-soninke existe déjà et sa fiche annonce un WER de 18,29 % sur son propre jeu d'évaluation. Ce chiffre n'est pas une garantie sur les voix du Guidimakha, de Kaédi ou d'autres localités : XA·IA doit construire son propre test représentatif.

Modèle de départ : https://huggingface.co/basaltedr/wav2vec2-soninke

## Fichiers

- prepare_dataset.py : contrôle le consentement, convertit les audios en WAV 16 kHz mono et construit les CSV train/validation/test.
- build_text_dataset.py : transforme les entrées existantes de xa-ia/corpus.json en exemples d'instruction soninké↔français traçables aux sources, sans fabriquer de phrases.
- train_asr.py : affine le modèle CTC Soninké et évalue le WER.
- requirements.txt : dépendances isolées.
- manifest.example.csv : structure attendue.



## Tester immédiatement le modèle Soninké sur l'ordinateur

Ce script permet d'essayer le modèle acoustique Soninké sans Hugging Face Space ni serveur payant. Il télécharge environ 1,26 Go de poids au premier lancement ; un processeur suffit, mais le traitement sera plus lent qu'avec un GPU.

~~~bash
python local_transcribe.py /chemin/vers/ton-audio.opus --device cpu
~~~

Avec un GPU NVIDIA configuré :

~~~bash
python local_transcribe.py /chemin/vers/ton-audio.opus --device cuda
~~~

N'ajoute `--reference` que si la phrase donnée couvre la totalité de l'enregistrement. Pour un audio dont seul le début est transcrit, garde la référence hors du calcul du WER.

Le résultat de ce modèle spécialisé doit être comparé aux sorties Sonex et Whisper du laboratoire. Son WER annoncé par l'auteur (18,29 %) provient de son propre jeu de validation et ne prédit pas sa précision sur toutes les variantes ni sur les enregistrements d'Andu-Xara.

## Construire la première base de travail textuelle

Le corpus écrit existant contient des entrées issues de sources identifiées. Le générateur garde les graphies originales, les deux sens de traduction dans la même partition et regroupe les formes soninkées/françaises partagées pour éviter qu'un même mot exact apparaisse à la fois dans train et test. Les exemples restent « sourcés, non encore validés individuellement par un locuteur natif ». Pour construire des exemples d'apprentissage contrôlés :

~~~bash
python build_text_dataset.py \
  --corpus /chemin/vers/andu-xara-site/xa-ia/corpus.json \
  --output /chemin/soninke-data/text-prepared
~~~

Le script produit train.jsonl, validation.jsonl, test.jsonl et dataset-summary.json. Il crée deux tâches par paire exacte (soninké vers français et français vers soninké). Les deux directions restent dans la même partition. Il ne réécrit pas les formes et ne fabrique pas de phrases spontanées.

Statut de ces exemples : « fondés sur une source, non encore validés par des locuteurs natifs ». Ils peuvent entraîner la correspondance lexicale et la traduction contrôlée, mais ne suffisent pas à apprendre une conversation naturelle, la grammaire productive ou la compréhension libre. Pour cela, il faut collecter des dialogues spontanés, contextes et corrections de locuteurs.

Ne pas inclure automatiquement le petit fichier soninke_dataset.csv ni les enregistrements de référence personnels. Ces éléments restent séparés jusqu'à vérification de la source, du sens et du consentement d'entraînement.

## Préparation des données sur Debian / Linux

Installer FFmpeg et Python 3.10 ou 3.11, puis créer un environnement virtuel :

~~~bash
sudo apt update
sudo apt install -y ffmpeg python3-venv
cd xa-ia-v2/soninke-asr-space/training
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
~~~

Préparer un dossier local, par exemple :

~~~text
soninke-data/
  manifest.csv
  audio/
    phrase-0001.opus
    phrase-0002.wav
~~~

Le manifeste doit contenir les colonnes audio, transcript, consent, coverage, speaker_id, split, dialect et locality. consent doit valoir yes et coverage doit valoir full pour qu'un fichier entre dans le jeu de données ASR. Les lignes où coverage vaut partial ou unknown sont automatiquement exclues : ne jamais entraîner l'audio complet avec une transcription qui ne couvre que le début. Pour utiliser un segment, découpe d'abord le fichier audio à la même fenêtre que le texte, puis marque coverage=full pour ce nouveau clip. split accepte train, validation ou test. En l'absence de split, les lignes vont uniquement dans train : le script ne mélange pas arbitrairement les voix pour fabriquer un faux test.

~~~bash
python prepare_dataset.py \
  --manifest /chemin/soninke-data/manifest.csv \
  --output /chemin/soninke-data/prepared
~~~

Exemple de ligne (avec un faux nom de fichier) :

~~~csv
audio,transcript,consent,coverage,speaker_id,split,dialect,locality
audio/phrase-0001.opus,"Salam aleykum, nke toxon ni ...",yes,full,locuteur-001,train,guidimakha,Ajar
~~~

Ne mets jamais un nom civil, un numéro de téléphone ou l'audio d'une personne dans GitHub. Utilise un identifiant de locuteur non nominatif. Le consentement doit couvrir l'entraînement du modèle, pas seulement le test dans le laboratoire. Respecte toute demande de retrait.

## Affinage local

Une machine avec GPU NVIDIA est fortement préférable. Le modèle de départ pèse environ 1,26 Go ; sur CPU, le chargement et l'entraînement peuvent être très lents. Le script ne téléverse aucun audio et ne modifie pas le Worker public.

~~~bash
python train_asr.py \
  --data-dir /chemin/soninke-data/prepared \
  --output-dir /chemin/soninke-data/models/xa-ia-soninke-v1 \
  --epochs 10
~~~

Au début, ne lance pas d'entraînement si tu n'as que quelques secondes de voix : conserve-les comme exemples d'évaluation. Les enregistrements doivent représenter plusieurs locuteurs, des phrases spontanées, des vitesses et des conditions sonores différentes. Les locuteurs de validation/test ne doivent pas apparaître dans train.

## Stratégie de développement

- Niveau 1 — comparaison A/B : Sonex et Whisper sur le même audio, mêmes références, WER/CER.
- Niveau 2 — lexique phonétique : confusions fréquentes, variantes orthographiques et dialectales conservées avec leur provenance.
- Niveau 3 — adaptation acoustique : fine-tuning du wav2vec2 Soninké avec les corrections humaines.
- Niveau 4 — compréhension : associer transcription, traduction/contextes et variantes; répondre seulement si le sens est suffisamment étayé.
- Niveau 5 — voix XA·IA : Sonex documente le Soninké parmi les langues prises en charge par Pāṇini TTS, mais précise que les voix natives de la plateforme ne couvrent que certaines langues. Pour un accent soninké local, la piste la plus crédible est un clonage ou un entraînement TTS à partir de voix de locuteurs natifs, avec consentement explicite. L'ASR et le TTS sont deux modèles distincts et ne s'entraînent pas avec les mêmes étiquettes.

Ne jamais prétendre qu'une transcription est « comprise » parce qu'elle contient quelques mots du dictionnaire. La qualité se mesure sur des enregistrements tenus à l'écart et vérifiés par des locuteurs.
