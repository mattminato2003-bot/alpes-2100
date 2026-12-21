/* Alpes 2100 · Immersion — Chamonix-Mont-Blanc, Avoriaz, Val Thorens, L'Alpe d'Huez, Isola 2000.
   CesiumJS 1.148.1 (copie locale du prototype, Apache 2.0) + Google Photorealistic 3D Tiles via Cesium ion.
   La neige est une illustration fondée sur les données départementales (C3S), pas une prévision locale. */
import { ION, ASSET_GOOGLE, CESIUM } from './config.js';
import { charger, periode, altSeuil, tranche, VARS, FUT, SCN, SEUILS, nf, sg, saison } from './donnees.js';
import { creerNeige } from './neige.js?v=2';
import { STATIONS } from './lieux.js';

// station choisie dans l'adresse (#station=valthorens…), Chamonix par défaut
const STATION = STATIONS[new URLSearchParams(location.hash.slice(1)).get('station')] || STATIONS.chamonix;
const { vues: VUES, sommets: SOMMETS, lieux: LIEUX } = STATION;
const DU_DEP = { '74': 'de la Haute-Savoie', '73': 'de la Savoie', '38': 'de l’Isère', '06': 'des Alpes-Maritimes' }[STATION.dep];

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const RAD = Math.PI / 180, GEOIDE = STATION.geoide; // ondulation du géoïde (m), mesurée sur le maillage (voir lieux.js)
const base = new URL('../', location.href).href;
const ORDRE = ['c1', 'c2', 'hist', 'f2030', 'f2050', 'f2090'];
const COURT = { c1: '1961-1991', c2: '1985-2015', hist: '1986-2005', f2030: '2021-2040', f2050: '2041-2060', f2090: '2081-2100' };

const INSTANT = new URLSearchParams(location.search).has('instant'); // tests automatiques : pas de vol
const st = { p: 'hist', scn: 'RCP8.5', saison: 45, seuil: 100, neige: true, ligne: false, expo: true, cmp: false, A: 'hist', B: 'f2090', vue: 'survol', rideau: 0.5 };
let C, viewer, scene, cam, tileset, neige, M, EXPO = null;
const sols = {}; // hauteurs du maillage aux points de vue (ellipsoïde)

