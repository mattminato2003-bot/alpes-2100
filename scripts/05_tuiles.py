"""Alpes 2100 : pyramide de tuiles Web Mercator de 512 px (zooms 6 à 11) pour MapLibre GL JS.
Couches : t = relief (MNT GLO-30 encodé « Terrarium » : h + 32768 = R*256 + G + B/256, pas de 0,5 m, WebP sans perte),
          i = image Sentinel-2 (WebP, qualité 82), d = masque département / eau (PNG 8 bits, mêmes codes que dep.npy).
Un fichier par tuile : app/tiles/{couche}/{z}/{x}/{y}.{ext} ; tiles.json liste les tuiles présentes ("have" : indices
(x - xmin) + (y - ymin) * largeur par couche et par zoom), pour éviter les requêtes inutiles.
Zoom 11 : seulement autour des six départements (ailleurs, la tuile z10 est agrandie dans le navigateur)."""
import os, io, json, math, struct, sys
import numpy as np
from PIL import Image
W0 = "/tmp/s2/work"; OUT = sys.argv[1] if len(sys.argv) > 1 else "/home/user/atlas/app/tiles"
g = json.load(open(W0 + "/grid.json")); Z, TS, X0, Y0, W, H = g["z"], g["ts"], g["x0"], g["y0"], g["W"], g["H"]
dem = np.load(W0 + "/dem.npy", mmap_mode="r"); dep = np.load(W0 + "/dep.npy", mmap_mode="r")
img = np.load(W0 + "/mosaic.npy", mmap_mode="r"); fil = np.load(W0 + "/filled.npy", mmap_mode="r")
def tx(lon, z): return (lon + 180) / 360 * 2 ** z
def ty(lat, z): r = math.radians(lat); return (1 - math.log(math.tan(r) + 1 / math.cos(r)) / math.pi) / 2 * 2 ** z
BB = (4.55, 43.30, 7.95, 46.55)
# rehaussement léger de l'image TCI (contraste et gamma), identique partout
LUT = np.clip(255 * (np.linspace(0, 1, 256) ** 0.92), 0, 255).astype(np.uint8)
def window(z, x, y):
    f = 2 ** (Z - z); c0 = (x * f - X0) * TS; r0 = (y * f - Y0) * TS; n = f * TS
    a0, b0 = max(0, c0), max(0, r0); a1, b1 = min(W, c0 + n), min(H, r0 + n)
    return f, c0, r0, a0, b0, a1, b1
