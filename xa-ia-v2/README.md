# XA·IA V2 — reconstruction indépendante

Cette version est construite à côté de XA·IA actuelle. Aucun fichier de production n'est remplacé avant validation.

## Objectif produit

XA·IA doit être une interlocutrice soninké naturelle, pas un dictionnaire qui récite des paragraphes. Elle doit :
- comprendre les phrases orales soninké et reconnaître les variantes de prononciation ;
- répondre dans la langue choisie, sans traductions ni changement spontané de langue ;
- parler avec la voix Sonex configurée pendant la phase de validation, après vérification de son identité et de sa prononciation ;
- laisser l'utilisateur interrompre la lecture et reprendre la parole ;
- garder le texte de transcription invisible dans l'interface normale ;
- produire des réponses vocales courtes, en général une ou deux phrases, sans titres, listes ni longs blocs ;
- demander de répéter lorsqu'elle n'a pas réellement compris, plutôt que d'inventer.

## Diagnostic de l'ancienne architecture

Le client enregistre un Blob avec MediaRecorder, l'envoie à `POST /transcribe`, reçoit `data.text`, puis envoie directement ce texte à `/chat`. Aucun contrôle indépendant ne confirme que la transcription est du soninké avant la génération de réponse. Le prompt demande au modèle de repérer certaines erreurs, mais ce contrôle est probabiliste et arrive après la reconnaissance.

Le service de transcription Sonex appelé par le Worker est `/v1/transcribe` sans paramètre de langue dans l'intégration actuelle. Il ne faut donc pas prétendre que le soninké est forcé côté fournisseur. Le service TTS actuel envoie aussi `language: auto`. Ces choix doivent être testés et documentés, pas masqués.


## Nouvelle priorité : maîtrise écrite du soninké

La priorité produit est désormais la compréhension et la formulation écrites en soninké. La voix est temporairement indiquée « bientôt disponible » dans l'interface. Elle ne sera réactivée qu'après validation de la reconnaissance et de la prononciation.

Le cadre de qualité, les statuts de validation, les variantes et les critères de test sont documentés dans [soninke-quality-roadmap.md](soninke-quality-roadmap.md). Il s'inspire des cinq piliers présentés par FulanIA (assistant, dictionnaire, apprentissage, variantes et bibliothèque culturelle), et de la méthode grammaticale testable documentée par le projet public snk_engine. Ce dernier décrit la variété d'un locuteur de référence : ses données ne doivent pas être fusionnées automatiquement avec le corpus Andu-Xara.

La base actuelle de 507 entrées est un point de départ lexical et documentaire, pas une preuve de fluidité native. Aucun pourcentage de précision ni niveau « natif » ne sera revendiqué avant des évaluations indépendantes par tâche et par variante.

## Architecture cible

### Étape A — banc de test vocal privé
1. Capturer des échantillons courts avec consentement explicite.
2. Tester les formats audio réels du téléphone (WebM/Opus, MP4/AAC).
3. Conserver pour chaque test : identifiant, durée, type MIME, transcription brute, correction humaine, variante/dialecte, résultat.
4. Ne jamais envoyer la transcription brute dans l'interface normale.
5. Comparer la reconnaissance avec des phrases prononcées naturellement par un locuteur soninké.

### Étape B — compréhension linguistique
1. Distinguer transcription plausible, transcription incertaine et langue manifestement étrangère.
2. Ne pas confondre une phrase courte soninké avec une erreur de transcription.
3. Utiliser le lexique vérifié comme signal de contexte, jamais comme liste fermée qui rejette toute phrase nouvelle.
4. Demander une répétition en soninké si le signal est insuffisant.
5. Ne jamais imiter une sortie en hindi, cebuano ou autre langue lorsque le mode soninké est actif.

### Étape C — dialogue
- Un tour vocal doit être bref et orienté conversation.
- Une seule idée à la fois.
- Pas de titres, tableaux, longues listes ou explications pédagogiques spontanées.
- Réponses pédagogiques longues seulement si l'utilisateur les demande.
- Garder le contexte conversationnel sans recopier toute l'historique dans chaque tour.

### Étape D — voix et interaction
- Garder la voix Sonex actuellement configurée comme référence initiale ; ne la nommer Mamadou que si l'identifiant du compte est confirmé par `GET /v1/voices`.
- Mesurer la prononciation et l'intelligibilité sur des phrases de référence validées.
- Ne pas basculer vers une voix de secours étrangère en silence.
- Arrêter immédiatement la lecture lorsque l'utilisateur interrompt.
- Reprendre l'écoute uniquement après la fin de la réponse vocale.

## Critères de validation avant remplacement

- 20 échantillons soninké réels minimum, plusieurs locuteurs si possible.
- Mesure des erreurs de transcription et correction des confusions récurrentes.
- Aucun cas de réponse en langue étrangère sur les tests soninké.
- Réponses vocales concises et naturelles.
- Voix de référence compréhensible et stable sur mobile, sans fallback silencieux.
- Tests manuels Android et iPhone.
- Routes, secrets et limites de débit vérifiés côté serveur.

