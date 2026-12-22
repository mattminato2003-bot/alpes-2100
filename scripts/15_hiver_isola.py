"""Alpes 2100 : imagerie d'hiver d'Isola 2000 (essai de rendu, hors site en ligne).

Principe : la couleur, la neige et les ombres viennent d'un vrai passage Sentinel-2 d'hiver (10 m) ; le détail fin vient
d'un modèle calculé à 0,9-3,4 m (relief IGN + photo aérienne IGN) éclairé avec LE MÊME soleil que le satellite.
    résultat = modèle fin × (Sentinel-2 lissé / modèle lissé)
À 10 m, l'image reste donc celle du satellite ; en dessous de 10 m, la texture est RECONSTRUITE (pas observée).

Sources : Sentinel-2 L2A du 26/01/2021 (32TLP, 32TLQ), complété à l’ouest par le 24/01/2021 (31TGK, 31TGJ, et 32TLQ nommée ici LR) ;
BD ORTHO HR (IGN) et, côté italien, SPOT 2024 (IGN/Airbus) ; relief Mapterhorn (RGE ALTI, etc.).
Usage : python3 15_hiver_isola.py relief|images|nu <niveau> [x y]   (données brutes dans /tmp/w, voir 15_hiver_isola_sources.py)
"""
import os, sys, math
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
import rasterio
from rasterio.warp import reproject, Resampling
from rasterio.transform import from_bounds
from multiprocessing import Pool

W = "/tmp/w"
OUT = os.environ.get("HIVER_OUT", W + "/out")
R = 20037508.342789244
SOLEIL_AZ, SOLEIL_EL = 160.34, 25.0  # centre de la scène, métadonnées du passage
DET = (7.095, 44.155, 7.215, 44.225); CORE = (7.04, 44.12, 7.24, 44.26); MID = (6.98, 44.08, 7.32, 44.32)
# niveau (tuile de sortie 1024 px) : emprise, zoom du relief (512 px), zoom photo (256 px)
NIV = {15: (DET, 16, 17), 14: (CORE, 15, 16), 13: (MID, 14, 15)}
GRAND = (6.2, 43.3, 8.1, 44.95)
LOIN = {12: ((6.8, 43.95, 7.5, 44.45), 13, None), 11: (GRAND, 12, None)}  # sans photo : Sentinel-2 et relief seulement
TOUS = {**NIV, **LOIN}  # les niveaux 10 à 7 sont des réductions du niveau 11
HR, SPOT = "HR.ORTHOIMAGERY.ORTHOPHOTOS", "ORTHOIMAGERY.ORTHO-SAT.SPOT.2024"


def tuiles(b, z):
    f = lambda lo, la: ((lo + 180) / 360 * 2**z, (1 - math.asinh(math.tan(math.radians(la))) / math.pi) / 2 * 2**z)
    x0, y0 = f(b[0], b[3]); x1, y1 = f(b[2], b[1])
    return int(x0), int(y0), int(x1) + 1, int(y1) + 1


def source(l, z, x, y, ext):
    c = f"{W}/dl/{l}_{z}_{x}_{y}.{ext}"
    return c if os.path.exists(c) and os.path.getsize(c) else None


