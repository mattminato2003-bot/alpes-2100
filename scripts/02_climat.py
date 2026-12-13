"""
Alpes 2100 : restructuration des données climatiques et calcul des indicateurs.

Entrée : neige_alpes_jeu_derive.xlsx (produit par le notebook neige_alpes.ipynb à partir des fichiers
NetCDF de sis-tourism-snow-indicators) et app/data/surfaces.json (script 01_geo.py).
Sorties :
  app/data/climat.json       données homogènes : passé annuel (UERRA) et futur (moyenne d'ensemble, Q10, Q90)
  app/data/indicateurs.json  indicateurs A à G, statistiques historiques, corrélations, gradients
  livrables/*.csv            tables pour le rapport
Usage : python3 scripts/02_climat.py [chemin_du_xlsx]
"""
import json, math, os, sys
import numpy as np
import pandas as pd

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
XLSX = sys.argv[1] if len(sys.argv) > 1 else "/mnt/project-files/neige-alpes/neige_alpes_jeu_derive.xlsx"
APP = os.path.join(ROOT, "app", "data"); LIV = os.path.join(ROOT, "livrables")
os.makedirs(LIV, exist_ok=True)

DEPS = [("74", "Haute-Savoie", "FRK28"), ("73", "Savoie", "FRK27"), ("38", "Isère", "FRK24"),
        ("05", "Hautes-Alpes", "FRL02"), ("04", "Alpes-de-Haute-Provence", "FRL01"), ("06", "Alpes-Maritimes", "FRL03")]
NORD = {"74", "73", "38"}
VARS = {"jours": "jours_neige_30cm", "neige": "chutes_neige_mm", "temp": "temperature_hiver_C"}
PER = ["2021-2040", "2041-2060", "2081-2100"]
SCN = {"RCP4.5": "RCP4.5", "RCP8.5": "RCP8.5"}
SEUILS = [30, 60, 90, 100, 120]

X = pd.read_excel(XLSX, sheet_name=None)
pa, fu = X["Passé annuel"], X["Futur"]
surf = json.load(open(os.path.join(APP, "surfaces.json")))["departements"]
YEARS = sorted(pa.annee.unique().tolist())

# ------------------------------------------------------------------ audit
audit = []
for code, nom, nuts in DEPS:
    a_p = sorted(pa[pa.departement == nom].altitude_m.unique()); a_f = sorted(fu[fu.departement == nom].altitude_m.unique())
    n_years = pa[pa.departement == nom].groupby("altitude_m").annee.nunique()
    audit.append({"departement": nom, "nuts3": nuts, "tranches_passe": f"{a_p[0]}-{a_p[-1]} m ({len(a_p)})", "tranches_futur": f"{a_f[0]}-{a_f[-1]} m ({len(a_f)})",
                  "memes_tranches": a_p == a_f, "annees_par_tranche": f"{n_years.min()}-{n_years.max()}",
                  "valeurs_manquantes_passe": int(pa[pa.departement == nom][list(VARS.values())].isna().sum().sum()),
                  "valeurs_manquantes_futur": int(fu[fu.departement == nom][list(VARS.values())].isna().sum().sum())})
pd.DataFrame(audit).to_csv(os.path.join(LIV, "audit_donnees.csv"), index=False)
print(pd.DataFrame(audit).to_string())

r1 = lambda v: None if v is None or (isinstance(v, float) and math.isnan(v)) else round(float(v), 2)

