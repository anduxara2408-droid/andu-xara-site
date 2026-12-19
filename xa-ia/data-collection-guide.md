# XA IA — protocole de collecte du soninké parlé

## But
Construire une base commune qui comprend les parlers soninké de Mauritanie, du Mali et du Sénégal, sans réduire les variantes à des frontières nationales. Les données doivent pouvoir être rattachées à une localité et à un groupe dialectal lorsqu'ils sont connus.

## Ce que nous collectons
- Mots isolés avec leur sens précis.
- Phrases naturelles et dialogues courts.
- Prononciations audio originales.
- Variantes grammaticales et morphologiques (pluriels, pronoms, conjugaison).
- Reformulations et expressions idiomatiques.
- Traductions françaises relues par un locuteur compétent.

## Fiche obligatoire pour chaque contribution
1. Forme soninké exacte, sans correction automatique.
2. Traduction française et contexte d'emploi.
3. Localité d'apprentissage ou de pratique (village/ville), si la personne souhaite la préciser.
4. Groupe dialectal seulement s'il est connu; ne pas le déduire du pays.
5. Âge approximatif facultatif; identité réelle non nécessaire.
6. Audio facultatif, enregistré dans un environnement calme.
7. Consentement explicite pour l'utilisation de la voix et des données dans le corpus XA IA.

## Qualité et validation
- Une contribution isolée reste « provisoire ».
- Une forme devient « validée par locuteurs » après vérification indépendante par au moins deux locuteurs compétents, idéalement de la même localité.
- En cas de désaccord, conserver les deux formes avec leurs contextes; ne pas voter pour effacer une variante.
- Un linguiste ou un référent linguistique peut annoter la phonologie, la morphologie et l'orthographe.
- Garder séparés le texte prononcé, la transcription normalisée et les variantes orthographiques.
- Ne jamais inventer une prononciation ou attribuer une forme à une région sans preuve.
- Ne pas confondre le soninké avec le bambara, le pulaar, le wolof ou le hassaniya.

## Enregistrement audio
- Une phrase par fichier, précédée d'un identifiant non nominatif.
- Format conseillé : WAV mono, 16 kHz ou 44,1 kHz, sans musique ni effets.
- Le locuteur parle naturellement, sans lire une transcription si l'objectif est de capturer la parole spontanée.
- Enregistrer une seconde lecture lente seulement si le locuteur l'accepte.
- Ne pas publier de voix, nom, numéro ou autre donnée personnelle sans consentement spécifique.
- Le retrait d'une contribution doit être possible sur demande.

## Priorités de collecte
1. Salutations, présentation, famille, vie quotidienne.
2. Questions-réponses courantes et dialogues.
3. Pronoms, négation, temps/aspect, pluriels et accords.
4. Nombres, lieux, nourriture, santé, école, commerce et déplacements.
5. Expressions idiomatiques, proverbes et récits courts avec contexte.
6. Variantes lexicales et phonétiques relevées dans plusieurs localités.

## Format machine
Utiliser `xa-ia/dialect-lexicon.json` pour les formes comparées et ses champs de provenance. Les fichiers audio doivent être référencés par identifiant de ressource, jamais par nom civil du locuteur. Toute donnée nouvelle reste « provisional » jusqu'à validation.
