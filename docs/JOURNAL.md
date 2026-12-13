# Journal des modifications

## 2026-12-13 — Publication en deux tâches
- Le déploiement n° 3 a échoué : la publication a cherché le paquet du site 0,3 s après son envoi et ne l’a pas trouvé. Relancé par workflow_dispatch (n° 4, réussi). Le workflow sépare désormais envoi (build) et publication (deploy), comme le modèle de GitHub.

## 2026-12-13 — Lot 1 (prototype comparatif)
- Ajout de `site/prototype/` : comparateur à 1, 2 ou 4 vues (v3 en ligne, MapLibre 6.22.0 + IGN / swisstopo / Mapterhorn, CesiumJS 1.148.1 avec les mêmes sources, Google 3D Tiles sur clé), 3 territoires × 3 échelles × 3 angles, synchro, mesures exportables en CSV.
- Bibliothèques copiées en local : MapLibre GL JS 6.22.0 (BSD-3), CesiumJS 1.148.1 (Apache 2.0).
- Contours de découpe des orthophotos : `site/prototype/data/pays.json`, produit par `scripts/07_prototype_pays.py`.
- Compte rendu : `docs/LOT1_PROTOTYPE.md`. Aucun fichier de la v3 modifié.

## 2026-12-13 — Lot 0 (sauvegarde et dépôt)
- Création du dépôt : `site/` = copie exacte de la v3 publiée (artefact version 1796990799-86de), `scripts/`, `data/`, `docs/`.
- Étiquette git `v3` sur cet état.
- Ajout du déploiement GitHub Pages (`.github/workflows/pages.yml`) qui publie `site/` tel quel.
- Rien n'a été modifié dans le site lui-même.
- Publié sur https://github.com/mattminato2003-bot/alpes-2100 ; déploiement Pages réussi : https://mattminato2003-bot.github.io/alpes-2100/
- Les étiquettes ne passent pas par le proxy de Claude : la v3 est archivée dans la branche `v3` (à ne jamais modifier).

## 2026-12-11 — v3
- MapLibre GL JS 5.24.1, relief Copernicus GLO-30 (≈27 m/px au zoom 11), mosaïque Sentinel-2 L2A d'été 2022-2025, drapé climat côté client, 7 espaces.

## v1, v2
- v1 : application « Neige des Alpes 2100 ». v2 : atlas avec relief canvas GLO-90.
