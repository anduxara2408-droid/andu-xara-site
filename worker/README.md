# Relier XA IA à son serveur

Le serveur apporte à XA IA : une génération conversationnelle assistée par modèle, un accès au corpus documentaire soninké, la recherche sur le web, la recherche approfondie, la lecture d'image et la réception des mots proposés par la communauté. Il ne garantit pas encore une maîtrise native du soninké ; les phrases nouvellement composées restent à valider par des locuteurs.
Sans lui, XA IA répond seulement avec sa base locale (dictionnaire, thèmes, quiz).

Tout se fait depuis le navigateur, sans terminal.

## 1. Serveur déjà créé et déployé

Le Worker dédié `xa-ia` est créé dans le compte Cloudflare connecté et déployé à l'adresse `https://xa-ia.anduxara2408.workers.dev`. Le fichier `xa-ia/config.js` de la branche `refonte-luxe-andu-xara` pointe déjà vers cette adresse. Le Worker SoniMusic reste séparé et n'a pas été modifié.

## 2. Ajouter les clés (Settings, Variables and secrets)

- `ANTHROPIC_API_KEY` (secret) : clé créée sur console.anthropic.com. Meilleure qualité, avec recherche web et lecture d'image.
- `GROQ_API_KEY` (secret, solution de secours) : utilisée seulement si `ANTHROPIC_API_KEY` est absente. Texte seulement.
- `ADMIN_TOKEN` (secret) : un mot de passe long de ton choix, pour la page `xa-ia-admin.html`.

Ne mets jamais une clé dans le code ni dans GitHub.


## 4. Activer la reconnaissance et la synthèse vocales soninké

Le Worker comporte maintenant deux routes vocales :
- `POST /transcribe` : audio vers texte (Sonex Labs Valmiki).
- `POST /speech` : texte vers audio (Sonex Labs Pāṇini).

Dans les secrets du Worker, ajouter :
- `SONEX_API_KEY` : clé API Sonex Labs (à créer dans Configurations → Developer → API Keys).
- `SONEX_VOICE_ID` : identifiant d'une voix testée et validée par des locuteurs soninkés.

La clé API reste côté serveur. Ne jamais la mettre dans `config.js`, le HTML, le JavaScript client ou GitHub.

Le micro Soninké de la page de discussion enregistre localement puis envoie le fichier au Worker pour transcription. Le bouton « Écouter la réponse » appelle la route de synthèse. Le endpoint de santé indique `transcription: true` et `speech: true` lorsque les secrets sont présents.

**Important :** les capacités multilingues annoncées par Sonex ne prouvent pas que le soninké est correctement reconnu ou prononcé. Avant de choisir une voix, il faut l'essayer avec des locuteurs natifs de Mauritanie, du Mali et du Sénégal. Le Worker bloque le repli silencieux sur une voix par défaut si le fournisseur signale un remplacement (`X-Voice-Fallback: true`). Ne déploie pas ces routes en production avant d'avoir vérifié la voix et fixé un budget : les requêtes peuvent être facturées.

Références : https://docs.sonexlabs.com/quickstart et https://docs.sonexlabs.com/scalar-raw

## 3. Stockage des mots proposés

Le namespace KV `XA-IA-Contributions` a été créé dans le compte Cloudflare et lié au Worker avec le nom de variable `XA_KV`. Les propositions communautaires peuvent ainsi être conservées. Ajoute aussi `ADMIN_TOKEN` avant d'utiliser la page d'administration.

## 4. Dernière configuration nécessaire pour le test complet

Le Worker est déployé, mais ses secrets de modèle et de voix ne sont pas encore présents. Tant que `ANTHROPIC_API_KEY` ou `GROQ_API_KEY` n'est pas ajouté, le chat distant ne peut pas générer de réponse. Tant que `SONEX_API_KEY` et `SONEX_VOICE_ID` ne sont pas ajoutés, la transcription et la synthèse audio restent désactivées. Ne colle jamais ces secrets dans GitHub ou dans le chat.

- Ouvre l'adresse du worker dans le navigateur : tu dois voir `{"ok":true,"service":"xa-ia", ...}`.
- Sur le site, la page Assistant répond en soninké, le menu « + » permet la recherche web, la recherche approfondie et l'import d'image.
- Propose un mot sur la page Soutenir, puis ouvre `xa-ia-admin.html`, entre ton `ADMIN_TOKEN` et valide-le. XA IA l'utilise tout de suite.

## Coûts et protection

- Chaque réponse est facturée par Anthropic selon le modèle ; la recherche web coûte en plus. Fixe un plafond de dépense dans ta console.
- Le serveur limite chaque visiteur à 40 messages par 10 minutes et à 6 propositions de mots par 10 minutes.
- Pour réduire le coût de la recherche approfondie : variable `MODEL_DEEP` = `claude-sonnet-5-5`.

## Mettre à jour la base de soninké du serveur

La base vérifiée est copiée dans `xa-ia-worker.js`. Après tout changement de `xa-ia/corpus.json`, relance `python3 worker/build.py`, puis recolle le nouveau fichier dans Cloudflare.


## Qualité linguistique écrite — priorité actuelle

Le corpus de 507 entrées est documentaire : ses sources sont identifiées, mais les entrées ne sont pas toutes validées individuellement par un locuteur natif. Le Worker l'indique explicitement au modèle au lieu de le présenter comme une liste entièrement confirmée.

Le chat distingue désormais :
- les phrases exactes retrouvées dans le corpus documentaire ;
- les mots issus du lexique ;
- les phrases nouvelles composées par le modèle.

Une phrase nouvelle n'est jamais certifiée par le simple fait que ses mots existent dans le dictionnaire. Son naturel et sa grammaire restent à confirmer. Le cadre de validation et le schéma du futur corpus de phrases sont dans `xa-ia-v2/soninke-data/` et `xa-ia-v2/soninke-quality-roadmap.md`.

La voix est temporairement désactivée dans l'interface publique et annoncée « bientôt disponible » jusqu'à la validation linguistique.
