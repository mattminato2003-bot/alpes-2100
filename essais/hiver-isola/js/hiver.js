/* Isola 2000 en hiver : essai de rendu (MapLibre, relief et images d'hiver servis à côté de la page). */
import * as maplibregl from '../lib/maplibre-gl.js';
import { DEM } from './tuiles.js';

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
const planche = memo(PETIT ? 4 : 10, async nom => {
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
maplibregl.addProtocol('hiver', async ({ url }) => ({ data: await tuile('i', ...url.split('//')[1].split('/').map(Number)) }));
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

/* Points de vue : position de l'œil (lon, lat, m) puis point visé (lon, lat, m). */
const VUES = [
  { nom: 'Mont Malinvern', de: [7.186, 44.1795, 2930], a: [7.1893, 44.199, 2700] },
  { nom: 'Vue d’ensemble', de: [7.085, 44.135, 4300], a: [7.172, 44.196, 2150] },
  { nom: 'La station', de: [7.131, 44.1995, 2820], a: [7.163, 44.183, 2150] },
  { nom: 'Crêtes de l’est', de: [7.180, 44.176, 2950], a: [7.2047, 44.1823, 2600] }
];
const SOMMETS = [['Mont Malinvern', 2939, 7.18925, 44.1993], ['Isola 2000', 2000, 7.158, 44.187], ['Mont Mounier', 2817, 6.9719, 44.15431], ['Cime du Gélas', 3143, 7.3839, 44.1233]];

const vers = v => map.calculateCameraOptionsFromTo(v.de.slice(0, 2), v.de[2], v.a.slice(0, 2), v.a[2]);
const map = new maplibregl.Map({
  container: 'carte', attributionControl: false, center: [7.158, 44.187], zoom: 13, pitch: 70, maxPitch: 84, minZoom: 9.5, maxZoom: 17.5,
  maxBounds: [[6.6, 43.7], [7.75, 44.65]], pixelRatio: Math.min(devicePixelRatio, 2), centerClampedToGround: false,
  canvasContextAttributes: { antialias: true },
  style: {
    version: 8, sources, layers, terrain: { source: 'relief', exaggeration: 1 },
    sky: { 'sky-color': '#4f8fd6', 'horizon-color': '#d6e6f4', 'fog-color': '#a4c4e4', 'sky-horizon-blend': .8, 'horizon-fog-blend': .6, 'fog-ground-blend': .3, 'atmosphere-blend': 0 }
  }
});
/* Finesse des tuiles selon leur vraie distance à l'œil : MapLibre la règle sur le centre de la vue, ce qui rend flou
   le premier plan d'une vue rasante. Sur téléphone, un demi-niveau de moins. */
const PLUS = PETIT ? 0 : .5;
const finesse = (centre, d2, dz, dc) => centre + PLUS + Math.min(3.5, Math.log2(dc / Math.max(1e-9, Math.hypot(d2, dz * .6))));
map.on('style.load', () => { for (const id in sources) map.getSource(id).calculateTileZoom = finesse; });
window.HIVER = map;

let vue = 0, tour = 0;
const boutons = VUES.map((v, i) => {
  const b = document.createElement('button');
  b.textContent = v.nom; b.onclick = () => aller(i); $('vues').append(b);
  return b;
});
function aller(i, direct) {
  arreter(); vue = i;
  boutons.forEach((b, k) => b.setAttribute('aria-pressed', k === i));
  if (!direct) boutons[i].scrollIntoView({ inline: 'center', block: 'nearest', behavior: reduit ? 'auto' : 'smooth' });
  const c = vers(VUES[i]);
  if (direct || reduit) map.jumpTo(c); else map.flyTo({ ...c, duration: 3500, curve: 1.1, essential: true });
}
function arreter() { cancelAnimationFrame(tour); tour = 0; $('survol').setAttribute('aria-pressed', false); }
/* Survol : tour complet autour du point visé en 80 s, en passant toujours 250 m au-dessus du sol. */
async function sol(lon, lat) {
  const n = 2 ** 12, x = (lon + 180) / 360 * n, r = lat * Math.PI / 180, y = (1 - Math.asinh(Math.tan(r)) / Math.PI) / 2 * n;
  const cle = `12/${Math.floor(x)}_${Math.floor(y)}`;
  return dispo.has(cle) ? (await altitudes(cle))[Math.floor(y % 1 * 512) * 512 + Math.floor(x % 1 * 512)] - 32768 : 0;
}
$('survol').onclick = async () => {
  if (tour) return arreter();
  const v = VUES[vue], kx = 111320 * Math.cos(v.a[1] * Math.PI / 180), ky = 111132;
  const dx = (v.de[0] - v.a[0]) * kx, dy = (v.de[1] - v.a[1]) * ky, ray = Math.hypot(dx, dy), a0 = Math.atan2(dy, dx), N = 72;
  const pos = a => [v.a[0] + ray * Math.cos(a) / kx, v.a[1] + ray * Math.sin(a) / ky];
  $('survol').setAttribute('aria-pressed', true); tour = -1;
  const g = await Promise.all(Array.from({ length: N }, (_, i) => sol(...pos(a0 + i / N * 2 * Math.PI))));
  if (tour !== -1) return;
  const h = g.map((_, i) => Math.max(v.de[2], ...[-3, -2, -1, 0, 1, 2, 3].map(k => g[(i + k + N) % N] + 250)));
  const m = h.map((_, i) => [-2, -1, 0, 1, 2].reduce((s, k) => s + h[(i + k + N) % N], 0) / 5);
  boutons.forEach((b, k) => b.setAttribute('aria-pressed', k === vue)); map.stop();
  let t0 = performance.now(), p = 0;
  const pas = t => {
    p = (p + Math.max(0, Math.min(t - t0, 60)) / 80000) % 1; t0 = t;
    const i = Math.floor(p * N), f = p * N - i, alt = m[i] * (1 - f) + m[(i + 1) % N] * f;
    map.jumpTo(vers({ de: [...pos(a0 + p * 2 * Math.PI), alt], a: v.a })); tour = requestAnimationFrame(pas);
  };
  tour = requestAnimationFrame(pas);
};
for (const e of ['mousedown', 'touchstart', 'wheel']) map.on(e, () => { if (tour) arreter(); boutons.forEach(b => b.setAttribute('aria-pressed', false)); });

const reperes = SOMMETS.map(([nom, alt, lon, lat]) => {
  const d = document.createElement('div'); d.className = 'sommet'; d.textContent = nom;
  const s = document.createElement('span'); s.textContent = `${alt.toLocaleString('fr-FR')} m`; d.append(s);
  return new maplibregl.Marker({ element: d, anchor: 'bottom', opacityWhenCovered: '0' }).setLngLat([lon, lat]).addTo(map);
});
$('noms').onclick = () => {
  const on = $('noms').getAttribute('aria-pressed') !== 'true';
  $('noms').setAttribute('aria-pressed', on); reperes.forEach(r => { r.getElement().hidden = !on; });
};

/* Attente : part des tuiles demandées déjà reçues. */
let demandees = 0, recues = 0;
map.on('dataloading', e => { if (e.tile) demandees++; });
const fini = () => { $('attente').hidden = true; };
map.on('data', e => {
  if (!e.tile) return;
  recues++; const part = recues / Math.max(demandees, 12);
  $('attente').querySelector('b').style.width = `${Math.max(4, Math.min(100, 100 * part))}%`;
  if (recues > 40 && part > .85) fini();
});
map.once('idle', fini);
map.on('error', e => console.warn('carte', e.error?.message));
aller(0, true);
