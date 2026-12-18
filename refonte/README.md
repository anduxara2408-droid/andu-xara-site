# Refonte Andu-Xara — version de travail

Cette version est isolée dans le dossier `refonte/` et la branche `refonte-luxe-andu-xara`. Elle ne remplace pas le site publié.

## Direction
- Univers éditorial premium : noir, crème, or discret.
- Typographies Playfair Display et DM Sans.
- Mise en page mobile-first.
- Positionnement : mode, culture, identité, ouvert à tous.
- Date de fondation affichée : 18 octobre 2020.

## Catalogue centralisé
Les cinq références conservées sont définies une seule fois dans `app.js` :
- Azawad Bleu — 600 MRU
- Sahel Beige — 600 MRU
- Tagant Gris — 600 MRU
- Tichitt Noir — 600 MRU
- Ouadane Noir — 400 MRU

Tailles affichées : S, M, L, XL (stocks non vérifiés).

## Structure
- `index.html` : accueil, présentation, collection, identité, culture et contact.
- `styles.css` : identité visuelle responsive.
- `app.js` : catalogue, filtres, aperçu produit et panier local.
- `compte.html` + `account.js` : connexion, création de compte et déconnexion via Firebase Authentication; profil client lu/écrit dans la collection Firestore `users`.
- `commandes.html` + `orders.js` : historique des commandes filtré par l'identifiant Firebase du client connecté.
- `administration.html` : espace de gestion préparé, sans accès aux données ni actions tant que les droits admin côté serveur et règles Firestore ne sont pas validés.

Les images réutilisent les ressources déjà présentes dans `../images/`. Les pages et systèmes existants (authentification Firebase, commandes, paiement, XA-IA, contenus culturels) ne sont pas supprimés ni migrés par cette première maquette.

## Points à intégrer avant publication
1. Relier le panier au flux de commande existant et tester le parcours complet.
2. Vérifier les photos et les stocks réels.
3. Confirmer les coordonnées de contact et les méthodes de paiement.
4. Refaire les pages boutique, produit, administration et FAQ dans la même identité; la première page de compte est maintenant créée.
5. Auditer les anciennes routes et retirer du nouveau menu les références concerts/billetterie sans effacer les archives ou les commandes.
6. Vérifier les règles Firestore avant d'ouvrir l'espace client; auditer le format des documents `commandes` avant d'afficher l'historique.
7. Les anciennes commandes sans champ `userId` ne peuvent pas être attribuées automatiquement à un client; ne pas les exposer ni les modifier sans rapprochement fiable.
8. Tester accessibilité, sécurité, mobile et Firebase avant bascule de domaine.

Pour prévisualiser sans toucher au site en production, ouvrir `refonte/index.html` sur un serveur statique local depuis le dépôt.