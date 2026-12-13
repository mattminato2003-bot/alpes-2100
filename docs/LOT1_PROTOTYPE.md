# Lot 1 — Prototype comparatif des moteurs 3D

Adresse une fois fusionné dans `main` : https://mattminato2003-bot.github.io/alpes-2100/prototype/
En local : `python3 -m http.server -d site 8000`, puis http://localhost:8000/prototype/

L'atlas v3 (`site/index.html` et ses fichiers) n'est pas modifié : le prototype vit dans `site/prototype/`
et charge la v3 telle quelle dans un cadre pour la comparer.

## Ce qui est comparé

| Vue | Moteur | Relief | Image | Clé |
| --- | --- | --- | --- | --- |
| v3 en ligne | MapLibre GL JS 5.24.1 | Copernicus GLO-30, ≈27 m/px (zoom 11), tuiles locales | Sentinel-2 L2A été 2022-2025, 10 m | aucune |
| MapLibre 6 + IGN / swisstopo | MapLibre GL JS 6.22.0 (ESM, WebGL 2) | Mapterhorn en flux : IGN RGE ALTI 1 m et LiDAR HD 0,5 m (France), swissALTI3D 0,5 m (Suisse), TINITALY 10 m (Italie) ; tuiles jusqu'au zoom 17 (15 en Italie) | IGN ORTHOIMAGERY.ORTHOPHOTOS (BD ORTHO, jusqu'à 20 cm) en France, SWISSIMAGE en Suisse, Sentinel-2 de la v3 ailleurs | aucune |
| CesiumJS + IGN / swisstopo | CesiumJS 1.148.1 | mêmes tuiles Mapterhorn, rééchantillonnées en grilles géographiques 65 × 65 | mêmes sources | aucune (Cesium ion désactivé) |
| Google 3D Tiles | CesiumJS 1.148.1 + Google Photorealistic 3D Tiles | maillage Google | texture Google | clé Google de l'utilisateur, chargement sur clic |

Sources de Mapterhorn vérifiées dans son catalogue public : https://github.com/mapterhorn/mapterhorn/tree/main/source-catalog
(`frrgealti1metro`, `frhd2154*`, `swissalti3d`, `tinitaly`).

## Protocole

- 3 territoires × 3 échelles : Chamonix – Mont-Blanc, Oisans – Alpe d'Huez, Mercantour – Isola 2000 ; 30, 8 et 2 km de
  terrain en largeur au centre de l'écran. Points visés et caps dans `site/prototype/js/camera.js`.
- 3 angles : oblique 60°, rasant 75°, vertical. Exagération ×1, ×1,3 (celle de la v3) ou ×1,5, appliquée à tous.
- Caméra commune : même point visé posé sur le relief, même cap, même inclinaison, champ vertical de 36,87° dans
  tous les moteurs, distance = 1,5 × hauteur × mètres par pixel. Contrôle fait le 13/12/2026 dans un navigateur :
  les points du terrain visés au centre, à gauche, à droite, en haut et en bas de l'écran coïncident à 10–40 m près
  entre la v3, MapLibre 6 et Cesium (Chamonix 8 km, Oisans 2 km, Mercantour 30 km).
- Synchro : déplacer une vue entraîne les autres.
- Bouton Mesurer : pour chaque moteur affiché, seul en plein cadre, et chaque vue cochée : temps jusqu'à l'affichage
  complet, puis rotation de 90° (5, 8 ou 12 s) avec images par seconde moyennes, « 1 % bas », image la plus longue,
  nombre de requêtes et volume téléchargé. Export CSV. Chaque moteur a ses propres adresses de tuiles (paramètre
  `_e`), pour que le cache de l'un ne profite pas à l'autre.

## Découpage des orthophotos

Hors de son pays, l'IGN renvoie du blanc ou une erreur 404, et SWISSIMAGE du blanc ou une image étrangère.
- France : contour ADMIN EXPRESS COG de l'IGN (précision de quelques mètres), marge de 30 m.
- Suisse : contour Natural Earth 1:10m, marge de 800 m ; SWISSIMAGE est dessinée sous l'IGN.
- Aucun pixel n'est retiré d'après sa couleur (une première version effaçait les blancs saturés près des frontières
  et trouait la neige du Mont Blanc).
Script de reconstruction : `scripts/07_prototype_pays.py`.

## Google Photorealistic 3D Tiles

Rien n'est demandé à Google tant que l'utilisateur n'a pas saisi sa clé et cliqué. La clé reste dans le navigateur
(session, ou appareil si « mémoriser » est coché) et n'est jamais écrite dans le dépôt. Un compteur journalier local
bloque le bouton au-delà d'un plafond réglable (30 au plus). La seule garantie réelle de coût nul est le quota
journalier réglé dans la console Google Cloud.

## Constats dans l'environnement de Claude (rendu WebGL logiciel SwiftShader, 13/12/2026)

Les temps et images par seconde ci-dessous ne disent rien de la fluidité sur une vraie carte graphique : ils
servent seulement à vérifier que tout s'affiche. Les mesures qui comptent sont celles du bouton Mesurer sur la
machine de l'utilisateur.

- Les quatre vues démarrent sans erreur ; les flux IGN, swisstopo et Mapterhorn répondent avec CORS ouvert.
- MapLibre 6 + IGN : net jusqu'aux bâtiments et aux pistes à 2 km (Alpe d'Huez) ; chargement complet ≈50 s en
  logiciel, comparable à la v3 (≈60 s).
- CesiumJS : mêmes images ; chargement complet nettement plus long en logiciel (≈4 min), relief découpé en
  facettes plus visibles en haute montagne tant que les niveaux fins ne sont pas arrivés.
- v3 : relief et image nettement plus flous dès 8 km, comme attendu à 27 m et 10 m par pixel.
- Quelques erreurs ponctuelles de l'IGN (502, connexion réinitialisée) pendant les essais : la tuile manque
  jusqu'au déplacement suivant.

## Non vérifié

- Fluidité réelle (images par seconde) sur la machine de l'utilisateur : à mesurer avec le bouton Mesurer.
- Google 3D Tiles : aucun essai sans clé, donc rendu non vu.
- Rendu sur écran 4K et en 1366 × 768 au-delà de la mise en page.

## Hors périmètre du lot 1

Pas de drapé climatique dans les moteurs candidats (le moteur choisi le recevra au lot 2) ; pas de fond continu
au-delà de l'emprise Sentinel-2 de la v3 (4,55–7,95° E, 43,3–46,55° N), objet du lot 2.

## Captures (rendu logiciel, 13/12/2026)

`docs/captures_lot1/` : grilles à 4 vues en 1920 × 1080 (Chamonix 8 km, Oisans 2 km, Mercantour 30 km) et
Mercantour 30 km en plein cadre pour MapLibre 6 et Cesium. Dans les grilles, Cesium n'avait pas fini de charger
au moment de la capture (≈4 min en rendu logiciel) : sa vue y paraît plus grossière qu'une fois chargée.
