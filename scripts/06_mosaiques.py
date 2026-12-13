"""Alpes 2100 : regroupe les tuiles en mosaïques pour limiter le nombre de fichiers publiés.
Zooms 6-7 : une tuile de 512 px par fichier. Zooms 8-11 : une mosaïque de 4 x 4 tuiles (2 048 px) par fichier,
clé (z, x >> 2, y >> 2) ; la tuile (x, y) occupe le carré ((x & 3) * 512, (y & 3) * 512). Cases absentes : noires,
signalées par tiles.json ("have"). Fichiers : app/tiles/{t,i,d}/{z}/{X}_{Y}.{webp|png} ; tiles.json ("group": 4, "groupFrom": 8).
Mêmes contenus et encodages que 05_tuiles.py (relief Terrarium WebP sans perte, image WebP 82, départements PNG 8 bits)."""
import importlib.util, os, sys, io, json, math
import numpy as np
from PIL import Image
spec = importlib.util.spec_from_file_location("t05", os.path.join(os.path.dirname(os.path.abspath(__file__)), "05_tuiles.py"))
T = importlib.util.module_from_spec(spec); sys.argv = [sys.argv[0], sys.argv[1] if len(sys.argv) > 1 else "/home/user/atlas/app/tiles"]; spec.loader.exec_module(T)
OUT = sys.argv[1]; TS = T.TS
def arr(kind, z, x, y):
    if z == 11 and not T.has11(x, y): return None
    a = T.tile(T.SRC[kind], z, x, y, kind)
    if a is None: return None
    if kind == "t":
        q = 2 if z >= 11 else 1; v = np.round(a * q) / q + 32768
        return np.dstack([np.floor(v / 256), np.floor(v % 256), np.round((v - np.floor(v)) * 256)]).astype(np.uint8)
    if kind == "i":
        o, m, sea = a
        if not m.any(): return None
        o = T.LUT[o]; o[~m] = o[m].mean(0); o[sea] = (o[sea] * 0.2 + np.array([22, 44, 66]) * 0.8).astype(np.uint8); return o
    return a if a.any() else None
def save(kind, im, path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    if kind == "t": Image.fromarray(im).save(path, "WEBP", lossless=True, quality=100, method=6)
    elif kind == "i": Image.fromarray(im).save(path, "WEBP", quality=82, method=6)
    else: Image.fromarray(im).save(path, "PNG", optimize=True)
EXT = {"t": "webp", "i": "webp", "d": "png"}
def job(a):
    kind, z, X, Y, cells = a; G = 4 if z >= 8 else 1
    im = np.zeros((TS * G, TS * G, 3) if kind != "d" else (TS * G, TS * G), np.uint8); got = []
    for x, y in cells:
        t = arr(kind, z, x, y)
        if t is None: continue
        if kind == "t": t = t.copy()
        im[(y - Y * G) * TS:(y - Y * G + 1) * TS, (x - X * G) * TS:(x - X * G + 1) * TS] = t; got.append((x, y))
    if not got: return kind, z, []
    if G == 1: save(kind, im, f"{OUT}/{kind}/{z}/{X}/{Y}.{EXT[kind]}")
    else:
        if kind == "t":  # cases vides : altitude 0 (codée 128,0,0)
            filled = np.zeros((G, G), bool)
            for x, y in got: filled[y - Y * G, x - X * G] = True
            for r in range(G):
                for c in range(G):
                    if not filled[r, c]: im[r * TS:(r + 1) * TS, c * TS:(c + 1) * TS] = (128, 0, 0)
        save(kind, im, f"{OUT}/{kind}/{z}/{X}_{Y}.{EXT[kind]}")
    return kind, z, got
if __name__ == "__main__":
    from multiprocessing import Pool
    jobs = []; rng = {}
    for z in range(6, 12):
        xa, xb = int(T.tx(T.BB[0], z)), int(T.tx(T.BB[2], z)); ya, yb = int(T.ty(T.BB[3], z)), int(T.ty(T.BB[1], z)); rng[z] = [xa, xb, ya, yb]
        G = 4 if z >= 8 else 1; groups = {}
        for x in range(xa, xb + 1):
            for y in range(ya, yb + 1): groups.setdefault((x // G, y // G), []).append((x, y))
        for k in "tid":
            for (X, Y), cells in groups.items(): jobs.append((k, z, X, Y, cells))
    have = {"t": {}, "i": {}, "d": {}}
    with Pool(4) as pool:
        for kind, z, got in pool.imap_unordered(job, jobs):
            xa, xb, ya, yb = rng[z]
            for x, y in got: have[kind].setdefault(str(z), []).append((x - xa) + (y - ya) * (xb - xa + 1))
    json.dump({"tileSize": TS, "minzoom": 6, "maxzoom": 11, "group": 4, "groupFrom": 8, "bounds": T.BB, "range": rng, "have": have,
               "encoding": "terrarium", "codes": {"0": "mer", "1-6": "départements (ordre de climat.json)", "7": "autre territoire", "8": "eau (Sentinel-2 SCL)"},
               "sources": {"t": "Copernicus DEM GLO-30", "i": "Copernicus Sentinel-2 L2A (TCI), mosaïque d'été 2022-2025", "d": "IGN Admin Express COG 2018, Natural Earth, Sentinel-2 SCL"}},
              open(OUT + "/tiles.json", "w"), ensure_ascii=False)
    print("terminé")
