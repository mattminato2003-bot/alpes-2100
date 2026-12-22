/* Alpes 2100 v7 : démarrage, espaces (#accueil, #carte, #recit, #donnees, #methode), assistant en panneau, comparateur, liens partageables et orchestration */
(async function () {
  const A = window.A, M = window.M, U = window.U, C = window.C, S = A.S, $ = id => document.getElementById(id);
  const bar = $('bootBar'), msg = $('bootMsg');
  try {
    await A.load((f) => { bar.style.width = Math.round(f * 60) + '%'; });
    msg.textContent = 'Préparation du relief 3D et des images satellite…'; bar.style.width = '70%';
    await M.init();
  } catch (e) { msg.textContent = 'Impossible de charger l\'atlas : ' + e.message; return; }

  /* ---------- vue principale ---------- */
  let view;
  try { view = new M.View($('map')); } catch (e) { msg.textContent = 'La carte 3D demande WebGL, qui n\'est pas disponible ou est désactivé dans ce navigateur. Activez l\'accélération matérielle ou essayez un autre navigateur récent.'; console.warn(e); return; }
  U.view = view; window.VIEW = view;
  // écran en hauteur (téléphone) : plus de recul, pour que les six départements tiennent dans la largeur
  const home = innerWidth / innerHeight < .8 ? { x: 610, y: 850, d: 1900, yaw: -0.12, tilt: 0.5 } : { x: 600, y: 860, d: 1180, yaw: -0.18, tilt: 0.66 };
  // accueil : depuis le lac Léman vers le sud, les six départements s'éloignent jusqu'à la mer ; le titre tient sur la plaine du Pô, hors étude
  const intro = () => { const c = M.toPx(6.55, 45.32); return { x: c[0], y: c[1], d: 760, yaw: 3.3, tilt: 0.49 }; };
  view.cam = document.body.dataset.space === 'accueil' ? intro() : { x: 640, y: 980, d: 1900, yaw: -0.55, tilt: 0.95 };
  U.buildMarkers(view);
  view.onFrame = () => { U.placeMarkers(view); scaleBar(); };
  view.onHover = U.hover;
  view.onClick = e => { const wasCut = U.cutMode; const ok = U.click(e); if (wasCut || U.cutMode || !ok) return; if (space === 'carte' && !$('info').hidden) U.info(); else if (space === 'carte' || space === 'accueil') pickCard(); };
  $('map').addEventListener('mouseleave', A.untip);
  // boussole et échelle
  const comp = document.createElement('div'); comp.className = 'compass';
  comp.innerHTML = `<button id="cN" aria-label="Orienter au nord" title="Nord en haut"><svg width="16" height="16" viewBox="0 0 16 16"><path d="M8 1l3 7H5z" fill="#b8330e"/><path d="M8 15l-3-7h6z" fill="#7b8d9b"/></svg></button><button id="cZi" aria-label="Zoom avant" title="Zoom avant">+</button><button id="cZo" aria-label="Zoom arrière" title="Zoom arrière">−</button><button id="cHome" aria-label="Vue d'ensemble" title="Vue d'ensemble"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 11l9-7 9 7M5 10v10h14V10"/></svg></button><button id="cPlus" aria-expanded="false" aria-label="Plus de commandes : pivoter, incliner" title="Pivoter, incliner">⋯</button><button class="cx2" id="cRl" aria-label="Pivoter à gauche" title="Pivoter à gauche">⟲</button><button class="cx2" id="cRr" aria-label="Pivoter à droite" title="Pivoter à droite">⟳</button><button class="cx2" id="cTu" aria-label="Incliner davantage" title="Incliner">⤒</button><button class="cx2" id="cTd" aria-label="Redresser" title="Redresser">⤓</button>`;
  $('app').appendChild(comp);
  const sb = document.createElement('div'); sb.className = 'scalebar'; $('app').appendChild(sb);
  const ncomp = comp.querySelector('#cN svg'), mp = view.map;
  const stopAuto = () => { view.auto = false; };
  $('cN').onclick = () => { stopAuto(); mp.easeTo({ bearing: 0, duration: 800 }); };
  $('cZi').onclick = () => { stopAuto(); mp.zoomIn({ duration: 400 }); }; $('cZo').onclick = () => { stopAuto(); mp.zoomOut({ duration: 400 }); };
  $('cRl').onclick = () => { stopAuto(); mp.easeTo({ bearing: mp.getBearing() - 30, duration: 600 }); }; $('cRr').onclick = () => { stopAuto(); mp.easeTo({ bearing: mp.getBearing() + 30, duration: 600 }); };
  $('cTu').onclick = () => { stopAuto(); mp.easeTo({ pitch: Math.min(80, mp.getPitch() + 10), duration: 500 }); }; $('cTd').onclick = () => { stopAuto(); mp.easeTo({ pitch: Math.max(0, mp.getPitch() - 10), duration: 500 }); };
  $('cPlus').onclick = () => $('cPlus').setAttribute('aria-expanded', String(comp.classList.toggle('plus')));
  $('cHome').onclick = () => view.flyTo(home, 2400);
  function scaleBar() {
    ncomp.style.transform = `rotate(${-mp.getBearing()}deg)`;
    const mPerCss = view.mPerPx(), target = 110 * mPerCss, p10 = Math.pow(10, Math.floor(Math.log10(target))), nice = [1, 2, 5, 10].map(k => k * p10).reverse().find(v => v <= target) || p10;
    sb.innerHTML = `${mp.getPitch() > 5 ? 'au centre · ' : ''}${nice >= 1000 ? A.nf(nice / 1000) + ' km' : A.nf(nice) + ' m'}<i style="width:${nice / mPerCss}px"></i>`;
  }

  /* ---------- seconde vue (comparateur), créée à la demande ---------- */
  let viewB = null, marksB = [], syncing = false;
  function ensureB() {
    if (viewB) return viewB;
    const el = document.createElement('div'); el.id = 'mapB'; el.className = 'map mapb'; el.setAttribute('aria-hidden', 'true');
    $('map').after(el);
    viewB = new M.View(el, { passive: true }); window.VIEWB = viewB;
    marksB = U.buildMarkers(viewB, true);
    const sync = () => { if (!viewB || el.hidden) return; viewB.map.jumpTo({ center: mp.getCenter(), zoom: mp.getZoom(), bearing: mp.getBearing(), pitch: mp.getPitch() }); U.placeMarkers(viewB, marksB); };
    mp.on('move', sync); viewB.map.once('load', () => { sync(); viewB.setExag(M.EXAG); if (view.mode === '2d') viewB.setMode('2d'); });
    viewB.overlay(S); sync();
    return viewB;
  }
  function showB(on) {
    if (on) { ensureB(); $('mapB').hidden = false; viewB.map.resize(); viewB.map.jumpTo({ center: mp.getCenter(), zoom: mp.getZoom(), bearing: mp.getBearing(), pitch: mp.getPitch() }); clipB(); }
    else if (viewB) $('mapB').hidden = true;
  }
  const clipB = () => { if (viewB) $('mapB').style.clipPath = `inset(0 0 0 ${(S.cmp ? S.cmp.split : .5) * 100}%)`; };

  /* ---------- couches ---------- */
  let pend = {}, raf = 0;
  function schedule(p) { Object.assign(pend, p); if (!raf) raf = requestAnimationFrame(flush); }
  function flush() {
    raf = 0;
    if (pend.ov) { view.overlay({ ...S, accueil: space === 'accueil' }); if (viewB && !$('mapB').hidden) viewB.overlay(S); }
    if (pend.tex) {
      if (S.mode === 'comparer' && S.cmp.vue === 'diff') { M.compose({ ...S, var: S.cmp.A.var, diff: [{ ...S.cmp.A }, { ...S.cmp.B }] }, view); showB(false); }
      else if (S.mode === 'comparer') { const a = { ...S, ...S.cmp.A }; M.compose({ ...a, side: 'A' }, view); showB(true); M.compose({ ...S, ...S.cmp.B, side: 'B', cmpA: a }, viewB); }
      else { M.compose(S, view); showB(false); }
    }
    pend = {};
  }
  A.compose = schedule;
  // v6 : promesse résolue quand toutes les cartes visibles affichent le dernier état (l'animation l'attend)
  U.settled = () => new Promise(res => {
    const fin = () => { clearTimeout(to); res(); }, to = setTimeout(res, 8000);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const vs = [view]; if (viewB && !$('mapB').hidden) vs.push(viewB);
      Promise.all(vs.map(v => v.climReady())).then(fin);
    }));
  });

  /* ---------- réactions à l'état ---------- */
  const segs = { sVar: 'var', sMode: 'rep', sScn: 'scn', sStat: 'stat', sSeuil: 'seuil', sPal: 'pal', pVar: 'pvar', tScn: 'scn' };
  function syncControls() {
    document.querySelectorAll('#sLayers input[data-l]').forEach(cb => { cb.checked = S.layers[cb.dataset.l] !== false && !!S.layers[cb.dataset.l]; });
    for (const id in segs) $(id).querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v) === String(S[segs[id]])));
    $('sMode').querySelector('[data-v=pct]').disabled = S.var === 'temp';
    // v6 : scénario et statistique n'existent que pour les périodes futures ; « le changement » n'existe pas pour une période de référence
    const fut = A.isFut(S.ti); $('sScn').querySelectorAll('button').forEach(b => { b.disabled = !fut; b.title = fut ? '' : 'Sans objet pour cette période : le scénario ne concerne que le futur'; }); $('sStat').querySelectorAll('button').forEach(b => b.disabled = !A.isModel(S.ti));
    $('sMode').querySelectorAll('[data-v=delta],[data-v=pct]').forEach(b => { b.disabled = A.noDelta(S.ti) || (b.dataset.v === 'pct' && S.var === 'temp'); });
    $('sScnH').textContent = fut ? 'futur seulement' : 'sans objet pour ' + A.tLabel(S.ti, false);
    U.timeUI();
  }
  A.on((p, src) => {
    if ('var' in p && S.var === 'temp' && S.rep === 'pct') S.rep = 'delta';
    if (('ti' in p || 'rep' in p) && A.noDelta(S.ti) && S.rep !== 'abs') { S.rep = 'abs'; if (src === 'ui' || src === 'time') U.toast(`${A.tLabel(S.ti, false)} est la période de référence : un écart à elle-même vaudrait zéro partout. La carte montre la valeur.`); }
    if ('station' in p && S.station && src !== 'story' && src !== 'question' && space === 'carte') openPanel('info', true);
    if ('expert' in p) expertUI();
    if ('pal' in p) try { localStorage.setItem('alpes2100.pal', S.pal); } catch (e) { }
    if (space === 'accueil' && ('ti' in p || 'scn' in p || 'pal' in p)) heroUI();
    shareSoon();
    if ('cut' in p) railUI();
    const texKeys = ['var', 'rep', 'scn', 'stat', 'seuil', 'ti', 'layers', 'cmp', 'mode', 'lisse', 'pal'];
    const ovKeys = ['dep', 'layers', 'cut', 'mode', 'op'];
    const needTex = texKeys.some(k => k in p), needOv = ovKeys.some(k => k in p);
    if ('op' in p) { view.climOpacity(S.layers.data, S.op); if (viewB) viewB.climOpacity(S.layers.data, S.op); }
    if (needTex || needOv) schedule({ tex: needTex, ov: needOv });
    if ('dep' in p && S.alt != null) { const d = A.byCode[S.dep]; if (!d.alts.includes(S.alt)) S.alt = Math.max(d.alts[0], Math.min(d.alts[d.alts.length - 1], S.alt)); }
    syncControls(); U.legend();
    if ('layers' in p || 'mode' in p) U.placeMarkers(view);
    if (!panelRaf) panelRaf = requestAnimationFrame(() => { panelRaf = 0; U.info(); U.drawCut(); window.L && L.refresh && L.refresh(); window.ST && ST.refresh && ST.refresh(); if (S.mode === 'comparer') cmpUI(); if (!$('pick').hidden) pickCard(); window.D && D.refresh && D.refresh(); });
  });
  let panelRaf = 0;
  for (const id in segs) $(id).onclick = e => { const b = e.target.closest('button'); if (!b || b.disabled) return; const v = segs[id] === 'seuil' ? +b.dataset.v : b.dataset.v; A.set({ [segs[id]]: v }, 'ui'); };
  { const ecb = document.querySelector('#sLayers [data-l="expo"]'); if (ecb && !A.EXPO) ecb.parentElement.hidden = true; }
  $('sLayers').onchange = e => { const k = e.target.dataset.l; S.layers[k] = e.target.checked; A.set({ layers: S.layers }, 'ui'); };
  $('sOp').oninput = e => A.set({ op: e.target.value / 100 }, 'drag');
  $('sEx').oninput = e => { const x = e.target.value / 10; $('exV').textContent = '×' + A.nf(x, 1); view.setExag(x); if (viewB) viewB.setExag(x); };
  $('sAlt').oninput = e => A.set({ alt: +e.target.value }, 'ui');
  $('bDim').onclick = () => { const m = view.mode === '3d' ? '2d' : '3d'; view.setMode(m); if (viewB) viewB.setMode(m); $('bDim').textContent = m === '3d' ? '3D' : '2D'; $('bDim').setAttribute('aria-pressed', m === '3d'); };
  $('bCut').onclick = () => { U.cutMode = !U.cutMode; $('bCut').classList.toggle('on', U.cutMode); U.toast(U.cutMode ? 'Coupe topographique : cliquez le point de départ sur le relief.' : ''); };
  $('cutClose').onclick = () => { S.cut = null; A.set({ cut: null }, 'cut'); };
  $('bReset').onclick = () => view.flyTo(home, 2200);

  /* ---------- outils et panneaux à la demande ---------- */
  const PANELS = ['layers', 'info'];
  function openPanel(id, on) {
    const el = $(id); if (on == null) on = el.hidden;
    if (on && innerWidth <= 900) PANELS.forEach(x => { if (x !== id) $(x).hidden = true; });
    el.hidden = !on; document.body.classList.toggle('open-' + id, on); railUI();
    if (on) $('pick').hidden = true;
    if (on && id === 'info') requestAnimationFrame(() => U.info());
  }
  U.openPanel = openPanel;
  function railUI() {
    const st = { layers: !$('layers').hidden, info: !$('info').hidden, cmp: S.mode === 'comparer', cut: U.cutMode || !!S.cut, legend: !$('legend').hidden, fs: document.body.classList.contains('fs') };
    document.querySelectorAll('#rail [data-r]').forEach(b => b.setAttribute('aria-pressed', !!st[b.dataset.r]));
  }
  U.railUI = railUI;
  function fullscreen(on) {
    document.body.classList.toggle('fs', on); $('fsExit').hidden = !on; A.untip();
    try { if (on && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {}); else if (!on && document.fullscreenElement) document.exitFullscreen().catch(() => {}); } catch (e) { }
    setTimeout(() => { mp.resize(); if (viewB) viewB.map.resize(); }, 60); railUI();
  }
  $('rail').onclick = e => {
    const b = e.target.closest('[data-r]'); if (!b) return; const r = b.dataset.r;
    if (space !== 'carte' && ['layers', 'info', 'cut', 'cmp'].includes(r)) go('carte');
    if (r === 'layers' || r === 'info') openPanel(r);
    else if (r === 'cmp') U.compare(S.mode !== 'comparer');
    else if (r === 'cut') { if (S.cut || U.cutMode) { U.cutMode = false; S.cut = null; A.set({ cut: null }, 'cut'); U.toast(''); } else $('bCut').click(); }
    else if (r === 'legend') { $('legend').hidden = !$('legend').hidden; }
    else if (r === 'fs') fullscreen(!document.body.classList.contains('fs'));
    railUI();
  };
  $('fsExit').onclick = () => fullscreen(false);
  addEventListener('keydown', e => { if (e.key === 'Escape') { if (document.body.classList.contains('fs')) fullscreen(false); else if (document.body.classList.contains('asking')) U.assistant(false); else if (space === 'donnees' || space === 'methode' || space === 'immersion') go(lastMapSpace); else if (S.mode === 'comparer' && !document.body.classList.contains('sout')) U.compare(false); } if ((e.key === 'f' || e.key === 'F') && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) fullscreen(!document.body.classList.contains('fs')); });
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && document.body.classList.contains('fs')) fullscreen(false); });
  document.querySelectorAll('[data-close-panel]').forEach(b => b.onclick = () => openPanel(b.dataset.closePanel, false));

  /* ---------- fiche rapide (exploration) ---------- */
  function pickCard() {
    const d = A.byCode[S.dep], i = A.ai(S.dep, S.alt), v = A.VARS[S.var]; if (i < 0) return;
    const raw = A.raw(S.dep, S.var, S.ti, i), ref = A.ref(S.dep, S.var, S.ti, i);
    $('pick').innerHTML = `<button class="ic" aria-label="Fermer" data-x>×</button><b>${A.esc(d.nom)} · tranche ${A.nf(S.alt)} m</b>
      <div class="pv">${A.esc(v.nom)} : <b>${A.nf(raw, v.d)} ${A.esc(v.u)}</b>${!A.noDelta(S.ti) && ref != null ? ` <span class="m">(${A.sg(raw - ref, v.d)} ${A.esc(v.u)} par rapport à la ${A.esc(A.refLabel(S.ti))})</span>` : ''}</div>
      <div class="m">${A.esc(A.tLabel(S.ti))}${A.isFut(S.ti) ? ' · ' + A.esc(S.scn) : ''} · valeur départementale de la tranche, pas une mesure locale</div>
      <button class="btn sm pri" data-pk="info">Voir le détail de ce lieu</button> <button class="btn sm" data-pk="ask">Poser une question sur ce lieu</button>`;
    $('pick').hidden = false;
  }
  $('pick').onclick = e => { if (e.target.closest('[data-x]')) $('pick').hidden = true; const g = e.target.closest('[data-pk]'); if (!g) return; $('pick').hidden = true;
    if (g.dataset.pk === 'info') { go('carte'); openPanel('info', true); }
    else { U.assistant(true); const P = S.station ? `à ${S.station}` : `${E.dans(E.place({ type: 'dep', code: S.dep }))} à ${A.nf(S.alt)} m`; Q.ask(`Combien de jours de neige ${P} en 2081-2100 ?`); } };

  /* ---------- accueil (v7) : une image, une idée ----------
     Trois moments ; le relief, l'altitude des 100 jours et la phrase changent ensemble. Tous les nombres viennent du moteur
     (E.seuil, E.pv), comme les réponses de l'assistant. À l'ouverture, la démonstration se joue une fois, puis s'arrête. */
  const HST = [['Fin du XXᵉ siècle', '1986-2005', () => ({ ti: A.NY })], ['2081-2100', 'émissions modérées', () => ({ ti: A.NY + 3, scn: 'RCP4.5' })], ['2081-2100', 'fortes émissions', () => ({ ti: A.NY + 3, scn: 'RCP8.5' })]];
  let hDemo = 0;
  const hIdx = () => S.ti === A.NY + 3 ? (S.scn === 'RCP4.5' ? 1 : 2) : 0;
  function heroUI() {
    const P = E.place({ type: 'all' }), k = [E.HK, 'RCP4.5|2081-2100', 'RCP8.5|2081-2100'], n = hIdx(), r = E.seuil(P, 100, k[n]), j = x => E.pv(P, 'jours', x, 1800), t = x => E.pv(P, 'temp', x, 1800);
    $('hAvant').textContent = n ? 'Dans les Alpes françaises, la neige ne tiendrait plus 100 jours par an qu\'à partir de' : 'Dans les Alpes françaises, à la fin du XXᵉ siècle, la neige tenait 100 jours par an à partir de';
    $('hAlt').innerHTML = `${A.nf(E.R.alt(r.alt))} <small>m</small>`;
    $('hApres').textContent = n ? `À 1 800 m : ${A.nf(j(k[n]))} jours de neige par an au lieu de ${A.nf(j(E.HK))}, et un hiver plus chaud de ${A.nf(E.R.t(t(k[n]) - t(E.HK)), 1)} °C.` : `À 1 800 m, on comptait ${A.nf(j(E.HK))} jours de neige par an.`;
    $('hSteps').innerHTML = HST.map((h, i) => `<button data-h="${i}" aria-pressed="${i === n}">${h[0]}<small>${h[1]}</small></button>`).join('');
    const sc = A.mapScale('jours', 'abs'); $('hLeg').innerHTML = `Sur le relief : 0 <i style="background:${A.grad(sc)}"></i> ${A.nf(sc.d[1])} jours de neige par an`;
    $('heroNote').textContent = 'Six départements. Neige naturelle, au moins 30 cm au sol. Moyennes de 20 ans d\'un ensemble de modèles, 1986-2005 et 2081-2100. Source : Copernicus C3S.';
  }
  const heroSet = i => A.set({ var: 'jours', rep: 'abs', stat: 'moy', ...HST[i][2]() }, 'accueil');
  $('hSteps').onclick = e => { const b = e.target.closest('[data-h]'); if (!b) return; hDemo = 2; heroSet(+b.dataset.h); const nb = $('hSteps').querySelector(`[data-h="${b.dataset.h}"]`); if (nb) nb.focus({ preventScroll: true }); };
  async function heroDemo() {
    if (hDemo || space !== 'accueil' || matchMedia('(prefers-reduced-motion:reduce)').matches) return; hDemo = 1;
    await U.settled(); await U.sleep(4200);
    if (hDemo === 1 && space === 'accueil') { hDemo = 2; heroSet(2); }
  }

  /* ---------- espaces ---------- */
  // v6 : accueil · carte (exploration, analyse du lieu, coupe, comparateur) · recit (5 étapes, soutenance)
  // · donnees (tous les graphiques commentés ; analyses avancées repliées) · methode. L'assistant est un panneau ouvert
  // depuis toutes les pages ; #questions l'ouvre sur la carte. Les anciennes adresses de la v4 et de la v5 restent valides.
  const SPACES = ['accueil', 'carte', 'recit', 'immersion', 'donnees', 'methode'];
  const ALIAS = { explorer: 'carte', territoires: 'carte', projections: 'carte', climat: 'recit', labo: 'donnees', analyses: 'donnees', questions: 'carte' };
  let space = null, lastMapSpace = 'carte';
  function applyMode(m) {
    const prevMode = S.mode; S.mode = m; document.body.dataset.mode = m;
    const story = m === 'recit', cmp = m === 'comparer';
    $('story').hidden = !story; $('storyNav').hidden = !story;
    $('cmpCtl').hidden = !cmp; $('cmpBar').hidden = !cmp || S.cmp.vue === 'diff'; $('cmpLabA').hidden = !cmp; $('cmpLabB').hidden = !cmp || S.cmp.vue === 'diff'; $('time').hidden = cmp;
    if (cmp && !S.cmp) S.cmp = cmpPreset(0);
    if (story && prevMode !== 'recit') ST.start(); else if (!story && prevMode === 'recit') ST.stop && ST.stop();
    if (prevMode !== m) A.set({ mode: m }, 'mode');
    railUI();
  }
  // comparateur : un outil de la carte
  U.compare = on => { if (space !== 'carte') go('carte'); if (on) { openPanel('layers', false); openPanel('info', false); if (!S.cmp) S.cmp = cmpPreset(0); } applyMode(on ? 'comparer' : 'explorer'); setTimeout(() => { mp.resize(); if (viewB && !$('mapB').hidden) viewB.map.resize(); }, 30); };
  // assistant : panneau latéral, sur toutes les pages
  U.assistant = on => {
    if (on == null) on = !document.body.classList.contains('asking');
    document.body.classList.toggle('asking', on); $('ask').hidden = !on; $('bAsk').setAttribute('aria-pressed', on);
    if (on) { openPanel('info', false); if (innerWidth > 900) setTimeout(() => $('qIn').focus(), 200); }
    setTimeout(() => { mp.resize(); if (viewB && !$('mapB').hidden) viewB.map.resize(); }, 30);
  };
  U.space = () => space;
  /* ---------- immersion 3D (v6.4) ----------
     L'immersion Cesium (../immersion/) est chargée dans un cadre au premier passage sur l'onglet, puis gardée en mémoire
     (rendu à la demande : quasi aucun calcul quand on revient sur la carte). Même origine que l'atlas : le jeton ion,
     restreint à github.io et localhost:8000, reste valide. Adresse : #immersion?station=chamonix|avoriaz|valthorens|alpedhuez|isola. */
  const IMM = [['chamonix', 'Chamonix', 'Chamonix Mont-Blanc'], ['avoriaz', 'Avoriaz', 'Avoriaz'], ['valthorens', 'Val Thorens', 'Val Thorens'], ['alpedhuez', "L'Alpe d'Huez", "L'Alpe d'Huez"], ['isola', 'Isola 2000', 'Isola 2000']];
  U.immId = nom => (IMM.find(x => x[2] === nom) || [])[0] || null;
  let imSt = null;
  const imUrl = id => '../immersion/#station=' + id;
  function imTabs() { $('imTabs').innerHTML = IMM.map(([id, n]) => `<button role="tab" data-im="${id}" aria-selected="${id === imSt}">${A.esc(n)}</button>`).join(''); $('imOut').href = imUrl(imSt); }
  function imHash() { if (space !== 'immersion') return; const h = '#immersion?station=' + imSt; if (location.hash !== h) { sharing = true; try { history.replaceState(null, '', h); } catch (e) { } setTimeout(() => sharing = false, 0); } }
  function imOpen(id) {
    if (!IMM.some(x => x[0] === id)) id = imSt || U.immId(S.station) || 'chamonix';
    const box = $('imFrame'); let fr = box.querySelector('iframe');
    if (!fr || id !== imSt) {
      if (fr) fr.remove();
      fr = document.createElement('iframe'); fr.title = 'Immersion 3D photoréaliste'; fr.allow = 'fullscreen'; fr.allowFullscreen = true; fr.src = imUrl(id);
      // le menu des stations de l'immersion recharge le cadre : on resynchronise les onglets et l'adresse
      fr.onload = () => { try { const s = new URLSearchParams(fr.contentWindow.location.hash.slice(1)).get('station'); if (s && s !== imSt && IMM.some(x => x[0] === s)) { imSt = s; imTabs(); imHash(); } } catch (e) { } };
      box.appendChild(fr);
    }
    imSt = id; imTabs(); imHash();
  }
  $('imTabs').onclick = e => { const b = e.target.closest('[data-im]'); if (b) imOpen(b.dataset.im); };
  let imNext = null;
  U.immersion = id => { if (space === 'immersion') imOpen(id); else { imNext = id; go('immersion'); } };
  function go(sp, fromHash) {
    if (sp === 'questions') U.assistant(true);
    sp = ALIAS[sp] || sp;
    if (!SPACES.includes(sp)) sp = 'accueil';
    if (sp === space) return;
    const prev = space; space = sp; document.body.dataset.space = sp; A.untip();
    if (!fromHash) { try { history.pushState(null, '', '#' + sp); } catch (e) { location.hash = sp; } }
    document.querySelectorAll('.spaces [data-space]').forEach(b => b.setAttribute('aria-current', b.dataset.space === sp ? 'page' : 'false'));
    const overlay = sp === 'donnees' || sp === 'methode' || sp === 'immersion';
    $('donnees').hidden = sp !== 'donnees'; $('methode').hidden = sp !== 'methode'; $('immersion').hidden = sp !== 'immersion';
    if (overlay) {
      if (sp === 'donnees') D.open(); else if (sp === 'methode') L.methode();
      else { const id = imNext || (fromHash ? new URLSearchParams(location.hash.split('?')[1] || '').get('station') : null); imNext = null; imOpen(id); }
      view.auto = false; U.stop && U.stop(); return;
    }
    lastMapSpace = sp;
    const hero = sp === 'accueil'; if (hero) { if (S.mode === 'comparer') applyMode('explorer'); heroSet(prev && hDemo ? hIdx() : 0); heroUI(); } else if (hDemo === 1) hDemo = 2;
    $('hero').hidden = false; $('hero').classList.toggle('gone', !hero); if (!hero) setTimeout(() => { if (space !== 'accueil') $('hero').hidden = true; }, 600);
    document.body.classList.toggle('intro', hero);
    $('pick').hidden = true;
    if (sp !== 'carte') { openPanel('info', false); openPanel('layers', false); if (U.cutMode) { U.cutMode = false; $('bCut').classList.remove('on'); U.toast(''); } if (S.cut) { S.cut = null; A.set({ cut: null }, 'cut'); } }
    applyMode(sp === 'recit' ? 'recit' : 'explorer');
    view.auto = hero; schedule({ ov: true });
    if (prev === 'accueil' && !hero) view.flyTo(home, 2600);
    if (hero && prev) view.flyTo(intro(), 3200);
    railUI();
    setTimeout(() => { mp.resize(); if (viewB && !$('mapB').hidden) viewB.map.resize(); }, 30);
  }
  window.GO = go; U.go = go;
  document.querySelector('.spaces').onclick = e => { const b = e.target.closest('[data-space]'); if (b) { e.preventDefault(); go(b.dataset.space); } };
  document.querySelectorAll('[data-go]').forEach(b => b.onclick = e => { e.preventDefault(); go(b.dataset.go); });
  document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => go(lastMapSpace));
  $('bAsk').onclick = () => U.assistant();
  $('askClose').onclick = () => U.assistant(false);
  addEventListener('hashchange', () => { if (sharing) return; readHash(); });

  /* ---------- modes Découvrir / Expert ---------- */
  function expertUI() {
    document.body.classList.toggle('expert', !!S.expert);
    document.querySelectorAll('.modes [data-mode]').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.mode === +!!S.expert)));
    if (!S.expert) { const p = {}; if (S.stat !== 'moy') p.stat = 'moy'; if (S.rep === 'pct' && S.mode !== 'recit') p.rep = 'delta'; if (Object.keys(p).length) A.set(p, 'ui'); }
    try { localStorage.setItem('alpes2100.expert', S.expert ? '1' : '0'); } catch (e) { }
  }
  document.querySelector('.modes').onclick = e => { const b = e.target.closest('[data-mode]'); if (b) A.set({ expert: b.dataset.mode === '1' }, 'ui'); };

  /* ---------- liens partageables : #carte?v=jours&r=abs&s=RCP8.5&t=57&d=73&a=1800 ; #questions?q=... ---------- */
  let sharing = false, shareT = 0;
  const KEYS = { v: 'var', r: 'rep', s: 'scn', t: 'ti', d: 'dep', a: 'alt', n: 'seuil', st: 'station', l: 'lisse', p: 'pal' };
  const cmpEnc = c => ['A', 'B'].map(k => [c[k].ti, c[k].scn, c[k].var, c[k].rep].join('.')).join('_') + '_' + (c.vue || 'rideau');
  const cmpDec = x => { const [a, b, vue] = String(x).split('_'), side = t => { const [ti, scn, v, rep] = (t || '').split('.'); return { ti: +ti, scn, var: v, rep, stat: 'moy', lisse: false }; };
    const c = { A: side(a), B: side(b), split: .5, vue: vue === 'diff' ? 'diff' : 'rideau', preset: -1 };
    return ['A', 'B'].every(k => c[k].ti >= 0 && c[k].ti < A.NT() + 2 && A.VARS[c[k].var] && ['RCP4.5', 'RCP8.5'].includes(c[k].scn) && ['abs', 'delta', 'pct'].includes(c[k].rep)) ? fixCmp(c) : null; };
  A.share = () => {
    if (space !== 'carte' && space !== 'recit') return location.href;
    const q = new URLSearchParams(); for (const k in KEYS) { let v = S[KEYS[k]]; if (k === 'l') v = v ? 1 : 0; if (k === 'p' && v === 'neige') v = null; if (v != null && v !== '') q.set(k, v); }
    if (S.mode === 'comparer') q.set('cmp', cmpEnc(S.cmp)); if (S.expert) q.set('x', '1'); if (A.EXPO && !S.layers.expo) q.set('e', '0');
    const h = '#' + space + '?' + q.toString();
    if (location.hash !== h) { sharing = true; try { history.replaceState(null, '', h); } catch (e) { } setTimeout(() => sharing = false, 0); }
    return location.href;
  };
  function shareSoon() { clearTimeout(shareT); shareT = setTimeout(A.share, 400); }
  function readHash() {
    const h = decodeURIComponent(location.hash.slice(1)), [sp, qs] = h.split('?'), q = new URLSearchParams(qs || '');
    if (q.get('x') === '1' && !S.expert) A.set({ expert: true }, 'hash');
    go(sp || 'accueil', true);
    if (sp === 'immersion' && q.get('station') && q.get('station') !== imSt) imOpen(q.get('station'));
    const p = {};
    for (const k in KEYS) if (q.has(k)) { const v = q.get(k), key = KEYS[k]; p[key] = key === 'lisse' ? v === '1' : ['ti', 'alt', 'seuil'].includes(key) ? +v : v; }
    if (p.var && !A.VARS[p.var]) delete p.var; if (p.dep && !A.byCode[p.dep]) delete p.dep; if (p.scn && !['RCP4.5', 'RCP8.5'].includes(p.scn)) delete p.scn;
    if (p.ti != null && !(p.ti >= 0 && p.ti < A.NT() + 2)) delete p.ti; if (p.rep && !['abs', 'delta', 'pct'].includes(p.rep)) delete p.rep;
    if (p.pal && !['neige', 'contraste'].includes(p.pal)) delete p.pal;
    if (q.has('e') && A.EXPO && S.layers.expo !== (q.get('e') !== '0')) { S.layers.expo = q.get('e') !== '0'; p.layers = S.layers; }
    if (Object.keys(p).length) A.set(p, 'hash');
    if (q.has('cmp') || sp === 'projections') { const c = q.get('cmp') && q.get('cmp') !== '1' ? cmpDec(q.get('cmp')) : null; if (c) S.cmp = c; U.compare(true); }
    if ((sp === 'questions') && q.get('q')) setTimeout(() => Q.ask(q.get('q')), 400);
  }
  $('tScn').onclick = e => { const b = e.target.closest('button'); if (b) A.set({ scn: b.dataset.v }, 'ui'); };
  $('bAnim').onclick = () => U.animSeuil();
  $('bLink').onclick = () => { const u = A.share(); navigator.clipboard && navigator.clipboard.writeText(u).then(() => U.toast('Lien de cette vue copié.'), () => U.toast(u)); };
  $('bFiche').onclick = () => U.fiche();

  /* ---------- comparateur (v6) ----------
     Six comparaisons prêtes, des réglages avancés repliés. Règles : le scénario n'existe que pour le futur ; « l'écart »
     n'existe pas pour une période de référence ; deux cartes de la même variable et de la même représentation partagent
     la même échelle ; la carte de différence (droite − gauche) exige la même variable et la même famille de données
     (réanalyse avec réanalyse, simulations avec simulations). */
  const side = (ti, scn = 'RCP8.5', v = 'jours', rep = 'abs') => ({ ti, scn, var: v, rep, stat: 'moy', lisse: false });
  const PRESETS = [
    { t: 'Fin du XXᵉ siècle → 2081-2100, fortes émissions', d: 'Ce que deviendrait la neige au sol en fin de siècle si les émissions continuaient d\'augmenter.', A: side(A.NY), B: side(A.NY + 3) },
    { t: 'Émissions modérées ou fortes, 2081-2100', d: 'Même période, deux niveaux d\'émissions : l\'écart est ce qui dépend encore de nos choix.', A: side(A.NY + 3, 'RCP4.5'), B: side(A.NY + 3, 'RCP8.5') },
    { t: '2041-2060 → 2081-2100, fortes émissions', d: 'La seconde moitié du siècle : la baisse se poursuit-elle ?', A: side(A.NY + 2), B: side(A.NY + 3) },
    { t: 'Passé : 1961-1991 → 1985-2015', d: 'Deux moyennes de 30 saisons de la réanalyse : le changement déjà enregistré, sans projection.', A: side(A.NY + 4), B: side(A.NY + 5) },
    { t: 'Neige au sol et réchauffement, 2081-2100', d: 'À gauche les jours de neige perdus, à droite le réchauffement de l\'hiver : deux variables, deux échelles.', A: side(A.NY + 3, 'RCP8.5', 'jours', 'delta'), B: side(A.NY + 3, 'RCP8.5', 'temp', 'delta') },
    { t: 'Remontée du seuil des 100 jours', d: 'Carte de différence 2081-2100 − 1986-2005 (fortes émissions). Rayures blanches : les 100 jours n\'y sont plus atteints.', A: side(A.NY), B: side(A.NY + 3), vue: 'diff', seuil: 100 }
  ];
  function cmpPreset(k) { const p = PRESETS[k]; return { A: { ...p.A }, B: { ...p.B }, split: S.cmp ? S.cmp.split : .5, vue: p.vue || 'rideau', preset: k }; }
  const fam = ti => A.isU(ti) ? 'u' : 'm';
  U.diffOk = c => c.A.var !== c.B.var ? 'Les deux cartes montrent des variables différentes : une différence n\'aurait pas d\'unité commune.'
    : fam(c.A.ti) !== fam(c.B.ti) ? 'Réanalyse et simulations ne se soustraient pas : deux sources, deux références (1961-1991 et 1986-2005). Gardez le rideau.'
    : c.A.ti === c.B.ti && (c.A.scn === c.B.scn || !A.isFut(c.A.ti)) && c.A.stat === c.B.stat ? 'Les deux cartes sont identiques : la différence vaudrait zéro partout.' : '';
  function fixCmp(c) {
    ['A', 'B'].forEach(k => { const x = c[k]; if (x.var === 'temp' && x.rep === 'pct') x.rep = 'delta'; if (A.noDelta(x.ti) && x.rep !== 'abs') x.rep = 'abs'; if (!A.isModel(x.ti)) x.stat = 'moy'; x.lisse = false; });
    if (c.vue === 'diff' && U.diffOk(c)) c.vue = 'rideau';
    return c;
  }
  const tOpts = sel => `<optgroup label="Passé reconstitué (réanalyse), moyennes de 30 saisons"><option value="${A.NY + 4}" ${+sel === A.NY + 4 ? 'selected' : ''}>1961-1991 (saisons 1961-1962 à 1990-1991)</option><option value="${A.NY + 5}" ${+sel === A.NY + 5 ? 'selected' : ''}>1985-2015 (saisons 1985-1986 à 2014-2015)</option></optgroup>
    <optgroup label="Simulations, moyennes de 20 ans"><option value="${A.NY}" ${+sel === A.NY ? 'selected' : ''}>1986-2005 (fin du XXᵉ siècle, référence)</option>${A.PER.map((p, k) => `<option value="${A.NY + 1 + k}" ${+sel === A.NY + 1 + k ? 'selected' : ''}>${A.PERL[p]}</option>`).join('')}</optgroup>
    <optgroup label="Une saison isolée (variabilité, pas tendance)">${A.YEARS.map((y, i) => `<option value="${i}" ${+sel === i ? 'selected' : ''}>Saison ${A.saison(y)}</option>`).join('')}</optgroup>`;
  const sideLab = x => `${A.VARS[x.var].court}${x.rep === 'delta' ? ' (écart)' : x.rep === 'pct' ? ' (écart en %)' : ''} · ${A.tLabel(x.ti, false)}${A.isFut(x.ti) ? ' · ' + A.SCN[x.scn] : ''}`;
  function cmpUI() {
    const c = S.cmp, why = U.diffOk(c);
    const sel = (s, k, opts, dis, lab) => `<label>${lab}<select data-s="${s}" data-k="${k}" ${dis ? `disabled title="${A.esc(dis)}"` : ''}>${opts}</select></label>`;
    const sideUI = s => { const x = c[s], fut = A.isFut(x.ti), nd = A.noDelta(x.ti);
      return `<div class="cside"><h3>${s === 'A' ? 'Carte de gauche' : 'Carte de droite'}</h3>
        ${sel(s, 'var', Object.keys(A.VARS).map(v => `<option value="${v}" ${x.var === v ? 'selected' : ''}>${A.VARS[v].nom}</option>`).join(''), '', 'Variable')}
        ${sel(s, 'ti', tOpts(x.ti), '', 'Période')}
        ${sel(s, 'rep', `<option value="abs" ${x.rep === 'abs' ? 'selected' : ''}>Valeur</option><option value="delta" ${x.rep === 'delta' ? 'selected' : ''} ${nd ? 'disabled' : ''}>Écart à ${A.esc(A.tLabel(A.refTi(x.ti), false))}</option>${x.var !== 'temp' && S.expert ? `<option value="pct" ${x.rep === 'pct' ? 'selected' : ''} ${nd ? 'disabled' : ''}>Écart en %</option>` : ''}`, '', 'Afficher')}
        ${sel(s, 'scn', `<option value="RCP4.5" ${x.scn === 'RCP4.5' ? 'selected' : ''}>Émissions modérées (RCP4.5)</option><option value="RCP8.5" ${x.scn === 'RCP8.5' ? 'selected' : ''}>Fortes émissions (RCP8.5)</option>`, fut ? '' : 'Sans objet : le scénario ne concerne que les périodes futures', 'Émissions')}
        ${S.expert && A.isModel(x.ti) ? sel(s, 'stat', ['moy', 'q10', 'q90'].map(k => `<option value="${k}" ${x.stat === k ? 'selected' : ''}>${A.STAT[k]}</option>`).join(''), '', 'Statistique') : ''}</div>`; };
    // indicateurs : moyenne de la variable sur la surface des six départements, et surface au-dessus du seuil quand c'est la variable affichée
    const a = { ...S, ...c.A }, b = { ...S, ...c.B }, ma = A.surfMean({ ...a, shown: 1 }), mb = A.surfMean({ ...b, shown: 1 }), Va = A.VARS[a.var], Vb = A.VARS[b.var];
    const u = (x, V) => x.rep === 'pct' ? '%' : V.u, what = x => x.rep === 'abs' ? 'valeur' : 'écart';
    let stat = `Moyenne de ce qui est affiché, sur la surface des six départements : <b>${A.nf(ma, Va.d)} ${u(a, Va)}</b> à gauche (${what(a)}), <b>${A.nf(mb, Vb.d)} ${u(b, Vb)}</b> à droite (${what(b)})`;
    stat += a.var === b.var && a.rep === b.rep ? `, soit <b>${A.sg(mb - ma, Va.d)} ${u(a, Va)}</b>.` : '.';
    // v6.1 : résultat concret mis en avant, toujours accompagné de la période, du scénario, du seuil et de la méthode
    let ksurf = '';
    if (a.var === 'jours' && b.var === 'jours') { const sa = A.surfSeuil(a), sb = A.surfSeuil(b), sl = x => `${A.tLabel(x.ti, false)}${A.isFut(x.ti) ? ', ' + A.SCN[x.scn] : A.isU(x.ti) ? ', réanalyse' : ', simulations'}${A.isModel(x.ti) && x.stat !== 'moy' ? ', ' + A.STAT[x.stat] : ''}`;
      ksurf = `<div class="ksurf"><div class="kn">${A.nf(sa.km2)} km² → ${A.nf(sb.km2)} km²${sa.km2 > 0 ? `<em>${A.sg((sb.km2 - sa.km2) / sa.km2 * 100)} %</em>` : ''}</div>
        <p>Surface des six départements où la neige tient au moins <b>${S.seuil} jours</b> par an (au moins 30 cm au sol) : ${A.esc(sl(a))} à gauche, ${A.esc(sl(b))} à droite.</p>
        <details class="cmet" ${cmpUI.met ? 'open' : ''}><summary>Comment cette surface est calculée</summary><p>Chaque pixel du MNT Copernicus (90 m) reçoit la valeur de sa tranche de 100 m dans son département ; on additionne les pixels qui atteignent le seuil. Ordre de grandeur, pas une cartographie locale.</p></details></div>`; }
    if (fam(a.ti) !== fam(b.ti)) stat += ' <span class="w">Attention : réanalyse d\'un côté, simulations de l\'autre ; les valeurs absolues ne se raccordent pas exactement.</span>';
    const pr = c.preset >= 0 ? PRESETS[c.preset] : null;
    $('cmpCtl').innerHTML = `<button class="ic cx" data-cx aria-label="Fermer la comparaison" title="Fermer la comparaison">×</button>
      <div class="cq"><div class="presets" role="group" aria-label="Comparaisons prêtes">${PRESETS.map((p, k) => `<button data-p="${k}" aria-pressed="${c.preset === k}">${A.esc(p.t)}</button>`).join('')}</div>
      <p class="cdesc">${pr ? A.esc(pr.d) : 'Comparaison personnalisée.'}</p></div>
      <div class="cvue"><div class="seg mini" id="cVue" role="group" aria-label="Mode de comparaison"><button data-v="rideau" aria-pressed="${c.vue !== 'diff'}">Deux cartes</button><button data-v="diff" aria-pressed="${c.vue === 'diff'}" ${why ? `disabled title="${A.esc(why)}"` : ''}>Différence</button></div>${why && c.vue !== 'diff' ? `<span class="m">${A.esc(why)}</span>` : ''}</div>
      <div class="cres">${ksurf}</div><div class="stat">${stat}</div>
      <details class="cadv" ${cmpUI.open ? 'open' : ''}><summary>Réglages avancés</summary><div class="cgrid">${sideUI('A')}${sideUI('B')}</div></details>`;
    $('cmpCtl').querySelector('.cadv').ontoggle = e => { cmpUI.open = e.target.open; };
    const met = $('cmpCtl').querySelector('.cmet'); if (met) met.ontoggle = e => { cmpUI.met = e.target.open; };
    $('cmpLabA').textContent = c.vue === 'diff' ? `Différence : ${sideLab(c.B)} moins ${sideLab(c.A)}` : sideLab(c.A);
    $('cmpLabB').textContent = sideLab(c.B);
    $('cmpBar').hidden = c.vue === 'diff'; $('cmpLabB').hidden = c.vue === 'diff';
    $('cmpBar').style.left = (c.split * 100) + '%'; clipB();
  }
  $('cmpCtl').onchange = e => { const s = e.target.dataset.s, k = e.target.dataset.k; if (!s) return; S.cmp[s][k] = k === 'ti' ? +e.target.value : e.target.value; S.cmp.preset = -1; fixCmp(S.cmp); A.set({ cmp: S.cmp }, 'ui'); };
  $('cmpCtl').onclick = e => {
    if (e.target.closest('[data-cx]')) { U.compare(false); return; }
    const v = e.target.closest('#cVue [data-v]'); if (v && !v.disabled) { S.cmp.vue = v.dataset.v; A.set({ cmp: S.cmp }, 'ui'); return; }
    const b = e.target.closest('[data-p]'); if (!b) return; const k = +b.dataset.p;
    S.cmp = cmpPreset(k); A.set(PRESETS[k].seuil ? { cmp: S.cmp, seuil: PRESETS[k].seuil } : { cmp: S.cmp }, 'ui');
  };
  // le bandeau du comparateur est posé sous les cartes : sa hauteur réelle fixe le bas du cadre
  new ResizeObserver(() => { const h = $('cmpCtl').offsetHeight; if (h) document.body.style.setProperty('--cmph', h + 'px'); }).observe($('cmpCtl'));
  U.cmpPresets = PRESETS; U.fixCmp = fixCmp;
  const cb = $('cmpBar'); let cdrag = false;
  const setSplit = x => { S.cmp.split = Math.max(.02, Math.min(.98, x)); cb.style.left = (S.cmp.split * 100) + '%'; cb.setAttribute('aria-valuenow', Math.round(S.cmp.split * 100)); clipB(); };
  cb.onpointerdown = e => { cdrag = true; cb.setPointerCapture(e.pointerId); };
  cb.onpointermove = e => { if (cdrag) setSplit(e.clientX / innerWidth); };
  cb.onpointerup = () => cdrag = false;
  cb.onkeydown = e => { const k = { ArrowLeft: -.03, ArrowRight: .03 }[e.key]; if (k) setSplit(S.cmp.split + k); };


  /* ---------- lancement ---------- */
  document.body.dataset.mode = 'explorer';
  try { S.expert = localStorage.getItem('alpes2100.expert') === '1'; if (localStorage.getItem('alpes2100.pal') === 'contraste') S.pal = 'contraste'; } catch (e) { }
  U.buildTimeline(); U.buildSearch(); L.init(); D.init(); ST.init(); Q.init();
  if (innerWidth <= 900) $('legend').hidden = true;
  // écran étroit : le choix Découvrir / Expert quitte la barre du haut pour la tête du panneau Couches
  if (innerWidth <= 1180) $('layers').querySelector('.pb').prepend(document.querySelector('.modes'));
  syncControls(); U.legend(); U.info(); railUI(); expertUI();
  view.overlay(S); M.compose(S, view);
  readHash();
  // pages sans carte (données, méthode, immersion) : affichées dès que les données sont prêtes, sans attendre le relief
  let revealed = false; const reveal = () => { if (revealed) return; revealed = true; bar.style.width = '100%'; setTimeout(() => { const b = $('boot'); b.style.opacity = 0; b.style.pointerEvents = 'none'; setTimeout(() => b.remove(), 950); }, 100); };
  if (['donnees', 'methode', 'immersion'].includes(space)) reveal();
  mp.once('idle', reveal); setTimeout(reveal, space === 'accueil' ? 9000 : 5000);
  mp.on('error', e => { if (e && e.error && !/atlas:|clim:|ortho:|mapterhorn/.test(String(e.error.message || ''))) console.warn('carte :', e.error.message || e.error); });
  // mouvement de caméra d'ouverture : de l'arc alpin entier vers les Alpes du Nord
  view.ready.then(() => {
    if (space === 'accueil') { view.auto = true; heroDemo(); }
    else if (space === 'carte' || space === 'questions') view.flyTo(home, 3200);
  });
})();
