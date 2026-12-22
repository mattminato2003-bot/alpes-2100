/* Alpes 2100 v6 : analyses avancées (repliées dans Données climatiques : passé, altitude, départements, projections, territoires, relations) et Méthode */
window.L = (function () {
  const L = {}, A = window.A, C = window.C, S = A.S, $ = id => document.getElementById(id);
  const nf = A.nf, sg = A.sg, esc = A.esc;
  const HK = 'HIST|1986-2005';
  const TABS = [['hist', 'Passé 1961-2015'], ['alt', 'Altitude'], ['disp', 'Départements'], ['proj', 'Projections'], ['terr', 'Stations et surfaces'], ['cross', 'Relations']];
  let tab = 'hist', surfMode = 'mod', rot = { yaw: -0.7, pitch: 0.55 };
  const fkey = () => S.scn + '|' + (A.isFut(S.ti) ? A.PER[S.ti - A.NY - 1] : '2081-2100');
  const per = () => fkey().split('|')[1];
  const ix = () => A.ai(S.dep, S.alt);
  const mean = a => { const v = a.filter(x => x != null); return v.reduce((s, x) => s + x, 0) / v.length; };
  const roll = v => v.map((_, j) => j < 9 ? null : mean(v.slice(j - 9, j + 1)));
  function reg(xs, ys) { const n = xs.length, mx = mean(xs), my = mean(ys); let sxy = 0, sxx = 0, syy = 0; xs.forEach((x, i) => { sxy += (x - mx) * (ys[i] - my); sxx += (x - mx) ** 2; syy += (ys[i] - my) ** 2; }); const b = sxy / sxx, r = sxy / Math.sqrt(sxx * syy); return { a: my - b * mx, b, r, r2: r * r, n }; }
  function rank(v) { const o = v.map((x, i) => [x, i]).sort((p, q) => p[0] - q[0]), r = new Array(v.length); let i = 0; while (i < o.length) { let j = i; while (j + 1 < o.length && o[j + 1][0] === o[i][0]) j++; for (let k = i; k <= j; k++) r[o[k][1]] = (i + j) / 2 + 1; i = j + 1; } return r; }
  const spear = (x, y) => reg(rank(x), rank(y)).r;
  const DC = { '74': '#1b6fa8', '73': '#7a3fb0', '38': '#56a043', '05': '#d99a00', '04': '#b8330e', '06': '#c4578f' };

  function ctl() {
    const d = A.byCode[S.dep];
    return `<div class="lctl">
      <label>Département <select data-c="dep">${A.DEPS.map(x => `<option value="${x.code}" ${x.code === S.dep ? 'selected' : ''}>${esc(x.nom)} (${x.code})</option>`).join('')}</select></label>
      <label>Tranche <select data-c="alt">${d.alts.map(a => `<option value="${a}" ${a === S.alt ? 'selected' : ''}>${nf(a)} m</option>`).join('')}</select></label>
      <label>Variable <select data-c="var">${Object.keys(A.VARS).map(v => `<option value="${v}" ${v === S.var ? 'selected' : ''}>${A.VARS[v].nom}</option>`).join('')}</select></label>
      <label>Scénario <select data-c="scn">${['RCP4.5', 'RCP8.5'].map(s => `<option value="${s}" ${s === S.scn ? 'selected' : ''}>${A.SCN[s]}</option>`).join('')}</select></label>
      <label>Horizon <select data-c="ti">${A.PER.map((p, k) => `<option value="${A.NY + 1 + k}" ${per() === p ? 'selected' : ''}>${p}</option>`).join('')}</select></label></div>`;
  }
  const src = t => `<p class="src">${t}</p>`;
  const SRC = 'Source : Copernicus Climate Change Service (C3S), jeu sis-tourism-snow-indicators.';
  function stats(items) { return `<div class="stats">${items.map(([t, n, s]) => `<div class="k"><div class="t">${t}</div><div class="n">${n}</div>${s ? `<div class="t">${s}</div>` : ''}</div>`).join('')}</div>`; }

  /* ---------- Historique ---------- */
  function hist() {
    const c = S.dep, i = ix(), v = S.var, V = A.VARS[v], s = A.I.histo[c][v][i], ys = A.C.passe[c][v][i], dd = V.d;
    const r = reg(A.YEARS, ys), ref = A.refU[c][v][i];
    const ext = ys.map((x, j) => [x, A.YEARS[j]]).sort((p, q) => p[0] - q[0]);
    const bands = A.byCode[c].alts, an = bands.map((_, k) => A.C.passe[c][v][k].map(x => x - A.refU[c][v][k]));
    return `<div class="grid">
      <div class="c8"><h3>${V.nom}, ${esc(A.byCode[c].nom)}, ${nf(S.alt)} m, saisons 1961-2015</h3>${stats([
        ['Moyenne 1961-2015', nf(s.moy, dd) + ' ' + V.u], ['Écart type interannuel', nf(s.et, dd) + ' ' + V.u], ['Tendance', sg(s.pente_decennie, v === 'temp' ? 2 : 1) + ' ' + V.u + '/déc.', `R² ${nf(s.r2, 2)} · p ${s.p < .001 ? '< 0,001' : nf(s.p, 3)}`],
        ['1961-1991 → 1985-2015', `${nf(s.ref_1961_1990, dd)} → ${nf(s.moy_1985_2014, dd)}`, V.u], ['Minimum', nf(s.min[0], dd) + ' ' + V.u, 'saison ' + A.saison(s.min[1])], ['Maximum', nf(s.max[0], dd) + ' ' + V.u, 'saison ' + A.saison(s.max[1])]])}
        <div class="fig" id="lh1" style="height:260px"><svg></svg></div>${src(`Fine : valeur annuelle ; épaisse : moyenne mobile sur 10 ans ; pointillés : tendance linéaire (moindres carrés). Réanalyse UERRA, une saison va d'août à juillet et porte ses deux années. ${SRC}`)}</div>
      <div class="c4"><h3>Moyennes par décennie</h3><div class="fig" id="lh2" style="height:220px"><svg></svg></div>${src('La dernière décennie ne compte que 4 saisons (2011-2012 à 2014-2015).')}
        <h3>Saisons extrêmes</h3><table class="tb"><tr><th>Plus basses</th><th>Plus hautes</th></tr>${[0, 1, 2, 3, 4].map(k => `<tr><td>${ext[k][1]} : ${nf(ext[k][0], dd)}</td><td>${ext[ext.length - 1 - k][1]} : ${nf(ext[ext.length - 1 - k][0], dd)}</td></tr>`).join('')}</table></div>
      <div class="c12"><h3>Anomalies par rapport à 1961-1991, toutes les tranches (${V.u})</h3><div class="fig" id="lh3" style="height:${Math.max(260, bands.length * 13 + 30)}px"><svg></svg></div>${src(`Chaque case : écart de la saison à la moyenne 1961-1991 de sa tranche. Cliquer une case sélectionne la tranche et l'année sur le relief. ${SRC}`)}</div></div>`;
  }
  function histCharts() {
    const c = S.dep, i = ix(), v = S.var, ys = A.C.passe[c][v][i], r = reg(A.YEARS, ys), s = A.I.histo[c][v][i];
    C.series($('lh1'), { x: A.YEARS, series: [{ n: 'Saison', v: ys, c: 'var(--mute)', w: 1.1 }, { n: 'Moyenne mobile 10 ans', v: roll(ys), c: 'var(--acc)', w: 2.4 }, { n: 'Tendance', v: A.YEARS.map(x => r.a + r.b * x), c: 'var(--warm)', dash: true }], unit: A.VARS[v].unite, zero: v !== 'temp', d: A.VARS[v].d, anim: true, xfmt: y => `Saison ${A.saison(y)}`, onPick: y => A.set({ ti: A.YEARS.indexOf(y) }, 'ui') });
    C.bars($('lh2'), { rows: s.decennies.map(d => ({ n: d[0].replace(/-(\d{4})$/, (m, y) => '-' + (+y + 1)), v: [d[1]] })), c: ['#1b6fa8'], ml: 78, d: A.VARS[v].d, u: '', tipf: (k) => `<b>${s.decennies[k][0]}</b><br>${nf(s.decennies[k][1], A.VARS[v].d)} ${A.VARS[v].u}` });
    const bands = A.byCode[c].alts, rows = bands.slice().reverse(), sc = A.scale(v, 'delta');
    C.heat($('lh3'), { rows: rows.map(a => nf(a) + ' m'), cols: A.YEARS.map(String), v: rows.map(a => { const k = bands.indexOf(a); return A.C.passe[c][v][k].map(x => x - A.refU[c][v][k]); }), sc, ml: 64, selRow: rows.indexOf(S.alt), tipf: (r, j, x) => `<b>${rows[r]} m, saison ${A.saison(A.YEARS[j])}</b><br>écart à 1961-1991 : ${sg(x, A.VARS[v].d)} ${A.VARS[v].u}<br>valeur : ${nf(A.C.passe[c][v][bands.indexOf(rows[r])][j], A.VARS[v].d)}`, onPick: (r, j) => A.set({ alt: rows[r], ti: j }, 'ui') });
  }

  /* ---------- Altitude ---------- */
  function alt() {
    const c = S.dep, g = A.I.gradient[c];
    return `<div class="grid">
      ${['jours', 'neige', 'temp'].map((v, k) => `<div class="c4"><h3>${A.VARS[v].nom}</h3><div class="fig" id="la${k}" style="height:300px"><svg></svg></div>${src(`${esc(A.byCode[c].nom)} : référence 1986-2005 et ${per()} pour les deux scénarios ; bande : Q10-Q90 du scénario ${S.scn}. ${A.VARS[v].unite}.`)}</div>`).join('')}
      <div class="c12">
        <h3>Altitude où la neige tient le nombre de jours indiqué</h3><table class="tb"><tr><th>Seuil</th><th>1986-2005</th><th>RCP4.5</th><th>RCP8.5</th></tr>${[30, 60, 90, 100, 120].map(T => `<tr><td>${T} j</td><td>${A.seuilTxt(A.I.seuils[c][T][HK])}</td><td>${A.seuilTxt(A.I.seuils[c][T]['RCP4.5|' + per()])}</td><td>${A.seuilTxt(A.I.seuils[c][T]['RCP8.5|' + per()])}</td></tr>`).join('')}</table>
        ${src(`* profil non monotone (plusieurs franchissements) ; « > » : seuil non atteint dans les tranches disponibles ; « < » : déjà atteint à la tranche la plus basse. Interpolation linéaire entre tranches, sans extrapolation. Horizon ${per()}.`)}</div></div>`;
  }
  function altCharts() {
    const c = S.dep, d = A.byCode[c], F = A.C.futur[c], k4 = 'RCP4.5|' + per(), k8 = 'RCP8.5|' + per(), ks = fkey();
    ['jours', 'neige', 'temp'].forEach((v, k) => C.profile($('la' + k), { alts: d.alts, series: [{ n: '1986-2005', v: F[HK][v].moy, c: '#1b6fa8' }, { n: 'RCP4.5 ' + per(), v: F[k4][v].moy, c: '#d99a00', band: S.scn === 'RCP4.5' ? [F[k4][v].q10, F[k4][v].q90] : null }, { n: 'RCP8.5 ' + per(), v: F[k8][v].moy, c: '#b8330e', band: S.scn === 'RCP8.5' ? [F[k8][v].q10, F[k8][v].q90] : null }], sel: S.alt, d: A.VARS[v].d, zero: v !== 'temp', vline: v === 'jours' ? S.seuil : v === 'temp' ? 0 : null, vlab: v === 'jours' ? S.seuil + ' j' : '0 °C', unit: A.VARS[v].unite, onPick: a => A.set({ alt: a }, 'ui'), anim: true }));
  }

  /* ---------- Disparités ---------- */
  function wmean(c, k, v) { const b = A.SU.departements[c].bandes, d = A.byCode[c]; let s = 0, w = 0; d.alts.forEach((a, i) => { const x = A.C.futur[c][k][v].moy[i]; if (x != null && b[a]) { s += x * b[a]; w += b[a]; } }); return s / w; }
  function disp() {
    const v = S.var, V = A.VARS[v], k = fkey();
    const rows = A.DEPS.map(d => ({ d, h: wmean(d.code, HK, v), f: wmean(d.code, k, v) }));
    return `<div class="grid">
      <div class="c7"><h3>Écart ${per()} (${S.scn}) − 1986-2005, par département et par tranche (${V.u})</h3><div class="fig" id="ld1" style="height:300px"><svg></svg></div>${src(`Moyenne d'ensemble. Cases grises : tranche absente du département. Cliquer une case sélectionne le département et la tranche. ${SRC}`)}</div>
      <div class="c5"><h3>Alpes du Nord et Alpes du Sud</h3><div class="fig" id="ld2" style="height:300px"><svg></svg></div>${src(`Nord : Haute-Savoie, Savoie, Isère ; Sud : Hautes-Alpes, Alpes-de-Haute-Provence, Alpes-Maritimes. ${A.I.meta.methode_regionale}`)}</div>
      <div class="c12"><h3>Moyenne départementale pondérée par la surface des tranches</h3>
        <table class="tb"><tr><th>Département</th><th>Massif</th><th>Surface couverte par les tranches</th><th>1986-2005</th><th>${per()} ${S.scn}</th><th>Écart</th>${v !== 'temp' ? '<th>Écart relatif</th>' : ''}</tr>
        ${rows.map(r => { const cov = A.I.surfaces[r.d.code].total_km2 - A.I.surfaces[r.d.code].hors_donnees_km2; return `<tr ${r.d.code === S.dep ? 'class="sel"' : ''}><td>${esc(r.d.nom)}</td><td>Alpes du ${r.d.alpes}</td><td>${nf(cov)} km² (${nf(cov / A.I.surfaces[r.d.code].total_km2 * 100)} %)</td><td>${nf(r.h, V.d)} ${V.u}</td><td>${nf(r.f, V.d)} ${V.u}</td><td>${sg(r.f - r.h, V.d)} ${V.u}</td>${v !== 'temp' ? `<td>${sg((r.f - r.h) / r.h * 100)} %</td>` : ''}</tr>`; }).join('')}</table>
        ${src('Chaque tranche pèse selon sa surface dans le département (MNT Copernicus à 90 m). Les surfaces sous 600 m ou au-dessus de la tranche la plus haute ne sont pas couvertes par le jeu de données et sont exclues de la moyenne.')}</div></div>`;
  }
  function dispCharts() {
    const v = S.var, k = fkey(), alts = A.I.regional.alts, rows = A.DEPS;
    C.heat($('ld1'), { rows: rows.map(d => d.nom), cols: alts.map(a => a % 500 === 0 ? nf(a) : ''), v: rows.map(d => alts.map(a => { const i = d.alts.indexOf(a); return i < 0 ? null : A.C.futur[d.code][k][v].moy[i] - A.C.futur[d.code][HK][v].moy[i]; })), sc: A.scale(v, 'delta'), ml: 150, selRow: rows.findIndex(d => d.code === S.dep), tipf: (r, j, x) => `<b>${esc(rows[r].nom)}, ${nf(alts[j])} m</b><br>${x == null ? 'tranche absente' : `écart : ${sg(x, A.VARS[v].d)} ${A.VARS[v].u}`}`, onPick: (r, j) => { const d = rows[r]; if (d.alts.includes(alts[j])) A.set({ dep: d.code, alt: alts[j] }, 'ui'); } });
    const R = A.I.regional; C.profile($('ld2'), { alts, series: [{ n: 'Nord 1986-2005', v: R.Nord[HK][v], c: '#1b6fa8', dash: true }, { n: 'Nord ' + per(), v: R.Nord[k][v], c: '#1b6fa8' }, { n: 'Sud 1986-2005', v: R.Sud[HK][v], c: '#b8330e', dash: true }, { n: 'Sud ' + per(), v: R.Sud[k][v], c: '#b8330e' }], d: A.VARS[v].d, zero: v !== 'temp', unit: A.VARS[v].unite + ', ' + S.scn });
  }

  /* ---------- Croisements ---------- */
  const PAIRS = { temp_jours: ['temp', 'jours', 'Température hivernale (°C)', 'Jours ≥ 30 cm'], neige_jours: ['neige', 'jours', 'Précipitations neigeuses (kg m⁻²)', 'Jours ≥ 30 cm'], temp_neige: ['temp', 'neige', 'Température hivernale (°C)', 'Précipitations neigeuses (kg m⁻²)'] };
  let pair = 'temp_jours', pool = 'tranche';
  function cross() {
    const c = S.dep, i = ix(), [vx, vy] = PAIRS[pair], X = A.C.passe[c][vx][i], Y = A.C.passe[c][vy][i], r = reg(X, Y), rho = spear(X, Y), ch = A.I.correl_histo[c][i][pair];
    // contrôle de l'altitude : toutes tranches mélangées vs moyenne des corrélations intra-tranche
    const d = A.byCode[c], XX = [], YY = [], within = []; d.alts.forEach((a, k) => { const x = A.C.passe[c][vx][k], y = A.C.passe[c][vy][k]; XX.push(...x); YY.push(...y); const rr = reg(x, y); if (isFinite(rr.r)) within.push(rr.r); });
    const pooled = reg(XX, YY);
    const sens = A.I.sensibilite;
    return `<div class="grid">
      <div class="c12 lctl"><div class="seg mini" id="lcP">${Object.keys(PAIRS).map(p => `<button data-v="${p}" aria-pressed="${p === pair}">${PAIRS[p][1] === 'jours' ? (PAIRS[p][0] === 'temp' ? 'Température × jours' : 'Neige tombée × jours') : 'Température × neige tombée'}</button>`).join('')}</div>
        <div class="seg mini" id="lcM"><button data-v="tranche" aria-pressed="${pool === 'tranche'}">Une tranche (${nf(S.alt)} m)</button><button data-v="tout" aria-pressed="${pool === 'tout'}">Toutes les tranches</button></div></div>
      <div class="c7"><div class="fig" id="lc1" style="height:340px"><svg></svg></div>${src(`Chaque point est une saison UERRA 1961-2015. ${pool === 'tout' ? 'Couleur : altitude de la tranche, du clair (bas) au foncé (haut).' : 'Bleu : saisons 1961-1962 à 1987-1988 ; rouge : 1988-1989 à 2014-2015.'} Droite : régression linéaire. ${SRC}`)}</div>
      <div class="c5"><h3>${esc(d.nom)}, ${pool === 'tout' ? 'toutes tranches mélangées' : nf(S.alt) + ' m'}</h3>
        ${stats(pool === 'tout' ? [['Pearson r', nf(pooled.r, 2)], ['R²', nf(pooled.r2, 2)], ['Pente', nf(pooled.b, 2), `${PAIRS[pair][1] === 'jours' ? 'j' : 'mm'} par unité de x`], ['n', nf(pooled.n)]] : [['Pearson r', nf(r.r, 2), 'p ' + (ch.p < .001 ? '< 0,001' : nf(ch.p, 3))], ['Spearman ρ', nf(rho, 2)], ['R²', nf(r.r2, 2)], ['Pente', nf(r.b, 2), (PAIRS[pair][1] === 'jours' ? 'j' : 'mm') + ' par ' + (vx === 'temp' ? '°C' : 'mm')], ['n', nf(r.n), 'saisons']])}
        <p><b>Contrôle de l'altitude.</b> Toutes tranches mélangées, r = ${nf(pooled.r, 2)}. À l'intérieur de chaque tranche, r moyen = ${nf(mean(within), 2)} (de ${nf(Math.min(...within), 2)} à ${nf(Math.max(...within), 2)}). L'écart vient de l'altitude, qui fait varier les deux grandeurs en même temps : c'est pourquoi les relations sont calculées tranche par tranche.</p>
        <h3>Jours perdus par degré dans les projections, selon l'altitude</h3><table class="tb"><tr><th>Classe</th><th>j/°C</th><th>R²</th><th>n</th></tr>${Object.keys(sens).map(k => `<tr><td>${k}</td><td>${nf(sens[k].jours_par_degC, 1)}</td><td>${nf(sens[k].r2, 2)}</td><td>${sens[k].n}</td></tr>`).join('')}</table>
        ${src('Régression de l\'écart de jours sur l\'écart de température (horizon − 1986-2005, moyennes d\'ensemble), pour toutes les tranches de la classe, les six départements, les deux scénarios et les trois horizons.')}
        <p class="note">Une corrélation décrit une association statistique sur 54 saisons. Elle ne démontre pas un mécanisme : la durée d'enneigement dépend aussi du calendrier des chutes, du vent, du rayonnement, que ces trois variables ne décrivent pas.</p></div>
</div>`;
  }
  function crossCharts() {
    const c = S.dep, i = ix(), [vx, vy, xl, yl] = PAIRS[pair], d = A.byCode[c];
    let pts = [], fits = [];
    if (pool === 'tranche') { const X = A.C.passe[c][vx][i], Y = A.C.passe[c][vy][i], r = reg(X, Y); pts = X.map((x, j) => ({ x, y: Y[j], c: A.YEARS[j] < 1988 ? '#1b6fa8' : '#b8330e', yr: A.YEARS[j], a: S.alt })); fits = [{ a: r.a, b: r.b }]; }
    else { const sc = A.scale('jours', 'abs'); d.alts.forEach((a, k) => { const X = A.C.passe[c][vx][k], Y = A.C.passe[c][vy][k]; X.forEach((x, j) => pts.push({ x, y: Y[j], c: A.col(sc, 30 + (k / (d.alts.length - 1)) * 210), yr: A.YEARS[j], a, r: 2.6, op: .6 })); }); const r = reg(pts.map(p => p.x), pts.map(p => p.y)); fits = [{ a: r.a, b: r.b, dash: true }]; }
    C.scatter($('lc1'), { pts, fits, xl, yl, dx: vx === 'temp' ? 1 : 0, tipf: p => `<b>Saison ${A.saison(p.yr)}, ${nf(p.a)} m</b><br>${nf(p.x, vx === 'temp' ? 1 : 0)} ${vx === 'temp' ? '°C' : 'mm'} · ${nf(p.y, vy === 'temp' ? 1 : 0)} ${vy === 'jours' ? 'jours' : vy === 'temp' ? '°C' : 'mm'}` });
    $('lcP').onclick = e => { const b = e.target.closest('button'); if (b) { pair = b.dataset.v; render(); } };
    $('lcM').onclick = e => { const b = e.target.closest('button'); if (b) { pool = b.dataset.v; render(); } };
  }

  /* ---------- Projections ---------- */
  function proj() {
    const c = S.dep, i = ix(), F = A.C.futur[c];
    return `<div class="grid">${['jours', 'neige', 'temp'].map((v, k) => `<div class="c4"><h3>${A.VARS[v].nom}, ${nf(S.alt)} m</h3><div class="fig" id="lp${k}" style="height:250px"><svg></svg></div>${src(`${A.VARS[v].unite}. Gris : UERRA annuel et moyenne mobile ; points : moyennes d'ensemble, barres Q10-Q90.`)}</div>`).join('')}
      <div class="c7"><h3>Écart entre scénarios : fortes − modérées émissions, ${A.VARS[S.var].nom.toLowerCase()}</h3><div class="fig" id="lp3" style="height:${Math.max(240, A.byCode[c].alts.length * 11 + 30)}px"><svg></svg></div>${src(`Écart entre les moyennes d'ensemble des deux scénarios, par tranche et par horizon. ${SRC}`)}</div>
      <div class="c5"><h3>Valeurs à ${nf(S.alt)} m, ${esc(A.byCode[c].nom)}</h3><table class="tb"><tr><th>Période</th><th>Scénario</th><th>Moyenne</th><th>Q10</th><th>Q90</th></tr>
        ${[[HK, '1986-2005', 'historique']].concat(A.PER.flatMap(p => ['RCP4.5', 'RCP8.5'].map(s => [s + '|' + p, p, s]))).map(([k, p, s]) => `<tr><td>${p}</td><td>${s}</td><td>${nf(F[k][S.var].moy[i], A.VARS[S.var].d)}</td><td>${nf(F[k][S.var].q10[i], A.VARS[S.var].d)}</td><td>${nf(F[k][S.var].q90[i], A.VARS[S.var].d)}</td></tr>`).join('')}</table>
        <p class="note">Q10 et Q90 sont des quantiles des valeurs annuelles de l'ensemble des couples de modèles (9 couples pour chaque RCP). Ils mêlent variabilité interannuelle et dispersion entre modèles. Ce ne sont pas des intervalles de confiance. RCP4.5 : forçage intermédiaire ; RCP8.5 : forçage élevé.</p></div></div>`;
  }
  function projCharts() {
    const c = S.dep, i = ix(), F = A.C.futur[c];
    ['jours', 'neige', 'temp'].forEach((v, k) => { const past = A.C.passe[c][v][i]; C.traj($('lp' + k), { years: A.YEARS, past, roll: roll(past), unit: A.VARS[v].unite, d: A.VARS[v].d, zero: v !== 'temp', anim: true, groups: ['RCP4.5', 'RCP8.5'].map((s, q) => ({ n: A.SCN[s], c: q ? '#b8330e' : '#d99a00', pts: [{ x: 1995, k: HK, lab: '1986-2005' }, ...A.PER.map((p, j) => ({ x: [2030, 2050, 2090][j], k: s + '|' + p, lab: p }))].map(o => ({ x: o.x, lab: o.lab, v: F[o.k][v].moy[i], lo: F[o.k][v].q10[i], hi: F[o.k][v].q90[i], sel: o.k === fkey() })) })) }); });
    const v = S.var, d = A.byCode[c], rows = d.alts.slice().reverse(), sc = A.scale(v, 'delta');
    C.heat($('lp3'), { rows: rows.map(a => nf(a) + ' m'), cols: A.PER, v: rows.map(a => { const j = d.alts.indexOf(a); return A.PER.map(p => F['RCP8.5|' + p][v].moy[j] - F['RCP4.5|' + p][v].moy[j]); }), sc, ml: 64, mt: 22, selRow: rows.indexOf(S.alt), tipf: (r, j, x) => `<b>${rows[r]} m, ${A.PER[j]}</b><br>RCP8.5 − RCP4.5 : ${sg(x, A.VARS[v].d)} ${A.VARS[v].u}` });
  }

  /* ---------- Territoires ---------- */
  function terr() {
    const T = S.seuil, ks = [HK, ...A.PER.flatMap(p => ['RCP4.5|' + p, 'RCP8.5|' + p])];
    const st = A.G.stations.features.map(f => f.properties), sel = S.cmpStations.length ? S.cmpStations : st.filter(p => p.dep === S.dep).slice(0, 4).map(p => p.nom);
    const sp = sel.map(n => st.find(p => p.nom === n)).filter(Boolean);
    const row = p => { const a = Math.round(p.alt_station / 100) * 100, i = A.ai(p.dep, a); return { p, a, i, v: ks.map(k => i < 0 ? null : A.C.futur[p.dep][k].jours.moy[i]) }; };
    return `<div class="grid">
      <div class="c12 lctl"><span>Seuil :</span><div class="seg mini" id="ltS">${[30, 60, 90, 100, 120].map(t => `<button data-v="${t}" aria-pressed="${t === T}">${t} j</button>`).join('')}</div></div>
      <div class="c7"><h3>Surface où la tranche atteint ${T} jours</h3>
        <table class="tb"><tr><th>Département</th><th>1986-2005</th>${A.PER.map(p => `<th>${p}<br>4.5 · 8.5</th>`).join('')}</tr>
        ${A.DEPS.map(d => { const s = A.I.surfaces[d.code].par_seuil[T]; return `<tr ${d.code === S.dep ? 'class="sel"' : ''}><td>${esc(d.nom)}</td><td>${nf(s[HK].km2)} km²<br><span class="m">${nf(s[HK].pct, 1)} %</span></td>${A.PER.map(p => `<td>${nf(s['RCP4.5|' + p].km2)} · ${nf(s['RCP8.5|' + p].km2)}<br><span class="m">${nf(s['RCP4.5|' + p].pct, 1)} · ${nf(s['RCP8.5|' + p].pct, 1)} %</span></td>`).join('')}</tr>`; }).join('')}</table>
        ${src(`${A.I.meta.methode_surface} Les surfaces évoluent par paliers de tranches entières : deux horizons peuvent donner la même valeur.`)}</div>
      <div class="c5"><h3>Stations comparées</h3>
        <p class="m">Choisissez jusqu'à quatre stations sur le relief (bouton « Comparer » de la fiche station). Par défaut : stations du département sélectionné.</p>
        <table class="tb"><tr><th>Station</th><th>Alt.</th><th>1986-2005</th><th>2081-2100<br>4.5 · 8.5</th></tr>${sp.map(row).map(r => `<tr><td>${esc(r.p.nom)}<br><span class="m">${esc(A.byCode[r.p.dep].nom)}, classe ${r.p.classe}</span></td><td>${nf(r.p.alt_station)} m</td><td>${nf(r.v[0])} j</td><td>${nf(r.v[5])} · ${nf(r.v[6])} j</td></tr>`).join('') || '<tr><td colspan="4">Aucune station</td></tr>'}</table>
        <div class="fig" id="lt1" style="height:220px"><svg></svg></div>
        ${src('Valeur de la tranche départementale de 100 m qui contient l\'altitude de la station. Ce n\'est pas un climat local : versants, enneigement de culture et domaine en altitude ne sont pas représentés. Aucune conclusion économique n\'en est tirée.')}</div>
      <div class="c12"><h3>Stations par classe d'altitude et exposition au seuil de ${T} jours</h3><div class="fig" id="lt2" style="height:150px"><svg></svg></div>${src('Basse : station sous 1 200 m ; moyenne : 1 200 à 1 799 m ; haute : 1 800 m et plus (altitude de la station). Une station est comptée « sous le seuil » si sa tranche n\'atteint pas le seuil en moyenne d\'ensemble.')}</div></div>`;
  }
  function terrCharts() {
    const T = S.seuil, st = A.G.stations.features.map(f => f.properties), ks = [HK, 'RCP4.5|2081-2100', 'RCP8.5|2081-2100'];
    const sel = (S.cmpStations.length ? S.cmpStations : st.filter(p => p.dep === S.dep).slice(0, 4).map(p => p.nom)).map(n => st.find(p => p.nom === n)).filter(Boolean);
    const cl = ['#1b6fa8', '#d99a00', '#b8330e', '#c4578f'];
    C.bars($('lt1'), { rows: sel.map(p => { const i = A.ai(p.dep, Math.round(p.alt_station / 100) * 100); return { n: p.nom, v: ks.map(k => i < 0 ? null : A.C.futur[p.dep][k].jours.moy[i]) }; }), c: ['#1b6fa8', '#d99a00', '#b8330e'], ml: 130, u: ' j', tipf: (r, j) => `<b>${esc(sel[r].nom)}</b><br>${['1986-2005', 'RCP4.5 2081-2100', 'RCP8.5 2081-2100'][j]}` });
    const cls = ['basse', 'moyenne', 'haute'];
    C.bars($('lt2'), { rows: cls.map(k => ({ n: 'Stations ' + k + 's', v: ks.map(key => st.filter(p => p.classe === k).filter(p => { const i = A.ai(p.dep, Math.round(p.alt_station / 100) * 100); return i >= 0 && A.C.futur[p.dep][key].jours.moy[i] < T; }).length) })), c: ['#1b6fa8', '#d99a00', '#b8330e'], ml: 130, u: '', tipf: (r, j) => `<b>Stations ${cls[r]}s</b><br>${['1986-2005', 'RCP4.5 2081-2100', 'RCP8.5 2081-2100'][j]} : sous ${T} jours<br>sur ${st.filter(p => p.classe === cls[r]).length} stations` });
    $('ltS').onclick = e => { const b = e.target.closest('button'); if (b) A.set({ seuil: +b.dataset.v }, 'ui'); };
  }

  /* ---------- Données ---------- */
  const FILES = [['indicateurs_A_B_C_D_G.csv', 'Indicateurs A (perte absolue), B (perte relative), C (anomalie thermique), D (neige tombée), G (divergence), par département, tranche, scénario, horizon'], ['indicateur_E_altitude_seuils.csv', 'Indicateur E : altitude des seuils 30-120 jours, statut et nombre de franchissements'], ['indicateur_F_surfaces.csv', 'Indicateur F : surface atteignant chaque seuil, km² et %'], ['statistiques_historiques.csv', 'Statistiques UERRA 1961-2015 par tranche : moyenne, écart type, tendance, extrêmes'], ['correlations_historiques.csv', 'Corrélations Pearson et Spearman par tranche'], ['surfaces_par_tranche.csv', 'Surface de chaque tranche de 100 m par département (MNT)'], ['audit_donnees.csv', 'Audit : tranches disponibles, années, valeurs manquantes'], ['exposition_jours_par_altitude.csv', 'Exposition (Sentinel-2 2018-2025) : jours d\'enneigement observés par secteur, tranche de 100 m et exposition'], ['exposition_decalages.csv', 'Exposition : décalage d\'altitude équivalente par secteur et exposition, valeur retenue et année par année'], ['exposition_limites.csv', 'Exposition : altitude des seuils 30-150 jours observés par exposition']];
  const GEO = [['departements.geojson', 'Départements (IGN Admin Express COG 2018 simplifié) avec surface et altitude maximale'], ['stations.geojson', 'Stations : altitude documentée, classe, altitude MNT'], ['sommets.geojson', 'Sommets nommés, altitude MNT'], ['villes.geojson', 'Préfectures et villes principales']];

  /* ---------- rendu ---------- */
  const R = { hist: [hist, histCharts], alt: [alt, altCharts], disp: [disp, dispCharts], cross: [cross, crossCharts], proj: [proj, projCharts], terr: [terr, terrCharts] };
  function render() {
    if ($('labo').hidden) return;
    const keep = $('lBody').scrollTop;
    $('lCtx').textContent = `${A.byCode[S.dep].nom} · ${nf(S.alt)} m · ${A.SCN[S.scn]} · horizon ${per()}`;
    $('lBody').innerHTML = ctl() + R[tab][0]();
    $('lBody').scrollTop = keep;
    requestAnimationFrame(() => R[tab][1]());
  }
  L.init = () => {
    $('lTabs').innerHTML = TABS.map(t => `<button role="tab" data-t="${t[0]}" aria-selected="${t[0] === tab}">${t[1]}</button>`).join('');
    $('lTabs').onclick = e => { const b = e.target.closest('button'); if (!b) return; tab = b.dataset.t; $('lTabs').querySelectorAll('button').forEach(x => x.setAttribute('aria-selected', x === b)); $('lBody').scrollTop = 0; render(); };
    $('lBody').addEventListener('change', e => { const k = e.target.dataset.c; if (!k) return; const v = e.target.value; A.set({ [k]: k === 'alt' || k === 'ti' ? +v : v }, 'labo'); });
    methode();
  };
  L.open = () => { $('labo').hidden = false; render(); };
  L.tab = t => { if (!TABS.some(x => x[0] === t)) return; tab = t; $('lTabs').querySelectorAll('button').forEach(x => x.setAttribute('aria-selected', x.dataset.t === t)); };
  L.refresh = () => { if (!$("labo").hidden && $("dAdv").open && !$("donnees").hidden) render(); };
  L.methode = () => { $('methode').hidden = false; };

  function methode() {
    const dl = (dir, f, t) => `<tr><td><a href="${A.base}data/${dir ? dir + '/' : ''}${f}" download="${f.replace(/\.json$/, '.geojson')}"><code>${f.replace(/\.json$/, '.geojson')}</code></a><br><span class="m">${t}</span></td></tr>`;
    $('mBody').innerHTML = `<div class="essentiel"><h3>L'essentiel en quatre phrases</h3><ol>
      <li>Toutes les valeurs viennent d'un seul jeu de données européen (Copernicus, C3S), calculé par département et par tranche de 100 m d'altitude.</li>
      <li>Le passé (saisons 1961-1962 à 2014-2015) est reconstitué saison par saison ; le futur est donné en moyennes de 20 ans, pour deux niveaux d'émissions de gaz à effet de serre.</li>
      <li>La période 1986-2005 sert de point de comparaison : c'est la fin du XXᵉ siècle, pas le climat d'aujourd'hui.</li>
      <li>Les couleurs sur le relief sont des moyennes départementales, pas des mesures locales ; il s'agit de neige naturelle, sans neige de culture.</li></ol></div>
    <div class="cols">
    <div><h3>Données climatiques</h3>
      <p>Jeu <b>sis-tourism-snow-indicators</b> du Copernicus Climate Change Service (C3S), que nous avons téléchargé depuis le Climate Data Store. Échelle : départements (NUTS-3), par tranches d'altitude de 100 m. Chaque tranche est représentée par un point de calcul ; le profil vertical peut donc être irrégulier.</p>
      <ul><li><b>Jours de neige au sol</b> (sd-days-30-NS, « jours ≥ 30 cm ») : nombre de jours d'août à juillet avec au moins 30 cm de neige naturelle au sol (modèle Crocus).</li>
      <li><b>Neige tombée</b> (snowfall-amount-winter) : cumul de novembre à avril des chutes de neige, en kg m⁻², unité indiquée sur la fiche du jeu de données. 1 kg m⁻² correspond à 1 mm d'eau : c'est la neige fondue, pas son épaisseur. Pour donner un ordre de grandeur, l'atlas convertit en neige fraîche avec une masse volumique de 70 à 130 kg m⁻³ (100 mm d'eau ≈ 75 à 145 cm de neige fraîche cumulée). Ce n'est pas l'épaisseur au sol : la neige se tasse, fond et se sublime.</li>
      <li><b>Température hivernale</b> (tas-winter) : moyenne novembre-avril, convertie de K en °C.</li></ul>
      <p><b>Passé</b> : réanalyse UERRA, valeurs annuelles 1961-2015 (une saison va d'août à juillet ; nous la nommons par ses deux années, par exemple 2006-2007). <b>Projections</b> : EURO-CORDEX ajustées par ADAMONT, 9 couples de modèles globaux et régionaux par scénario, résumés par la moyenne d'ensemble et les quantiles Q10 et Q90 des valeurs annuelles sur 20 ans. Référence des modèles : 1986-2005 (simulations historiques). Ce n'est pas le climat actuel.</p>
      <p>Les deux scénarios sont nommés par ce qu'ils supposent : <b>émissions modérées</b> (RCP4.5, émissions plafonnant vers 2040 puis en baisse) et <b>fortes émissions</b> (RCP8.5, émissions continuant d'augmenter). Aucun n'est une prévision.</p>
      <h3>Géographie</h3>
      <ul><li><b>Relief 3D affiché</b> (v4) : tuiles d'altitude <a href="https://mapterhorn.com" target="_blank" rel="noopener">Mapterhorn</a> (format Terrarium, 512 px), qui assemblent les meilleurs modèles ouverts : IGN RGE ALTI 1 m et MNT LiDAR HD en France (Licence Ouverte Etalab 2.0), swisstopo swissALTI3D en Suisse, INGV TINITALY 10 m en Italie (CC BY 4.0), Copernicus DEM ailleurs. Lues jusqu'au zoom 14 (environ 2,4 m au sol à 45° N), en ligne. Un seul relief continu couvre tout l'arc alpin : pas de bord de carte. Ombrage multidirectionnel calculé par la carte graphique, atténué en vue rapprochée où l'orthophoto a ses propres ombres.</li>
      <li><b>Relief de calcul</b> : Copernicus DEM GLO-30 (ESA, © DLR e.V. 2010-2014 et © Airbus Defence and Space GmbH 2014-2018, programme Copernicus), tuiles livrées avec l'atlas jusqu'au zoom 11 (environ 27 m). C'est lui, et lui seul, qui attribue à chaque pixel sa tranche de 100 m pour le drapé climatique et qui donne l'altitude affichée au survol. Un relief affiché plus fin ne rend pas la donnée climatique plus fine.</li>
      <li><b>Image satellite</b> (v4) : mosaïque Copernicus Sentinel-2 L2A en couleurs naturelles (produit TCI), 424 scènes de juillet à septembre 2022-2025 sur l'arc alpin entier (1,5-13,5° E, 41,5-48,5° N), lues dans les aperçus internes des fichiers COG (AWS Open Data) à environ 54 m au sol. Pour chaque tuile Sentinel-2, la scène la moins nuageuse au plus près de la mi-août est retenue (couverture neigeuse de la scène prise en compte) ; nuages et ombres de nuages masqués par la carte SCL et comblés par les scènes suivantes. Eau teintée d'un bleu uniforme. La neige visible est celle de la fin d'été, pas un indicateur du jeu de données.</li>
      <li><b>Orthophotos</b> : en se rapprochant (zoom 10 à 11,6), fondu vers l'orthophoto IGN BD ORTHO (20 cm, Géoplateforme, Etalab 2.0) en France et swisstopo SWISSIMAGE en Suisse, chargées en ligne et découpées sur le contour de chaque pays (IGN ADMIN EXPRESS pour la France, Natural Earth pour la Suisse). En Italie, faute d'orthophoto nationale ouverte en flux compatible, l'image reste Sentinel-2 : le raccord de netteté le long de la frontière est assumé.</li>
      <li>Lacs et cours d'eau du masque climatique : classe « eau » de la carte SCL Sentinel-2 (mosaïque de la v3), filtrée (pente faible, sous 2 300 m, plus de 60 pixels).</li>
      <li>Les indicateurs départementaux (surfaces par tranche, sommets, villes, stations) restent calculés sur le MNT GLO-90 (scripts/01_geo.py).</li>
      <li>Départements : IGN Admin Express COG 2018 (Licence Ouverte), via le dépôt france-geojson de Grégoire David, simplifiés pour l'affichage.</li>
      <li>Frontières, rivières, lacs, pays voisins : Natural Earth 1:10 m (domaine public). La rivière Isère y est absente.</li>
      <li>Villes : point représentatif des communes (même source IGN). Sommets : position Natural Earth ou repère, altitude = maximum du MNT dans un rayon de 1 km.</li>
      <li>Stations : altitude de station d'après alti-mag.com (« Altitude des stations de ski des Alpes », consulté le 11/12/2026), position approximative conservée seulement si l'altitude du MNT diffère de moins de 200 m. La Toussuire, Serre Chevalier et Vars ont été écartées faute de position vérifiable.</li></ul>
      <p>Surfaces des départements calculées sur le MNT : 0 à 6 % au-dessus des chiffres INSEE (contours simplifiés, lacs inclus).</p></div>
    <div><h3>Spatialisation indicative</h3>
      <p>Les valeurs n'existent que par département et par tranche. Sur le relief, chaque pixel reçoit la valeur de la tranche de 100 m de son département, la tranche étant lue sur le MNT GLO-30 (altitude arrondie à la centaine). La couche est recalculée à chaque niveau de zoom : les limites de tranches restent nettes, mais la donnée reste départementale. C'est une <b>mise en carte</b>, pas une modélisation locale : les effets de vallée ne sont pas représentés, et l'exposition des versants n'est prise en compte que par l'estimation décrite plus bas. Les zones sous 600 m ou au-dessus de la tranche la plus haute restent sans couleur.</p>
      <h3>Indicateurs</h3>
      <ul><li>perte absolue de jours = référence 1986-2005 − horizon.</li>
      <li>perte relative = perte absolue / référence. Non calculée si la référence est nulle ; signalée « peu fiable » sous 10 jours (et masquée sur la carte sous 5 jours).</li>
      <li>anomalie thermique = horizon − référence (°C).</li>
      <li>variation des précipitations neigeuses, absolue et relative.</li>
      <li>${esc(A.I.meta.methode_seuil)} Ce repère statistique n'est ni une limite pluie-neige ni un seuil de viabilité.</li>
      <li>${esc(A.I.meta.methode_surface)}</li>
      <li>divergence des scénarios = RCP8.5 − RCP4.5, même horizon.</li></ul>
      <h3>Statistiques</h3>
      <p>Tendance : régression linéaire par moindres carrés sur 1961-2015, exprimée par décennie, avec R² et p (test de Student sur la pente). Moyenne mobile centrée à droite sur 10 saisons. Corrélations de Pearson et de Spearman tranche par tranche, pour ne pas confondre l'effet de l'altitude avec la relation étudiée. Sensibilité projetée en jours par °C par classe d'altitude (écarts horizon − référence). Régionalisation : ${esc(A.I.meta.methode_regionale)}</p>
      <h3>Saisons et périodes (v6)</h3>
      <p>Une saison va d'août à juillet. Les fichiers annuels de la réanalyse portent l'année de <b>début</b> de la saison : nous l'avons vérifié dans les fichiers NetCDF originaux (axe de temps « jours depuis le 1er août » ; le nombre de jours avec 30 cm de neige atteint 366 seulement pour les saisons qui contiennent un 29 février, par exemple 1963-1964). La série couvre donc les saisons 1961-1962 à 2014-2015, et l'atlas nomme chaque saison par ses deux années. Les moyennes « 1961-1991 » et « 1985-2015 » regroupent chacune 30 saisons (1961-1962 à 1990-1991, 1985-1986 à 2014-2015). Une question sur « l'hiver 1990 » désigne la saison 1989-1990.</p>
      <h3>Frise et animation</h3>
      <p>Par défaut, la frise montre le climat de fond : deux moyennes de 30 saisons de la réanalyse, puis, après une coupure, la référence des simulations (1986-2005) et les trois horizons. Les deux familles ne sont pas reliées : sources et références différentes. Au-dessus de chaque période, la valeur au lieu choisi, sur un axe qui part de zéro. La vue « Saisons » montre chaque saison en écart à 1961-1991 et la moyenne des 10 dernières saisons. Pendant la lecture, chaque étape attend que la carte soit recalculée. Aucune valeur annuelle future n'est créée.</p>
      <h3>Couleurs et comparaisons</h3>
      <p>Les échelles sont fixes pour chaque grandeur (par exemple 0 à 250 jours, ou −80 à +80 jours pour un écart) : deux cartes de même grandeur sont toujours comparables, et la légende l'annonce. La palette « Neige » (par défaut depuis la v7) va du brun de la roche au blanc : plus la neige dure, plus le relief est clair. Pour qu'elle ne se confonde pas avec les glaciers de l'image d'été, celle-ci est assombrie et refroidie sous les données : tout le blanc visible dans les six départements vient de la donnée. La palette « Contraste » (sable à bleu nuit, celle de la v6) reste au choix dans Couches. Les rayures corail signalent les tranches qui atteignaient le seuil et ne l'atteignent plus. Sur une carte seule, la référence est 1961-1991 (réanalyse) ou 1986-2005 (simulations), et seulement pour une moyenne climatique ; dans le comparateur, c'est toujours la carte de gauche. Les surfaces correspondantes additionnent les pixels du MNT Copernicus (90 m) dont la tranche atteint le seuil. Le comparateur calcule une carte de différence (droite − gauche) seulement pour une même variable et une même famille de données : une réanalyse ne se soustrait pas à une simulation.</p>
      <h3>Exposition des versants (activée par défaut depuis la v6.3)</h3>
      <p>Le jeu C3S donne une valeur par tranche de 100 m et par département, sans distinguer les versants. Pour mesurer l'effet de l'exposition, nous avons ajouté une <b>observation</b> : pour six secteurs de 30 km × 30 km (un par département : Chamonix, Val Thorens, L'Alpe d'Huez, Serre Chevalier, Pra-Loup, Isola 2000), toutes les images Sentinel-2 L2A des années 2018-2019 à 2024-2025 ont été lues (classification de scène à 20 m : neige, sol dégagé, nuage). Chaque pixel est rangé par tranche de 100 m et par exposition (8 directions, d'après le MNT Copernicus GLO-30 ; pentes de moins de 10° à part ; forêts, bâti et eau exclus avec ESA WorldCover). Pour chaque classe, la durée d'enneigement de l'année est la somme des parts enneigées jour par jour (raccord linéaire entre deux images claires). Résultat, stable d'une année à l'autre : à altitude égale, un versant nord garde la neige comme un terrain 140 à 220 m plus haut, un versant sud la perd comme un terrain 130 à 280 m plus bas (décalage d'altitude équivalente, médiane entre 1 500 et 3 000 m). Onglet « Exposition » de l'espace Données.</p>
      <p>Sur la carte, la case « Exposition des versants » (cochée par défaut, dans Couches) applique ce décalage à chaque point du relief (pente et orientation calculées sur le MNT des tuiles) : les jours de neige sont lus à l'altitude équivalente. C'est une <b>estimation</b> : on suppose que le décalage mesuré aujourd'hui pour la neige de toute épaisseur vaut pour les jours avec au moins 30 cm et ne change pas avec le climat. La température et la neige tombée ne dépendent pas de l'exposition et ne sont pas modifiées. Le panneau de droite affiche à côté de chaque valeur du jeu (versant moyen) l'estimation pour un versant nord et pour un versant sud, et le profil selon l'altitude ajoute ces deux courbes. Les surfaces chiffrées restent celles du jeu. Une simulation par versant existe (réanalyse S2M de Météo-France, par massif, altitude, pente et orientation) ; elle n'était pas téléchargeable depuis notre environnement de calcul et reste la référence pour aller plus loin.</p>
      <h3>Limites</h3>
      <ul><li>Neige naturelle seulement : la neige de culture et le damage ne sont pas modélisés.</li><li>Un point par tranche et par département : pas de différence entre massifs d'un même département ; l'exposition n'est prise en compte que par l'estimation décrite plus haut (case « Exposition des versants »).</li><li>Les quantiles Q10-Q90 mêlent variabilité interannuelle et écart entre modèles.</li><li>Les stations ne reçoivent pas de données locales ; aucune date de fermeture, perte économique ou probabilité n'est donnée.</li></ul>
<p class="m">Le dépôt du projet contient les scripts Python qui reproduisent toutes les données de l'application à partir du classeur dérivé et de ces sources.</p>
      <h3>Assistant</h3>
      <p>Les réponses sont calculées par le site lui-même, à partir des fichiers ci-dessous, par un programme déterministe : la même question donne toujours les mêmes chiffres. Si un modèle de langage est branché, il sert seulement à comprendre une question formulée librement et à reformuler la réponse ; chaque nombre qu'il écrit est comparé au calcul, et sa réponse est écartée en cas d'écart.</p></div></div>
    <h3>Télécharger les données dérivées</h3>
    <div class="cols"><div><table class="tb">${FILES.map(f => dl('csv', f[0], f[1])).join('')}</table></div>
      <div><table class="tb">${GEO.map(f => dl('geo', f[0].replace('.geojson', '.json'), f[1])).join('')}${dl('', 'climat.json', 'Toutes les valeurs restructurées : passé UERRA annuel, moyennes et quantiles des projections')}${dl('', 'indicateurs.json', 'Indicateurs calculés : seuils, surfaces, statistiques, profils régionaux')}</table>
      <p class="m">CSV : séparateur virgule, UTF-8. GeoJSON : WGS84. Licence des données climatiques : Copernicus (citer C3S) ; géographie : voir les sources ci-dessus.</p></div></div>
    <h3>Glossaire</h3><dl class="glo">${Object.keys(A.GL).map(k => `<dt id="g-${k}">${esc(A.GL[k][0])}</dt><dd>${esc(A.GL[k][1])}</dd>`).join('')}</dl>`;
  }
  return L;
})();
