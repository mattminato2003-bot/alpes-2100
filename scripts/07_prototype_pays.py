"""Lot 1 : contours servant à découper les orthophotos du prototype (site/prototype/data/pays.json).

France : départements alpins et voisins d'ADMIN EXPRESS COG (IGN, service WFS de la Géoplateforme, licence
ouverte Etalab 2.0), fusionnés puis simplifiés à 0,00004° (≈ 4 m).
Suisse : Natural Earth 1:10m Admin 0 (domaine public).
Dépendances : shapely. Réseau : data.geopf.fr et raw.githubusercontent.com.
"""
import json, urllib.request
from shapely.geometry import shape, mapping, box, MultiPolygon, Polygon
from shapely.ops import unary_union

DEPS = ['74', '73', '38', '05', '04', '06', '01', '26', '83', '84', '13', '39', '25', '90', '68']
WFS = ("https://data.geopf.fr/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature"
       "&TYPENAMES=ADMINEXPRESS-COG.LATEST:departement&OUTPUTFORMAT=application/json&SRSNAME=EPSG:4326"
       "&CQL_FILTER=code_insee='{}'")
NE = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_0_countries.geojson"
get = lambda u: json.load(urllib.request.urlopen(u, timeout=300))
rnd = lambda o: [rnd(x) for x in o] if isinstance(o[0], (list, tuple)) else [round(o[0], 5), round(o[1], 5)]

fr = unary_union([shape(get(WFS.format(c))['features'][0]['geometry']) for c in DEPS])
fr = fr.buffer(0.0002).buffer(-0.0002).intersection(box(3.5, 42.8, 8.5, 48.2)).simplify(0.00004)
fr = MultiPolygon([Polygon(p.exterior.coords) for p in (fr.geoms if fr.geom_type == 'MultiPolygon' else [fr]) if p.area > 1e-4])

ch = next(f for f in get(NE)['features'] if f['properties']['ADM0_A3'] == 'CHE')
out = {'type': 'FeatureCollection',
       'source': "France : IGN ADMIN EXPRESS COG (WFS Géoplateforme, Etalab 2.0), départements alpins et voisins fusionnés, "
                 "simplifiés à 0,00004° (≈4 m) ; Suisse : Natural Earth 1:10m (domaine public)",
       'features': [{'type': 'Feature', 'properties': {'iso': 'CHE'}, 'geometry': {'type': ch['geometry']['type'], 'coordinates': rnd(ch['geometry']['coordinates'])}},
                    {'type': 'Feature', 'properties': {'iso': 'FRA'}, 'geometry': {'type': 'MultiPolygon', 'coordinates': rnd(mapping(fr)['coordinates'])}}]}
json.dump(out, open('site/prototype/data/pays.json', 'w'), separators=(',', ':'))
print('site/prototype/data/pays.json écrit')
