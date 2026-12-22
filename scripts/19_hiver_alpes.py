"""Alpes 2100 : fonds d'hiver de toutes les Alpes françaises, pour la carte 3D de site/hiver/.

Trois images par tuile, en EPSG:3857, 512 px utiles + 1 px de bord (la carte les agrandit sans couture) :
  h/ l'hiver observé        Sentinel-2 L2A du 14/02/2019 (un seul passage, ciel clair de la Manche à la mer), ouest : 27/02/2019
  n/ le sol sans neige      Sentinel-2 L2A du 26/09/2023, ouest : 24/09/2023, remis sous la lumière du 14 février
  e/ le versant             décalage d'altitude équivalente (exposition, creux et bosses), codé 128 + m/3
Zoom 12 (13,5 m) dans les six départements et 12 km autour, zoom 11 et 10 sur le cadre régional, zooms 9 à 7 sur tout l'arc
(meilleures scènes de février 2019 et de septembre-octobre 2023, lues en basse résolution).
Usage : 19_hiver_alpes.py sources | relief | poids | loin H|E | tuiles <z> | index      (données brutes dans /tmp/w)
"""
import os, sys, math, json, re, time, shutil, importlib, urllib.request
import numpy as np
from concurrent.futures import ThreadPoolExecutor, ProcessPoolExecutor
from PIL import Image, ImageDraw
from scipy import ndimage as ndi
m = importlib.import_module("15_hiver_isola")

W, R = m.W, m.R
ICI = os.path.dirname(os.path.abspath(__file__))
OUT = os.environ.get("HIVER_OUT", os.path.join(ICI, "../site/hiver/t"))
S3 = "https://sentinel-cogs.s3.us-west-2.amazonaws.com/"
PLEINES = "31TGL 32TLR 32TLQ 31TGK 31TFK 31TFL 32TLS 31TGM 32TLP 31TGJ 31TFJ".split()  # à pleine résolution
JOURS = {"H": ("20190214", "20190227"), "E": ("20230926", "20230924")}
SOLEIL = (161.1, 29.5)  # azimut et hauteur, métadonnées du passage du 14/02/2019
REGION, ARC = (4.4, 43.2, 8.7, 46.95), (1.5, 41.5, 13.5, 48.5)
SECT = {"74": "chamonix", "73": "valthorens", "38": "alpedhuez", "05": "serrechevalier", "04": "praloup", "06": "isola"}
DEPS = ["74", "73", "38", "05", "04", "06"]  # ordre des codes 1 à 6 de l'atlas
MERC = (506503.68303888885, 5357746.958178199, 884989.9516833334, 5868929.46316788)  # grille indicative de l'atlas


def lire_url(u, essais=5):
    for k in range(essais):
        try:
            with urllib.request.urlopen(urllib.request.Request(u, headers={"User-Agent": "tiles-client"}), timeout=90) as r: return r.read()
        except urllib.error.HTTPError as e:
            if e.code in (400, 404): return b""
        except OSError: pass
        time.sleep(1 + 2 * k)
    raise RuntimeError(u)


def scenes(t, annee, mois):
    p = f"sentinel-s2-l2a-cogs/{int(t[:2])}/{t[2]}/{t[3:]}/{annee}/{mois}/"
    return re.findall(r"<Prefix>([^<]*_L2A/)</Prefix>", lire_url(f"{S3}?list-type=2&delimiter=/&prefix={p}").decode())


def meta(p):
    b = lire_url(S3 + p + p.split("/")[-2] + ".json")
    if not b: return None
    q = json.loads(b)["properties"]
    return q["eo:cloud_cover"], q.get("s2:nodata_pixel_percentage", 0), p


def sources():
    os.makedirs(W + "/a", exist_ok=True); L = []
    for g, js in JOURS.items():
        for t in PLEINES:
            for d in js:
                if d == js[1] and t not in ("31TFL", "31TFK", "31TGL"): continue  # l'ouest de l'Isère seulement
                c = [p for p in scenes(t, d[:4], int(d[4:6])) if d in p]
                for b in ("B02", "B03", "B04"):
                    f = f"{W}/a/{g}{'o' if d == js[1] else ''}_{t}_{b}.tif"
                    if c and not os.path.exists(f): L.append((S3 + c[-1] + b + ".tif", f))
    def un(a):
        with urllib.request.urlopen(a[0], timeout=120) as r, open(a[1] + ".p", "wb") as o: shutil.copyfileobj(r, o, 1 << 20)
        os.rename(a[1] + ".p", a[1])
    with ThreadPoolExecutor(8) as p: list(p.map(un, L))


