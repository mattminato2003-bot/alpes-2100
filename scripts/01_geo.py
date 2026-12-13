"""
Alpes 2100 : préparation des données géographiques.

Entrées (téléchargées par scripts/00_telechargements.sh) :
  - Copernicus DEM GLO-90 (tuiles 1°x1°, N43-N46, E004-E007), AWS Open Data
  - Contours des départements IGN Admin Express COG 2018 (france-geojson, G. David)
  - Natural Earth 10m : frontières, rivières, lacs, villes

Sorties (dans app/) :
  - data/raster/index.png   : raster Web Mercator, R = département, G = tranche d'altitude (100 m), B = ombrage
  - data/raster/meta.json   : emprise du raster (lon/lat et Mercator)
  - data/raster/altitude.png : altitudes (m) sur la même grille, codées sur 16 bits (R = octet fort, G = octet faible)
  - data/geo/*.json (GeoJSON) : couches vectorielles simplifiées
  - data/surfaces.json      : superficie (km²) par département et tranche de 100 m
Usage : python3 scripts/01_geo.py
"""
import glob, json, math, os
import numpy as np
from PIL import Image
import rasterio
from rasterio.merge import merge
from rasterio.features import rasterize
from rasterio.warp import reproject, Resampling, transform_geom
from rasterio.transform import from_bounds
from shapely.geometry import shape, mapping, box

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DL = os.environ.get("ALPES_DL", "/tmp/dl")
APP = os.path.join(ROOT, "app")
OUT_GEO = os.path.join(APP, "data", "geo")
os.makedirs(OUT_GEO, exist_ok=True)
os.makedirs(os.path.join(APP, "data", "raster"), exist_ok=True)

DEPS = [("74", "Haute-Savoie", "FRK28"), ("73", "Savoie", "FRK27"), ("38", "Isère", "FRK24"),
        ("05", "Hautes-Alpes", "FRL02"), ("04", "Alpes-de-Haute-Provence", "FRL01"), ("06", "Alpes-Maritimes", "FRL03")]
CODES = [d[0] for d in DEPS]

# ---------------------------------------------------------------- MNT
files = sorted(glob.glob(os.path.join(DL, "dem", "*.tif")))
srcs = [rasterio.open(f) for f in files]
dem, dem_tf = merge(srcs, bounds=(4.2, 42.6, 8.3, 46.95))
dem = dem[0].astype(np.float32)
dem[dem < -100] = 0
RES = dem_tf.a  # degrés
print("MNT mosaïque", dem.shape, "pas", RES * 3600, "secondes d'arc")

def dem_at(lon, lat):
    c = (lon - dem_tf.c) / dem_tf.a; r = (lat - dem_tf.f) / dem_tf.e
    c0, r0 = int(math.floor(c)), int(math.floor(r)); fc, fr = c - c0, r - r0
    v = dem[r0:r0 + 2, c0:c0 + 2]
    return float(v[0, 0] * (1 - fc) * (1 - fr) + v[0, 1] * fc * (1 - fr) + v[1, 0] * (1 - fc) * fr + v[1, 1] * fc * fr)

def dem_max(lon, lat, km):
    dr = int(km / 111.32 / abs(dem_tf.e)) + 1; dc = int(km / (111.32 * math.cos(math.radians(lat))) / dem_tf.a) + 1
    c = int((lon - dem_tf.c) / dem_tf.a); r = int((lat - dem_tf.f) / dem_tf.e)
    win = dem[r - dr:r + dr + 1, c - dc:c + dc + 1]
    i = np.unravel_index(np.argmax(win), win.shape)
    return float(win[i]), lon + (i[1] - dc) * dem_tf.a, lat + (i[0] - dr) * dem_tf.e

# ---------------------------------------------------------------- départements
gdep = json.load(open(os.path.join(DL, "geo", "departements.geojson")))
deps_feat = {f["properties"]["code"]: f for f in gdep["features"]}
area_box = box(4.2, 42.6, 8.3, 46.95)
neigh = [f for f in gdep["features"] if shape(f["geometry"]).intersects(area_box)]

# superficies par tranche de 100 m, sur la grille du MNT (≈ 90 m), en km²
lab = rasterize([(f["geometry"], i + 1) for i, f in enumerate([deps_feat[c] for c in CODES])],
                out_shape=dem.shape, transform=dem_tf, fill=0, dtype="uint8")
