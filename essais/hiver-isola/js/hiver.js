/* Isola 2000 en hiver : essai de rendu (MapLibre, relief et images d'hiver servis à côté de la page). */
import * as maplibregl from '../lib/maplibre-gl.js';
import { DEM } from './tuiles.js';
import { ALTS, CLIMAT } from './climat.js';

const $ = id => document.getElementById(id);
const base = new URL('..', import.meta.url).href;
const PETIT = matchMedia('(pointer: coarse)').matches;
const reduit = matchMedia('(prefers-reduced-motion: reduce)').matches;
maplibregl.setWorkerUrl(new URL('lib/maplibre-gl-worker.js', base).href);

/* Relief : la finesse varie selon l'endroit. Une tuile qui n'existe pas est agrandie depuis la tuile parente. */
const dispo = new Set(DEM.flatMap(([z, x0, y0, x1, y1]) => {
  const t = [];
  for (let x = x0; x < x1; x++) for (let y = y0; y < y1; y++) t.push(`${z}/${x}_${y}`);
  return t;
}));
/* Les tuiles voyagent par planches de 2 048 px (4 × 4 tuiles de relief ou 2 × 2 images). */
function memo(max, faire) {
  const m = new Map();
  return cle => {
    const v = m.get(cle) || faire(cle);
    m.delete(cle); m.set(cle, v);
    if (m.size > max) m.delete(m.keys().next().value);
    v.catch(() => m.delete(cle));
    return v;
  };
}
const brut = { colorSpaceConversion: 'none', premultiplyAlpha: 'none' };
const planche = memo(PETIT ? 6 : 18, async nom => {
  const r = await fetch(`${base}t/${nom}.webp`);
  if (!r.ok) throw new Error(`${nom} : ${r.status}`);
  return createImageBitmap(await r.blob(), brut);
});
async function tuile(genre, z, x, y) {
  const n = genre === 'd' ? 4 : 2, t = 2048 / n;
  const p = await planche(`${genre}${z}_${Math.floor(x / n)}_${Math.floor(y / n)}`);
  return createImageBitmap(p, x % n * t, y % n * t, t, t, brut);
}
const altitudes = memo(24, async cle => {
  const [z, x, y] = cle.split(/[/_]/).map(Number);
  const c = new OffscreenCanvas(512, 512).getContext('2d', { willReadFrequently: true });
  c.drawImage(await tuile('d', z, x, y), 0, 0);
  const d = c.getImageData(0, 0, 512, 512).data, h = new Float32Array(512 * 512);
  for (let i = 0; i < h.length; i++) h[i] = d[4 * i] * 256 + d[4 * i + 1] + d[4 * i + 2] / 256;
  return h;
});

/* Neige durable : l'image enneigée est posée sur le sol nu là où la période garde assez de jours de neige.
   Chaque tuile porte son « altitude équivalente » (altitude + versant + creux et parois) codée (h - 800) / 9 m. */
