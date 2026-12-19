# XA·IA V2 — reconstruction indépendante

Cette version est construite à côté de XA·IA actuelle. Aucun fichier de production n'est remplacé avant validation.

## Objectif produit

XA·IA doit être une interlocutrice soninké naturelle, pas un dictionnaire qui récite des paragraphes. Elle doit :
- comprendre les phrases orales soninké et reconnaître les variantes de prononciation ;
- répondre dans la langue choisie, sans traductions ni changement spontané de langue ;
- parler avec la voix Sonex Mamadou pendant la phase de validation ;
- laisser l'utilisateur interrompre la lecture et reprendre la parole ;
- garder le texte de transcription invisible dans l'interface normale ;
- produire des réponses vocales courtes, en général une ou deux phrases, sans titres, listes ni longs blocs ;
- demander de répéter lorsqu'elle n'a pas réellement compris, plutôt que d'inventer.

## Diagnostic de l'ancienne architecture

Le client enregistre un Blob avec MediaRecorder, l'envoie à `POST /transcribe`, reçoit `data.text`, puis envoie directement ce texte à `/chat`. Aucun contrôle indépendant ne confirme que la transcription est du soninké avant la génération de réponse. Le prompt demande au modèle de repérer certaines erreurs, mais ce contrôle est probabiliste et arrive après la reconnaissance.

Le service de transcription Sonex appelé par le Worker est `/v1/transcribe` sans paramètre de langue dans l'intégration actuelle. Il ne faut donc pas prétendre que le soninké est forcé côté fournisseur. Le service TTS actuel envoie aussi `language: auto`. Ces choix doivent être testés et documentés, pas masqués.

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
- Garder Mamadou comme voix de référence pendant les tests.
- Mesurer la prononciation et l'intelligibilité sur des phrases de référence validées.
- Ne pas basculer vers une voix de secours étrangère en silence.
- Arrêter immédiatement la lecture lorsque l'utilisateur interrompt.
- Reprendre l'écoute uniquement après la fin de la réponse vocale.

## Critères de validation avant remplacement

- 20 échantillons soninké réels minimum, plusieurs locuteurs si possible.
- Mesure des erreurs de transcription et correction des confusions récurrentes.
- Aucun cas de réponse en langue étrangère sur les tests soninké.
- Réponses vocales concises et naturelles.
- Voix Mamadou compréhensible et stable sur mobile.
- Tests manuels Android et iPhone.
- Routes, secrets et limites de débit vérifiés côté serveur.

## Règle de déploiement

La V2 reste isolée sur la branche de prévisualisation. Les secrets restent dans Cloudflare. Ne jamais copier une clé dans le dépôt GitHub. Ne jamais remplacer le Worker actif ni le site public tant que les critères de validation ne sont pas atteints.
