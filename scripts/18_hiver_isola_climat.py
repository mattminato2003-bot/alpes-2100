"""Alpes 2100 : durée d'enneigement lissée des Alpes-Maritimes pour l'essai d'hiver d'Isola 2000 (js/climat.js).

Source : site/data/climat.json (C3S sis-tourism-snow-indicators : jours par saison avec au moins 30 cm de neige naturelle,
par tranche de 100 m). Les valeurs par tranche oscillent d'une altitude à l'autre (peu de points par tranche) : on ajuste
la courbe croissante la plus proche (régression isotone), puis une moyenne sur trois tranches."""
import json, os
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
C = json.load(open(R + "/site/data/climat.json")); A = next(d for d in C["deps"] if d["code"] == "06")["alts"]


def isotone(v):
    b = []
    for x in v:
        b.append([x or 0, 1])
        while len(b) > 1 and b[-2][0] > b[-1][0]:
            m, n = b.pop(); b[-1] = [(b[-1][0] * b[-1][1] + m * n) / (b[-1][1] + n), b[-1][1] + n]
    s = [m for m, n in b for _ in range(n)]
    return [round(sum(s[max(0, i - 1):i + 2]) / len(s[max(0, i - 1):i + 2]), 1) for i in range(len(s))]


def seuil(v, T=100):
    for i in range(1, len(v)):
        if v[i - 1] < T <= v[i]: return round(A[i - 1] + (T - v[i - 1]) / (v[i] - v[i - 1]) * 100)


P = {}
for nom, cle in (("hist", "HIST|1986-2005"), ("2050-m", "RCP4.5|2041-2060"), ("2050-f", "RCP8.5|2041-2060"), ("2100-m", "RCP4.5|2081-2100"), ("2100-f", "RCP8.5|2081-2100")):
    J = C["futur"]["06"][cle]["jours"]; v = isotone(J["moy"])
    P[nom] = {"jours": v, "seuil": seuil(v)}
    print(nom, v, seuil(v))
open(R + "/essais/hiver-isola/js/climat.js", "w").write(
    "/* Jours par saison avec au moins 30 cm de neige naturelle, Alpes-Maritimes, par tranche de 100 m (scripts/18_hiver_isola_climat.py). */\n"
    f"export const ALTS = {json.dumps(A)};\nexport const CLIMAT = {json.dumps(P)};\n")
