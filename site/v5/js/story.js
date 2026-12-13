/* Alpes 2100 : récit en huit chapitres ; chaque chapitre pilote la caméra, la variable, la période et les couches */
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
    chaps = [
      { no: '01', t: 'Un territoire vertical', cam: cam(6.35, 44.95, 1250, -0.2, 0.62), set: { var: 'jours', rep: 'abs', ti: A.NY, dep: '73', alt: 1800, seuil: 100 },
        html: `<p>Six départements, ${nf(tot)} km², de la Méditerranée au massif du Mont-Blanc (${nf(Math.max(...A.G.sommets.features.map(f => f.properties.alt_mnt)))} m dans le modèle numérique de terrain). Le relief est réel : modèles de terrain nationaux à 1-10 m (IGN, swisstopo, INGV, assemblés par Mapterhorn) sous une image satellite Sentinel-2 d'été, puis les orthophotos IGN et swisstopo en se rapprochant ; exagération ×${nf(M.EXAG, 1)}. Le drapé climatique, lui, reste lu sur le MNT GLO-30 et ne gagne aucune précision.</p>
          <p>La couleur drapée sur le relief est le nombre moyen de jours avec au moins 30 cm de neige naturelle au sol, sur la période de référence 1986-2005 des modèles. Elle est spatialisée de façon indicative : chaque point du relief reçoit la valeur de sa tranche de 100 m dans son département.</p>
          <div class="facts">${D.map(d => `<div class="k"><div class="t">${A.esc(d.nom)}</div><div class="n">${nf(A.I.surfaces[d.code].total_km2)} km²</div><div class="t">tranches ${nf(d.alts[0])} à ${nf(d.alts[d.alts.length - 1])} m · Alpes du ${d.alpes}</div></div>`).join('')}</div>
          <p class="src">Surfaces calculées sur le MNT et les contours IGN Admin Express (écart de 0 à 6 % avec l'INSEE, lacs inclus).</p>` },
      { no: '02', t: 'Ce que la réanalyse a déjà enregistré', cam: cam(6.6, 45.42, 520, -0.45, 0.72), set: { var: 'jours', rep: 'abs', ti: 0, dep: '73', alt: 1800 }, play: true,
        html: `<p>La frise rejoue les saisons 1961 à 2014 de la réanalyse UERRA, année par année. En Savoie à 1 800 m, la moyenne passe de <b>${nf(h73.ref_1961_1990)} jours</b> (1961-1990) à <b>${nf(h73.moy_1985_2014)} jours</b> (1985-2014). La tendance linéaire est de <b>${sg(h73.pente_decennie, 1)} jours par décennie</b> (R² ${nf(h73.r2, 2)}, p ${h73.p < .001 ? '< 0,001' : '= ' + nf(h73.p, 3)}).</p>
          <p>La température hivernale moyenne y évolue de ${sg(ht.pente_decennie, 2)} °C par décennie (R² ${nf(ht.r2, 2)}). La variabilité d'une saison à l'autre reste forte : écart type de ${nf(h73.et)} jours, minimum ${nf(h73.min[0])} jours en ${h73.min[1]}, maximum ${nf(h73.max[0])} jours en ${h73.max[1]}.</p>
          <div class="fig" id="sf2"><svg></svg></div><p class="src">Saisons d'août à juillet, nommées par leur année de fin. Courbe fine : valeurs annuelles ; épaisse : moyenne mobile sur 10 ans ; pointillés : tendance. Source : C3S, réanalyse UERRA.</p>` },
      { no: '03', t: 'La neige se joue en altitude', cam: cam(6.62, 45.12, 640, 0.55, 0.74), set: { var: 'jours', rep: 'abs', ti: A.NY + 3, scn: 'RCP8.5', dep: '73', alt: 1800, seuil: 100 },
        html: `<p>La température hivernale baisse de ${nf(-g73, 2)} °C par 100 m en Savoie. La durée d'enneigement suit, mais par paliers et avec des irrégularités : chaque tranche est représentée par un seul point de grille.</p>
          <p>La ligne blanche sur le relief relie les tranches qui atteignent <b>100 jours</b>. En moyenne sur 1986-2005 (modèles), elle se trouve vers <b>${A.seuilTxt(s0)}</b> en Savoie. En 2081-2100, elle remonte vers <b>${A.seuilTxt(s45)}</b> avec un forçage intermédiaire (RCP4.5) et <b>${A.seuilTxt(s1)}</b> avec un forçage élevé (RCP8.5)${s1.statut && s1.statut.includes('non_monotone') ? ', avec un profil non monotone' : ''}.</p>
          <div class="fig" id="sf3"><svg></svg></div><p class="src">Bleu : 1986-2005 ; jaune : RCP4.5, 2081-2100 ; orange : RCP8.5, 2081-2100, avec sa bande Q10-Q90. Cette altitude est un repère statistique interpolé entre tranches. Ce n'est ni une limite pluie-neige physique ni un seuil de rentabilité. Source : C3S, sis-tourism-snow-indicators.</p>` },
      { no: '04', t: 'Nord et Sud ne perdent pas au même rythme', cam: cam(6.45, 44.95, 3000, 0, 1.08), set: { var: 'jours', rep: 'pct', ti: A.NY + 3, scn: 'RCP8.5', seuil: 100 },
        html: `<p>La carte montre l'écart relatif des jours d'enneigement entre 1986-2005 et 2081-2100 (RCP8.5, moyenne d'ensemble). Les pourcentages ne sont pas calculés là où la référence est inférieure à 5 jours.</p>
          <p>Surfaces où la tranche atteint 100 jours : Alpes du Nord <b>${nf(N.h)} → ${nf(N.f)} km²</b> (${sg((N.f - N.h) / N.h * 100)} %), Alpes du Sud <b>${nf(Su.h)} → ${nf(Su.f)} km²</b> (${Su.h > 0 ? sg((Su.f - Su.h) / Su.h * 100) + ' %' : 'référence nulle'}).</p>
          <div class="fig" id="sf4" style="height:230px"><svg></svg></div><p class="src">Bleu : 1986-2005 ; orange : 2081-2100, RCP8.5. Surface où la tranche atteint 100 jours, en km² (indicateur F). Spatialisation indicative par tranche de 100 m.</p>` },
      { no: '05', t: 'Température, précipitations, neige', cam: cam(6.9, 45.5, 680, 2.4, 0.72), set: { var: 'temp', rep: 'delta', ti: A.NY + 3, scn: 'RCP8.5' },
        html: `<p>Sur 1961-2014, à 1 800 m en Savoie, les saisons plus douces comptent un peu moins de jours enneigés, mais la relation est faible d'une saison à l'autre (Pearson r = ${nf(A.I.correl_histo['73'][idx('73', 1800)].temp_jours.r, 2)}, p = ${nf(A.I.correl_histo['73'][idx('73', 1800)].temp_jours.p, 2)}) : la neige tombée et son calendrier comptent aussi. Dans les projections, l'écart de durée d'enneigement rapporté à l'écart de température donne, selon l'altitude : ${sk.map(k => `${k.split(' ')[0]} altitude ${sg(sens[k].jours_par_degC, 1)} j/°C (R² ${nf(sens[k].r2, 2)})`).join(', ')}.</p>
          <p>À basse altitude, la neige au sol est rare quelle que soit la température, d'où une pente faible. Ces relations sont statistiques : elles décrivent une association, pas un mécanisme démontré.</p>
          <div class="fig" id="sf5" style="height:240px"><svg></svg></div><p class="src">Chaque point est une saison UERRA en Savoie (1 800 m). Pente par régression linéaire. Le Labo détaille Pearson, Spearman et les autres départements.</p>` },
      { no: '06', t: '2100 : deux trajectoires possibles', cam: cam(6.5, 45.1, 900, -0.9, 0.7), set: { var: 'jours', rep: 'delta', ti: A.NY + 3, scn: 'RCP8.5', dep: '73', alt: 1800 },
        html: `<p>Les projections ne donnent pas d'années futures, seulement des moyennes sur 20 ans par scénario. À 1 800 m en Savoie, la durée moyenne passe de ${nf(fut('73', HK, 'jours', 1800))} jours (1986-2005) à <b>${nf(fut('73', F45, 'jours', 1800))} jours</b> avec RCP4.5 et <b>${nf(fut('73', FK, 'jours', 1800))} jours</b> avec RCP8.5 en 2081-2100.</p>
          <p>La bande colorée sur le graphique va du quantile 10 % au quantile 90 % des valeurs annuelles de l'ensemble des couples de modèles. Elle mêle variabilité d'une année à l'autre et écart entre modèles : ce n'est pas un intervalle de confiance.</p>
          <div class="fig" id="sf6" style="height:220px"><svg></svg></div><p class="src">Jaune : RCP4.5 ; orange : RCP8.5. 1961-2014 : UERRA ; points : moyennes d'ensemble 2021-2040, 2041-2060, 2081-2100, avec Q10-Q90.</p>
          <p><button class="btn sm" data-cmp>Comparer RCP4.5 et RCP8.5 sur le relief</button></p>` },
      { no: '07', t: 'Ce que cela change pour les territoires', cam: cam(6.68, 45.42, 620, -1.4, 0.74), set: { var: 'jours', rep: 'abs', ti: A.NY + 3, scn: 'RCP8.5', seuil: 100, layers: { ...A.S.layers, stations: true } },
        html: `<p>${nf(st.length)} stations sont placées à leur altitude de station documentée (${nbCl('basse')} basses, ${nbCl('moyenne')} moyennes, ${nbCl('haute')} hautes). Elles ne reçoivent aucune donnée locale : on lit seulement la tranche départementale correspondant à leur altitude.</p>
          <p>Parmi les ${stIn} stations dont l'altitude tombe dans une tranche disponible, <b>${expo(100)}</b> passent sous 100 jours de neige naturelle entre 1986-2005 et 2081-2100 (RCP8.5, moyenne d'ensemble). Cela ne dit rien de la neige de culture, du domaine skiable en altitude, ni de l'économie de la station.</p>
          <p>Sur les six départements, la surface atteignant 100 jours passe de <b>${nf(Al.h)} km²</b> à <b>${nf(Al.f)} km²</b>.</p>
          <p class="src">Altitudes de station : alti-mag.com, consulté le 11/12/2026 ; positions vérifiées sur le MNT (écart ≤ 200 m). Cliquez une station pour son tableau d'exposition.</p>` },
      { no: '08', t: 'Méthode et limites', cam: cam(6.35, 44.95, 1180, -0.18, 0.66), set: { var: 'jours', rep: 'abs', ti: A.NY, dep: '73' },
        html: `<p>Toutes les valeurs viennent du jeu C3S <i>sis-tourism-snow-indicators</i> (modèle de neige Crocus, réanalyse UERRA, projections EURO-CORDEX ajustées par ADAMONT). Les tranches de 100 m sont des moyennes départementales, pas des mesures locales.</p>
          <p>La période 1986-2005 est la référence des modèles : ce n'est pas le climat actuel. Aucune valeur annuelle future n'est inventée ; les fondus entre périodes sont visuels.</p>
          <p><button class="btn sm" data-meth>Ouvrir la méthodologie complète</button> <button class="btn sm" data-lab>Ouvrir le laboratoire d'analyse</button></p>` }
    ];
    $('chapters').innerHTML = chaps.map((c, i) => `<article class="chap" data-i="${i}"><div class="no">${c.no} / 08</div><h2>${c.t}</h2>${c.html}</article>`).join('');
    $('storyNav').innerHTML = chaps.map((c, i) => `<button data-i="${i}" title="${A.esc(c.t)}" aria-label="Chapitre ${c.no}">${c.no}</button>`).join('');
    $('storyNav').onclick = e => { const b = e.target.closest('button'); if (b) $('chapters').children[+b.dataset.i].scrollIntoView({ behavior: 'smooth', block: 'center' }); };
    $('chapters').onclick = e => {
      if (e.target.closest('[data-meth]')) GO('methode');
      if (e.target.closest('[data-lab]')) GO('labo');
      if (e.target.closest('[data-cmp]')) { A.S.cmp = { A: { var: 'jours', rep: 'abs', scn: 'RCP4.5', stat: 'moy', ti: A.NY + 3 }, B: { var: 'jours', rep: 'abs', scn: 'RCP8.5', stat: 'moy', ti: A.NY + 3 }, split: .5 }; GO('projections'); }
    };
  }
  function figures(i) {
    const c = '73', a = 1800, k = idx(c, a);
    if (i === 1) { const v = A.C.passe[c].jours[k], roll = v.map((_, j) => j < 9 ? null : v.slice(j - 9, j + 1).reduce((s, x) => s + x, 0) / 10), n = v.length, xs = A.YEARS, mx = xs.reduce((s, x) => s + x, 0) / n, my = v.reduce((s, x) => s + x, 0) / n; let sxy = 0, sxx = 0; xs.forEach((x, j) => { sxy += (x - mx) * (v[j] - my); sxx += (x - mx) ** 2; }); const b = sxy / sxx; C.series($('sf2'), { x: xs, series: [{ n: 'Saison', v, c: 'var(--mute)', w: 1 }, { n: 'Moyenne mobile 10 ans', v: roll, c: 'var(--acc)', w: 2.4 }, { n: 'Tendance', v: xs.map(x => my + b * (x - mx)), c: 'var(--warm)', dash: true, notip: false }], unit: 'jours ≥ 30 cm, Savoie 1 800 m', zero: true, anim: true }); }
    if (i === 2) { const d = A.byCode[c], F = A.C.futur[c]; C.profile($('sf3'), { alts: d.alts, series: [{ n: '1986-2005', v: F[HK].jours.moy, c: 'var(--acc)' }, { n: 'RCP4.5 2081-2100', v: F[F45].jours.moy, c: '#c9b26b' }, { n: 'RCP8.5 2081-2100', v: F[FK].jours.moy, c: 'var(--warm)', band: [F[FK].jours.q10, F[FK].jours.q90] }], vline: 100, vlab: '100 j', unit: 'jours ≥ 30 cm, Savoie', anim: true }); }
    if (i === 3) { C.bars($('sf4'), { rows: A.DEPS.map(d => ({ n: d.nom, v: [surf(d.code, 100, HK).km2, surf(d.code, 100, FK).km2] })), c: ['#8ec5ea', '#f08a4b'], ml: 128, u: ' km²', tipf: (r, j) => `<b>${A.esc(A.DEPS[r].nom)}</b><br>${j ? '2081-2100, RCP8.5' : '1986-2005'} : ${nf([surf(A.DEPS[r].code, 100, HK), surf(A.DEPS[r].code, 100, FK)][j].km2)} km² (${nf([surf(A.DEPS[r].code, 100, HK), surf(A.DEPS[r].code, 100, FK)][j].pct, 1)} % du département)` }); }
    if (i === 4) { const T = A.C.passe[c].temp[k], J = A.C.passe[c].jours[k], n = T.length, mx = T.reduce((s, x) => s + x, 0) / n, my = J.reduce((s, x) => s + x, 0) / n; let sxy = 0, sxx = 0; T.forEach((x, j) => { sxy += (x - mx) * (J[j] - my); sxx += (x - mx) ** 2; }); const b = sxy / sxx; C.scatter($('sf5'), { pts: T.map((t, j) => ({ x: t, y: J[j], c: A.YEARS[j] < 1988 ? '#8ec5ea' : '#f08a4b', yr: A.YEARS[j] })), fits: [{ a: my - b * mx, b }], xl: 'Température nov.-avril (°C)', yl: 'Jours ≥ 30 cm', dx: 1, tipf: p => `<b>Saison ${p.yr - 1}-${p.yr}</b><br>${nf(p.x, 1)} °C · ${nf(p.y)} jours` }); }
    if (i === 5) { const F = A.C.futur[c], gs = ['RCP4.5', 'RCP8.5'].map((s, j) => ({ n: A.SCN[s], c: j ? '#f08a4b' : '#c9b26b', pts: [{ x: 1995, k: HK, lab: '1986-2005' }, ...A.PER.map((p, q) => ({ x: [2030, 2050, 2090][q], k: s + '|' + p, lab: p + ' ' + s }))].map(o => ({ x: o.x, lab: o.lab, v: F[o.k].jours.moy[k], lo: F[o.k].jours.q10[k], hi: F[o.k].jours.q90[k] })) })); const past = A.C.passe[c].jours[k]; C.traj($('sf6'), { years: A.YEARS, past, roll: past.map((_, j) => j < 9 ? null : past.slice(j - 9, j + 1).reduce((s, x) => s + x, 0) / 10), groups: gs, unit: 'jours ≥ 30 cm, Savoie 1 800 m', zero: true, anim: true }); }
  }
  function enter(i) {
    if (i === cur) return; cur = i; const ch = chaps[i];
    document.querySelectorAll('.chap').forEach((el, j) => el.classList.toggle('on', j === i));
    document.querySelectorAll('#storyNav button').forEach((b, j) => b.classList.toggle('on', j === i));
    U.stop(); U.view.auto = false;
    A.set({ ...ch.set }, 'story');
    U.view.flyTo(ch.cam, 2600, () => { if (ch.play) U.play(); }, i === 0 ? 0 : .08);
    if (!figs[i]) { figs[i] = 1; setTimeout(() => figures(i), 60); }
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
  ST.stop = () => { if (io) io.disconnect(); io = null; cur = -1; U.stop(); };
  ST.refresh = () => {};
  return ST;
})();
