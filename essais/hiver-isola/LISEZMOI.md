# Essai : rendu hivernal d'Isola 2000

Page 3D autonome (MapLibre), **hors du site en ligne** : ce dossier n'est pas dans `site/`, GitHub Pages ne le publie pas.

- **Observé** : neige, couleurs et ombres du passage Sentinel-2 du 26/01/2021 (10 m), horizon ouest du 24/01/2021.
- **Reconstruit** : sous 10 m, détail calculé avec le relief et les photos aériennes IGN, sous le même soleil (azimut 160°, hauteur 25°). La moyenne à 10 m reste celle du satellite, puis le modelé des versants est accentué pour le rendu. L'image n'est donc pas une mesure.
- **Périodes** (1986-2005, 2050, 2100) : l'image enneigée est posée sur un sol sans neige (Sentinel-2 du 26/09/2023) là où la durée C3S des Alpes-Maritimes, lissée (`18_hiver_isola_climat.py`), approche ou dépasse 100 jours par an ; décalage par versant de `exposition.json`. Illustration, pas prévision locale.
- **Côté italien** : relief et photo moins fins (pas de BD ORTHO), rendu plus doux.

Refaire les tuiles (non versionnées, environ 200 Mo) : `scripts/15_hiver_isola_sources.py`, `15_hiver_isola.py relief 15|14|13|12|11`,
`15_hiver_isola.py images 15` puis 14 … 7, `15_hiver_isola.py nu 15` puis 14 … 8, `16_hiver_isola_relief.py`, puis `17_hiver_isola_planches.py` ; `/tmp/w/planches` est à placer sous le nom `t/` à côté
de `index.html` avec le contenu de `site/prototype/lib/maplibre-gl-6.22.0/` dans `lib/` (fichiers `.mjs` renommés en `.js`).