lat_rows = dem_tf.f + (np.arange(dem.shape[0]) + 0.5) * dem_tf.e
R = 6371.0088
px_km2 = (R * math.radians(abs(dem_tf.e))) * (R * math.radians(dem_tf.a) * np.cos(np.radians(lat_rows)))
band = np.round(dem / 100).astype(int) * 100
surf = {}
for i, (code, nom, nuts) in enumerate(DEPS):
    m = lab == i + 1
    a = np.broadcast_to(px_km2[:, None], dem.shape)[m]
    b = band[m]
    tab = {}
    for bb in np.unique(b):
        tab[int(bb)] = round(float(a[b == bb].sum()), 2)
    surf[code] = {"total_km2": round(float(a.sum()), 1), "bandes": tab,
                  "alt_moy": round(float((dem[m] * a).sum() / a.sum())), "alt_max": round(float(dem[m].max()))}
    print(nom, surf[code]["total_km2"], "km²  alt. max MNT", surf[code]["alt_max"])
json.dump({"source": "Copernicus DEM GLO-90 (pas de 3 secondes d'arc) et contours IGN Admin Express COG 2018 ; altitude arrondie à la centaine de mètres, comme les tranches du jeu CDS",
           "departements": surf}, open(os.path.join(APP, "data", "surfaces.json"), "w"), ensure_ascii=False)

# ---------------------------------------------------------------- raster indicatif (Web Mercator)
LON0, LON1, LAT0, LAT1 = 4.55, 7.95, 43.30, 46.55
def merc(lon, lat):
    return lon * 20037508.34 / 180, math.log(math.tan(math.pi / 4 + math.radians(lat) / 2)) * 6378137
x0, y0 = merc(LON0, LAT0); x1, y1 = merc(LON1, LAT1)
W = 1200; H = int(round(W * (y1 - y0) / (x1 - x0)))
tf_m = from_bounds(x0, y0, x1, y1, W, H)
dem_m = np.zeros((H, W), np.float32)
reproject(dem, dem_m, src_transform=dem_tf, src_crs="EPSG:4326", dst_transform=tf_m, dst_crs="EPSG:3857", resampling=Resampling.average)
geoms_m = [(transform_geom("EPSG:4326", "EPSG:3857", deps_feat[c]["geometry"]), i + 1) for i, c in enumerate(CODES)]
others = [(transform_geom("EPSG:4326", "EPSG:3857", f["geometry"]), 7) for f in neigh if f["properties"]["code"] not in CODES]
lab_m = rasterize(others + geoms_m, out_shape=(H, W), transform=tf_m, fill=0, dtype="uint8")
# terres étrangères (Suisse, Italie) : Natural Earth pays
cty = json.load(open(os.path.join(DL, "geo", "ne_10m_admin_0_countries.geojson")))
foreign = [(transform_geom("EPSG:4326", "EPSG:3857", f["geometry"]), 1) for f in cty["features"]
           if f["properties"].get("ADM0_A3") in ("CHE", "ITA", "MCO") and shape(f["geometry"]).intersects(area_box)]
fmask = rasterize(foreign, out_shape=(H, W), transform=tf_m, fill=0, dtype="uint8")
lab_m[(lab_m == 0) & (fmask == 1)] = 7
# lacs
lakes = []
for fn in ["ne_10m_lakes.geojson", "ne_10m_lakes_europe.geojson"]:
    for f in json.load(open(os.path.join(DL, "geo", fn)))["features"]:
        s = shape(f["geometry"])
        if s.intersects(box(LON0, LAT0, LON1, LAT1)):
            lakes.append(f)
