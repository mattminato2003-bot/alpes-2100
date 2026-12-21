"""Alpes 2100 : textures d'exposition pour l'espace Immersion (une par station).

Pour chaque station : MNT Copernicus GLO-30 rééchantillonné sur une grille locale (projection azimutale équidistante
centrée sur le centre ENU utilisé par le nuanceur, 40 km × 40 km, 40 m par pixel), lissé (gaussienne σ = 1,2 px), pente
et azimut de descente. Sortie PNG (RVB) : R = 128 + 127·w·sin(azimut), G = 128 + 127·w·cos(azimut), où w est le poids
de pente (0 sous 5°, 1 au-delà de 15°, raccord en douceur) ; B = 0. Le nuanceur reconstitue l'azimut et le poids et
applique les décalages d'altitude observés par Sentinel-2 (site/data/exposition.json). Ligne 0 = nord.
Sortie : site/immersion/data/expo_<station>.png
"""
import os, math, json
import numpy as np, rasterio
from rasterio.warp import reproject, Resampling
from scipy.ndimage import gaussian_filter
from PIL import Image

CA = os.path.expanduser("~/.ccr/ca-bundle.crt")
if os.path.exists(CA):
    os.environ.setdefault("CURL_CA_BUNDLE", CA)
os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", CPL_VSIL_CURL_ALLOWED_EXTENSIONS=".tif")
RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
STATIONS = {"chamonix": (6.885, 45.905), "valthorens": (6.575, 45.300), "alpedhuez": (6.08, 45.09), "isola": (7.13, 44.19), "avoriaz": (6.785, 46.19)}
R, RES = 20000, 40


def texture(sid, lon, lat):
    n = int(2 * R / RES)
    crs = rasterio.crs.CRS.from_proj4(f"+proj=aeqd +lat_0={lat} +lon_0={lon} +datum=WGS84 +units=m")
    tf = rasterio.Affine(RES, 0, -R, 0, -RES, R)
    dem = np.full((n, n), np.nan, np.float32)
    for ilat in range(math.floor(lat - 0.3), math.floor(lat + 0.3) + 1):
        for ilon in range(math.floor(lon - 0.4), math.floor(lon + 0.4) + 1):
            nm = f"Copernicus_DSM_COG_10_N{ilat:02d}_00_E{ilon:03d}_00_DEM"
            with rasterio.open(f"/vsicurl/https://copernicus-dem-30m.s3.amazonaws.com/{nm}/{nm}.tif") as s:
                t = np.full((n, n), np.nan, np.float32)
                reproject(rasterio.band(s, 1), t, dst_transform=tf, dst_crs=crs, dst_nodata=np.nan, resampling=Resampling.bilinear)
                dem = np.where(np.isnan(dem), t, dem)
    dem = gaussian_filter(np.nan_to_num(dem, nan=float(np.nanmean(dem))), 1.2)
    gy, gx = np.gradient(dem.astype(np.float64), RES)  # gy : vers le sud (ligne 0 = nord)
    pente = np.degrees(np.arctan(np.hypot(gx, gy)))
    az = np.arctan2(-gx, gy)
    w = np.clip((pente - 5) / 10, 0, 1); w = w * w * (3 - 2 * w)
    rgb = np.zeros((n, n, 3), np.uint8)
    rgb[..., 0] = np.round(128 + 127 * w * np.sin(az)).astype(np.uint8)
    rgb[..., 1] = np.round(128 + 127 * w * np.cos(az)).astype(np.uint8)
    os.makedirs(f"{RACINE}/site/immersion/data", exist_ok=True)
    Image.fromarray(rgb).save(f"{RACINE}/site/immersion/data/expo_{sid}.png")
    print(sid, n, "px", float(np.mean(w > 0.5)))


if __name__ == "__main__":
    import sys
    for sid, (lon, lat) in STATIONS.items():
        if len(sys.argv) < 2 or sid in sys.argv[1:]:
            texture(sid, lon, lat)
    json.dump({"rayon_m": R, "pixel_m": RES, "stations": STATIONS}, open(f"{RACINE}/site/immersion/data/expo_meta.json", "w"))
