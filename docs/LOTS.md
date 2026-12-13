# Plan v4 en 8 lots

Chaque lot se termine par un site fonctionnel, commité, étiqueté et vérifié contre `NON_REGRESSION.md`.
Une branche par lot (`lot-N`), fusionnée dans `main` après validation de l'utilisateur.
Conseil : une conversation Claude par lot, ouverte avec le document de transmission.

| Lot | État | Contenu | Prérequis utilisateur |
| --- | --- | --- | --- |
| 0. Sauvegarde et dépôt | Fait le 2026-12-13 : https://mattminato2003-bot.github.io/alpes-2100/ | Dépôt, v3 étiquetée, docs, déploiement Pages | Compte GitHub relié, dépôt public `alpes-2100`, Pages = GitHub Actions |
| 1. Prototype comparatif | Livré le 2026-12-13 dans `site/prototype/` (voir `LOT1_PROTOTYPE.md`) ; MapLibre retenu par l'utilisateur | 3 territoires (Chamonix/Mont-Blanc, Oisans/Alpe d'Huez, Mercantour/Isola 2000) × 3 échelles (30, 8, 2 km), caméras identiques, compteur FPS : v3, MapLibre + IGN en flux, CesiumJS, Google 3D Tiles (sur clic) | Hôtes autorisés : data.geopf.fr, wmts.geo.admin.ch, data.geo.admin.ch, tiles.mapterhorn.com, download.mapterhorn.com ; clé Google plafonnée (facultatif) |
| 2. Socle et fond continu | Fait le 2026-12-13 dans `site/v4/` (avec le lot 3), voir JOURNAL | MapLibre 6 ; monde z0-4, arc alpin 1,5-13,5° E / 41,5-48,5° N z5-9, couronne 3,5-10° E / 42,8-47,2° N z10, zone d'étude complète z11 ; contours désactivables | Choix du moteur après le lot 1 |
| 3. Haute définition | Fait le 2026-12-13 dans `site/v4/` (IGN 20 cm, SWISSIMAGE, Mapterhorn z14, ombrage multidirectionnel) | BD ORTHO 20 cm + SWISSIMAGE en flux, relief Mapterhorn / RGE ALTI 5 m, LOD par zoom, ombrage multidirectionnel, eau, anticrénelage, 4K | — |
| 4. Exploration | À faire | Mesures (distance, pente, exposition, dénivelé), profils, coupes 3D, vols, parcours sommets, vallées, transitions d'échelle | — |
| 5. Analyses climatiques | À faire | Remontée animée des seuils sur les versants, caméras synchronisées, altitude égale, fiches des 44 stations, incertitude visible, figures enrichies | — |
| 6. Expérience et performances | À faire | Aide contextuelle, parcours facultatif, transitions, légendes, worker climat, accessibilité, exports, vues citables | Mesures de fluidité sur sa machine |
| 7. Recette | À faire | Méthode, sources et licences, version anglaise si retenue, version finale étiquetée | Validation finale |

## Points à vérifier en premier au lot 1
- CORS et zoom maximal servis par l'IGN (data.geopf.fr) et swisstopo.
- Résolution de Mapterhorn en France, Suisse, Italie.
- Rendu WebGL logiciel (SwiftShader) dans GitHub Actions pour des captures automatiques.
