# Journal des modifications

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
