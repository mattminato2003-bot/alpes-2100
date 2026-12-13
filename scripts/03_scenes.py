"""Alpes 2100 : liste des scènes Sentinel-2 L2A de juillet à septembre 2022-2025 sur la zone (bucket sentinel-cogs), avec couverture nuageuse. Sortie : /tmp/s2/scenes.json (lue par 03_imagerie.py)."""
import json, re, urllib.request, concurrent.futures as cf, ssl, os
B="https://sentinel-cogs.s3.us-west-2.amazonaws.com/"
ctx=ssl.create_default_context(cafile=os.path.expanduser("~/.ccr/ca-bundle.crt"))
def get(u): return urllib.request.urlopen(u, context=ctx, timeout=60).read().decode()
tiles=['31TFH','31TFJ','31TFK','31TFL','31TFM','31TGH','31TGJ','31TGK','31TGL','31TGM','32TKN','32TKP','32TKQ','32TKR','32TKS','32TLN','32TLP','32TLQ','32TLR','32TLS','32TMN','32TMP','32TMQ','32TMR','32TMS']
pref=[]
for t in tiles:
  for y in (2022,2023,2024,2025):
    for mo in (7,8,9):
      pref.append(f"sentinel-s2-l2a-cogs/{t[:2]}/{t[2]}/{t[3:]}/{y}/{mo}/")
def ls(p):
  x=get(B+"?list-type=2&delimiter=/&prefix="+p); return re.findall(r"<Prefix>([^<]*L2A/)</Prefix>",x)
scenes=[]
with cf.ThreadPoolExecutor(24) as ex:
  for r in ex.map(ls,pref): scenes+=r
print(len(scenes))
def meta(p):
  n=p.rstrip('/').split('/')[-1]
  try:
    d=json.loads(get(B+p+n+".json"))["properties"]
    return dict(p=p,cc=d.get("eo:cloud_cover"),nd=d.get("s2:nodata_pixel_percentage"),snow=d.get("s2:snow_ice_percentage"),dt=d["datetime"])
  except Exception as e: return dict(p=p,err=str(e))
with cf.ThreadPoolExecutor(32) as ex: res=list(ex.map(meta,scenes))
json.dump(res,open("/tmp/s2/scenes.json","w"))
print(sum('err' in r for r in res))