const etat = { p: 'hist', s: 'f' };
const cleClimat = () => etat.p === 'hist' ? 'hist' : `${etat.p}-${etat.s}`;
const lisse = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function joursA(v, h) {
  const x = Math.min(ALTS.length - 1, Math.max(0, (h - ALTS[0]) / 100)), i = Math.floor(x), j = Math.min(i + 1, ALTS.length - 1);
  return v[i] + (v[j] - v[i]) * (x - i);
}
/* bruit répétable de 512 px, valeurs réparties également de 0 à 1 : dessine un bord en taches et langues */
const BRUIT = (() => {
  const T = 512, b = new Float32Array(T * T); let g = 7;
  const alea = () => (g = g * 16807 % 2147483647) / 2147483647;
  for (let n = 8, a = 1; n <= 256; n *= 2, a *= .62) {
    const c = Float32Array.from({ length: n * n }, alea), e = T / n;
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
      const i = Math.floor(x / e), j = Math.floor(y / e), u = lisse(0, 1, x / e - i), v = lisse(0, 1, y / e - j), k = (i + 1) % n, l = (j + 1) % n;
      b[y * T + x] += a * ((c[j * n + i] * (1 - u) + c[j * n + k] * u) * (1 - v) + (c[l * n + i] * (1 - u) + c[l * n + k] * u) * v);
    }
  }
  const o = Uint32Array.from(b, (_, i) => i).sort((p, q) => b[p] - b[q]), r = new Uint8Array(b.length);
  o.forEach((i, k) => { r[i] = Math.floor(k / o.length * 256); });
  return r;
})();
async function composer(z, x, y) {
  if (etat.p === 'photo') return tuile('i', z, x, y);
  const v = CLIMAT[cleClimat()].jours;
  const part = Float32Array.from({ length: 256 }, (_, i) => lisse(40, 150, joursA(v, 800 + 9 * i)) * 256);
  const d = z === 11 ? 1 : 0, zn = z - d, xn = x >> d, yn = y >> d, e = 1 << d, ox = x % e, oy = y % e;  // le sol nu s'arrête au niveau 10 au loin
  const [hiver, nue] = await Promise.all([tuile('i', z, x, y), planche(`n${zn}_${xn >> 1}_${yn >> 1}`)]);
  const a = xn % 2, b = yn % 2, M = 512;
  const m = new OffscreenCanvas(M, M).getContext('2d', { willReadFrequently: true });
  m.drawImage(nue, (b * 2 + a) * M + ox * M / e, 2048 + oy * M / e, M / e, M / e, 0, 0, M, M);
  const im = m.getImageData(0, 0, M, M), q = im.data;
  const pas = 2 ** (15 - z) * .4, x0 = x * M * pas % 512, y0 = y * M * pas % 512;
  for (let j = 0, i = 0; j < M; j++) {
    const l = (Math.floor(y0 + j * pas) & 511) << 9;
    for (let k = 0; k < M; k++, i += 4) {
      const c = (part[q[i]] - BRUIT[l | (Math.floor(x0 + k * pas) & 511)] + 18) * 7.1;
      q[i + 3] = c < 0 ? 0 : c > 255 ? 255 : c;
    }
  }
  m.putImageData(im, 0, 0);
  const c = new OffscreenCanvas(1024, 1024).getContext('2d');
  c.drawImage(m.canvas, 0, 0, 1024, 1024);
  c.globalCompositeOperation = 'source-in'; c.drawImage(hiver, 0, 0);
  c.globalCompositeOperation = 'destination-over'; c.drawImage(nue, a * 1024 + ox * 1024 / e, b * 1024 + oy * 1024 / e, 1024 / e, 1024 / e, 0, 0, 1024, 1024);
  hiver.close();
  return c.canvas.transferToImageBitmap();
}
maplibregl.addProtocol('hiver', async ({ url }) => ({ data: await composer(...url.split('//')[1].split('/').map(Number)) }));
maplibregl.addProtocol('relief', async ({ url }) => {
  const [z, x, y] = url.split('//')[1].split('/').map(Number);
  if (dispo.has(`${z}/${x}_${y}`)) return { data: await tuile('d', z, x, y) };
  let k = 1;
  while (k <= z && !dispo.has(`${z - k}/${x >> k}_${y >> k}`)) k++;
  const c = new OffscreenCanvas(512, 512).getContext('2d'), im = c.createImageData(512, 512), d = im.data;
  const h = k <= z ? await altitudes(`${z - k}/${x >> k}_${y >> k}`) : null;
  const e = 1 / (1 << k), ox = (x % (1 << k)) * 512 * e, oy = (y % (1 << k)) * 512 * e;
  const borne = v => Math.min(511, Math.max(0, v));
  for (let j = 0, i = 0; j < 512; j++) {
    const v = oy + (j + .5) * e - .5, v0 = Math.floor(v), fv = v - v0, a = borne(v0) * 512, b = borne(v0 + 1) * 512;
    for (let q = 0; q < 512; q++, i += 4) {
      let t = 32768;
      if (h) {
        const u = ox + (q + .5) * e - .5, u0 = Math.floor(u), fu = u - u0, l = borne(u0), r = borne(u0 + 1);
        t = (h[a + l] * (1 - fu) + h[a + r] * fu) * (1 - fv) + (h[b + l] * (1 - fu) + h[b + r] * fu) * fv;
      }
      d[i] = t >> 8; d[i + 1] = t & 255; d[i + 2] = (t % 1) * 256; d[i + 3] = 255;
    }
  }
  c.putImageData(im, 0, 0);
  return { data: await (await c.canvas.convertToBlob({ type: 'image/png' })).arrayBuffer() };
});

