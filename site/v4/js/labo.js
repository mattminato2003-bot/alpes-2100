/* Alpes 2100 : laboratoire d'analyse (historique, altitude, disparités, croisements, projections, territoires, données) et méthodologie */
window.L = (function () {
  const L = {}, A = window.A, C = window.C, S = A.S, $ = id => document.getElementById(id);
  const nf = A.nf, sg = A.sg, esc = A.esc;
  const HK = 'HIST|1986-2005';
  const TABS = [['hist', 'Historique 1961-2014'], ['alt', 'Altitude'], ['disp', 'Disparités'], ['cross', 'Croisements'], ['proj', 'Projections'], ['terr', 'Territoires'], ['data', 'Données']];
  let tab = 'hist', surfMode = 'mod', rot = { yaw: -0.7, pitch: 0.55 };
  const fkey = () => S.scn + '|' + (S.ti > A.NY ? A.PER[S.ti - A.NY - 1] : '2081-2100');
  const per = () => fkey().split('|')[1];
  const ix = () => A.ai(S.dep, S.alt);
  const mean = a => { const v = a.filter(x => x != null); return v.reduce((s, x) => s + x, 0) / v.length; };
  const roll = v => v.map((_, j) => j < 9 ? null : mean(v.slice(j - 9, j + 1)));
  function reg(xs, ys) { const n = xs.length, mx = mean(xs), my = mean(ys); let sxy = 0, sxx = 0, syy = 0; xs.forEach((x, i) => { sxy += (x - mx) * (ys[i] - my); sxx += (x - mx) ** 2; syy += (ys[i] - my) ** 2; }); const b = sxy / sxx, r = sxy / Math.sqrt(sxx * syy); return { a: my - b * mx, b, r, r2: r * r, n }; }
  function rank(v) { const o = v.map((x, i) => [x, i]).sort((p, q) => p[0] - q[0]), r = new Array(v.length); let i = 0; while (i < o.length) { let j = i; while (j + 1 < o.length && o[j + 1][0] === o[i][0]) j++; for (let k = i; k <= j; k++) r[o[k][1]] = (i + j) / 2 + 1; i = j + 1; } return r; }
  const spear = (x, y) => reg(rank(x), rank(y)).r;
  const DC = { '74': '#8ec5ea', '73': '#5f93bf', '38': '#b7c97a', '05': '#e0b35c', '04': '#f08a4b', '06': '#c86b8f' };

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
      <div class="c8"><h3>${V.nom}, ${esc(A.byCode[c].nom)}, ${nf(S.alt)} m, saisons 1961-2014</h3>${stats([
        ['Moyenne 1961-2014', nf(s.moy, dd) + ' ' + V.u], ['Écart type interannuel', nf(s.et, dd) + ' ' + V.u], ['Tendance', sg(s.pente_decennie, v === 'temp' ? 2 : 1) + ' ' + V.u + '/déc.', `R² ${nf(s.r2, 2)} · p ${s.p < .001 ? '< 0,001' : nf(s.p, 3)}`],
        ['1961-1990 → 1985-2014', `${nf(s.ref_1961_1990, dd)} → ${nf(s.moy_1985_2014, dd)}`, V.u], ['Minimum', nf(s.min[0], dd) + ' ' + V.u, 'saison ' + (s.min[1] - 1) + '-' + s.min[1]], ['Maximum', nf(s.max[0], dd) + ' ' + V.u, 'saison ' + (s.max[1] - 1) + '-' + s.max[1]]])}
        <div class="fig" id="lh1" style="height:260px"><svg></svg></div>${src(`Fine : valeur annuelle ; épaisse : moyenne mobile sur 10 ans ; pointillés : tendance linéaire (moindres carrés). Réanalyse UERRA, saisons nommées par leur année de fin. ${SRC}`)}</div>
      <div class="c4"><h3>Moyennes par décennie</h3><div class="fig" id="lh2" style="height:220px"><svg></svg></div>${src('2011-2014 ne compte que 4 saisons.')}
        <h3>Saisons extrêmes</h3><table class="tb"><tr><th>Plus basses</th><th>Plus hautes</th></tr>${[0, 1, 2, 3, 4].map(k => `<tr><td>${ext[k][1]} : ${nf(ext[k][0], dd)}</td><td>${ext[ext.length - 1 - k][1]} : ${nf(ext[ext.length - 1 - k][0], dd)}</td></tr>`).join('')}</table></div>
      <div class="c12"><h3>Anomalies par rapport à 1961-1990, toutes les tranches (${V.u})</h3><div class="fig" id="lh3" style="height:${Math.max(260, bands.length * 13 + 30)}px"><svg></svg></div>${src(`Chaque case : écart de la saison à la moyenne 1961-1990 de sa tranche. Cliquer une case sélectionne la tranche et l'année sur le relief. ${SRC}`)}</div></div>`;
  }
  function histCharts() {
    const c = S.dep, i = ix(), v = S.var, ys = A.C.passe[c][v][i], r = reg(A.YEARS, ys), s = A.I.histo[c][v][i];
    C.series($('lh1'), { x: A.YEARS, series: [{ n: 'Saison', v: ys, c: 'var(--mute)', w: 1.1 }, { n: 'Moyenne mobile 10 ans', v: roll(ys), c: 'var(--acc)', w: 2.4 }, { n: 'Tendance', v: A.YEARS.map(x => r.a + r.b * x), c: 'var(--warm)', dash: true }], unit: A.VARS[v].unite, zero: v !== 'temp', d: A.VARS[v].d, anim: true, xfmt: y => `Saison ${y - 1}-${y}`, onPick: y => A.set({ ti: A.YEARS.indexOf(y) }, 'ui') });
    C.bars($('lh2'), { rows: s.decennies.map(d => ({ n: d[0], v: [d[1]] })), c: ['#8ec5ea'], ml: 78, d: A.VARS[v].d, u: '', tipf: (k) => `<b>${s.decennies[k][0]}</b><br>${nf(s.decennies[k][1], A.VARS[v].d)} ${A.VARS[v].u}` });
    const bands = A.byCode[c].alts, rows = bands.slice().reverse(), sc = A.scale(v, 'delta');
    C.heat($('lh3'), { rows: rows.map(a => nf(a) + ' m'), cols: A.YEARS.map(String), v: rows.map(a => { const k = bands.indexOf(a); return A.C.passe[c][v][k].map(x => x - A.refU[c][v][k]); }), sc, ml: 64, selRow: rows.indexOf(S.alt), tipf: (r, j, x) => `<b>${rows[r]} m, saison ${A.YEARS[j] - 1}-${A.YEARS[j]}</b><br>écart à 1961-1990 : ${sg(x, A.VARS[v].d)} ${A.VARS[v].u}<br>valeur : ${nf(A.C.passe[c][v][bands.indexOf(rows[r])][j], A.VARS[v].d)}`, onPick: (r, j) => A.set({ alt: rows[r], ti: j }, 'ui') });
  }

  /* ---------- Altitude ---------- */
  function alt() {
    const c = S.dep, g = A.I.gradient[c];
    return `<div class="grid">
      ${['jours', 'neige', 'temp'].map((v, k) => `<div class="c4"><h3>${A.VARS[v].nom}</h3><div class="fig" id="la${k}" style="height:300px"><svg></svg></div>${src(`${esc(A.byCode[c].nom)} : référence 1986-2005 et ${per()} pour les deux scénarios ; bande : Q10-Q90 du scénario ${S.scn}. ${A.VARS[v].unite}.`)}</div>`).join('')}
      <div class="c8"><h3>Surface statistique : altitude × période × ${A.VARS[S.var].nom.toLowerCase()}</h3>
        <div class="seg mini" id="lsM"><button data-v="mod" aria-pressed="${surfMode === 'mod'}">Modèles, ${S.scn}</button><button data-v="obs" aria-pressed="${surfMode === 'obs'}">Réanalyse, décennies</button></div>
        <div class="surf"><canvas id="lsurf" tabindex="0" aria-label="Surface 3D, faites glisser pour pivoter"></canvas></div>
        ${src(`Glisser pour pivoter ; survol : valeur exacte de la tranche et de la période. Les modèles et la réanalyse ne sont pas mélangés sur la même surface. ${SRC}`)}</div>
      <div class="c4"><h3>Gradient thermique hivernal (°C/100 m)</h3><table class="tb"><tr><th>Département</th><th>1986-2005</th><th>${per()} ${S.scn}</th></tr>${A.DEPS.map(d => `<tr ${d.code === c ? 'class="sel"' : ''}><td>${esc(d.nom)}</td><td>${nf(A.I.gradient[d.code][HK].degC_par_100m, 2)}</td><td>${nf(A.I.gradient[d.code][fkey()].degC_par_100m, 2)}</td></tr>`).join('')}</table>
        ${src('Pente de la régression linéaire de la température sur l\'altitude des tranches (moyenne d\'ensemble). R² ≥ 0,9 partout.')}
        <h3>Altitude où la tranche atteint le seuil (indicateur E)</h3><table class="tb"><tr><th>Seuil</th><th>1986-2005</th><th>RCP4.5</th><th>RCP8.5</th></tr>${[30, 60, 90, 100, 120].map(T => `<tr><td>${T} j</td><td>${A.seuilTxt(A.I.seuils[c][T][HK])}</td><td>${A.seuilTxt(A.I.seuils[c][T]['RCP4.5|' + per()])}</td><td>${A.seuilTxt(A.I.seuils[c][T]['RCP8.5|' + per()])}</td></tr>`).join('')}</table>
        ${src(`* profil non monotone (plusieurs franchissements) ; « > » : seuil non atteint dans les tranches disponibles ; « < » : déjà atteint à la tranche la plus basse. Interpolation linéaire entre tranches, sans extrapolation. Horizon ${per()}.`)}</div></div>`;
  }
  function altCharts() {
    const c = S.dep, d = A.byCode[c], F = A.C.futur[c], k4 = 'RCP4.5|' + per(), k8 = 'RCP8.5|' + per(), ks = fkey();
    ['jours', 'neige', 'temp'].forEach((v, k) => C.profile($('la' + k), { alts: d.alts, series: [{ n: '1986-2005', v: F[HK][v].moy, c: '#8ec5ea' }, { n: 'RCP4.5 ' + per(), v: F[k4][v].moy, c: '#c9b26b', band: S.scn === 'RCP4.5' ? [F[k4][v].q10, F[k4][v].q90] : null }, { n: 'RCP8.5 ' + per(), v: F[k8][v].moy, c: '#f08a4b', band: S.scn === 'RCP8.5' ? [F[k8][v].q10, F[k8][v].q90] : null }], sel: S.alt, d: A.VARS[v].d, zero: v !== 'temp', vline: v === 'jours' ? S.seuil : v === 'temp' ? 0 : null, vlab: v === 'jours' ? S.seuil + ' j' : '0 °C', unit: A.VARS[v].unite, onPick: a => A.set({ alt: a }, 'ui'), anim: true }));
    surface();
    $('lsM').onclick = e => { const b = e.target.closest('button'); if (!b) return; surfMode = b.dataset.v; $('lsM').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); surface(); };
  }
  function surface() {
    const cv = $('lsurf'); if (!cv) return;
    const c = S.dep, d = A.byCode[c], v = S.var, V = A.VARS[v];
    let cols, Z;
    if (surfMode === 'mod') { const ks = [HK, ...A.PER.map(p => S.scn + '|' + p)]; cols = ['1986-2005', ...A.PER]; Z = d.alts.map((_, i) => ks.map(k => A.C.futur[c][k][v].moy[i])); }
    else { const dec = A.I.histo[c][v][0].decennies.map(x => x[0]); cols = dec; Z = d.alts.map((_, i) => A.I.histo[c][v][i].decennies.map(x => x[1])); }
    const sc = A.scale(v, 'abs'), all = Z.flat().filter(x => x != null), zlo = v === 'temp' ? Math.min(...all) : 0, zhi = Math.max(...all);
    const dpr = devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight; cv.width = W * dpr; cv.height = H * dpr;
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const nx = cols.length, ny = d.alts.length;
    const P = (x, y, z) => { // x ∈ [-1,1] période, y ∈ [-1,1] altitude, z ∈ [0,1] valeur
      const cy = Math.cos(rot.yaw), sy = Math.sin(rot.yaw), X = x * cy - y * sy, Y = x * sy + y * cy;
      const cp = Math.cos(rot.pitch), sp = Math.sin(rot.pitch), Zs = z * 1.1 - .45;
      const yy = Y * sp * -1 + 0, depth = Y * cp + Zs * sp;
      const s = Math.min(W, H) * .36; return [W / 2 + X * s * 1.15, H / 2 + (-(Zs * cp) - Y * sp * .9 + .1) * s, depth];
    };
    const gx = j => -1 + 2 * j / (nx - 1), gy = i => -1 + 2 * i / (ny - 1), gz = val => (val - zlo) / (zhi - zlo || 1);
    g.clearRect(0, 0, W, H);
    // plan de base et axes
    const base = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(p => P(p[0], p[1], 0));
    g.beginPath(); base.forEach((p, k) => k ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); g.fillStyle = 'rgba(255,255,255,.03)'; g.fill(); g.strokeStyle = 'rgba(233,237,241,.25)'; g.stroke();
    const quads = [];
    for (let i = 0; i < ny - 1; i++) for (let j = 0; j < nx - 1; j++) {
      const zs = [Z[i][j], Z[i][j + 1], Z[i + 1][j + 1], Z[i + 1][j]]; if (zs.some(z => z == null)) continue;
      const pts = [[gx(j), gy(i), gz(zs[0])], [gx(j + 1), gy(i), gz(zs[1])], [gx(j + 1), gy(i + 1), gz(zs[2])], [gx(j), gy(i + 1), gz(zs[3])]].map(p => P(...p));
      quads.push({ pts, depth: mean(pts.map(p => p[2])), val: mean(zs), i, j });
    }
    quads.sort((a, b) => b.depth - a.depth);
    quads.forEach(q => { g.beginPath(); q.pts.forEach((p, k) => k ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); g.fillStyle = A.col(sc, q.val); g.fill(); g.strokeStyle = 'rgba(13,18,24,.55)'; g.lineWidth = .6; g.stroke(); });
    // étiquettes d'axes
    g.fillStyle = '#93a1af'; g.font = '11px Inter,sans-serif';
    cols.forEach((t, j) => { const p = P(gx(j), -1.15, 0); g.textAlign = 'center'; g.fillText(t, p[0], p[1] + 4); });
    [0, Math.floor(ny / 2), ny - 1].forEach(i => { const p = P(-1.18, gy(i), 0); g.textAlign = 'right'; g.fillText(nf(d.alts[i]) + ' m', p[0], p[1] + 4); });
    [0, .5, 1].forEach(t => { const p0 = P(1, 1, t); g.textAlign = 'left'; g.fillText(nf(zlo + t * (zhi - zlo), V.d) + ' ' + V.u, p0[0] + 6, p0[1] + 4); g.beginPath(); g.moveTo(P(1, 1, 0)[0], P(1, 1, 0)[1]); g.lineTo(P(1, 1, 1)[0], P(1, 1, 1)[1]); g.strokeStyle = 'rgba(233,237,241,.25)'; g.stroke(); });
    cv._q = quads; cv._meta = { cols, d, Z, V };
  }
  function bindSurface() {
    const cv = $('lsurf'); if (!cv) return; let dr = null;
    cv.onpointerdown = e => { dr = { x: e.clientX, y: e.clientY, r: { ...rot } }; cv.setPointerCapture(e.pointerId); };
    cv.onpointermove = e => {
      if (dr) { rot.yaw = dr.r.yaw + (e.clientX - dr.x) * .01; rot.pitch = Math.max(.1, Math.min(1.45, dr.r.pitch + (e.clientY - dr.y) * .006)); surface(); return; }
      const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, qs = cv._q || [];
      for (let k = qs.length - 1; k >= 0; k--) { const q = qs[k]; if (inPoly(x, y, q.pts)) { const m = cv._meta, i = q.i, j = q.j; A.tip(e, `<b>${nf(m.d.alts[i])}-${nf(m.d.alts[i + 1])} m · ${esc(m.cols[j])} → ${esc(m.cols[j + 1])}</b><br>${[[i, j], [i, j + 1], [i + 1, j], [i + 1, j + 1]].map(([a, b]) => `${nf(m.d.alts[a])} m, ${esc(m.cols[b])} : ${nf(m.Z[a][b], m.V.d)} ${m.V.u}`).join('<br>')}`); return; } }
      A.untip();
    };
    cv.onpointerup = () => dr = null; cv.onpointerleave = () => { dr = null; A.untip(); };
    cv.onkeydown = e => { const k = { ArrowLeft: [-.15, 0], ArrowRight: [.15, 0], ArrowUp: [0, -.1], ArrowDown: [0, .1] }[e.key]; if (k) { e.preventDefault(); rot.yaw += k[0]; rot.pitch = Math.max(.1, Math.min(1.45, rot.pitch + k[1])); surface(); } };
  }
  function inPoly(x, y, p) { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; }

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
    const R = A.I.regional; C.profile($('ld2'), { alts, series: [{ n: 'Nord 1986-2005', v: R.Nord[HK][v], c: '#8ec5ea', dash: true }, { n: 'Nord ' + per(), v: R.Nord[k][v], c: '#8ec5ea' }, { n: 'Sud 1986-2005', v: R.Sud[HK][v], c: '#f08a4b', dash: true }, { n: 'Sud ' + per(), v: R.Sud[k][v], c: '#f08a4b' }], d: A.VARS[v].d, zero: v !== 'temp', unit: A.VARS[v].unite + ', ' + S.scn });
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
      <div class="c7"><div class="fig" id="lc1" style="height:340px"><svg></svg></div>${src(`Chaque point est une saison UERRA 1961-2014. ${pool === 'tout' ? 'Couleur : altitude de la tranche, du clair (bas) au foncé (haut).' : 'Bleu : 1961-1987 ; orange : 1988-2014.'} Droite : régression linéaire. ${SRC}`)}</div>
      <div class="c5"><h3>${esc(d.nom)}, ${pool === 'tout' ? 'toutes tranches mélangées' : nf(S.alt) + ' m'}</h3>
        ${stats(pool === 'tout' ? [['Pearson r', nf(pooled.r, 2)], ['R²', nf(pooled.r2, 2)], ['Pente', nf(pooled.b, 2), `${PAIRS[pair][1] === 'jours' ? 'j' : 'kg m⁻²'} par unité de x`], ['n', nf(pooled.n)]] : [['Pearson r', nf(r.r, 2), 'p ' + (ch.p < .001 ? '< 0,001' : nf(ch.p, 3))], ['Spearman ρ', nf(rho, 2)], ['R²', nf(r.r2, 2)], ['Pente', nf(r.b, 2), (PAIRS[pair][1] === 'jours' ? 'j' : 'kg m⁻²') + ' par ' + (vx === 'temp' ? '°C' : 'kg m⁻²')], ['n', nf(r.n), 'saisons']])}
        <p><b>Contrôle de l'altitude.</b> Toutes tranches mélangées, r = ${nf(pooled.r, 2)}. À l'intérieur de chaque tranche, r moyen = ${nf(mean(within), 2)} (de ${nf(Math.min(...within), 2)} à ${nf(Math.max(...within), 2)}). L'écart vient de l'altitude, qui fait varier les deux grandeurs en même temps : c'est pourquoi les relations sont calculées tranche par tranche.</p>
        <h3>Jours perdus par degré dans les projections, selon l'altitude</h3><table class="tb"><tr><th>Classe</th><th>j/°C</th><th>R²</th><th>n</th></tr>${Object.keys(sens).map(k => `<tr><td>${k}</td><td>${nf(sens[k].jours_par_degC, 1)}</td><td>${nf(sens[k].r2, 2)}</td><td>${sens[k].n}</td></tr>`).join('')}</table>
        ${src('Régression de l\'écart de jours sur l\'écart de température (horizon − 1986-2005, moyennes d\'ensemble), pour toutes les tranches de la classe, les six départements, les deux scénarios et les trois horizons.')}
        <p class="note">Une corrélation décrit une association statistique sur 54 saisons. Elle ne démontre pas un mécanisme : la durée d'enneigement dépend aussi du calendrier des chutes, du vent, du rayonnement, que ces trois variables ne décrivent pas.</p></div>
      <div class="c12"><h3>Corrélation par tranche (${esc(d.nom)})</h3><div class="fig" id="lc2" style="height:220px"><svg></svg></div>${src('Pearson r de la paire choisie, tranche par tranche. Ligne verticale : r = 0.')}</div></div>`;
  }
  function crossCharts() {
    const c = S.dep, i = ix(), [vx, vy, xl, yl] = PAIRS[pair], d = A.byCode[c];
    let pts = [], fits = [];
    if (pool === 'tranche') { const X = A.C.passe[c][vx][i], Y = A.C.passe[c][vy][i], r = reg(X, Y); pts = X.map((x, j) => ({ x, y: Y[j], c: A.YEARS[j] < 1988 ? '#8ec5ea' : '#f08a4b', yr: A.YEARS[j], a: S.alt })); fits = [{ a: r.a, b: r.b }]; }
    else { const sc = A.scale('jours', 'abs'); d.alts.forEach((a, k) => { const X = A.C.passe[c][vx][k], Y = A.C.passe[c][vy][k]; X.forEach((x, j) => pts.push({ x, y: Y[j], c: A.col(sc, 30 + (k / (d.alts.length - 1)) * 210), yr: A.YEARS[j], a, r: 2.6, op: .6 })); }); const r = reg(pts.map(p => p.x), pts.map(p => p.y)); fits = [{ a: r.a, b: r.b, dash: true }]; }
    C.scatter($('lc1'), { pts, fits, xl, yl, dx: vx === 'temp' ? 1 : 0, tipf: p => `<b>Saison ${p.yr - 1}-${p.yr}, ${nf(p.a)} m</b><br>${nf(p.x, vx === 'temp' ? 1 : 0)} ${vx === 'temp' ? '°C' : 'kg m⁻²'} · ${nf(p.y, vy === 'temp' ? 1 : 0)} ${vy === 'jours' ? 'jours' : vy === 'temp' ? '°C' : 'kg m⁻²'}` });
    C.profile($('lc2'), { alts: d.alts, series: [{ n: 'Pearson r', v: A.I.correl_histo[c].map(x => x[pair].r), c: '#8ec5ea' }, { n: 'Spearman ρ', v: A.I.correl_histo[c].map(x => x[pair].rho), c: '#c9b26b', dash: true }], d: 2, zero: true, vline: 0, vlab: '', sel: S.alt, unit: 'coefficient' });
    $('lcP').onclick = e => { const b = e.target.closest('button'); if (b) { pair = b.dataset.v; render(); } };
    $('lcM').onclick = e => { const b = e.target.closest('button'); if (b) { pool = b.dataset.v; render(); } };
  }

  /* ---------- Projections ---------- */
  function proj() {
    const c = S.dep, i = ix(), F = A.C.futur[c];
    return `<div class="grid">${['jours', 'neige', 'temp'].map((v, k) => `<div class="c4"><h3>${A.VARS[v].nom}, ${nf(S.alt)} m</h3><div class="fig" id="lp${k}" style="height:250px"><svg></svg></div>${src(`${A.VARS[v].unite}. Gris : UERRA annuel et moyenne mobile ; points : moyennes d'ensemble, barres Q10-Q90.`)}</div>`).join('')}
      <div class="c7"><h3>Divergence des scénarios (indicateur G) : RCP8.5 − RCP4.5, ${A.VARS[S.var].nom.toLowerCase()}</h3><div class="fig" id="lp3" style="height:${Math.max(240, A.byCode[c].alts.length * 11 + 30)}px"><svg></svg></div>${src(`Écart entre les moyennes d'ensemble des deux scénarios, par tranche et par horizon. ${SRC}`)}</div>
      <div class="c5"><h3>Valeurs à ${nf(S.alt)} m, ${esc(A.byCode[c].nom)}</h3><table class="tb"><tr><th>Période</th><th>Scénario</th><th>Moyenne</th><th>Q10</th><th>Q90</th></tr>
        ${[[HK, '1986-2005', 'historique']].concat(A.PER.flatMap(p => ['RCP4.5', 'RCP8.5'].map(s => [s + '|' + p, p, s]))).map(([k, p, s]) => `<tr><td>${p}</td><td>${s}</td><td>${nf(F[k][S.var].moy[i], A.VARS[S.var].d)}</td><td>${nf(F[k][S.var].q10[i], A.VARS[S.var].d)}</td><td>${nf(F[k][S.var].q90[i], A.VARS[S.var].d)}</td></tr>`).join('')}</table>
        <p class="note">Q10 et Q90 sont des quantiles des valeurs annuelles de l'ensemble des couples de modèles (9 couples pour chaque RCP). Ils mêlent variabilité interannuelle et dispersion entre modèles. Ce ne sont pas des intervalles de confiance. RCP4.5 : forçage intermédiaire ; RCP8.5 : forçage élevé.</p></div></div>`;
  }
  function projCharts() {
    const c = S.dep, i = ix(), F = A.C.futur[c];
    ['jours', 'neige', 'temp'].forEach((v, k) => { const past = A.C.passe[c][v][i]; C.traj($('lp' + k), { years: A.YEARS, past, roll: roll(past), unit: A.VARS[v].unite, d: A.VARS[v].d, zero: v !== 'temp', anim: true, groups: ['RCP4.5', 'RCP8.5'].map((s, q) => ({ n: A.SCN[s], c: q ? '#f08a4b' : '#c9b26b', pts: [{ x: 1995, k: HK, lab: '1986-2005' }, ...A.PER.map((p, j) => ({ x: [2030, 2050, 2090][j], k: s + '|' + p, lab: p }))].map(o => ({ x: o.x, lab: o.lab, v: F[o.k][v].moy[i], lo: F[o.k][v].q10[i], hi: F[o.k][v].q90[i], sel: o.k === fkey() })) })) }); });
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
      <div class="c7"><h3>Surface où la tranche atteint ${T} jours (indicateur F)</h3>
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
    const cl = ['#8ec5ea', '#c9b26b', '#f08a4b', '#c86b8f'];
    C.bars($('lt1'), { rows: sel.map(p => { const i = A.ai(p.dep, Math.round(p.alt_station / 100) * 100); return { n: p.nom, v: ks.map(k => i < 0 ? null : A.C.futur[p.dep][k].jours.moy[i]) }; }), c: ['#8ec5ea', '#c9b26b', '#f08a4b'], ml: 130, u: ' j', tipf: (r, j) => `<b>${esc(sel[r].nom)}</b><br>${['1986-2005', 'RCP4.5 2081-2100', 'RCP8.5 2081-2100'][j]}` });
    const cls = ['basse', 'moyenne', 'haute'];
    C.bars($('lt2'), { rows: cls.map(k => ({ n: 'Stations ' + k + 's', v: ks.map(key => st.filter(p => p.classe === k).filter(p => { const i = A.ai(p.dep, Math.round(p.alt_station / 100) * 100); return i >= 0 && A.C.futur[p.dep][key].jours.moy[i] < T; }).length) })), c: ['#8ec5ea', '#c9b26b', '#f08a4b'], ml: 130, u: '', tipf: (r, j) => `<b>Stations ${cls[r]}s</b><br>${['1986-2005', 'RCP4.5 2081-2100', 'RCP8.5 2081-2100'][j]} : sous ${T} jours<br>sur ${st.filter(p => p.classe === cls[r]).length} stations` });
    $('ltS').onclick = e => { const b = e.target.closest('button'); if (b) A.set({ seuil: +b.dataset.v }, 'ui'); };
  }

  /* ---------- Données ---------- */
  const FILES = [['indicateurs_A_B_C_D_G.csv', 'Indicateurs A (perte absolue), B (perte relative), C (anomalie thermique), D (neige tombée), G (divergence), par département, tranche, scénario, horizon'], ['indicateur_E_altitude_seuils.csv', 'Indicateur E : altitude des seuils 30-120 jours, statut et nombre de franchissements'], ['indicateur_F_surfaces.csv', 'Indicateur F : surface atteignant chaque seuil, km² et %'], ['statistiques_historiques.csv', 'Statistiques UERRA 1961-2014 par tranche : moyenne, écart type, tendance, extrêmes'], ['correlations_historiques.csv', 'Corrélations Pearson et Spearman par tranche'], ['surfaces_par_tranche.csv', 'Surface de chaque tranche de 100 m par département (MNT)'], ['audit_donnees.csv', 'Audit : tranches disponibles, années, valeurs manquantes']];
  const GEO = [['departements.geojson', 'Départements (IGN Admin Express COG 2018 simplifié) avec surface et altitude maximale'], ['stations.geojson', 'Stations : altitude documentée, classe, altitude MNT'], ['sommets.geojson', 'Sommets nommés, altitude MNT'], ['villes.geojson', 'Préfectures et villes principales']];
  function data() {
    return `<div class="grid"><div class="c12"><p>Les téléchargements directs sont bloqués dans cette fenêtre : chaque bouton copie le fichier dans le presse-papiers, à coller dans un éditeur de texte puis à enregistrer avec le nom indiqué. Les mêmes fichiers sont livrés dans le dossier du projet.</p></div>
      <div class="c7"><h3>Tableaux (CSV, séparateur virgule, UTF-8)</h3><table class="tb">${FILES.map(f => `<tr><td><code>${f[0]}</code><br><span class="m">${f[1]}</span></td><td><button class="btn sm" data-copy="data/csv/${f[0]}">Copier</button></td></tr>`).join('')}</table></div>
      <div class="c5"><h3>Couches géographiques (GeoJSON, WGS84)</h3><table class="tb">${GEO.map(f => `<tr><td><code>${f[0]}</code><br><span class="m">${f[1]}</span></td><td><button class="btn sm" data-copy="data/geo/${f[0].replace('.geojson', '.json')}">Copier</button></td></tr>`).join('')}</table>
      <h3>Données de l'application</h3><table class="tb"><tr><td><code>climat.json</code><br><span class="m">Toutes les valeurs restructurées (UERRA annuel, moyennes et quantiles des modèles)</span></td><td><button class="btn sm" data-copy="data/climat.json">Copier</button></td></tr><tr><td><code>indicateurs.json</code></td><td><button class="btn sm" data-copy="data/indicateurs.json">Copier</button></td></tr></table></div></div>`;
  }
  function dataBind() { $('lBody').querySelectorAll('[data-copy]').forEach(b => b.onclick = async () => { try { const t = await (await fetch(A.base + b.dataset.copy)).text(); await navigator.clipboard.writeText(t); b.textContent = 'Copié'; } catch (e) { b.textContent = 'Copie impossible'; } setTimeout(() => b.textContent = 'Copier', 2000); }); }

  /* ---------- rendu ---------- */
  const R = { hist: [hist, histCharts], alt: [alt, () => { altCharts(); bindSurface(); }], disp: [disp, dispCharts], cross: [cross, crossCharts], proj: [proj, projCharts], terr: [terr, terrCharts], data: [data, dataBind] };
  function render() {
    if ($('labo').hidden) return;
    const keep = $('lBody').scrollTop;
    $('lCtx').textContent = `${A.byCode[S.dep].nom} · ${nf(S.alt)} m · ${A.SCN[S.scn]} · horizon ${per()}`;
    $('lBody').innerHTML = (tab === 'data' ? '' : ctl()) + R[tab][0]();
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
  L.refresh = () => { if (!$('labo').hidden) render(); };
  L.methode = () => { $('methode').hidden = false; };

  function methode() {
    $('mBody').innerHTML = `<div class="cols">
    <div><h3>Données climatiques</h3>
      <p>Jeu <b>sis-tourism-snow-indicators</b> du Copernicus Climate Change Service (C3S), téléchargé par l'utilisateur depuis le Climate Data Store. Échelle : départements (NUTS-3), par tranches d'altitude de 100 m. Chaque tranche est représentée par un point de calcul ; le profil vertical peut donc être irrégulier.</p>
      <ul><li><b>Jours ≥ 30 cm</b> (sd-days-30-NS) : nombre de jours d'août à juillet avec au moins 30 cm de neige naturelle au sol (modèle Crocus).</li>
      <li><b>Précipitations neigeuses</b> (snowfall-amount-winter) : cumul de novembre à avril des précipitations solides. Unité supposée kg m⁻² (équivalent à des mm d'eau) selon les conventions CF ; elle n'est pas écrite dans la documentation et reste à vérifier dans les attributs du fichier NetCDF.</li>
      <li><b>Température hivernale</b> (tas-winter) : moyenne novembre-avril, convertie de K en °C.</li></ul>
      <p><b>Passé</b> : réanalyse UERRA, valeurs annuelles 1961-2014 (saison nommée par son année de fin). <b>Projections</b> : EURO-CORDEX ajustées par ADAMONT, 9 couples de modèles globaux et régionaux par scénario, résumés par la moyenne d'ensemble et les quantiles Q10 et Q90 des valeurs annuelles sur 20 ans. Référence des modèles : 1986-2005 (simulations historiques). Ce n'est pas le climat actuel.</p>
      <p>RCP4.5 est désigné comme « forçage intermédiaire », RCP8.5 comme « forçage élevé ».</p>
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
      <p>Les valeurs n'existent que par département et par tranche. Sur le relief, chaque pixel reçoit la valeur de la tranche de 100 m de son département, la tranche étant lue sur le MNT GLO-30 (altitude arrondie à la centaine). La couche est recalculée à chaque niveau de zoom : les limites de tranches restent nettes, mais la donnée reste départementale. C'est une <b>mise en carte</b>, pas une modélisation locale : versants, exposition et effets de vallée ne sont pas représentés. Les zones sous 600 m ou au-dessus de la tranche la plus haute restent sans couleur.</p>
      <h3>Indicateurs</h3>
      <ul><li><b>A</b> perte absolue de jours = référence 1986-2005 − horizon.</li>
      <li><b>B</b> perte relative = A / référence. Non calculée si la référence est nulle ; signalée « peu fiable » sous 10 jours (et masquée sur la carte sous 5 jours).</li>
      <li><b>C</b> anomalie thermique = horizon − référence (°C).</li>
      <li><b>D</b> variation des précipitations neigeuses, absolue et relative.</li>
      <li><b>E</b> ${esc(A.I.meta.methode_seuil)} Ce repère statistique n'est ni une limite pluie-neige ni un seuil de viabilité.</li>
      <li><b>F</b> ${esc(A.I.meta.methode_surface)}</li>
      <li><b>G</b> divergence des scénarios = RCP8.5 − RCP4.5, même horizon.</li></ul>
      <h3>Statistiques</h3>
      <p>Tendance : régression linéaire par moindres carrés sur 1961-2014, exprimée par décennie, avec R² et p (test de Student sur la pente). Moyenne mobile centrée à droite sur 10 saisons. Corrélations de Pearson et de Spearman tranche par tranche, pour ne pas confondre l'effet de l'altitude avec la relation étudiée. Sensibilité projetée en jours par °C par classe d'altitude (écarts horizon − référence). Régionalisation : ${esc(A.I.meta.methode_regionale)}</p>
      <h3>Animation</h3>
      <p>La frise joue les années réelles 1961-2014, puis la référence et les trois horizons. Le passage d'un horizon à l'autre est un fondu visuel : aucune valeur annuelle future n'est créée.</p>
      <h3>Limites</h3>
      <ul><li>Neige naturelle seulement : la neige de culture et le damage ne sont pas modélisés.</li><li>Un point par tranche et par département : pas de différence entre massifs d'un même département.</li><li>Les quantiles Q10-Q90 mêlent variabilité interannuelle et écart entre modèles.</li><li>Les stations ne reçoivent pas de données locales ; aucune date de fermeture, perte économique ou probabilité n'est donnée.</li></ul>
      <h3>Téléchargements encore utiles</h3>
      <ul><li>Fichier NetCDF snowfall-amount-winter (n'importe quelle période) pour lire l'attribut <code>units</code>.</li>
      <li>Aires protégées (INPN, parcs nationaux de la Vanoise, des Écrins et du Mercantour) : couche prévue, non affichée faute de fichier.</li>
      <li>Massifs SAFRAN de Météo-France, pour une lecture par massif.</li>
      <li>Hydrographie BD TOPO ou BD CARTHAGE (IGN), pour l'Isère et les cours d'eau principaux.</li>
      <li>Domaines skiables OpenSkiMap / OpenStreetMap, pour des emprises au lieu de points.</li>
      <li>IGN RGE ALTI 5 m ou 25 m, si un relief plus fin est souhaité.</li></ul>
      <p class="m">Le dossier du projet contient les scripts Python qui reproduisent toutes les données de l'application à partir du classeur dérivé et de ces sources.</p></div></div>`;
  }
  return L;
})();
