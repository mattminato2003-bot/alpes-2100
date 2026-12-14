# Sources et licences

| Donnée | Source | Licence / conditions |
|---|---|---|
| Indicateurs d'enneigement et de climat (sd-days-30-NS, snowfall-amount-winter, tas-winter) | Copernicus Climate Change Service (C3S), Climate Data Store, jeu *sis-tourism-snow-indicators* ; documentation : Dataset Description (Confluence C3S) ; Morin et al. 2021, *Data in Brief* (PMC8246516) | Licence Copernicus : réutilisation libre avec mention « Generated using Copernicus Climate Change Service information [année] » |
| Relief | Copernicus DEM GLO-90, © DLR e.V. 2010-2014 et © Airbus Defence and Space GmbH 2014-2018, fourni dans le cadre du programme Copernicus ; Registre AWS Open Data | Licence Copernicus DEM (usage libre avec mention) |
| Départements, communes | IGN Admin Express COG 2018 via france-geojson (Grégoire David) | Licence Ouverte Etalab 2.0 |
| Frontières, rivières, lacs, pays voisins, points d'altitude | Natural Earth 1:10 m | Domaine public |
| Altitudes des stations de ski | alti-mag.com, « Altitude des stations de ski des Alpes », consulté le 11/12/2026 ; positions approximatives vérifiées sur le MNT (écart ≤ 200 m) | Citation ; à recouper avec les sites des stations |

Citer dans le dossier : « Generated using Copernicus Climate Change Service information 2026 » et « Contient des données Copernicus DEM ».

# Téléchargements encore nécessaires

Ces données n'étaient pas accessibles depuis l'environnement de calcul. Elles amélioreraient l'atlas ; aucune n'a été remplacée par une valeur fabriquée.

1. **Un fichier NetCDF snowfall-amount-winter** (n'importe quelle période) : lire `ds['snowfall_amount'].attrs['units']` pour confirmer l'unité (supposée kg m⁻², soit mm d'eau).
2. **Aires protégées** : parcs nationaux de la Vanoise, des Écrins et du Mercantour (INPN, inpn.mnhn.fr, ou data.gouv.fr), format GeoJSON ou shapefile. La couche est prévue mais non affichée.
3. **Massifs SAFRAN** (Météo-France) pour une lecture par massif.
4. **Hydrographie BD TOPO ou BD CARTHAGE** (IGN, geoservices.ign.fr) : l'Isère manque dans Natural Earth.
5. **Domaines skiables OpenSkiMap / OpenStreetMap** (openskimap.org, export GeoJSON) : emprises au lieu de points, positions exactes, stations écartées (La Toussuire, Serre Chevalier, Vars).
6. **IGN RGE ALTI 25 m** (optionnel) pour un relief plus fin.
7. **Variables complémentaires du même jeu** (optionnel) : les autres indicateurs proposés dans le formulaire de téléchargement du CDS (autres seuils de hauteur de neige, neige damée ou produite s'ils figurent dans la liste), avec les mêmes options (NUTS-3, mêmes périodes et scénarios). À vérifier dans le formulaire avant téléchargement.

## Ajouts de la version 3
- Copernicus DEM GLO-30 : https://copernicus-dem-30m.s3.amazonaws.com/ (© DLR e.V. 2010-2014, © Airbus Defence and Space GmbH 2014-2018, fourni dans le cadre du programme Copernicus).
- Copernicus Sentinel-2 L2A (ESA), COG du registre AWS Open Data (bucket sentinel-cogs, Element 84), scènes de juillet à septembre 2022-2025, produit TCI et carte SCL. Contient des données Copernicus Sentinel modifiées (2022-2025).
- MapLibre GL JS 5.24.1, licence BSD-3-Clause (app/lib/maplibre-LICENSE.txt).

## Ajouts du lot 1 (prototype comparatif, `site/prototype/`)
- Mapterhorn, tuiles de relief Terrarium (https://tiles.mapterhorn.com) ; sources listées dans https://github.com/mapterhorn/mapterhorn/tree/main/source-catalog : IGN RGE ALTI 1 m et MNT LiDAR HD 0,5 m (Licence Ouverte 2.0), swisstopo swissALTI3D 0,5 m (Open Government Data), INGV TINITALY 10 m (CC BY 4.0), Copernicus DEM.
- IGN, Géoplateforme, WMTS ORTHOIMAGERY.ORTHOPHOTOS (BD ORTHO) et WFS ADMINEXPRESS-COG.LATEST (https://data.geopf.fr), Licence Ouverte Etalab 2.0.
- swisstopo, WMTS SWISSIMAGE (https://wmts.geo.admin.ch), © swisstopo, conditions d'utilisation des géodonnées fédérales.
- Natural Earth 1:10m Admin 0 Countries (contour de la Suisse), domaine public.
- MapLibre GL JS 6.22.0 (BSD-3-Clause), CesiumJS 1.148.1 (Apache 2.0), copies locales dans `site/prototype/lib/`.
- Google Photorealistic 3D Tiles : uniquement avec la clé de l'utilisateur, conditions de Google Maps Platform ; attributions affichées par Cesium.

## Ajouts de la v4 (`site/v4/`)
- Mêmes sources que le lot 1 pour le relief affiché (Mapterhorn, en ligne, zoom ≤ 14), les orthophotos (IGN BD ORTHO, swisstopo SWISSIMAGE, en ligne) et les contours (ADMIN EXPRESS régions, Natural Earth).
- Nouvelle mosaïque Copernicus Sentinel-2 L2A (ESA) d'été 2022-2025 sur l'arc alpin, 1,5-13,5° E × 41,5-48,5° N : aperçus internes des COG sentinel-cogs (AWS Open Data, Element 84), TCI et SCL, 424 scènes. Scripts `08_arc_scenes.py` (recherche STAC earth-search), `10_arc_mosaique.py` (assemblage), `11_arc_tuiles.py` (tuiles WebP). Contient des données Copernicus Sentinel modifiées (2022-2025).
- Contour de la France pour la découpe des orthophotos : `09_v4_france.py` (ADMIN EXPRESS COG, régions métropolitaines, restreint à 4,3-8,3° E × 42,8-47,9° N).
- Police Inter (SIL Open Font License), servie par Google Fonts.
- Le drapé climatique utilise toujours et seulement le jeu C3S sis-tourism-snow-indicators et le MNT GLO-30 de la v3.

## Ajouts de la v6.2 (exposition des versants)
- Copernicus Sentinel-2 L2A (ESA), couche SCL 20 m, avril 2018-juillet 2025, bucket public sentinel-cogs (registre AWS Open Data). Contient des données Copernicus Sentinel modifiées 2018-2025.
- ESA WorldCover 10 m 2021 v200 (© ESA WorldCover project 2021 / données Copernicus Sentinel 2021, traitées par le consortium ESA WorldCover), CC BY 4.0, bucket esa-worldcover (AWS).
- Copernicus DEM GLO-30 (déjà cité).
