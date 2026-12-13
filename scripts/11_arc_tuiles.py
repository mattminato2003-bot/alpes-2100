"""Alpes 2100 v4 : tuiles WebP 512 px du fond Sentinel-2 continu (z5 à z10) à partir de la mosaïque de 10_arc_mosaique.py.
Traitement identique partout : courbe gamma 0,92 (comme la v3), eau (classe SCL 6 de la scène retenue) teintée
d'un bleu profond uniforme pour effacer les différences de reflet entre scènes, bord adouci sur 3 pixels.
Sortie : site/v4/tiles/s2/{z}/{x}/{y}.webp + site/v4/tiles/s2/index.json"""
import json, os, numpy as np
from PIL import Image, ImageFilter
# Variante z11 (Alpes hors France et Suisse, sans pyramide) : ARC_IN=/tmp/arc11 ARC_TILES=s2hi
A = os.environ.get("ARC_IN", "/tmp/arc"); OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "site", "v4", "tiles", os.environ.get("ARC_TILES", "s2"))
g = json.load(open(A + "/grid.json")); TS = g["ts"]; Z = g["z"]
img = np.load(A + "/mosaic.npy", mmap_mode="r"); wat = np.load(A + "/water.npy", mmap_mode="r"); fil = np.load(A + "/filled.npy", mmap_mode="r")
LUT = np.clip(255 * (np.linspace(0, 1, 256) ** 0.92), 0, 255).astype(np.uint8)
SEA = np.array([16, 36, 56], np.float32)
EDGE = np.array([84, 86, 60], np.float32)  # teinte moyenne des terres de la mosaïque (aussi couleur de fond de la carte)
nx, ny = g["x1"] - g["x0"] + 1, g["y1"] - g["y0"] + 1
# niveau courant : tableau réduit gardé en mémoire pour construire les niveaux inférieurs (z9 = 1/2, ... z5 = 1/32)
low = np.zeros((ny * TS // 2, nx * TS // 2, 3), np.uint8)
def save(z, x, y, a):
    p = f"{OUT}/{z}/{x}"; os.makedirs(p, exist_ok=True)
    Image.fromarray(a).save(f"{p}/{y}.webp", quality=80, method=4)
n = 0
for j in range(ny):
    for i in range(nx):
        sl = (slice(j * TS - 3 if j else 0, (j + 1) * TS + 3), slice(i * TS - 3 if i else 0, (i + 1) * TS + 3))
        o = LUT[np.asarray(img[sl])]; w = np.asarray(wat[sl]).astype(np.uint8) * 255; f = np.asarray(fil[sl])
        if not f.any(): continue
        if f.any() and not f.all(): o[~f] = o[f].mean(0)
        a = np.asarray(Image.fromarray(w).filter(ImageFilter.GaussianBlur(1.5)), np.float32)[..., None] / 255 * .82
        o = (o * (1 - a) + SEA * a).astype(np.uint8)
        oy, ox = (3 if j else 0), (3 if i else 0); o = o[oy:oy + TS, ox:ox + TS]
        save(Z, g["x0"] + i, g["y0"] + j, o)
        low[j * TS // 2:(j + 1) * TS // 2, i * TS // 2:(i + 1) * TS // 2] = np.asarray(Image.fromarray(o).resize((TS // 2, TS // 2), Image.LANCZOS)); n += 1
print("z", Z, n, flush=True)
if Z != 10:  # variante : un seul niveau
    json.dump({"minzoom": Z, "maxzoom": Z, "bounds": g["bbox"], "tileSize": TS, "source": "Copernicus Sentinel-2 L2A (ESA), image TCI, été 2022-2025, aperçus des COG sentinel-cogs (AWS Open Data), mosaïque Alpes 2100", "scenes": len(g["scenes"])}, open(OUT + "/index.json", "w"), ensure_ascii=False)
    raise SystemExit
cur, x0, y0 = low, g["x0"], g["y0"]
for z in range(Z - 1, 4, -1):
    # origine du tableau courant au niveau z : x0/2 ; on recale sur une grille de tuiles entières
    sx, sy = x0 / 2, y0 / 2; ox, oy = int((sx - int(sx)) * TS), int((sy - int(sy)) * TS)
    tx0, ty0 = int(sx), int(sy); H, W = cur.shape[:2]
    canv = np.zeros((oy + H + TS, ox + W + TS, 3), np.uint8); canv[oy:oy + H, ox:ox + W] = cur
    mk = np.zeros(canv.shape[:2], bool); mk[oy:oy + H, ox:ox + W] = True
    nty, ntx = (oy + H + TS - 1) // TS, (ox + W + TS - 1) // TS
    for j in range(nty):
        for i in range(ntx):
            t = canv[j * TS:(j + 1) * TS, i * TS:(i + 1) * TS]; m = mk[j * TS:(j + 1) * TS, i * TS:(i + 1) * TS]
            if t.shape[:2] != (TS, TS) or not m.any(): continue
            if not m.all():  # bord de l'arc : fondu vers la teinte moyenne du paysage (pas de bord net ni de liseré sombre)
                fa = np.asarray(Image.fromarray(m.astype(np.uint8) * 255).filter(ImageFilter.GaussianBlur(18)), np.float32)[..., None] / 255
                fa = np.minimum(fa * 2, 1) * m[..., None]
                t = (t * fa + EDGE * (1 - fa)).astype(np.uint8)
            save(z, tx0 + i, ty0 + j, t)
    canv = canv[:nty * TS, :ntx * TS]
    cur = np.asarray(Image.fromarray(np.ascontiguousarray(canv)).resize((ntx * TS // 2, nty * TS // 2), Image.LANCZOS)); x0, y0 = tx0, ty0
    print("z", z, nty * ntx, flush=True)
json.dump({"minzoom": 5, "maxzoom": Z, "bounds": g["bbox"], "tileSize": TS,
           "source": "Copernicus Sentinel-2 L2A (ESA), image TCI, été 2022-2025, aperçus des COG sentinel-cogs (AWS Open Data), mosaïque Alpes 2100",
           "scenes": len(g["scenes"])}, open(OUT + "/index.json", "w"), ensure_ascii=False)
