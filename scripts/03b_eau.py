"""Alpes 2100 : masque des lacs et grands cours d'eau à partir de la classe 6 (eau) de la carte SCL Sentinel-2 L2A
(20 m), sur les scènes principales de la mosaïque. Sortie : /tmp/s2/work/water.npy (bool, grille de grid.json)."""
import os, json, numpy as np, rasterio
from rasterio.vrt import WarpedVRT
from rasterio.enums import Resampling
import concurrent.futures as cf
os.environ.setdefault("CURL_CA_BUNDLE", os.path.expanduser("~/.ccr/ca-bundle.crt"))
os.environ["GDAL_DISABLE_READDIR_ON_OPEN"] = "EMPTY_DIR"
OUT = "/tmp/s2/work"; B = "/vsicurl/https://sentinel-cogs.s3.us-west-2.amazonaws.com/"
g = json.load(open(OUT + "/grid.json")); W, H, res = g["W"], g["H"], g["res"]
tf = rasterio.Affine(res, 0, g["left"], 0, -res, g["top"])
seen, prim = set(), []
for p, d, c in g["scenes"]:
    t = p.split("/")[-2].split("_")[1]
    if t not in seen: seen.add(t); prim.append(p)
water = np.zeros((H, W), np.uint8); known = np.zeros((H, W), bool)
def rd(p):
    with rasterio.open(B + p + "SCL.tif") as s, WarpedVRT(s, crs="EPSG:3857", resampling=Resampling.nearest, transform=tf, width=W, height=H) as v:
        return v.read(1, out_shape=(H, W))
with cf.ThreadPoolExecutor(4) as ex:
    for p, a in zip(prim, ex.map(rd, prim)):
        m = (a > 0) & ~known; water[m] = (a[m] == 6); known |= np.isin(a, [4, 5, 6, 7, 11]) ; print(p, int((a == 6).sum()), flush=True)
np.save(OUT + "/water.npy", water.astype(bool)); print("eau", int(water.sum()))
