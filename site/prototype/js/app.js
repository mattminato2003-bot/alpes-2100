/* Alpes 2100 · prototype comparatif (lot 1) : orchestration des vues, synchronisation, mesures. */
import { TERRITOIRES, ECHELLES, ANGLES, vue } from './camera.js';
import { creerV3, creerML } from './moteur-maplibre.js';
import { creerCesium, creerGoogle, GOOGLE } from './moteur-cesium.js';

const $ = id => document.getElementById(id);
const MOTEURS = {
  v3: { nom: 'v3 en ligne', court: 'v3', creer: creerV3 },
  ml: { nom: 'MapLibre 6 + IGN / swisstopo', court: 'MapLibre 6', creer: creerML },
  cs: { nom: 'CesiumJS + IGN / swisstopo', court: 'CesiumJS', creer: creerCesium },
  gg: { nom: 'Google 3D Tiles (clé)', court: 'Google 3D', creer: el => creerGoogle(el, cleGoogle()) }
};

/* ---------- état (dans l'adresse, pour des vues citables) ---------- */
const S = { t: 'chamonix', e: 8, a: 'oblique', x: 1, d: 0, lim: true, sync: true, p: ['v3', 'ml', 'cs', 'gg'] };
function lireHash() {
  const h = new URLSearchParams(location.hash.slice(1));
  if (TERRITOIRES[h.get('t')]) S.t = h.get('t');
  if (ECHELLES.includes(+h.get('e'))) S.e = +h.get('e');
  if (ANGLES[h.get('a')]) S.a = h.get('a');
  if (['1', '1.3', '1.5'].includes(h.get('x'))) S.x = +h.get('x');
  if (['1', '2', '4'].includes(h.get('d'))) S.d = +h.get('d');
  if (h.get('p')) { const p = h.get('p').split(',').filter(k => MOTEURS[k]); if (p.length) S.p = [...p, ...S.p].slice(0, 4); }
  if (h.get('lim') === '0') S.lim = false;
  if (h.get('sync') === '0') S.sync = false;
}
const ecrireHash = () => history.replaceState(null, '', '#' + new URLSearchParams({ t: S.t, e: S.e, a: S.a, x: S.x, d: nbVues(), p: S.p.join(','), ...(S.lim ? {} : { lim: 0 }), ...(S.sync ? {} : { sync: 0 }) }));
const nbVues = () => S.d || (innerWidth >= 1500 ? 4 : 2);

/* ---------- vues ---------- */
const PANES = [];   // { el, kind, E (moteur), stats }
function construireVues() {
  const g = $('grid'); g.innerHTML = '';
  for (let i = 0; i < 4; i++) {
    const el = document.createElement('section'); el.className = 'pane'; el.dataset.i = i;
    el.innerHTML = `<div class="ph"><span class="lab">${'ABCD'[i]}</span><select aria-label="Moteur de la vue ${'ABCD'[i]}">${Object.entries(MOTEURS).map(([k, m]) => `<option value="${k}">${m.nom}</option>`).join('')}</select>
      <span class="fps" title="Images par seconde réellement dessinées (0 quand la vue est immobile)">–</span><span class="load" title="Temps entre le changement de vue et l'affichage de toutes les tuiles">–</span></div>
      <div class="host"></div><div class="msg" hidden></div><div class="inf"></div>`;
    g.appendChild(el);
    const P = { el, host: el.querySelector('.host'), sel: el.querySelector('select'), kind: null, E: null, frames: [], t0: 0, load: null, gen: 0 };
    P.sel.addEventListener('change', () => { S.p[i] = P.sel.value; ecrireHash(); monter(P, P.sel.value); });
    PANES.push(P);
  }
  disposer();
}
function disposer() {
  const n = nbVues(); $('grid').dataset.n = n;
  PANES.forEach((P, i) => {
    P.el.hidden = i >= n;
    if (i < n && P.kind !== S.p[i]) { P.sel.value = S.p[i]; monter(P, S.p[i]); }
    if (i >= n && P.E) demonter(P);
  });
  requestAnimationFrame(() => PANES.forEach(P => P.E && P.E.resize()));
}
function message(P, html) { const m = P.el.querySelector('.msg'); m.hidden = !html; m.innerHTML = html || ''; }
function demonter(P) { if (P.E) { try { P.E.destroy(); } catch (e) {} } P.E = null; P.kind = null; P.host.innerHTML = ''; }
async function monter(P, kind) {
  demonter(P); P.kind = kind; const gen = ++P.gen;
  P.el.querySelector('.inf').textContent = '';
  if (kind === 'gg' && !P.googleOk) { message(P, carteGoogle(P)); return; }
  message(P, `<p>Chargement de ${MOTEURS[kind].nom}…</p>`);
  try {
    const E = await MOTEURS[kind].creer(P.host);
    if (gen !== P.gen) { E.destroy(); return; }
    P.E = E;
    E.onRender(t => P.frames.push(t));
    E.onUserMove(() => synchroDepuis(P));
    P.el.querySelector('.inf').textContent = E.info;
    message(P, '');
    appliquer(P);                       // cadrage immédiat ; le chronomètre de chargement part d'ici
    await E.ready; if (gen !== P.gen) return;
    E.setExag(S.x); E.setLimites(S.lim);
  } catch (err) {
    console.error(err);
    if (gen === P.gen) message(P, `<p><b>${MOTEURS[kind].nom}</b> n'a pas pu démarrer : ${err.message}</p>`);
  }
}

