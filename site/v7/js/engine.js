/* Alpes 2100 v5 : moteur scientifique déterministe.
   Toutes les réponses chiffrées du site (questions, assistant, fiches) viennent d'ici et seulement d'ici : chaque
   nombre est lu dans data/climat.json ou data/indicateurs.json, ou calculé à partir d'eux par une formule écrite
   ci-dessous. Aucun nombre n'est produit par un modèle de langage. Chaque réponse porte ses étiquettes
   (réanalyse, projection, moyenne de 20 ans, dispersion, valeur dérivée, valeur départementale, non disponible). */
window.E = (function () {
  const A = window.A, E = {}, HK = 'HIST|1986-2005', PER = ['2021-2040', '2041-2060', '2081-2100'], SC = ['RCP4.5', 'RCP8.5'];
  E.HK = HK; E.PER = PER; E.SC = SC;
  const nf = A.nf, sg = A.sg, esc = A.esc, gl = A.gl;
  E.REP = [1200, 1800, 2400]; // altitudes de lecture par défaut : moyenne montagne, étage des stations, haute montagne

  /* ---------- arrondis du projet ---------- */
  const R = { j: x => x == null ? null : Math.round(x), t: x => x == null ? null : Math.round(x * 10) / 10, alt: x => x == null ? null : Math.round(x / 50) * 50, km: x => x == null ? null : Math.round(x / 10) * 10, pc: x => x == null || !isFinite(x) ? null : Math.round(x), mm: x => x == null ? null : Math.round(x / 5) * 5 };
  E.R = R;
  const rv = (v, x) => v === 'temp' ? R.t(x) : v === 'neige' ? R.mm(x) : R.j(x);
  const fmt = (v, x) => x == null ? '–' : nf(rv(v, x), v === 'temp' ? 1 : 0) + ' ' + (v === 'jours' ? (Math.abs(rv(v, x)) < 2 ? 'jour' : 'jours') : A.VARS[v].u);
  const fmtT = (v, x) => x == null ? '–' : nf(rv(v, x), v === 'temp' ? 1 : 0) + ' ' + A.VARS[v].u;
  const fmtD = (v, x) => x == null ? '–' : sg(rv(v, x), v === 'temp' ? 1 : 0) + ' ' + A.VARS[v].u;
  const pct = (a, b) => a == null || b == null || a <= 0 ? null : (b - a) / a * 100;
  E.fmt = fmt; E.fmtT = fmtT; E.fmtD = fmtD;

  /* ---------- lieux ---------- */
  const REG = { Nord: { nom: 'Alpes du Nord', ll: [6.35, 45.55], d: 1500 }, Sud: { nom: 'Alpes du Sud', ll: [6.45, 44.35], d: 1500 }, Alpes: { nom: 'Alpes françaises', ll: [6.45, 44.95], d: 2600 } };
  E.REG = REG;
  E.centroid = code => { const f = A.G.deps.features.find(x => x.properties.code === code); const ring = f.geometry.type === 'Polygon' ? f.geometry.coordinates[0] : f.geometry.coordinates.slice().sort((a, b) => b[0].length - a[0].length)[0][0]; let x = 0, y = 0; ring.forEach(c => { x += c[0]; y += c[1]; }); return [x / ring.length, y / ring.length]; };
  E.place = (p) => {
    if (!p || p.type === 'all') return { type: 'all', g: 'Alpes', nom: 'les Alpes françaises (6 départements)', court: 'Alpes françaises', ll: REG.Alpes.ll, d: REG.Alpes.d };
    if (p.type === 'region') return { type: 'region', g: p.g, nom: REG[p.g].nom, court: REG[p.g].nom, ll: REG[p.g].ll, d: REG[p.g].d };
    if (p.type === 'dep') { const d = A.byCode[p.code]; return { type: 'dep', code: d.code, nom: d.nom, court: d.nom, ll: E.centroid(d.code), d: 900, alpes: d.alpes }; }
    if (p.type === 'station') { const f = A.G.stations.features.find(x => x.properties.nom === p.nom); if (!f) return null; const s = f.properties, d = A.byCode[s.dep]; return { type: 'station', nom: s.nom, court: s.nom, code: s.dep, dep: d.nom, s, ll: f.geometry.coordinates, d: 420 }; }
    return null;
  };
  const PLUR = { '05': 1, '04': 1, '06': 1 };
  E.dans = P => P.type === 'all' ? 'dans les Alpes françaises' : P.type === 'region' ? 'dans les ' + P.nom : P.type === 'station' ? 'à ' + P.nom : (PLUR[P.code] ? 'dans les ' : 'en ') + P.nom;
  E.bandOf = (code, alt) => { const d = A.byCode[code], a = Math.round(alt / 100) * 100, c = Math.max(d.alts[0], Math.min(d.alts[d.alts.length - 1], a)); return { alt: c, capped: c !== a, wanted: a }; };

  /* ---------- lectures ---------- */
  E.k = (scn, per) => per === 'ref' ? HK : scn + '|' + per;
  E.at = (code, v, k, alt, st = 'moy') => { const i = A.ai(code, alt); return i < 0 ? null : A.C.futur[code][k][v][st][i]; };
  E.reg = (g, v, k, alt) => { const Rg = A.I.regional, i = Rg.alts.indexOf(alt); return i < 0 ? null : Rg[g][k][v][i]; };
  // valeur à une altitude pour un lieu (département ou région) ; q10/q90 seulement pour un département
  E.pv = (P, v, k, alt, st = 'moy') => P.type === 'dep' || P.type === 'station' ? E.at(P.code, v, k, alt, st) : st === 'moy' ? E.reg(P.g, v, k, alt) : null;
  // moyenne sur toute la surface couverte par les tranches, pondérée par la surface de chaque tranche
  E.wmean = (codes, k, v) => { let s = 0, w = 0; codes.forEach(c => { const b = A.SU.departements[c].bandes; A.byCode[c].alts.forEach((a, i) => { const x = A.C.futur[c][k][v].moy[i]; if (x != null && b[a]) { s += x * b[a]; w += b[a]; } }); }); return w ? s / w : null; };
  E.codes = P => P.type === 'dep' || P.type === 'station' ? [P.code] : P.type === 'region' ? A.DEPS.filter(d => d.alpes === P.g).map(d => d.code) : A.DEPS.map(d => d.code);
  E.seuil = (P, T, k) => {
    if (P.type === 'dep' || P.type === 'station') return A.I.seuils[P.code][T] && A.I.seuils[P.code][T][k] || A.seuilAt(P.code, T, k === HK ? A.NY : A.NY + 1 + PER.indexOf(k.split('|')[1]), k.split('|')[0]);
    const Rg = A.I.regional; return A.seuilProfil(Rg.alts, Rg[P.g][k].jours, T);
  };
  E.surf = (codes, T, k) => { let km = 0, tot = 0; codes.forEach(c => { const s = A.I.surfaces[c]; tot += s.total_km2; km += s.par_seuil[T][k].km2; }); return { km2: km, pct: km / tot * 100, tot }; };
  E.altOK = (P, alt) => P.type === 'dep' || P.type === 'station' ? A.byCode[P.code].alts.includes(alt) : A.I.regional.alts.includes(alt);
  E.alts = P => P.type === 'dep' || P.type === 'station' ? A.byCode[P.code].alts : A.I.regional.alts;

  /* ---------- étiquettes ---------- */
  const TAGS = { reanalyse: ['Passé reconstitué', 'reanalyse'], projection: ['Projection', 'projection'], climatologie: ['Moyenne de 20 ans', 'climatologie'], dispersion: ['Dispersion des simulations', 'dispersion'], derive: ['Calcul du projet', null], departement: ['Valeur départementale', 'tranche'], indispo: ['Non disponible', null], reference: ['Réf. 1986-2005', 'reference'], observation: ['Observation satellite', null], estimation: ['Estimation', null] };
  E.TAGS = TAGS;
  const seuilTxt = r => !r ? 'non calculable' : r.statut === 'non_atteint' ? (r.max ? `hors d'atteinte (au mieux ${nf(Math.round(r.max[0]))} jours, vers ${nf(r.max[1])} m)` : 'hors d\'atteinte dans les tranches disponibles') : r.statut === 'sous_min' ? `dès ${nf(r.alt)} m (tranche la plus basse)` : `vers ${nf(R.alt(r.alt))} m`;
  const seuilFlag = r => r && (r.croisements > 1 || r.statut === 'non_durable') ? ' <span class="m">(repère approximatif : le profil franchit le seuil plusieurs fois)</span>' : '';
  E.seuilTxt = seuilTxt;
  const scnL = s => `${gl(s === 'RCP4.5' ? 'rcp45' : 'rcp85', A.SCN[s])}`;
  const perL = p => p === 'ref' ? A.REFL : `${gl('climatologie', p)}`;
  const dispTxt = (P, v, k, alt) => { const lo = E.pv(P, v, k, alt, 'q10'), hi = E.pv(P, v, k, alt, 'q90'); return lo == null ? '' : ` Selon les années et les modèles, les valeurs simulées vont de ${fmt(v, lo)} à ${fmt(v, hi)} (${gl('dispersion', '80 % des valeurs')}).`; };

  /* ---------- réponses ---------- */
  const out = (o) => Object.assign({ titre: '', html: '', faits: [], tags: [], chart: null, action: null, suite: [], q: null }, o);
  const fact = (lab, val, src) => ({ lab, val, src });

  // 1. le passé : ce que la réanalyse a déjà enregistré
  E.passe = q => {
    const v = q.var || 'jours', P = E.place(q.place), alt = q.alt || 1800, V = A.VARS[v];
    const codes = E.codes(P).filter(c => A.byCode[c].alts.includes(alt));
    if (!codes.length) return E.indispo(`Pas de tranche ${nf(alt)} m dans ce département.`);
    const rows = codes.map(c => { const i = A.ai(c, alt), h = A.I.histo[c][v][i]; return { c, nom: A.byCode[c].nom, a: h.ref_1961_1990, b: h.moy_1985_2014, pente: h.pente_decennie, p: h.p, mn: h.min, mx: h.max }; });
    const one = rows.length === 1 ? rows[0] : null, d = v === 'temp' ? 1 : 0;
    let html;
    if (q.year && one) {
      const yi = A.YEARS.indexOf(q.year), x = A.C.passe[one.c][v][A.ai(one.c, alt)][yi];
      html = `<p>Saison ${A.saison(q.year)}, ${esc(one.nom)}, ${nf(alt)} m : <b>${fmt(v, x)}</b> (${V.nom.toLowerCase()}), contre ${fmt(v, one.a)} en moyenne sur 1961-1991.</p>`;
    } else if (one) {
      html = `<p>À ${nf(alt)} m ${esc(E.dans({ type: 'dep', code: one.c, nom: one.nom }))}, le ${gl('reanalyse', 'passé reconstitué')} donne en moyenne <b>${fmt(v, one.a)}</b> sur 1961-1991 et <b>${fmt(v, one.b)}</b> sur 1985-2015, soit <b>${fmtD(v, one.b - one.a)}</b>${v !== 'temp' && pct(one.a, one.b) != null ? ` (${sg(R.pc(pct(one.a, one.b)))} %)` : ''}.</p>
        <p>La tendance de fond est de ${sg(one.pente, v === 'temp' ? 2 : 1)} ${V.u} par décennie${one.p < .05 ? '' : ', mais elle n\'est pas statistiquement nette (p ≥ 0,05)'}. D'une saison à l'autre, les écarts restent grands : de ${fmt(v, one.mn[0])} (${A.saison(one.mn[1])}) à ${fmt(v, one.mx[0])} (${A.saison(one.mx[1])}).</p>`;
    } else {
      html = `<p>À ${nf(alt)} m, entre 1961-1991 et 1985-2015, le ${gl('reanalyse', 'passé reconstitué')} montre :</p><table class="tb"><tr><th>Département</th><th>1961-1991</th><th>1985-2015</th><th>Écart</th></tr>${rows.map(r => `<tr><td>${esc(r.nom)}</td><td>${fmtT(v, r.a)}</td><td>${fmtT(v, r.b)}</td><td>${fmtD(v, r.b - r.a)}</td></tr>`).join('')}</table>`;
    }
    html += `<p class="m">Données de l'été 1961 à l'été 2015 seulement : le jeu ne contient pas d'années plus récentes. Une saison va d'août à juillet et porte ses deux années.</p>`;
    const c0 = one ? one.c : '73';
    return out({ titre: one ? `Le passé à ${nf(alt)} m, ${one.nom}` : `Le passé à ${nf(alt)} m`, html, tags: ['reanalyse', 'departement'],
      faits: rows.flatMap(r => [fact(`${r.nom} ${alt} m, 1961-1991`, rv(v, r.a)), fact(`${r.nom} ${alt} m, 1985-2015`, rv(v, r.b)), fact('écart', rv(v, r.b - r.a))]),
      chart: one ? { kind: 'passe', code: c0, v, alt } : { kind: 'barsPasse', rows, v },
      action: { set: { var: v, rep: q.year ? 'abs' : 'delta', ti: q.year ? A.YEARS.indexOf(q.year) : A.NY + 5, lisse: false, dep: c0, alt }, fly: { ll: P.ll, d: P.d } },
      suite: ['Et d\'ici 2050 ?', 'Quels départements sont les plus touchés ?'] });
  };

  // 2. le futur : valeur et changement à une période, un ou deux scénarios
  E.futur = q => {
    const v = q.var || 'jours', P = E.place(q.place); if (!P) return E.indispo();
    if (P.type === 'station') return E.station(q);
    const V = A.VARS[v], pers = q.per ? [q.per] : ['2041-2060', '2081-2100'], scns = q.scn && q.scn !== 'both' ? [q.scn] : SC;
    let alts = q.alt ? [q.alt] : E.REP.filter(a => E.altOK(P, a));
    if (q.alt && !E.altOK(P, q.alt)) { const al = E.alts(P); return E.indispo(`Pas de tranche ${nf(q.alt)} m pour ${esc(P.court)} : les données vont de ${nf(al[0])} à ${nf(al[al.length - 1])} m.`); }
    const main = alts.includes(1800) ? 1800 : alts[0], faits = [];
    const cell = (alt, k) => { const r = E.pv(P, v, HK, alt), x = E.pv(P, v, k, alt); faits.push(fact(`${P.court} ${alt} m ${k}`, rv(v, x))); return { r, x, d: x != null && r != null ? x - r : null, p: v === 'temp' ? null : pct(r, x) }; };
    const r0 = E.pv(P, v, HK, main); faits.push(fact(`${P.court} ${main} m 1986-2005`, rv(v, r0)));
    const per = pers[pers.length - 1];
    const parts = scns.map(s => { const c = cell(main, E.k(s, per)); return `<b>${fmt(v, c.x)}</b> avec ${scnL(s)} (${fmtD(v, c.d)}${c.p != null ? `, ${sg(R.pc(c.p))} %` : ''})`; });
    let html = `<p>À ${nf(main)} m ${esc(E.dans(P))}, on comptait en moyenne <b>${fmt(v, r0)}</b> ${v === 'jours' ? 'de neige au sol par an ' : ''}à la ${gl('reference', 'fin du XXᵉ siècle (1986-2005)')}. Pour ${perL(per)}, la moyenne des simulations donne ${parts.join(' et ')}.${P.type === 'dep' ? dispTxt(P, v, E.k(scns[scns.length - 1], per), main) : ''}</p>`;
    // exposition (estimation fondée sur Sentinel-2) : versant nord / sud, pour un département et les jours de neige
    if (v === 'jours' && P.type === 'dep' && A.EXPO && A.S.layers.expo) {
      const s2 = scns[scns.length - 1], prof = k => A.byCode[P.code].alts.map(a => E.pv(P, 'jours', k, a)), x0 = A.expoNS(P.code, prof(HK), main), x1 = A.expoNS(P.code, prof(E.k(s2, per)), main);
      if (x0 && x1) html += `<p>Selon l'exposition (estimation d'après les observations Sentinel-2) : à ${nf(main)} m, un versant nord passerait de ${fmt(v, x0.n)} à <b>${fmt(v, x1.n)}</b> et un versant sud de ${fmt(v, x0.s)} à <b>${fmt(v, x1.s)}</b> (${scnL(s2)}, ${perL(per)}).</p>`;
    }
    if (v === 'neige') html += `<p class="m">En neige fraîche, ${fmt(v, r0)} d'eau représentent ${A.cmTxt(r0)} sur l'hiver (hypothèse de densité 70 à 130 kg/m³). Ce cumul n'est pas la hauteur de neige au sol.</p>`;
    if (alts.length > 1 || pers.length > 1) {
      html += `<table class="tb"><tr><th>Altitude</th><th>1986-2005</th>${pers.flatMap(p => scns.map(s => `<th>${p.slice(0, 4) === '2021' ? '2030' : p.slice(0, 4) === '2041' ? '2050' : '2090'} · ${s.slice(3)}</th>`)).join('')}</tr>${alts.map(a => `<tr><td>${nf(a)} m</td><td>${fmtT(v, E.pv(P, v, HK, a))}</td>${pers.flatMap(p => scns.map(s => { const c = cell(a, E.k(s, p)); return `<td>${fmtT(v, c.x)}<br><span class="m">${fmtD(v, c.d)}</span></td>`; })).join('')}</tr>`).join('')}</table>
        <p class="m">2030 = moyenne 2021-2040 ; 2050 = moyenne 2041-2060 ; 2090 = moyenne 2081-2100. 4.5 : émissions modérées ; 8.5 : fortes émissions.</p>`;
    }
    if (P.type !== 'dep') html += `<p class="m">Valeur régionale : moyenne des départements à altitude égale, pondérée par la surface de chaque tranche.</p>`;
    return out({ titre: `${V.nom}, ${P.court}`, html, faits, tags: ['projection', 'climatologie', 'reference', P.type === 'dep' ? 'dispersion' : 'derive', 'departement'],
      chart: { kind: 'profile', P, v, per, scns }, action: { set: { var: v, rep: 'delta', ti: A.NY + 1 + PER.indexOf(per), scn: scns[scns.length - 1], dep: P.type === 'dep' ? P.code : A.S.dep, alt: main }, fly: { ll: P.ll, d: P.d } },
      suite: [v === 'jours' ? 'À quelle altitude la neige résiste-t-elle ?' : 'Et les jours de neige au sol ?', 'Qu\'est-ce que ça change de limiter les émissions ?'] });
  };

  // 3. classement des départements
  E.classement = q => {
    const v = q.var || 'jours', per = q.per || '2081-2100', s = q.scn && q.scn !== 'both' ? q.scn : 'RCP8.5', k = E.k(s, per), alt = q.alt || 1800;
    const rows = A.DEPS.map(d => { const r = E.wmean([d.code], HK, v), f = E.wmean([d.code], k, v), ra = E.at(d.code, v, HK, alt), fa = E.at(d.code, v, k, alt); return { d, r, f, dd: f - r, p: v === 'temp' ? null : pct(r, f), ra, fa }; });
    const key = v === 'temp' ? (x => -x.dd) : (x => x.p);
    rows.sort((a, b) => key(a) - key(b));
    const top = rows[0], last = rows[rows.length - 1];
    const html = `<p>${v === 'temp' ? `Le réchauffement hivernal le plus fort` : `La perte relative la plus forte`} pour ${perL(per)} avec ${scnL(s)} concerne <b>${esc(top.d.nom)}</b> (${v === 'temp' ? fmtD(v, top.dd) : sg(R.pc(top.p)) + ' %'}), la plus faible <b>${esc(last.d.nom)}</b> (${v === 'temp' ? fmtD(v, last.dd) : sg(R.pc(last.p)) + ' %'}).</p>
      <table class="tb"><tr><th>Département</th><th>Moyenne du département<br>1986-2005 → ${per}</th><th>${v === 'temp' ? 'Écart' : 'Écart %'}</th><th>À ${nf(alt)} m</th></tr>${rows.map(r => `<tr><td>${esc(r.d.nom)}</td><td>${fmtT(v, r.r)} → ${fmt(v, r.f)}</td><td>${v === 'temp' ? fmtD(v, r.dd) : sg(R.pc(r.p)) + ' %'}</td><td>${r.ra == null ? '–' : fmtD(v, r.fa - r.ra)}</td></tr>`).join('')}</table>
      <p class="m">Moyenne du département : toutes les tranches de 100 m, pondérées par leur surface. Les départements du Sud partent de plus bas : une même perte en jours y pèse plus en pourcentage.</p>`;
    return out({ titre: v === 'temp' ? 'Départements les plus réchauffés' : 'Départements les plus touchés', html, tags: ['projection', 'climatologie', 'derive', 'departement'],
      faits: rows.flatMap(r => [fact(r.d.nom + ' réf', rv(v, r.r)), fact(r.d.nom + ' futur', rv(v, r.f)), fact('écart', rv(v, r.dd)), fact('%', R.pc(r.p)), fact('alt', r.ra == null ? null : rv(v, r.fa - r.ra))]),
      chart: { kind: 'barsDeps', rows: rows.map(r => ({ n: r.d.nom, v: [rv(v, r.r), rv(v, r.f)] })), v, per, s },
      action: { set: { var: v, rep: v === 'temp' ? 'delta' : 'pct', ti: A.NY + 1 + PER.indexOf(per), scn: s }, fly: { ll: REG.Alpes.ll, d: 2600 } },
      suite: ['Les Alpes du Sud sont-elles plus menacées que celles du Nord ?', 'À quelle altitude la neige résiste-t-elle ?'] });
  };

  // 4. altitude où la neige résiste (seuil de N jours)
  E.altitude = q => {
    const T = q.seuil || 100, P = E.place(q.place && q.place.type !== 'station' ? q.place : null), pers = q.per ? [q.per] : PER, scns = q.scn && q.scn !== 'both' ? [q.scn] : SC;
    const r0 = E.seuil(P, T, HK), faits = [fact('seuil réf', R.alt(r0 && r0.alt))];
    const per = pers[pers.length - 1];
    const fs = scns.map(s => { const r = E.seuil(P, T, E.k(s, per)); faits.push(fact('seuil ' + s, R.alt(r && r.alt))); return `${seuilTxt(r)} avec ${scnL(s)}${seuilFlag(r)}`; });
    let html = `<p>Pour compter au moins ${gl('seuil100', T + ' jours par an')} avec 30 cm de neige naturelle ${esc(E.dans(P))}, il fallait être ${seuilTxt(r0)} à la ${gl('reference', 'fin du XXᵉ siècle')}${seuilFlag(r0)}. Pour ${perL(per)}, ce seuil passe ${fs.join(' et ')}.</p>`;
    html += `<table class="tb"><tr><th>Période</th>${scns.map(s => `<th>${s}</th>`).join('')}</tr><tr><td>1986-2005</td><td colspan="${scns.length}" style="text-align:center">${seuilTxt(r0)}</td></tr>${PER.map(p => `<tr><td>${p}</td>${scns.map(s => { const r = E.seuil(P, T, E.k(s, p)); return `<td>${seuilTxt(r)}${r && r.croisements > 1 ? ' *' : ''}</td>`; }).join('')}</tr>`).join('')}</table>
      <p class="m">Interpolation entre tranches de 100 m, arrondie à 50 m. * profil irrégulier : repère approximatif. Sur la carte, la ligne bleue marque ce seuil en 1986-2005, la ligne blanche à la période choisie ; les rayures corail couvrent ce qui perd le seuil.</p>`;
    if (P.type === 'all' || P.type === 'region') { const cs = E.codes(P); const a = E.surf(cs, T, HK), b = E.surf(cs, T, E.k(scns[scns.length - 1], per)); faits.push(fact('km2 ref', R.km(a.km2)), fact('km2 fut', R.km(b.km2))); html += `<p>Surface concernée : de ${nf(R.km(a.km2))} km² (${nf(R.pc(a.pct))} % du territoire) à ${nf(R.km(b.km2))} km² (${nf(R.pc(b.pct))} %) pour ${per} avec ${A.SCN[scns[scns.length - 1]]}.</p>`; }
    return out({ titre: `Altitude des ${T} jours de neige`, html, faits, tags: ['projection', 'climatologie', 'derive', 'departement'],
      chart: { kind: 'profileSeuil', P, T, per, scns }, action: { set: { var: 'jours', rep: 'abs', seuil: T, ti: A.NY + 1 + PER.indexOf(per), scn: scns[scns.length - 1], dep: P.type === 'dep' ? P.code : A.S.dep, layers: { ...A.S.layers, seuil: true, data: true } }, fly: { ll: P.ll, d: Math.min(P.d, 1300) }, anim: true },
      suite: ['Les Alpes du Sud sont-elles plus menacées que celles du Nord ?', 'Et ma station de ski ?'] });
  };

  // 5. Nord et Sud
  E.nordsud = q => {
    const v = q.var || 'jours', per = q.per || '2081-2100', s = q.scn && q.scn !== 'both' ? q.scn : 'RCP8.5', k = E.k(s, per), alt = q.alt || 1800, faits = [];
    const row = g => { const r = E.reg(g, v, HK, alt), f = E.reg(g, v, k, alt), sr = E.seuil({ type: 'region', g }, 100, HK), sf = E.seuil({ type: 'region', g }, 100, k), a = E.surf(E.codes({ type: 'region', g }), 100, HK), b = E.surf(E.codes({ type: 'region', g }), 100, k); faits.push(fact(g, rv(v, r)), fact(g, rv(v, f)), fact(g, rv(v, f - r)), fact(g, R.pc(pct(r, f))), fact(g, R.alt(sr.alt)), fact(g, R.alt(sf.alt)), fact(g, R.km(a.km2)), fact(g, R.km(b.km2)), fact(g, R.pc(pct(a.km2, b.km2)))); return { r, f, sr, sf, a, b }; };
    const N = row('Nord'), S_ = row('Sud');
    const html = `<p>À ${nf(alt)} m, les Alpes du Nord comptaient <b>${fmt(v, N.r)}</b> en 1986-2005 et les Alpes du Sud <b>${fmt(v, S_.r)}</b>. Pour ${perL(per)} avec ${scnL(s)} : <b>${fmt(v, N.f)}</b> au Nord (${fmtD(v, N.f - N.r)}${v !== 'temp' ? `, ${sg(R.pc(pct(N.r, N.f)))} %` : ''}) et <b>${fmt(v, S_.f)}</b> au Sud (${fmtD(v, S_.f - S_.r)}${v !== 'temp' ? `, ${sg(R.pc(pct(S_.r, S_.f)))} %` : ''}).</p>
      <p>L'altitude des 100 jours passe ${seuilTxt(N.sr)} → ${seuilTxt(N.sf)} au Nord et ${seuilTxt(S_.sr)} → ${seuilTxt(S_.sf)} au Sud. La surface qui garde 100 jours passe de ${nf(R.km(N.a.km2))} à ${nf(R.km(N.b.km2))} km² au Nord (${sg(R.pc(pct(N.a.km2, N.b.km2)))} %) et de ${nf(R.km(S_.a.km2))} à ${nf(R.km(S_.b.km2))} km² au Sud (${sg(R.pc(pct(S_.a.km2, S_.b.km2)))} %).</p>
      <p class="m">Nord : Haute-Savoie, Savoie, Isère. Sud : Hautes-Alpes, Alpes-de-Haute-Provence, Alpes-Maritimes. Moyenne des départements à altitude égale, pondérée par la surface des tranches.</p>`;
    return out({ titre: 'Alpes du Nord et Alpes du Sud', html, faits, tags: ['projection', 'climatologie', 'derive'], chart: { kind: 'nordsud', v, k, per, s },
      action: { set: { var: v, rep: v === 'temp' ? 'delta' : 'pct', ti: A.NY + 1 + PER.indexOf(per), scn: s }, fly: { ll: REG.Alpes.ll, d: 2600 }, tour: true },
      suite: ['Quels départements sont les plus touchés ?', 'Quelle différence entre un versant nord et un versant sud ?', 'De combien les hivers vont-ils se réchauffer ?'] });
  };

  // 5 bis. exposition des versants : observation Sentinel-2 (2018-2025) et estimation appliquée aux projections C3S
  E.exposition = q => {
    if (!A.EXPO) return E.indispo('Les données d\'exposition des versants (observations Sentinel-2) ne sont pas chargées.');
    const P = E.place(q.place), per = q.per || '2081-2100', s = q.scn && q.scn !== 'both' ? q.scn : 'RCP8.5', k = E.k(s, per), faits = [];
    const one = P && (P.type === 'dep' || P.type === 'station'), codes = one ? [P.code] : E.codes(P || E.place(null));
    const secs = codes.map(c => ({ c, x: A.expoSec(c) })).filter(o => o.x);
    if (!secs.length) return E.indispo('Pas de secteur observé pour ce lieu.');
    const avg = a => a.reduce((t, x) => t + x, 0) / a.length;
    const dN = Math.round(avg(secs.map(o => o.x.decalage_retenu.N))), dS = Math.round(avg(secs.map(o => o.x.decalage_retenu.S)));
    const yrs = secs.flatMap(o => [...o.x.decalage_annees.N, ...o.x.decalage_annees.S].map(Math.abs)).filter(x => x != null);
    faits.push(fact('dN', dN), fact('dS', -dS), fact('min', Math.min(...yrs)), fact('max', Math.max(...yrs)));
    const ft = x => x == null ? 'hors des tranches du jeu' : `vers ${nf(R.alt(x))} m`;
    const lim = (code, kk, dz) => { const alts = A.byCode[code].alts, r = A.seuilProfil(alts, alts.map(a => E.at(code, 'jours', kk, a)), 100); return r && r.alt != null && r.statut !== 'non_atteint' ? r.alt - dz : null; };
    let html = `<p>Le jeu C3S donne une seule valeur par tranche de 100 m, pour un versant moyen. Les images Sentinel-2 de 2018 à 2025 montrent qu'à altitude égale, <b>un versant nord garde la neige comme un terrain ≈ ${nf(dN)} m plus haut</b> et <b>un versant sud la perd comme un terrain ≈ ${nf(-dS)} m plus bas</b> (${one ? 'secteur ' + esc(secs[0].x.nom) : 'moyenne des ' + secs.length + ' secteurs observés'}), soit environ ${nf(dN - dS)} m d'écart entre les deux.</p>`;
    let chart = null, alt = null;
    if (one) {
      const c = P.code, x = secs[0].x, L = x.limites['100'];
      alt = P.type === 'station' ? E.bandOf(c, P.s.alt_station).alt : q.alt && E.altOK(P, q.alt) ? q.alt : 1800;
      const prof = kk => A.byCode[c].alts.map(a => E.at(c, 'jours', kk, a)), x0 = A.expoNS(c, prof(HK), alt), x1 = A.expoNS(c, prof(k), alt), m0 = E.at(c, 'jours', HK, alt), m1 = E.at(c, 'jours', k, alt);
      if (L && L.N != null && L.S != null) { faits.push(fact('obsN', R.alt(L.N)), fact('obsS', R.alt(L.S)), fact('obsT', R.alt(L.tous))); html += `<p>Observé par le satellite autour de ${esc(x.nom)} : le sol reste enneigé au moins 100 jours par an à partir d'environ ${nf(R.alt(L.N))} m sur les versants nord, contre ${nf(R.alt(L.S))} m sur les versants sud (${L.tous != null ? nf(R.alt(L.tous)) + ' m' : '–'} toutes expositions confondues, moyenne 2018-2025).</p>`; }
      if (x0 && x1) {
        [m0, m1, x0.n, x0.s, x1.n, x1.s].forEach((v, i) => faits.push(fact('j' + i, R.j(v))));
        html += `<p>Appliqué aux ${gl('jours30', 'jours de neige au sol')} du jeu C3S ${esc(E.dans(P.type === 'station' ? { type: 'dep', code: c, nom: P.dep } : P))}, à ${nf(alt)} m${P.type === 'station' ? ' (altitude de ' + esc(P.nom) + ')' : ''} :</p>
          <table class="tb"><tr><th></th><th>1986-2005</th><th>${per} · ${s.slice(3)}</th></tr><tr><td>Versant nord (estimation)</td><td>${fmtT('jours', x0.n)}</td><td><b>${fmtT('jours', x1.n)}</b></td></tr><tr><td>Versant moyen (jeu C3S)</td><td>${fmtT('jours', m0)}</td><td>${fmtT('jours', m1)}</td></tr><tr><td>Versant sud (estimation)</td><td>${fmtT('jours', x0.s)}</td><td><b>${fmtT('jours', x1.s)}</b></td></tr></table>`;
      }
      const l0 = lim(c, HK, 0), l1 = lim(c, k, 0), lN = lim(c, k, dN), lS = lim(c, k, dS);
      [l0, l1, lN, lS].forEach(v => v != null && faits.push(fact('lim', R.alt(v))));
      html += `<p>Altitude des 100 jours pour ${perL(per)} avec ${scnL(s)} : ${ft(l1)} pour le versant moyen (${ft(l0)} en 1986-2005), <b>${ft(lN)} sur un versant nord</b> et <b>${ft(lS)} sur un versant sud</b>.</p>`;
      chart = { kind: 'expo', code: c, k, per, s, dN, dS, alt };
    } else {
      const rows = secs.map(o => { const L = o.x.limites['100'] || {}; [L.N, L.S].forEach(v => v != null && faits.push(fact('o', R.alt(v)))); faits.push(fact('d', o.x.decalage_retenu.N), fact('d', -o.x.decalage_retenu.S)); return `<tr><td>${esc(o.x.nom)} <span class="m">(${o.c})</span></td><td>+${nf(o.x.decalage_retenu.N)} m</td><td>${nf(o.x.decalage_retenu.S)} m</td><td>${L.N != null ? nf(R.alt(L.N)) + ' m' : '–'}</td><td>${L.S != null ? nf(R.alt(L.S)) + ' m' : '–'}</td></tr>`; }).join('');
      html += `<table class="tb"><tr><th>Secteur observé</th><th>Décalage nord</th><th>Décalage sud</th><th>100 j observés, nord</th><th>100 j observés, sud</th></tr>${rows}</table>`;
    }
    html += `<p class="m">Décalage stable d'une année à l'autre (de ${nf(Math.min(...yrs))} à ${nf(Math.max(...yrs))} m selon les années et les secteurs). Estimation du projet : on suppose que ce décalage, mesuré pour la neige de toute épaisseur, vaut aussi pour les jours avec au moins 30 cm et ne change pas avec le climat. La température et la neige tombée ne dépendent pas de l'exposition dans ces calculs.</p>`;
    return out({ titre: `Versant nord et versant sud${one ? ', ' + P.court : ''}`, html, faits, tags: ['observation', 'estimation', 'projection', 'derive'], chart,
      action: { set: { var: 'jours', rep: 'abs', ti: A.NY + 1 + PER.indexOf(per), scn: s, ...(one ? { dep: P.code, alt } : {}), station: P && P.type === 'station' ? P.nom : null, layers: { ...A.S.layers, expo: true, data: true } }, fly: { ll: (P || REG.Alpes).ll, d: one ? Math.min(P.d, 900) : 2400, tilt: .72 } },
      suite: [one ? (alt === 2400 ? 'Et à 1 800 m ?' : 'Et à 2 400 m ?') : 'Et en Savoie ?', 'À quelle altitude la neige résiste-t-elle ?', 'Les Alpes du Sud sont-elles plus menacées que celles du Nord ?'] });
  };

  // 6. réchauffement hivernal
  E.temperature = q => {
    const P = E.place(q.place && q.place.type !== 'station' ? q.place : null), codes = E.codes(P), per = q.per || '2081-2100', scns = q.scn && q.scn !== 'both' ? [q.scn] : SC, faits = [];
    const r = E.wmean(codes, HK, 'temp');
    const parts = scns.map(s => PER.map(p => { const f = E.wmean(codes, E.k(s, p), 'temp'); faits.push(fact(s + p, R.t(f - r))); return { s, p, d: f - r, f }; }));
    const main = scns.map((s, j) => { const x = parts[j][PER.indexOf(per)]; return `<b>${fmtD('temp', x.d)}</b> avec ${scnL(s)}`; });
    const alt = q.alt || 1800, ra = E.pv(P, 'temp', HK, alt), fa = scns.map(s => E.pv(P, 'temp', E.k(s, per), alt));
    faits.push(fact('ra', R.t(ra)), ...fa.map(x => fact('fa', R.t(x))), fact('r', R.t(r)));
    const html = `<p>Sur l'ensemble ${P.type === 'all' ? 'des six départements' : P.type === 'region' ? 'des ' + esc(P.nom) : 'du département (' + esc(P.nom) + ')'}, l'hiver (novembre-avril) se réchauffe pour ${perL(per)} de ${main.join(' et de ')} par rapport à 1986-2005.</p>
      <p>À ${nf(alt)} m, la température moyenne de l'hiver passe de ${fmt('temp', ra)} à ${fa.map((x, j) => `${fmt('temp', x)} (${scns[j]})`).join(' ou ')}.${ra != null && ra < 0 && fa.some(x => x >= 0) ? ' Elle franchit donc 0 °C : la pluie remplace plus souvent la neige à cette altitude.' : ''}</p>
      <table class="tb"><tr><th>Scénario</th>${PER.map(p => `<th>${p}</th>`).join('')}</tr>${parts.map((row, j) => `<tr><td>${scns[j]}</td>${row.map(x => `<td>${fmtD('temp', x.d)}</td>`).join('')}</tr>`).join('')}</table>
      <p class="m">Moyenne sur toutes les altitudes couvertes, pondérée par la surface des tranches. Un écart en kelvin et en °C est le même nombre.</p>`;
    return out({ titre: `Réchauffement hivernal, ${P.court}`, html, faits, tags: ['projection', 'climatologie', 'derive'], chart: { kind: 'traj', code: P.type === 'dep' ? P.code : '73', v: 'temp', alt: P.type === 'dep' && E.altOK(P, alt) ? alt : 1800 },
      action: { set: { var: 'temp', rep: 'delta', ti: A.NY + 1 + PER.indexOf(per), scn: scns[scns.length - 1] }, fly: { ll: P.ll, d: P.d } },
      suite: ['Combien de jours de neige seront perdus ?', 'Quel est le lien entre température et neige ?'] });
  };

  // 7. ce que change la trajectoire d'émissions
  E.scenarios = q => {
    const v = q.var || 'jours', P = E.place(q.place && q.place.type !== 'station' ? q.place : null), alt = q.alt && E.altOK(P, q.alt) ? q.alt : 1800, faits = [];
    const r = E.pv(P, v, HK, alt);
    const rows = PER.map(p => { const a = E.pv(P, v, E.k('RCP4.5', p), alt), b = E.pv(P, v, E.k('RCP8.5', p), alt); faits.push(fact(p, rv(v, a)), fact(p, rv(v, b)), fact(p, rv(v, a - b))); return { p, a, b }; });
    const last = rows[2], mid = rows[1];
    const sauve = v === 'temp' ? last.b - last.a : last.a - last.b;
    const html = `<p>À ${nf(alt)} m ${esc(E.dans(P))}, les deux scénarios restent proches jusqu'au milieu du siècle (${fmt(v, mid.a)} contre ${fmt(v, mid.b)} en 2041-2060), puis divergent : en 2081-2100, on obtient <b>${fmt(v, last.a)}</b> avec ${scnL('RCP4.5')} et <b>${fmt(v, last.b)}</b> avec ${scnL('RCP8.5')}, pour ${fmt(v, r)} en 1986-2005.</p>
      <p>${v === 'temp' ? `Limiter les émissions évite environ <b>${fmtD(v, sauve).replace('+', '')}</b> de réchauffement hivernal en fin de siècle à cette altitude.` : `Limiter les émissions préserve environ <b>${fmt(v, sauve)}</b> ${v === 'jours' ? 'de neige au sol par an' : ''} en fin de siècle à cette altitude.`}</p>
      <table class="tb"><tr><th>Période</th><th>RCP4.5</th><th>RCP8.5</th><th>Écart</th></tr>${rows.map(x => `<tr><td>${x.p}</td><td>${fmtT(v, x.a)}</td><td>${fmtT(v, x.b)}</td><td>${fmtD(v, x.b - x.a)}</td></tr>`).join('')}</table>
      <p class="m">Les simulations du milieu de siècle dépendent surtout des émissions déjà passées : les scénarios divergent après 2050. Le jeu de données ne contient pas le RCP2.6, le plus proche de l'accord de Paris.</p>`;
    return out({ titre: 'Ce que change la trajectoire d\'émissions', html, faits, tags: ['projection', 'climatologie', 'derive'], chart: { kind: 'traj', code: P.type === 'dep' ? P.code : '73', v, alt, regional: P.type !== 'dep' ? P : null },
      action: { cmp: { A: { var: v, rep: 'abs', scn: 'RCP4.5', stat: 'moy', ti: A.NY + 3 }, B: { var: v, rep: 'abs', scn: 'RCP8.5', stat: 'moy', ti: A.NY + 3 } }, fly: { ll: P.ll, d: P.d } },
      suite: ['De combien les hivers vont-ils se réchauffer ?', 'Quels départements sont les plus touchés ?'] });
  };

  // 8. une station de ski
  E.station = q => {
    const P = E.place(q.place); if (!P || P.type !== 'station') return E.indispo('Station inconnue.');
    const s = P.s, v = q.var || 'jours', pers = q.per ? [q.per] : PER, scns = q.scn && q.scn !== 'both' ? [q.scn] : SC, faits = [];
    const lines = [['au pied des pistes', s.alt_station], ['au sommet du domaine', s.alt_max]].map(([lab, a]) => { const b = E.bandOf(s.dep, a); return { lab, a, b }; });
    const tbl = lines.map(l => { const r = E.at(s.dep, v, HK, l.b.alt); faits.push(fact(l.lab, rv(v, r))); return `<tr><td>${l.lab}<br><span class="m">${nf(l.a)} m → tranche ${nf(l.b.alt)} m${l.b.capped ? ' (plus haute disponible)' : ''}</span></td><td>${fmtT(v, r)}</td>${pers.flatMap(p => scns.map(sc => { const x = E.at(s.dep, v, E.k(sc, p), l.b.alt); faits.push(fact(p + sc, rv(v, x)), fact('d', rv(v, x - r))); return `<td>${fmtT(v, x)}</td>`; })).join('')}</tr>`; }).join('');
    const b0 = lines[0].b.alt, r0 = E.at(s.dep, v, HK, b0), per = pers[pers.length - 1];
    const fut = scns.map(sc => { const x = E.at(s.dep, v, E.k(sc, per), b0); return `<b>${fmt(v, x)}</b> avec ${scnL(sc)}`; });
    const html = `<p>${esc(s.nom)} est ${esc(E.dans({ type: 'dep', code: s.dep, nom: P.dep }))}, station vers ${nf(s.alt_station)} m (domaine ${nf(s.alt_min)}-${nf(s.alt_max)} m). À cette altitude, dans ce département, on comptait <b>${fmt(v, r0)}</b> ${v === 'jours' ? 'de neige naturelle au sol par an ' : ''}en 1986-2005. Pour ${perL(per)} : ${fut.join(' et ')}.${dispTxt({ type: 'dep', code: s.dep }, v, E.k(scns[scns.length - 1], per), b0)}</p>
      <table class="tb"><tr><th></th><th>1986-2005</th>${pers.flatMap(p => scns.map(sc => `<th>${p.slice(0, 4) === '2021' ? '2030' : p.slice(0, 4) === '2041' ? '2050' : '2090'} · ${sc.slice(3)}</th>`)).join('')}</tr>${tbl}</table>
      <p class="note">Ce sont les valeurs du ${gl('tranche', 'département à cette altitude')}, pas une mesure de la station : neige de culture et damage ne sont pas pris en compte, et l'exposition des versants seulement par l'estimation détaillée dans la question « Quelle différence entre un versant nord et un versant sud ? ». Aucune conclusion sur l'avenir économique de la station n'en est tirée.</p>`;
    return out({ titre: s.nom, html, faits, tags: ['projection', 'climatologie', 'departement', 'dispersion'], chart: { kind: 'traj', code: s.dep, v, alt: b0 },
      action: { set: { var: v, rep: 'abs', ti: A.NY + 1 + PER.indexOf(per), scn: scns[scns.length - 1], dep: s.dep, alt: b0, station: s.nom }, fly: { ll: P.ll, d: P.d, tilt: .72 } },
      suite: ['Et une station plus haute, comme Val Thorens ?', 'À quelle altitude la neige résiste-t-elle ?'] });
  };

  // comparer deux lieux
  E.comparer = q => {
    const ps = (q.places || []).slice(0, 3).map(E.place).filter(Boolean), v = q.var || 'jours', per = q.per || '2081-2100', s = q.scn && q.scn !== 'both' ? q.scn : 'RCP8.5', faits = [];
    if (ps.length < 2) return E.futur(q);
    const rows = ps.map(P => { const alt = P.type === 'station' ? E.bandOf(P.code, P.s.alt_station).alt : (q.alt || 1800); const PP = P.type === 'station' ? { type: 'dep', code: P.code } : P; const r = E.pv(PP, v, HK, alt), f = E.pv(PP, v, E.k(s, per), alt); faits.push(fact(P.court, rv(v, r)), fact(P.court, rv(v, f)), fact('d', rv(v, f - r)), fact('p', R.pc(pct(r, f)))); return { P, alt, r, f }; });
    const html = `<p>Pour ${perL(per)} avec ${scnL(s)}, comparé à 1986-2005 :</p><table class="tb"><tr><th>Lieu</th><th>Altitude</th><th>1986-2005</th><th>${per}</th><th>Écart</th></tr>${rows.map(x => `<tr><td>${esc(x.P.court)}</td><td>${nf(x.alt)} m</td><td>${fmtT(v, x.r)}</td><td>${fmtT(v, x.f)}</td><td>${fmtD(v, x.f - x.r)}${v !== 'temp' && pct(x.r, x.f) != null ? `<br><span class="m">${sg(R.pc(pct(x.r, x.f)))} %</span>` : ''}</td></tr>`).join('')}</table><p class="m">Valeurs départementales à l'altitude indiquée (pour une station : altitude de la station).</p>`;
    return out({ titre: 'Comparaison', html, faits, tags: ['projection', 'climatologie', 'departement'], chart: null, action: { set: { var: v, rep: 'delta', ti: A.NY + 1 + PER.indexOf(per), scn: s }, fly: { ll: REG.Alpes.ll, d: 2400 } } });
  };

  // relation température / neige
  E.relation = q => {
    const sens = A.I.sensibilite, ks = Object.keys(sens), faits = ks.map(k => fact(k, sens[k].jours_par_degC));
    const html = `<p>Dans les simulations, chaque degré de réchauffement hivernal fait perdre en moyenne : ${ks.map(k => `<b>${nf(Math.abs(sens[k].jours_par_degC), 1)} jours</b> de neige au sol en ${k.split(' (')[0]} altitude (${k.split('(')[1].replace(')', '')})`).join(', ')}.</p>
      <p>À basse altitude, la neige au sol était déjà rare : il reste peu à perdre, d'où une pente faible. En haute altitude, l'hiver reste froid, mais la saison raccourcit au printemps et à l'automne.</p>
      <p class="m">Régression des écarts de jours sur les écarts de température (horizon − 1986-2005), toutes tranches de la classe, 6 départements, 2 scénarios, 3 horizons. C'est une association statistique, pas la démonstration d'un mécanisme : la neige dépend aussi des précipitations.</p>`;
    return out({ titre: 'Jours de neige perdus par degré', html, faits, tags: ['projection', 'derive'], chart: { kind: 'sens' }, action: { set: { var: 'temp', rep: 'delta', ti: A.NY + 3 } } });
  };

  E.definition = q => { const g = A.GL[q.terme]; if (!g) return E.aide(); return out({ titre: g[0], html: `<p>${g[1]}</p>`, tags: [] }); };
  E.methode = () => out({ titre: 'D\'où viennent les chiffres ?', html: `<p>Toutes les valeurs viennent du jeu <b>sis-tourism-snow-indicators</b> du service Copernicus pour le changement climatique (C3S) : manteau neigeux simulé par le modèle ${gl('crocus', 'Crocus')}, ${gl('reanalyse', 'passé reconstitué UERRA')} des saisons 1961-1962 à 2014-2015, et ${gl('projection', 'projections')} EURO-CORDEX corrigées (méthode ADAMONT) : ${gl('ensemble', '9 combinaisons de modèles')} par scénario.</p><p>Les données sont fournies par ${gl('nuts3', 'département')} et par ${gl('tranche', 'tranche de 100 m')}. Les calculs (moyennes pondérées, altitude des 100 jours, surfaces, comparaisons) sont faits par le site, avec des formules décrites dans la page Méthode. Aucun chiffre n'est produit par une intelligence artificielle.</p>`, tags: ['derive'], action: { space: 'methode' } });
  E.indispo = (why) => out({ titre: 'Hors du champ des données', html: `<p>${why || 'Cette question sort du champ des données du projet.'}</p><p>Le site couvre : six départements alpins (Haute-Savoie, Savoie, Isère, Hautes-Alpes, Alpes-de-Haute-Provence, Alpes-Maritimes), par tranche de 100 m entre 600 et 3 100 m ; trois grandeurs (jours de neige au sol, neige tombée, température de l'hiver) ; le passé 1961-2015 et trois périodes futures (2021-2040, 2041-2060, 2081-2100) sous deux scénarios (RCP4.5 et RCP8.5).</p>`, tags: ['indispo'] });
  E.aide = () => out({ titre: 'Que puis-je demander ?', html: `<p>Posez une question en français, par exemple sur un département, une station de ski, une altitude, une période ou un scénario. Je calcule la réponse avec les données du projet, j'indique d'où elle vient et je montre le résultat sur la carte.</p>`, tags: [], suite: ['Combien de jours de neige les Alpes ont-elles déjà perdus ?', 'Combien en perdront-elles d\'ici 2050 et 2100 ?', 'Et ma station de ski ?'] });

  E.INTENTS = { passe: E.passe, futur: E.futur, classement: E.classement, altitude: E.altitude, nordsud: E.nordsud, exposition: E.exposition, temperature: E.temperature, scenarios: E.scenarios, station: E.station, comparer: E.comparer, relation: E.relation, definition: E.definition, methode: E.methode, indispo: q => E.indispo(q.why), aide: E.aide };
  E.answer = q => { const f = E.INTENTS[q.intent] || E.futur; const r = f(q); r.q = q; return r; };

  /* ---------- les huit questions du site ---------- */
  E.Q8 = [
    { t: 'Combien de jours de neige les Alpes ont-elles déjà perdus ?', q: { intent: 'passe', var: 'jours', alt: 1800 } },
    { t: 'Combien en perdront-elles d\'ici 2050 et 2100 ?', q: { intent: 'futur', var: 'jours' } },
    { t: 'Quels départements sont les plus touchés ?', q: { intent: 'classement', var: 'jours' } },
    { t: 'À quelle altitude la neige résiste-t-elle ?', q: { intent: 'altitude', seuil: 100 } },
    { t: 'Les Alpes du Sud sont-elles plus menacées que celles du Nord ?', q: { intent: 'nordsud', var: 'jours' } },
    { t: 'De combien les hivers vont-ils se réchauffer ?', q: { intent: 'temperature' } },
    { t: 'Qu\'est-ce que ça change de limiter les émissions ?', q: { intent: 'scenarios', var: 'jours' } },
    { t: 'Et ma station de ski ?', q: { intent: 'station', place: { type: 'station', nom: 'Isola 2000' } }, ask: 'station' }
  ];
  return E;
})();
