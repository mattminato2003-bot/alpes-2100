"""Alpes 2100 : télécharge dans /tmp/w les données brutes de l'essai d'hiver d'Isola 2000 (environ 5,5 Go).

Relief Mapterhorn, BD ORTHO HR et SPOT 2024 (Géoplateforme IGN), Sentinel-2 L2A des 24 et 26/01/2021 et du 26/09/2023 (sentinel-cogs, AWS).
Ordre : 15_hiver_isola_sources.py, puis 15_hiver_isola.py relief 15|14|13|12|11, 15_hiver_isola.py images 15 … 7,
15_hiver_isola.py nu 15 … 8, et 16_hiver_isola_relief.py."""
import os, shutil, time, urllib.request, urllib.error, concurrent.futures as cf
m = __import__("15_hiver_isola")
os.makedirs(m.W + "/dl", exist_ok=True); os.makedirs(m.W + "/s2", exist_ok=True)
S3 = "https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/"
SCENES = {"LP": "32/T/LP/2021/1/S2A_32TLP_20210126_1_L2A", "LQ": "32/T/LQ/2021/1/S2A_32TLQ_20210126_1_L2A",
          "LR": "32/T/LQ/2021/1/S2B_32TLQ_20210124_1_L2A", "GK": "31/T/GK/2021/1/S2B_31TGK_20210124_1_L2A",
          "GJ": "31/T/GJ/2021/1/S2B_31TGJ_20210124_1_L2A"}


def prendre(a):
    url, f = a
    if os.path.exists(f): return
    for k in range(5):
        try:
            q = urllib.request.Request(url, headers={"User-Agent": "tiles-client"})  # l'agent Python par défaut est refusé
            with urllib.request.urlopen(q, timeout=120) as r, open(f + ".part", "wb") as o: shutil.copyfileobj(r, o)
            os.rename(f + ".part", f); return
        except urllib.error.HTTPError as e:
            if e.code in (400, 404): open(f, "wb").close(); return  # tuile absente : fichier vide
        except OSError: pass
        time.sleep(1 + 2 * k)
    raise RuntimeError(url)


def ajouter(L, couche, z, b, marge, pas):
    x0, y0, x1, y1 = m.tuiles(b, z)
    x0, y0, x1, y1 = x0 // pas * pas - marge, y0 // pas * pas - marge, -(-x1 // pas) * pas + marge, -(-y1 // pas) * pas + marge
    for x in range(x0, x1):
        for y in range(y0, y1):
            if couche == "mapterhorn":
                L.append((f"https://tiles.mapterhorn.com/{z}/{x}/{y}.webp", f"{m.W}/dl/mapterhorn_{z}_{x}_{y}.webp"))
            else:
                L.append((f"https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER={couche}&STYLE=normal&TILEMATRIXSET=PM"
                          f"&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&FORMAT=image/jpeg", f"{m.W}/dl/{couche}_{z}_{x}_{y}.jpeg"))


L = []
ajouter(L, m.HR, 17, m.DET, 1, 4); ajouter(L, m.HR, 16, m.CORE, 1, 4)
ajouter(L, m.SPOT, 16, m.CORE, 1, 4); ajouter(L, m.SPOT, 15, m.MID, 1, 4)
ajouter(L, "mapterhorn", 16, m.DET, 1, 2); ajouter(L, "mapterhorn", 15, m.CORE, 6, 2); ajouter(L, "mapterhorn", 14, m.MID, 4, 2)
ajouter(L, "mapterhorn", 13, (6.8, 43.95, 7.5, 44.45), 2, 2); ajouter(L, "mapterhorn", 12, m.GRAND, 2, 2)
for z in (11, 10, 9, 8, 7): ajouter(L, "mapterhorn", z, m.GRAND, 1, 1)
SCENES |= {"E" + t: f"{z}/T/{t}/2023/9/S2A_{z}T{t}_20230926_0_L2A" for t, z in (("LP", 32), ("LQ", 32), ("GK", 31), ("GJ", 31))}  # sol sans neige
S = [(f"{S3}{p}/{b}.tif", f"{m.W}/s2/{t}_{b}.tif") for t, p in SCENES.items() for b in ("B02", "B03", "B04", "B11") if b != "B11" or t[0] != "E"]
with cf.ThreadPoolExecutor(20) as p: list(p.map(prendre, L))
with cf.ThreadPoolExecutor(4) as p: list(p.map(prendre, S))
print(len(L), "tuiles,", len(S), "bandes")
