/* Alpes 2100 v7 : état, données, temps (saisons, périodes climatiques, projections), échelles de couleur */
window.A = (function () {
  const A = {};
  A.YEARS = []; A.NY = 54; A.PER = ['2021-2040', '2041-2060', '2081-2100']; A.PL = ['2030', '2050', '2090'];
  A.CFG = Object.assign({ assistant: '' }, window.ALPES_CFG || {});
  A.S = { expert: false, lisse: true, frise: 'climat', vue: 'rideau', mode: 'explorer', var: 'jours', rep: 'abs', scn: 'RCP8.5', stat: 'moy', seuil: 100, pal: 'neige', ti: 57, dep: '73', alt: 1800, pvar: 'jours', op: .85, is3d: true,
    layers: { img: true, data: true, seuil: true, perte: true, attenue: true, relief: true, deps: true, villes: true, stations: true, sommets: true, hydro: true, frontieres: true, expo: true }, station: null, cmpStations: [] };
  const subs = [];
  A.on = f => subs.push(f);
  A.set = (patch, src) => { Object.assign(A.S, patch); subs.forEach(f => f(patch, src)); };
  A.esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  A.nf = (v, d = 0) => v == null || !isFinite(v) ? '–' : Number(v).toLocaleString('fr-FR', { maximumFractionDigits: d, minimumFractionDigits: d });
  A.sg = (v, d = 0) => v == null || !isFinite(v) ? '–' : (v > 0 ? '+' : v < 0 ? '−' : '±') + A.nf(Math.abs(v), d);
  // v5 : un seul nom par grandeur, dans tout le site ; la neige tombée est en mm d'eau (kg m⁻², unité de la fiche CDS)
  A.VARS = { jours: { nom: 'Jours de neige au sol', court: 'Jours de neige', u: 'j', unite: 'jours par an avec au moins 30 cm de neige naturelle au sol', d: 0 },
    neige: { nom: 'Neige tombée (nov.-avril)', court: 'Neige tombée', u: 'mm', unite: "mm d'eau (kg m⁻²), cumul novembre-avril", d: 0 },
    temp: { nom: 'Température hivernale', court: 'Température', u: '°C', unite: '°C, moyenne novembre-avril', d: 1 } };
  A.SCN = { 'RCP4.5': 'émissions modérées (RCP4.5)', 'RCP8.5': 'fortes émissions (RCP8.5)' };
  A.SCNC = { 'RCP4.5': 'RCP4.5', 'RCP8.5': 'RCP8.5' };
  A.PERL = { '2021-2040': '2021-2040 (horizon 2030)', '2041-2060': '2041-2060 (horizon 2050)', '2081-2100': '2081-2100 (fin du siècle)' };
  A.REFL = 'fin du XXᵉ siècle (1986-2005)';
  // neige fraîche : ordre de grandeur seulement, masse volumique 70 à 130 kg/m³ (hypothèse du projet, absente du jeu de données)
  A.cmFraiche = mm => mm == null ? null : [mm * 100 / 130, mm * 100 / 70];
  A.cmTxt = mm => { const r = A.cmFraiche(mm); if (!r) return ''; const f = x => x >= 100 ? A.nf(x / 100, 1) + ' m' : A.nf(Math.round(x / 5) * 5) + ' cm'; return `≈ ${f(r[0])} à ${f(r[1])} de neige fraîche cumulée`; };
  A.STAT = { moy: 'moyenne des simulations', q10: 'Q10 (simulations basses)', q90: 'Q90 (simulations hautes)' };

  /* ---------- chargement ---------- */
  // v4 : la page est dans /v4/ ; les données climatiques et les tuiles de calcul (relief GLO-30, départements) sont
  // partagées avec la racine du site, les fonds propres à la v4 (Sentinel-2 continu, contours) sont dans /v4/.
  const here = location.href.replace(/[#?].*$/, '').replace(/[^/]*$/, ''), base = new URL('../', here).href;
  A.base = base; A.here = here; A.v4 = base + 'v4/'; // fonds d'image et bibliothèque partagés avec la v4 (lecture seule)
  async function getJSON(p) { const r = await fetch(new URL(p, base)); if (!r.ok) throw new Error(p + ' : ' + r.status); return r.json(); }
  A.load = async function (prog) {
    const files = ['data/climat.json', 'data/indicateurs.json', 'data/surfaces.json', 'data/raster/meta.json',
      'data/geo/departements.json', 'data/geo/departements_voisins.json', 'data/geo/frontieres.json', 'data/geo/rivieres.json',
      'data/geo/lacs.json', 'data/geo/villes.json', 'data/geo/sommets.json', 'data/geo/stations.json'];
    const expo = getJSON('data/exposition.json').catch(() => null);
    let done = 0; const res = await Promise.all(files.map(f => getJSON(f).then(v => { prog(++done / (files.length + 1), f); return v; })));
    [A.C, A.I, A.SU, A.RM] = res; A.G = {};
    ['deps', 'voisins', 'frontieres', 'rivieres', 'lacs', 'villes', 'sommets', 'stations'].forEach((k, i) => A.G[k] = res[4 + i]);
    A.YEARS = A.C.meta.annees; A.NY = A.YEARS.length;
    A.DEPS = A.C.deps; A.byCode = {}; A.DEPS.forEach((d, i) => { A.byCode[d.code] = d; d.idx = i + 1; });
    // référence UERRA 1961-1990 par tranche
    // v6 : l'année d'un fichier UERRA est l'année de DÉBUT de la saison (vérifié dans les fichiers NetCDF originaux :
    // axe de temps « days since AAAA-08-01 » et 366 jours seulement quand la saison AAAA-AAAA+1 contient un 29 février).
    // Indice 0 = saison 1961-1962 … indice 53 = saison 2014-2015.
    const mean = (row, a, b) => { let s = 0, n = 0; for (let y = 0; y < row.length; y++) if (A.YEARS[y] >= a && A.YEARS[y] <= b && row[y] != null) { s += row[y]; n++; } return n ? s / n : null; };
    A.refU = {}; A.cU = {}; A.roll = {};
    A.DEPS.forEach(d => { A.refU[d.code] = {}; A.cU[d.code] = {}; A.roll[d.code] = {};
      for (const v in A.VARS) {
        A.refU[d.code][v] = A.C.passe[d.code][v].map(row => mean(row, 1961, 1990));
        A.cU[d.code][v] = A.C.passe[d.code][v].map(row => [mean(row, 1961, 1990), mean(row, 1985, 2014)]);
        // moyenne glissante sur les 10 saisons qui finissent à la saison i (null avant la 10e saison)
        A.roll[d.code][v] = A.C.passe[d.code][v].map(row => row.map((_, i) => { if (i < 9) return null; let s = 0, n = 0; for (let k = i - 9; k <= i; k++) if (row[k] != null) { s += row[k]; n++; } return n >= 8 ? s / n : null; }));
      } });
    // unité de la neige tombée : vérifiée sur la fiche du jeu de données (kg m-2), le fichier JSON garde l'ancienne mention
    A.C.meta.variables.neige.unite = "mm d'eau (kg m⁻²)";
    A.C.meta.variables.neige.definition = "Cumul des chutes de neige de novembre à avril, en masse par surface : 1 kg m⁻² = 1 mm d'eau (unité donnée par la fiche du jeu sur le Climate Data Store). Ce n'est pas une hauteur de neige au sol.";
    // exposition des versants (Sentinel-2 2018-2025, scripts 12-13) : facultatif, la carte fonctionne sans
    A.EXPO = await expo;
    // l'atlas garde ses six secteurs départementaux ; les secteurs ajoutés pour l'immersion (Avoriaz) ne changent pas ses moyennes
    if (A.EXPO) { const six = ['chamonix', 'valthorens', 'alpedhuez', 'serrechevalier', 'praloup', 'isola']; A.EXPO.secteurs = Object.fromEntries(six.filter(k => A.EXPO.secteurs[k]).map(k => [k, A.EXPO.secteurs[k]])); }
    A.W = A.RM.width; A.H = A.RM.height; prog(1, 'ok');
  };
  /* ---------- temps ---------- */
  // indices de temps : 0..NY-1 saisons (réanalyse) ; NY 1986-2005 (simulations) ; NY+1..NY+3 périodes futures ;
  // NY+4 et NY+5 : moyennes de la réanalyse sur 30 saisons (1961-1962 à 1990-1991, 1985-1986 à 2014-2015)
  A.NT = () => A.NY + 4; // saisons + référence + 3 horizons (ordre de la frise « saisons »)
  A.C1 = () => A.NY + 4; A.C2 = () => A.NY + 5;
  A.isSeason = ti => ti < A.NY; A.isYear = A.isSeason;
  A.isClimU = ti => ti >= A.NY + 4;
  A.isU = ti => ti < A.NY || ti >= A.NY + 4; // réanalyse
  A.isModel = ti => ti >= A.NY && ti <= A.NY + 3;
  A.isFut = ti => ti > A.NY && ti <= A.NY + 3;
  A.saison = y => `${y}-${y + 1}`;
  A.FRISE = () => [A.NY + 4, A.NY + 5, A.NY, A.NY + 1, A.NY + 2, A.NY + 3]; // frise « climat »
  A.key = (ti, scn = A.S.scn) => !A.isModel(ti) ? null : ti === A.NY ? 'HIST|1986-2005' : scn + '|' + A.PER[ti - A.NY - 1];
  A.lisseOn = ti => A.isSeason(ti) && A.S.lisse && ti >= 9;
  A.tLabel = (ti, lisse = A.lisseOn(ti)) => A.isSeason(ti) ? (lisse ? `10 saisons ${A.YEARS[ti] - 9}-${A.YEARS[ti] + 1}` : 'Saison ' + A.saison(A.YEARS[ti])) : ti === A.NY ? '1986-2005' : ti === A.NY + 4 ? '1961-1991' : ti === A.NY + 5 ? '1985-2015' : A.PER[ti - A.NY - 1];
  A.tShort = ti => A.isSeason(ti) ? String(A.YEARS[ti]) : ti === A.NY ? '1986-2005' : ti === A.NY + 4 ? '1961-1991' : ti === A.NY + 5 ? '1985-2015' : A.PL[ti - A.NY - 1];
  A.tSub = (ti, scn = A.S.scn, lisse = A.lisseOn(ti)) => A.isSeason(ti) ? (lisse ? `réanalyse, moyenne des saisons ${A.saison(A.YEARS[ti] - 9)} à ${A.saison(A.YEARS[ti])}` : 'réanalyse, une saison isolée (août à juillet)') : A.isClimU(ti) ? `réanalyse, moyenne des saisons ${ti === A.NY + 4 ? '1961-1962 à 1990-1991' : '1985-1986 à 2014-2015'}` : ti === A.NY ? 'simulations, fin du XXᵉ siècle (référence des projections)' : A.SCN[scn] + ', moyenne de 20 ans des simulations';
  A.refLabel = ti => A.isU(ti) ? 'moyenne 1961-1991 de la réanalyse' : 'référence 1986-2005 des simulations';
  A.refTi = ti => A.isU(ti) ? A.NY + 4 : A.NY;

  /* ---------- exposition des versants (estimation fondée sur les observations Sentinel-2) ----------
     Chaque département est rattaché à un secteur observé (30 km × 30 km) ; décalage d'altitude équivalente par
     exposition (m, médiane 1 500-3 000 m, années 2018-2019 à 2024-2025). Un versant nord « se comporte » comme un terrain
     plus haut, un versant sud comme un terrain plus bas. Ne s'applique qu'aux jours de neige au sol. */
  A.EXPO_SECT = { '74': 'chamonix', '73': 'valthorens', '38': 'alpedhuez', '05': 'serrechevalier', '04': 'praloup', '06': 'isola' };
  A.EXPO_DIR = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];
  A.EXPO_NOM = { N: 'nord', NE: 'nord-est', E: 'est', SE: 'sud-est', S: 'sud', SO: 'sud-ouest', O: 'ouest', NO: 'nord-ouest', plat: 'replat' };
  A.expoSec = code => A.EXPO && A.EXPO.secteurs[A.EXPO_SECT[code]] || null;
  A.expoOn = st => !!(A.EXPO && st.layers && st.layers.expo && st.var === 'jours');
  // décalage (m) pour un azimut de descente (degrés, 0 = nord) et une pente (degrés) ; raccord linéaire entre secteurs,
  // effet nul sur les replats (< 5°), plein au-delà de 15° (classes observées : pente ≥ 10°)
  A.expoShift = (code, az, pente) => { const s = A.expoSec(code); return s ? CLIM.shift(A.EXPO_DIR.map(k => s.decalage_retenu[k] ?? 0), az, pente) : 0; };
  // jours de neige estimés pour un versant nord / sud à l'altitude alt (profil du département décalé)
  A.expoNS = (code, vals, alt) => { const s = A.expoSec(code), alts = A.byCode[code].alts; if (!s) return null; const i = alts.indexOf(alt); if (i < 0) return null;
    const f = dz => A.profShift(alts, vals, dz)[i]; return { n: f(s.decalage_retenu.N), s: f(s.decalage_retenu.S), dN: s.decalage_retenu.N, dS: s.decalage_retenu.S, sec: s }; };
  A.expoDir = az => A.EXPO_DIR[Math.round((((az % 360) + 360) % 360) / 45) % 8];
  // profil d'un département décalé : valeur à l'altitude z + décalage (raccord linéaire entre tranches, sans extrapolation)
  A.profShift = (alts, vals, dz) => alts.map(a => { const z = a + dz; if (z < alts[0] || z > alts[alts.length - 1]) return null;
    const k = Math.min(alts.length - 2, Math.floor((z - alts[0]) / 100)), f = (z - alts[k]) / 100; return vals[k] == null || vals[k + 1] == null ? null : vals[k] + (vals[k + 1] - vals[k]) * f; });

  /* ---------- valeurs ---------- */
  A.ai = (code, alt) => A.byCode[code].alts.indexOf(alt);
  A.raw = (code, v, ti, i, scn = A.S.scn, stat = A.S.stat, lisse = A.S.lisse) => {
    if (i < 0) return null;
    if (ti < A.NY) return lisse && ti >= 9 ? A.roll[code][v][i][ti] : A.C.passe[code][v][i][ti];
    if (ti >= A.NY + 4) return A.cU[code][v][i][ti - A.NY - 4];
    const k = A.key(ti, scn); return A.C.futur[code][k][v][stat][i];
  };
  A.ref = (code, v, ti, i) => i < 0 ? null : A.isU(ti) ? A.refU[code][v][i] : A.C.futur[code]['HIST|1986-2005'][v].moy[i];
  A.val = (code, v, ti, i, rep = A.S.rep, scn = A.S.scn, stat = A.S.stat, lisse = A.S.lisse) => {
    const x = A.raw(code, v, ti, i, scn, stat, lisse); if (x == null) return null;
    if (rep === 'abs') return x;
    const r = A.ref(code, v, ti, i); if (r == null) return null;
    if (rep === 'delta') return x - r;
    if (v === 'temp') return null;
    if (v === 'jours' && r < 5) return null;
    if (r <= 0) return null;
    return (x - r) / r * 100;
  };
  // un écart n'a pas de sens pour la période de référence elle-même (il vaut zéro partout)
  A.noDelta = ti => ti === A.NY || ti === A.NY + 4;
  A.profile = (code, v, ti, rep = 'abs', scn = A.S.scn, stat = 'moy') => A.byCode[code].alts.map((a, i) => A.val(code, v, ti, i, rep, scn, stat));
  A.seuilAlt = (code, T, key) => A.I.seuils[code][T][key];

  /* ---------- échelles ---------- */
  // v6 : rampes qui ne ressemblent plus à de la neige (le blanc se confondait avec les glaciers de l'image satellite) :
  // du sable (peu) au bleu nuit (beaucoup), luminosité décroissante et monotone, lisible en daltonisme (type « YlGnBu »)
  const SEQ_J = ['#e9d8a6', '#c9d48f', '#8fc18a', '#4fa58f', '#2b8597', '#2a6497', '#2d4489', '#2a2a6b'];
  const SEQ_N = ['#efe1c4', '#d6c9de', '#b3b2da', '#8f98cf', '#6d7cc0', '#5260aa', '#3e468e', '#2c2f6c'];
  // v7 : nombre impair de couleurs, pour que le neutre tombe exactement sur zéro (en v6 il était décalé de 11 jours)
  const DIV_T = ['#1f4e7c', '#3f7bab', '#7fadd0', '#bcd6e8', '#eef0ee', '#f8d2ab', '#ef9c62', '#d2552a', '#8a2412'], DIV_L = DIV_T.slice().reverse();
  /* v7 : palette « Neige » du relief (par défaut). La carte est sombre et froide, la donnée est la seule neige : roche brune
     là où elle ne tient pas, bleu puis blanc là où elle dure ; clarté strictement croissante. Pour un écart, neutre
     sombre et couleurs vives aux extrémités : corail = perte ou réchauffement. La palette « Contraste » (v6) reste au choix. */
  const N_SEQ = ['#5a4a3f', '#655a54', '#667d90', '#8dbadb', '#c8e3f3', '#eaf6fc', '#f8fdff', '#ffffff'];
  const N_LOSS = ['#ffb08a', '#ff7a47', '#d9502a', '#863f2f', '#3d434a', '#3a6685', '#4a94c4', '#7cc0ea', '#c4e4fa'], N_WARM = N_LOSS.slice().reverse();
  A.scale = (v = A.S.var, rep = A.S.rep) => {
    if (rep === 'abs') {
      if (v === 'jours') return { d: [0, 250], c: SEQ_J, t: 'Jours par an avec au moins 30 cm de neige au sol', u: 'j' };
      if (v === 'neige') return { d: [0, 1400], c: SEQ_N, t: "Neige tombée de novembre à avril (mm d'eau)", u: 'mm' };
      return { d: [-10, 10], c: DIV_T, t: 'Température moyenne nov.-avril', u: '°C', mid: 0 };
    }
    if (rep === 'delta') {
      if (v === 'jours') return { d: [-80, 80], c: DIV_L, t: 'Jours de neige au sol gagnés ou perdus', u: 'j', mid: 0 };
      if (v === 'neige') return { d: [-300, 300], c: DIV_L, t: "Écart de neige tombée (mm d'eau)", u: 'mm', mid: 0 };
      return { d: [-5, 5], c: DIV_T, t: 'Réchauffement hivernal', u: '°C', mid: 0 };
    }
    return { d: [-100, 100], c: DIV_L, t: v === 'jours' ? 'Jours de neige au sol : écart en %' : 'Neige tombée : écart en %', u: '%', mid: 0 };
  };
  A.mapScale = (v, rep, pal = A.S.pal) => {
    const sc = A.scale(v, rep); if (pal === 'contraste') return sc;
    return { ...sc, c: sc.mid == null ? N_SEQ : v === 'temp' ? N_WARM : N_LOSS };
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
    // v6 : couverture presque constante, pour qu'une couleur pâle ne soit pas en plus effacée (pas d'amplification)
    return Math.round(255 * (sc.mid != null ? .72 + .28 * Math.min(1, Math.abs(t - .5) * 2) : .86));
  };
  A.col = (sc, x) => { const c = A.rgb(sc, x); return c ? `rgb(${c.join(',')})` : 'transparent'; };
  A.grad = sc => `linear-gradient(90deg,${sc.c.join(',')})`;


  /* ---------- glossaire (survol des termes soulignés en pointillé) ---------- */
  A.GL = {
    rcp45: ['RCP4.5, émissions modérées', "Scénario du GIEC où les émissions de gaz à effet de serre plafonnent vers 2040 puis baissent. Ce n'est pas l'objectif de l'accord de Paris (plus proche du RCP2.6, absent de ce jeu de données)."],
    rcp85: ['RCP8.5, fortes émissions', 'Scénario du GIEC où les émissions continuent d\'augmenter tout au long du siècle. C\'est la trajectoire la plus chaude étudiée ici.'],
    rcp: ['Scénario RCP', 'Trajectoire hypothétique des concentrations de gaz à effet de serre (« Representative Concentration Pathway »). Un scénario n\'est pas une prévision : il décrit ce qui arriverait si les émissions suivaient cette trajectoire.'],
    reanalyse: ['Réanalyse (UERRA)', 'Reconstitution du climat passé par un modèle qui assimile les observations disponibles. Ici, saisons 1961-1962 à 2014-2015 (août à juillet). C\'est ce qui se rapproche le plus d\'une observation continue en montagne.'],
    projection: ['Projection', 'Simulation du climat futur par des modèles, pour un scénario d\'émissions donné. Elle donne des moyennes sur 20 ans, pas la météo d\'une année précise.'],
    ensemble: ['Ensemble de simulations', 'Les projections viennent de 9 combinaisons de modèles climatiques (globaux et régionaux) par scénario. On résume leur avis par une moyenne et par leur dispersion.'],
    dispersion: ['Dispersion (Q10-Q90)', 'Intervalle où se trouvent 80 % des valeurs annuelles simulées par l\'ensemble des modèles sur 20 ans : 10 % sont plus basses (Q10), 10 % plus hautes (Q90). Elle mêle la variabilité d\'une année à l\'autre et le désaccord entre modèles. Ce n\'est pas un intervalle de confiance.'],
    reference: ['Référence 1986-2005', 'Période de comparaison des simulations : fin du XXᵉ siècle. Ce n\'est pas le climat actuel, déjà plus chaud.'],
    climatologie: ['Moyenne climatique', 'Moyenne sur 20 ans. « 2050 » désigne ici la moyenne 2041-2060, pas l\'année 2050.'],
    tranche: ['Tranche d\'altitude', 'Le jeu de données donne une valeur par département et par tranche de 100 m (600 m, 700 m…). Tous les lieux d\'un même département à la même altitude reçoivent la même valeur.'],
    jours30: ['Jours de neige au sol', 'Nombre de jours par saison (août à juillet) avec au moins 30 cm de neige naturelle au sol, simulé par le modèle de manteau neigeux Crocus, sans neige de culture ni damage. 30 cm est un repère usuel pour la pratique du ski.'],
    neigemm: ['Neige tombée en mm d\'eau', 'Cumul des chutes de neige de novembre à avril, exprimé comme la lame d\'eau obtenue en faisant fondre la neige : 1 mm d\'eau = 1 kg/m². Selon sa densité, 1 mm d\'eau donne environ 0,7 à 1,5 cm de neige fraîche. Ce n\'est pas la hauteur de neige au sol, qui se tasse et fond.'],
    seuil100: ['Altitude des 100 jours', 'Altitude au-dessus de laquelle on compte au moins 100 jours par an avec 30 cm de neige naturelle. Repère classique pour l\'enneigement d\'une station (OCDE, 2007). C\'est un repère statistique, pas une limite physique.'],
    crocus: ['Crocus', 'Modèle de Météo-France qui simule le manteau neigeux (accumulation, tassement, fonte) à partir des données météorologiques.'],
    nuts3: ['Département (NUTS-3)', 'Les données sont fournies pour des unités statistiques européennes NUTS-3, qui correspondent en France aux départements.']
  };
  A.gl = (k, txt) => `<abbr class="gl" data-g="${k}" tabindex="0">${txt}</abbr>`;

  /* La spatialisation (pixel -> département x tranche de 100 m -> valeur) est faite tuile par tuile dans js/maps.js. */
  return A;
})();