# ---------- mosaïque lointaine, 153 m (zoom 9) ----------
def grille(z, b):
    x0, y0, x1, y1 = m.tuiles(b, z); T = 2 * R / 2**z
    return (x0, y0, x1, y1), (-R + x0 * T, R - y1 * T, -R + x1 * T, R - y0 * T)


def boucher(a, v):
    """Hors de toute scène (bord de l'arc) : couleur moyenne des environs, sans relief ni rayures."""
    p = (~v)[::8, ::8].astype(np.float32); d = sum(ndi.gaussian_filter(p, s) * c for s, c in ((6, 1), (25, .1), (90, .01))) + 1e-9
    for k in range(3):
        f = sum(ndi.gaussian_filter(a[k][::8, ::8] * p, s) * c for s, c in ((6, 1), (25, .1), (90, .01))) / d
        a[k] = np.where(v, ndi.zoom(f, 8, order=1)[:a.shape[1], :a.shape[2]], a[k])


def loin(g):
    import rasterio
    from rasterio.warp import reproject, Resampling, transform_bounds
    from rasterio.transform import from_bounds
    os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", CPL_VSIL_CURL_ALLOWED_EXTENSIONS=".tif", GDAL_HTTP_MAX_RETRY="4")
    T = [f"31T{c}{l}" for c in "CDEFG" for l in "FGHJKLMN"] + [f"32T{c}{l}" for c in "KLMNPQR" for l in "MNPQRSTU"] + [f"33T{c}{l}" for c in "TU" for l in "FGHJKLMN"]
    (x0, y0, x1, y1), bo = grille(9, ARC); H, L = (y1 - y0) * 512, (x1 - x0) * 512; tr = from_bounds(*bo, L, H)
    mois = {"H": ((2019, 2),), "E": ((2023, 9), (2023, 10))}[g]
    def choix(t):
        with ThreadPoolExecutor(4) as q: M = [r for r in q.map(meta, [p for a, n in mois for p in scenes(t, a, n)]) if r]
        jour = JOURS[g][0]  # le passage principal d'abord : même lumière partout où il existe
        M = [r for r in M if r[0] < 40]; M.sort(key=lambda r: -1000 if jour in r[2] else r[0] + .15 * r[1])
        return M[:4]
    with ThreadPoolExecutor(16) as p: C = list(p.map(choix, T))
    out = np.zeros((3, H, L), np.float32)
    def lire(a):
        p, b = a
        try:
            with rasterio.open("/vsicurl/" + S3 + p + b + ".tif", OVERVIEW_LEVEL=2) as s: return s.read(1).astype(np.float32), s.transform, s.crs
        except rasterio.RasterioIOError: return None
    for rang in range(4):
        Q = [c[rang][2] for c in C if len(c) > rang]
        with ThreadPoolExecutor(24) as p: D = list(p.map(lire, [(q, b) for q in Q for b in ("B04", "B03", "B02")]))
        for i in range(len(Q)):
            tri = D[i * 3:i * 3 + 3]
            if any(t is None for t in tri): continue
            q, ts, crs = tri[0]; e = transform_bounds(crs, "EPSG:3857", ts.c, ts.f + ts.e * q.shape[0], ts.c + ts.a * q.shape[1], ts.f)
            u = (bo[2] - bo[0]) / L; i0, i1 = max(0, int((e[0] - bo[0]) / u)), min(L, int((e[2] - bo[0]) / u) + 1); j0, j1 = max(0, int((bo[3] - e[3]) / u)), min(H, int((bo[3] - e[1]) / u) + 1)
            if i1 <= i0 or j1 <= j0: continue
            a = np.zeros((3, j1 - j0, i1 - i0), np.float32); tl = from_bounds(bo[0] + i0 * u, bo[3] - j1 * u, bo[0] + i1 * u, bo[3] - j0 * u, i1 - i0, j1 - j0)
            for k in range(3): reproject(tri[k][0], a[k], src_transform=tri[k][1], src_crs=tri[k][2], dst_transform=tl, dst_crs="EPSG:3857", src_nodata=0, dst_nodata=0, resampling=Resampling.bilinear)
            o = out[:, j0:j1, i0:i1]; ok = (o[0] == 0) & (a.min(0) > 0); o[:, ok] = a[:, ok] / 1e4
        print(g, rang, len(Q), "manque", round(float((out[0] == 0).mean()), 3), flush=True)
    v = out[0] == 0
    if v.any(): boucher(out, v)
    np.save(f"{W}/loin_{g}.npy", out.astype(np.float16))