lmask = rasterize([(transform_geom("EPSG:4326", "EPSG:3857", f["geometry"]), 1) for f in lakes], out_shape=(H, W), transform=tf_m, fill=0, dtype="uint8")
lab_m[lmask == 1] = 8
# ombrage (azimut 315°, hauteur 45°, exagération 1,6)
ys = y1 - (np.arange(H) + 0.5) * (y1 - y0) / H
lat_m = np.degrees(2 * np.arctan(np.exp(ys / 6378137)) - math.pi / 2)
px = (x1 - x0) / W * np.cos(np.radians(lat_m))[:, None]
gy, gx = np.gradient(dem_m * 1.6)
gx = gx / px; gy = gy / px
slope = np.arctan(np.hypot(gx, gy)); aspect = np.arctan2(-gx, gy)
az, alt = math.radians(315), math.radians(45)
hs = np.sin(alt) * np.cos(slope) + np.cos(alt) * np.sin(slope) * np.cos(az - aspect)
hs = np.clip((hs + 0.05) * 255, 0, 255).astype(np.uint8)
bandidx = np.clip(np.round(dem_m / 100), 0, 48).astype(np.uint8)
img = np.dstack([lab_m, bandidx, hs])
Image.fromarray(img, "RGB").save(os.path.join(APP, "data", "raster", "index.png"), optimize=True)
h16 = np.clip(np.round(dem_m), 0, 65535).astype(np.uint16)
Image.fromarray(np.dstack([(h16 >> 8).astype(np.uint8), (h16 & 255).astype(np.uint8), np.zeros_like(hs)]), "RGB").save(os.path.join(APP, "data", "raster", "altitude.png"), optimize=True)
json.dump({"width": W, "height": H, "lon": [LON0, LON1], "lat": [LAT0, LAT1], "merc": [x0, y0, x1, y1],
           "codes_R": {"0": "mer ou hors zone", **{str(i + 1): d[1] for i, d in enumerate(DEPS)}, "7": "autre territoire", "8": "lac"},
           "G": "tranche d'altitude du MNT / 100 (arrondi)", "B": "ombrage du relief (0-255)",
           "source": "Copernicus DEM GLO-90, IGN Admin Express COG 2018, Natural Earth 10m"},
          open(os.path.join(APP, "data", "raster", "meta.json"), "w"), ensure_ascii=False)
print("raster", W, H)

# ---------------------------------------------------------------- tuiles Terrarium
def tile_bounds(x, y, z):
    n = 2 ** z
    lon0 = x / n * 360 - 180; lon1 = (x + 1) / n * 360 - 180
    lat0 = math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * (y + 1) / n))))
    lat1 = math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * y / n))))
    return lon0, lat0, lon1, lat1
def tile_xy(lon, lat, z):
    n = 2 ** z
    return int((lon + 180) / 360 * n), int((1 - math.log(math.tan(math.radians(lat)) + 1 / math.cos(math.radians(lat))) / math.pi) / 2 * n)
