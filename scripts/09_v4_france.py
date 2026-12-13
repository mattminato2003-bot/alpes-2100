"""Alpes 2100 v4 : contour précis de la France (régions métropolitaines d'ADMIN EXPRESS COG, IGN, WFS Géoplateforme,
Etalab 2.0) restreint à l'arc alpin élargi, pour découper l'orthophoto IGN. Contour suisse : Natural Earth 1:10m.
Sortie : site/v4/data/pays.json. Usage : python3 scripts/09_v4_france.py /chemin/regions.json"""
import json, sys, urllib.request
from shapely.geometry import shape, mapping, box, MultiPolygon, Polygon
from shapely.ops import unary_union
src = sys.argv[1] if len(sys.argv) > 1 else None
WFS = ("https://data.geopf.fr/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=ADMINEXPRESS-COG.LATEST:region"
       "&OUTPUTFORMAT=application/json&SRSNAME=EPSG:4326&PROPERTYNAME=code_insee,nom_officiel,geometrie")
d = json.load(open(src)) if src else json.load(urllib.request.urlopen(WFS, timeout=600))
METRO = {'93', '84', '76', '28', '32', '24', '44', '11', '27', '52', '75', '53', '94'}
# Chaque région est d'abord découpée sur l'arc élargi et simplifiée (≈5 m), puis fusionnée : l'union directe
# des géométries complètes dépasse la mémoire disponible.
BOX = box(4.3, 42.8, 8.3, 47.9); parts = []  # emprise où l'orthophoto IGN est affichée
for f in d['features']:
    if f['properties']['code_insee'] not in METRO: continue
    g = shape(f['geometry'])
    if g.intersects(BOX): parts.append(g.intersection(BOX).simplify(0.0001).buffer(0.0002))
    f['geometry'] = None
del d
fr = unary_union(parts).buffer(-0.0002).buffer(0)
# Le trait de côte n'a pas besoin d'être précis (l'orthophoto IGN couvre aussi la mer littorale) : la frange
# méditerranéenne à l'ouest de Monaco (4,3–7,40° E, < 43,8° N, uniquement France et mer) est ajoutée en bloc.
fr = unary_union([fr, box(4.3, 42.8, 7.40, 43.8)]).buffer(0)
polys = [Polygon(p.exterior.coords).buffer(0) for p in (fr.geoms if fr.geom_type == 'MultiPolygon' else [fr]) if p.area > 2e-5]
rnd = lambda o: [rnd(x) for x in o] if isinstance(o[0], (list, tuple)) else [round(o[0], 5), round(o[1], 5)]
ne = json.load(urllib.request.urlopen("https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_0_countries.geojson", timeout=300))
ch = next(f for f in ne['features'] if f['properties']['ADM0_A3'] == 'CHE')
out = {'type': 'FeatureCollection',
       'source': "France : IGN ADMIN EXPRESS COG, régions métropolitaines (WFS Géoplateforme, Etalab 2.0), restreintes à 4,3–8,3° E × 42,8–47,9° N et simplifiées à 0,0001° (≈10 m) ; Suisse : Natural Earth 1:10m (domaine public)",
       'features': [{'type': 'Feature', 'properties': {'iso': 'CHE'}, 'geometry': {'type': ch['geometry']['type'], 'coordinates': rnd(ch['geometry']['coordinates'])}},
                    {'type': 'Feature', 'properties': {'iso': 'FRA'}, 'geometry': {'type': 'MultiPolygon', 'coordinates': rnd(mapping(MultiPolygon(polys))['coordinates'])}}]}
json.dump(out, open('/home/user/alpes-2100/site/v4/data/pays.json', 'w'), separators=(',', ':'))
print(len(polys), sum(len(p.exterior.coords) for p in polys))
