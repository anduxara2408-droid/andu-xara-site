# Préparation de l'intégration R-Pay — Andu-Xara

## État actuel vérifié le 19 décembre 2026

- Le site de prévisualisation de la refonte est un site statique Render : `andu-xara-refonte-preview`, branche `refonte-luxe-andu-xara`.
- Le panier de cette refonte est `panier.html`. Il collecte le nom, l'adresse et le téléphone, puis ouvre encore WhatsApp. Ce n'est pas un paiement en ligne.
- Le module historique `js/modules/payment.js` contient un ancien numéro Bankily codé en dur et construit un message WhatsApp. Il ne communique pas avec une passerelle de paiement.
- Le fichier `js/firebase.js` initialise Firebase Authentication et Cloud Firestore pour le projet `andu-xara-promo-codes-ff69e`. Le module historique enregistre certaines commandes dans Firestore.
- Le projet Neon visible dans l'espace connecté est nommé `sonimusic` : il ne doit pas être utilisé pour les données d'Andu-Xara.
- Aucun serveur backend propre à la prévisualisation Andu-Xara n'a été identifié. Une clé R-Pay ne doit jamais être placée dans le JavaScript public du site.

## Capacités annoncées publiquement par Richatt Pay

La page développeurs R-Pay indique :
- API Invoice : création, consultation et paiement de factures, consultation des frais.
- API Transaction : création et suivi de transactions, solde, réclamations et codes d'erreur.
- API REST avec authentification OAuth 2.0 et jetons JWT.
- Webhooks lors des changements de statut.
- Exemple public de création de transaction : montant, devise MRU, wallet et référence de commande.

La documentation Postman et les spécifications complètes ne sont pas encore disponibles dans le dossier du marchand. Ne pas supposer les URL, noms exacts de champs, signatures webhook ou valeurs de wallets avant réception de leur documentation.

## Architecture cible

1. Le navigateur valide les coordonnées client et transmet le panier au backend.
2. Le backend recalcule les prix depuis le catalogue serveur (ne jamais faire confiance aux montants envoyés par le navigateur).
3. Le backend crée une commande avec un identifiant unique et le statut `pending_payment`.
4. Le backend appelle R-Pay avec la référence de commande et le montant recalculé.
5. Le navigateur redirige le client vers le checkout R-Pay ou affiche les instructions exactes retournées par l'API.
6. Le backend reçoit le webhook R-Pay, vérifie son authenticité selon la documentation officielle, puis vérifie la référence, le montant, la devise et le statut.
7. Le backend met à jour la commande de manière idempotente. Seule une confirmation vérifiée côté serveur peut faire passer la commande à `paid`.
8. La page de retour client interroge le backend ; elle ne peut jamais déclarer elle-même un paiement réussi.

## Sécurité et fiabilité obligatoires

- Garder les secrets API uniquement dans les variables d'environnement du backend Render.
- Ne jamais demander ni stocker le PIN Bankily, les codes SMS ou les identifiants personnels du client.
- Vérifier les webhooks selon la méthode officielle R-Pay (signature, secret, horodatage ou mécanisme fourni).
- Revalider côté serveur le montant, la devise, la référence et le bénéficiaire.
- Prévoir les doublons de webhook, les paiements expirés, échoués, annulés et les remboursements.
- Utiliser une clé d'idempotence ou une référence unique si R-Pay le permet.
- Conserver un journal de transaction sans enregistrer de secrets.
- Tester d'abord en sandbox, puis faire un paiement réel de faible montant après validation.

## Éléments à obtenir de Richatt Pay avant le branchement

- Compte marchand approuvé et identifiant marchand.
- Clé API / identifiants OAuth et procédure de renouvellement des jetons.
- Documentation Postman complète et URL de base de production.
- URL et paramètres de création du checkout ou de transaction.
- Valeurs exactes acceptées pour Bankily, Masrvi, Sedad, BIM Bank, Click, Amanty et cartes.
- Spécification d'authentification et de validation des webhooks.
- URL de retour succès/échec, délais d'expiration, statuts possibles.
- Environnement sandbox, identifiants de test, frais, commissions et délais de reversement.

## Garde-fous de déploiement

- Travailler sur `refonte-luxe-andu-xara` et la prévisualisation uniquement.
- Ne pas déployer sur le domaine de production sans accord explicite.
- Ne pas modifier ni supprimer les commandes existantes.
- Ne pas afficher un paiement comme réglé sur la seule base d'une redirection navigateur.
- Ne pas remplacer la solution de secours actuelle tant que le parcours R-Pay n'a pas été testé de bout en bout et validé.