count = 0
for z in (range(5, 11) if os.environ.get("ALPES_TILES") == "1" else []):
    xa, ya = tile_xy(4.3, 46.8, z); xb, yb = tile_xy(8.2, 42.7, z)
    for x in range(xa, xb + 1):
        for y in range(ya, yb + 1):
            lo0, la0, lo1, la1 = tile_bounds(x, y, z)
            n = 2 ** z
            xs = (x + (np.arange(256) + 0.5) / 256) / n * 360 - 180
            yy = y + (np.arange(256) + 0.5) / 256
            las = np.degrees(np.arctan(np.sinh(np.pi * (1 - 2 * yy / n))))
            c = (xs - dem_tf.c) / dem_tf.a; r = (las - dem_tf.f) / dem_tf.e
            C, Rr = np.meshgrid(c, r)
            inside = (C >= 0) & (C < dem.shape[1] - 1) & (Rr >= 0) & (Rr < dem.shape[0] - 1)
            C = np.clip(C, 0, dem.shape[1] - 1.001); Rr = np.clip(Rr, 0, dem.shape[0] - 1.001)
            c0 = C.astype(int); r0 = Rr.astype(int); fc = C - c0; fr = Rr - r0
            h = (dem[r0, c0] * (1 - fc) * (1 - fr) + dem[r0, c0 + 1] * fc * (1 - fr) + dem[r0 + 1, c0] * (1 - fc) * fr + dem[r0 + 1, c0 + 1] * fc * fr)
            h = np.where(inside, np.round(h), 0) + 32768
            rgb = np.dstack([(h // 256), (h % 256), np.zeros_like(h)]).astype(np.uint8)
            d = os.path.join(APP, "terrain", str(z), str(x)); os.makedirs(d, exist_ok=True)
            Image.fromarray(rgb, "RGB").save(os.path.join(d, f"{y}.png"), optimize=True)
            count += 1
print("tuiles terrain", count)

# ---------------------------------------------------------------- couches vectorielles
def clip_fc(fc, bb, keep, simplify=0.0):
    out = []
    for f in fc["features"]:
        s = shape(f["geometry"])
        if not s.intersects(bb):
            continue
        s = s.intersection(bb)
        if simplify:
            s = s.simplify(simplify, preserve_topology=True)
        if s.is_empty:
            continue
        out.append({"type": "Feature", "properties": {k: f["properties"].get(k) for k in keep}, "geometry": mapping(s)})
    return {"type": "FeatureCollection", "features": out}
def rnd(o):
    if isinstance(o, float):
        return round(o, 5)
    if isinstance(o, (list, tuple)):
        return [rnd(v) for v in o]
    if isinstance(o, dict):
        return {k: rnd(v) for k, v in o.items()}
    return o
def save(name, fc, src):
    fc["metadata"] = src
    json.dump(rnd(fc), open(os.path.join(OUT_GEO, name.replace(".geojson", ".json")), "w"), ensure_ascii=False, separators=(",", ":"))
    print(name, len(fc["features"]), os.path.getsize(os.path.join(OUT_GEO, name.replace(".geojson", ".json"))) // 1024, "Ko")

bb = box(4.2, 42.6, 8.3, 46.95)
dfc = {"type": "FeatureCollection", "features": []}
for i, (code, nom, nuts) in enumerate(DEPS):
    s = shape(deps_feat[code]["geometry"]).simplify(0.001, preserve_topology=True)
    dfc["features"].append({"type": "Feature", "id": i + 1, "properties": {"code": code, "nom": nom, "nuts3": nuts, "idx": i + 1,
                            "surface_km2": surf[code]["total_km2"], "alt_max_mnt": surf[code]["alt_max"]}, "geometry": mapping(s)})
save("departements.geojson", dfc, {"source": "IGN Admin Express COG 2018 via france-geojson (G. David), simplifié à 0,001°", "licence": "Licence Ouverte Etalab 2.0"})
vfc = {"type": "FeatureCollection", "features": [{"type": "Feature", "properties": {"code": f["properties"]["code"], "nom": f["properties"]["nom"]},
       "geometry": mapping(shape(f["geometry"]).simplify(0.002, preserve_topology=True))} for f in neigh if f["properties"]["code"] not in CODES]}
save("departements_voisins.geojson", vfc, {"source": "IGN Admin Express COG 2018 via france-geojson", "licence": "Licence Ouverte Etalab 2.0"})
save("frontieres.geojson", clip_fc(json.load(open(os.path.join(DL, "geo", "ne_10m_admin_0_boundary_lines_land.geojson"))), bb, ["NAME"]),
     {"source": "Natural Earth 10m, admin 0 boundary lines, v5", "licence": "domaine public"})
riv = {"type": "FeatureCollection", "features": []}
for fn in ["ne_10m_rivers_lake_centerlines.geojson", "ne_10m_rivers_europe.geojson"]:
    riv["features"] += clip_fc(json.load(open(os.path.join(DL, "geo", fn))), bb, ["name", "name_fr", "scalerank"])["features"]
save("rivieres.geojson", riv, {"source": "Natural Earth 10m, rivers + lake centerlines et supplément Europe", "licence": "domaine public"})
lk = {"type": "FeatureCollection", "features": []}
for fn in ["ne_10m_lakes.geojson", "ne_10m_lakes_europe.geojson"]:
    lk["features"] += clip_fc(json.load(open(os.path.join(DL, "geo", fn))), bb, ["name", "name_fr"], 0.001)["features"]
save("lacs.geojson", lk, {"source": "Natural Earth 10m, lakes et supplément Europe", "licence": "domaine public"})
VILLES = {"74": [("Annecy", "préfecture"), ("Thonon-les-Bains", "sous-préfecture"), ("Bonneville", "sous-préfecture"), ("Saint-Julien-en-Genevois", "sous-préfecture"), ("Chamonix-Mont-Blanc", "commune")],
          "73": [("Chambéry", "préfecture"), ("Albertville", "sous-préfecture"), ("Saint-Jean-de-Maurienne", "sous-préfecture"), ("Bourg-Saint-Maurice", "commune"), ("Modane", "commune")],
          "38": [("Grenoble", "préfecture"), ("Vienne", "sous-préfecture"), ("La Tour-du-Pin", "sous-préfecture"), ("Bourg-d'Oisans", "commune")],
          "05": [("Gap", "préfecture"), ("Briançon", "sous-préfecture"), ("Embrun", "commune")],
          "04": [("Digne-les-Bains", "préfecture"), ("Barcelonnette", "sous-préfecture"), ("Castellane", "sous-préfecture"), ("Forcalquier", "sous-préfecture"), ("Manosque", "commune"), ("Sisteron", "commune")],
          "06": [("Nice", "préfecture"), ("Grasse", "sous-préfecture"), ("Saint-Martin-Vésubie", "commune")]}
villes = []
for code, lst in VILLES.items():
    fn = glob.glob(os.path.join(DL, "geo", f"communes-{code}-*.geojson"))[0]
    com = {f["properties"]["nom"]: f for f in json.load(open(fn))["features"]}
    for nom, role in lst:
        if nom not in com:
            print("commune introuvable", nom); continue
        pt = shape(com[nom]["geometry"]).representative_point()
        villes.append({"type": "Feature", "properties": {"nom": nom, "role": role, "dep": code, "insee": com[nom]["properties"]["code"], "alt_mnt": round(dem_at(pt.x, pt.y))},
                       "geometry": {"type": "Point", "coordinates": [round(pt.x, 5), round(pt.y, 5)]}})
save("villes.geojson", {"type": "FeatureCollection", "features": villes},
     {"source": "Communes IGN Admin Express COG 2018 (france-geojson) : point représentatif du contour communal ; rôle administratif ; altitude Copernicus DEM GLO-90 au point", "licence": "Licence Ouverte Etalab 2.0"})

# sommets : nom et position approximative ; altitude = maximum du MNT dans un rayon de 1 km
SOMMETS = [("Mont Blanc", 6.8652, 45.8326), ("Aiguille Verte", 6.9703, 45.9343), ("Barre des Écrins", 6.3597, 44.9222), ("La Meije", 6.3083, 45.0050),
           ("Mont Pelvoux", 6.3986, 44.8986), ("Grande Casse", 6.8277, 45.4056), ("Mont Pourri", 6.8669, 45.5303), ("Dent Parrachée", 6.7639, 45.2856),
           ("Mont Thabor", 6.5683, 45.1117), ("Grand Pic de Belledonne", 5.9900, 45.1658), ("Obiou", 5.8794, 44.7672), ("Grand Veymont", 5.5247, 44.8694),
           ("Chamechaude", 5.7883, 45.2881), ("Pointe Percée", 6.5578, 45.9603), ("Aiguille de Chambeyron", 6.8380, 44.5410), ("Mont Pelat", 6.6947, 44.2725),
           ("Cime du Gélas", 7.3889, 44.1258), ("Mont Viso", 7.0906, 44.6672)]
sm = []
for nom, lon, lat in SOMMETS:
    h, lo, la = dem_max(lon, lat, 1.0)
    sm.append({"type": "Feature", "properties": {"nom": nom, "alt_mnt": round(h)}, "geometry": {"type": "Point", "coordinates": [round(lo, 5), round(la, 5)]}})
    print("sommet", nom, round(h))
save("sommets.geojson", {"type": "FeatureCollection", "features": sm},
     {"source": "Noms et positions approchées : compilation ; position recalée et altitude = point le plus haut de Copernicus DEM GLO-90 dans un rayon de 1 km (le MNT à 90 m sous-estime les pointes)", "licence": "Copernicus DEM : licence GLO-90 libre"})

# stations : altitudes publiées par alti-mag.com (consulté le 11/12/2026) ; position approchée du village-station,
# conservée seulement si l'altitude du MNT au point est à moins de 200 m de l'altitude publiée de la station.
STATIONS = [  # nom, dep, lon, lat, alt station, alt min, alt max (alti-mag)
    ("Chamonix Mont-Blanc", "74", 6.8694, 45.9237, 1035, 1035, 3290), ("Avoriaz", "74", 6.7740, 46.1910, 1800, 974, 2276),
    ("Flaine", "74", 6.6900, 46.0060, 1600, 680, 2480), ("La Clusaz", "74", 6.4240, 45.9040, 1040, 1030, 2480),
    ("Megève", "74", 6.6170, 45.8570, 1100, 800, 2370), ("Les Gets", "74", 6.6700, 46.1590, 1200, 1200, 2200),
    ("Morzine", "74", 6.7090, 46.1790, 950, 1000, 2466), ("Châtel", "74", 6.8400, 46.2700, 1200, 1200, 2200),
    ("Les Contamines-Montjoie", "74", 6.7270, 45.8210, 1160, 1190, 2440), ("Saint-Gervais", "74", 6.7120, 45.8920, 800, 800, 2370),
    ("Samoëns", "74", 6.7270, 46.0830, 700, 680, 2480),
    ("Val Thorens", "73", 6.5800, 45.2975, 2300, 1100, 3230), ("Les Menuires", "73", 6.5380, 45.3230, 1850, 1100, 3230),
    ("Méribel", "73", 6.5660, 45.3960, 1450, 1100, 3230), ("Tignes", "73", 6.9060, 45.4680, 2100, 1550, 3450),
    ("Val d'Isère", "73", 6.9800, 45.4480, 1850, 1550, 3450), ("Les Arcs", "73", 6.7895, 45.5855, 1600, 1200, 3226),
    ("La Rosière", "73", 6.8510, 45.6270, 1850, 1200, 2790), ("Valloire", "73", 6.4290, 45.1650, 1430, 1430, 2750),
    ("Les Saisies", "73", 6.5310, 45.7580, 1650, 950, 2050), ("Bonneval-sur-Arc", "73", 7.0470, 45.3720, 1800, 1800, 3000),
    ("Val Cenis", "73", 6.9100, 45.2900, 1400, 1400, 2750), ("Pralognan-la-Vanoise", "73", 6.7210, 45.3810, 1410, 1420, 2350),
    ("La Toussuire", "73", 6.2900, 45.2560, 1700, 1100, 2591), ("Valmorel", "73", 6.4430, 45.4610, 1350, 1210, 2514),
    ("Aussois", "73", 6.7420, 45.2280, 1480, 1530, 2680),
    ("L'Alpe d'Huez", "38", 6.0700, 45.0920, 1860, 1250, 3330), ("Les 2 Alpes", "38", 6.1240, 45.0110, 1650, 1300, 3500),
    ("Chamrousse", "38", 5.8770, 45.1250, 1650, 1400, 2250), ("Villard-de-Lans", "38", 5.5530, 45.0710, 1030, 1150, 2050),
    ("Autrans", "38", 5.5430, 45.1750, 1040, 1200, 1610), ("Vaujany", "38", 6.0750, 45.1580, 1250, 1250, 3330),
    ("Serre Chevalier", "05", 6.5850, 44.9090, 1350, 1200, 2750), ("Montgenèvre", "05", 6.7250, 44.9320, 1850, 1800, 2590),
    ("Vars", "05", 6.6980, 44.5830, 1650, 1650, 2740), ("Risoul", "05", 6.6395, 44.6186, 1870, 1650, 2740),
    ("Les Orres", "05", 6.5520, 44.4930, 1650, 1550, 2700), ("Orcières Merlette", "05", 6.3260, 44.6930, 1830, 1850, 2725),
    ("Saint-Véran", "05", 6.8690, 44.7010, 2040, 1750, 2810), ("Puy-Saint-Vincent", "05", 6.4830, 44.8250, 1400, 1150, 2660),
    ("La Grave", "05", 6.3060, 45.0460, 1500, 1500, 3540),
    ("Pra-Loup", "04", 6.6030, 44.3710, 1630, 1630, 2570), ("Val d'Allos – La Foux", "04", 6.5700, 44.2960, 1800, 1630, 2570),
    ("Montclar", "04", 6.3440, 44.4000, 1350, 1350, 2460),
    ("Isola 2000", "06", 7.1570, 44.1870, 2000, 1820, 2603), ("Auron", "06", 6.9280, 44.2260, 1600, 1600, 2450),
    ("Valberg", "06", 6.9310, 44.0960, 1550, 1430, 2066)]
st, rej = [], []
for nom, dep, lon, lat, a, amin, amax in STATIONS:
    h = dem_at(lon, lat)
    rec = {"type": "Feature", "properties": {"nom": nom, "dep": dep, "alt_station": a, "alt_min": amin, "alt_max": amax, "alt_mnt": round(h),
           "classe": "basse" if a < 1200 else "moyenne" if a < 1800 else "haute"}, "geometry": {"type": "Point", "coordinates": [lon, lat]}}
    (st if abs(h - a) <= 200 else rej).append(rec)
for r in rej:
    print("station écartée (écart MNT)", r["properties"]["nom"], r["properties"]["alt_station"], r["properties"]["alt_mnt"])
save("stations.geojson", {"type": "FeatureCollection", "features": st},
     {"source": "Altitudes (station, bas et haut du domaine) : alti-mag.com, « Altitude des stations de ski des Alpes », consulté le 11/12/2026. Positions : coordonnées approchées du village-station, conservées seulement si l'altitude Copernicus DEM GLO-90 au point diffère de moins de 200 m de l'altitude publiée.",
      "ecartees": [r["properties"]["nom"] for r in rej]})
print("stations retenues", len(st), "écartées", len(rej))