## Règle de déploiement

La V2 reste isolée sur la branche de prévisualisation. Les secrets restent dans Cloudflare. Ne jamais copier une clé dans le dépôt GitHub. Ne jamais remplacer le Worker actif ni le site public tant que les critères de validation ne sont pas atteints.


## Avancement technique — 19 décembre 2026

### Ce qui existe déjà et reste conservé
- Corpus écrit de 507 entrées dans `xa-ia/corpus.json`.
- Lexique comparatif de variantes avec provenance dans `xa-ia/dialect-lexicon.json`.
- Moteur local de dictionnaire dans `xa-ia/engine.js`.
- Protocole de collecte, consentement et validation à deux locuteurs dans `xa-ia/data-collection-guide.md`.
- Worker Cloudflare `xa-ia` avec Sonex STT/TTS et une route alternative Workers AI Whisper.

### Laboratoire vocal
La page `voice-lab.html` envoie le même fichier aux deux routes serveur :
- `POST /transcribe` — Sonex Valmiki.
- `POST /transcribe/whisper` — Whisper Large V3 Turbo.

Elle permet de comparer les sorties, de mesurer WER/CER uniquement lorsque la référence couvre la totalité de l'audio, de corriger la transcription et d'exporter localement un exemple JSONL. Les fichiers audio sélectionnés sont transmis aux fournisseurs pour traitement (Sonex et/ou Cloudflare) ; le laboratoire ne les conserve pas dans son propre stockage. La conversation vocale utilise maintenant Sonex en premier, puis tente automatiquement Whisper si Sonex échoue ou répond dans une écriture non latine. Dans le chat, une phrase soninké nouvelle n'est plus effacée : elle est affichée comme proposition non validée et n'entre pas dans le vocabulaire confirmé. Le test TTS appelle `POST /speech` et lit la réponse audio.

**Accès au laboratoire :** `/xa-ia-v2/voice-lab.html` sur la prévisualisation.

### Voix de sortie
Sonex documente le Soninké parmi les langues de synthèse et recommande la détection automatique. La voix candidate « Mamadou » mentionnée lors des recherches précédentes n'est pas encore confirmée par la liste de voix du compte actif. La présence des secrets `SONEX_API_KEY` et `SONEX_VOICE_ID` dans le Worker ne prouve pas à elle seule que l'identifiant configuré pointe sur Mamadou ni que la prononciation est satisfaisante. Le laboratoire teste donc l'identifiant réellement configuré et refuse tout fallback silencieux. Pour un accent local plus fidèle, Sonex indique qu'une voix native peut être clonée à partir d'au moins 10 secondes d'audio propre, avec le consentement explicite du locuteur.

### Apprentissage local
Le dossier `soninke-asr-space/training/` contient :
- préparation locale de fichiers audio en WAV mono 16 kHz ;
- contrôle obligatoire du consentement et séparation train/validation/test par locuteur ;
- script d'affinage du modèle `basaltedr/wav2vec2-soninke` ;
- manifeste CSV d'exemple, outil de transcription locale sur CPU/GPU et règles pour garder les audios/modèles hors de Git.
- contrôle obligatoire `coverage=full` : les transcriptions partielles ou dont la couverture est inconnue sont exclues de l'entraînement acoustique.

Le fine-tuning n'a pas encore été lancé : un manifeste constitué de données consenties et suffisamment nombreuses est nécessaire. L'échantillon de 30,5 secondes est un premier cas d'évaluation, pas un corpus d'entraînement suffisant.

### Méthode d'apprentissage retenue
Une boucle d'apprentissage humain-dans-la-boucle : modèle de reconnaissance → correction par locuteur → conservation de l'audio et de la référence avec consentement → entraînement → test sur des locuteurs jamais vus. Les variantes dialectales sont stockées séparément et ne sont pas normalisées au point d'effacer leur prononciation.

La reconnaissance (audio vers texte), la compréhension (texte vers réponse) et la synthèse (texte vers audio) sont trois capacités distinctes ; elles auront chacune leurs propres tests. Aucun moteur ne sera déclaré bon sur la seule base d'une phrase ou d'une sortie plausible.

### Garde-fous de déploiement
La branche de prévisualisation reste isolée. Ne remplace pas le Worker ou le site public avant d'avoir comparé plusieurs voix et plusieurs locuteurs, contrôlé les réponses soninké et vérifié les coûts fournisseur.


La documentation Sonex consultée le 19 décembre 2026 liste explicitement le Soninké parmi les langues prises en charge en synthèse. Le laboratoire teste la voix réellement configurée ; pour un accent local plus fidèle, le clonage d'une voix propre d'au moins 10 secondes est une option distincte qui exige le consentement explicite du locuteur.
