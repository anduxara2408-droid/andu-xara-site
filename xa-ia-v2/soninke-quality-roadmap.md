# XA·IA — programme de maîtrise écrite et de compréhension du soninké

## Décision produit

La priorité actuelle est le texte : comprendre les messages soninkés, répondre en soninké idiomatique, traduire dans les deux sens et enseigner sans diffuser de formes inventées. La voix est temporairement désactivée dans l'interface et annoncée « bientôt disponible ».

L'objectif est une qualité proche d'un locuteur natif sur un périmètre mesuré, pas une promesse marketing de « 98 % » sans protocole reproductible. Le niveau sera publié seulement après une évaluation indépendante par des locuteurs.

## Ce que nous prenons de FulanIA

FulanIA présente un écosystème plutôt qu'une simple fenêtre de chat :
1. assistant conversationnel ;
2. dictionnaire multilingue avec expressions et proverbes ;
3. apprentissage progressif et exercices ;
4. comparaison de variantes dialectales ;
5. bibliothèque culturelle.

XA·IA adoptera cette logique, en commençant par le moteur linguistique écrit. Les fonctions vocales ne seront réactivées qu'après validation.

## Architecture linguistique cible

### 1. Corpus traçable
Chaque exemple devra porter :
- la phrase soninkée exacte, sans normalisation destructive ;
- son sens naturel en français et, si utile, une traduction littérale ;
- la source et la licence ;
- la variante, la localité et le locuteur, lorsqu'ils sont connus ;
- le statut : source documentaire, proposition, revue par un locuteur, validée par plusieurs locuteurs ;
- le phénomène grammatical illustré ;
- le consentement et les conditions de réutilisation pour les contributions privées.

Une entrée de dictionnaire ne vaut pas validation d'une phrase complète. Une phrase générée par un modèle ne devient jamais une référence automatiquement.

### 2. Analyse et compréhension
Pour chaque message soninké, l'analyse doit considérer le contexte, les pronoms, l'ordre des constituants, les particules, les marqueurs de temps/aspect, la négation, les questions, les objets et les variantes orthographiques. Les éléments non analysés doivent rester explicitement inconnus ; le moteur ne doit pas les remplacer par une traduction devinée.

### 3. Génération contrôlée
Ordre de priorité :
1. retrouver une phrase complète validée ;
2. appliquer une construction grammaticale confirmée à des formes compatibles ;
3. sinon demander une précision courte ou expliquer que la formulation n'est pas encore garantie.

Ne jamais fabriquer une phrase en traduisant mot à mot le français. Ne jamais étendre automatiquement une règle de pluriel, conjugaison, possession ou négation à des mots qui n'ont pas été validés dans cette construction.

### 4. Variantes
Ne pas confondre pays et dialectes. Conserver les formes de Mauritanie, du Mali, du Sénégal et de la diaspora avec leurs localités et leurs sources. Ne pas fusionner x/q, ñ/ɲ, ŋ, voyelles longues ou autres différences avant d'avoir établi si elles sont purement graphiques ou linguistiques.

### 5. Évaluation
Construire un jeu de test fermé, jamais utilisé dans les exemples de prompt :
- compréhension de phrases spontanées ;
- traduction soninké → français et français → soninké ;
- questions, négations, temps/aspects, possession et phrases complexes ;
- variantes et localités ;
- conversations de plusieurs tours.

Mesures : exactitude du sens, adéquation grammaticale, naturel jugé par des locuteurs, conservation de la variante, taux d'invention et taux d'abstention justifiée. Publier les résultats par tâche et par variante ; ne pas réduire toute la langue à un seul pourcentage.

## État de départ de XA·IA

Le corpus actuel du site contient 507 entrées issues de sources documentaires, dont des mots et des phrases. Il constitue une base de référence, pas une preuve de maîtrise native. Les propositions inconnues sont conservées comme candidates et ne sont pas promues automatiquement.

Le générateur de données d'instruction garde les paires soninké/français liées dans une même partition. La séparation par groupes lexicaux est maintenant effectivement utilisée. Cette base lexicale ne remplace pas un corpus de dialogues spontanés validés.

## Référence technique externe étudiée

Le dépôt public [snk_engine](https://github.com/oscarmedra/snk_engine) décrit une méthode utile : grammaire exécutable, conjugaison pilotée par des données, corpus parallèle et tests de chaque forme. Son auteur, noah-medra, précise que ses données décrivent la variété d'un locuteur de référence, et non toutes les variétés soninkées.

Ses licences annoncées sont MIT pour le code et CC BY 4.0 pour les données et le corpus. XA·IA ne copie pas ces données dans son corpus propre à cette étape. Toute réutilisation future devra respecter les licences, créditer l'auteur et isoler explicitement cette variété jusqu'à validation de sa compatibilité avec les usages visés par Andu-Xara.

## Conditions avant de déclarer XA·IA « native »

- Des locuteurs compétents valident les phrases et les analyses, pas seulement les mots.
- Les variétés visées sont identifiées et conservées.
- Les tests de compréhension et de génération sont indépendants des données d'apprentissage.
- Les erreurs et les incertitudes sont visibles et corrigibles.
- Aucun score public n'est annoncé sans protocole, taille d'échantillon, tâche, variante et résultats reproductibles.

## Prochaine séquence technique

1. Remplacer progressivement le simple appui lexical par une analyse morphosyntaxique contrôlée.
2. Ajouter un espace de revue des phrases, avec statut et historique de correction.
3. Construire un jeu de référence de conversations naturelles.
4. Mesurer les performances par type de phrase et variante.
5. Réactiver la voix seulement après validation écrite et orale.