def alti(z, x, y):
    """Tuile de relief 512 px ; à défaut, la tuile parente agrandie."""
    c = source("mapterhorn", z, x, y, "webp")
    if c:
        a = np.asarray(Image.open(c).convert("RGB")).astype(np.float32)
        return a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
    if z < 8:
        return np.zeros((512, 512), np.float32)
    p = np.pad(alti(z - 1, x // 2, y // 2), 1, mode="edge")
    i, j = (y % 2) * 256, (x % 2) * 256
    q = (np.arange(512) + .5) / 2 - .5
    return ndi.map_coordinates(p, np.meshgrid(i + 1 + q, j + 1 + q, indexing="ij"), order=1, output=np.float32)


def cadre(n):
    """Emprise de la mosaïque de relief en tuiles de sortie, avec une marge de 4 km pour les ombres portées."""
    b, zd, zo = TOUS[n]; x0, y0, x1, y1 = tuiles(b, n)
    m = math.ceil(4000 / (2 * R / 2**n * .717))
    return x0, y0, x1, y1, m


def relief(n):
    """Altitude, éclairement direct (ombres portées comprises) et ouverture du ciel, sur tout le niveau."""
    b, zd, zo = TOUS[n]; x0, y0, x1, y1, m = cadre(n)
    X0, Y0, nx, ny = x0 - m, y0 - m, x1 - x0 + 2 * m, y1 - y0 + 2 * m
    h = np.zeros((ny * 1024, nx * 1024), np.float32)
    for j in range(ny * 2):
        for i in range(nx * 2):
            h[j * 512:j * 512 + 512, i * 512:i * 512 + 512] = alti(zd, X0 * 2 + i, Y0 * 2 + j)
    print("mosaïque", n, h.shape, flush=True)
    px = 2 * R / 2**n / 1024 * math.cos(math.radians(44.19))
    a, e = math.radians(SOLEIL_AZ), math.radians(SOLEIL_EL)
    dx, dy = math.sin(a), -math.cos(a)  # vers le soleil, en pixels (y vers le bas)
    # horizon vers le soleil par doublement : M(p) = max sur k de h(p + k·d) − k·pas·tan(e)
    t = px * math.tan(e); M = np.roll(h, 0); k = 1
    while k * px < 4200:
        i, j = round(k * dx), round(k * dy); d = math.hypot(i, j)
        S = np.full_like(M, -1e4)
        ys = slice(max(0, -j), M.shape[0] - max(0, j)); yd = slice(max(0, j), M.shape[0] - max(0, -j))
        xs = slice(max(0, -i), M.shape[1] - max(0, i)); xd = slice(max(0, i), M.shape[1] - max(0, -i))
        S[ys, xs] = M[yd, xd] - d * t
        np.maximum(M, S, out=M); k *= 2
    cache = M - h  # hauteur d'ombre au-dessus du sol
    vis = 1 - np.clip((ndi.uniform_filter(cache, 3) - .3) / (1.2 + px), 0, 1); del M, S
    c = slice(m * 1024 - 64, (ny - m) * 1024 + 64), slice(m * 1024 - 64, (nx - m) * 1024 + 64)
    hc = h[c]
    gy, gx = np.gradient(ndi.gaussian_filter(hc, .7), px)
    nn = 1 / np.sqrt(gx**2 + gy**2 + 1)
    nl = (-gx * dx * math.cos(e) - gy * dy * math.cos(e) + math.sin(e)) * nn
    # creux et bosses à deux échelles (occlusion ambiante approchée)
    ao = 0
    for s in (6 / px, 40 / px):
        q = max(1, int(s // 4)); g = hc[::q, ::q] if q > 1 else hc
        l = ndi.gaussian_filter(g, s / q)
        if q > 1:
            l = ndi.zoom(l, (hc.shape[0] / l.shape[0], hc.shape[1] / l.shape[1]), order=1)
        ao = ao + np.clip((hc - l) / (s * px), -.5, .5)
    os.makedirs(W + "/rel", exist_ok=True)
    np.save(f"{W}/rel/{n}_dir.npy", (np.clip(nl, 0, 1) * vis[c]).astype(np.float16))
    np.save(f"{W}/rel/{n}_nz.npy", nn.astype(np.float16)); np.save(f"{W}/rel/{n}_ao.npy", ao.astype(np.float16))
    print("relief", n, h.shape, f"{px:.2f} m", "ombre", round(float((vis[c] < .5).mean()), 2))


HIVER, AUTOMNE = ("LP", "LQ", "LR", "GK", "GJ"), ("ELP", "ELQ", "EGK", "EGJ")  # 26/01/2021 ; 26/09/2023, sans neige


def s2(bornes, taille, jeu=HIVER):
    """Réflectances B04, B03, B02, B11 sur la grille demandée (EPSG:3857)."""
    x0, y0, x1, y1 = bornes; tr = from_bounds(x0, y0, x1, y1, taille[1], taille[0])
    bandes = ("B04", "B03", "B02", "B11")[:4 if jeu == HIVER else 3]
    out = np.zeros((len(bandes),) + taille, np.float32)
    for t in jeu:
        vide = out[0] == 0
        if not vide.any():
            break
        for k, b in enumerate(bandes):
            d = np.zeros(taille, np.float32)
            with rasterio.open(f"{W}/s2/{t}_{b}.tif") as s:
                reproject(rasterio.band(s, 1), d, dst_transform=tr, dst_crs="EPSG:3857", src_nodata=0, dst_nodata=0,
                          resampling=Resampling.cubic if taille[0] > 0 and (x1 - x0) / taille[1] < 20 else Resampling.average, warp_mem_limit=256)
            d = np.where(d > 0, np.maximum(d, 10) / 1e4, 0)
            if k == 0:
                ok = vide & (d > 0)
            out[k][ok] = d[ok]
    return out


def photo(n, x, y, g):
    """Photo aérienne de la tuile de sortie avec g px de marge ; SPOT là où la BD ORTHO n'existe pas."""
    zo = NIV[n][2]; N = 1024 + 2 * 256
    def mos(l, z):
        im = np.zeros((N, N, 3), np.uint8); ok = False
        for j in range(6):
            for i in range(6):
                c = source(l, z, x * 4 + i - 1, y * 4 + j - 1, "jpeg")
                if c:
                    im[j * 256:j * 256 + 256, i * 256:i * 256 + 256] = np.asarray(Image.open(c).convert("RGB")); ok = True
        return im, ok
    if n == 15:  # SPOT n'est chargé qu'au zoom 16 : agrandi
        im = Image.new("RGB", (N // 2, N // 2))
        for j in range(-1, 3):
            for i in range(-1, 3):
                c = source(SPOT, 16, x * 2 + i, y * 2 + j, "jpeg")
                if c: im.paste(Image.open(c).convert("RGB"), (128 + i * 256, 128 + j * 256))
        sp = np.asarray(im.resize((N, N), Image.BICUBIC))
    else:
        sp, _ = mos(SPOT, zo)
    a = sp.astype(np.float32) / 255
    if n >= 14:
        hr, ok = mos(HR, zo)
        if ok:
            trou = ndi.binary_dilation((hr.min(2) > 250) | (hr.max(2) == 0), iterations=1)
            trou = ndi.binary_opening(trou, iterations=4); w = 1 - np.clip(ndi.gaussian_filter(ndi.binary_dilation(trou, iterations=6).astype(np.float32), 4) * 2, 0, 1)
            a = a * (1 - w[..., None]) + hr.astype(np.float32) / 255 * w[..., None]
    k = 256 - g
    return a[k:N - k, k:N - k] ** 2.2


def lin(a, b, x): return np.clip((x - a) / (b - a), 0, 1)
def flou(a, s): return ndi.gaussian_filter(a, s, truncate=2.5)


def modele(direct):
    """Redonne le modelé : la correction de relief de Sentinel-2 L2A éclaircit les ombres et aplatit les versants."""
    return .37 + .14 * lin(0, .12, direct) + .56 * np.clip(direct, 0, 1) ** 1.1


def rendu(rgb):
    """Réflectance → image : exposition, épaule douce, gamma, teinte froide atténuée. Même courbe à tous les niveaux."""
    x = np.maximum(rgb - .002, 0)
    y = 1 - np.exp(-x * 1.38 - .30 * x * x)     # épaule : la neige au soleil garde son relief
    y = np.clip(y * 1.07 + .004, 0, 1) ** (1 / 1.95)
    y = y * np.array([.982, .996, 1.022], np.float32)[:, None, None]
    l = y.mean(0, keepdims=True)
    return np.clip(l + (y - l) * .72, 0, 1)


def ecrire(rgb, n, x, y, q=80, genre="img"):
    d = f"{OUT}/{genre}/{n}"; os.makedirs(d, exist_ok=True)
    Image.fromarray((rendu(rgb).transpose(1, 2, 0) * 255 + .5).astype(np.uint8)).save(f"{d}/{x}_{y}.webp", quality=q, method=4)


def composer(n, x, y):
    b, zd, zo = TOUS[n]; x0, y0, x1, y1, m = cadre(n); G = 64
    T = 2 * R / 2**n; px = T / 1024; pm = px * .717
    N = 1024 + 2 * G
    S = s2((-R + x * T - G * px, R - (y + 1) * T - G * px, -R + (x + 1) * T + G * px, R - y * T + G * px), (N, N))
    j, i = (y - y0) * 1024, (x - x0) * 1024
    lire = lambda k: np.load(f"{W}/rel/{n}_{k}.npy", mmap_mode="r")[j:j + N, i:i + N].astype(np.float32)
    direct, nz, ao = lire("dir"), lire("nz"), lire("ao")
    P = photo(n, x, y, G); pl = P.mean(2)
    # part enneigée à 10 m (indice de neige NDSI, valable aussi à l'ombre), puis répartition fine :
    # le sombre de la photo (arbres, rochers) et le raide se dégagent d'abord, jusqu'à retrouver la même part
    nd = (S[1] - S[3]) / np.maximum(S[1] + S[3], .01)
    lum = flou(S[:3].mean(0), 3 / pm); soleil = flou(direct, 5 / pm) > .08
    q = max(1, round(7 / pm)); env = 0
    for c, bas in ((soleil, .72), (~soleil, .33)):  # neige pleine de référence, au soleil et à l'ombre séparément
        e = flou(ndi.maximum_filter(np.where(c, lum, 0)[::q, ::q], int(90 / pm / q)), 40 / pm / q)
        e = ndi.zoom(e, (N / e.shape[0], N / e.shape[1]), order=1)
        env = env + c * np.maximum(e, bas)
    f = np.clip(lin(.0, .7, nd) * lin(.28, .80, lum / env), .01, .99)
    s = 14 / pm
    lp = np.log(pl + .02); mu = flou(lp, s); sd = np.sqrt(np.maximum(flou((lp - mu) ** 2, s), .02))
    raide = lin(.86, .45, nz)
    sc = np.clip((lp - mu) / sd, -2.2, 2.2) * .8 - (raide - flou(raide, s)) * 3.5 - (ao - flou(ao, s)) * 2.5
    from scipy.special import ndtri, expit
    neige = expit((sc + ndtri(np.clip(f, .01, .99)) * 1.3) * 2.2)
    sol = np.clip(P.transpose(2, 0, 1), .01, .6) * .75
    alb = np.array([.93, .94, .95], np.float32)[:, None, None] * neige + sol * (1 - neige)
    ciel = np.array([.13, .16, .21], np.float32)[:, None, None] * np.clip(1 + ao * 1.2, .5, 1.4) * (.5 + .5 * nz)
    M = alb * (np.array([1.0, .97, .92], np.float32)[:, None, None] * direct * 1.15 + ciel)
    s = 9.5 / pm; o = np.empty_like(M)
    for k in range(3):
        o[k] = M[k] * np.clip((flou(S[k], s * .45) + .004) / (flou(M[k], s) + .004), .3, 2.6)
    o *= modele(direct)
    ecrire(o[:, G:-G, G:-G], n, x, y, 78 if n == 15 else 80)


def nu(n, x, y):
    """Le même endroit SANS neige (Sentinel-2 du 26/09/2023 + photo aérienne), sous la lumière du 26 janvier."""
    G = 64 if n in NIV else 0; T = 2 * R / 2**n; px = T / 1024; N = 1024 + 2 * G; x0, y0, x1, y1, m = cadre(n)
    S = s2((-R + x * T - G * px, R - (y + 1) * T - G * px, -R + (x + 1) * T + G * px, R - y * T + G * px), (N, N), AUTOMNE)
    j, i = (y - y0) * 1024 + 64 - G, (x - x0) * 1024 + 64 - G
    lum = modele(np.load(f"{W}/rel/{n}_dir.npy", mmap_mode="r")[j:j + N, i:i + N].astype(np.float32))
    if (S[0] > 0).mean() < .02:
        S[:] = .12
    elif G:
        P = photo(n, x, y, G).transpose(2, 0, 1) + .022; s = 9.5 / (px * .717)
        # ombres bouchées de SPOT (noir sans détail) et zones hors de SPOT (blanc) : on garde la couleur Sentinel-2 et le modelé du relief
        nz, ao = (np.load(f"{W}/rel/{n}_{k}.npy", mmap_mode="r")[j:j + N, i:i + N].astype(np.float32) for k in ("nz", "ao"))
        pl = P.mean(0); vu = lin(.045, .075, ndi.uniform_filter(pl, 5)) * ~ndi.binary_dilation(ndi.binary_opening(pl > .98, iterations=3), iterations=7)
        vu = flou(vu, 2.5)
        P = P * vu + .13 * np.clip(nz ** 1.5 * (1 + ao), .3, 1.6) * (1 - vu)
        S = np.stack([P[k] * np.clip((flou(S[k], s * .45) + .004) / (flou(P[k], s) + .004), .15, 5) for k in range(3)])
    # exposition plus ouverte que pour la neige : sinon le sol nu, trois fois plus sombre, paraît nocturne
    ecrire((S * (.35 + 1.75 * lum))[:, G:N - G, G:N - G], n, x, y, 76, "nu")


# décalage d'altitude équivalente observé par versant (N, NE … NO), site/data/exposition.json, secteur Isola 2000
def decalages():
    import json
    d = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../site/data/exposition.json")))["secteurs"]["isola"]["decalage_retenu"]
    return [d.get(k) or 0 for k in ("N", "NE", "E", "SE", "S", "SO", "O", "NO")]


def altitude_eq(z, x, y):
    """Tuile 512 px : altitude équivalente pour la neige (altitude + versant + creux et parois), codée (h - 800) / 9 m."""
    h = np.block([[alti(z, x + i, y + j) for i in (-1, 0, 1)] for j in (-1, 0, 1)])[384:1152, 384:1152]
    pm = 2 * R / 2**z / 512 * .717
    l = ndi.gaussian_filter(h, max(.5, 40 / pm), truncate=2); gy, gx = np.gradient(l, pm)
    pente = np.degrees(np.arctan(np.hypot(gx, gy))); w = lin(5, 20, pente)
    t = np.degrees(np.arctan2(-gx, gy)) % 360 / 45; k = np.floor(t).astype(int) % 8; f = t - np.floor(t); d = np.array(decalages(), np.float32)
    fin = ndi.gaussian_filter(h, max(.5, 5 / pm)); gy, gx = np.gradient(fin, pm)
    raide = lin(42, 62, np.degrees(np.arctan(np.hypot(gx, gy))))
    q = h + (d[k] * (1 - f) + d[(k + 1) % 8] * f) * w + np.clip((l - h) * 5, -110, 110) - 260 * raide
    return np.clip(np.round((q - 800) / 9), 0, 255).astype(np.uint8)[128:640, 128:640]


def eq(n, x, y):
    if n == 15:
        a = np.asarray(Image.fromarray(altitude_eq(14, x // 2, y // 2)).resize((1024, 1024), Image.BICUBIC))[y % 2 * 512:y % 2 * 512 + 512, x % 2 * 512:x % 2 * 512 + 512]
    else:
        a = altitude_eq(n, x, y)
    os.makedirs(f"{OUT}/eq/{n}", exist_ok=True); Image.fromarray(a).save(f"{OUT}/eq/{n}/{x}_{y}.png")


def loin(n, x, y):
    T = 2 * R / 2**n
    S = s2((-R + x * T, R - (y + 1) * T, -R + (x + 1) * T, R - y * T), (1024, 1024))
    if (S[0] > 0).mean() <= .002:  # hors de toute scène : gris de brume, sans relief
        ecrire(np.full((3, 1024, 1024), .55, np.float32), n, x, y, 60)
    else:
        v = S[0] == 0
        if v.any():  # hors des scènes : couleur du bord le plus proche, noyée dans la brume
            q = ndi.distance_transform_edt(v, return_distances=False, return_indices=True); S = S[:, q[0], q[1]]
        x0, y0, x1, y1, m = cadre(n); j, i = (y - y0) * 1024 + 64, (x - x0) * 1024 + 64
        ecrire(S[:3] * modele(np.load(f"{W}/rel/{n}_dir.npy", mmap_mode="r")[j:j + 1024, i:i + 1024].astype(np.float32)), n, x, y, 80)


def reduire(n, genre="img"):
    """Niveaux 10 à 7 : moyenne 2 × 2 du niveau supérieur."""
    import glob
    P = {tuple(int(v) // 2 for v in os.path.basename(f)[:-5].split("_")) for f in glob.glob(f"{OUT}/{genre}/{n + 1}/*.webp")}
    os.makedirs(f"{OUT}/{genre}/{n}", exist_ok=True)
    for x, y in P:
        im = Image.new("RGB", (2048, 2048), (205, 214, 224))
        for k in range(4):
            c = f"{OUT}/{genre}/{n + 1}/{2 * x + k % 2}_{2 * y + k // 2}.webp"
            if os.path.exists(c): im.paste(Image.open(c), (k % 2 * 1024, k // 2 * 1024))
        im.resize((1024, 1024), Image.BOX).save(f"{OUT}/{genre}/{n}/{x}_{y}.webp", quality=82, method=4)


def tache(a): (composer if a[0] in NIV else loin)(*a)
def tache_nu(a): nu(*a) or eq(*a)


if __name__ == "__main__":
    if sys.argv[1] == "relief":
        relief(int(sys.argv[2]))
    else:
        n = int(sys.argv[2])
        if n < 11:
            reduire(n, "nu" if sys.argv[1] == "nu" else "img")
            if sys.argv[1] == "nu":
                [eq(n, *map(int, f[:-5].split("_"))) for f in os.listdir(f"{OUT}/nu/{n}")]
            sys.exit()
        if len(sys.argv) > 4:
            (tache_nu if sys.argv[1] == "nu" else tache)((n, int(sys.argv[3]), int(sys.argv[4])))
        else:
            x0, y0, x1, y1 = tuiles(TOUS[n][0], n)
            with Pool(4) as p:
                p.map(tache_nu if sys.argv[1] == "nu" else tache, [(n, x, y) for x in range(x0, x1) for y in range(y0, y1)], chunksize=1)
