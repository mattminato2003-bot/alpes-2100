#!/usr/bin/env bash
# Alpes 2100 : téléchargement des données géographiques ouvertes utilisées par 01_geo.py.
# Les données climatiques (Copernicus CDS, jeu sis-tourism-snow-indicators) se téléchargent à part,
# avec un compte CDS ; elles arrivent ici déjà transformées dans neige_alpes_jeu_derive.xlsx (notebook neige_alpes.ipynb).
# Usage : bash scripts/00_telechargements.sh [dossier]   (par défaut /tmp/dl ; 01_geo.py lit la variable ALPES_DL)
set -euo pipefail
DL="${1:-/tmp/dl}"; mkdir -p "$DL/dem" "$DL/geo"

# 1. Copernicus DEM GLO-90 (ESA / Airbus, programme Copernicus), dalles 1° x 1°, Registre AWS Open Data
for lat in 43 44 45 46; do for lon in 004 005 006 007; do
  n="Copernicus_DSM_COG_30_N${lat}_00_E${lon}_00_DEM"
  [ -s "$DL/dem/$n.tif" ] || curl -fsS -o "$DL/dem/$n.tif" "https://copernicus-dem-90m.s3.amazonaws.com/$n/$n.tif" || echo "dalle absente (mer) : $n"
done; done

# 2. Départements et communes (IGN Admin Express COG 2018, Licence Ouverte) via france-geojson (G. David)
FG=https://raw.githubusercontent.com/gregoiredavid/france-geojson/master
curl -fsS -o "$DL/geo/departements.geojson" "$FG/departements.geojson"
for d in 04-alpes-de-haute-provence 05-hautes-alpes 06-alpes-maritimes 38-isere 73-savoie 74-haute-savoie; do
  curl -fsS -o "$DL/geo/communes-$d.geojson" "$FG/departements/$d/communes-$d.geojson"
done

# 3. Natural Earth 1:10 m (domaine public)
NE=https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson
for f in ne_10m_admin_0_boundary_lines_land ne_10m_admin_0_countries ne_10m_rivers_lake_centerlines ne_10m_rivers_europe \
         ne_10m_lakes ne_10m_lakes_europe ne_10m_populated_places ne_10m_geography_regions_elevation_points; do
  curl -fsS -o "$DL/geo/$f.geojson" "$NE/$f.geojson"
done
echo "Téléchargements terminés dans $DL"

# 4. (version 3, relief haute définition) Copernicus DEM GLO-30, dalles 1° x 1° (même registre AWS Open Data)
mkdir -p "$DL/dem30"
for lat in 43 44 45 46; do for lon in 004 005 006 007 008; do
  n="Copernicus_DSM_COG_10_N${lat}_00_E${lon}_00_DEM"
  [ -s "$DL/dem30/$n.tif" ] || curl -fsS -o "$DL/dem30/$n.tif" "https://copernicus-dem-30m.s3.amazonaws.com/$n/$n.tif" || echo "dalle absente (mer) : $n"
done; done
# 5. Sentinel-2 L2A (COG, bucket sentinel-cogs) : lu directement par scripts/03_imagerie.py et 03b_eau.py (aucun téléchargement complet)
