# Journal des modifications

## 2026-12-14 — Immersion : Val Thorens, L'Alpe d'Huez, Isola 2000
- Demande de l'utilisateur après validation de Chamonix (« fais ça pour le reste ») : même espace, sélecteur de station, données du département de chaque station, points de vue, sommets et repères propres. Chamonix inchangée.

## 2026-12-13 — Immersion Chamonix (site/immersion/)
- Nouvel espace autonome, demandé par l'utilisateur : CesiumJS 1.148.1 + Google Photorealistic 3D Tiles via Cesium ion (jeton public restreint, offre gratuite), Chamonix seule avant toute généralisation.
- Neige illustrée par un nuanceur sur le maillage Google, d'après les jours de neige au sol de la Haute-Savoie par tranche de 100 m ; frise réanalyse / simulations, scénarios, rideau de comparaison, panneau des chiffres, 8 points de vue, marche, mode cinéma. Détails : `docs/IMMERSION.md`.
- Aucune version existante modifiée.

## 2026-12-13 — v4 : explorateur 3D abouti (lots 2 et 3 réunis)
- Demande de l'utilisateur après le prototype : plus de comparatif, une version aboutie avec direction artistique, carte blanche technique et artistique sans dépense, MapLibre privilégié, 7 espaces et toutes les fonctions conservés.
- Nouveau site `site/v4/` (la v3 à la racine n'est pas modifiée) : MapLibre GL JS 6.22.0 chargé en module (`js/boot.mjs`), scripts de la v3 repris et adaptés.
- Relief affiché : Mapterhorn en ligne jusqu'au zoom 14 (IGN RGE ALTI / LiDAR HD, swissALTI3D, TINITALY, Copernicus DEM), un seul relief continu sans bord. Le drapé climatique reste calculé sur le GLO-30 de la v3.
- Image : nouvelle mosaïque Sentinel-2 L2A d'été sur tout l'arc alpin (scripts 08, 10, 11 : 424 scènes, z5-z10, 1 438 tuiles, 54 Mo) et un niveau z11 sur les Alpes hors France et Suisse (1 440 tuiles, 55 Mo) ; orthophotos IGN 20 cm et SWISSIMAGE en fondu à partir du zoom 10, découpées sur le contour du pays (script 09).
- Lumière et atmosphère : ciel de jour, brume de distance, ombrage multidirectionnel qui s'efface quand l'orthophoto prend le relais.
- Drapé : opacité proportionnelle au signal (valeur forte ou écart marqué = plus couvrant), rampes à luminosité croissante (terre nue → blanc glacier), isoligne bordée d'un liseré sombre, plus de voile hors zone d'étude.
- Interface : verre fumé, Inter, commandes segmentées, étiquettes allégées (accueil épuré, étiquettes lointaines masquées en vue rasante), vols de caméra en arc.
- Corrections : `isStyleLoaded()` de MapLibre 6 est faux tant qu'une source charge (le drapé ne s'affichait pas) ; expression d'épaisseur des départements refusée par MapLibre 6 ; navigation précédent/suivant entre espaces (pushState).
- Vérifié dans Chromium (rendu WebGL logiciel) en 1920×1080 et 1366×768, test automatique de non-régression sans erreur. Captures : `docs/captures_v4/`.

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