/* ---------- caméra ---------- */
function camCourante() { return vue(S.t, S.e, S.a); }
function appliquer(P) {
  if (!P.E) return;
  P.E.setCam(camCourante()); P.t0 = performance.now(); P.load = null;
  const t0 = P.t0;
  P.E.idle().then(() => { if (P.t0 === t0) P.load = (performance.now() - t0) / 1000; });
}
const appliquerTout = () => { PANES.forEach(P => !P.el.hidden && appliquer(P)); majBarre(); ecrireHash(); };
let synchroRaf = 0;
function synchroDepuis(src) {
  if (!S.sync || bench.on) return;
  cancelAnimationFrame(synchroRaf);
  synchroRaf = requestAnimationFrame(() => {
    const c = src.E && src.E.getCam(); if (!c) return;
    PANES.forEach(P => { if (P !== src && P.E && !P.el.hidden) P.E.setCam(c); });
  });
}

/* ---------- barre d'outils ---------- */
function groupe(id, items, get, set) {
  const g = $(id); g.innerHTML = '';
  items.forEach(([v, lab, tip]) => {
    const b = document.createElement('button'); b.textContent = lab; b.dataset.v = v; if (tip) b.title = tip;
    b.addEventListener('click', () => { set(v); appliquerTout(); });
    g.appendChild(b);
  });
  g._get = get;
}
function majBarre() {
  ['gT', 'gE', 'gA', 'gX', 'gD'].forEach(id => { const g = $(id); g.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v) === String(g._get()))); });
  const v = TERRITOIRES[S.t].vues[S.e];
  $('lieu').textContent = `${TERRITOIRES[S.t].nom} · ${v.lieu} · ${S.e} km de large au centre · ${ANGLES[S.a].nom} · cap ${v.bearing}°`;
  $('bLim').setAttribute('aria-pressed', S.lim); $('bSync').setAttribute('aria-pressed', S.sync);
}
function barre() {
  groupe('gT', Object.entries(TERRITOIRES).map(([k, t]) => [k, t.nom.split(' – ')[0], t.nom + ' · ' + t.dep]), () => S.t, v => { S.t = v; });
  groupe('gE', ECHELLES.map(e => [e, e + ' km', `Largeur de terrain au centre de l'écran : ${e} km`]), () => S.e, v => { S.e = +v; });
  groupe('gA', Object.entries(ANGLES).map(([k, a]) => [k, a.nom]), () => S.a, v => { S.a = v; });
  groupe('gX', [[1, '×1', 'Relief réel'], [1.3, '×1,3', 'Exagération de la v3'], [1.5, '×1,5']], () => S.x, v => { S.x = +v; PANES.forEach(P => P.E && P.E.setExag(S.x)); });
  groupe('gD', [[1, '1'], [2, '2'], [4, '4']].map(([v, l]) => [v, l, `${v} vue${v > 1 ? 's' : ''}`]), () => nbVues(), v => { S.d = +v; disposer(); });
  $('bLim').addEventListener('click', () => { S.lim = !S.lim; PANES.forEach(P => P.E && P.E.setLimites(S.lim)); majBarre(); ecrireHash(); });
  $('bSync').addEventListener('click', () => { S.sync = !S.sync; majBarre(); ecrireHash(); });
  $('bReset').addEventListener('click', appliquerTout);
  $('bAide').addEventListener('click', () => { $('aide').hidden = !$('aide').hidden; });
  $('aideFermer').addEventListener('click', () => { $('aide').hidden = true; });
  $('bMesure').addEventListener('click', () => { $('mesure').hidden = !$('mesure').hidden; });
  $('mesureFermer').addEventListener('click', () => { $('mesure').hidden = true; });
  $('bLancer').addEventListener('click', lancerMesures);
  $('bCsv').addEventListener('click', exporterCsv);
  addEventListener('resize', () => PANES.forEach(P => P.E && P.E.resize()));
}

