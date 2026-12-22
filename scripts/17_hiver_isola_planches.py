"""Alpes 2100 : regroupe les tuiles de l'essai d'hiver en planches WebP de 2 048 px (moins de fichiers à publier).
Images : 2 × 2 tuiles de 1 024 px. Relief : 4 × 4 tuiles de 512 px, sans perte. Usage : après les scripts 15 et 16."""
import os, glob
from PIL import Image
from multiprocessing import Pool
W = "/tmp/w"; OUT = os.environ.get("HIVER_OUT", W + "/out"); DST = os.environ.get("HIVER_PLANCHES", W + "/planches")


def une(a):
    genre, z, X, Y = a; k, t = (2, 1024) if genre == "img" else (4, 512)
    im = Image.new("RGB", (2048, 2048), (128, 0, 0) if genre == "dem" else (205, 214, 224))
    for i in range(k):
        for j in range(k):
            f = f"{OUT}/{genre}/{z}/{X * k + i}_{Y * k + j}.webp"
            if os.path.exists(f): im.paste(Image.open(f), (i * t, j * t))
    f = f"{DST}/{genre[0]}{z}_{X}_{Y}.webp"
    im.save(f, quality=83, method=4) if genre == "img" else im.save(f, lossless=True, quality=50, method=3)


if __name__ == "__main__":
    os.makedirs(DST, exist_ok=True); L = set()
    for f in glob.glob(OUT + "/*/*/*.webp"):
        genre, z, n = f.split("/")[-3:]; x, y = map(int, n[:-5].split("_")); k = 2 if genre == "img" else 4
        if int(z) >= 8: L.add((genre, int(z), x // k, y // k))
    with Pool(4) as p: p.map(une, sorted(L), chunksize=1)
    print(len(L), "planches,", round(sum(os.path.getsize(f) for f in glob.glob(DST + "/*")) / 1e6), "Mo")
