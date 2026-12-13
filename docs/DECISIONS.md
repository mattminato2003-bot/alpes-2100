# Décisions techniques

| Date | Décision | Raison |
| --- | --- | --- |
| 2026-12-13 | Lot 0 démarré : dépôt git, v3 étiquetée, déploiement GitHub Pages préparé | Feu vert de l'utilisateur (« vas-y ») |
| 2026-12-13 | V4 en site indépendant sur GitHub Pages, MapLibre conservé, flux IGN BD ORTHO 20 cm et swisstopo SWISSIMAGE | Les artefacts Claude interdisent toute tuile externe ; MapLibre n'est pas la limite, les données le sont |
| 2026-12-13 | Prototype comparatif (v3, MapLibre + IGN, CesiumJS, Google 3D Tiles) avant toute migration | Demande explicite de l'utilisateur |
| 2026-12-13 | Google 3D Tiles seulement avec une clé restreinte et un plafond journalier (~30 requêtes/jour) | 1 000 requêtes initiales gratuites/mois puis 6 $ / 1 000 ; garantir 0 € |
| 2026-12-11 | MapLibre GL JS 5.24.1 local + GLO-30 + Sentinel-2 L2A (solution B de l'étude HD) | Rendu WebGL net, sans clé ; moteur canvas trop pixélisé |
| 2026-12-11 | Tuiles regroupées en mosaïques 4×4 à partir du zoom 8 | Le serveur d'artefacts refuse les .bin et limite le nombre de fichiers par envoi |
| 2026-12-11 | Drapé climatique calculé côté client (protocole clim://) | Netteté à tous les zooms sans fabriquer de précision climatique |

## À trancher
- Après le lot 1 : MapLibre seul, ou avec un mode Google facultatif.
- Montée en version MapLibre 5.24 → 6.x (ESM seulement, WebGL 2 obligatoire).
- Ajouts facultatifs : observation satellite de la neige (CDS satellite-snow-cover-extent), glaciers RGI, DOI Zenodo, version anglaise.
