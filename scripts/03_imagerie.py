"""Alpes 2100 : mosaïque Sentinel-2 L2A d'été en couleurs naturelles (TCI, 10 m), reprojetée en Web Mercator.
Source : Copernicus Sentinel-2 (ESA), produits L2A au format COG du registre AWS Open Data (bucket sentinel-cogs, Element 84).
Choix des scènes : juillet-septembre 2022-2025, couverture nuageuse minimale, peu de pixels sans donnée,
préférence pour la mi-août (soleil haut, ombres courtes). Les nuages résiduels sont masqués avec la carte SCL
et comblés par la scène suivante. Sortie : /tmp/s2/work/mosaic.u8 (H x W x 3) + grid.json.
Usage : python3 scripts/03_imagerie.py  (après scripts/03_scenes.py qui liste les scènes)"""
import json, os, sys, collections, math, datetime as dt
import numpy as np, rasterio
from rasterio.vrt import WarpedVRT
from rasterio.enums import Resampling
from rasterio.windows import from_bounds
import concurrent.futures as cf
os.environ.setdefault("CURL_CA_BUNDLE", os.path.expanduser("~/.ccr/ca-bundle.crt"))
os.environ["GDAL_DISABLE_READDIR_ON_OPEN"] = "EMPTY_DIR"; os.environ["CPL_VSIL_CURL_ALLOWED_EXTENSIONS"] = ".tif"
OUT = "/tmp/s2/work"; B = "https://sentinel-cogs.s3.us-west-2.amazonaws.com/"
E = 20037508.342789244
def tx(lon, z): return (lon + 180) / 360 * 2 ** z
def ty(lat, z): r = math.radians(lat); return (1 - math.log(math.tan(r) + 1 / math.cos(r)) / math.pi) / 2 * 2 ** z
Z, TS = 11, 512                                  # grille : tuiles z11 de 512 px (13,5 m au sol à 45° N)
x0, x1 = int(tx(4.55, Z)), int(tx(7.95, Z)); y0, y1 = int(ty(46.55, Z)), int(ty(43.30, Z))
W, H = (x1 - x0 + 1) * TS, (y1 - y0 + 1) * TS
res = 2 * E / (2 ** Z * TS)
left, top = -E + x0 * TS * res, E - y0 * TS * res
transform = rasterio.Affine(res, 0, left, 0, -res, top)
grid = dict(z=Z, ts=TS, x0=x0, x1=x1, y0=y0, y1=y1, W=W, H=H, res=res, left=left, top=top)

def score(s):
    d = dt.date.fromisoformat(s["dt"][:10]); doy = d.timetuple().tm_yday
    return s["cc"] * 8 + s["nd"] * .5 + abs(doy - 222) / 12 + (s["snow"] or 0) * .3
def main():
    sc = json.load(open("/tmp/s2/scenes.json")); by = collections.defaultdict(list)
    for s in sc:
        if s.get("cc") is None: continue
        by[s["p"].split("/")[-2].split("_")[1]].append(s)
    prim, back = [], []
    for t, L in by.items():
        L = sorted({s["p"]: s for s in L}.values(), key=score); prim.append(L[0]); back += L[1:3]
    order = sorted(prim, key=score) + sorted(back, key=score)
    json.dump(dict(grid, scenes=[(s["p"], s["dt"][:10], s["cc"]) for s in order]), open(OUT + "/grid.json", "w"))
    img = np.lib.format.open_memmap(OUT + "/mosaic.npy", mode="w+", dtype=np.uint8, shape=(H, W, 3))
    filled = np.zeros((H, W), bool)
    def fetch(s):
        n = s["p"].rstrip("/").split("/")[-1]; u = "/vsicurl/" + B + s["p"] + n
        with rasterio.open(B.replace("https://", "/vsicurl/https://") + s["p"] + "TCI.tif") as src, rasterio.open("/vsicurl/" + B + s["p"] + "SCL.tif") as scl:
            with WarpedVRT(src, crs="EPSG:3857", resampling=Resampling.lanczos) as v:
                b = v.bounds; win = from_bounds(max(b.left, left), max(b.bottom, top - H * res), min(b.right, left + W * res), min(b.top, top), transform).round_offsets().round_lengths()
                c0, r0, cw, rh = int(win.col_off), int(win.row_off), int(win.width), int(win.height)
                c0, r0 = max(0, c0), max(0, r0); cw, rh = min(cw, W - c0), min(rh, H - r0)
                if cw <= 0 or rh <= 0: return None
                bb = rasterio.windows.bounds(rasterio.windows.Window(c0, r0, cw, rh), transform)
                with WarpedVRT(src, crs="EPSG:3857", resampling=Resampling.lanczos, transform=rasterio.Affine(res, 0, bb[0], 0, -res, bb[3]), width=cw, height=rh) as vv:
                    rgb = vv.read()
            with WarpedVRT(scl, crs="EPSG:3857", resampling=Resampling.nearest, transform=rasterio.Affine(res, 0, bb[0], 0, -res, bb[3]), width=cw, height=rh) as vs:
                cl = vs.read(1)
        ok = (rgb.max(0) > 0) & ~np.isin(cl, [0, 1, 3, 8, 9, 10])
        return c0, r0, rgb.transpose(1, 2, 0), ok
    with cf.ThreadPoolExecutor(4) as ex:
        futs = [ex.submit(fetch, s) for s in order]
        for i, (s, f) in enumerate(zip(order, futs)):
            try: r = f.result()
            except Exception as e: print("échec", s["p"], e, flush=True); continue
            if r is None: continue
            c0, r0, rgb, ok = r; h, w = ok.shape
            sub = filled[r0:r0 + h, c0:c0 + w]; m = ok & ~sub
            img[r0:r0 + h, c0:c0 + w][m] = rgb[m]; sub |= m
            print(i, s["p"].split("/")[-2], "pixels ajoutés", int(m.sum()), "rempli %.1f%%" % (filled.mean() * 100), flush=True)
    img.flush(); np.save(OUT + "/filled.npy", filled)
main()
