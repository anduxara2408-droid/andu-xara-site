# Déploiement des règles Firestore — Andu-Xara

Projet Firebase : andu-xara-promo-codes-ff69e

## Important
Ces règles sont volontairement restrictives. Elles protègent les profils et paniers par UID, empêchent les clients de modifier leurs récompenses et réservent la lecture globale / modification des commandes à un administrateur Firebase Auth doté du custom claim `admin: true`.

**Ne pas déployer avant d'avoir vérifié les données existantes et préparé le compte administrateur.** Le dépôt GitHub Pages ne déploie pas les règles Firestore. Leur publication exige Firebase CLI authentifié sur le bon projet.

## Déploiement contrôlé
1. Installer Firebase CLI et s'authentifier avec un compte propriétaire du projet.
2. Vérifier le projet sélectionné : `firebase projects:list`.
3. Sauvegarder les règles actuellement publiées depuis la console Firebase.
4. Vérifier que les profils existants respectent les champs autorisés.
5. Attribuer le custom claim admin côté serveur avec Firebase Admin SDK (jamais depuis le navigateur).
6. Tester en environnement de préproduction les cas client A, client B, invité et administrateur.
7. Déployer uniquement les règles : `firebase deploy --only firestore:rules --project andu-xara-promo-codes-ff69e`.

Les commandes de déploiement ne sont pas exécutées depuis GitHub Pages.