# ------------------------------------------------------------------ climat.json
climat = {"meta": {
    "source": "Copernicus Climate Change Service, Climate Data Store : Mountain tourism meteorological and snow indicators for Europe from 1950 to 2100 (sis-tourism-snow-indicators)",
    "variables": {
        "jours": {"code": "sd-days-30-NS", "nom": "Durée d'enneigement naturel", "unite": "jours",
                  "definition": "Nombre de jours avec au moins 30 cm de neige naturelle au sol, du 1er août de l'année N au 31 juillet de N+1 (modèle de manteau neigeux Crocus, sans damage ni neige de culture)."},
        "neige": {"code": "snowfall-amount-winter", "nom": "Précipitations neigeuses hivernales", "unite": "kg m⁻² (mm d'équivalent en eau)",
                  "definition": "Cumul des précipitations solides de novembre à avril. Variable NetCDF snowfall_amount : grandeur CF exprimée en kg m⁻², soit des mm d'eau et non des cm de neige fraîche (unité à confirmer dans l'attribut units des fichiers)."},
        "temp": {"code": "tas-winter", "nom": "Température hivernale", "unite": "°C",
                 "definition": "Température moyenne de l'air de novembre à avril (fichiers en kelvin, convertis en °C)."}},
    "annees": YEARS, "periodes": PER, "reference": "1986-2005",
    "statistiques": {"moy": "moyenne d'ensemble sur les couples GCM/RCM (9 pour RCP4.5 et RCP8.5)",
                     "q10": "10e centile des valeurs annuelles de l'ensemble des couples GCM/RCM sur la période",
                     "q90": "90e centile des valeurs annuelles de l'ensemble des couples GCM/RCM sur la période"},
    "annee_saison": "L'année indiquée est celle où commence la saison (1990 = août 1990 à juillet 1991), vérifié dans les fichiers NetCDF UERRA : axe de temps en jours depuis le 1er août, et 366 jours de neige au sol possibles seulement quand la saison contient un 29 février."},
    "deps": [], "passe": {}, "futur": {}}
for code, nom, nuts in DEPS:
    alts = sorted(fu[fu.departement == nom].altitude_m.unique().tolist())
    climat["deps"].append({"code": code, "nom": nom, "nuts3": nuts, "alpes": "Nord" if code in NORD else "Sud", "alts": alts})
    p = pa[pa.departement == nom].set_index(["altitude_m", "annee"])
    climat["passe"][code] = {k: [[r1(p[c].get((a, y), np.nan)) for y in YEARS] for a in alts] for k, c in VARS.items()}
    f = fu[fu.departement == nom]
    out = {}
    for (sc, per), g in f.groupby(["scenario", "periode"]):
        key = "HIST|1986-2005" if sc == "historique" else f"{sc}|{per}"
        out[key] = {}
        for k, c in VARS.items():
            gg = {st: g[g.statistique == st].set_index("altitude_m").reindex(alts)[c] for st in ["moyenne", "bas_10pc", "haut_90pc"]}
            out[key][k] = {"moy": [r1(v) for v in gg["moyenne"]], "q10": [r1(v) for v in gg["bas_10pc"]], "q90": [r1(v) for v in gg["haut_90pc"]]}
    climat["futur"][code] = out
json.dump(climat, open(os.path.join(APP, "climat.json"), "w"), ensure_ascii=False, separators=(",", ":"))
KEYS = ["HIST|1986-2005"] + [f"{s}|{p}" for s in SCN for p in PER]

# ------------------------------------------------------------------ outils statistiques
def betacf(a, b, x):
    qab, qap, qam = a + b, a + 1, a - 1; c, d = 1.0, 1 - qab * x / qap
    d = 1 / (d if abs(d) > 1e-30 else 1e-30); h = d
    for m in range(1, 200):
        m2 = 2 * m; aa = m * (b - m) * x / ((qam + m2) * (a + m2))
        d = 1 + aa * d; d = 1 / (d if abs(d) > 1e-30 else 1e-30); c = 1 + aa / c; c = c if abs(c) > 1e-30 else 1e-30; h *= d * c
        aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2))
        d = 1 + aa * d; d = 1 / (d if abs(d) > 1e-30 else 1e-30); c = 1 + aa / c; c = c if abs(c) > 1e-30 else 1e-30; de = d * c; h *= de
        if abs(de - 1) < 3e-12: break
    return h
def betai(a, b, x):
    if x <= 0: return 0.0
    if x >= 1: return 1.0
    bt = math.exp(math.lgamma(a + b) - math.lgamma(a) - math.lgamma(b) + a * math.log(x) + b * math.log(1 - x))
    return bt * betacf(a, b, x) / a if x < (a + 1) / (a + b + 2) else 1 - bt * betacf(b, a, 1 - x) / b
def p_two(t, df):  # p-valeur bilatérale d'un t de Student
    return betai(df / 2, 0.5, df / (df + t * t))
def ols(x, y):
    x, y = np.asarray(x, float), np.asarray(y, float); m = ~(np.isnan(x) | np.isnan(y)); x, y = x[m], y[m]; n = len(x)
    if n < 4 or np.std(x) == 0 or np.std(y) == 0: return None
    b, a = np.polyfit(x, y, 1); r = float(np.corrcoef(x, y)[0, 1])
    t = r * math.sqrt((n - 2) / max(1e-12, 1 - r * r))
    return {"pente": float(b), "ordonnee": float(a), "r": r, "r2": r * r, "p": p_two(t, n - 2), "n": n}
