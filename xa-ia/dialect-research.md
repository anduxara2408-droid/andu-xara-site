# XA IA — repères de recherche sur les variantes du soninké

## Décision de conception
XA IA utilise une base commune pour les usages rencontrés en Mauritanie, au Mali et au Sénégal. Les frontières nationales ne sont pas des étiquettes dialectales : les zones linguistiques traversent les frontières. L'architecture distingue au minimum les grands ensembles de l'Ouest et de l'Est, puis les localités documentées.

## Repères documentés
- Gérard Galtier (2013) décrit des variantes de l'Ouest et de l'Est. Le Gadyaga est parlé au Mali et au Sénégal; le Guidimakha au Mali et en Mauritanie; le Khanyaga est un parler de l'Est au Mali.
- Le parler de Kaédi (Mauritanie) est classé dans l'ensemble oriental malgré sa situation géographique occidentale. Galtier décrit un système de pluriel propre à Kaédi, combinant des traits observés ailleurs.
- Les contrastes décrits comprennent notamment les correspondances f/h et certaines alternances p/f/h, les réalisations x/q et les systèmes de pluriel (-u/-o/-ni selon les parlers).
- Galtier explique que [x] et [q] peuvent être deux réalisations phonétiques d'un même phonème. XA IA doit donc pouvoir rapprocher les formes pour la recherche, tout en conservant la graphie réellement fournie par le locuteur.
- Les notations ñ/ɲ et ŋ varient aussi selon les alphabets officiels et les usages de transcription. Ne pas traiter automatiquement une différence graphique comme une différence dialectale.
- Les travaux de Denis Creissels sur le Kingi et Kaédi rappellent l'importance de la phonologie et du ton; une transcription latine simplifiée peut perdre de l'information.
- La thèse de Darya Ogorodnikova (2023) et les travaux sur les manuscrits Ajami fournissent un contexte complémentaire, mais le registre écrit historique ne doit pas être confondu avec la parole contemporaine.

## Conséquences pour les données
1. Ne jamais inférer la variante à partir du seul pays.
2. Annoter la localité précise et le groupe dialectal seulement lorsqu'ils sont documentés.
3. Garder les variantes comme des entrées liées, sans écraser la forme originale.
4. Séparer variantes phonétiques, morphologiques, lexicales et simples variantes orthographiques.
5. Garder une transcription fidèle à l'audio et, si utile, une forme de recherche normalisée dans un champ distinct.
6. Demander une validation à des locuteurs compétents avant de publier une forme comme vérifiée.
7. Lorsqu'une forme est commune à plusieurs parlers, ne pas lui attribuer une région exclusive.

## Fichiers de travail
- `xa-ia/dialect-lexicon.json` : premier lexique comparatif sourcé, avec huit entrées comparatives et un modèle de contribution. Il s'agit d'un point de départ, pas d'une couverture complète des variantes.
- `xa-ia/data-collection-guide.md` : protocole de collecte, de validation et de consentement pour les locuteurs.
- `xa-ia/corpus.json` : corpus général existant. Ses 507 entrées ne sont pas automatiquement régionales; elles ne doivent pas être réétiquetées sans preuve.

## Sources
- Gérard Galtier (2013), « Les nouveaux sites Internet de la communauté soninké et la standardisation de la langue », *Mandenkan* 50, p. 39–60, DOI : https://doi.org/10.4000/mandenkan.231
- Denis Creissels (2016), « Phonologie segmentale et tonale du soninké (parler du Kingi) », *Mandenkan* 55 : https://llacan.cnrs.fr/PDF/Mandenkan55/55creissels.pdf
- Denis Creissels & Anna Marie Diagne (2013), « Transitivity in Bakel Soninke », *Mandenkan* 50.
- Djibril Dramé (2019), « Soninke of the Islamic Manuscripts: A comparative overview of a written register and modern (spoken) Soninke » : https://zenodo.org/records/2566859
- Darya Ogorodnikova (2023), *Soninke Ajami Manuscripts and Islamic Education* : https://ediss.sub.uni-hamburg.de/bitstream/ediss/10159/1/Ogorodnikova_thesis_March2023.pdf

## Limite actuelle
Le lexique comparatif contient huit entrées tirées d'une publication linguistique. Le corpus général compte 507 entrées, mais elles ne disposent pas toutes de métadonnées régionales individuelles. Aucun modèle de reconnaissance automatique des accents ou de la parole n'a encore été entraîné ou validé sur ces trois espaces. La méthode documentaire est en place; la couverture et la reconnaissance doivent encore être construites et testées avec des locuteurs.
