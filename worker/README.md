# Relier XA IA à son serveur

Le serveur apporte à XA IA : les réponses complètes en soninké sur tous les sujets, la recherche sur le web, la recherche approfondie, la lecture d'image et la réception des mots proposés par la communauté.
Sans lui, XA IA répond seulement avec sa base locale (dictionnaire, thèmes, quiz).

Tout se fait depuis le navigateur, sans terminal.

## 1. Créer le serveur sur Cloudflare

1. Va sur dash.cloudflare.com, « Workers & Pages », « Create », « Create Worker ». Nomme-le `xa-ia`, clique « Deploy », puis « Edit code ».
2. Efface tout, colle le contenu de `worker/xa-ia-worker.js`, clique « Deploy ».
3. Note l'adresse du worker (`https://xa-ia.TON-SOUS-DOMAINE.workers.dev`) et écris-la dans `xa-ia/config.js`, à la ligne `XA_IA_ENDPOINT`.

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

Le stockage `xa-ia` existe déjà dans ton compte Cloudflare (créé depuis Claude). Dans le worker : « Settings », « Bindings », « Add », « KV namespace », nom de variable `XA_KV`, namespace `xa-ia`. Enregistre.

## 4. Vérifier

- Ouvre l'adresse du worker dans le navigateur : tu dois voir `{"ok":true,"service":"xa-ia", ...}`.
- Sur le site, la page Assistant répond en soninké, le menu « + » permet la recherche web, la recherche approfondie et l'import d'image.
- Propose un mot sur la page Soutenir, puis ouvre `xa-ia-admin.html`, entre ton `ADMIN_TOKEN` et valide-le. XA IA l'utilise tout de suite.

## Coûts et protection

- Chaque réponse est facturée par Anthropic selon le modèle ; la recherche web coûte en plus. Fixe un plafond de dépense dans ta console.
- Le serveur limite chaque visiteur à 40 messages par 10 minutes et à 6 propositions de mots par 10 minutes.
- Pour réduire le coût de la recherche approfondie : variable `MODEL_DEEP` = `claude-sonnet-5-5`.

## Mettre à jour la base de soninké du serveur

La base vérifiée est copiée dans `xa-ia-worker.js`. Après tout changement de `xa-ia/corpus.json`, relance `python3 worker/build.py`, puis recolle le nouveau fichier dans Cloudflare.