/* Images d'hiver : un étage par finesse, le plus fin au-dessus. */
const GRAND = [6.2, 43.3, 8.1, 44.95];
const ETAGES = { loin: [8, 11, GRAND], e12: [12, 12, [6.8, 43.95, 7.5, 44.45]], e13: [13, 13, [6.98, 44.08, 7.32, 44.32]], e14: [14, 14, [7.04, 44.12, 7.24, 44.26]], e15: [15, 15, [7.095, 44.155, 7.215, 44.225]] };
const sources = { relief: { type: 'raster-dem', tiles: ['relief://{z}/{x}/{y}'], encoding: 'terrarium', tileSize: 512, minzoom: 8, maxzoom: 14 } };
const layers = [{ id: 'fond', type: 'background', paint: { 'background-color': '#cbd6e0' } }];
for (const [id, [minzoom, maxzoom, bounds]] of Object.entries(ETAGES)) {
  sources[id] = { type: 'raster', tiles: ['hiver://{z}/{x}/{y}'], tileSize: 512, minzoom, maxzoom, bounds };
  layers.push({ id, type: 'raster', source: id, paint: { 'raster-fade-duration': 0, 'raster-resampling': 'linear' } });
}

/* Points de vue : position de l'œil (lon, lat, m) puis point visé, posé sur le sol (lon, lat, m). */
const VUES = [
  { nom: 'Vue d’ensemble', de: [7.100, 44.140, 4300], a: [7.166, 44.191, 2130] },
  { nom: 'La station', de: [7.131, 44.1995, 2900], a: [7.158, 44.1855, 2010] },
  { nom: 'Mont Malinvern', de: [7.184, 44.1775, 3250], a: [7.1889, 44.1986, 2900] },
  { nom: 'Crêtes de l’est', de: [7.180, 44.176, 3080], a: [7.2047, 44.1823, 2860] }
];
const SOMMETS = [['Mont Malinvern', 2939, 7.1889, 44.1986], ['Isola 2000', 2000, 7.158, 44.187], ['Mont Mounier', 2817, 6.9719, 44.15431]];

const map = new maplibregl.Map({
  container: 'carte', attributionControl: false, center: [7.166, 44.191], zoom: 12.4, pitch: 62, maxPitch: 80, minZoom: 10, maxZoom: 17,
  maxBounds: [[6.35, 43.5], [7.95, 44.85]], pixelRatio: Math.min(devicePixelRatio, 1.5), dragRotate: true, doubleClickZoom: false,
  canvasContextAttributes: { antialias: true },
  style: {
    version: 8, sources, layers, terrain: { source: 'relief', exaggeration: 1 },
    sky: { 'sky-color': '#4f8fd6', 'horizon-color': '#d6e6f4', 'fog-color': '#a4c4e4', 'sky-horizon-blend': .8, 'horizon-fog-blend': .6, 'fog-ground-blend': .3, 'atmosphere-blend': 0 }
  }
});
/* Finesse des tuiles selon leur vraie distance à l'œil : MapLibre la règle sur le centre de la vue, ce qui rend flou
   le premier plan d'une vue rasante. */
const PLUS = PETIT ? -.4 : .2;
const finesse = (centre, d2, dz, dc) => centre + PLUS + Math.min(3, Math.log2(dc / Math.max(1e-9, Math.hypot(d2, dz * .6))));
map.on('style.load', () => { for (const id in sources) map.getSource(id).calculateTileZoom = finesse; });
window.HIVER = map;

/* ---- Période et scénario ---- */
const nf = n => n.toLocaleString('fr-FR');
const NOMS = { hist: '1986-2005', 2050: '2050', 2100: '2100', photo: '26 janvier 2021' };
$('barres').innerHTML = [2500, 2000, 1800].map(h => `<div data-h="${h}"><span>${nf(h)} m</span><i><b></b><u></u></i><span></span></div>`).join('');
function afficher() {
  const photo = etat.p === 'photo', futur = etat.p === '2050' || etat.p === '2100', c = CLIMAT[photo ? 'hist' : cleClimat()];
  document.querySelectorAll('[data-p]').forEach(b => b.setAttribute('aria-pressed', b.dataset.p === etat.p));
  document.querySelectorAll('[data-s]').forEach(b => { b.disabled = !futur; b.setAttribute('aria-pressed', futur && b.dataset.s === etat.s); });
  $('etat').textContent = NOMS[etat.p] + (futur ? `, émissions ${etat.s === 'f' ? 'fortes' : 'modérées'}` : '');
  $('limite').textContent = photo ? 'Un vrai jour d’hiver' : c.seuil ? `Dès ${nf(Math.round(c.seuil / 50) * 50)} m` : 'Plus nulle part';
  $('phrase').textContent = photo ? 'La neige vue par satellite ce jour-là, pas une moyenne. Les barres restent celles de 1986-2005.'
    : c.seuil ? 'la neige tient au moins 100 jours par an, en moyenne sur les versants.' : 'la neige ne tient 100 jours par an, même à 2 500 m. Il en reste des plaques, moins longtemps.';
  $('barres').querySelectorAll('div').forEach(d => {
    const h = +d.dataset.h, j = joursA(c.jours, h), r = joursA(CLIMAT.hist.jours, h);
    d.querySelector('b').style.width = `${j / 1.8}%`; d.querySelector('u').style.left = `${r / 1.8}%`; d.lastElementChild.textContent = `${Math.round(j)} j`;
  });
}
function changer(quoi) {
  Object.assign(etat, quoi); afficher(); attendre();
  for (const id in ETAGES) map.refreshTiles(id);
}
document.querySelectorAll('[data-p]').forEach(b => { b.onclick = () => changer({ p: b.dataset.p }); });
document.querySelectorAll('[data-s]').forEach(b => { b.onclick = () => changer({ s: b.dataset.s }); });

