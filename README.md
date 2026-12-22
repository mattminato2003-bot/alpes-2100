# Alpes 2100 — Atlas du changement climatique

Atlas scientifique et géographique interactif du recul de l'enneigement naturel dans les Alpes françaises
(Haute-Savoie 74, Savoie 73, Isère 38, Hautes-Alpes 05, Alpes-de-Haute-Provence 04, Alpes-Maritimes 06),
construit à partir du jeu Copernicus CDS `sis-tourism-snow-indicators`.

Projet tutoré de master, Université Côte d'Azur.

## Contenu du dépôt

| Dossier | Contenu |
| --- | --- |
| `site/` | Le site publié (HTML, CSS, JS, MapLibre GL JS en local, données, tuiles) |
| `scripts/` | Chaîne de production : téléchargements, géodonnées, climat, imagerie Sentinel-2, relief GLO-30, tuiles |
| `data/` | CSV et GeoJSON dérivés (livrables du jeu de données) |
| `docs/` | Exigences, décisions, journal, plan des lots, liste de non-régression, méthode |
| `SOURCES.md` | Sources et licences |

## Versions

- `v3` (branche d'archive `v3`, à ne jamais modifier ; étiquette git locale du même nom) : version MapLibre 5 publiée comme artefact Claude le 11 décembre 2026. Référence de non-régression.
- `v4`, `v5` : étapes intermédiaires, gelées (`site/v4/`, `site/v5/`).
- `v6` : version finale (`site/v6/`), avec l'espace Immersion 3D (`site/immersion/`). L'adresse racine du site redirige vers `v6/` ; l'ancienne page racine (v3) reste accessible à `v3.html`.
- `v7` : nouvelle apparence (`site/v7/`), mêmes données et mêmes calculs que la v6, en ligne à l'adresse `/v7/` pour comparaison ; la v6 reste la page d'accueil.

## Lancer en local

Servir `site/` avec n'importe quel serveur statique, par exemple `python3 -m http.server -d site 8000`,
puis ouvrir http://localhost:8000 (redirige vers la v6). WebGL 2 est nécessaire.

## Règle de rigueur

Les données climatiques sont agrégées par département et par tranche d'altitude de 100 m.
Le relief et l'imagerie, plus fins, ne servent qu'à placer ces tranches sur le terrain :
ils n'apportent aucune précision climatique supplémentaire. Aucune donnée climatique n'est affichée hors des 6 départements.
