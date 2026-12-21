"""Alpes 2100 : durée d'enneigement OBSERVÉE selon l'altitude et l'exposition (orientation des versants).

Source : classification de scène (SCL, 20 m) des produits Sentinel-2 L2A (ESA / Copernicus, bucket public sentinel-cogs
sur AWS), toutes les acquisitions des années hydrologiques 2017-2018 à 2024-2025 (1er août - 31 juillet).
Relief : MNT Copernicus GLO-30 (pente, exposition). Masque : ESA WorldCover 2021 (forêts, bâti, eau exclus : la neige sous
les arbres n'est pas visible du satellite).

Six secteurs de 30 km × 30 km, un par département des Alpes françaises, centrés sur un domaine skiable ou un massif.
Pour chaque secteur, chaque date et chaque classe (tranche de 100 m × exposition) : part enneigée parmi les pixels
dégagés (SCL 4, 5, 6, 11 ; 11 = neige). Les nuages (3, 8, 9, 10), les ombres et pixels sombres (2) et les non classés (7)
sont des absences d'observation. Durée annuelle = intégrale de la part enneigée sur l'année hydrologique (raccord linéaire
entre deux dates observées). Sortie : /tmp/expo/<secteur>.npz puis 13_exposition_synthese.py.
Usage : python3 scripts/12_exposition_s2.py [secteur ...]
"""
import os, re, sys, json, math, datetime as dt, concurrent.futures as cf, ssl, urllib.request
import numpy as np, rasterio
from rasterio.windows import from_bounds
from rasterio.warp import reproject, Resampling, transform as wtransform

CA = os.path.expanduser("~/.ccr/ca-bundle.crt")
if os.path.exists(CA):
    os.environ.setdefault("CURL_CA_BUNDLE", CA)
os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", CPL_VSIL_CURL_ALLOWED_EXTENSIONS=".tif",
                  GDAL_HTTP_MAX_RETRY="4", GDAL_HTTP_RETRY_DELAY="2", VSI_CACHE="FALSE")
ctx = ssl.create_default_context(cafile=CA) if os.path.exists(CA) else None
B = "https://sentinel-cogs.s3.us-west-2.amazonaws.com/"
OUT = os.environ.get("EXPO_OUT", "/tmp/expo"); os.makedirs(OUT, exist_ok=True)
HALF = 15000  # demi-côté du secteur (m)
ANNEES = range(2017, 2025)  # année hydrologique = année de début (août Y → juillet Y+1)

SECTEURS = {  # id : (nom, département, lon, lat, tuiles MGRS candidates)
    "chamonix": ("Chamonix-Mont-Blanc", "74", 6.885, 45.905, ["32TLR", "31TGL"]),
    "valthorens": ("Val Thorens - Trois Vallées", "73", 6.58, 45.30, ["31TGL", "32TLR", "32TLQ"]),
    "alpedhuez": ("L'Alpe d'Huez - Grandes Rousses", "38", 6.07, 45.09, ["31TGL", "31TGK"]),
    "serrechevalier": ("Serre Chevalier - Briançonnais", "05", 6.56, 44.94, ["31TGK", "32TLQ", "31TGL"]),
    "praloup": ("Pra-Loup - Ubaye", "04", 6.60, 44.37, ["31TGK", "32TLQ", "32TLP"]),
    "isola": ("Isola 2000 - Mercantour", "06", 7.15, 44.19, ["32TLP", "32TLQ"]),
    # ajouté pour l'immersion d'Avoriaz (Chablais, à 33 km de Chamonix) : même département, secteur distinct
    "avoriaz": ("Avoriaz - Portes du Soleil", "74", 6.775, 46.19, ["32TLS", "31TGM", "32TLR"]),
}
SECT = ["N", "NE", "E", "SE", "S", "SO", "O", "NO"]
Z0, NZ = 500, 44  # tranches de 100 m centrées sur 500 … 4 800 m
NA = 9  # 8 expositions + plat (pente < 10°)


