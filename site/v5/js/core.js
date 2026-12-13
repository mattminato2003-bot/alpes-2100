/* Alpes 2100 : état, données, échelles de couleur et spatialisation indicative */
window.A = (function () {
  const A = {};
  A.YEARS = []; A.NY = 54; A.PER = ['2021-2040', '2041-2060', '2081-2100']; A.PL = ['2030', '2050', '2090'];
  A.S = { mode: 'explorer', var: 'jours', rep: 'abs', scn: 'RCP8.5', stat: 'moy', seuil: 100, ti: 57, dep: '73', alt: 1800, pvar: 'jours', op: .72, is3d: true,
    layers: { img: true, data: true, seuil: true, relief: true, deps: true, villes: true, stations: true, sommets: true, hydro: true, frontieres: true }, station: null, cmpStations: [] };
  const subs = [];
  A.on = f => subs.push(f);
  A.set = (patch, src) => { Object.assign(A.S, patch); subs.forEach(f => f(patch, src)); };
  A.esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  A.nf = (v, d = 0) => v == null || !isFinite(v) ? '–' : Number(v).toLocaleString('fr-FR', { maximumFractionDigits: d, minimumFractionDigits: d });
  A.sg = (v, d = 0) => v == null || !isFinite(v) ? '–' : (v > 0 ? '+' : v < 0 ? '−' : '±') + A.nf(Math.abs(v), d);
  A.VARS = { jours: { nom: "Durée d'enneigement", court: 'Jours ≥ 30 cm', u: 'j', unite: 'jours', d: 0 },
    neige: { nom: 'Précipitations neigeuses', court: 'Neige (kg m⁻²)', u: 'kg m⁻²', unite: 'kg m⁻² (mm éq. eau)', d: 0 },
    temp: { nom: 'Température hivernale', court: 'Temp. (°C)', u: '°C', unite: '°C', d: 1 } };
  A.SCN = { 'RCP4.5': 'RCP4.5, forçage intermédiaire', 'RCP8.5': 'RCP8.5, forçage élevé' };
  A.STAT = { moy: "moyenne d'ensemble", q10: 'Q10', q90: 'Q90' };

  /* ---------- chargement ---------- */
  // v4 : la page est dans /v4/ ; les données climatiques et les tuiles de calcul (relief GLO-30, départements) sont
  // partagées avec la racine du site, les fonds propres à la v4 (Sentinel-2 continu, contours) sont dans /v4/.
  const here = location.href.replace(/[#?].*$/, '').replace(/[^/]*$/, ''), base = new URL('../', here).href;
  A.base = base; A.here = here; A.v4 = base + 'v4/'; // fonds d'image et bibliothèque partagés avec la v4 (lecture seule)
  async function getJSON(p) { const r = await fetch(base + p); if (!r.ok) throw new Error(p + ' : ' + r.status); return r.json(); }
  A.load = async function (prog) {
    const files = ['data/climat.json', 'data/indicateurs.json', 'data/surfaces.json', 'data/raster/meta.json',
      'data/geo/departements.json', 'data/geo/departements_voisins.json', 'data/geo/frontieres.json', 'data/geo/rivieres.json',
      'data/geo/lacs.json', 'data/geo/villes.json', 'data/geo/sommets.json', 'data/geo/stations.json'];
    let done = 0; const res = await Promise.all(files.map(f => getJSON(f).then(v => { prog(++done / (files.length + 1), f); return v; })));
    [A.C, A.I, A.SU, A.RM] = res; A.G = {};
    ['deps', 'voisins', 'frontieres', 'rivieres', 'lacs', 'villes', 'sommets', 'stations'].forEach((k, i) => A.G[k] = res[4 + i]);
    A.YEARS = A.C.meta.annees; A.NY = A.YEARS.length;
    A.DEPS = A.C.deps; A.byCode = {}; A.DEPS.forEach((d, i) => { A.byCode[d.code] = d; d.idx = i + 1; });
    // référence UERRA 1961-1990 par tranche
    A.refU = {};
    A.DEPS.forEach(d => { A.refU[d.code] = {}; for (const v in A.VARS) A.refU[d.code][v] = A.C.passe[d.code][v].map(row => { let s = 0, n = 0; row.forEach((x, y) => { if (A.YEARS[y] <= 1990 && x != null) { s += x; n++; } }); return n ? s / n : null; }); });
    A.W = A.RM.width; A.H = A.RM.height; prog(1, 'ok');
  };
  /* ---------- temps ---------- */
  A.NT = () => A.NY + 4; // années + référence + 3 horizons
  A.isYear = ti => ti < A.NY;
  A.key = (ti, scn = A.S.scn) => ti < A.NY ? null : ti === A.NY ? 'HIST|1986-2005' : scn + '|' + A.PER[ti - A.NY - 1];
  A.tLabel = ti => ti < A.NY ? String(A.YEARS[ti]) : ti === A.NY ? '1986-2005' : A.PER[ti - A.NY - 1];
  A.tShort = ti => ti < A.NY ? String(A.YEARS[ti]) : ti === A.NY ? 'Réf.' : A.PL[ti - A.NY - 1];
  A.tSub = (ti, scn = A.S.scn) => ti < A.NY ? `saison ${A.YEARS[ti] - 1}-${A.YEARS[ti]}, réanalyse UERRA` : ti === A.NY ? 'référence des modèles' : scn + ', moyenne sur 20 ans';
  A.refLabel = ti => ti < A.NY ? 'moyenne UERRA 1961-1990' : 'référence modèles 1986-2005';

  /* ---------- valeurs ---------- */
  A.ai = (code, alt) => A.byCode[code].alts.indexOf(alt);
  A.raw = (code, v, ti, i, scn = A.S.scn, stat = A.S.stat) => {
    if (i < 0) return null;
    if (ti < A.NY) return A.C.passe[code][v][i][ti];
    const k = A.key(ti, scn); return A.C.futur[code][k][v][ti === A.NY && stat !== 'moy' ? stat : stat][i];
  };
  A.ref = (code, v, ti, i) => i < 0 ? null : ti < A.NY ? A.refU[code][v][i] : A.C.futur[code]['HIST|1986-2005'][v].moy[i];
  A.val = (code, v, ti, i, rep = A.S.rep, scn = A.S.scn, stat = A.S.stat) => {
    const x = A.raw(code, v, ti, i, scn, stat); if (x == null) return null;
    if (rep === 'abs') return x;
    const r = A.ref(code, v, ti, i); if (r == null) return null;
    if (rep === 'delta') return x - r;
    if (v === 'temp') return null;
    if (v === 'jours' && r < 5) return null;
    if (r <= 0) return null;
    return (x - r) / r * 100;
  };
  A.profile = (code, v, ti, rep = 'abs', scn = A.S.scn, stat = 'moy') => A.byCode[code].alts.map((a, i) => A.val(code, v, ti, i, rep, scn, stat));
  A.seuilAlt = (code, T, key) => A.I.seuils[code][T][key];

  /* ---------- échelles ---------- */
  // v4 : rampes à luminosité croissante, de la terre nue (peu de neige) au blanc glacier (beaucoup de neige)
  const SEQ_J = ['#6f5b4a', '#857766', '#93968d', '#88a9b8', '#74aad0', '#86c0e6', '#c0dff3', '#f4fbff'];
  const SEQ_N = ['#66596b', '#76718c', '#8189ab', '#8aa2c6', '#98badb', '#b4cfe9', '#d8e6f4', '#f7fafd'];
  const DIV_T = ['#2c5f8f', '#5f93bf', '#a7c6dd', '#eef0ee', '#f6c99b', '#ec8f53', '#c8461f', '#8a2412'];
  const DIV_L = ['#8a2412', '#c8461f', '#ec8f53', '#f6c99b', '#eef0ee', '#a7c6dd', '#5f93bf', '#2c5f8f'];
  A.scale = (v = A.S.var, rep = A.S.rep) => {
    if (rep === 'abs') {
      if (v === 'jours') return { d: [0, 250], c: SEQ_J, t: 'Jours avec ≥ 30 cm de neige naturelle', u: 'j' };
      if (v === 'neige') return { d: [0, 1400], c: SEQ_N, t: 'Précipitations neigeuses nov.-avril', u: 'kg m⁻²' };
      return { d: [-10, 8], c: DIV_T, t: 'Température moyenne nov.-avril', u: '°C', mid: 0 };
    }
    if (rep === 'delta') {
      if (v === 'jours') return { d: [-120, 120], c: DIV_L, t: 'Écart de durée d\'enneigement', u: 'j', mid: 0 };
      if (v === 'neige') return { d: [-400, 400], c: DIV_L, t: 'Écart de précipitations neigeuses', u: 'kg m⁻²', mid: 0 };
      return { d: [-6, 6], c: DIV_T, t: 'Anomalie de température hivernale', u: '°C', mid: 0 };
    }
    return { d: [-100, 100], c: DIV_L, t: v === 'jours' ? 'Écart relatif de durée d\'enneigement' : 'Écart relatif de précipitations neigeuses', u: '%', mid: 0 };
  };
  const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  A.rgb = (sc, x) => {
    if (x == null || !isFinite(x)) return null;
    const t = Math.max(0, Math.min(1, (x - sc.d[0]) / (sc.d[1] - sc.d[0]))) * (sc.c.length - 1), i = Math.min(sc.c.length - 2, Math.floor(t)), f = t - i;
    const a = hex(sc.c[i]), b = hex(sc.c[i + 1]); return [0, 1, 2].map(k => Math.round(a[k] + (b[k] - a[k]) * f));
  };
  // opacité du drapé sur le relief : pour une valeur, plus elle est forte, plus elle couvre ; pour un écart, plus il
  // s'éloigne de zéro, plus il couvre. Le terrain reste lisible là où le signal est faible ; la valeur reste celle de la légende.
  A.alpha = (sc, x) => {
    const t = Math.max(0, Math.min(1, (x - sc.d[0]) / (sc.d[1] - sc.d[0])));
    return Math.round(255 * (sc.mid != null ? .42 + .58 * Math.min(1, Math.abs(t - .5) * 2.4) : .5 + .5 * t));
  };
  A.col = (sc, x) => { const c = A.rgb(sc, x); return c ? `rgb(${c.join(',')})` : 'transparent'; };
  A.grad = sc => `linear-gradient(90deg,${sc.c.join(',')})`;

  /* La spatialisation (pixel -> département x tranche de 100 m -> valeur) est faite tuile par tuile dans js/maps.js. */
  return A;
})();
