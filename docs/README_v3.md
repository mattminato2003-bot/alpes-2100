# Alpes 2100 — Atlas du changement climatique

Évolution de l'enneigement naturel et recomposition des territoires alpins de 1961 à 2100.
Projet tutoré, master de géographie (climatologie), Université Côte d'Azur.

Application cartographique interactive construite à partir du jeu Copernicus C3S
**sis-tourism-snow-indicators** (Climate Data Store), pour six départements des Alpes françaises :
Haute-Savoie (74), Savoie (73), Isère (38), Hautes-Alpes (05), Alpes-de-Haute-Provence (04), Alpes-Maritimes (06).

## Ce que fait l'application

Le relief occupe l'écran ; une barre d'outils à icônes (à gauche) ouvre à la demande les couches, l'analyse du point cliqué, la coupe, le comparateur, le récit, les analyses et la méthode. La frise temporelle est une barre compacte en bas. Touche F ou bouton plein écran : exploration sans aucun panneau (Échap pour sortir).

| Module | Contenu |
|---|---|
| Explorer | Relief 3D réel (Copernicus DEM GLO-90) avec la variable climatique drapée, isoligne du seuil d'enneigement, frise 1961-2014 (années réelles UERRA) puis référence 1986-2005 et horizons 2021-2040, 2041-2060, 2081-2100, coupe topographique interactive, vue 2D, recherche, panneau d'analyse lié à la carte (profil altitudinal, trajectoire 1961-2100, fiche station). |
| Récit | Huit chapitres qui pilotent la caméra, la variable et la période : territoire, historique, altitude, disparités, relations température / précipitations / neige, 2100, conséquences territoriales, méthode. |
| Comparer | Rideau glissant sur le même relief et la même caméra : deux périodes, deux scénarios ou deux variables ; surface atteignant le seuil de chaque côté. |
| Analyses | Historique (tendance, moyenne mobile, décennies, extrêmes, anomalies de toutes les tranches), Altitude (profils, gradient, surface statistique 3D orientable, indicateur E), Disparités (Nord / Sud, pondération par la surface), Croisements (Pearson, Spearman, R², contrôle de l'altitude, jours par °C), Projections (Q10-Q90, divergence G), Territoires (indicateur F, stations), Données (copie des CSV et GeoJSON). |
| Méthode | Sources, définitions, indicateurs, statistiques, limites, téléchargements encore utiles. |

Le moteur de relief est écrit en JavaScript sans bibliothèque externe (rendu logiciel sur canvas) : aucune clé d'API, aucun service payant, aucune connexion réseau après le chargement.

## Arborescence

```
app/                    application (ouvrir app/index.html via un serveur local)
  index.html, css/, js/ (core, charts, maps, ui, story, labo, main)
  data/climat.json      données restructurées (UERRA annuel, moyennes et quantiles des modèles)
  data/indicateurs.json indicateurs A à G, statistiques, corrélations, gradients
  data/surfaces.json    surface par tranche de 100 m (MNT)
  data/raster/          index.png (département, tranche, ombrage), altitude.png, meta.json
  data/geo/             couches GeoJSON (extension .json)
  data/csv/             copies des tableaux livrés
scripts/
  00_telechargements.sh données géographiques ouvertes
  01_geo.py             MNT, rasters, couches vectorielles, surfaces
  02_climat.py          audit, restructuration, indicateurs, statistiques, CSV
livrables/              tableaux CSV (indicateurs A-G, statistiques, corrélations, surfaces, audit)
METHODE_CALCULS.md      documentation des calculs
SOURCES.md              sources, licences, téléchargements encore nécessaires
```

## Reproduire

```bash
pip install numpy pandas openpyxl rasterio shapely pillow
bash scripts/00_telechargements.sh /tmp/dl
ALPES_DL=/tmp/dl python3 scripts/01_geo.py
python3 scripts/02_climat.py /chemin/vers/neige_alpes_jeu_derive.xlsx
cd app && python3 -m http.server 8000   # puis http://localhost:8000
```

`neige_alpes_jeu_derive.xlsx` est produit par le notebook `neige_alpes.ipynb` à partir des fichiers NetCDF téléchargés sur le CDS
(variables sd-days-30-NS, snowfall-amount-winter, tas-winter ; UERRA 1961-2014, historique 1986-2005, RCP4.5, RCP8.5).

## Règles suivies

Aucune valeur inventée : pas d'année future simulée (les fondus entre horizons sont visuels), pas de climat local attribué aux stations,
pas de date de fermeture ni de perte économique. 1986-2005 est présenté comme la référence des modèles, pas comme le climat actuel.
Les corrélations sont décrites comme des associations. La spatialisation sur le relief est indicative et le dit partout.

## Version 3 : carte 3D haute définition (MapLibre GL JS)
- Moteur : MapLibre GL JS 5.24.1 (WebGL, licence BSD-3), livré dans `app/lib/`. Un navigateur avec WebGL est nécessaire.
- Relief : Copernicus DEM GLO-30 (30 m), tuiles Terrarium de 512 px, zooms 6 à 11 (≈ 27 m par pixel à 45° N).
- Image : mosaïque Sentinel-2 L2A d'été 2022-2025 (couleurs naturelles), mêmes tuiles.
- Couche climatique : calculée dans le navigateur, tuile par tuile, à partir du relief et du masque des départements (`app/tiles/d`). Données toujours départementales, par tranche de 100 m.
- Chaîne : `03_scenes` (recherche intégrée dans 03_imagerie : liste des scènes dans /tmp/s2/scenes.json), `03_imagerie.py`, `03b_eau.py`, `04_relief.py`, `05_tuiles.py app/tiles`.
- Sept espaces, adressables : `#accueil`, `#explorer`, `#climat`, `#projections`, `#territoires`, `#labo`, `#methode`.
- Poids : environ 117 Mo dont 115 Mo de tuiles, chargées seulement selon la vue (une vue détaillée télécharge typiquement 5 à 15 Mo).