/* ---------------- chargement ---------------- */
const etat = (t, p, err) => { if (!$('vEtat')) return; $('vEtat').textContent = t; $('vEtat').classList.toggle('err', !!err); if (p != null) $('vBarre').style.width = Math.round(p * 100) + '%'; };
function chargerCesium() {
  window.CESIUM_BASE_URL = new URL(CESIUM, location.href).href;
  return new Promise((res, rej) => { const s = document.createElement('script'); s.src = CESIUM + 'Cesium.js'; s.onload = () => res(window.Cesium); s.onerror = () => rej(new Error('CesiumJS introuvable')); document.head.appendChild(s); });
}
lireHash();
// intégrée dans l'atlas v6 (onglet Immersion 3D) : le bouton de retour ramène la carte de la page parente, sans imbriquer l'atlas
if (window.parent !== window) {
  const r = document.querySelector('.retour');
  if (r) { r.target = '_top'; r.lastChild.textContent = 'Carte'; r.title = 'Revenir à la carte de l\'atlas'; r.onclick = e => { try { if (window.parent.GO) { e.preventDefault(); window.parent.GO('carte'); } } catch (_) { } }; }
  document.body.classList.add('integre');
}
// textes propres à la station, avant tout chargement
document.title = `${STATION.nom} · Immersion · Alpes 2100`;
$('nomStation').textContent = STATION.nom; $('vNom').textContent = STATION.nom; $('avDep').textContent = DU_DEP;
$('scene').setAttribute('aria-label', `Vue 3D photoréaliste : ${STATION.scene}`);
$('menuStations').innerHTML = Object.values(STATIONS).map(s => `<li><a href="#station=${s.id}" data-s="${s.id}" ${s.id === STATION.id ? 'aria-current="page"' : ''}><b>${esc(s.nom)}</b><span>${esc(s.depNom)} · ${nf(s.alt)} m</span></a></li>`).join('');
$('bStation').onclick = () => { const m = $('menuStations'); m.hidden = !m.hidden; $('bStation').setAttribute('aria-expanded', !m.hidden); };
$('menuStations').onclick = e => { const a = e.target.closest('a[data-s]'); if (!a) return; e.preventDefault(); if (a.dataset.s === STATION.id) { $('menuStations').hidden = true; return; } location.hash = 'station=' + a.dataset.s; location.reload(); };
document.addEventListener('pointerdown', e => { if (!e.target.closest('.marque')) { $('menuStations').hidden = true; $('bStation').setAttribute('aria-expanded', false); } });
(async function demarrer() {
  try {
    etat('Chargement du moteur 3D et des données climatiques…', .08);
    [C, M] = await Promise.all([chargerCesium(), charger(base, STATION.dep)]);
    etat('Connexion aux tuiles photoréalistes…', .25);
    C.Ion.defaultAccessToken = ION;
    creerScene();
    try {
      tileset = await C.Cesium3DTileset.fromIonAssetId(ASSET_GOOGLE, { maximumScreenSpaceError: 10, skipLevelOfDetail: false, cacheBytes: 768 * 1024 * 1024, showCreditsOnScreen: true });
    } catch (e) {
      throw new Error('Les tuiles Google n’ont pas pu être ouvertes (Cesium ion : ' + (e.message || e) + '). Le jeton n’est valable que sur mattminato2003-bot.github.io et localhost:8000.');
    }
    neige = creerNeige(C, STATION.centre);
    neige.geoide(GEOIDE);
    neige.set('u_alt0', M.alts[0]); neige.set('u_nb', M.alts.length);
    // exposition des versants : décalages observés par Sentinel-2 pour le secteur de la station (scripts 12 à 14)
    try {
      const X = await fetch(base + 'data/exposition.json').then(r => r.ok ? r.json() : null), sx = X && X.secteurs[STATION.id];
      if (sx) { EXPO = sx; neige.exposition(new URL(`data/expo_${STATION.id}.png`, location.href).href, ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'].map(k => sx.decalage_retenu[k] ?? 0), 20000); }
    } catch (e) { console.warn('exposition', e); }
    if (!EXPO) $('bExpo').hidden = true;
    tileset.customShader = neige.shader;
    scene.primitives.add(tileset);
    construireInterface();
    appliquer(0);
    const v0 = VUES.find(v => v.id === st.vue) || VUES[0];
    // plan d'ouverture : haut et loin, puis descente lente sur le point de vue
    cam.setView({ destination: C.Cartesian3.fromDegrees(6.76, 46.06, 9800), orientation: { heading: 150 * RAD, pitch: -24 * RAD, roll: 0 } });
    etat('Chargement du relief de la vallée…', .35);
    let n0 = 0;
    const ecoute = tileset.loadProgress.addEventListener((pend, proc) => { n0 = Math.max(n0, pend + proc); if (n0) etat('Chargement du relief de la vallée…', .35 + .6 * (1 - (pend + proc) / n0)); });
    await premierAffichage();
    ecoute(); etat('Prêt.', 1);
    $('voile').classList.add('fin');
    setTimeout(() => $('voile').remove(), 1800);
    allerVue(v0.id, { duree: v0.aerien ? 6.5 : 5 });
    preparerSols();
  } catch (e) {
    console.error(e);
    etat(e.message || String(e), null, true);
  }
})();
function premierAffichage() {
  return new Promise(res => {
    let fini = false; const ok = () => { if (!fini) { fini = true; res(); } };
    tileset.initialTilesLoaded.addEventListener(ok);
    setTimeout(ok, 25000); // ne pas bloquer sur une connexion lente : la scène continue de s'affiner
  });
}

/* ---------------- scène ---------------- */
function creerScene() {
  viewer = new C.Viewer('scene', {
    globe: false, baseLayerPicker: false, geocoder: false, homeButton: false, sceneModePicker: false, navigationHelpButton: false,
    animation: false, timeline: false, fullscreenButton: false, infoBox: false, selectionIndicator: false,
    requestRenderMode: true, maximumRenderTimeChange: Infinity, msaaSamples: 4, useBrowserRecommendedResolution: false,
    contextOptions: { webgl: { alpha: false } }
  });
  scene = viewer.scene; cam = scene.camera;
  viewer.resolutionScale = Math.min(2, window.devicePixelRatio || 1) / (window.devicePixelRatio || 1);
  // lumière d'hiver : 20 janvier, 11 h 30 heure locale (soleil bas au sud, ≈ 22°)
  viewer.clock.currentTime = C.JulianDate.fromIso8601('2026-01-20T10:30:00Z');
  viewer.clock.shouldAnimate = false;
  scene.skyAtmosphere.show = true;
  scene.skyAtmosphere.saturationShift = -0.12;
  scene.skyAtmosphere.brightnessShift = 0.02;
  if (scene.skyBox) scene.skyBox.show = false;
  if (scene.sun) scene.sun.show = true;
  if (scene.moon) scene.moon.show = false;
  scene.backgroundColor = C.Color.fromCssColorString('#b9c9da');
  scene.postProcessStages.fxaa.enabled = true;
  const cc = scene.screenSpaceCameraController;
  cc.enableCollisionDetection = true; cc.minimumZoomDistance = 2; cc.inertiaSpin = .82; cc.inertiaTranslate = .82; cc.inertiaZoom = .7;
  cam.frustum.fov = 62 * RAD; cam.frustum.near = 0.5;
  // étalonnage léger, façon photographie : contraste doux, noirs relevés, très légère désaturation
  scene.postProcessStages.add(new C.PostProcessStage({
    fragmentShader: `uniform sampler2D colorTexture; in vec2 v_textureCoordinates;
      void main(){ vec3 c = texture(colorTexture, v_textureCoordinates).rgb;
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c = mix(vec3(l), c, 0.94);
        c = c * c * (3.0 - 2.0 * c) * 0.18 + c * 0.82;
        c = c * 0.97 + 0.012;
        out_FragColor = vec4(c, 1.0); }`
  }));
  new ResizeObserver(() => scene.requestRender()).observe($('scene'));
  scene.preRender.addEventListener(boucle);
  scene.postRender.addEventListener(() => { if (st.cmp) placerRideau(); });
}
/* rendu continu seulement quand quelque chose bouge (vol, orbite, marche, transition) */
const actifs = new Set();
function actif(k, on) { on ? actifs.add(k) : actifs.delete(k); scene.requestRenderMode = actifs.size === 0; scene.requestRender(); }

/* ---------------- état → image ---------------- */
function perOf(id) { return id === 'saison' ? periode(M, { ...st, p: 'saison' }) : periode(M, { ...st, p: id }); }
function limiteDe(P) {
  if (P.cle && M.I[st.seuil] && M.I[st.seuil][P.cle]) { const e = { ...M.I[st.seuil][P.cle] }; if (e.statut === 'non_durable') e.alt = null; return e; }
  return altSeuil(M.alts, P.vals.jours, st.seuil);
}
function appliquer(ms = 1700) {
  const PA = perOf(st.cmp ? st.A : st.p), PB = perOf(st.B);
  actif('trans', true);
  neige.profil('a', PA.vals.jours, ms, () => scene.requestRender());
  if (st.cmp) neige.profil('b', PB.vals.jours, ms);
  setTimeout(() => actif('trans', false), ms + 80);
  neige.set('u_seuil', st.seuil);
  neige.set('u_neige', st.neige ? 1 : 0);
  neige.set('u_ligne', st.ligne ? 1 : 0);
  neige.set('u_expo', st.expo && EXPO ? 1 : 0);
  const lA = limiteDe(PA), lB = limiteDe(PB);
  neige.set('u_limA', lA.alt ?? -1); neige.set('u_limB', st.cmp ? (lB.alt ?? -1) : -1);
  neige.set('u_rideau', st.cmp ? st.rideau : 0);
  panneau(st.cmp ? PB : perOf(st.p));
  frise();
  ecrireHash();
  scene.requestRender();
}

/* ---------------- panneau des chiffres ---------------- */
function panneau(P) {
  const scnTxt = P.fam === 'm' && P.id !== 'hist' ? ` · ${st.scn}` : '';
  $('pFam').textContent = (P.fam === 'u' ? 'Passé reconstitué' : 'Simulations') + scnTxt;
  $('pTitre').textContent = P.titre;
  $('pSous').textContent = P.sous;
  const L = limiteDe(P), R = { fam: P.fam, vals: P.ref, cle: P.fam === 'm' ? 'HIST|1986-2005' : null }, LR = limiteDe(R);
  const estRef = P.id === 'c1' || P.id === 'hist';
  let v, d = '';
  if (L.statut === 'non_durable') v = `<div class="v">nulle part</div><p class="d">Le seuil est atteint à certaines tranches, mais pas à la plus haute : pas de limite durable.</p>`;
  else if (L.statut === 'non_atteint') v = `<div class="v">nulle part</div><p class="d">Aucune tranche, même à ${nf(M.alts[M.alts.length - 1])} m, n’atteint ${st.seuil} jours.</p>`;
  else if (L.statut === 'sous_min') v = `<div class="v">dès 600<small>m</small></div>`;
  else v = `<div class="v">${nf(Math.round(L.alt / 10) * 10)}<small>m</small></div>`;
  if (!estRef && L.alt != null && LR.alt != null) {
    const dd = L.alt - LR.alt;
    d = `<p class="d"><b class="${dd > 0 ? 'up' : 'dn'}">${sg(Math.round(dd / 10) * 10)} m</b> par rapport à ${P.refNom} (${nf(Math.round(LR.alt / 10) * 10)} m)</p>`;
  } else if (estRef) d = `<p class="d">Période de référence ${P.fam === 'u' ? 'du passé reconstitué' : 'des simulations'}.</p>`;
  if (L.croisements > 1) d += `<p class="d">Profil irrégulier : le seuil est franchi ${L.croisements} fois le long de la pente (moyenne départementale par tranche).</p>`;
  if (EXPO && st.expo && L.alt != null && L.statut !== 'sous_min' && L.statut !== 'non_durable') {
    const dN = EXPO.decalage_retenu.N, dS = EXPO.decalage_retenu.S, r10 = x => nf(Math.round(x / 10) * 10);
    d += `<p class="d expo">Selon l’exposition (estimation) : ≈ <b>${r10(L.alt - dN)} m</b> en versant nord, ≈ <b>${r10(L.alt - dS)} m</b> en versant sud.</p>`;
  }
  $('pLimite').innerHTML = `<span class="k">Neige durable (au moins ${st.seuil} jours de neige au sol)${L.alt != null && L.statut !== 'sous_min' ? ' au-dessus de' : ''}</span>${v}${d}`;
  profilSVG(P, R, L);
  const ri = h => tranche(M.alts, h).i;
  $('pReperes').innerHTML = STATION.reperes.map(r => {
    const i = ri(r.h), J = P.vals.jours[i], T = P.vals.temp[i], N = P.vals.neige[i];
    const dJ = J - R.vals.jours[i], dT = T - R.vals.temp[i], dN = R.vals.neige[i] ? (N / R.vals.neige[i] - 1) * 100 : null;
    const q = P.q ? P.q('jours') : null;
    const dl = (x, u, dd, inv) => estRef ? '' : `<i class="${(inv ? -x : x) > 0 ? 'dn' : 'up'}">${sg(x, dd)} ${u}</i>`;
    return `<div class="rep"><div class="t"><b>${esc(r.nom)}</b><span>${esc(r.sous)}</span></div><div class="g">
      <div><b>${nf(J)} j</b>de neige au sol${dl(dJ, 'j', 0)}${q ? `<i>${nf(q[0][i])} à ${nf(q[1][i])} j selon les modèles</i>` : ''}</div>
      <div><b>${nf(T, 1)} °C</b>en hiver${dl(dT, '°C', 1, true)}</div>
      <div><b>${nf(N)} mm</b>d’eau en neige${dN != null ? dl(dN, '%', 0) : ''}</div></div></div>`;
  }).join('');
  $('pSrc').innerHTML = `${P.fam === 'u' ? 'Réanalyse UERRA (Crocus)' : 'Moyenne de 9 couples de modèles climatiques (EURO-CORDEX, Crocus)'}, moyenne ${DU_DEP} par tranche de 100 m. Écarts calculés par rapport à ${P.refNom}. Source : Copernicus C3S, <i>Mountain tourism meteorological and snow indicators</i> (sis-tourism-snow-indicators).`;
}
function profilSVG(P, R, L) {
  const W = 300, H = 210, ml = 40, mr = 10, mt = 6, mb = 24, A = M.alts, aT = A[A.length - 1], a0 = 600, a1 = aT + 200, xmax = 300;
  const x = v => ml + Math.min(v, xmax) / xmax * (W - ml - mr), y = a => mt + (a1 - a) / (a1 - a0) * (H - mt - mb);
  const path = vals => vals.map((v, i) => `${i ? 'L' : 'M'}${x(v).toFixed(1)},${y(A[i]).toFixed(1)}`).join('') + `L${x(vals[vals.length - 1]).toFixed(1)},${y(a1).toFixed(1)}`;
  let g = '';
  for (let a = 1000; a <= aT; a += 500) g += `<line x1="${ml}" x2="${W - mr}" y1="${y(a)}" y2="${y(a)}" stroke="rgba(255,255,255,.07)"/><text x="${ml - 6}" y="${y(a) + 3}" text-anchor="end">${nf(a)} m</text>`;
  for (let v = 0; v <= 300; v += 100) g += `<text x="${x(v)}" y="${H - 8}" text-anchor="middle">${v}</text>`;
  g += `<text x="${W - mr}" y="${H - 8}" text-anchor="end" style="fill:var(--faint)">j</text>`;
  g += `<rect x="${ml}" y="${y(a1)}" width="${W - ml - mr}" height="${y(aT + 50) - y(a1)}" fill="rgba(255,255,255,.04)"/>`;
  if (P.q) { const q = P.q('jours'); g += `<path d="${q[1].map((v, i) => `${i ? 'L' : 'M'}${x(v)},${y(A[i])}`).join('')}${q[0].map((v, i) => `L${x(v)},${y(A[i])}`).reverse().join('')}Z" fill="rgba(255,255,255,.09)"/>`; }
  g += `<line x1="${x(st.seuil)}" x2="${x(st.seuil)}" y1="${mt}" y2="${H - mb}" stroke="rgba(255,206,140,.55)" stroke-dasharray="2 3"/>`;
  if (P.id !== R.id && !(P.id === 'c1' || P.id === 'hist')) g += `<path d="${path(R.vals.jours)}" fill="none" stroke="rgba(255,255,255,.45)" stroke-width="1.2" stroke-dasharray="3 3"/>`;
  g += `<path d="${path(P.vals.jours)}" fill="none" stroke="#fff" stroke-width="1.8" stroke-linejoin="round"/>`;
  if (L.alt != null) g += `<line x1="${ml}" x2="${W - mr}" y1="${y(L.alt)}" y2="${y(L.alt)}" stroke="rgba(255,206,140,.9)" stroke-width="1"/><circle cx="${x(st.seuil)}" cy="${y(L.alt)}" r="3" fill="#ffce8c"/>`;
  g += `<line x1="${ml - 3}" x2="${ml}" y1="${y(STATION.alt)}" y2="${y(STATION.alt)}" stroke="#9fd0ff" stroke-width="2"/><text x="${ml + 4}" y="${y(STATION.alt) - 4}" style="fill:#9fd0ff">${esc(STATION.court)}</text>`;
  $('pProfil').innerHTML = g;
  $('pCap2').textContent = `Trait blanc : ${P.titre}${P.id !== 'c1' && P.id !== 'hist' ? ` ; pointillés : ${P.refNom}` : ''}${P.q ? ' ; bande : 10 % à 90 % des simulations' : ''}. Ligne orangée : seuil de ${st.seuil} jours. Bande du haut : au-dessus de ${nf(aT)} m, pas de donnée (valeur de ${nf(aT)} m reprise).`;
  $('pProfil').setAttribute('aria-label', `Profil des jours de neige au sol de 600 à ${nf(aT)} m pour ${P.titre}` + (P.id !== 'c1' && P.id !== 'hist' ? `, comparé à ${P.refNom} (pointillés)` : ''));
}

/* ---------------- frise ---------------- */
function frise() {
  document.querySelectorAll('.f-boutons button').forEach(b => b.classList.toggle('on', b.dataset.p === (st.cmp ? st.B : st.p)));
  document.querySelectorAll('.scn button').forEach(b => { const on = b.dataset.scn === st.scn; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
  $('fSaisons').hidden = st.p !== 'saison' || st.cmp;
  $('fSaisonLab').textContent = st.p === 'saison' ? saison(M.annees[st.saison]) : 'Saison';
  $('rSaison').value = st.saison;
  $('fCmp').hidden = !st.cmp;
  if (st.cmp) { $('sA').value = st.A; $('sB').value = st.B; }
}
function choisir(p) {
  if (st.cmp) { st.B = p === 'saison' ? 'c2' : p; } else st.p = p;
  appliquer();
}

/* ---------------- interface ---------------- */
function construireInterface() {
  // points de vue
  $('listeVues').innerHTML = VUES.map((v, i) => `<li><button data-v="${v.id}"><span class="n">${i + 1}</span><b>${esc(v.nom)}</b><span>${esc(v.sous)}</span></button></li>`).join('');
  $('listeVues').onclick = e => { const b = e.target.closest('button[data-v]'); if (b) allerVue(b.dataset.v); };
  // frise
  document.querySelectorAll('.f-boutons button').forEach(b => b.onclick = () => { arreterLecture(); choisir(b.dataset.p); });
  document.querySelectorAll('.scn button').forEach(b => b.onclick = () => { st.scn = b.dataset.scn; appliquer(); });
  const r = $('rSaison'); r.max = M.annees.length - 1;
  r.oninput = () => { st.saison = +r.value; st.p = 'saison'; appliquer(450); };
  $('fGrad').innerHTML = ['1961-62', '1975-76', '1990-91', '2005-06', '2014-15'].map(t => `<span>${t}</span>`).join('');
  const opts = () => `<optgroup label="Passé reconstitué">${['c1', 'c2'].map(k => `<option value="${k}">${COURT[k]}</option>`).join('')}</optgroup><optgroup label="Simulations">${['hist', 'f2030', 'f2050', 'f2090'].map(k => `<option value="${k}">${COURT[k]}${k === 'hist' ? '' : ' · ' + st.scn}</option>`).join('')}</optgroup>`;
  $('sA').innerHTML = opts(); $('sB').innerHTML = opts();
  $('sA').onchange = () => { st.A = $('sA').value; appliquer(); };
  $('sB').onchange = () => { st.B = $('sB').value; appliquer(); };
  // outils
  $('bNeige').onclick = () => { st.neige = !st.neige; bascule('bNeige', st.neige); appliquer(500); };
  $('bLigne').onclick = () => { st.ligne = !st.ligne; bascule('bLigne', st.ligne); appliquer(0); };
  $('bExpo').onclick = () => { st.expo = !st.expo; bascule('bExpo', st.expo); appliquer(0); };
  $('bComparer').onclick = () => comparer(!st.cmp);
  $('bCinema').onclick = () => cinema(!document.body.classList.contains('cinema'));
  $('bLire').onclick = () => lecture ? arreterLecture() : lire();
  $('bMethode').onclick = () => { $('methodeTxt').innerHTML = methode(); $('methode').showModal(); };
  $('bEcran').onclick = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
  $('bMarche').onclick = () => marche(!marcheOn);
  bascule('bNeige', st.neige); bascule('bLigne', st.ligne); bascule('bExpo', st.expo);
  if (st.cmp) comparer(true, true);
  // rideau
  const rd = $('rideau');
  rd.onpointerdown = e => { rd.setPointerCapture(e.pointerId); const mv = ev => { st.rideau = Math.min(.95, Math.max(.05, ev.clientX / innerWidth)); neige.set('u_rideau', st.rideau); placerRideau(); scene.requestRender(); }; rd.onpointermove = mv; rd.onpointerup = () => { rd.onpointermove = null; ecrireHash(); }; };
  rd.onkeydown = e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { st.rideau = Math.min(.95, Math.max(.05, st.rideau + (e.key === 'ArrowLeft' ? -.03 : .03))); neige.set('u_rideau', st.rideau); placerRideau(); scene.requestRender(); } };
  // clavier
  addEventListener('keydown', clavier);
  // survol du relief : altitude et valeur de la tranche
  survolRelief();
  etiquettes();
  // tout geste de l'utilisateur interrompt l'orbite
  const cv = viewer.canvas;
  ['pointerdown', 'wheel'].forEach(ev => cv.addEventListener(ev, () => { if (orbite && !document.body.classList.contains('cinema')) arreterOrbite(); }, { passive: true }));
}
function bascule(id, on) { $(id).classList.toggle('on', on); $(id).setAttribute('aria-pressed', on); }
function toast(t, ms = 2600) { const el = $('toast'); el.textContent = t; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => el.hidden = true, ms); }

function comparer(on, init) {
  st.cmp = on; bascule('bComparer', on);
  if (on && !init) { st.A = st.p === 'saison' ? 'c2' : st.p; if (st.B === st.A) st.B = st.A === 'f2090' ? 'hist' : 'f2090'; if (ORDRE.indexOf(st.B) < ORDRE.indexOf(st.A)) [st.A, st.B] = [st.B, st.A]; }
  if (!on) st.p = st.B;
  ['rideau', 'ridA', 'ridB'].forEach(k => $(k).hidden = !on);
  appliquer(init ? 0 : 900);
}
function placerRideau() {
  const x = st.rideau * innerWidth; $('rideau').style.left = x + 'px'; $('ridA').style.left = x + 'px'; $('ridB').style.left = x + 'px';
  $('rideau').setAttribute('aria-valuenow', Math.round(st.rideau * 100));
  const lab = id => COURT[id] + (id.startsWith('f') ? ' · ' + st.scn : '');
  $('ridA').textContent = lab(st.A); $('ridB').textContent = lab(st.B);
}

/* ---------------- lecture des périodes ---------------- */
let lecture = null;
function lire(boucler = false) {
  arreterLecture();
  const seq = ORDRE; let k = Math.max(0, seq.indexOf(st.p) + 1); if (k >= seq.length) k = 0;
  bascule('bLire', true); $('bLire').classList.add('on');
  const pas = () => {
    if (st.cmp) comparer(false);
    st.p = seq[k]; appliquer(2200);
    k++;
    if (k >= seq.length) { if (boucler) k = 0; else { lecture = setTimeout(arreterLecture, 4800); return; } }
    lecture = setTimeout(pas, st.p === 'c2' ? 6200 : 5200); // pause plus longue avant la coupure réanalyse / simulations
  };
  pas();
}
function arreterLecture() { clearTimeout(lecture); lecture = null; $('bLire').classList.remove('on'); }

/* ---------------- caméras ---------------- */
let orbite = null;
async function solDe(v) {
  if (sols[v.id] != null) return sols[v.id];
  try {
    const [c] = await scene.sampleHeightMostDetailed([C.Cartographic.fromDegrees(v.lon, v.lat)], [], 1.5);
    sols[v.id] = c && c.height != null ? c.height : null;
  } catch (e) { sols[v.id] = null; }
  if (sols[v.id] == null) sols[v.id] = (v.alt || STATION.alt) + GEOIDE;
  return sols[v.id];
}
async function preparerSols() { for (const v of VUES.filter(v => v.sol)) await solDe(v); }

async function allerVue(id, o = {}) {
  const v = VUES.find(x => x.id === id); if (!v) return;
  if (marcheOn) marche(false, true);
  arreterOrbite();
  st.vue = id; ecrireHash();
  document.querySelectorAll('#listeVues button').forEach(b => b.classList.toggle('on', b.dataset.v === id));
  $('aideNav').textContent = v.sol ? (v.haut > 20 ? 'Vue fixe au-dessus du sol. ' : 'Vous êtes au sol. ') + ' Glisser : regarder autour · molette : focale · « Marcher librement » pour avancer' : 'Glisser : déplacer · Clic droit ou molette : distance · Ctrl + glisser : incliner';
  if (v.orbite) return demarrerOrbite(v, o.duree ?? 4.5);
  let dest, h;
  if (v.sol) { h = await solDe(v); dest = C.Cartesian3.fromDegrees(v.lon, v.lat, h + (v.oeil ?? 1.7) + (v.haut || 0)); }
  else dest = C.Cartesian3.fromDegrees(v.lon, v.lat, v.h + GEOIDE);
  const hCam = C.Cartographic.fromCartesian(cam.positionWC).height;
  actif('vol', true);
  cam.flyTo({
    destination: dest, orientation: { heading: v.cap * RAD, pitch: v.site * RAD, roll: 0 },
    duration: INSTANT ? 0 : o.duree ?? 4.2, easingFunction: C.EasingFunction.QUINTIC_IN_OUT,
    maximumHeight: Math.max(hCam, v.sol ? h + 900 : v.h + 200, 4200),
    complete: () => { actif('vol', false); if (v.sol) regardSol(true); }, cancel: () => actif('vol', false)
  });
}
/* au sol : on regarde autour de soi sans quitter le point (rotation sur place) */
function regardSol(on) {
  const cc = scene.screenSpaceCameraController;
  cc.enableTranslate = !on; cc.enableZoom = !on; cc.enableTilt = !on; cc.enableRotate = !on; cc.enableLook = true;
  if (on && !regardSol.h) {
    regardSol.h = new C.ScreenSpaceEventHandler(viewer.canvas);
    let p = null;
    regardSol.h.setInputAction(e => { p = e.position; }, C.ScreenSpaceEventType.LEFT_DOWN);
    regardSol.h.setInputAction(() => { p = null; }, C.ScreenSpaceEventType.LEFT_UP);
    regardSol.h.setInputAction(e => {
      if (!p || !regardSol.on) return;
      const dx = e.endPosition.x - e.startPosition.x, dy = e.endPosition.y - e.startPosition.y;
      cam.setView({ orientation: { heading: cam.heading - dx * 0.0032, pitch: Math.max(-1.2, Math.min(1.2, cam.pitch + dy * 0.0032)), roll: 0 } });
      scene.requestRender();
    }, C.ScreenSpaceEventType.MOUSE_MOVE);
    regardSol.h.setInputAction(d => { // molette : focale (zoom optique), la position reste au sol
      cam.frustum.fov = Math.max(18 * RAD, Math.min(75 * RAD, cam.frustum.fov * (d > 0 ? 0.92 : 1.08))); scene.requestRender();
    }, C.ScreenSpaceEventType.WHEEL);
  }
  regardSol.on = on;
  if (!on) cam.frustum.fov = 62 * RAD;
}
function libre() { regardSol(false); }

function demarrerOrbite(v, duree) {
  libre();
  const centre = C.Cartesian3.fromDegrees(v.lon, v.lat, v.h + GEOIDE);
  const cap0 = cam.heading;
  const dest = (hd) => { const t = C.Transforms.eastNorthUpToFixedFrame(centre), off = new C.HeadingPitchRange(hd, v.site * RAD, v.portee); const p = new C.Cartesian3(); const cl = Math.cos(off.pitch); const loc = new C.Cartesian3(-Math.sin(hd) * cl * off.range, -Math.cos(hd) * cl * off.range, -Math.sin(off.pitch) * off.range); return C.Matrix4.multiplyByPoint(t, loc, p); };
  actif('vol', true);
  cam.flyTo({
    destination: dest(cap0), duration: INSTANT ? 0 : duree, orientation: { heading: cap0, pitch: v.site * RAD, roll: 0 }, easingFunction: C.EasingFunction.QUINTIC_IN_OUT,
    complete: () => { actif('vol', false); orbite = { centre, cap: cap0, site: v.site * RAD, portee: v.portee, t: performance.now() }; actif('orbite', true); }, cancel: () => actif('vol', false)
  });
}
function arreterOrbite() { if (!orbite) return; orbite = null; cam.lookAtTransform(C.Matrix4.IDENTITY); actif('orbite', false); }

let tPrec = performance.now();
function boucle() {
  const t = performance.now(), dt = Math.min(0.25, (t - tPrec) / 1000); tPrec = t;
  if (orbite) {
    orbite.cap += dt * 2.6 * RAD; // un tour en ≈ 2 min 20 s
    cam.lookAt(orbite.centre, new C.HeadingPitchRange(orbite.cap, orbite.site, orbite.portee));
  }
  if (marcheOn) pasMarche(dt);
}

/* ---------------- marcher librement ---------------- */
let marcheOn = false, sol = null, solT = 0;
const touches = new Set();
function marche(on, silencieux) {
  marcheOn = on; bascule('bMarche', on); document.body.classList.toggle('marche', on);
  arreterOrbite();
  if (on) {
    regardSol(true);
    // départ : au point du relief visé au centre de l'écran si la caméra est haute, sinon sur place
    const cg = C.Cartographic.fromCartesian(cam.positionWC);
    const hs = scene.sampleHeight(cg);
    if (hs == null || cg.height - hs > 60) {
      const p = scene.pickPosition(new C.Cartesian2(innerWidth / 2, innerHeight * .62));
      if (p) { const g = C.Cartographic.fromCartesian(p); cam.setView({ destination: C.Cartesian3.fromRadians(g.longitude, g.latitude, g.height + 1.7), orientation: { heading: cam.heading, pitch: 0, roll: 0 } }); }
    }
    sol = null; actif('marche', true);
    $('aideNav').textContent = 'Z Q S D ou flèches : marcher · Maj : courir · glisser : regarder · Échap : arrêter';
    if (!silencieux) toast('Marche : Z Q S D ou flèches, Maj pour courir, Échap pour arrêter');
  } else { actif('marche', false); touches.clear(); }
}
function pasMarche(dt) {
  const f = (touches.has('z') || touches.has('w') || touches.has('arrowup') ? 1 : 0) - (touches.has('s') || touches.has('arrowdown') ? 1 : 0);
  const l = (touches.has('d') || touches.has('arrowright') ? 1 : 0) - (touches.has('q') || touches.has('a') || touches.has('arrowleft') ? 1 : 0);
  const v = (touches.has('shift') ? 22 : 5) * dt;
  const g = C.Cartographic.fromCartesian(cam.positionWC), hd = cam.heading;
  if (f || l) {
    const de = (Math.sin(hd) * f + Math.cos(hd) * l) * v, dn = (Math.cos(hd) * f - Math.sin(hd) * l) * v;
    g.latitude += dn / 6378137; g.longitude += de / (6378137 * Math.cos(g.latitude));
  }
  const t = performance.now();
  if (t - solT > 90) { solT = t; const h = scene.sampleHeight(new C.Cartographic(g.longitude, g.latitude), undefined, 0.6); if (h != null) sol = h; }
  const cible = (sol ?? g.height - 1.7) + 1.7;
  g.height += (cible - g.height) * Math.min(1, dt * 7);
  cam.setView({ destination: C.Cartesian3.fromRadians(g.longitude, g.latitude, g.height), orientation: { heading: hd, pitch: cam.pitch, roll: 0 } });
}

/* ---------------- clavier ---------------- */
function clavier(e) {
  if ((e.target.closest && e.target.closest('input,select,textarea')) || e.metaKey || e.ctrlKey) return;
  const k = e.key.toLowerCase();
  if (marcheOn && ['z', 'q', 's', 'd', 'w', 'a', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'].includes(k)) {
    touches.add(k); e.preventDefault();
    const up = ev => { touches.delete(ev.key.toLowerCase()); if (ev.key === 'Shift') touches.delete('shift'); };
    addEventListener('keyup', up, { once: false });
    return;
  }
  if (k === 'escape') { if (marcheOn) marche(false); if (document.body.classList.contains('cinema')) cinema(false); return; }
  if (k === 'n') $('bNeige').click();
  else if (k === 'l') $('bLigne').click();
  else if (k === 'e' && !$('bExpo').hidden) $('bExpo').click();
  else if (k === 'c') $('bComparer').click();
  else if (k === 'f') $('bEcran').click();
  else if (k === ' ') { e.preventDefault(); $('bCinema').click(); }
  else if (/^[1-9]$/.test(k) && VUES[+k - 1]) allerVue(VUES[+k - 1].id);
  else if (k === 'arrowright' || k === 'arrowleft') {
    arreterLecture();
    const i = ORDRE.indexOf(st.cmp ? st.B : st.p), j = Math.max(0, Math.min(ORDRE.length - 1, (i < 0 ? 0 : i) + (k === 'arrowright' ? 1 : -1)));
    choisir(ORDRE[j]);
  }
}
addEventListener('keyup', e => touches.delete(e.key.toLowerCase()));
addEventListener('blur', () => touches.clear());

/* ---------------- mode cinéma ---------------- */
function cinema(on) {
  document.body.classList.toggle('cinema', on); bascule('bCinema', on);
  if (on) { if (st.cmp) comparer(false); allerVue('orbite', { duree: 5 }); lire(true); }
  else { arreterLecture(); arreterOrbite(); }
}

/* ---------------- survol du relief ---------------- */
function survolRelief() {
  const el = $('survol'); let t = 0, last = null;
  viewer.canvas.addEventListener('pointermove', e => {
    last = e; if (t) return;
    t = setTimeout(() => {
      t = 0; if (!last || marcheOn || document.body.classList.contains('cinema')) { el.hidden = true; return; }
      const r = viewer.canvas.getBoundingClientRect(), s = viewer.canvas.width / r.width;
      let p; try { p = scene.pickPosition(new C.Cartesian2((last.clientX - r.left), (last.clientY - r.top))); } catch (_) { p = null; }
      if (!p) { el.hidden = true; return; }
      const g = C.Cartographic.fromCartesian(p), h = g.height - GEOIDE;
      const tr = tranche(M.alts, h), droite = st.cmp && last.clientX / innerWidth > st.rideau;
      const P = st.cmp ? perOf(droite ? st.B : st.A) : perOf(st.p);
      let txt = `<b>${nf(Math.round(h / 10) * 10)} m</b>`;
      if (tr.i < 0) txt += `<br><span>Sous 600 m : hors des tranches du jeu de données.</span>`;
      else txt += `<br>${nf(P.vals.jours[tr.i])} jours de neige au sol <span>· ${esc(P.titre)}${P.fam === 'm' && P.id !== 'hist' ? ' · ' + st.scn : ''}</span><br><span>Tranche ${nf(tr.alt)} m ${DU_DEP}${tr.hors === 'haut' ? ' (la plus haute du jeu)' : ''}</span>`;
      el.innerHTML = txt; el.hidden = false;
      el.style.left = Math.min(innerWidth - 270, last.clientX + 16) + 'px'; el.style.top = (last.clientY + 18) + 'px';
      void s;
    }, 110);
  });
  viewer.canvas.addEventListener('pointerleave', () => { el.hidden = true; });
  viewer.canvas.addEventListener('pointerdown', () => { el.hidden = true; });
}

/* ---------------- étiquettes (sommets et lieux), cachées derrière le relief ---------------- */
async function etiquettes() {
  await document.fonts.ready;
  const ents = viewer.entities, items = [...SOMMETS.map(s => ({ ...s, type: 's' })), ...LIEUX.map(l => ({ ...l, type: 'l' }))];
  let hs = [];
  try { hs = await scene.sampleHeightMostDetailed(items.map(s => C.Cartographic.fromDegrees(s.lon, s.lat)), [], 2); } catch (e) { hs = []; }
  items.forEach((s, i) => {
    const hh = (hs[i] && hs[i].height != null ? hs[i].height : (s.alt || STATION.alt) + GEOIDE);
    ents.add({
      position: C.Cartesian3.fromDegrees(s.lon, s.lat, hh + (s.type === 's' ? 12 : 25)),
      point: s.type === 's' ? { pixelSize: 4, color: C.Color.WHITE, outlineColor: C.Color.BLACK.withAlpha(.45), outlineWidth: 1, distanceDisplayCondition: new C.DistanceDisplayCondition(0, 34000) } : undefined,
      label: {
        text: s.type === 's' ? `${s.nom}\n${nf(s.alt)} m` : s.nom.toUpperCase(),
        font: s.type === 's' ? '560 13px Inter, sans-serif' : '500 11.5px Inter, sans-serif',
        fillColor: C.Color.WHITE, outlineColor: C.Color.fromCssColorString('rgba(8,12,18,.72)'), outlineWidth: 3, style: C.LabelStyle.FILL_AND_OUTLINE,
        verticalOrigin: C.VerticalOrigin.BOTTOM, pixelOffset: new C.Cartesian2(0, s.type === 's' ? -9 : 0),
        translucencyByDistance: new C.NearFarScalar(14000, 1, 30000, 0.0), distanceDisplayCondition: new C.DistanceDisplayCondition(0, s.type === 's' ? 30000 : 16000),
        scaleByDistance: new C.NearFarScalar(2000, 1.06, 26000, .86)
      }
    });
  });
  scene.requestRender();
}

/* ---------------- adresse partageable ---------------- */
function ecrireHash() {
  const h = new URLSearchParams({ station: STATION.id, vue: st.vue, p: st.cmp ? st.B : st.p, scn: st.scn, seuil: st.seuil });
  if (st.p === 'saison' && !st.cmp) h.set('saison', M ? M.annees[st.saison] : 2006);
  if (st.cmp) h.set('cmp', st.A + ',' + st.B);
  if (st.ligne) h.set('limite', 1);
  if (!st.neige) h.set('neige', 0);
  if (!st.expo) h.set('expo', 0);
  history.replaceState(null, '', '#' + h.toString());
}
function lireHash() {
  const h = new URLSearchParams(location.hash.slice(1));
  if (VUES.some(v => v.id === h.get('vue'))) st.vue = h.get('vue');
  if ([...ORDRE, 'saison'].includes(h.get('p'))) st.p = h.get('p');
  if (SCN[h.get('scn')]) st.scn = h.get('scn');
  if (SEUILS.includes(+h.get('seuil'))) st.seuil = +h.get('seuil');
  if (h.get('saison')) st.saison = Math.max(0, Math.min(53, +h.get('saison') - 1961));
  if (h.get('cmp')) { const [a, b] = h.get('cmp').split(','); if (ORDRE.includes(a) && ORDRE.includes(b)) { st.cmp = true; st.A = a; st.B = b; } }
  st.ligne = h.get('limite') === '1'; st.neige = h.get('neige') !== '0'; st.expo = h.get('expo') !== '0';
}

/* ---------------- méthode ---------------- */
function methode() {
  return `<p>Cette vue pose sur un relief photographié une neige <b>illustrative</b>, construite à partir des données du Climate Data Store. Ce n’est ni une photographie d’hiver, ni une prévision pour ${esc(STATION.court)}.</p>
  <h3>Le relief et l’image</h3>
  <p>Maillage 3D et textures : Google Photorealistic 3D Tiles, servies par Cesium ion. Les photographies ont été prises hors de l’hiver : les glaciers et névés visibles${STATION.glaciers ? ' (' + STATION.glaciers + ')' : ''} sont ceux de l’image, ils ne viennent pas des données climatiques et ne changent pas avec la frise.</p>
  <h3>Les données</h3>
  <ul><li>Jeu C3S <i>Mountain tourism meteorological and snow indicators for Europe</i> (sis-tourism-snow-indicators), département ${DU_DEP}, une valeur par tranche de 100 m de 600 à ${nf(M.alts[M.alts.length - 1])} m. ${esc(STATION.court)} hérite des valeurs de son département : aucune donnée locale n’est inventée.</li>
  <li>Passé reconstitué : réanalyse UERRA et modèle de neige Crocus, saisons 1961-1962 à 2014-2015 (l’année d’un fichier est celle du début de la saison, vérifié dans les NetCDF). Moyennes de 30 saisons : 1961-1991 et 1985-2015.</li>
  <li>Simulations : moyenne de 9 couples de modèles EURO-CORDEX ; référence 1986-2005 et horizons 2021-2040, 2041-2060, 2081-2100, en RCP4.5 (émissions modérées) ou RCP8.5 (fortes émissions). Les écarts sont toujours calculés modèle contre modèle. Réanalyse et simulations ne se comparent pas directement.</li>
  <li>Grandeurs : jours avec au moins 30 cm de neige naturelle au sol (sans neige de culture ni damage) ; température moyenne de novembre à avril ; neige tombée de novembre à avril en mm d’eau (1 mm = 1 kg m⁻²).</li></ul>
  <h3>Du chiffre à l’image</h3>
  <ul><li>Pour chaque point du maillage, on calcule son altitude (hauteur sur l’ellipsoïde moins ${nf(GEOIDE, 1)} m de géoïde, ${esc(STATION.geoideSrc)} ; précision de quelques mètres).</li>
  <li>On lit le nombre de jours de neige au sol de la tranche de 100 m ; entre deux tranches, la valeur passe linéairement d’un centre à l’autre pour éviter des marches de 100 m. Au-dessus de ${nf(M.alts[M.alts.length - 1])} m, la valeur de cette tranche, la plus haute du jeu, est reprise telle quelle (pas d’extrapolation).</li>
  <li>La neige couvre à moitié là où la tranche atteint le seuil de <b>${st.seuil} jours</b> (neige durable), entièrement au-delà d’environ ${st.seuil + 45} jours, pas du tout sous ${st.seuil - 55} jours. Un bruit de quelques dizaines de mètres dessine un bord naturel. Les parois quasi verticales gardent un peu moins de neige ; en forêt, le sol reste en partie sombre. Ces trois règles sont des choix de rendu, pas des données.</li>
  <li>La limite affichée est l’altitude la plus basse au-dessus de laquelle toutes les tranches atteignent le seuil, interpolée entre deux tranches (indicateur E de l’atlas). Quand le profil départemental est irrégulier, des bandes de neige partielle peuvent apparaître sous la limite : elles reflètent les données, pas le terrain.</li></ul>
  <h3>L’exposition des versants (bouton « Versants »)</h3>
  ${EXPO ? `<ul><li><b>Mesure réelle</b> : sur ${esc(EXPO.nom)} (carré de 30 km × 30 km), toutes les images Sentinel-2 des hivers 2018-2019 à 2024-2025 (${nf(EXPO.dates)} dates) ont été classées neige / pas neige à 20 m, puis croisées avec l’altitude et l’orientation du relief (MNT Copernicus GLO-30 ; forêts, bâti et eau exclus, ESA WorldCover). Résultat : à altitude égale, un versant nord garde la neige comme un terrain ${nf(EXPO.decalage_retenu.N)} m plus haut, un versant sud la perd comme un terrain ${nf(-EXPO.decalage_retenu.S)} m plus bas (médiane entre 1 500 et 3 000 m).</li>
  <li><b>Estimation</b> : la neige illustrée lit les jours de neige du jeu C3S à cette altitude « équivalente » (altitude + décalage de l’orientation du point, effet nul sur les replats). On suppose que le décalage mesuré aujourd’hui (neige de toute épaisseur) vaut aussi pour les jours avec au moins 30 cm et pour le climat futur. La limite tracée suit elle aussi l’exposition ; le chiffre du panneau reste celui du jeu, avec l’estimation nord / sud en dessous.</li></ul>` : '<p>Données d’exposition indisponibles.</p>'}
  <h3>Ce que l’image ne dit pas</h3>
  <p>Elle ne montre ni l’enneigement d’un jour donné, ni l’effet du vent ou des avalanches, ni la neige de culture des pistes. L’effet de l’exposition est une estimation fondée sur des observations récentes, pas une simulation par versant. L’atlas complet détaille la méthode : <a href="../v6/#methode">espace Méthode</a>.</p>
  <h3>Seuil de neige durable</h3>
  <p><label>Seuil : <select id="mSeuil">${SEUILS.map(s => `<option ${s === st.seuil ? 'selected' : ''} value="${s}">${s} jours</option>`).join('')}</select></label> (100 jours par défaut, comme dans l’atlas : environ trois mois de neige au sol).</p>
  <h3>Crédits</h3>
  <p>Données climatiques : Copernicus Climate Change Service (C3S), licence Copernicus. Exposition : Copernicus Sentinel-2 (ESA), Copernicus DEM GLO-30, ESA WorldCover 2021. Relief et images : Google (Photorealistic 3D Tiles), via Cesium ion. Moteur : CesiumJS 1.148.1 (Apache 2.0). Altitudes des sommets : IGN.</p>`;
}
document.addEventListener('change', e => { if (e.target.id === 'mSeuil') { st.seuil = +e.target.value; appliquer(900); } });
// accès pour les tests automatiques et la console
window.A2H = { st, allerVue, appliquer, comparer, cinema, marche, scene: () => scene, cam: () => cam, pret: () => !!tileset && tileset.tilesLoaded };
