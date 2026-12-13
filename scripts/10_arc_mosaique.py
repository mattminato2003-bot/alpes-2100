"""Alpes 2100 v4 : mosaïque Sentinel-2 L2A d'été (TCI) sur l'arc alpin, au pas des tuiles z10 de 512 px
(≈76 m en Web Mercator, ≈54 m au sol à 45° N). Même méthode que 03_imagerie.py (meilleure scène par tuile MGRS,
nuages masqués par la carte SCL et comblés par les scènes suivantes), mais lue dans les aperçus internes des COG
(facteur 8 pour TCI, 4 pour SCL), ce qui évite de télécharger les images à 10 m.
Entrée : /tmp/arc/scenes.json (08_arc_scenes.py). Sortie : /tmp/arc/mosaic.npy, filled.npy, grid.json."""
import json, os, math, collections, datetime as dt
import numpy as np, rasterio
from rasterio.vrt import WarpedVRT
from rasterio.enums import Resampling
from rasterio.windows import from_bounds, Window
import concurrent.futures as cf
os.environ.setdefault("CURL_CA_BUNDLE", os.path.expanduser("~/.ccr/ca-bundle.crt"))
os.environ["GDAL_DISABLE_READDIR_ON_OPEN"] = "EMPTY_DIR"; os.environ["CPL_VSIL_CURL_ALLOWED_EXTENSIONS"] = ".tif"
OUT = os.environ.get("ARC_OUT", "/tmp/arc"); B = "https://sentinel-cogs.s3.us-west-2.amazonaws.com/"
E = 20037508.342789244
def tx(lon, z): return (lon + 180) / 360 * 2 ** z
def ty(lat, z): r = math.radians(lat); return (1 - math.log(math.tan(r) + 1 / math.cos(r)) / math.pi) / 2 * 2 ** z
# Par défaut : z10 sur l'arc entier (aperçus x8 de TCI, x4 de SCL). Variante z11 (aperçus x4 et x2) sur les Alpes hors
# France et Suisse : ARC_Z=11 ARC_BBOX=6.6,43.7,13.5,47.9 ARC_OV=1,0 ARC_OUT=/tmp/arc11
Z, TS = int(os.environ.get("ARC_Z", 10)), 512
BB = tuple(float(v) for v in os.environ.get("ARC_BBOX", "1.5,41.5,13.5,48.5").split(","))
OVT, OVS = (int(v) for v in os.environ.get("ARC_OV", "2,1").split(","))
x0, x1 = int(tx(BB[0], Z)), int(tx(BB[2], Z)); y0, y1 = int(ty(BB[3], Z)), int(ty(BB[1], Z))
W, H = (x1 - x0 + 1) * TS, (y1 - y0 + 1) * TS
res = 2 * E / (2 ** Z * TS); left, top = -E + x0 * TS * res, E - y0 * TS * res
T = rasterio.Affine(res, 0, left, 0, -res, top)
grid = dict(z=Z, ts=TS, x0=x0, x1=x1, y0=y0, y1=y1, W=W, H=H, res=res, left=left, top=top, bbox=BB)
def score(s):
    d = dt.date.fromisoformat(s["dt"][:10]); doy = d.timetuple().tm_yday
    return s["cc"] * 8 + s["nd"] * .5 + abs(doy - 222) / 12 + (s["snow"] or 0) * .3
sc = json.load(open(os.environ.get("ARC_SCENES", "/tmp/arc/scenes.json"))); by = collections.defaultdict(list)
for s in sc:
    if s.get("cc") is None: continue
    by[s["p"].split("/")[-2].split("_")[1]].append(s)
prim, back = [], []
for t, L in by.items():
    L = sorted({s["p"]: s for s in L}.values(), key=score); prim.append(L[0]); back += L[1:4]
order = sorted(prim, key=score) + sorted(back, key=score)
json.dump(dict(grid, scenes=[(s["p"], s["dt"][:10], s["cc"]) for s in order]), open(OUT + "/grid.json", "w"))
print(W, H, len(order), "scènes", flush=True)
img = np.lib.format.open_memmap(OUT + "/mosaic.npy", mode="w+", dtype=np.uint8, shape=(H, W, 3))
water = np.lib.format.open_memmap(OUT + "/water.npy", mode="w+", dtype=np.uint8, shape=(H, W))
filled = np.zeros((H, W), bool)
def fetch(s):
    with rasterio.open("/vsicurl/" + B + s["p"] + "TCI.tif", overview_level=OVT) as src, rasterio.open("/vsicurl/" + B + s["p"] + "SCL.tif", overview_level=OVS) as scl:
        with WarpedVRT(src, crs="EPSG:3857") as v: b = v.bounds
        win = from_bounds(max(b.left, left), max(b.bottom, top - H * res), min(b.right, left + W * res), min(b.top, top), T).round_offsets().round_lengths()
        c0, r0 = max(0, int(win.col_off)), max(0, int(win.row_off)); cw, rh = min(int(win.width), W - c0), min(int(win.height), H - r0)
        if cw <= 0 or rh <= 0: return None
        bb = rasterio.windows.bounds(Window(c0, r0, cw, rh), T); tr = rasterio.Affine(res, 0, bb[0], 0, -res, bb[3])
        with WarpedVRT(src, crs="EPSG:3857", resampling=Resampling.bilinear, transform=tr, width=cw, height=rh) as vv: rgb = vv.read()
        with WarpedVRT(scl, crs="EPSG:3857", resampling=Resampling.nearest, transform=tr, width=cw, height=rh) as vs: cl = vs.read(1)
    ok = (rgb.min(0) > 0) & ~np.isin(cl, [0, 1, 3, 8, 9, 10])
    return c0, r0, rgb.transpose(1, 2, 0), ok, cl == 6
with cf.ThreadPoolExecutor(8) as ex:
    futs = collections.deque()
    for i, s in enumerate(order):
        futs.append((s, ex.submit(fetch, s)))
        if len(futs) < 12 and i < len(order) - 1: continue
        while futs and (len(futs) >= 12 or i == len(order) - 1):
            s, f = futs.popleft(); r = None
            try: r = f.result()
            except Exception as e: print("échec", s["p"], e, flush=True); continue
            if r is None: continue
            c0, r0, rgb, ok, wa = r; h, w = ok.shape
            sub = filled[r0:r0 + h, c0:c0 + w]; m = ok & ~sub
            img[r0:r0 + h, c0:c0 + w][m] = rgb[m]; water[r0:r0 + h, c0:c0 + w][m] = wa[m]; sub |= m
            del r, rgb, ok, wa
        if i % 20 == 0: print(i, "rempli %.1f%%" % (filled.mean() * 100), flush=True)
img.flush(); water.flush(); np.save(OUT + "/filled.npy", filled)
print("terminé, rempli %.2f%%" % (filled.mean() * 100), flush=True)
