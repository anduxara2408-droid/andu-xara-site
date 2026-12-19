# XA IA — configuration des services vocaux

## Architecture ajoutée
- `POST /transcribe` reçoit un fichier audio (jusqu'à 10 Mo), le transmet côté serveur à Sonex Labs Valmiki et renvoie uniquement la transcription et les métadonnées non sensibles.
- `POST /speech` reçoit du texte, appelle Sonex Labs Pāṇini et renvoie un flux audio Opus.
- La clé Sonex n'est jamais envoyée au navigateur.
- Les appels vocaux sont limités à 8 requêtes par minute et par adresse IP au niveau du Worker.
- La réponse TTS est refusée si Sonex indique que la voix demandée a été remplacée par une voix par défaut (`X-Voice-Fallback: true`).

## Secrets Cloudflare à configurer
Dans les paramètres du Worker XA IA, ajouter :
- `SONEX_API_KEY` : secret Sonex Labs (clé de workspace).
- `SONEX_VOICE_ID` : identifiant de la voix testée et approuvée pour le soninké.

Ne jamais committer la clé, l'ajouter dans le HTML, dans le JavaScript du navigateur ou la transmettre dans une conversation.

## Activation et validation
1. Créer une clé API dans Sonex Labs et la stocker comme secret Cloudflare.
2. Consulter `GET https://api.sonexlabs.com/v1/voices` depuis un environnement serveur protégé pour inventorier les voix disponibles.
3. Ne sélectionner une voix qu'après essai avec des locuteurs natifs du soninké des trois espaces. Vérifier prononciation, tons, longueur vocalique, consonnes, débit et intelligibilité.
4. Configurer son identifiant dans `SONEX_VOICE_ID`.
5. Déployer le Worker XA IA dédié, jamais le Worker SoniMusic.
6. Tester les endpoints avec des phrases de contrôle et des enregistrements consentis. Vérifier que le champ `speech` du endpoint de santé passe à `true`.

## Limites connues
- Les annonces « 100+ langues » du fournisseur ne garantissent pas une bonne reconnaissance du soninké ni une bonne synthèse dans cette langue.
- L'auto-détection ne remplace pas une validation des variantes de Mauritanie, du Mali et du Sénégal.
- Aucune voix Sonex ne doit être qualifiée de voix soninké native tant que des locuteurs compétents ne l'ont pas validée.
- Aucun test réel d'API n'a été exécuté ici : la clé et l'identifiant de voix ne sont pas configurés.
- Les appels peuvent être facturés. Ne pas activer les appels réels avant validation du compte et du budget.

## Références techniques
- Sonex Labs Quickstart : https://docs.sonexlabs.com/quickstart
- API Reference : https://docs.sonexlabs.com/scalar-raw