/* ---- Caméra ---- */
const duree = ms => reduit ? 0 : ms;
const boutons = VUES.map((v, i) => {
  const b = document.createElement('button');
  b.textContent = v.nom; b.onclick = () => aller(i); $('vues').append(b);
  return b;
});
const choisi = i => boutons.forEach((b, k) => b.setAttribute('aria-pressed', k === i));
function aller(i, direct) {
  const v = VUES[i], c = map.calculateCameraOptionsFromTo(v.de.slice(0, 2), v.de[2], v.a.slice(0, 2), v.a[2]);
  delete c.elevation;  // le centre reste posé sur le relief
  c.pitch = Math.min(c.pitch, 80);
  if (PETIT || innerWidth < 760) c.zoom -= .5;
  if (direct || reduit) map.jumpTo(c); else map.flyTo({ ...c, duration: 2800, curve: 1.15, essential: true });
  choisi(i);
}
const GESTES = {
  gauche: () => ({ bearing: map.getBearing() - 30 }), droite: () => ({ bearing: map.getBearing() + 30 }),
  haut: () => ({ pitch: Math.min(80, map.getPitch() + 12) }), bas: () => ({ pitch: Math.max(0, map.getPitch() - 12) }),
  plus: () => ({ zoom: map.getZoom() + .7 }), moins: () => ({ zoom: map.getZoom() - .7 })
};
document.querySelectorAll('[data-n]').forEach(b => { b.onclick = () => { choisi(-1); map.easeTo({ ...GESTES[b.dataset.n](), duration: duree(450) }); }; });
map.on('dblclick', e => { choisi(-1); map.easeTo({ center: e.lngLat, zoom: map.getZoom() + .8, duration: duree(700) }); });

/* « Déplacer » : le glissement fait avancer la carte (clic droit pour tourner). « Tourner » : il fait pivoter autour du centre. */
let tourne = false, prise = null;
function mode(t) {
  tourne = t; $('tourner').setAttribute('aria-pressed', t); $('glisser').setAttribute('aria-pressed', !t);
  if (t) map.dragPan.disable(); else map.dragPan.enable();
}
$('tourner').onclick = () => mode(true); $('glisser').onclick = () => mode(false);
const toile = map.getCanvasContainer();
toile.addEventListener('pointerdown', e => { choisi(-1); prise = tourne && e.isPrimary && e.button === 0 ? { id: e.pointerId, x: e.clientX, y: e.clientY } : null; });
addEventListener('pointermove', e => {
  if (!prise || e.pointerId !== prise.id) return;
  map.jumpTo({ bearing: map.getBearing() + (e.clientX - prise.x) * .35, pitch: Math.min(80, Math.max(0, map.getPitch() - (e.clientY - prise.y) * .25)) });
  prise.x = e.clientX; prise.y = e.clientY;
});
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, () => { prise = null; });
toile.addEventListener('pointerdown', e => { if (!e.isPrimary) prise = null; });  // deux doigts : gestes de la carte

SOMMETS.forEach(([nom, alt, lon, lat]) => {
  const d = document.createElement('div'); d.className = 'sommet'; d.textContent = nom;
  const s = document.createElement('span'); s.textContent = `${nf(alt)} m`; d.append(s);
  new maplibregl.Marker({ element: d, anchor: 'bottom', opacityWhenCovered: '0' }).setLngLat([lon, lat]).addTo(map);
});

function attendre() { $('attente').hidden = false; map.once('idle', () => { $('attente').hidden = true; }); }
map.on('error', e => console.warn('carte', e.error?.message));
new ResizeObserver(() => map.resize()).observe($('scene'));
afficher(); attendre(); aller(0, true);
