"""Alpes 2100 v4 : scènes Sentinel-2 L2A (juillet-septembre 2022-2025) sur tout l'arc alpin
(1,5-13,5° E, 41,5-48,5° N), pour un fond d'image continu. Sortie : /tmp/arc/scenes.json.
Source : bucket AWS Open Data sentinel-cogs (Element 84), métadonnées STAC de chaque produit."""
import json, re, os, ssl, urllib.request, concurrent.futures as cf
import numpy as np, mgrs
B = "https://sentinel-cogs.s3.us-west-2.amazonaws.com/"
ctx = ssl.create_default_context(cafile=os.path.expanduser("~/.ccr/ca-bundle.crt"))
def get(u):
    for i in range(4):
        try: return urllib.request.urlopen(u, context=ctx, timeout=60).read().decode()
        except Exception as e: err = e
    raise err
M = mgrs.MGRS()
tiles = sorted({M.toMGRS(la, lo, MGRSPrecision=0) for la in np.arange(41.3, 48.71, 0.08) for lo in np.arange(1.3, 13.71, 0.08)})
print(len(tiles), "tuiles MGRS")
pref = [f"sentinel-s2-l2a-cogs/{t[:2]}/{t[2]}/{t[3:5]}/{y}/{mo}/" for t in tiles for y in (2022, 2023, 2024, 2025) for mo in (7, 8, 9)]
def ls(p): return re.findall(r"<Prefix>([^<]*L2A/)</Prefix>", get(B + "?list-type=2&delimiter=/&prefix=" + p))
with cf.ThreadPoolExecutor(32) as ex: scenes = [s for r in ex.map(ls, pref) for s in r]
print(len(scenes), "scènes")
def meta(p):
    n = p.rstrip('/').split('/')[-1]
    try:
        d = json.loads(get(B + p + n + ".json"))["properties"]
        return dict(p=p, cc=d.get("eo:cloud_cover"), nd=d.get("s2:nodata_pixel_percentage"), snow=d.get("s2:snow_ice_percentage"), dt=d["datetime"])
    except Exception as e: return dict(p=p, err=str(e))
with cf.ThreadPoolExecutor(48) as ex: res = list(ex.map(meta, scenes))
json.dump(res, open("/tmp/arc/scenes.json", "w"))
print(sum('err' in r for r in res), "erreurs")
