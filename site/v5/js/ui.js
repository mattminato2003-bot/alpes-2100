/* Alpes 2100 : interface d'exploration (panneaux, marqueurs, frise, recherche, coupe, stations, comparaison) */
window.U = (function () {
  const A = window.A, C = window.C, M = window.M, U = {};
  const $ = id => document.getElementById(id);
  const S = A.S;

  /* ---------- seuil à partir d'un profil (même méthode que scripts/02_climat.py) ---------- */
  A.seuilProfil = (alts, vals, T) => {
    const v = vals.map(x => x == null ? NaN : x), sg = v.filter(x => !isNaN(x)).map(x => x >= T ? 1 : -1);
    let cross = 0; for (let i = 1; i < sg.length; i++) if (sg[i] !== sg[i - 1]) cross++;
    if (v.every(x => isNaN(x) || x < T)) { let bi = 0; v.forEach((x, i) => { if (x > v[bi]) bi = i; }); return { statut: 'non_atteint', alt: null, croisements: cross, max: [v[bi], alts[bi]] }; }
    let k = v.length; while (k > 0 && !isNaN(v[k - 1]) && v[k - 1] >= T) k--;
    if (k === v.length) return { statut: 'non_durable', alt: alts[v.findIndex(x => x >= T)], croisements: cross };
    if (k === 0) return { statut: 'sous_min', alt: alts[0], croisements: cross };
    return { statut: cross <= 1 ? 'interpole' : 'interpole_non_monotone', alt: Math.round(alts[k - 1] + (T - v[k - 1]) / (v[k] - v[k - 1]) * (alts[k] - alts[k - 1])), croisements: cross };
  };
  A.seuilAt = (code, T, ti, scn = S.scn, stat = 'moy') => { const d = A.byCode[code]; return A.seuilProfil(d.alts, d.alts.map((a, i) => A.raw(code, 'jours', ti, i, scn, stat)), T); };
  A.seuilTxt = r => !r ? '–' : r.statut === 'non_atteint' ? 'non atteint' : r.statut === 'sous_min' ? `≤ ${A.nf(r.alt)} m` : r.statut === 'non_durable' ? `${A.nf(r.alt)} m*` : `${A.nf(r.alt)} m${r.croisements > 1 ? '*' : ''}`;
  A.seuilNote = r => !r ? '' : r.statut === 'non_atteint' ? `seuil non atteint (max ${A.nf(r.max[0])} j à ${A.nf(r.max[1])} m)` : r.statut === 'non_durable' ? 'atteint par endroits mais pas à la tranche la plus haute' : r.croisements > 1 ? `profil non monotone (${r.croisements} franchissements)` : r.statut === 'sous_min' ? 'atteint dès la tranche la plus basse' : 'interpolation linéaire entre tranches';
  /* surface (km²) où la tranche atteint le seuil, pour un état donné */
  A.surfSeuil = (st, codes = A.DEPS.map(d => d.code)) => {
    let s = 0, tot = 0; codes.forEach(c => { const d = A.byCode[c], b = A.SU.departements[c].bandes; tot += A.SU.departements[c].total_km2; d.alts.forEach((a, i) => { const j = A.raw(c, 'jours', st.ti, i, st.scn, st.stat); if (j != null && j >= st.seuil) s += b[a] || 0; }); });
    return { km2: s, pct: s / tot * 100, tot };
  };

  /* ---------- marqueurs ---------- */
  let marks = [];
  U.buildMarkers = (view, passive) => {
    const list = []; if (!passive) marks = list;
    const add = (kind, f, html, cls, h) => {
      const w = document.createElement('div'); w.className = 'mkw'; const el = document.createElement('div'); el.className = 'mk ' + cls; el.innerHTML = html; w.appendChild(el);
      const c = f.geometry.coordinates, p = M.toPx(c[0], c[1]);
      const mk = new maplibregl.Marker({ element: w, anchor: 'center', opacityWhenCovered: kind === 'dep' ? '1' : '0.12' }).setLngLat([c[0], c[1]]).addTo(view.map);
      const m = { kind, f, el: w, x: p[0], y: p[1], h, mk }; list.push(m);
      if (!passive) { el.onmouseenter = e => U.markTip(e, m); el.onmouseleave = A.untip; el.onclick = e => { e.stopPropagation(); U.markClick(m); }; }
      return m;
    };
    A.G.deps.features.forEach(f => { const ring = f.geometry.type === 'Polygon' ? f.geometry.coordinates[0] : f.geometry.coordinates.slice().sort((a, b) => b[0].length - a[0].length)[0][0]; let x = 0, y = 0; ring.forEach(c => { x += c[0]; y += c[1]; }); const ll = { geometry: { coordinates: [x / ring.length, y / ring.length] } }; add('dep', { ...ll, properties: f.properties }, A.esc(f.properties.nom), 'mk-d', null); });
    A.G.villes.features.forEach(f => add('ville', f, A.esc(f.properties.nom), 'mk-v' + (f.properties.role === 'préfecture' ? ' pref' : ''), f.properties.alt_mnt));
    A.G.sommets.features.forEach(f => add('sommet', f, A.esc(f.properties.nom), 'mk-p', f.properties.alt_mnt));
    A.G.stations.features.forEach(f => add('station', f, '', 'mk-s ' + f.properties.classe, f.properties.alt_mnt));
    return list;
  };
  U.placeMarkers = (view, list = marks) => {
    const mp = view.map, z = mp.getZoom(), pitch = mp.getPitch(), c = mp.getCenter(), hh = mp.getCanvas().clientHeight || 800;
    // vue inclinée : les étiquettes trop lointaines s'entassent sur l'horizon ; on ne garde que celles du premier plan
    const camD = 1.5 * hh * 78271.517 * Math.cos(c.lat * Math.PI / 180) / 2 ** z, far = pitch > 45 ? camD * (2.2 + (80 - pitch) / 12) : Infinity;
    const kx = 111320 * Math.cos(c.lat * Math.PI / 180), intro = document.body.dataset.space === 'accueil';
    for (const m of list) {
      const lay = m.kind === 'dep' ? 'deps' : m.kind === 'ville' ? 'villes' : m.kind === 'sommet' ? 'sommets' : 'stations';
      let show = S.layers[lay];
      if (show && far < Infinity) { const g = m.f.geometry.coordinates; show = Math.hypot((g[0] - c.lng) * kx, (g[1] - c.lat) * 111320) < far; }
      if (show && m.kind === 'sommet' && z < 8.6) show = m.f.properties.alt_mnt > 3800;
      if (show && intro && (m.kind === 'station' || (m.kind === 'ville' && m.f.properties.role !== 'préfecture'))) show = false; // accueil épuré
      if (show && m.kind === 'ville' && z < 8.2 && m.f.properties.role !== 'préfecture') show = false;
      if (show && m.kind === 'dep' && z > 10.5) show = false;
      m.show = show;
      if (m.kind === 'station') m.el.firstChild.classList.toggle('sel', S.station === m.f.properties.nom);
    }
    // v5 : étiquettes qui se chevauchent : on garde la plus importante (préfectures, départements, grands sommets, le reste)
    if (!list._ord) list._ord = list.filter(m => m.kind !== 'station').sort((a, b) => prio(a) - prio(b));
    const boxes = [];
    for (const m of list._ord) {
      if (!m.show) continue;
      const g = m.f.geometry.coordinates, q = mp.project([g[0], g[1]]), w = (m.f.properties.nom || '').length * 6.4 + 16, h = 18;
      const bx = [q.x - w / 2, q.y - h / 2, q.x + w / 2, q.y + h / 2];
      if (boxes.some(o => bx[0] < o[2] && bx[2] > o[0] && bx[1] < o[3] && bx[3] > o[1])) m.show = false; else boxes.push(bx);
    }
    for (const m of list) m.el.classList.toggle('off', !m.show);
  };
  const prio = m => m.kind === 'ville' && m.f.properties.role === 'préfecture' ? 0 : m.kind === 'dep' ? 1 : m.kind === 'sommet' && m.f.properties.alt_mnt > 3800 ? 2 : m.kind === 'ville' ? 3 : 4;
  U.markTip = (e, m) => {
    const p = m.f.properties;
    if (m.kind === 'station') A.tip(e, `<b>${A.esc(p.nom)}</b> · ${A.esc(A.byCode[p.dep].nom)}<br>Station ${A.nf(p.alt_station)} m · domaine ${A.nf(p.alt_min)}-${A.nf(p.alt_max)} m<br><span class="m">Station de ${p.classe} altitude · clic pour l'exposition climatique</span>`);
    else if (m.kind === 'sommet') A.tip(e, `<b>${A.esc(p.nom)}</b><br>${A.nf(p.alt_mnt)} m <span class="m">(point le plus haut du MNT GLO-90, maille 90 m ; l'altitude officielle peut différer)</span>`);
    else if (m.kind === 'ville') A.tip(e, `<b>${A.esc(p.nom)}</b> · ${A.esc(p.role)}<br>${A.nf(p.alt_mnt)} m <span class="m">(MNT au point représentatif de la commune)</span>`);
  };
  U.markClick = m => {
    const p = m.f.properties;
    if (m.kind === 'station') { A.set({ station: p.nom, dep: p.dep, alt: Math.round(p.alt_station / 100) * 100 }, 'station'); U.view.flyTo({ x: m.x, y: m.y, d: 560, tilt: .72 }, 1800); }
    else { const d = p.dep || p.code; if (d && A.byCode[d]) A.set({ dep: d }, 'pick'); U.view.flyTo({ x: m.x, y: m.y, d: m.kind === 'dep' ? 620 : 300 }, 1800); }
  };

  /* ---------- légende ---------- */
  U.legend = () => {
    const cmp = A.S.mode === 'comparer' && A.S.cmp, LS = cmp ? { ...A.S, ...A.S.cmp.A } : A.S;
    const sc = A.scale(LS.var, LS.rep), v = A.VARS[LS.var], ti = LS.ti, fut = ti > A.NY;
    const ref = LS.rep === 'abs' ? '' : ` par rapport à la ${A.refLabel(ti)}`;
    const quoi = `${A.tLabel(ti)}${fut ? ' · ' + A.SCN[LS.scn] : ''}${fut && A.S.expert && LS.stat !== 'moy' ? ' · ' + A.STAT[LS.stat] : ''}`;
    const iso = A.S.layers.seuil ? `<span><i class="lgl w"></i>${LS.seuil} jours, ${fut ? 'période choisie' : A.esc(A.tLabel(ti))}</span>${fut ? `<span><i class="lgl b"></i>${LS.seuil} jours en 1986-2005</span>` : ''}` : '';
    $('legend').innerHTML = `<p class="lq">${A.esc(quoi)}</p><b>${A.esc(sc.t)}${A.esc(ref)}</b><div class="bar" style="background:${A.grad(sc)}"></div><div class="ends"><span>${A.sg(sc.d[0]) === '–' ? '' : (LS.rep === 'abs' ? A.nf(sc.d[0]) : A.sg(sc.d[0]))}</span>${sc.mid != null ? `<span>${A.nf(sc.mid)}</span>` : ''}<span>${LS.rep === 'abs' ? A.nf(sc.d[1]) : A.sg(sc.d[1])} ${A.esc(sc.u)}</span></div>
      ${LS.var === 'neige' && LS.rep === 'abs' ? `<p class="lq m">${A.esc(A.cmTxt(sc.d[1]))} pour ${A.nf(sc.d[1])} mm</p>` : ''}
      <div class="lg2">${iso}<span><i style="background:#f08a4b;border-radius:2px;transform:rotate(45deg)"></i>Station basse</span><span><i style="background:#e8c26a;border-radius:2px;transform:rotate(45deg)"></i>moyenne</span><span><i style="background:#8ec5ea;border-radius:2px;transform:rotate(45deg)"></i>haute</span></div>
      <details class="warn"><summary>Comment lire cette carte</summary>${cmp ? 'Échelle du côté gauche ; elle vaut aussi à droite si la variable et la représentation sont les mêmes. ' : ''}${A.esc(A.tSub(ti))}. Chaque point du relief reçoit la valeur de sa ${A.gl('tranche', 'tranche de 100 m')} dans son département : ce n'est ni une mesure locale ni une image de la neige à une date. Le relief affiché (modèles nationaux 1 à 10 m) est plus fin que les données climatiques.</details>`;
  };
  // v5 : anime la remontée du seuil des 100 jours, de 1986-2005 à 2081-2100, dans le scénario choisi
  U.animSeuil = () => {
    U.stop(); clearTimeout(U._as);
    const L = { ...A.S.layers, seuil: true, data: true };
    A.set({ var: 'jours', rep: 'abs', seuil: 100, ti: A.NY, layers: L }, 'anim');
    let t = A.NY; U.toast(`Seuil des 100 jours : 1986-2005, puis ${A.PER.join(', ')} (${A.SCN[A.S.scn]}).`);
    const step = () => { if (t >= A.NY + 3) return; t++; A.set({ ti: t }, 'anim'); U._as = setTimeout(step, 2200); };
    U._as = setTimeout(step, 2200);
  };

  /* ---------- panneau d'analyse ---------- */
  U.info = () => {
    const d = A.byCode[S.dep], i = A.ai(S.dep, S.alt), ti = S.ti, isY = ti < A.NY;
    $('iTitle').textContent = d.nom + (S.station ? ' · ' + S.station : '');
    $('iCtx').textContent = `${A.nf(S.alt)} m · ${A.tLabel(ti)}${ti > A.NY ? ' · ' + A.SCN[S.scn] : ''} · comparé à la ${A.refLabel(ti)}`;
    $('sAlt').min = d.alts[0]; $('sAlt').max = d.alts[d.alts.length - 1]; $('sAlt').value = S.alt; $('altV').textContent = A.nf(S.alt) + ' m';
    const k = [];
    if (i < 0) { $('iKpis').innerHTML = `<div class="k" style="grid-column:1/-1"><div class="t">Pas de tranche ${A.nf(S.alt)} m pour ${A.esc(d.nom)} (tranches ${A.nf(d.alts[0])} à ${A.nf(d.alts[d.alts.length - 1])} m).</div></div>`; }
    else {
      const j = A.raw(S.dep, 'jours', ti, i), jr = A.ref(S.dep, 'jours', ti, i), t = A.raw(S.dep, 'temp', ti, i), tr = A.ref(S.dep, 'temp', ti, i), n = A.raw(S.dep, 'neige', ti, i), nr = A.ref(S.dep, 'neige', ti, i);
      const same = ti === A.NY;
      const pct = jr > 0 ? (j - jr) / jr * 100 : null;
      k.push(`<div class="k"><div class="t">Jours de neige au sol</div><div class="n">${A.nf(j)} j</div><div class="t">${same ? 'fin du XXᵉ siècle (modèles)' : `${A.sg(j - jr)} j${pct != null ? ` · ${A.sg(pct)} %` : ''} <span class="m">(réf. ${A.nf(jr)} j)</span>`}</div>${jr != null && jr < 10 && !same ? '<div class="w">référence < 10 j : % peu fiable</div>' : ''}</div>`);
      k.push(`<div class="k"><div class="t">Température hivernale</div><div class="n">${A.nf(t, 1)} °C</div><div class="t">${same ? 'fin du XXᵉ siècle (modèles)' : `${A.sg(t - tr, 1)} °C de réchauffement`}</div></div>`);
      k.push(`<div class="k"><div class="t">Neige tombée (nov.-avril)</div><div class="n">${A.nf(n)} <small style="font-size:12px">mm d'eau</small></div><div class="t">${same ? A.esc(A.cmTxt(n)) : `${A.sg(n - nr)} mm · ${A.sg(nr ? (n - nr) / nr * 100 : null)} %`}</div></div>`);
      const r0 = isY ? A.seuilProfil(d.alts, A.refU[S.dep].jours, S.seuil) : A.seuilAt(S.dep, S.seuil, A.NY), r1 = A.seuilAt(S.dep, S.seuil, ti);
      k.push(`<div class="k"><div class="t">Altitude des ${S.seuil} jours</div><div class="n">${A.esc(A.seuilTxt(r1))}</div><div class="t">${same ? A.esc(A.seuilNote(r1)) : `réf. ${A.esc(A.seuilTxt(r0))}${r0.alt != null && r1.alt != null ? ` · ${A.sg(r1.alt - r0.alt)} m` : ''}`}</div></div>`);
      $('iKpis').innerHTML = k.join('');
    }
    // profil
    const pv = S.pvar, unit = A.VARS[pv].unite, cur = d.alts.map((a, ii) => A.raw(S.dep, pv, ti, ii)), series = [];
    if (isY) { series.push({ n: 'Moyenne UERRA 1961-1990', v: A.refU[S.dep][pv], c: 'var(--mute)', dash: 1 }); series.push({ n: 'Saison ' + A.YEARS[ti], v: cur, c: '#8ec5ea', w: 2.4 }); }
    else {
      const H0 = A.C.futur[S.dep]['HIST|1986-2005'][pv]; series.push({ n: '1986-2005 (modèles)', v: H0.moy, c: 'var(--mute)', dash: 1 });
      if (ti > A.NY) { const F = A.C.futur[S.dep][A.key(ti)][pv]; series.push({ n: `${S.scn} ${A.tLabel(ti)}`, v: F.moy, band: S.expert ? [F.q10, F.q90] : null, c: S.scn === 'RCP8.5' ? '#f08a4b' : '#e8c26a', w: 2.4 }); }
      else series[0] = { n: '1986-2005 (modèles)', v: H0.moy, band: [H0.q10, H0.q90], c: '#8ec5ea', w: 2.4 };
    }
    C.profile($('fProf'), { alts: d.alts, series, sel: S.alt, d: pv === 'temp' ? 1 : 0, unit, zero: pv !== 'temp', vline: pv === 'jours' ? S.seuil : pv === 'temp' ? 0 : null, vlab: pv === 'jours' ? S.seuil + ' j' : '0 °C', onPick: a => A.set({ alt: a }, 'profile'), anim: true });
    $('profSrc').textContent = `${A.VARS[pv].nom} (${unit}). Pointillés : ${isY ? 'moyenne 1961-1990 (réanalyse) ; trait plein : ' + A.tLabel(ti) : '1986-2005'}${ti > A.NY ? ` ; trait plein : ${A.tLabel(ti)}, ${A.SCN[S.scn]}` : ''}. Source : C3S, sis-tourism-snow-indicators${isY ? ', réanalyse UERRA' : S.expert ? ', moyenne d\'ensemble et Q10-Q90' : ', moyenne des simulations'}.`;
    // trajectoire
    if (i >= 0) {
      const tv = S.var, past = A.C.passe[S.dep][tv][i], roll = past.map((_, y) => { if (y < 4 || y > past.length - 6) return null; let s = 0; for (let q = y - 4; q <= y + 5; q++) s += past[q]; return s / 10; });
      const groups = ['RCP4.5', 'RCP8.5'].map(sc => ({ n: A.SCN[sc], c: sc === 'RCP8.5' ? '#f08a4b' : '#e8c26a', pts: [{ x: 1995, k: 'HIST|1986-2005', lab: '1986-2005 (modèles)' }, ...A.PER.map((p, q) => ({ x: [2030, 2050, 2090][q], k: sc + '|' + p, lab: sc + ' ' + p }))].map(p => { const F = A.C.futur[S.dep][p.k][tv]; return { ...p, v: F.moy[i], lo: S.expert ? F.q10[i] : F.moy[i], hi: S.expert ? F.q90[i] : F.moy[i], sel: ti > A.NY && p.k === A.key(ti) }; }) }));
      C.traj($('fTraj'), { years: A.YEARS, past, roll, groups, d: tv === 'temp' ? 1 : 0, unit: A.VARS[tv].unite, zero: tv !== 'temp', markYear: isY ? A.YEARS[ti] : null, anim: true,
        onPick: x => { if (x < 2016) A.set({ ti: Math.max(0, Math.min(A.NY - 1, Math.round(x) - A.YEARS[0])) }, 'traj'); else A.set({ ti: x < 2012 ? A.NY : x < 2040 ? A.NY + 1 : x < 2070 ? A.NY + 2 : A.NY + 3 }, 'traj'); } });
      $('trajSrc').textContent = `${A.VARS[tv].nom} à ${A.nf(S.alt)} m. Gris : passé reconstitué (réanalyse UERRA) saison par saison et moyenne sur 10 saisons. Points : moyennes sur 20 ans des simulations (jaune : émissions modérées, orange : fortes émissions)${S.expert ? ', barres Q10-Q90' : ''}. Les deux sources ne se raccordent pas directement.`;
    }
    U.stationBlock();
  };
  U.stationBlock = () => {
    const el = $('iStation'); if (!S.station) { el.innerHTML = ''; return; }
    const f = A.G.stations.features.find(x => x.properties.nom === S.station); if (!f) { el.innerHTML = ''; return; }
    const p = f.properties, d = A.byCode[p.dep], rows = [['Station', p.alt_station], ['Haut du domaine', p.alt_max]].map(([lab, alt]) => {
      const a = Math.min(d.alts[d.alts.length - 1], Math.max(d.alts[0], Math.round(alt / 100) * 100)), i = A.ai(p.dep, a);
      const cells = [A.C.futur[p.dep]['HIST|1986-2005'].jours.moy[i], ...['RCP4.5', 'RCP8.5'].flatMap(sc => A.PER.map(per => A.C.futur[p.dep][sc + '|' + per].jours.moy[i]))];
      return `<tr><td>${lab}<br><small>${A.nf(alt)} m → tranche ${A.nf(a)} m${a !== Math.round(alt / 100) * 100 ? ' (plafonnée)' : ''}</small></td>${cells.map(c => `<td>${A.nf(c)}</td>`).join('')}</tr>`;
    }).join('');
    el.innerHTML = `<div class="fig-h"><h3>Exposition climatique · ${A.esc(p.nom)}</h3><button class="copy" id="stAdd">${S.cmpStations.includes(p.nom) ? 'Dans la comparaison' : 'Comparer'}</button></div>
      <p class="src">Domaine ${A.nf(p.alt_min)}-${A.nf(p.alt_max)} m (alti-mag.com). Jours ≥ 30 cm de neige naturelle de la tranche départementale correspondante : réf. 1986-2005, puis RCP4.5 et RCP8.5 en 2030, 2050, 2090.</p>
      <div class="scroll"><table><thead><tr><th></th><th>Réf.</th><th>4.5 2030</th><th>2050</th><th>2090</th><th>8.5 2030</th><th>2050</th><th>2090</th></tr></thead><tbody>${rows}</tbody></table></div>
      <p class="src">Exposition potentielle déduite de valeurs agrégées par département et tranche d'altitude. Ce n'est pas une mesure locale ni un indicateur de viabilité économique ; la neige de culture n'est pas prise en compte.</p>`;
    $('stAdd').onclick = () => { if (!S.cmpStations.includes(p.nom)) { S.cmpStations.push(p.nom); if (S.cmpStations.length > 4) S.cmpStations.shift(); } U.stationBlock(); U.toast(`${p.nom} ajoutée à la comparaison des stations (Analyses › Territoires).`); };
  };

  /* ---------- frise ---------- */
  const pos = ti => ti < A.NY ? ti / (A.NY - 1) * 68 : 76 + (ti - A.NY) * 7.6;
  U.buildTimeline = () => {
    const t = $('ticks'); let h = '';
    [1961, 1970, 1980, 1990, 2000, 2014].forEach(y => h += `<span style="left:${pos(y - A.YEARS[0])}%">${y}</span>`);
    for (let k = 0; k < 4; k++) h += `<i style="left:${pos(A.NY + k)}%"></i><span style="left:${pos(A.NY + k)}%">${k === 0 ? 'Réf.' : A.PL[k - 1]}</span>`;
    t.innerHTML = h;
    const tl = $('tl'), from = e => { const r = tl.getBoundingClientRect(), f = (e.clientX - r.left) / r.width * 100; if (f < 71) return Math.max(0, Math.min(A.NY - 1, Math.round(f / 68 * (A.NY - 1)))); return A.NY + Math.max(0, Math.min(3, Math.round((f - 76) / 7.6))); };
    let drag = false;
    tl.onpointerdown = e => { drag = true; tl.setPointerCapture(e.pointerId); U.stop(); A.set({ ti: from(e) }, 'time'); };
    tl.onpointermove = e => { if (drag) { const t2 = from(e); if (t2 !== S.ti) A.set({ ti: t2 }, 'time'); } };
    tl.onpointerup = () => drag = false;
    tl.onkeydown = e => { const k = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (k) { e.preventDefault(); U.stop(); A.set({ ti: Math.max(0, Math.min(A.NT() - 1, S.ti + k)) }, 'time'); } };
    $('play').onclick = () => U.timer ? U.stop() : U.play();
  };
  U.timeUI = () => { $('th').style.left = pos(S.ti) + '%'; $('tLab').textContent = A.tLabel(S.ti); $('tSub').textContent = A.tSub(S.ti); $('tl').setAttribute('aria-valuenow', S.ti); $('tl').setAttribute('aria-valuetext', A.tLabel(S.ti)); };
  U.play = () => { if (S.ti >= A.NT() - 1) A.set({ ti: 0 }, 'time'); $('playI').setAttribute('d', 'M3 2h4v12H3zM9 2h4v12H9z'); const step = () => { if (S.ti >= A.NT() - 1) return U.stop(); A.set({ ti: S.ti + 1 }, 'play'); U.timer = setTimeout(step, (S.ti >= A.NY ? 1700 : 260) / +$('speed').value); }; U.timer = setTimeout(step, 300); };
  U.stop = () => { clearTimeout(U.timer); U.timer = null; $('playI').setAttribute('d', 'M4 2l10 6-10 6z'); };

  /* ---------- recherche ---------- */
  U.buildSearch = () => {
    const items = [...A.DEPS.map(d => ({ n: d.nom, t: 'département ' + d.code, k: 'dep', d })), ...A.G.villes.features.map(f => ({ n: f.properties.nom, t: f.properties.role, k: 'ville', f })),
      ...A.G.stations.features.map(f => ({ n: f.properties.nom, t: 'station · ' + f.properties.alt_station + ' m', k: 'station', f })), ...A.G.sommets.features.map(f => ({ n: f.properties.nom, t: 'sommet · ' + f.properties.alt_mnt + ' m', k: 'sommet', f }))];
    const q = $('q'), ul = $('qres'); let res = [], sel = 0;
    const norm = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    const go = it => { ul.hidden = true; q.value = it.n; if (it.k === 'dep') { A.set({ dep: it.d.code }, 'search'); const m = marks.find(x => x.kind === 'dep' && x.f.properties.code === it.d.code); if (m) U.view.flyTo({ x: m.x, y: m.y, d: 640, tilt: .6 }, 2000); } else { const m = marks.find(x => x.f === it.f); if (m) U.markClick(m); } };
    const show = () => { ul.innerHTML = res.map((r, i) => `<li role="option" aria-selected="${i === sel}" data-i="${i}"><span>${A.esc(r.n)}</span><small>${A.esc(r.t)}</small></li>`).join(''); ul.hidden = !res.length; };
    q.oninput = () => { const s = norm(q.value.trim()); res = s ? items.filter(it => norm(it.n).includes(s)).slice(0, 8) : []; sel = 0; show(); };
    q.onkeydown = e => { if (e.key === 'ArrowDown') { sel = Math.min(res.length - 1, sel + 1); show(); e.preventDefault(); } else if (e.key === 'ArrowUp') { sel = Math.max(0, sel - 1); show(); e.preventDefault(); } else if (e.key === 'Enter' && res[sel]) go(res[sel]); else if (e.key === 'Escape') ul.hidden = true; };
    ul.onclick = e => { const li = e.target.closest('li'); if (li) go(res[+li.dataset.i]); };
    document.addEventListener('click', e => { if (!e.target.closest('.search')) ul.hidden = true; });
  };

  /* ---------- survol et sélection sur le relief ---------- */
  // lecture au point visé : altitude du MNT GLO-30 (tuile la plus fine chargée) et département
  U.hover = e => {
    if (e.target.closest && e.target.closest('.mk')) return;
    const q = U.view.pickClient(e.clientX, e.clientY);
    if (!q || q.h == null) return A.untip();
    const R = q.r, hm = q.h;
    if (R < 1 || R > 6) { A.tip(e, `<b>${R === 8 ? 'Lac ou cours d\'eau' : R === 7 ? 'Hors zone d\'étude' : 'Mer'}</b>${R ? `<br>${A.nf(hm)} m <span class="m">(MNT GLO-30)</span>` : ''}`); return; }
    const d = A.DEPS[R - 1], band = q.band, i = A.ai(d.code, band), st = U.cmpSide ? U.cmpSide(e) : S;
    const v = i < 0 ? null : A.val(d.code, st.var, st.ti, i, st.rep, st.scn, st.stat), raw = i < 0 ? null : A.raw(d.code, st.var, st.ti, i, st.scn, st.stat), u = A.VARS[st.var].u;
    A.tip(e, `<b>${A.esc(d.nom)}</b> · ${A.nf(hm)} m <span class="m">(MNT GLO-30)</span><br>` + (i < 0 ? `<span class="m">Tranche ${A.nf(band)} m absente du jeu de données</span>` :
      `${A.esc(A.VARS[st.var].nom)} : <b>${A.nf(raw, A.VARS[st.var].d)} ${A.esc(u)}</b>${st.rep !== 'abs' ? ` · écart ${st.rep === 'pct' ? A.sg(v) + ' %' : A.sg(v, A.VARS[st.var].d) + ' ' + u}` : ''}<br><span class="m">Valeur de la tranche ${A.nf(band)} m du département, ${A.esc(A.tLabel(st.ti))}${st.ti > A.NY ? ' ' + st.scn : ''}. Spatialisation indicative.</span>`));
  };
  U.click = e => {
    if (U.cutMode) return U.cutClick(e);
    const q = U.view.pickClient(e.clientX, e.clientY);
    if (!q || q.h == null || q.r < 1 || q.r > 6) return false;
    const d = A.DEPS[q.r - 1], alt = Math.max(d.alts[0], Math.min(d.alts[d.alts.length - 1], q.band));
    A.set({ dep: d.code, alt, station: null }, 'pick'); return true;
  };

  /* ---------- coupe topographique ---------- */
  U.cutMode = false; let cutA = null;
  U.cutClick = e => {
    const q = U.view.pickClient(e.clientX, e.clientY); if (!q) return;
    const pt = q.px;
    if (!cutA) { cutA = pt; U.toast('Cliquez le point d\'arrivée de la coupe.'); return; }
    S.cut = { a: cutA, b: pt }; cutA = null; U.cutMode = false; $('bCut').classList.remove('on'); U.toast(''); A.set({ cut: S.cut }, 'cut');
  };
  let cutWait = null, cutReady = null;
  U.drawCut = () => {
    const el = $('cut'); if (!S.cut) { el.hidden = true; return; } el.hidden = false;
    const { a, b } = S.cut, N = 360, pts = [];
    const km = (p, q) => { const l1 = M.toLL(p[0], p[1]), l2 = M.toLL(q[0], q[1]), R = 6371, dl = (l2[1] - l1[1]) * Math.PI / 180, dn = (l2[0] - l1[0]) * Math.PI / 180, x = Math.sin(dl / 2) ** 2 + Math.cos(l1[1] * Math.PI / 180) * Math.cos(l2[1] * Math.PI / 180) * Math.sin(dn / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); };
    const L = km(a, b), sc = A.scale(S.var, S.rep);
    const lls = []; for (let k = 0; k <= N; k++) lls.push(M.toLL(a[0] + (b[0] - a[0]) * k / N, a[1] + (b[1] - a[1]) * k / N));
    const key = JSON.stringify(S.cut);
    if (cutReady !== key) { if (cutWait !== key) { cutWait = key; M.ensure(lls).then(() => { cutReady = key; if (S.cut && JSON.stringify(S.cut) === key) U.drawCut(); }); } if (!M.sample(lls[0][0], lls[0][1])) return; }
    for (let k = 0; k <= N; k++) { const s0 = M.sample(lls[k][0], lls[k][1]) || { h: 0, r: 0, band: 0 }, R = s0.r, d = R >= 1 && R <= 6 ? A.DEPS[R - 1] : null, band = s0.band, i = d ? A.ai(d.code, band) : -1; pts.push({ km: L * k / N, h: s0.h, d, v: i < 0 ? null : A.val(d.code, S.var, S.ti, i), j: i < 0 ? null : A.raw(d.code, 'jours', S.ti, i), jr: i < 0 ? null : A.ref(d.code, 'jours', S.ti, i), band }); }
    if (!pts.some(p => p.h > 0)) { el.hidden = true; return; }
    const deps = [...new Set(pts.filter(p => p.d).map(p => p.d.code))];
    $('cutCtx').textContent = `${A.nf(L, 1)} km · ${A.VARS[S.var].nom} (${A.tLabel(S.ti)}${S.ti > A.NY ? ' ' + S.scn : ''}) drapée sur le profil du MNT · lignes : altitude des ${S.seuil} jours par département`;
    C.mount($('fCut'), (svg, W, H) => {
      const m = { l: 50, r: 12, t: 8, b: 22 }, hmax = Math.max(...pts.map(p => p.h)), ny = C.nice(0, hmax, 4);
      const X = v => m.l + v / L * (W - m.l - m.r), Y = v => H - m.b - v / ny.b * (H - m.t - m.b);
      let g = ''; ny.t.forEach(v => g += `<line class="gr" x1="${m.l}" x2="${W - m.r}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${m.l - 6}" y="${Y(v) + 4}" text-anchor="end">${A.nf(v)} m</text>`);
      C.nice(0, L, 6).t.forEach(v => { if (v <= L) g += `<text x="${X(v)}" y="${H - 6}" text-anchor="middle">${A.nf(v)} km</text>`; });
      const bw = (W - m.l - m.r) / N + .6;
      pts.forEach(p => g += `<rect x="${X(p.km) - bw / 2}" y="${Y(p.h)}" width="${bw}" height="${Math.max(0, H - m.b - Y(p.h))}" fill="${p.v == null ? 'rgba(255,255,255,.08)' : A.col(sc, p.v)}"/>`);
      g += `<path d="${C.pathOf(pts.map(p => [X(p.km), Y(p.h)]))}" fill="none" stroke="#fff" stroke-width="1.4"/>`;
      deps.forEach(c => { const xs = pts.filter(p => p.d && p.d.code === c).map(p => p.km), x0 = Math.min(...xs), x1 = Math.max(...xs);
        const r0 = S.ti < A.NY ? A.seuilProfil(A.byCode[c].alts, A.refU[c].jours, S.seuil) : A.seuilAt(c, S.seuil, A.NY), r1 = A.seuilAt(c, S.seuil, S.ti);
        if (r0.alt != null) g += `<line x1="${X(x0)}" x2="${X(x1)}" y1="${Y(r0.alt)}" y2="${Y(r0.alt)}" stroke="#8ec5ea" stroke-width="1.6" stroke-dasharray="5 3"/>`;
        if (r1.alt != null && S.ti !== A.NY) g += `<line x1="${X(x0)}" x2="${X(x1)}" y1="${Y(r1.alt)}" y2="${Y(r1.alt)}" stroke="#f08a4b" stroke-width="2"/>`;
        g += `<text x="${X((x0 + x1) / 2)}" y="${m.t + 12}" text-anchor="middle" class="lbl">${A.esc(A.byCode[c].nom)}</text>`; });
      g += `<rect class="hit" x="${m.l}" y="${m.t}" width="${W - m.l - m.r}" height="${H - m.t - m.b}" fill="transparent"/>`;
      svg.innerHTML = g;
      svg.querySelector('.hit').onmousemove = e => { const r = svg.getBoundingClientRect(), k = Math.max(0, Math.min(N, Math.round((e.clientX - r.left - m.l) / (W - m.l - m.r) * N))), p = pts[k];
        A.tip(e, `<b>${A.nf(p.km, 1)} km · ${A.nf(p.h)} m</b><br>${p.d ? A.esc(p.d.nom) + ` · tranche ${A.nf(p.band)} m` : 'hors zone d\'étude'}${p.j != null ? `<br>Jours ≥ 30 cm : ${A.nf(p.j)} (réf. ${A.nf(p.jr)})` : ''}${p.v != null && S.var !== 'jours' ? `<br>${A.esc(A.VARS[S.var].nom)} : ${A.nf(p.v, A.VARS[S.var].d)}` : ''}`); };
      svg.querySelector('.hit').onmouseleave = A.untip;
    });
  };
  U.toast = t => { const el = $('toast'); el.textContent = t; el.hidden = !t; clearTimeout(U._tt); if (t) U._tt = setTimeout(() => el.hidden = true, 4500); };

  /* ---------- v5 : glossaire au survol (abbr.gl) ---------- */
  const glTip = e => { const g = e.target.closest && e.target.closest('abbr.gl'); if (!g) return; const t = A.GL[g.dataset.g]; if (t) A.tip(e, `<b>${A.esc(t[0])}</b><br>${A.esc(t[1])}`); };
  document.addEventListener('mouseover', glTip); document.addEventListener('focusin', e => { if (e.target.matches && e.target.matches('abbr.gl')) { const r = e.target.getBoundingClientRect(); glTip({ target: e.target, clientX: r.left, clientY: r.bottom, pageX: r.left, pageY: r.bottom }); } });
  document.addEventListener('mouseout', e => { if (e.target.closest && e.target.closest('abbr.gl')) A.untip(); });
  document.addEventListener('focusout', e => { if (e.target.matches && e.target.matches('abbr.gl')) A.untip(); });
  document.addEventListener('click', e => { const g = e.target.closest && e.target.closest('abbr.gl'); if (g && matchMedia('(hover: none)').matches) glTip(e); });

  /* ---------- v5 : fiche imprimable d'un département (Imprimer > Enregistrer en PDF) ---------- */
  U.fiche = () => {
    const c = S.dep, d = A.byCode[c], P = E.place({ type: 'dep', code: c }), HK = E.HK, K = s => s + '|2081-2100';
    const alts = [1200, 1500, 1800, 2100, 2400].filter(a => d.alts.includes(a));
    const row = (v, a) => `<tr><td>${A.nf(a)} m</td><td>${E.fmtT(v, E.at(c, v, HK, a))}</td>${E.SC.map(sc => `<td>${E.fmtT(v, E.at(c, v, K(sc), a))}</td>`).join('')}</tr>`;
    const tab = (v, t) => `<h3>${t}</h3><table><tr><th>Altitude</th><th>1986-2005</th><th>2081-2100, émissions modérées</th><th>2081-2100, fortes émissions</th></tr>${alts.map(a => row(v, a)).join('')}</table>`;
    const se = k => { const r = E.seuil(P, 100, k); return r.alt != null ? A.nf(E.R.alt(r.alt)) + ' m' + (r.croisements > 1 ? ' (profil irrégulier)' : '') : 'non atteint'; };
    const su = k => A.I.surfaces[c].par_seuil[100][k];
    const st = A.G.stations.features.map(f => f.properties).filter(p => p.dep === c).sort((a, b) => a.alt_station - b.alt_station);
    const stRow = p => { const a = E.bandOf(c, p.alt_station).alt; return `<tr><td>${A.esc(p.nom)}</td><td>${A.nf(p.alt_station)} m</td><td>${E.fmtT('jours', E.at(c, 'jours', HK, a))}</td>${E.SC.map(sc => `<td>${E.fmtT('jours', E.at(c, 'jours', K(sc), a))}</td>`).join('')}</tr>`; };
    $('fiche').innerHTML = `<header><b>Alpes 2100</b> · fiche départementale · ${new Date().toLocaleDateString('fr-FR')}</header>
      <h1>${A.esc(d.nom)} (${c})</h1><p class="m">Alpes du ${d.alpes} · tranches de ${A.nf(d.alts[0])} à ${A.nf(d.alts[d.alts.length - 1])} m · ${A.nf(A.I.surfaces[c].total_km2)} km²</p>
      <div class="fk"><div><span>Altitude où la neige tient 100 jours</span><b>${se(HK)}</b> en 1986-2005<br>${se(K('RCP4.5'))} (modérées) · ${se(K('RCP8.5'))} (fortes) en 2081-2100</div>
      <div><span>Surface où la neige tient 100 jours</span><b>${A.nf(E.R.km(su(HK).km2))} km²</b> en 1986-2005<br>${A.nf(E.R.km(su(K('RCP4.5')).km2))} km² (modérées) · ${A.nf(E.R.km(su(K('RCP8.5')).km2))} km² (fortes) en 2081-2100</div></div>
      ${tab('jours', 'Jours de neige au sol (au moins 30 cm de neige naturelle)')}${tab('neige', 'Neige tombée de novembre à avril (mm d\'eau)')}${tab('temp', 'Température moyenne de novembre à avril')}
      ${st.length ? `<h3>Stations du département (valeur de la tranche de leur altitude)</h3><table><tr><th>Station</th><th>Altitude</th><th>1986-2005</th><th>2081-2100, modérées</th><th>2081-2100, fortes</th></tr>${st.map(stRow).join('')}</table>` : ''}
      <p class="src">Valeurs départementales par tranche de 100 m, moyennes sur 20 ans d'un ensemble de modèles (EURO-CORDEX ajustés ADAMONT, modèle de neige Crocus). 1986-2005 est la fin du XXᵉ siècle, pas le climat actuel. Neige naturelle seulement. 1 mm d'eau ≈ 0,8 à 1,4 cm de neige fraîche. Source : Copernicus Climate Change Service, jeu sis-tourism-snow-indicators. Atlas : ${A.esc(location.origin + location.pathname)}</p>`;
    $('fiche').hidden = false; document.body.classList.add('printing');
    const done = () => { document.body.classList.remove('printing'); $('fiche').hidden = true; removeEventListener('afterprint', done); };
    addEventListener('afterprint', done); setTimeout(() => { window.print(); setTimeout(() => { if (!matchMedia('print').matches) done(); }, 500); }, 60);
  };
  return U;
})();
