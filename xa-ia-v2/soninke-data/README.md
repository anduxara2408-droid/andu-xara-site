# Corpus de phrases soninkées XA·IA

Ce dossier est la base de travail destinée aux phrases complètes, aux dialogues et aux corrections. Il reste séparé du lexique documentaire historique tant que les métadonnées de validation ne sont pas établies.

## Statuts

- `documented` : phrase trouvée dans une source identifiée ; pas de validation native individuelle.
- `candidate` : proposition reçue ou produite pour revue ; jamais utilisée comme phrase correcte.
- `reviewed` : au moins un locuteur natif a approuvé la phrase pour la variante indiquée.
- `validated` : au moins deux locuteurs natifs indépendants ont approuvé la phrase pour une variante précisée.

Un texte généré par XA·IA ne peut jamais s'auto-promouvoir. Une entrée du dictionnaire ne vaut pas approbation d'une phrase.

## Format

Un objet JSON par ligne UTF-8 (JSONL), conforme à `schema.json`. Champs essentiels :
- `son` : phrase exacte, sans correction silencieuse ;
- `fr` : sens naturel français ;
- `source` et `license` : provenance et droit de réutilisation ;
- `dialect` / `locality` : variété et lieu, ou `null` si inconnus ;
- `status` et `reviewers` : historique de validation ;
- `consent.store` et `consent.train` : autorisations distinctes.

Les identifiants de locuteurs doivent être pseudonymes. Ne jamais inscrire de nom civil, téléphone ou donnée personnelle. L'enregistrement audio reste dans un stockage privé séparé, avec consentement spécifique.

## Contrôle

Depuis la racine du dépôt :

```bash
python3 xa-ia-v2/soninke-data/validate_corpus.py   xa-ia-v2/soninke-data/sentences.jsonl
```

Le script refuse notamment :
- les identifiants en double ;
- les chaînes non normalisées en Unicode NFC ;
- les phrases sans source ni licence ;
- le statut `reviewed` sans approbation d'un locuteur natif ;
- le statut `validated` sans deux locuteurs natifs distincts et sans variante précisée ;
- les contributions communautaires sans consentement explicite de stockage et d'entraînement.

L'éligibilité à l'entraînement exige le statut `validated`, `consent.train=true` et une licence explicitement compatible (`CC0`, `CC-BY-3.0`, `CC-BY-4.0`, domaine public, MIT, Apache-2.0 ou `explicit_consent`). Les autres licences sont refusées par le validateur jusqu'à examen. Les jeux de test doivent rester séparés et ne jamais être envoyés au prompt comme exemples.

## Important

Ce schéma n'est pas une preuve que les phrases actuelles sont natives. Il sert à construire progressivement une base auditable, dialectale et validée par des locuteurs.
