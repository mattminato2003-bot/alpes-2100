"""Alpes 2100 : MNT Copernicus GLO-30 et masque des départements sur la grille de tuiles Web Mercator
(tuiles de 512 px, zoom 11 = environ 27 m au sol à 45° N), même grille que la mosaïque Sentinel-2.
Sorties (/tmp/s2/work) : dem.npy (float32, m), dep.npy (uint8 : 0 mer, 1-6 départements dans l'ordre de climat.json,
7 autre territoire, 8 eau). Entrées : dalles GLO-30 (ALPES_DEM30, défaut /tmp/dl30), contours (ALPES_DL/geo)."""
import os, json, glob, math
import numpy as np, rasterio
from rasterio.merge import merge
from rasterio.warp import reproject, Resampling, transform_geom
from rasterio.features import rasterize
from shapely.geometry import shape, box
DEM30 = os.environ.get("ALPES_DEM30", "/tmp/dl30"); DL = os.environ.get("ALPES_DL", "/tmp/dl"); OUT = "/tmp/s2/work"
g = json.load(open(OUT + "/grid.json")); W, H, res = g["W"], g["H"], g["res"]
tf = rasterio.Affine(res, 0, g["left"], 0, -res, g["top"])
if os.path.exists(OUT + "/dem.npy") and os.environ.get("ALPES_REDO") != "1":
    dem = np.load(OUT + "/dem.npy")
else:
  srcs = [rasterio.open(f) for f in sorted(glob.glob(DEM30 + "/Copernicus_DSM_COG_10_*_DEM.tif"))]
  mos, mtf = merge(srcs)
  dem = np.zeros((H, W), np.float32)
  reproject(mos[0], dem, src_transform=mtf, src_crs="EPSG:4326", dst_transform=tf, dst_crs="EPSG:3857", resampling=Resampling.cubic)
  dem[dem < -50] = 0
  np.save(OUT + "/dem.npy", dem); print("MNT", dem.shape, float(dem.max()))
CODES = ["74", "73", "38", "05", "04", "06"]
deps = json.load(open(DL + "/geo/departements.geojson"))["features"]
bx = box(4.0, 43.0, 8.5, 47.0)
geo = [(transform_geom("EPSG:4326", "EPSG:3857", f["geometry"]), CODES.index(f["properties"]["code"]) + 1) for f in deps if f["properties"]["code"] in CODES]
oth = [(transform_geom("EPSG:4326", "EPSG:3857", f["geometry"]), 7) for f in deps if f["properties"]["code"] not in CODES and shape(f["geometry"]).intersects(bx)]
cty = json.load(open(DL + "/geo/ne_10m_admin_0_countries.geojson"))["features"]
fr = [(transform_geom("EPSG:4326", "EPSG:3857", f["geometry"]), 7) for f in cty if f["properties"].get("ADM0_A3") in ("CHE", "ITA", "MCO") and shape(f["geometry"]).intersects(bx)]
lab = rasterize(fr + oth + geo, out_shape=(H, W), transform=tf, fill=0, dtype="uint8")
lab[(lab == 0) & (dem > 0.5)] = 7   # terres hors polygones (écarts entre contours français et Natural Earth)
if os.path.exists(OUT + "/water.npy"):  # eau SCL : on écarte les ombres de relief classées « eau » (pente forte, haute altitude, petites taches)
    from scipy import ndimage
    wt = np.load(OUT + "/water.npy") & (dem < 2300)
    gy, gx = np.gradient(dem, res * 0.7071); wt &= np.hypot(gx, gy) < 0.12
    lb, n = ndimage.label(wt); sz = ndimage.sum(wt, lb, np.arange(1, n + 1)); keep = np.zeros(n + 1, bool); keep[1:] = sz >= 60
    wt = ndimage.binary_closing(keep[lb], iterations=1)
    lab[wt & (lab != 0)] = 8
np.save(OUT + "/dep.npy", lab); print("départements", np.bincount(lab.ravel()))