/* ---------- compteurs en direct ---------- */
setInterval(() => {
  const now = performance.now();
  PANES.forEach(P => {
    P.frames = P.frames.filter(t => now - t < 1000);
    const f = P.el.querySelector('.fps'), l = P.el.querySelector('.load');
    f.textContent = P.E ? (P.frames.length ? P.frames.length + ' im/s' : 'au repos') : '–';
    l.textContent = !P.E ? '–' : P.load != null ? `chargée en ${P.load.toFixed(1).replace('.', ',')} s` : `chargement ${((now - P.t0) / 1000).toFixed(0)} s`;
  });
}, 500);

/* ---------- Google : clé, plafond, chargement sur clic ---------- */
function cleGoogle() { return sessionStorage.getItem('a2100.google.key') || localStorage.getItem('a2100.google.key') || ''; }
function carteGoogle(P) {
  const n = GOOGLE.compteur(), cap = GOOGLE.plafond();
  setTimeout(() => {
    const m = P.el.querySelector('.msg');
    m.querySelector('#gKey').value = cleGoogle();
    m.querySelector('#gCap').value = cap;
    m.querySelector('#gGo').addEventListener('click', () => {
      const k = m.querySelector('#gKey').value.trim(), c = Math.max(1, Math.min(30, +m.querySelector('#gCap').value || 20));
      localStorage.setItem('a2100.google.plafond', c);
      if (!k) { m.querySelector('.err').textContent = 'Saisis d\'abord une clé.'; return; }
      sessionStorage.setItem('a2100.google.key', k);
      if (m.querySelector('#gMem').checked) localStorage.setItem('a2100.google.key', k); else localStorage.removeItem('a2100.google.key');
      P.googleOk = true; monter(P, 'gg');
    });
  });
  return `<div class="gg"><h3>Google Photorealistic 3D Tiles</h3>
    <p>Service payant au-delà du quota gratuit, avec une clé Google Maps Platform liée à un compte de facturation.
    Rien n'est demandé à Google avant le clic ci-dessous. Chaque clic charge une fois la racine du jeu de tuiles,
    ce que Google compte comme une requête.</p>
    <p>Aujourd'hui dans ce navigateur : <b>${n}</b> chargement${n > 1 ? 's' : ''} sur un plafond de <b>${cap}</b>.
    La vraie garantie reste le quota journalier réglé dans la console Google Cloud.</p>
    <label>Clé API <input id="gKey" type="password" autocomplete="off" spellcheck="false" placeholder="AIza…"></label>
    <label>Plafond journalier <input id="gCap" type="number" min="1" max="30" step="1"></label>
    <label class="chk"><input id="gMem" type="checkbox"> mémoriser la clé sur cet appareil</label>
    <button id="gGo" ${n >= cap ? 'disabled' : ''}>Charger Google 3D Tiles</button><p class="err"></p></div>`;
}