def rank(v):
    o = np.argsort(v, kind="mergesort"); rk = np.empty(len(v)); i = 0
    while i < len(v):
        j = i
        while j + 1 < len(v) and v[o[j + 1]] == v[o[i]]: j += 1
        rk[o[i:j + 1]] = (i + j) / 2 + 1; i = j + 1
    return rk
def spearman(x, y):
    x, y = np.asarray(x, float), np.asarray(y, float); m = ~(np.isnan(x) | np.isnan(y))
    if m.sum() < 4 or np.std(x[m]) == 0 or np.std(y[m]) == 0: return None
    return float(np.corrcoef(rank(x[m]), rank(y[m]))[0, 1])
rr = lambda v, d=3: None if v is None else round(v, d)

# ------------------------------------------------------------------ E : altitude d'un seuil
def seuil_alt(alts, vals, T):
    v = [np.nan if x is None else x for x in vals]
    signs = [1 if x >= T else -1 for x in v if not math.isnan(x)]
    cross = sum(1 for a, b in zip(signs, signs[1:]) if a != b)
    if all((math.isnan(x) or x < T) for x in v):
        i = int(np.nanargmax(v))
        return {"statut": "non_atteint", "alt": None, "croisements": cross, "max": [round(v[i], 1), alts[i]]}
    k = len(v)
    while k > 0 and not math.isnan(v[k - 1]) and v[k - 1] >= T: k -= 1
    if k == len(v):  # la tranche la plus haute est sous le seuil
        j = next(i for i, x in enumerate(v) if x >= T)
        return {"statut": "non_durable", "alt": alts[j], "croisements": cross, "note": "seuil atteint à certaines tranches mais pas à la plus haute"}
    if k == 0:
        return {"statut": "sous_min", "alt": alts[0], "croisements": cross}
    a = alts[k - 1] + (T - v[k - 1]) / (v[k] - v[k - 1]) * (alts[k] - alts[k - 1])
    return {"statut": "interpole" if cross <= 1 else "interpole_non_monotone", "alt": round(a), "croisements": cross}

ind = {"meta": {
    "seuils": SEUILS,
    "methode_seuil": "Altitude la plus basse au-dessus de laquelle toutes les tranches atteignent le seuil ; interpolation linéaire entre la dernière tranche sous le seuil et la première tranche de la suite continue au-dessus. Pas d'extrapolation hors des tranches disponibles. Le nombre de franchissements du seuil le long du profil est indiqué ; plus d'un franchissement = profil non monotone.",
    "methode_surface": "Chaque pixel du MNT (90 m) reçoit la valeur de la tranche de 100 m de son département (spatialisation indicative). Surface = somme des pixels dont la tranche atteint le seuil. Les pixels hors des tranches disponibles sont comptés à part.",
    "methode_regionale": "Moyenne des départements à tranche égale, pondérée par la superficie de cette tranche dans chaque département (MNT)."},
    "seuils": {}, "surfaces": {}, "histo": {}, "correl_histo": {}, "gradient": {}, "regional": {}, "sensibilite": {}}

