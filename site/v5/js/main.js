/* Alpes 2100 v5 : démarrage, espaces (#accueil, #questions, #carte, #recit, #analyses en mode Expert, #methode), liens partageables et orchestration */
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
  const home = { x: 600, y: 860, d: 1180, yaw: -0.18, tilt: 0.66 };
  // accueil : vue rasante sur les Alpes du Nord, du Vercors au Mont-Blanc, avec le ciel en haut de l'écran
  const intro = () => { const c = M.toPx(6.55, 45.32); return { x: c[0], y: c[1], d: 760, yaw: 0.42, tilt: 0.49 }; };
  view.cam = { x: 640, y: 980, d: 1900, yaw: -0.55, tilt: 0.95 };
  U.buildMarkers(view);
  view.onFrame = () => { U.placeMarkers(view); scaleBar(); };
  view.onHover = U.hover;
  view.onClick = e => { const wasCut = U.cutMode; const ok = U.click(e); if (wasCut || U.cutMode || !ok) return; if (space === 'carte' && !$('info').hidden) U.info(); else if (space === 'carte' || space === 'questions' || space === 'accueil') pickCard(); };
  $('map').addEventListener('mouseleave', A.untip);
  // boussole et échelle
  const comp = document.createElement('div'); comp.className = 'compass';
  comp.innerHTML = `<button id="cN" aria-label="Orienter au nord" title="Nord en haut"><svg width="16" height="16" viewBox="0 0 16 16"><path d="M8 1l3 7H5z" fill="#f08a4b"/><path d="M8 15l-3-7h6z" fill="#e9edf1"/></svg></button><button id="cZi" aria-label="Zoom avant" title="Zoom avant">+</button><button id="cZo" aria-label="Zoom arrière" title="Zoom arrière">−</button><button id="cRl" aria-label="Pivoter à gauche" title="Pivoter à gauche">⟲</button><button id="cRr" aria-label="Pivoter à droite" title="Pivoter à droite">⟳</button><button id="cTu" aria-label="Incliner davantage" title="Incliner">⤒</button><button id="cTd" aria-label="Redresser" title="Redresser">⤓</button><button id="cHome" aria-label="Vue d'ensemble" title="Vue d'ensemble"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 11l9-7 9 7M5 10v10h14V10"/></svg></button>`;
  $('app').appendChild(comp);
  const sb = document.createElement('div'); sb.className = 'scalebar'; $('app').appendChild(sb);
  const ncomp = comp.querySelector('#cN svg'), mp = view.map;
  const stopAuto = () => { view.auto = false; };
  $('cN').onclick = () => { stopAuto(); mp.easeTo({ bearing: 0, duration: 800 }); };
  $('cZi').onclick = () => { stopAuto(); mp.zoomIn({ duration: 400 }); }; $('cZo').onclick = () => { stopAuto(); mp.zoomOut({ duration: 400 }); };
  $('cRl').onclick = () => { stopAuto(); mp.easeTo({ bearing: mp.getBearing() - 30, duration: 600 }); }; $('cRr').onclick = () => { stopAuto(); mp.easeTo({ bearing: mp.getBearing() + 30, duration: 600 }); };
  $('cTu').onclick = () => { stopAuto(); mp.easeTo({ pitch: Math.min(80, mp.getPitch() + 10), duration: 500 }); }; $('cTd').onclick = () => { stopAuto(); mp.easeTo({ pitch: Math.max(0, mp.getPitch() - 10), duration: 500 }); };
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
    viewB = new M.View(el, { passive: true });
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
    if (pend.ov) { view.overlay(S); if (viewB && !$('mapB').hidden) viewB.overlay(S); }
    if (pend.tex) {
      if (S.mode === 'comparer') { M.compose({ ...S, ...S.cmp.A }, view); showB(true); M.compose({ ...S, ...S.cmp.B }, viewB); }
      else { M.compose(S, view); showB(false); }
    }
    pend = {};
  }
  A.compose = schedule;

  /* ---------- réactions à l'état ---------- */
  const segs = { sVar: 'var', sMode: 'rep', sScn: 'scn', sStat: 'stat', sSeuil: 'seuil', pVar: 'pvar', tScn: 'scn' };
  function syncControls() {
    for (const id in segs) $(id).querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v) === String(S[segs[id]])));
    $('sMode').querySelector('[data-v=pct]').disabled = S.var === 'temp';
    const fut = S.ti > A.NY; $('sScn').querySelectorAll('button').forEach(b => b.style.opacity = fut ? 1 : .55); $('sStat').querySelectorAll('button').forEach(b => b.disabled = S.ti < A.NY);
    U.timeUI();
  }
  A.on((p, src) => {
    if ('var' in p && S.var === 'temp' && S.rep === 'pct') S.rep = 'delta';
    if ('station' in p && S.station && src !== 'story' && src !== 'question' && space === 'carte') openPanel('info', true);
    if ('expert' in p) expertUI();
    shareSoon();
    if ('cut' in p) railUI();
    const texKeys = ['var', 'rep', 'scn', 'stat', 'seuil', 'ti', 'layers', 'cmp', 'mode'];
    const ovKeys = ['dep', 'layers', 'cut', 'mode'];
    const needTex = texKeys.some(k => k in p), needOv = ovKeys.some(k => k in p);
    if ('op' in p) { view.climOpacity(S.layers.data, S.op); if (viewB) viewB.climOpacity(S.layers.data, S.op); }
    if (needTex || needOv) schedule({ tex: needTex, ov: needOv });
    if ('dep' in p && S.alt != null) { const d = A.byCode[S.dep]; if (!d.alts.includes(S.alt)) S.alt = Math.max(d.alts[0], Math.min(d.alts[d.alts.length - 1], S.alt)); }
    syncControls(); U.legend();
    if ('layers' in p || 'mode' in p) U.placeMarkers(view);
    if (!panelRaf) panelRaf = requestAnimationFrame(() => { panelRaf = 0; U.info(); heroKpis(); U.drawCut(); window.L && L.refresh && L.refresh(); window.ST && ST.refresh && ST.refresh(); if (S.mode === 'comparer') cmpUI(); if (!$('pick').hidden) pickCard(); });
  });
  let panelRaf = 0;
  for (const id in segs) $(id).onclick = e => { const b = e.target.closest('button'); if (!b || b.disabled) return; const v = segs[id] === 'seuil' ? +b.dataset.v : b.dataset.v; A.set({ [segs[id]]: v }, 'ui'); };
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
  addEventListener('keydown', e => { if (e.key === 'Escape') { if (document.body.classList.contains('fs')) fullscreen(false); else if (space === 'analyses' || space === 'methode') go(lastMapSpace); else if (S.mode === 'comparer' && !document.body.classList.contains('sout')) U.compare(false); } if ((e.key === 'f' || e.key === 'F') && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) fullscreen(!document.body.classList.contains('fs')); });
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && document.body.classList.contains('fs')) fullscreen(false); });
  document.querySelectorAll('[data-close-panel]').forEach(b => b.onclick = () => openPanel(b.dataset.closePanel, false));
  $('heroClose').onclick = () => go('carte');

  /* ---------- fiche rapide (exploration) ---------- */
  function pickCard() {
    const d = A.byCode[S.dep], i = A.ai(S.dep, S.alt), v = A.VARS[S.var]; if (i < 0) return;
    const raw = A.raw(S.dep, S.var, S.ti, i), ref = A.ref(S.dep, S.var, S.ti, i);
    $('pick').innerHTML = `<button class="ic" aria-label="Fermer" data-x>×</button><b>${A.esc(d.nom)} · tranche ${A.nf(S.alt)} m</b>
      <div class="pv">${A.esc(v.nom)} : <b>${A.nf(raw, v.d)} ${A.esc(v.u)}</b>${S.ti !== A.NY && ref != null ? ` <span class="m">(${A.sg(raw - ref, v.d)} ${A.esc(v.u)} par rapport à la ${A.esc(A.refLabel(S.ti))})</span>` : ''}</div>
      <div class="m">${A.esc(A.tLabel(S.ti))}${S.ti > A.NY ? ' · ' + A.esc(S.scn) : ''} · valeur départementale de la tranche, pas une mesure locale</div>
      <button class="btn sm pri" data-pk="info">Voir le détail de ce lieu</button> <button class="btn sm" data-pk="ask">Poser une question sur ce lieu</button>`;
    $('pick').hidden = false;
  }
  $('pick').onclick = e => { if (e.target.closest('[data-x]')) $('pick').hidden = true; const g = e.target.closest('[data-pk]'); if (!g) return; $('pick').hidden = true;
    if (g.dataset.pk === 'info') { go('carte'); openPanel('info', true); }
    else { go('questions'); const P = S.station ? `à ${S.station}` : `${E.dans(E.place({ type: 'dep', code: S.dep }))} à ${A.nf(S.alt)} m`; Q.ask(`Combien de jours de neige ${P} en 2081-2100 ?`); } };

  /* ---------- accueil ---------- */
  function heroKpis() {
    if (heroKpis.done) return; heroKpis.done = 1;
    const P = E.place({ type: 'all' }), F4 = 'RCP4.5|2081-2100', F8 = 'RCP8.5|2081-2100', j = k => E.pv(P, 'jours', k, 1800), t = k => E.pv(P, 'temp', k, 1800);
    const s0 = E.seuil(P, 100, E.HK), s4 = E.seuil(P, 100, F4), s8 = E.seuil(P, 100, F8), al = r => r && r.alt != null ? A.nf(E.R.alt(r.alt)) + ' m' : '–';
    $('heroKpis').innerHTML = `<div class="k"><div class="t">Jours de neige au sol à 1 800 m</div><div class="n">${A.nf(j(E.HK))} <small>→</small> <span class="c45">${A.nf(j(F4))}</span> <small>ou</small> <span class="c85">${A.nf(j(F8))}</span></div><div class="t">jours par an, au moins 30 cm de neige naturelle</div></div>
      <div class="k"><div class="t">Altitude où la neige tient 100 jours</div><div class="n">${al(s0)} <small>→</small> <span class="c45">${al(s4)}</span> <small>ou</small> <span class="c85">${al(s8)}</span></div><div class="t">repère classique pour le ski</div></div>
      <div class="k"><div class="t">Réchauffement de l'hiver à 1 800 m</div><div class="n"><span class="c45">${A.sg(E.R.t(t(F4) - t(E.HK)), 1)}</span> <small>ou</small> <span class="c85">${A.sg(E.R.t(t(F8) - t(E.HK)), 1)} °C</span></div><div class="t">température moyenne de novembre à avril</div></div>`;
    $('heroNote').innerHTML = `Alpes françaises (6 départements), fin du XXᵉ siècle (1986-2005) → 2081-2100, avec des <span class="c45">émissions modérées</span> ou de <span class="c85">fortes émissions</span>. Moyennes de 20 ans d'un ensemble de modèles. Source : Copernicus C3S.`;
  }

  /* ---------- espaces ---------- */
  // accueil (présentation) · questions (assistant) · carte (exploration, analyse du lieu, coupe, rideau de comparaison)
  // recit (5 étapes, mode soutenance) · analyses (mode Expert) · methode ; les anciennes adresses de la v4 restent valides
  const SPACES = ['accueil', 'questions', 'carte', 'recit', 'analyses', 'methode'];
  const ALIAS = { explorer: 'carte', territoires: 'carte', projections: 'carte', climat: 'recit', labo: 'analyses' };
  let space = null, lastMapSpace = 'carte';
  function applyMode(m) {
    const prevMode = S.mode; S.mode = m; document.body.dataset.mode = m;
    const story = m === 'recit', cmp = m === 'comparer';
    $('story').hidden = !story; $('storyNav').hidden = !story;
    $('cmpCtl').hidden = !cmp; $('cmpBar').hidden = !cmp; $('cmpLabA').hidden = !cmp; $('cmpLabB').hidden = !cmp; $('time').hidden = cmp;
    if (cmp && !S.cmp) S.cmp = { A: { var: 'jours', rep: 'abs', scn: 'RCP8.5', stat: 'moy', ti: A.NY }, B: { var: 'jours', rep: 'abs', scn: 'RCP8.5', stat: 'moy', ti: A.NY + 3 }, split: .5 };
    if (story && prevMode !== 'recit') ST.start(); else if (!story && prevMode === 'recit') ST.stop && ST.stop();
    if (prevMode !== m) A.set({ mode: m }, 'mode');
    railUI();
  }
  // rideau de comparaison : un outil de la carte (ex-espace Projections)
  U.compare = on => { if (space !== 'carte') go('carte'); if (on) { openPanel('layers', false); openPanel('info', false); } applyMode(on ? 'comparer' : 'explorer'); setTimeout(() => { mp.resize(); if (viewB && !$('mapB').hidden) viewB.map.resize(); }, 30); };
  function go(sp, fromHash) {
    sp = ALIAS[sp] || sp;
    if (!SPACES.includes(sp)) sp = 'accueil';
    if (sp === 'analyses' && !S.expert) A.set({ expert: true }, 'ui');
    if (sp === space) return;
    const prev = space; space = sp; document.body.dataset.space = sp; A.untip();
    if (!fromHash) { try { history.pushState(null, '', '#' + sp); } catch (e) { location.hash = sp; } }
    document.querySelectorAll('.spaces [data-space]').forEach(b => b.setAttribute('aria-current', b.dataset.space === sp ? 'page' : 'false'));
    const overlay = sp === 'analyses' || sp === 'methode';
    $('ask').hidden = sp !== 'questions';
    $('labo').hidden = sp !== 'analyses'; $('methode').hidden = sp !== 'methode';
    if (overlay) { if (sp === 'analyses') L.open(); else L.methode(); view.auto = false; return; }
    lastMapSpace = sp;
    const hero = sp === 'accueil';
    $('hero').hidden = false; $('hero').classList.toggle('gone', !hero); if (!hero) setTimeout(() => { if (space !== 'accueil') $('hero').hidden = true; }, 600);
    document.body.classList.toggle('intro', hero);
    $('ask').hidden = sp !== 'questions';
    $('pick').hidden = true;
    if (sp !== 'carte') { openPanel('info', false); openPanel('layers', false); if (U.cutMode) { U.cutMode = false; $('bCut').classList.remove('on'); U.toast(''); } if (S.cut) { S.cut = null; A.set({ cut: null }, 'cut'); } }
    applyMode(sp === 'recit' ? 'recit' : 'explorer');
    if (sp === 'questions') setTimeout(() => { if (innerWidth > 900) $('qIn').focus(); }, 300);
    view.auto = hero;
    if (prev === 'accueil' && !hero) view.flyTo(home, 2600);
    if (hero && prev) view.flyTo(intro(), 3200);
    railUI();
    setTimeout(() => { mp.resize(); if (viewB && !$('mapB').hidden) viewB.map.resize(); }, 30);
  }
  window.GO = go; U.go = go;
  document.querySelector('.spaces').onclick = e => { const b = e.target.closest('[data-space]'); if (b) { e.preventDefault(); go(b.dataset.space); } };
  document.querySelectorAll('[data-go]').forEach(b => b.onclick = () => go(b.dataset.go));
  document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => go(lastMapSpace));
  $('lClose').onclick = () => go(lastMapSpace);
  addEventListener('hashchange', () => { if (sharing) return; readHash(); });

  /* ---------- modes Découvrir / Expert ---------- */
  function expertUI() {
    document.body.classList.toggle('expert', !!S.expert);
    document.querySelectorAll('.modes [data-mode]').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.mode === +!!S.expert)));
    if (!S.expert) { const p = {}; if (S.stat !== 'moy') p.stat = 'moy'; if (S.rep === 'pct' && S.mode !== 'recit') p.rep = 'delta'; if (Object.keys(p).length) A.set(p, 'ui'); if (space === 'analyses') go(lastMapSpace); }
    try { localStorage.setItem('alpes2100.expert', S.expert ? '1' : '0'); } catch (e) { }
  }
  document.querySelector('.modes').onclick = e => { const b = e.target.closest('[data-mode]'); if (b) A.set({ expert: b.dataset.mode === '1' }, 'ui'); };

  /* ---------- liens partageables : #carte?v=jours&r=abs&s=RCP8.5&t=57&d=73&a=1800 ; #questions?q=... ---------- */
  let sharing = false, shareT = 0;
  const KEYS = { v: 'var', r: 'rep', s: 'scn', t: 'ti', d: 'dep', a: 'alt', n: 'seuil', st: 'station' };
  A.share = () => {
    if (space !== 'carte' && space !== 'recit') return location.href;
    const q = new URLSearchParams(); for (const k in KEYS) { const v = S[KEYS[k]]; if (v != null && v !== '') q.set(k, v); }
    if (S.mode === 'comparer') q.set('cmp', '1'); if (S.expert) q.set('x', '1');
    const h = '#' + space + '?' + q.toString();
    if (location.hash !== h) { sharing = true; try { history.replaceState(null, '', h); } catch (e) { } setTimeout(() => sharing = false, 0); }
    return location.href;
  };
  function shareSoon() { clearTimeout(shareT); shareT = setTimeout(A.share, 400); }
  function readHash() {
    const h = decodeURIComponent(location.hash.slice(1)), [sp, qs] = h.split('?'), q = new URLSearchParams(qs || '');
    if (q.get('x') === '1' && !S.expert) A.set({ expert: true }, 'hash');
    go(sp || 'accueil', true);
    const p = {};
    for (const k in KEYS) if (q.has(k)) { const v = q.get(k), key = KEYS[k]; p[key] = ['ti', 'alt', 'seuil'].includes(key) ? +v : v; }
    if (p.var && !A.VARS[p.var]) delete p.var; if (p.dep && !A.byCode[p.dep]) delete p.dep; if (p.scn && !['RCP4.5', 'RCP8.5'].includes(p.scn)) delete p.scn;
    if (p.ti != null && !(p.ti >= 0 && p.ti < A.NT())) delete p.ti; if (p.rep && !['abs', 'delta', 'pct'].includes(p.rep)) delete p.rep;
    if (Object.keys(p).length) A.set(p, 'hash');
    if (q.get('cmp') === '1' || sp === 'projections') U.compare(true);
    if ((sp === 'questions') && q.get('q')) setTimeout(() => Q.ask(q.get('q')), 400);
  }
  $('tScn').onclick = e => { const b = e.target.closest('button'); if (b) A.set({ scn: b.dataset.v }, 'ui'); };
  $('bAnim').onclick = () => U.animSeuil();
  $('bLink').onclick = () => { const u = A.share(); navigator.clipboard && navigator.clipboard.writeText(u).then(() => U.toast('Lien de cette vue copié.'), () => U.toast(u)); };
  $('bFiche').onclick = () => U.fiche();

  /* ---------- comparateur (espace Projections) ---------- */
  const PRESETS = [['1986-2005 / 2081-2100', { A: { ti: A.NY, scn: 'RCP8.5' }, B: { ti: A.NY + 3, scn: 'RCP8.5' } }], ['Émissions modérées / fortes, 2081-2100', { A: { ti: A.NY + 3, scn: 'RCP4.5' }, B: { ti: A.NY + 3, scn: 'RCP8.5' } }],
    ['2041-2060 / 2081-2100', { A: { ti: A.NY + 2 }, B: { ti: A.NY + 3 } }], ['Saison 1960-1961 / saison 2013-2014', { A: { ti: 0 }, B: { ti: A.NY - 1 } }], ['Jours de neige / réchauffement', { A: { var: 'jours', rep: 'abs', ti: A.NY + 3 }, B: { var: 'temp', rep: 'delta', ti: A.NY + 3 } }]];
  const tOpts = sel => [...A.YEARS.map((y, i) => [i, 'Saison ' + (y - 1) + '-' + y]), [A.NY, '1986-2005 (fin du XXᵉ siècle)'], ...A.PER.map((p, k) => [A.NY + 1 + k, p])].map(([v, t]) => `<option value="${v}" ${+sel === v ? 'selected' : ''}>${t}</option>`).join('');
  function cmpUI() {
    const c = S.cmp, side = s => `<div><h3>${s === 'A' ? 'À gauche' : 'À droite'}</h3>
      <select data-s="${s}" data-k="var" aria-label="Variable">${Object.keys(A.VARS).map(v => `<option value="${v}" ${c[s].var === v ? 'selected' : ''}>${A.VARS[v].nom}</option>`).join('')}</select>
      <select data-s="${s}" data-k="rep" aria-label="Représentation"><option value="abs" ${c[s].rep === 'abs' ? 'selected' : ''}>Valeur</option><option value="delta" ${c[s].rep === 'delta' ? 'selected' : ''}>Écart à la référence</option>${c[s].var !== 'temp' ? `<option value="pct" ${c[s].rep === 'pct' ? 'selected' : ''}>Écart relatif</option>` : ''}</select>
      <select data-s="${s}" data-k="ti" aria-label="Période">${tOpts(c[s].ti)}</select>
      <select data-s="${s}" data-k="scn" aria-label="Scénario"><option value="RCP4.5" ${c[s].scn === 'RCP4.5' ? 'selected' : ''}>Émissions modérées (RCP4.5)</option><option value="RCP8.5" ${c[s].scn === 'RCP8.5' ? 'selected' : ''}>Fortes émissions (RCP8.5)</option></select></div>`;
    const sa = A.surfSeuil({ ...S, ...c.A }), sbb = A.surfSeuil({ ...S, ...c.B });
    $('cmpCtl').innerHTML = `<button class="ic cx" data-cx aria-label="Fermer la comparaison" title="Fermer la comparaison">×</button>` + side('A') + side('B') + `<div class="presets">Comparaisons : ${PRESETS.map((p, i) => `<button data-p="${i}">${p[0]}</button>`).join('')}</div>
      <div class="stat">Surface des six départements dont la tranche atteint ${S.seuil} jours : <b>${A.nf(sa.km2)} km²</b> (${A.nf(sa.pct, 1)} %) à gauche, <b>${A.nf(sbb.km2)} km²</b> (${A.nf(sbb.pct, 1)} %) à droite${sa.km2 > 0 ? `, soit ${A.sg((sbb.km2 - sa.km2) / sa.km2 * 100)} %` : ''}. ${c.A.var === c.B.var && c.A.rep === c.B.rep ? 'Même échelle de couleurs des deux côtés.' : 'Attention : deux variables, deux échelles différentes.'}</div>`;
    const lab = s => `${A.VARS[c[s].var].nom}${c[s].rep !== 'abs' ? ' (écart)' : ''} · ${A.tLabel(c[s].ti)}${c[s].ti > A.NY ? ' · ' + A.SCN[c[s].scn] : ''}`;
    $('cmpLabA').textContent = lab('A'); $('cmpLabB').textContent = lab('B');
    $('cmpBar').style.left = (c.split * 100) + '%'; clipB();
  }
  $('cmpCtl').onchange = e => { const s = e.target.dataset.s, k = e.target.dataset.k; if (!s) return; S.cmp[s][k] = k === 'ti' ? +e.target.value : e.target.value; if (S.cmp[s].var === 'temp' && S.cmp[s].rep === 'pct') S.cmp[s].rep = 'delta'; A.set({ cmp: S.cmp }, 'ui'); };
  $('cmpCtl').onclick = e => { if (e.target.closest('[data-cx]')) { U.compare(false); return; } const b = e.target.closest('[data-p]'); if (!b) return; const p = PRESETS[+b.dataset.p][1]; Object.assign(S.cmp.A, p.A); Object.assign(S.cmp.B, p.B); A.set({ cmp: S.cmp }, 'ui'); };
  const cb = $('cmpBar'); let cdrag = false;
  const setSplit = x => { S.cmp.split = Math.max(.02, Math.min(.98, x)); cb.style.left = (S.cmp.split * 100) + '%'; cb.setAttribute('aria-valuenow', Math.round(S.cmp.split * 100)); clipB(); };
  cb.onpointerdown = e => { cdrag = true; cb.setPointerCapture(e.pointerId); };
  cb.onpointermove = e => { if (cdrag) setSplit(e.clientX / innerWidth); };
  cb.onpointerup = () => cdrag = false;
  cb.onkeydown = e => { const k = { ArrowLeft: -.03, ArrowRight: .03 }[e.key]; if (k) setSplit(S.cmp.split + k); };
  U.cmpSide = e => S.mode === 'comparer' ? { ...S, ...(e.clientX / innerWidth < S.cmp.split ? S.cmp.A : S.cmp.B) } : S;

  /* ---------- lancement ---------- */
  document.body.dataset.mode = 'explorer';
  try { S.expert = localStorage.getItem('alpes2100.expert') === '1'; } catch (e) { }
  U.buildTimeline(); U.buildSearch(); L.init(); ST.init(); Q.init();
  syncControls(); U.legend(); U.info(); heroKpis(); railUI(); expertUI();
  view.overlay(S); M.compose(S, view);
  readHash();
  const reveal = () => { bar.style.width = '100%'; setTimeout(() => { $('boot').style.opacity = 0; setTimeout(() => $('boot').remove(), 500); }, 150); };
  let revealed = false; const once = () => { if (!revealed) { revealed = true; reveal(); } };
  mp.once('idle', once); setTimeout(once, 6000);
  mp.on('error', e => { if (e && e.error && !/atlas:|clim:|ortho:|mapterhorn/.test(String(e.error.message || ''))) console.warn('carte :', e.error.message || e.error); });
  // mouvement de caméra d'ouverture : de l'arc alpin entier vers les Alpes du Nord
  view.ready.then(() => {
    if (space === 'accueil') view.flyTo(intro(), 5200, () => { if (space === 'accueil') view.auto = true; }, 1);
    else if (space === 'carte' || space === 'questions') view.flyTo(home, 3200);
  });
})();
