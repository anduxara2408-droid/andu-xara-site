# API de commandes Andu-Xara

Worker Cloudflare : `andu-xara-orders-api`  
URL : `https://andu-xara-orders-api.anduxara2408.workers.dev`  
Base D1 : `andu_xara_orders` (juridiction UE).

## Routes
- `GET /api/health` — contrôle de disponibilité.
- `POST /api/orders` — enregistre une commande avant le renvoi vers WhatsApp.
- `POST /api/admin/login` — authentification administrateur.
- `GET /api/admin/orders` — liste protégée des 300 dernières commandes.
- `PATCH /api/admin/orders/:id` — mise à jour du statut.
- `GET /api/admin/catalog`, `POST /api/admin/catalog`, `PATCH /api/admin/catalog/:id` — catalogue et stocks.
- `GET /api/admin/customers` — synthèse des clients regroupés par téléphone.

Le tableau de bord d’administration permet maintenant de créer des produits, modifier leurs prix, descriptions, stocks et statut actif, ainsi que consulter les clients issus des commandes enregistrées. Les ajustements de stock sont historisés dans `stock_movements`.

Les secrets `ADMIN_PASSWORD` et `SESSION_SECRET` sont uniquement stockés dans les variables secrètes du Worker Cloudflare. Ne jamais les ajouter au dépôt.

Les commandes restent « en attente » jusqu'à confirmation humaine sur WhatsApp. Aucun paiement en ligne n'est encaissé par cette API.
