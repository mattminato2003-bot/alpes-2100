"""Alpes 2100 : synthèse des observations Sentinel-2 par altitude et exposition (sorties de 12_exposition_s2.py).

Pour chaque secteur, année hydrologique (2018-2019 à 2024-2025 ; 2017-2018 écartée : SCL absent du bucket avant
avril 2018) et classe (tranche de 100 m × exposition) :
  part enneigée d'une date = pixels « neige » / pixels dégagés (classe retenue si ≥ 20 pixels et ≥ 10 % de la classe dégagés) ;
  durée = somme sur les 365 jours de la part enneigée raccordée linéairement entre dates observées ;
  année écartée si moins de 25 dates retenues ou un trou de plus de 45 jours entre octobre et juin.
Durée moyenne = moyenne des années retenues (au moins 5 sur 7). Classe écartée si < 250 pixels (10 ha).
« Toutes expositions » = mêmes calculs sur l'ensemble des pixels de la tranche (plats compris).
Décalage d'altitude équivalente s_a(z) : altitude z' où la courbe « toutes expositions » atteint la durée du versant a
à l'altitude z ; s = z' − z (positif : le versant garde la neige comme un terrain plus haut).
Sortie : site/data/exposition.json, data/livrables/exposition_*.csv
"""
import os, json, datetime as dt, csv
import numpy as np

IN = os.environ.get("EXPO_OUT", "/tmp/expo")
RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
from importlib import import_module
import sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
M = import_module("12_exposition_s2")
SECT, Z0, NZ, NA = M.SECT, M.Z0, M.NZ, M.NA
ANNEES = list(range(2018, 2025))
SEUILS = [30, 60, 100, 150]
MINPIX = 250


def duree(d0, jours, f):
    """jours : jours depuis le 1er août ; f : parts enneigées ; renvoie la durée (j) ou nan."""
    if len(jours) < 25:
        return np.nan
    j = np.asarray(jours); win = (j >= 61) & (j <= 334)  # octobre → juin
    jj = np.concatenate([[61], j[win], [334]])
    if np.max(np.diff(jj)) > 45:
        return np.nan
    return float(np.interp(np.arange(365), j, f).sum())


def courbes(dates, ns, nc, ntot):
    """ns, nc : (T, K) ; renvoie D (années, K) durées."""
    K = ns.shape[1]
    # regroupe les produits d'une même date
    ud, inv = np.unique(dates, return_inverse=True)
    S = np.zeros((len(ud), K)); C = np.zeros((len(ud), K))
    np.add.at(S, inv, ns); np.add.at(C, inv, nc)
    dd = np.array([dt.date(int(d[:4]), int(d[4:6]), int(d[6:])) for d in ud])
    D = np.full((len(ANNEES), K), np.nan)
    for iy, y in enumerate(ANNEES):
        a0 = dt.date(y, 8, 1)
        sel = np.where((dd >= a0) & (dd < dt.date(y + 1, 8, 1)))[0]
        jours = np.array([(dd[i] - a0).days for i in sel])
        for k in range(K):
            if ntot[k] < MINPIX:
                continue
            c = C[sel, k]
            ok = (c >= 20) & (c >= 0.1 * ntot[k])
            D[iy, k] = duree(a0, jours[ok], S[sel, k][ok] / c[ok])
    return D


def moyenne(D):
    n = np.sum(~np.isnan(D), 0)
    m = np.where(n >= 5, np.nanmean(np.where(np.isnan(D), np.nan, D), 0), np.nan)
    return m, n


def limite(z, d, s):
    """altitude au-dessus de laquelle la durée reste ≥ s (premier passage sous le seuil en descendant)."""
    ok = ~np.isnan(d)
    z, d = z[ok], d[ok]
    if len(d) == 0 or d[-1] < s:
        return None
    for i in range(len(d) - 1, 0, -1):
        if d[i - 1] < s:
            return float(z[i - 1] + (s - d[i - 1]) / (d[i] - d[i - 1]) * 100)
    return None  # jamais sous le seuil dans le secteur


