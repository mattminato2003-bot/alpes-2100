/* Alpes 2100 v5 : récit en cinq étapes (et mode soutenance) ; chaque chapitre pilote la caméra, la variable, la période et les couches */
window.ST = (function () {
  const ST = {}, A = window.A, C = window.C, $ = id => document.getElementById(id);
  const HK = 'HIST|1986-2005', FK = 'RCP8.5|2081-2100', F45 = 'RCP4.5|2081-2100';
  let chaps = [], cur = -1, io = null, figs = {};
  const cam = (lon, lat, d, yaw, tilt) => { // cadre le sujet dans la partie de l'écran que le panneau du récit ne couvre pas
    const p = M.toPx(lon, lat), panel = innerWidth > 900 ? (innerWidth <= 1440 ? 400 : 440) + 58 : 0, off = d * Math.cos(tilt) * Math.tan(.5) * (panel / 2) / (innerWidth / 2);
    return { x: p[0] - Math.cos(yaw) * off, y: p[1] - Math.sin(yaw) * off, d, yaw, tilt }; };
  const nf = A.nf, sg = A.sg;
  const idx = (c, a) => A.byCode[c].alts.indexOf(a);
  const fut = (c, k, v, a, st = 'moy') => A.C.futur[c][k][v][st][idx(c, a)];
  const nomC = c => A.byCode[c].nom;
  const surf = (c, T, k) => A.I.surfaces[c].par_seuil[T][k];

  function regionLoss(grp) { // perte de surface ≥ 100 j (km²) pour un groupe de départements
    const codes = A.DEPS.filter(d => grp === 'Alpes' || d.alpes === grp).map(d => d.code);
    let h = 0, f = 0, tot = 0; codes.forEach(c => { h += surf(c, 100, HK).km2; f += surf(c, 100, FK).km2; tot += A.I.surfaces[c].total_km2; });
    return { h, f, tot, codes };
  }
  function build() {
    const D = A.DEPS, tot = D.reduce((s, d) => s + A.I.surfaces[d.code].total_km2, 0);
    const h73 = A.I.histo['73'].jours[idx('73', 1800)], ht = A.I.histo['73'].temp[idx('73', 1800)];
    const s0 = A.I.seuils['73'][100][HK], s1 = A.I.seuils['73'][100][FK], s45 = A.I.seuils['73'][100][F45];
    const g73 = A.I.gradient['73'][HK].degC_par_100m;
    const N = regionLoss('Nord'), Su = regionLoss('Sud'), Al = regionLoss('Alpes');
    const sens = A.I.sensibilite, sk = Object.keys(sens);
    const st = A.G.stations.features.map(f => f.properties);
    const nbCl = k => st.filter(p => p.classe === k).length;
    const expo = T => st.filter(p => { const a = Math.round(p.alt_station / 100) * 100, i = idx(p.dep, a); if (i < 0) return false; const h = A.C.futur[p.dep][HK].jours.moy[i], f = A.C.futur[p.dep][FK].jours.moy[i]; return h >= T && f < T; }).length;
    const stIn = st.filter(p => idx(p.dep, Math.round(p.alt_station / 100) * 100) >= 0).length;
    const jN = (c, k) => fut(c, k, 'jours', 1800);
    const vers = r => r && r.alt != null && r.statut !== 'non_atteint' ? `${nf(E.R.alt(r.alt))} m` : 'hors d\'atteinte';
    const R = A.I.regional, ri = R.alts.indexOf(1800), rg = (g, k) => R[g][k].jours[ri];
    chaps = [
      { no: '1', t: 'Un territoire en hauteur', cam: cam(6.35, 44.95, 1250, -0.2, 0.62), set: { var: 'jours', rep: 'abs', ti: A.NY, dep: '73', alt: 1800, seuil: 100 },
        html: `<p class="lede">La neige des Alpes dépend d'abord de l'altitude. Ce récit suit une seule mesure, simple : le <b>nombre de jours par an avec au moins 30 cm de neige naturelle au sol</b>.</p>
          <p>Six départements, ${nf(tot)} km², de la Méditerranée au massif du Mont-Blanc. Les couleurs posées sur le relief donnent ce nombre de jours pour la ${A.gl('reference', 'fin du XXᵉ siècle (1986-2005)')} : ${A.S.pal === 'contraste' ? 'bleu nuit là où la neige tient longtemps, sable là où elle est rare' : 'blanc là où la neige tient longtemps, brun comme la roche là où elle est rare'}.</p>
          <p>Chaque point du relief reçoit la valeur de sa ${A.gl('tranche', 'tranche de 100 m')} dans son département : c'est une moyenne, pas une mesure locale. Le relief affiché est bien plus fin que les données climatiques.</p>
          <div class="facts">${D.map(d => `<div class="k"><div class="t">${A.esc(d.nom)}</div><div class="n">${nf(A.I.surfaces[d.code].total_km2)} km²</div><div class="t">de ${nf(d.alts[0])} à ${nf(d.alts[d.alts.length - 1])} m · Alpes du ${d.alpes}</div></div>`).join('')}</div>` },
      { no: '2', t: 'Le passé a déjà changé', fig: 1, cam: cam(6.6, 45.42, 520, -0.45, 0.72), set: { var: 'jours', rep: 'delta', ti: 9, lisse: true, dep: '73', alt: 1800 }, play: true,
        html: `<p class="lede">De 1961 à 2015, les saisons sont ${A.gl('reanalyse', 'reconstituées')} une par une. En Savoie à 1 800 m, la neige tient en moyenne <b>${nf(h73.ref_1961_1990)} jours</b> sur 1961-1991 et <b>${nf(h73.moy_1985_2014)} jours</b> sur 1985-2015.</p>
          <p>D'une saison à l'autre, l'écart est grand (de ${nf(h73.min[0])} jours en ${A.saison(h73.min[1])} à ${nf(h73.max[0])} jours en ${A.saison(h73.max[1])}) : une saison seule ne dit rien du climat, il faut regarder la moyenne sur plusieurs saisons. La tendance est de ${sg(h73.pente_decennie, 1)} jours par décennie : un recul modeste au regard des écarts d'une saison à l'autre, et irrégulier. Sur le relief, la frise rejoue la moyenne des 10 dernières saisons, en écart à 1961-1991.</p>
          <div class="fig" id="sf2"><svg></svg></div><p class="src">Trait fin : chaque saison (août à juillet, nommée par ses deux années). Trait épais : moyenne des 10 dernières saisons. Pointillés : tendance linéaire. Source : C3S, réanalyse UERRA.</p>` },
      { no: '3', t: 'La limite des 100 jours remonte', fig: 2, anim: true, cam: cam(6.62, 45.12, 640, 0.55, 0.74), set: { var: 'jours', rep: 'abs', ti: A.NY + 3, scn: 'RCP8.5', dep: '73', alt: 1800, seuil: 100 },
        html: `<p class="lede">Repère classique pour le ski : ${A.gl('seuil100', '100 jours de neige')} par saison. La ligne blanche sur le relief relie les endroits qui atteignent ce seuil ; la ligne bleue montre où il se trouvait en 1986-2005, et les rayures corail tout ce qui l'a perdu.</p>
          <p>En Savoie, ce seuil se situe vers <b>${vers(s0)}</b> à la fin du XXᵉ siècle. En 2081-2100, il monte vers <b>${vers(s45)}</b> si les ${A.gl('rcp45', 'émissions restent modérées')} et vers <b>${vers(s1)}</b> avec de ${A.gl('rcp85', 'fortes émissions')}.</p>
          <p><button class="btn sm pri" data-anim>Animer la remontée</button></p>
          <div class="fig" id="sf3"><svg></svg></div><p class="src">Altitude en ordonnée. Gris : 1986-2005 ; jaune : émissions modérées ; rouge : fortes émissions (2081-2100). L'altitude du seuil est interpolée entre tranches et arrondie à 50 m : c'est un repère statistique, pas une limite pluie-neige ni un seuil de rentabilité.</p>` },
      { no: '4', t: 'Le Sud et les stations basses en première ligne', fig: 3, cam: cam(6.45, 44.95, 3000, 0, 1.08), set: { var: 'jours', rep: 'pct', ti: A.NY + 3, scn: 'RCP8.5', seuil: 100, layers: { ...A.S.layers, stations: true } },
        html: `<p class="lede">À 1 800 m, les Alpes du Nord passent de <b>${nf(rg('Nord', HK))} à ${nf(rg('Nord', FK))} jours</b> d'ici 2081-2100 avec de fortes émissions ; les Alpes du Sud de <b>${nf(rg('Sud', HK))} à ${nf(rg('Sud', FK))} jours</b>.</p>
          <p>La carte montre la perte en pourcentage. La surface où la neige tient au moins 100 jours passe de ${nf(Al.h)} à ${nf(Al.f)} km² sur les six départements (Nord ${sg((N.f - N.h) / N.h * 100)} %, Sud ${Su.h > 0 ? sg((Su.f - Su.h) / Su.h * 100) + ' %' : 'référence nulle'}).</p>
          <p>Parmi les ${stIn} stations dont l'altitude est couverte, <b>${expo(100)}</b> passent sous 100 jours de neige naturelle à leur altitude. Cela ne dit rien de la neige de culture, du haut des domaines ni de l'économie des stations.</p>
          <div class="fig" id="sf4" style="height:230px"><svg></svg></div><p class="src">Surface où la neige tient au moins 100 jours, par département. Gris : 1986-2005 ; rouge : 2081-2100, fortes émissions. Altitudes des stations : alti-mag.com, vérifiées sur le relief.</p>` },
      { no: '5', t: 'Deux futurs possibles', fig: 5, cam: cam(6.5, 45.1, 900, -0.9, 0.7), set: { var: 'jours', rep: 'delta', ti: A.NY + 3, scn: 'RCP8.5', dep: '73', alt: 1800 },
        html: `<p class="lede">Le futur dépend surtout des émissions de gaz à effet de serre. À 1 800 m en Savoie : ${nf(jN('73', HK))} jours en 1986-2005, puis <b>${nf(jN('73', F45))} jours</b> en 2081-2100 avec des émissions modérées, ou <b>${nf(jN('73', FK))} jours</b> avec de fortes émissions.</p>
          <p>Les ${A.gl('projection', 'projections')} ne donnent pas d'année précise : seulement des moyennes sur 20 ans (2021-2040, 2041-2060, 2081-2100), calculées sur un ${A.gl('ensemble', 'ensemble de modèles')}. Jusqu'en 2040, les deux scénarios restent proches ; ils se séparent nettement ensuite.</p>
          <div class="fig" id="sf6" style="height:220px"><svg></svg></div><p class="src">Gris : passé reconstitué (1961-2015). Points : moyennes sur 20 ans (jaune : émissions modérées ; rouge : fortes émissions)${A.S.expert ? ', barres : dispersion Q10-Q90' : ''}.</p>
          <p><button class="btn sm" data-cmp>Comparer les deux scénarios sur le relief</button> <button class="btn sm" data-ask>Poser une question</button> <button class="btn sm" data-meth>D'où viennent les données ?</button></p>` }
    ];
    const NC = chaps.length;
    $('chapters').innerHTML = chaps.map((c, i) => `<article class="chap" data-i="${i}"><div class="no">Étape ${c.no} / ${NC}</div><h2>${c.t}</h2>${c.html}</article>`).join('') + `<div class="sout-hint">Mode soutenance : flèches ← → ou espace pour avancer, Échap pour quitter.</div>`;
    $('storyNav').innerHTML = chaps.map((c, i) => `<button data-i="${i}" title="${A.esc(c.t)}" aria-label="Étape ${c.no}">${c.no}</button>`).join('') + `<button class="sout" data-sout title="Mode soutenance : plein écran, une étape à la fois, navigation au clavier" aria-label="Mode soutenance">▶</button>`;
    $('storyNav').onclick = e => { if (e.target.closest('[data-sout]')) { ST.soutenance(!document.body.classList.contains('sout')); return; } const b = e.target.closest('button'); if (b) ST.goto(+b.dataset.i); };
    $('chapters').onclick = e => {
      if (e.target.closest('[data-meth]')) GO('methode');
      if (e.target.closest('[data-ask]')) GO('questions');
      if (e.target.closest('[data-anim]')) U.animSeuil();
      if (e.target.closest('[data-cmp]')) { A.S.cmp = { A: { var: 'jours', rep: 'abs', scn: 'RCP4.5', stat: 'moy', ti: A.NY + 3, lisse: false }, B: { var: 'jours', rep: 'abs', scn: 'RCP8.5', stat: 'moy', ti: A.NY + 3, lisse: false }, split: .5, vue: 'rideau', preset: 1 }; GO('carte'); U.compare(true); }
    };
  }
  function figures(i) {
    const c = '73', a = 1800, k = idx(c, a);
    if (i === 1) { const v = A.C.passe[c].jours[k], roll = v.map((_, j) => j < 9 ? null : v.slice(j - 9, j + 1).reduce((s, x) => s + x, 0) / 10), n = v.length, xs = A.YEARS, mx = xs.reduce((s, x) => s + x, 0) / n, my = v.reduce((s, x) => s + x, 0) / n; let sxy = 0, sxx = 0; xs.forEach((x, j) => { sxy += (x - mx) * (v[j] - my); sxx += (x - mx) ** 2; }); const b = sxy / sxx; C.series($('sf2'), { x: xs, series: [{ n: 'Saison', v, c: 'var(--mute)', w: 1 }, { n: 'Moyenne mobile 10 ans', v: roll, c: 'var(--acc)', w: 2.4 }, { n: 'Tendance', v: xs.map(x => my + b * (x - mx)), c: 'var(--warm)', dash: true, notip: false }], unit: 'jours ≥ 30 cm, Savoie 1 800 m', zero: true, anim: true }); }
    if (i === 2) { const d = A.byCode[c], F = A.C.futur[c]; C.profile($('sf3'), { alts: d.alts, series: [{ n: '1986-2005', v: F[HK].jours.moy, c: '#7b8d9b', dash: 1 }, { n: 'Émissions modérées, 2081-2100', v: F[F45].jours.moy, c: '#d99a00', w: 2.4 }, { n: 'Fortes émissions, 2081-2100', v: F[FK].jours.moy, c: '#b8330e', w: 2.4, band: A.S.expert ? [F[FK].jours.q10, F[FK].jours.q90] : null }], vline: 100, vlab: '100 j', unit: 'jours ≥ 30 cm, Savoie', anim: true }); }
    if (i === 3) { C.bars($('sf4'), { rows: A.DEPS.map(d => ({ n: d.nom, v: [surf(d.code, 100, HK).km2, surf(d.code, 100, FK).km2] })), c: ['#7b8d9b', '#b8330e'], ml: 128, u: ' km²', tipf: (r, j) => `<b>${A.esc(A.DEPS[r].nom)}</b><br>${j ? '2081-2100, fortes émissions' : '1986-2005'} : ${nf([surf(A.DEPS[r].code, 100, HK), surf(A.DEPS[r].code, 100, FK)][j].km2)} km² (${nf([surf(A.DEPS[r].code, 100, HK), surf(A.DEPS[r].code, 100, FK)][j].pct, 1)} % du département)` }); }
    if (i === 4) { const T = A.C.passe[c].temp[k], J = A.C.passe[c].jours[k], n = T.length, mx = T.reduce((s, x) => s + x, 0) / n, my = J.reduce((s, x) => s + x, 0) / n; let sxy = 0, sxx = 0; T.forEach((x, j) => { sxy += (x - mx) * (J[j] - my); sxx += (x - mx) ** 2; }); const b = sxy / sxx; C.scatter($('sf5'), { pts: T.map((t, j) => ({ x: t, y: J[j], c: A.YEARS[j] < 1988 ? '#1b6fa8' : '#b8330e', yr: A.YEARS[j] })), fits: [{ a: my - b * mx, b }], xl: 'Température nov.-avril (°C)', yl: 'Jours ≥ 30 cm', dx: 1, tipf: p => `<b>Saison ${A.saison(p.yr)}</b><br>${nf(p.x, 1)} °C · ${nf(p.y)} jours` }); }
    if (i === 5) { const F = A.C.futur[c], gs = ['RCP4.5', 'RCP8.5'].map((s, j) => ({ n: A.SCN[s], c: j ? '#b8330e' : '#d99a00', pts: [{ x: 1995, k: HK, lab: '1986-2005' }, ...A.PER.map((p, q) => ({ x: [2030, 2050, 2090][q], k: s + '|' + p, lab: p + ' ' + s }))].map(o => ({ x: o.x, lab: o.lab, v: F[o.k].jours.moy[k], lo: F[o.k].jours[A.S.expert ? 'q10' : 'moy'][k], hi: F[o.k].jours[A.S.expert ? 'q90' : 'moy'][k] })) })); const past = A.C.passe[c].jours[k]; C.traj($('sf6'), { years: A.YEARS, past, roll: past.map((_, j) => j < 9 ? null : past.slice(j - 9, j + 1).reduce((s, x) => s + x, 0) / 10), groups: gs, unit: 'jours ≥ 30 cm, Savoie 1 800 m', zero: true, anim: true }); }
  }
  function enter(i) {
    if (i === cur) return; cur = i; const ch = chaps[i];
    document.querySelectorAll('.chap').forEach((el, j) => el.classList.toggle('on', j === i));
    document.querySelectorAll('#storyNav button').forEach((b, j) => b.classList.toggle('on', j === i));
    if (document.body.classList.contains('sout')) $('story').scrollTop = 0;
    U.stop(); U.view.auto = false;
    A.set({ ...ch.set }, 'story');
    U.view.flyTo(ch.cam, 2600, () => { if (ch.play && cur === i) U.play(); /* sauf si l'on est déjà passé à une autre étape */ }, i === 0 ? 0 : .08);
    if (ch.fig && !figs[i]) { figs[i] = 1; setTimeout(() => figures(ch.fig), 60); }
  }
  ST.init = () => { build(); };
  ST.start = () => {
    cur = -1; figs = {};
    build();
    if (io) io.disconnect();
    io = new IntersectionObserver(es => { es.forEach(e => { if (e.isIntersecting) enter(+e.target.dataset.i); }); }, { root: $('story'), rootMargin: '-40% 0px -40% 0px' });
    document.querySelectorAll('.chap').forEach(el => io.observe(el));
    $('story').scrollTop = 0; setTimeout(() => enter(0), 50);
  };
  ST.stop = () => { if (io) io.disconnect(); io = null; cur = -1; U.stop(); ST.soutenance(false); };
  ST.goto = i => { i = Math.max(0, Math.min(chaps.length - 1, i)); const el = $('chapters').children[i]; if (document.body.classList.contains('sout')) enter(i); else el.scrollIntoView({ behavior: 'smooth', block: el.offsetHeight > $('story').clientHeight ? 'start' : 'center' }); };
  // mode soutenance : plein écran, une étape à la fois, en grand, pilotée au clavier (ou par une télécommande de présentation)
  ST.soutenance = on => {
    const was = document.body.classList.contains('sout'); if (on === was) return;
    document.body.classList.toggle('sout', on);
    try { if (on && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {}); else if (!on && document.fullscreenElement) document.exitFullscreen().catch(() => {}); } catch (e) { }
    if (on) { if (io) io.disconnect(); const i = Math.max(0, cur); cur = -1; enter(i); }
    else if ($('story') && !$('story').hidden) { if (io) document.querySelectorAll('.chap').forEach(el => io.observe(el)); }
    setTimeout(() => U.view && U.view.map.resize(), 80);
  };
  addEventListener('keydown', e => {
    if (!document.body.classList.contains('sout') || /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return;
    if (['ArrowRight', 'PageDown', ' '].includes(e.key)) { e.preventDefault(); ST.goto(cur + 1); }
    if (['ArrowLeft', 'PageUp'].includes(e.key)) { e.preventDefault(); ST.goto(cur - 1); }
    if (e.key === 'Escape') ST.soutenance(false);
  });
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && document.body.classList.contains('sout')) ST.soutenance(false); });
  ST.refresh = () => {};
  return ST;
})();
