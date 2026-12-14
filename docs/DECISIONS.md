# Décisions techniques

| Date | Décision | Raison |
| --- | --- | --- |
| 2026-12-13 | Immersion : Google 3D Tiles via Cesium ion, neige par nuanceur sur le maillage | Réalisme demandé par l'utilisateur, sans carte bancaire Google ; la neige reste une illustration des moyennes départementales par tranche |
| 2026-12-13 | v4 livrée directement avec MapLibre 6 (plus de comparatif) | Choix de l'utilisateur après test : MapLibre le plus fluide chez lui ; carte blanche technique et artistique |
| 2026-12-13 | Relief affiché Mapterhorn (zoom ≤ 14), relief de calcul GLO-30 inchangé | Netteté du relief sans changer la donnée climatique, qui reste départementale par tranche de 100 m |
| 2026-12-13 | Mosaïque Sentinel-2 propre à la v4 sur l'arc alpin entier, lue dans les aperçus des COG | Continuité sans bord ; 3 min de calcul au lieu de télécharger les images à 10 m |
| 2026-12-13 | Pas d'orthophoto en Italie | Pas de flux national ouvert compatible connu ; raccord de netteté à la frontière assumé et documenté |
| 2026-12-13 | Opacité du drapé fonction du signal | Le relief reste lisible là où la valeur est faible ; la couleur reste celle de la légende |
| 2026-12-13 | v4 dans `site/v4/`, v3 intacte à la racine | Pas de régression en ligne tant que l'utilisateur n'a pas validé la v4 |
| 2026-12-13 | Prototype dans `site/prototype/`, v3 chargée telle quelle dans un cadre | Comparer sans toucher à la v3 en production |
| 2026-12-13 | MapLibre 6 et Cesium reçoivent exactement les mêmes sources (Mapterhorn, IGN, SWISSIMAGE, Sentinel-2) | Comparer les moteurs, pas les données |
| 2026-12-13 | Relief en flux Mapterhorn plutôt que l'élévation IGN du WMTS | Mapterhorn sert du Terrarium lisible par les deux moteurs, d'après IGN RGE ALTI 1 m et LiDAR HD en France ; l'IGN ne sert l'élévation qu'en BIL 32 bits |
| 2026-12-13 | Orthophotos découpées par contour de pays (ADMIN EXPRESS pour la France), sans filtre de couleur | Hors pays, IGN et swisstopo remplissent en blanc ; un filtre des blancs trouait la neige des sommets frontaliers |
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