def get(u):
    return urllib.request.urlopen(u, context=ctx, timeout=90).read().decode()


def lister(tuile):
    z, b, sq = tuile[:2], tuile[2], tuile[3:]
    out = []
    for y in range(2017, 2026):
        for m in range(1, 13):
            d0 = dt.date(y, m, 1)
            if d0 < dt.date(2017, 8, 1) or d0 > dt.date(2025, 7, 31):
                continue
            p = f"sentinel-s2-l2a-cogs/{z}/{b}/{sq}/{y}/{m}/"
            x = get(B + "?list-type=2&delimiter=/&prefix=" + p)
            out += re.findall(r"<Prefix>([^<]*L2A/)</Prefix>", x)
    return out


def grille(tuile, lon, lat):
    """Fenêtre du secteur dans la grille 20 m de la tuile ; None si le secteur déborde de la tuile."""
    p = lister_un(tuile)
    with rasterio.open("/vsicurl/" + B + p + "SCL.tif") as s:
        xs, ys = wtransform("EPSG:4326", s.crs, [lon], [lat])
        x, y = round(xs[0] / 20) * 20, round(ys[0] / 20) * 20
        l, b, r, t = s.bounds
        # le secteur est décalé (au plus 13 km) pour tenir dans la tuile ; la station reste dans le secteur
        x2 = min(max(x, l + 1000 + HALF), r - 1000 - HALF); y2 = min(max(y, b + 1000 + HALF), t - 1000 - HALF)
        dec = math.hypot(x2 - x, y2 - y)
        if dec > 13000:
            return None
        return s.crs, (x2 - HALF, y2 - HALF, x2 + HALF, y2 + HALF), -dec


_un = {}
def lister_un(tuile):
    if tuile not in _un:
        z, b, sq = tuile[:2], tuile[2], tuile[3:]
        x = get(B + f"?list-type=2&delimiter=/&prefix=sentinel-s2-l2a-cogs/{z}/{b}/{sq}/2024/1/")
        _un[tuile] = re.findall(r"<Prefix>([^<]*L2A/)</Prefix>", x)[0]
    return _un[tuile]


