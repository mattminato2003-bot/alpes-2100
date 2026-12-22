"""Alpes 2100 : tuiles de relief (terrarium, 512 px) de l'essai d'hiver d'Isola 2000, arrondies pour rester légères.
Usage : python3 16_hiver_isola_relief.py   (après 15_hiver_isola_sources.py)"""
import os, json
import numpy as np
from PIL import Image
from multiprocessing import Pool
m = __import__("15_hiver_isola")
Z = {14: (m.CORE, .25), 13: (m.MID, .5), 12: ((6.8, 43.95, 7.5, 44.45), 1), 11: (m.GRAND, 1), 10: (m.GRAND, 2), 9: (m.GRAND, 4), 8: (m.GRAND, 4), 7: (m.GRAND, 4)}


def une(a):
    z, x, y = a; q = Z[z][1]
    h = np.round(np.maximum(m.alti(z, x, y), 0) / q) * q + 32768
    e = np.floor(h); o = np.dstack([e // 256, e % 256, (h - e) * 256]).astype(np.uint8)
    d = f"{m.OUT}/dem/{z}"; os.makedirs(d, exist_ok=True)
    Image.fromarray(o).save(f"{d}/{x}_{y}.webp", lossless=True, quality=60, method=4)


if __name__ == "__main__":
    L = []
    for z, (b, q) in Z.items():
        x0, y0, x1, y1 = m.tuiles(b, z); L += [(z, x, y) for x in range(x0, x1) for y in range(y0, y1)]
    with Pool(3) as p: p.map(une, L, chunksize=4)
