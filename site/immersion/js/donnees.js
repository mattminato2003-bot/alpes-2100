/* Alpes 2100 · Immersion : données climatiques de la station (département, tranches de 100 m).
   Aucune valeur n'est créée ici : on relit climat.json et indicateurs.json de l'atlas (C3S, sis-tourism-snow-indicators),
   on fait seulement des moyennes de saisons (réanalyse) et le calcul d'altitude de seuil documenté dans METHODE_CALCULS.md. */

export const VARS = {
  jours: { nom: 'Jours de neige au sol', u: 'j', d: 0, def: 'jours par saison avec au moins 30 cm de neige naturelle au sol' },
  temp: { nom: 'Température hivernale', u: '°C', d: 1, def: 'moyenne de novembre à avril' },
  neige: { nom: 'Neige tombée', u: 'mm', d: 0, def: "cumul de novembre à avril, en mm d'eau (kg m⁻²)" }
};
export const SCN = { 'RCP4.5': 'émissions modérées', 'RCP8.5': 'fortes émissions' };
export const FUT = [
  { id: 'f2030', per: '2021-2040', court: '2030', titre: 'Horizon 2030' },
  { id: 'f2050', per: '2041-2060', court: '2050', titre: 'Horizon 2050' },
  { id: 'f2090', per: '2081-2100', court: '2090', titre: 'Fin du siècle' }
];
export const SEUILS = [30, 60, 90, 100, 120];

export const nf = (v, d = 0) => v == null || !isFinite(v) ? '–' : Number(v).toLocaleString('fr-FR', { maximumFractionDigits: d, minimumFractionDigits: d });
export const sg = (v, d = 0) => v == null || !isFinite(v) ? '–' : (v > 0.5 * 10 ** -d ? '+' : v < -0.5 * 10 ** -d ? '−' : '±') + nf(Math.abs(v), d);
export const saison = y => `${y}-${y + 1}`;

export async function charger(base, dep) {
  const get = async p => { const r = await fetch(base + p); if (!r.ok) throw new Error(p + ' : ' + r.status); return r.json(); };
  const [C, I] = await Promise.all([get('data/climat.json'), get('data/indicateurs.json')]);
  const D = C.deps.find(d => d.code === dep);
  // l'année d'un fichier UERRA est celle du DÉBUT de la saison (vérifié dans les NetCDF, voir la v6) : 1961 = 1961-1962
  const annees = C.meta.annees, P = C.passe[dep], F = C.futur[dep];
  const moy = (row, a, b) => { let s = 0, n = 0; row.forEach((x, i) => { if (annees[i] >= a && annees[i] <= b && x != null) { s += x; n++; } }); return n ? s / n : null; };
  const pass = (a, b) => Object.fromEntries(Object.keys(VARS).map(v => [v, P[v].map(r => moy(r, a, b))]));
  const M = {
    alts: D.alts, nom: D.nom, code: dep, annees, I: I.seuils[dep],
    u: { c1: pass(1961, 1990), c2: pass(1985, 2014) },
    saisonV: (i, v) => P[v].map(r => r[i]),
    fut: key => F[key]
  };
  return M;
}

/* Une « période » = un état de la frise. fam 'u' : réanalyse UERRA (référence 1961-1991) ;
   fam 'm' : simulations (référence 1986-2005, même famille de modèles). */
export function periode(M, st) {
  const p = st.p;
  if (p === 'c1' || p === 'c2') {
    const v = M.u[p];
    return { fam: 'u', id: p, titre: p === 'c1' ? '1961-1991' : '1985-2015', sous: p === 'c1' ? 'Passé reconstitué · saisons 1961-1962 à 1990-1991' : 'Passé reconstitué · saisons 1985-1986 à 2014-2015', vals: v, ref: M.u.c1, refNom: '1961-1991', cle: null };
  }
  if (p === 'saison') {
    const i = st.saison, vals = Object.fromEntries(Object.keys(VARS).map(k => [k, M.saisonV(i, k)]));
    return { fam: 'u', id: 'saison', titre: 'Saison ' + saison(M.annees[i]), sous: 'Une seule saison reconstituée · ne dit rien du climat à elle seule', vals, ref: M.u.c1, refNom: '1961-1991', cle: null, seule: true };
  }
  const ref = Object.fromEntries(Object.keys(VARS).map(k => [k, M.fut('HIST|1986-2005')[k].moy]));
  if (p === 'hist') return { fam: 'm', id: 'hist', titre: '1986-2005', sous: 'Référence des simulations · climat de la fin du XXᵉ siècle', vals: ref, q: k => [M.fut('HIST|1986-2005')[k].q10, M.fut('HIST|1986-2005')[k].q90], ref, refNom: '1986-2005', cle: 'HIST|1986-2005' };
  const f = FUT.find(x => x.id === p), cle = st.scn + '|' + f.per, X = M.fut(cle);
  return { fam: 'm', id: p, titre: f.per, sous: `${f.titre} · ${st.scn} (${SCN[st.scn]})`, vals: Object.fromEntries(Object.keys(VARS).map(k => [k, X[k].moy])), q: k => [X[k].q10, X[k].q90], ref, refNom: '1986-2005', cle };
}

/* Indicateur E (METHODE_CALCULS.md §3) : altitude la plus basse au-dessus de laquelle toutes les tranches atteignent le
   seuil ; interpolation linéaire entre la dernière tranche sous le seuil et la première de la suite continue au-dessus. */
export function altSeuil(alts, v, T) {
  const n = v.length; let k = n;
  while (k > 0 && v[k - 1] != null && v[k - 1] >= T) k--;
  let cr = 0; for (let i = 1; i < n; i++) if ((v[i - 1] >= T) !== (v[i] >= T)) cr++;
  if (k === n) return { statut: 'non_atteint', alt: null, croisements: cr };
  if (k === 0) return { statut: 'sous_min', alt: alts[0], croisements: cr };
  const a = alts[k - 1] + (T - v[k - 1]) / (v[k] - v[k - 1]) * (alts[k] - alts[k - 1]);
  return { statut: cr > 1 ? 'interpole_non_monotone' : 'interpole', alt: a, croisements: cr };
}
/* valeur d'une altitude quelconque : celle de la tranche de 100 m qui la contient (convention de l'atlas) */
export function tranche(alts, h) {
  if (h < alts[0] - 50) return { i: -1, alt: null, hors: 'bas' };
  const i = Math.round((h - alts[0]) / 100);
  if (i > alts.length - 1) return { i: alts.length - 1, alt: alts[alts.length - 1], hors: 'haut' };
  return { i, alt: alts[i], hors: null };
}