# ---------- couverture ----------
def geo():
    return json.load(open(os.path.join(ICI, "../site/data/geo/departements.json")))


def anneaux(f):
    g = f["geometry"]; P = g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]
    return [r[0] for r in P]


def masque(z, marge):
    """Tuiles du zoom z touchant les six départements élargis de `marge` mètres."""
    (x0, y0, x1, y1), bo = grille(z, REGION); k = 16
    im = Image.new("L", ((x1 - x0) * k, (y1 - y0) * k)); d = ImageDraw.Draw(im)
    f = lambda lo, la: (((lo + 180) / 360 * 2**z - x0) * k, ((1 - math.asinh(math.tan(math.radians(la))) / math.pi) / 2 * 2**z - y0) * k)
    for ft in geo()["features"]:
        for r in anneaux(ft): d.polygon([f(*c[:2]) for c in r], fill=1)
    a = ndi.distance_transform_edt(np.asarray(im) == 0) * (2 * R / 2**z / k * .7) <= marge
    a = a.reshape(y1 - y0, k, x1 - x0, k).any((1, 3))
    return {(int(x0 + i), int(y0 + j)) for j, i in zip(*np.nonzero(a))}


def couverture(z):
    if z == 12: return masque(12, 12000)
    x0, y0, x1, y1 = m.tuiles(REGION if z >= 10 else ARC, z)
    return {(x, y) for x in range(x0, x1) for y in range(y0, y1)}


def relief():
    """Tuiles de relief nécessaires (Mapterhorn), avec la marge des ombres portées."""
    L = set()
    for z in range(7, 13):
        for x, y in couverture(z): L |= {(z, x + i, y + j) for i in (-1, 0, 1) for j in (-1, 0, 1)}
    os.makedirs(W + "/dl", exist_ok=True)
    def un(t):
        f = f"{W}/dl/mapterhorn_{t[0]}_{t[1]}_{t[2]}.webp"
        if not os.path.exists(f):
            b = lire_url("https://tiles.mapterhorn.com/%d/%d/%d.webp" % t); open(f, "wb").write(b)
    with ThreadPoolExecutor(24) as p: list(p.map(un, L))
    print(len(L), "tuiles de relief")


# ---------- calcul par blocs ----------
def lumiere(h, px):
    """Éclairement direct au soleil du 14 février, ombres portées comprises (même méthode que l'essai d'Isola)."""
    a, e = map(math.radians, SOLEIL); dx, dy = math.sin(a), -math.cos(a); t = px * math.tan(e); M = h.copy(); k = 1
    while k * px < 4200 and k < min(h.shape) // 2:
        i, j = round(k * dx), round(k * dy); d = math.hypot(i, j); S = np.full_like(M, -1e4)
        ys, yd = slice(max(0, -j), M.shape[0] - max(0, j)), slice(max(0, j), M.shape[0] - max(0, -j))
        xs, xd = slice(max(0, -i), M.shape[1] - max(0, i)), slice(max(0, i), M.shape[1] - max(0, -i))
        S[ys, xs] = M[yd, xd] - d * t; np.maximum(M, S, out=M); k *= 2
    vis = 1 - np.clip((M - h - .3) / (1.2 + px), 0, 1)
    gy, gx = np.gradient(ndi.gaussian_filter(h, .7), px); nn = 1 / np.sqrt(gx**2 + gy**2 + 1)
    return np.clip((-gx * dx * math.cos(e) - gy * dy * math.cos(e) + math.sin(e)) * nn, 0, 1) * vis


