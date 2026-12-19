# Déployer le moteur soninké XA·IA

Le code du test est dans ce dossier : `app.py`, `requirements.txt` et `README.md`.

## Pourquoi Hugging Face ZeroGPU ?

Le modèle fait environ 1,26 Go. Le service gratuit Render (512 Mo) ne peut pas le charger. Un service Render assez dimensionné coûterait cher en continu. Hugging Face ZeroGPU permet de demander le GPU uniquement pendant la transcription, avec un quota gratuit quotidien limité.

## Créer le Space

1. Ouvre https://huggingface.co/new-space et connecte-toi.
2. Nom : `xa-ia-soninke-asr`.
3. SDK : **Gradio**.
4. Visibilité : **Private** pour les premiers tests.
5. Crée le Space, puis ouvre **Settings → Hardware** et sélectionne **ZeroGPU**.
6. Dans l'onglet Files du Space, ajoute les trois fichiers de ce dossier en conservant leurs noms : `app.py`, `requirements.txt`, `README.md`.
7. Attends la construction et le téléchargement du modèle (1,26 Go). Le premier démarrage peut prendre du temps.

Les comptes personnels gratuits éligibles doivent notamment avoir une adresse vérifiée et avoir plus de 30 jours. Ils peuvent héberger jusqu'à deux Spaces ZeroGPU, avec un quota GPU quotidien limité (5 minutes annoncées pour un compte gratuit). Si ZeroGPU n'apparaît pas dans les options du compte, ne sélectionne pas de matériel payant.

## Après le démarrage

Envoie l'URL du Space privé. On pourra ensuite relier ce moteur au laboratoire privé XA·IA V2 par le Worker, sans exposer de clé secrète dans le navigateur.

## Limites

Le WER de 18,29 % affiché sur la fiche du modèle est une mesure auto-déclarée sur son propre jeu d'évaluation, pas une garantie pour les accents, microphones et variantes régionales de notre communauté. Il faudra tester plusieurs locuteurs avant de décider si ce moteur peut devenir le moteur vocal principal.