def equiv(z, dall, dz):
    """altitude où la courbe toutes expositions (supposée croissante par morceaux) atteint dz ; None hors domaine."""
    ok = ~np.isnan(dall); zz, dd = z[ok], np.maximum.accumulate(dall[ok])
    if np.isnan(dz) or dz < dd[0] or dz > dd[-1]:
        return None
    i = np.searchsorted(dd, dz)
    if i == 0:
        return float(zz[0])
    if dd[i] == dd[i - 1]:
        return float(zz[i])
    return float(zz[i - 1] + (dz - dd[i - 1]) / (dd[i] - dd[i - 1]) * 100)


def main():
    z = np.arange(NZ) * 100 + Z0
    out = {"source": "Sentinel-2 L2A (classification de scène SCL, 20 m), ESA/Copernicus, via le bucket public sentinel-cogs (AWS)",
           "relief": "Copernicus DEM GLO-30", "masque": "ESA WorldCover 2021 v200 : forêts, bâti, eau, cultures exclus",
           "annees": [f"{y}-{y + 1}" for y in ANNEES], "expositions": SECT + ["plat"], "z": z.tolist(), "seuils": SEUILS, "secteurs": {}}
    rows, rowsl = [], []
    fj = f"{RACINE}/site/data/exposition.json"
    ANCIEN = json.load(open(fj))["secteurs"] if os.path.exists(fj) else {}
    for sid, (nom, dep, lon, lat, _) in M.SECTEURS.items():
        f = f"{IN}/{sid}.npz"
        if not os.path.exists(f):
            # secteur déjà calculé lors d'un passage précédent : on le reprend tel quel (pas besoin de tout relancer)
            if sid in ANCIEN:
                sec = out["secteurs"][sid] = ANCIEN[sid]
                for iz in range(NZ):
                    rows.append([sid, dep, int(z[iz]), sec["jours"]["tous"][iz]] + [sec["jours"][e][iz] for e in SECT + ["plat"]] + [sec["pixels"]["tous"][iz]])
                for s in SEUILS:
                    rowsl.append([sid, dep, s] + [sec["limites"][str(s)][e] for e in ["tous"] + SECT + ["plat"]])
                print("repris", sid)
            else:
                print("absent", sid)
            continue
        a = np.load(f)
        ns, nc, ntot = a["ns"], a["nc"], a["ntot"]
        dates = a["dates"]
        D = courbes(dates, ns, nc, ntot)
        Dall = courbes(dates, ns.reshape(len(dates), NZ, NA).sum(2), nc.reshape(len(dates), NZ, NA).sum(2), ntot.reshape(NZ, NA).sum(1))
        m, n = moyenne(D); mall, nall = moyenne(Dall)
        m = m.reshape(NZ, NA); n = n.reshape(NZ, NA)
        px = ntot.reshape(NZ, NA)
        sec = {"nom": nom, "dep": dep, "lon": lon, "lat": lat, "tuile": str(a["tuile"]), "produits": int(a["produits"]),
               "dates": int(len(np.unique(dates))), "jours": {}, "pixels": {}, "annees_ok": {}, "limites": {}, "decalage": {},
               "annuel_tous": {}}
        r1 = lambda v: None if (v is None or np.isnan(v)) else round(float(v), 1)
        sec["jours"]["tous"] = [r1(v) for v in mall]
        sec["pixels"]["tous"] = px.sum(1).tolist()
        sec["annees_ok"]["tous"] = nall.tolist()
        Yall = Dall
        sec["annuel_tous"] = {f"{y}-{y + 1}": [r1(v) for v in Yall[i]] for i, y in enumerate(ANNEES)}
        for ia, e in enumerate(SECT + ["plat"]):
            sec["jours"][e] = [r1(v) for v in m[:, ia]]
            sec["pixels"][e] = px[:, ia].tolist()
            sec["annees_ok"][e] = n[:, ia].tolist()
        for s in SEUILS:
            sec["limites"][str(s)] = {e: (None if (l := limite(z, (mall if e == "tous" else m[:, (SECT + ['plat']).index(e)]), s)) is None else round(l))
                                      for e in ["tous"] + SECT + ["plat"]}
        for ia, e in enumerate(SECT):
            dec = []
            for iz in range(NZ):
                q = equiv(z, mall, m[iz, ia])
                dec.append(None if q is None else round(q - z[iz]))
            sec["decalage"][e] = dec
        # décalage retenu par exposition : médiane pondérée (pixels) des décalages entre 1 500 et 3 000 m, où toutes les
        # expositions sont bien représentées et où la durée n'est pas saturée ; dispersion : même calcul année par année
        sel = (z >= 1500) & (z <= 3000)
        def med(vals, w):
            v = np.array([x for x, ww in zip(vals, w) if x is not None and ww >= MINPIX], float)
            ww = np.array([ww for x, ww in zip(vals, w) if x is not None and ww >= MINPIX], float)
            if len(v) < 5:
                return None
            o = np.argsort(v); c = np.cumsum(ww[o]); return float(v[o][np.searchsorted(c, c[-1] / 2)])
        sec["decalage_retenu"], sec["decalage_annees"] = {}, {}
        Dy = D.reshape(len(ANNEES), NZ, NA)
        for ia, e in enumerate(SECT):
            sec["decalage_retenu"][e] = None if (q := med([sec["decalage"][e][i] for i in np.where(sel)[0]], px[sel, ia])) is None else round(q)
            per = []
            for iy in range(len(ANNEES)):
                dd = [None if (q2 := equiv(z, Dall[iy], Dy[iy, iz, ia])) is None else q2 - z[iz] for iz in np.where(sel)[0]]
                q3 = med(dd, px[sel, ia]); per.append(None if q3 is None else round(q3))
            sec["decalage_annees"][e] = per
        sec["decalage_retenu"]["plat"] = 0
        print(sid, "décalages", sec["decalage_retenu"])
        out["secteurs"][sid] = sec
        for iz in range(NZ):
            rows.append([sid, dep, int(z[iz]), sec["jours"]["tous"][iz]] + [sec["jours"][e][iz] for e in SECT + ["plat"]] + [sec["pixels"]["tous"][iz]])
        for s in SEUILS:
            rowsl.append([sid, dep, s] + [sec["limites"][str(s)][e] for e in ["tous"] + SECT + ["plat"]])
        L = sec["limites"]["100"]
        print(sid, "limite 100 j :", L, "dates", sec["dates"])
    os.makedirs(f"{RACINE}/site/data", exist_ok=True)
    json.dump(out, open(f"{RACINE}/site/data/exposition.json", "w"), ensure_ascii=False, separators=(",", ":"))
    with open(f"{RACINE}/data/livrables/exposition_jours_par_altitude.csv", "w", newline="") as fo:
        w = csv.writer(fo); w.writerow(["secteur", "departement", "altitude_m", "jours_tous"] + [f"jours_{e}" for e in SECT + ["plat"]] + ["pixels_20m"])
        w.writerows(rows)
    with open(f"{RACINE}/data/livrables/exposition_limites.csv", "w", newline="") as fo:
        w = csv.writer(fo); w.writerow(["secteur", "departement", "seuil_jours"] + [f"altitude_{e}" for e in ["tous"] + SECT + ["plat"]])
        w.writerows(rowsl)
    with open(f"{RACINE}/data/livrables/exposition_decalages.csv", "w", newline="") as fo:
        w = csv.writer(fo); w.writerow(["secteur", "departement", "exposition", "decalage_retenu_m"] + [f"decalage_{a}" for a in out["annees"]])
        for sid, sec in out["secteurs"].items():
            for e in SECT:
                w.writerow([sid, sec["dep"], e, sec["decalage_retenu"][e]] + sec["decalage_annees"][e])
    import shutil
    for f in ("exposition_jours_par_altitude.csv", "exposition_limites.csv", "exposition_decalages.csv"):
        shutil.copy(f"{RACINE}/data/livrables/{f}", f"{RACINE}/site/data/csv/{f}")


if __name__ == "__main__":
    main()