def tile(arr, z, x, y, kind):
    f, c0, r0, a0, b0, a1, b1 = window(z, x, y)
    if a1 <= a0 or b1 <= b0: return None
    sub = np.asarray(arr[b0:b1, a0:a1])
    ox, oy = (a0 - c0) // f, (b0 - r0) // f; w, h = (a1 - a0) // f, (b1 - b0) // f
    if kind == "t":
        o = np.zeros((TS, TS), np.float32)
        o[oy:oy + h, ox:ox + w] = sub.reshape(h, f, w, f).mean((1, 3)) if f > 1 else sub
        return o
    if kind == "d":
        o = np.zeros((TS, TS), np.uint8); o[oy:oy + h, ox:ox + w] = sub[f // 2::f, f // 2::f] if f > 1 else sub; return o
    o = np.zeros((TS, TS, 3), np.uint8); m = np.zeros((TS, TS), bool)
    o[oy:oy + h, ox:ox + w] = sub.reshape(h, f, w, f, 3).mean((1, 3)).astype(np.uint8) if f > 1 else sub
    fs = np.asarray(fil[b0:b1, a0:a1]); m[oy:oy + h, ox:ox + w] = fs[::f, ::f] if f > 1 else fs
    ds = np.asarray(dep[b0:b1, a0:a1]); sea = np.zeros((TS, TS), bool); sea[oy:oy + h, ox:ox + w] = (ds[f // 2::f, f // 2::f] if f > 1 else ds) == 0
    return (o, m, sea)
def enc(kind, a, z=11):
    b = io.BytesIO()
    if kind == "t":
        q = 2 if z >= 11 else 1   # pas de 0,5 m au zoom 11, 1 m aux zooms inférieurs
        v = np.round(a * q) / q + 32768; r = np.floor(v / 256); gg = np.floor(v % 256); bb = np.round((v - np.floor(v)) * 256)
        Image.fromarray(np.dstack([r, gg, bb]).astype(np.uint8)).save(b, "WEBP", lossless=True, quality=100, method=6)
    elif kind == "i":
        o, m, sea = a
        if not m.any(): return b""
        o = LUT[o]; o[~m] = (o[m].mean(0) if m.any() else 40)  # pixels sans image : teinte moyenne
        # mer : teinte uniforme (les scènes de dates différentes y laissent des raccords visibles)
        o[sea] = (o[sea] * 0.2 + np.array([22, 44, 66]) * 0.8).astype(np.uint8)
        Image.fromarray(o).save(b, "WEBP", quality=82, method=6)
    else:
        if not a.any(): return b""
        Image.fromarray(a).save(b, "PNG", optimize=True)
    return b.getvalue()
EXT = {"t": "webp", "i": "webp", "d": "png"}; SRC = {"t": dem, "i": img, "d": dep}
def make(kind, z, x, y):
    a = tile(SRC[kind], z, x, y, kind); return b"" if a is None else enc(kind, a, z)
# zoom 11 : seulement les tuiles qui touchent les six départements (ou leurs voisines immédiates) ;
# ailleurs, le navigateur agrandit la tuile z10 parente (hors zone d'étude, l'image reste à environ 54 m).
dep11 = np.zeros((H // TS, W // TS), bool)
for r in range(H // TS):
    for c in range(W // TS):
        blk = np.asarray(dep[r * TS:(r + 1) * TS:4, c * TS:(c + 1) * TS:4]); dep11[r, c] = ((blk >= 1) & (blk <= 6)).any()
d2 = dep11.copy(); d2[1:] |= dep11[:-1]; d2[:-1] |= dep11[1:]; d2[:, 1:] |= dep11[:, :-1]; d2[:, :-1] |= dep11[:, 1:]; dep11 = d2
def has11(x, y): r, c = y - Y0, x - X0; return 0 <= r < dep11.shape[0] and 0 <= c < dep11.shape[1] and dep11[r, c]
print("tuiles z11 retenues", int(dep11.sum()), "sur", dep11.size, flush=True)
def job_single(a):
    k, z, x, y = a
    if z == 11 and not has11(x, y): return (k, z, x, y, 0)
    b = make(k, z, x, y)
    if not b: return (k, z, x, y, 0)
    p = f"{OUT}/{k}/{z}/{x}"; os.makedirs(p, exist_ok=True); open(f"{p}/{y}.{EXT[k]}", "wb").write(b); return (k, z, x, y, len(b))
idx = {}; have = {"t": {}, "i": {}, "d": {}}
if __name__ == "__main__":
    from multiprocessing import Pool
    with Pool(4) as pool:
        for z in range(6, 12):
            xa, xb = int(tx(BB[0], z)), int(tx(BB[2], z)); ya, yb = int(ty(BB[3], z)), int(ty(BB[1], z)); idx[z] = [xa, xb, ya, yb]
            res = pool.map(job_single, [(k, z, x, y) for k in "tid" for x in range(xa, xb + 1) for y in range(ya, yb + 1)], chunksize=4)
            for k, zz, x, y, n in res:
                if n: have[k].setdefault(str(zz), []).append((x - xa) + (y - ya) * (xb - xa + 1))
            print("z", z, round(sum(r[4] for r in res) / 1e6, 1), "Mo", flush=True)
    json.dump({"tileSize": TS, "minzoom": 6, "maxzoom": 11, "bounds": BB, "range": idx, "have": have,
    "encoding": "terrarium", "codes": {"0": "mer", "1-6": "départements (ordre de climat.json)", "7": "autre territoire", "8": "eau (Sentinel-2 SCL)"},
    "sources": {"t": "Copernicus DEM GLO-30", "i": "Copernicus Sentinel-2 L2A (TCI), mosaïque d'été", "d": "IGN Admin Express COG 2018, Natural Earth, Sentinel-2 SCL"}},
    open(OUT + "/tiles.json", "w"), ensure_ascii=False)
    print("terminé")