def relief(crs, bb):
    """MNT GLO-30, pente, exposition, masque WorldCover sur la grille 20 m du secteur."""
    W = H = int((bb[2] - bb[0]) / 20)
    tf = rasterio.Affine(20, 0, bb[0], 0, -20, bb[3])
    lo, la = wtransform(crs, "EPSG:4326", [bb[0], bb[2], bb[0], bb[2]], [bb[1], bb[1], bb[3], bb[3]])
    dem = np.full((H, W), np.nan, np.float32)
    for ilat in range(math.floor(min(la)), math.floor(max(la)) + 1):
        for ilon in range(math.floor(min(lo)), math.floor(max(lo)) + 1):
            n = f"Copernicus_DSM_COG_10_N{ilat:02d}_00_E{ilon:03d}_00_DEM"
            with rasterio.open(f"/vsicurl/https://copernicus-dem-30m.s3.amazonaws.com/{n}/{n}.tif") as s:
                tmp = np.full((H, W), np.nan, np.float32)
                reproject(rasterio.band(s, 1), tmp, dst_transform=tf, dst_crs=crs, dst_nodata=np.nan, resampling=Resampling.bilinear)
                dem = np.where(np.isnan(dem), tmp, dem)
    wc = np.zeros((H, W), np.uint8)
    for ilat in range(math.floor(min(la) / 3) * 3, math.floor(max(la) / 3) * 3 + 1, 3):
        for ilon in range(math.floor(min(lo) / 3) * 3, math.floor(max(lo) / 3) * 3 + 1, 3):
            u = f"https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_N{ilat:02d}E{ilon:03d}_Map.tif"
            with rasterio.open("/vsicurl/" + u) as s:
                tmp = np.zeros((H, W), np.uint8)
                reproject(rasterio.band(s, 1), tmp, dst_transform=tf, dst_crs=crs, dst_nodata=0, resampling=Resampling.mode)
                wc = np.where(wc == 0, tmp, wc)
    gy, gx = np.gradient(dem.astype(np.float64), 20.0)
    # gy : dérivée vers le bas de l'image (sud) ; la pente descend vers la direction opposée au gradient
    pente = np.degrees(np.arctan(np.hypot(gx, gy)))
    # azimut de la direction de plus grande descente (0 = nord, 90 = est)
    asp = (np.degrees(np.arctan2(-gx, gy)) + 360) % 360
    secteur = ((asp + 22.5) // 45).astype(np.int16) % 8
    secteur[pente < 10] = 8
    iz = np.floor((dem - (Z0 - 50)) / 100).astype(np.int16)
    ok = ~np.isnan(dem) & (iz >= 0) & (iz < NZ) & (pente <= 50) & np.isin(wc, [20, 30, 60, 70, 90, 100])
    cls = np.where(ok, iz * NA + secteur, -1).astype(np.int32)
    return dem, pente, asp, wc, cls, tf


def lire(args):
    p, crs, bb = args
    try:
        with rasterio.open("/vsicurl/" + B + p + "SCL.tif") as s:
            if s.crs != crs:
                return p, None
            w = from_bounds(*bb, transform=s.transform)
            a = s.read(1, window=w, boundless=True, fill_value=0)
        return p, a
    except Exception as e:
        return p, str(e)


def secteur(sid):
    nom, dep, lon, lat, tuiles = SECTEURS[sid]
    best = None
    for t in tuiles:
        g = grille(t, lon, lat)
        if g and (best is None or g[2] > best[1][2]):
            best = (t, g)
    t, (crs, bb, _) = best
    print(sid, "tuile", t, bb, flush=True)
    dem, pente, asp, wc, cls, tf = relief(crs, bb)
    np.savez_compressed(f"{OUT}/{sid}_relief.npz", dem=dem, pente=pente.astype(np.float32), asp=asp.astype(np.float32), wc=wc, cls=cls, bb=np.array(bb), crs=str(crs))
    scenes = lister(t)
    print(sid, len(scenes), "produits", flush=True)
    K = NZ * NA
    valide = cls >= 0
    cv = cls[valide]
    ntot = np.bincount(cv, minlength=K)
    dates, NS, NC = [], [], []
    with cf.ThreadPoolExecutor(16) as ex:
        for i, (p, a) in enumerate(ex.map(lire, [(p, crs, bb) for p in scenes])):
            if a is None or isinstance(a, str):
                if isinstance(a, str):
                    print("échec", p, a[:80], flush=True)
                continue
            v = a[valide]
            clair = np.isin(v, (4, 5, 6, 11))
            if clair.sum() < 0.02 * v.size:
                continue
            ns = np.bincount(cv[v == 11], minlength=K)
            nc = np.bincount(cv[clair], minlength=K)
            d = re.search(r"_(\d{8})_", p).group(1)
            dates.append(d); NS.append(ns.astype(np.int32)); NC.append(nc.astype(np.int32))
            if i % 100 == 0:
                print(sid, i, d, flush=True)
    o = np.argsort(dates)
    np.savez_compressed(f"{OUT}/{sid}.npz", dates=np.array(dates)[o], ns=np.array(NS)[o], nc=np.array(NC)[o], ntot=ntot,
                        tuile=t, bb=np.array(bb), crs=str(crs), produits=len(scenes))
    print(sid, "fini", len(dates), "dates utiles", flush=True)


if __name__ == "__main__":
    for sid in (sys.argv[1:] or list(SECTEURS)):
        if os.path.exists(f"{OUT}/{sid}.npz"):
            continue
        secteur(sid)