/* ---------- mesures ---------- */
const bench = { on: false, rows: [] };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const timeout = (p, ms) => Promise.race([p, sleep(ms).then(() => 'délai')]);
async function orbite(P, c0, ms) {
  const frames = [], cb = t => frames.push(t);
  P.E.onRender(cb);
  const t0 = performance.now();
  await new Promise(res => {
    const step = () => {
      const k = (performance.now() - t0) / ms; if (k >= 1) return res();
      const c = { ...c0, bearing: c0.bearing + 90 * k };
      P.E.orbit ? P.E.orbit(c) : P.E.setCam(c);
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
  P.E.renderCbs && (P.E.renderCbs = P.E.renderCbs.filter(f => f !== cb));
  const f = frames.filter(t => t >= t0), dt = [];
  for (let i = 1; i < f.length; i++) dt.push(f[i] - f[i - 1]);
  dt.sort((a, b) => a - b);
  const q = p => dt.length ? dt[Math.min(dt.length - 1, Math.floor(p * dt.length))] : NaN;
  return { fps: f.length / (ms / 1000), bas: 1000 / q(.99), max: dt.length ? dt[dt.length - 1] : NaN };
}
async function lancerMesures() {
  if (bench.on) return;
  const vis = PANES.filter(P => !P.el.hidden && P.E && $('m_' + P.kind) && $('m_' + P.kind).checked);
  const vues = [...document.querySelectorAll('#mVues input:checked')].map(i => i.value.split('|'));
  if (!vis.length || !vues.length) { $('mEtat').textContent = 'Choisis au moins un moteur affiché et une vue.'; return; }
  bench.on = true; bench.rows = []; $('bLancer').disabled = true; $('mRes').innerHTML = '';
  const saved = { t: S.t, e: S.e, d: S.d };
  const ms = +$('mDuree').value * 1000;
  // chaque moteur est mesuré seul, en plein cadre, pour ne pas partager le processeur graphique
  for (const P of vis) {
    PANES.forEach(Q => { Q.el.classList.toggle('solo', Q === P); Q.el.classList.toggle('off', Q !== P); });
    $('grid').dataset.n = 1; P.E.resize(); await sleep(400);
    for (const [t, e] of vues) {
      S.t = t; S.e = +e; majBarre();
      $('mEtat').textContent = `${MOTEURS[P.kind].court} · ${TERRITOIRES[t].nom} · ${e} km…`;
      const n0 = { ...P.E.net() }, c = camCourante();
      const t0 = performance.now(); await P.E.setCam(c);
      const r = await timeout(P.E.idle(), 120000);
      const load = r === 'délai' ? NaN : (performance.now() - t0) / 1000;
      await sleep(300);
      const o = await orbite(P, c, ms);
      const n1 = P.E.net();
      const row = { moteur: MOTEURS[P.kind].court, territoire: TERRITOIRES[t].nom, echelle_km: +e, angle: ANGLES[S.a].nom, exageration: S.x,
        chargement_s: load, fps_moyen: o.fps, fps_1pc_bas: o.bas, image_max_ms: o.max,
        requetes: n1.n - n0.n, mo: (n1.bytes - n0.bytes) / 1048576, erreurs: n1.err - n0.err,
        ecran: `${P.host.clientWidth}×${P.host.clientHeight} px ×${Math.min(2, devicePixelRatio || 1)}` };
      bench.rows.push(row); afficherResultats();
    }
  }
  PANES.forEach(Q => Q.el.classList.remove('solo', 'off'));
  Object.assign(S, saved); disposer(); appliquerTout();
  $('mEtat').textContent = `Terminé : ${bench.rows.length} mesures. Le premier passage télécharge les tuiles ; relance pour mesurer avec le cache.`;
  bench.on = false; $('bLancer').disabled = false;
}
const fmt = (v, d = 1) => Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '–';
function afficherResultats() {
  $('mRes').innerHTML = `<table><thead><tr><th>Moteur</th><th>Territoire</th><th>Échelle</th><th>Chargement</th><th>Im/s moyen</th><th>Im/s 1 % bas</th><th>Image max</th><th>Requêtes</th><th>Mo</th><th>Erreurs</th></tr></thead><tbody>${
    bench.rows.map(r => `<tr><td>${r.moteur}</td><td>${r.territoire}</td><td>${r.echelle_km} km</td><td>${Number.isFinite(r.chargement_s) ? fmt(r.chargement_s) + ' s' : '> 120 s'}</td><td>${fmt(r.fps_moyen, 0)}</td><td>${fmt(r.fps_1pc_bas, 0)}</td><td>${fmt(r.image_max_ms, 0)} ms</td><td>${r.requetes}</td><td>${fmt(r.mo)}</td><td>${r.erreurs}</td></tr>`).join('')
  }</tbody></table>`;
}
function exporterCsv() {
  if (!bench.rows.length) return;
  const cols = Object.keys(bench.rows[0]);
  const csv = [cols.join(';'), ...bench.rows.map(r => cols.map(c => typeof r[c] === 'number' ? (Number.isFinite(r[c]) ? String(+r[c].toFixed(3)).replace('.', ',') : '') : `"${r[c]}"`).join(';'))].join('\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv' }));
  a.download = `alpes2100_mesures_${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.csv`; a.click();
}
function panneauMesure() {
  $('mMoteurs').innerHTML = Object.entries(MOTEURS).map(([k, m]) => `<label class="chk"><input type="checkbox" id="m_${k}" ${k === 'gg' ? '' : 'checked'}> ${m.nom}</label>`).join('');
  $('mVues').innerHTML = Object.entries(TERRITOIRES).map(([k, t]) => ECHELLES.map(e => `<label class="chk"><input type="checkbox" value="${k}|${e}" checked> ${t.nom.split(' – ')[0]} ${e} km</label>`).join('')).join('');
}

/* ---------- démarrage ---------- */
lireHash(); barre(); panneauMesure(); construireVues(); majBarre(); ecrireHash();
window.PROTO = { S, PANES, bench, appliquerTout, lancerMesures };