rows_E, rows_F, rows_ABCD, rows_H, rows_C = [], [], [], [], []
for d in climat["deps"]:
    code, alts = d["code"], d["alts"]; F = climat["futur"][code]
    bandes = {int(k): v for k, v in surf[code]["bandes"].items()}; tot = surf[code]["total_km2"]
    hors = sum(v for b, v in bandes.items() if b < alts[0] or b > alts[-1])
    ind["seuils"][code] = {}; ind["surfaces"][code] = {"total_km2": tot, "hors_donnees_km2": round(hors, 1), "par_seuil": {}}
    for T in SEUILS:
        ind["seuils"][code][T] = {}; ind["surfaces"][code]["par_seuil"][T] = {}
        for k in KEYS:
            res = seuil_alt(alts, F[k]["jours"]["moy"], T); ind["seuils"][code][T][k] = res
            km2 = sum(bandes.get(a, 0) for a, v in zip(alts, F[k]["jours"]["moy"]) if v is not None and v >= T)
            ind["surfaces"][code]["par_seuil"][T][k] = {"km2": round(km2, 1), "pct": round(100 * km2 / tot, 2)}
            rows_E.append({"departement": d["nom"], "seuil_jours": T, "periode": k, **{kk: res.get(kk) for kk in ["statut", "alt", "croisements"]}})
            rows_F.append({"departement": d["nom"], "seuil_jours": T, "periode": k, "surface_km2": round(km2, 1), "part_pct": round(100 * km2 / tot, 2)})
    for k in KEYS[1:]:
        sc, per = k.split("|")
        for i, a in enumerate(alts):
            h = {v: F["HIST|1986-2005"][v]["moy"][i] for v in VARS}; f = {v: F[k][v]["moy"][i] for v in VARS}
            other = ("RCP8.5" if sc == "RCP4.5" else "RCP4.5") + "|" + per
            rows_ABCD.append({"departement": d["nom"], "altitude_m": a, "scenario": sc, "periode": per,
                "jours_ref": h["jours"], "jours_futur": f["jours"], "A_perte_absolue_jours": r1(h["jours"] - f["jours"]),
                "B_perte_relative_pct": None if h["jours"] == 0 else r1((h["jours"] - f["jours"]) / h["jours"] * 100),
                "B_alerte": "référence nulle" if h["jours"] == 0 else ("référence < 10 j : pourcentage peu fiable" if h["jours"] < 10 else ""),
                "C_anomalie_temp_C": r1(f["temp"] - h["temp"]), "D_var_neige_kgm2": r1(f["neige"] - h["neige"]),
                "D_var_neige_pct": None if not h["neige"] else r1((f["neige"] - h["neige"]) / h["neige"] * 100),
                "G_ecart_RCP85_RCP45_jours": r1(F["RCP8.5|" + per]["jours"]["moy"][i] - F["RCP4.5|" + per]["jours"]["moy"][i]),
                "G_ecart_RCP85_RCP45_temp": r1(F["RCP8.5|" + per]["temp"]["moy"][i] - F["RCP4.5|" + per]["temp"]["moy"][i]),
                "G_ecart_RCP85_RCP45_neige": r1(F["RCP8.5|" + per]["neige"]["moy"][i] - F["RCP4.5|" + per]["neige"]["moy"][i])})
    # historique
    P = climat["passe"][code]; ind["histo"][code] = {}; ind["correl_histo"][code] = {}
    yrs = np.array(YEARS, float)
    for v in VARS:
        ind["histo"][code][v] = []
        for i, a in enumerate(alts):
            y = np.array([np.nan if x is None else x for x in P[v][i]], float)
            o = ols(yrs, y); ref = np.nanmean(y[(yrs >= 1961) & (yrs <= 1990)])
            dec = [[f"{s}-{s + 9 if s < 2011 else 2014}", r1(np.nanmean(y[(yrs >= s) & (yrs <= s + 9)]))] for s in range(1961, 2015, 10)]
            imin, imax = int(np.nanargmin(y)), int(np.nanargmax(y))
            rec = {"alt": a, "moy": r1(np.nanmean(y)), "et": r1(np.nanstd(y, ddof=1)), "ref_1961_1990": r1(ref),
                   "moy_1985_2014": r1(np.nanmean(y[yrs >= 1985])),
                   "pente_decennie": None if o is None else r1(o["pente"] * 10), "r2": None if o is None else rr(o["r2"]), "p": None if o is None else rr(o["p"], 4),
                   "min": [r1(y[imin]), YEARS[imin]], "max": [r1(y[imax]), YEARS[imax]], "decennies": dec}
            ind["histo"][code][v].append(rec)
            rows_H.append({"departement": d["nom"], "variable": v, "altitude_m": a, **{k2: rec[k2] for k2 in ["moy", "et", "ref_1961_1990", "moy_1985_2014", "pente_decennie", "r2", "p"]},
                           "annee_min": rec["min"][1], "annee_max": rec["max"][1]})
        ind["correl_histo"][code] = []
    for i, a in enumerate(alts):
        get = lambda v: np.array([np.nan if x is None else x for x in P[v][i]], float)
        J, N, T_ = get("jours"), get("neige"), get("temp"); rec = {"alt": a}
        for nm, x, y in [("temp_jours", T_, J), ("neige_jours", N, J), ("temp_neige", T_, N)]:
            o = ols(x, y); s = spearman(x, y)
            rec[nm] = None if o is None else {"r": rr(o["r"]), "rho": rr(s), "r2": rr(o["r2"]), "pente": rr(o["pente"], 4), "p": rr(o["p"], 5), "n": o["n"]}
            if o: rows_C.append({"departement": d["nom"], "altitude_m": a, "relation": nm, "pearson_r": rr(o["r"]), "spearman_rho": rr(s), "r2": rr(o["r2"]), "pente": rr(o["pente"], 4), "p_valeur": rr(o["p"], 5), "n_annees": o["n"]})
        ind["correl_histo"][code].append(rec)
    # gradient thermique (°C / 100 m) par période
    ind["gradient"][code] = {}
    for k in KEYS:
        o = ols(alts, F[k]["temp"]["moy"]); ind["gradient"][code][k] = None if o is None else {"degC_par_100m": rr(o["pente"] * 100), "r2": rr(o["r2"])}
    o = ols(alts, [np.nanmean([x for x in row if x is not None]) for row in P["temp"]]); ind["gradient"][code]["UERRA|1961-2014"] = {"degC_par_100m": rr(o["pente"] * 100), "r2": rr(o["r2"])}