def reflectance(bo, forme, g, z):
    import rasterio
    from rasterio.warp import reproject, Resampling
    from rasterio.transform import from_bounds
    tr = from_bounds(*bo, forme[1], forme[0]); out = np.zeros((3,) + forme, np.float32)
    if z >= 10:
        for s in ("", "o"):
            for t in PLEINES:
                if not (out[0] == 0).any(): break
                f = f"{W}/a/{g}{s}_{t}_B04.tif"
                if not os.path.exists(f): continue
                with rasterio.open(f) as q: b = rasterio.warp.transform_bounds(q.crs, "EPSG:3857", *q.bounds)
                if b[0] > bo[2] or b[2] < bo[0] or b[1] > bo[3] or b[3] < bo[1]: continue
                a = np.zeros_like(out)
                for k, n in enumerate(("B04", "B03", "B02")):
                    with rasterio.open(f"{W}/a/{g}{s}_{t}_{n}.tif", **({} if z == 12 else {"OVERVIEW_LEVEL": 11 - z})) as q:
                        reproject(rasterio.band(q, 1), a[k], dst_transform=tr, dst_crs="EPSG:3857", src_nodata=0, dst_nodata=0, resampling=Resampling.average, warp_mem_limit=512)
                ok = (out[0] == 0) & (a.min(0) > 0); out[:, ok] = a[:, ok] / 1e4
    v = out[0] == 0
    if v.any():
        (x0, y0, x1, y1), bl = grille(9, ARC); L = np.load(f"{W}/loin_{g}.npy", mmap_mode="r"); a = np.zeros_like(out); p = (bl[2] - bl[0]) / L.shape[2]
        i0, i1 = max(0, int((bo[0] - bl[0]) / p) - 3), int((bo[2] - bl[0]) / p) + 4; j0, j1 = max(0, int((bl[3] - bo[3]) / p) - 3), int((bl[3] - bo[1]) / p) + 4
        q = L[:, j0:j1, i0:i1].astype(np.float32); ts = from_bounds(bl[0] + i0 * p, bl[3] - (j0 + q.shape[1]) * p, bl[0] + (i0 + q.shape[2]) * p, bl[3] - j0 * p, q.shape[2], q.shape[1])
        for k in range(3): reproject(q[k], a[k], src_transform=ts, src_crs="EPSG:3857", dst_transform=tr, dst_crs="EPSG:3857", resampling=Resampling.average if z < 9 else Resampling.bilinear)
        d = np.clip(ndi.distance_transform_edt(~v) / 24, 0, 1) if not v.all() else np.zeros(forme, np.float32)  # raccord en fondu
        out = np.where(out > 0, out * d + a * (1 - d), a).astype(np.float32)
    return out


_P = None
def poids_grille():
    global _P
    if _P is None: _P = np.load(W + "/poids.npy")
    return _P


def versant(h, px, bo):
    """Décalage d'altitude équivalente (m) : orientation observée par Sentinel-2, creux enneigés plus longtemps."""
    d = json.load(open(os.path.join(ICI, "../site/data/exposition.json")))["secteurs"]
    D = np.array([[d[SECT[c]]["decalage_retenu"].get(k) or 0 for k in ("N", "NE", "E", "SE", "S", "SO", "O", "NO")] for c in DEPS], np.float32)
    s = max(.6, 40 / px); l = ndi.gaussian_filter(h, s, truncate=2.5); gy, gx = np.gradient(l, px)
    pente = np.degrees(np.arctan(np.hypot(gx, gy))); w = np.clip((pente - 5) / 10, 0, 1); w = w * w * (3 - 2 * w)
    t = np.degrees(np.arctan2(-gx, gy)) % 360 / 45; k = np.floor(t).astype(int) % 8; f = t - np.floor(t)
    P = poids_grille(); H, L = h.shape
    X = bo[0] + (np.arange(L) + .5) / L * (bo[2] - bo[0]); Y = bo[3] - (np.arange(H) + .5) / H * (bo[3] - bo[1])
    u = np.clip((X - MERC[0]) / (MERC[2] - MERC[0]) * P.shape[2] - .5, 0, P.shape[2] - 1); v = np.clip((MERC[3] - Y) / (MERC[3] - MERC[1]) * P.shape[1] - .5, 0, P.shape[1] - 1)
    q = np.zeros_like(h)
    for i in range(6):
        p = ndi.map_coordinates(P[i], np.meshgrid(v[::8], u[::8], indexing="ij"), order=1); p = np.kron(p, np.ones((8, 8), np.float32))[:H, :L]
        if p.max() > 0: q += p * (D[i][k] * (1 - f) + D[i][(k + 1) % 8] * f)
    return q * w + np.clip((l - h) * 4, -90, 90)


def rendu(x): return m.rendu(x)


