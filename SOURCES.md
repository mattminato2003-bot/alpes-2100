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