# moyennes régionales pondérées par la superficie des tranches
all_alts = sorted(set(a for d in climat["deps"] for a in d["alts"]))
for zone, codes in [("Alpes", [d[0] for d in DEPS]), ("Nord", [c for c in NORD]), ("Sud", ["05", "04", "06"])]:
    ind["regional"][zone] = {}
    for k in KEYS:
        ind["regional"][zone][k] = {}
        for v in VARS:
            arr = []
            for a in all_alts:
                num = den = 0.0
                for d in climat["deps"]:
                    if d["code"] not in codes or a not in d["alts"]: continue
                    w = surf[d["code"]]["bandes"].get(str(a), 0); x = climat["futur"][d["code"]][k][v]["moy"][d["alts"].index(a)]
                    if x is None or w == 0: continue
                    num += w * x; den += w
                arr.append(r1(num / den) if den else None)
            ind["regional"][zone][k][v] = arr
ind["regional"]["alts"] = all_alts
# sensibilité future : jours perdus par °C, régression des écarts (futur - référence) par classe d'altitude
for cl, lo, hi in [("basse (600-1100 m)", 600, 1100), ("moyenne (1200-1700 m)", 1200, 1700), ("haute (1800 m et plus)", 1800, 9999)]:
    xs, ys = [], []
    for d in climat["deps"]:
        F = climat["futur"][d["code"]]
        for i, a in enumerate(d["alts"]):
            if not (lo <= a <= hi): continue
            for k in KEYS[1:]:
                xs.append(F[k]["temp"]["moy"][i] - F["HIST|1986-2005"]["temp"]["moy"][i]); ys.append(F[k]["jours"]["moy"][i] - F["HIST|1986-2005"]["jours"]["moy"][i])
    o = ols(xs, ys); ind["sensibilite"][cl] = {"jours_par_degC": rr(o["pente"], 1), "r2": rr(o["r2"]), "n": o["n"]}
json.dump(ind, open(os.path.join(APP, "indicateurs.json"), "w"), ensure_ascii=False, separators=(",", ":"))

pd.DataFrame(rows_ABCD).to_csv(os.path.join(LIV, "indicateurs_A_B_C_D_G.csv"), index=False)
pd.DataFrame(rows_E).to_csv(os.path.join(LIV, "indicateur_E_altitude_seuils.csv"), index=False)
pd.DataFrame(rows_F).to_csv(os.path.join(LIV, "indicateur_F_surfaces.csv"), index=False)
pd.DataFrame(rows_H).to_csv(os.path.join(LIV, "statistiques_historiques.csv"), index=False)
pd.DataFrame(rows_C).to_csv(os.path.join(LIV, "correlations_historiques.csv"), index=False)
sr = []
for c, s in surf.items():
    for b, v in sorted(s["bandes"].items(), key=lambda t: int(t[0])):
        sr.append({"code": c, "tranche_m": int(b), "surface_km2": v})
pd.DataFrame(sr).to_csv(os.path.join(LIV, "surfaces_par_tranche.csv"), index=False)
print("sensibilité", ind["sensibilite"])
print("gradients", {c: ind["gradient"][c]["HIST|1986-2005"] for c in ind["gradient"]})
print("seuil 100 Savoie", ind["seuils"]["73"][100])
print("surfaces 100 j Savoie", ind["surfaces"]["73"]["par_seuil"][100])