def bloc(a):
    z, X, Y, n, faire = a
    T = 2 * R / 2**z; G = 512 if z >= 10 else 32; N = n * 512 + 2 * G; u = T / 512
    bo = (-R + X * T - G * u, R - (Y + n) * T - G * u, -R + (X + n) * T + G * u, R - Y * T + G * u)
    lat = math.atan(math.sinh((bo[1] + bo[3]) / 2 / (R / math.pi))); px = u * math.cos(lat)
    q = math.ceil(G / 512); M = np.zeros(((n + 2 * q) * 512,) * 2, np.float32)
    for j in range(n + 2 * q):
        for i in range(n + 2 * q): M[j * 512:j * 512 + 512, i * 512:i * 512 + 512] = m.alti(z, X - q + i, Y - q + j)
    c = q * 512 - G; h = M[c:c + N, c:c + N]; del M
    dec = versant(h, px, bo); lum = m.modele(lumiere(h, px))
    H = rendu(reflectance(bo, (N, N), "H", z) * lum * .9)
    E = rendu(reflectance(bo, (N, N), "E", z) * (.35 + 1.75 * lum))
    for x, y in faire:
        j, i = G + (y - Y) * 512 - 1, G + (x - X) * 512 - 1; s = slice(j, j + 514), slice(i, i + 514)
        for g, b in (("h", H), ("n", E)):
            os.makedirs(f"{OUT}/{g}/{z}", exist_ok=True)
            Image.fromarray((b[(slice(None),) + s].transpose(1, 2, 0) * 255 + .5).astype(np.uint8)).save(f"{OUT}/{g}/{z}/{x}_{y}.webp", quality=77 if g == "h" else 70, method=4)
        e = ndi.zoom(np.clip(128 + dec[j + 1 - 2:j + 1 + 514, i + 1 - 2:i + 1 + 514] / 3, 0, 255).reshape(258, 2, 258, 2).mean((1, 3)), 1)
        os.makedirs(f"{OUT}/e/{z}", exist_ok=True); Image.fromarray((e + .5).astype(np.uint8)).save(f"{OUT}/e/{z}/{x}_{y}.webp", quality=55, method=4)
    return len(faire)


def tuiles(z):
    n = {12: 6, 11: 5, 10: 4}.get(z, 4); C = couverture(z); B = {}
    for x, y in C:
        if not os.path.exists(f"{OUT}/e/{z}/{x}_{y}.webp"): B.setdefault((x // n * n, y // n * n), []).append((x, y))
    t = time.time(); f = 0
    with ProcessPoolExecutor(4 if z != 12 else 3) as p:
        for k in p.map(bloc, [(z, X, Y, n, l) for (X, Y), l in sorted(B.items())]):
            f += k; print(z, f, "/", len(C), round(time.time() - t), "s", flush=True)


def poids():
    """Poids flous des six départements sur la grille indicative (raccord doux entre départements voisins)."""
    k = 3; L, H = 400 * k, 540 * k; P = []
    lab = Image.new("L", (L, H)); d = ImageDraw.Draw(lab)
    mx = lambda lo, la: ((lo * R / 180 - MERC[0]) / (MERC[2] - MERC[0]) * L, (MERC[3] - math.log(math.tan(math.pi / 4 + math.radians(la) / 2)) * R / math.pi) / (MERC[3] - MERC[1]) * H)
    for ft in geo()["features"]:
        for r in anneaux(ft): d.polygon([mx(*c[:2]) for c in r], fill=DEPS.index(ft["properties"]["code"]) + 1)
    a = np.asarray(lab); q = ndi.distance_transform_edt(a == 0, return_distances=False, return_indices=True); a = a[q[0], q[1]]
    P = np.stack([ndi.gaussian_filter((a == i + 1).astype(np.float32), 3000 / 220)[k // 2::k, k // 2::k] for i in range(6)]); P /= P.sum(0)
    np.save(W + "/poids.npy", P.astype(np.float32)); os.makedirs(OUT, exist_ok=True)
    Image.fromarray((np.concatenate([P[:3], P[3:]], 1).transpose(1, 2, 0) * 255 + .5).astype(np.uint8)).save(OUT + "/poids.png")


def index():
    I = {z: sorted(x * 65536 + y for x, y in couverture(z)) for z in range(7, 13)}
    for z in I: assert all(os.path.exists(f"{OUT}/{g}/{z}/{v >> 16}_{v & 65535}.webp") for v in I[z] for g in "hne"), z
    json.dump({"hiver": "2019-02-14", "sol": "2023-09-26", "z12": [[v >> 16, v & 65535] for v in I[12]], "cadres": {z: m.tuiles(REGION if z >= 10 else ARC, z) for z in range(7, 12)}}, open(OUT + "/index.json", "w"), separators=(",", ":"))


if __name__ == "__main__":
    globals()[sys.argv[1]](*[int(a) if a.isdigit() else a for a in sys.argv[2:]])
