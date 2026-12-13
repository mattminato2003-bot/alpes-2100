/* Alpes 2100 · prototype comparatif (lot 1)
   Sources de données partagées par les moteurs MapLibre 6 et CesiumJS, pour que la comparaison porte sur
   les moteurs et non sur les données :
   - relief : Mapterhorn (Terrarium WebP 512 px, zoom 17 en France et en Suisse, 15 en Italie ; sources d'après
     github.com/mapterhorn/mapterhorn/source-catalog : IGN RGE ALTI 1 m / LiDAR HD 0,5 m, swissALTI3D 0,5 m, TINITALY 10 m) ;
   - image : IGN BD ORTHO (France), swisstopo SWISSIMAGE (Suisse), Sentinel-2 L2A de la v3 ailleurs ;
   - limites : départements et frontières de la v3.
   Chaque requête est comptée par moteur (nombre, octets, erreurs) pour les mesures. */

export const BASE_V3 = new URL('../', location.href).href;          // racine du site v3
export const HERE = new URL('./', location.href).href;              // dossier du prototype
const TS = 512;

/* ---------- comptage réseau par moteur ---------- */
export const NET = {};
const st = tag => NET[tag] || (NET[tag] = { n: 0, bytes: 0, err: 0 });
async function getBlob(url, tag) {
  const s = st(tag); s.n++;
  try {
    const r = await fetch(url, { mode: 'cors', credentials: 'omit' });
    if (!r.ok) { s.err++; return null; }
    const b = await r.blob(); s.bytes += b.size; return b;
  } catch (e) { s.err++; return null; }
}

/* ---------- petits outils ---------- */
const lru = max => {
  const m = new Map();
  return { get(k) { const v = m.get(k); if (v !== undefined) { m.delete(k); m.set(k, v); } return v; },
           set(k, v) { m.set(k, v); while (m.size > max) m.delete(m.keys().next().value); } };
};
export const mercU = lon => (lon + 180) / 360;
export const mercV = lat => { const r = lat * Math.PI / 180; return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2; };
const vToLat = v => Math.atan(Math.sinh(Math.PI * (1 - 2 * v))) * 180 / Math.PI;
const canvas = (w, h) => (typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h }));
let EMPTY = null;
export async function emptyBitmap() { if (!EMPTY) EMPTY = await createImageBitmap(new ImageData(1, 1)); return createImageBitmap(EMPTY); }

/* ---------- Sentinel-2 L2A de la v3 (tuiles locales, mosaïques 4 x 4 à partir du zoom 8) ---------- */
let TJ = null, have = {};
export async function initV3Tiles() {
  if (TJ) return TJ;
  const r = await fetch(BASE_V3 + 'tiles/tiles.json'); TJ = await r.json();
  for (const z in TJ.have.i) have[z] = new Set(TJ.have.i[z]);
  return TJ;
}
const s2files = lru(16);
async function s2Native(z, x, y, tag) {
  const R = TJ.range[z]; if (!R || x < R[0] || x > R[1] || y < R[2] || y > R[3]) return null;
  if (!have[z] || !have[z].has((x - R[0]) + (y - R[2]) * (R[1] - R[0] + 1))) return null;
  const G = z >= TJ.groupFrom ? TJ.group : 1, X = Math.floor(x / G), Y = Math.floor(y / G);
  const url = G > 1 ? `${BASE_V3}tiles/i/${z}/${X}_${Y}.webp` : `${BASE_V3}tiles/i/${z}/${x}/${y}.webp`;
  const key = tag + url;
  let p = s2files.get(key);
  if (!p) { p = getBlob(url, tag).then(b => b && createImageBitmap(b)); s2files.set(key, p); }
  const bm = await p; if (!bm) return null;
  return createImageBitmap(bm, (x - X * G) * TS, (y - Y * G) * TS, TS, TS);
}
/** Tuile Sentinel-2 512 px (ImageBitmap) ou null. Au zoom 11 hors zone d'étude : tuile z10 agrandie, comme dans la v3. */
export async function s2Tile(z, x, y, tag) {
  await initV3Tiles();
  if (z > TJ.maxzoom) return null;
  const b = await s2Native(z, x, y, tag); if (b || z !== TJ.maxzoom) return b;
  const p = await s2Native(z - 1, x >> 1, y >> 1, tag); if (!p) return null;
  const c = canvas(TS, TS), g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
  g.drawImage(p, (x & 1) * TS / 2, (y & 1) * TS / 2, TS / 2, TS / 2, 0, 0, TS, TS); p.close();
  return createImageBitmap(c);
}
export const S2_BOUNDS = [4.55, 43.3, 7.95, 46.55];

/* ---------- orthophotos IGN et swisstopo, découpées sur le territoire national ----------
   Hors de son pays, l'IGN renvoie du blanc ou une erreur 404, et SWISSIMAGE du blanc ou une image étrangère.
   Chaque tuile est donc masquée par le contour du pays :
   - France : ADMIN EXPRESS COG de l'IGN (précision de quelques mètres), marge de 30 m ;
   - Suisse : Natural Earth 1:10m (quelques centaines de mètres), marge de 800 m. SWISSIMAGE est dessinée sous
     l'IGN : le long de la frontière franco-suisse, c'est donc le contour précis de l'IGN qui fait la limite.
   Aucun pixel n'est retiré d'après sa couleur, pour ne jamais effacer de neige. */
let PAYS = null;
export async function initPays() {
  if (PAYS) return PAYS;
  const d = await (await fetch(HERE + 'data/pays.json')).json(); PAYS = {};
  for (const f of d.features) {
    const rings = []; let u0 = 1, v0 = 1, u1 = 0, v1 = 0;
    for (const poly of f.geometry.coordinates) for (const ring of poly) {
      const r = new Float64Array(ring.length * 2);
      let a = 1, b = 1, c = 0, e = 0;
      ring.forEach(([lon, lat], i) => { const u = mercU(lon), v = mercV(lat); r[2 * i] = u; r[2 * i + 1] = v; a = Math.min(a, u); c = Math.max(c, u); b = Math.min(b, v); e = Math.max(e, v); });
      rings.push({ r, bb: [a, b, c, e] });
      u0 = Math.min(u0, a); u1 = Math.max(u1, c); v0 = Math.min(v0, b); v1 = Math.max(v1, e);
    }
    PAYS[f.properties.iso] = { rings, bbox: [u0, v0, u1, v1] };
  }
  return PAYS;
}
export const ORTHO = {
  ign: {
    iso: 'FRA', size: 256, minzoom: 6, maxzoom: 19, marge: 30,
    url: (z, x, y, tag) => `https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&STYLE=normal&TILEMATRIXSET=PM&TILEMATRIX=${z}&TILEROW=${y}&TILECOL=${x}&FORMAT=image/jpeg&_e=${tag}`,
    credit: 'Orthophotos : IGN BD ORTHO (Géoplateforme, licence ouverte Etalab 2.0)'
  },
  ch: {
    iso: 'CHE', size: 256, minzoom: 6, maxzoom: 19, marge: 800,
    url: (z, x, y, tag) => `https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.swissimage/default/current/3857/${z}/${x}/${y}.jpeg?_e=${tag}`,
    credit: 'Orthophotos : © swisstopo SWISSIMAGE'
  }
};
/* masque alpha (Uint8ClampedArray RGBA) de la tuile, null si elle est hors du pays, true si entièrement dedans */
function maskFor(kind, z, x, y) {
  const o = ORTHO[kind], P = PAYS[o.iso], N = 2 ** z, S = o.size;
  const mpp = 40075016.686 / (N * S), lat = vToLat((y + .5) / N);
  const band = o.marge / (mpp * Math.cos(lat * Math.PI / 180));        // marge en pixels de la tuile
  const pad = (band + 2) / S / N, t = [x / N - pad, y / N - pad, (x + 1) / N + pad, (y + 1) / N + pad], b = P.bbox;
  if (t[2] < b[0] || t[0] > b[2] || t[3] < b[1] || t[1] > b[3]) return null;
  const near = P.rings.filter(({ bb }) => !(t[2] < bb[0] || t[0] > bb[2] || t[3] < bb[1] || t[1] > bb[3]));
  if (!near.length) return null;
  const c = canvas(S, S), g = c.getContext('2d', { willReadFrequently: true });
  g.beginPath();
  for (const { r } of near) {
    for (let i = 0; i < r.length; i += 2) { const px = (r[i] * N - x) * S, py = (r[i + 1] * N - y) * S; i ? g.lineTo(px, py) : g.moveTo(px, py); }
    g.closePath();
  }
  g.fillStyle = '#fff'; g.fill('evenodd');
  if (band >= .5) { g.strokeStyle = '#fff'; g.lineWidth = 2 * band; g.lineJoin = 'round'; g.stroke(); }
  const m = g.getImageData(0, 0, S, S).data;
  let any = false, all = true;
  for (let i = 3; i < m.length; i += 4) { if (m[i]) any = true; else all = false; }
  return !any ? null : all ? true : m;
}
/** Tuile d'orthophoto masquée (ImageBitmap), ou null si la tuile est hors du pays ou indisponible. */
export async function orthoTile(kind, z, x, y, tag) {
  await initPays();
  const o = ORTHO[kind]; if (z < o.minzoom || z > o.maxzoom) return null;
  const m = maskFor(kind, z, x, y); if (!m) return null;
  const b = await getBlob(o.url(z, x, y, tag), tag); if (!b) return null;
  let bm; try { bm = await createImageBitmap(b); } catch (e) { return null; }
  if (m === true) return bm;
  const S = o.size, c = canvas(S, S), g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(bm, 0, 0, S, S); bm.close();
  const img = g.getImageData(0, 0, S, S), d = img.data;
  for (let i = 3; i < d.length; i += 4) d[i] = m[i];
  return createImageBitmap(img);
}

/* ---------- relief Mapterhorn ---------- */
export const MT = {
  maxzoom: 17,
  url: (z, x, y, tag) => `https://tiles.mapterhorn.com/${z}/${x}/${y}.webp?_e=${tag}`,
  credit: 'Relief : Mapterhorn, d\'après IGN RGE ALTI 1 m et MNT LiDAR HD (Etalab 2.0), swisstopo swissALTI3D 0,5 m, INGV TINITALY 10 m (CC BY 4.0), Copernicus DEM'
};
async function pixels(blob) {
  const bm = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const c = canvas(bm.width, bm.height), g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(bm, 0, 0); bm.close(); return g.getImageData(0, 0, c.width, c.height).data;
}
const heights = lru(48);
/** Altitudes (Float32Array 512 x 512) d'une tuile Mapterhorn native, ou null (tuile absente). */
export function mtHeights(z, x, y, tag) {
  const k = tag + '/' + z + '/' + x + '/' + y; let p = heights.get(k); if (p) return p;
  p = (async () => {
    const b = await getBlob(MT.url(z, x, y, tag), tag); if (!b) return null;
    const d = await pixels(b), n = TS * TS, H = new Float32Array(n);
    for (let i = 0, j = 0; i < n; i++, j += 4) H[i] = d[j] * 256 + d[j + 1] + d[j + 2] / 256 - 32768;
    return H;
  })();
  heights.set(k, p); return p;
}
/** Tuile native ou, si elle manque (Italie au-delà du zoom 15), l'ancêtre disponible le plus proche. */
export async function mtBest(z, x, y, tag) {
  for (let dz = 0; dz <= 4 && z - dz >= 0; dz++) {
    const H = await mtHeights(z - dz, x >> dz, y >> dz, tag);
    if (H) return { H, z: z - dz, x: x >> dz, y: y >> dz };
  }
  return null;
}
/** Altitude bilinéaire en (u, v) Mercator normalisés, dans une tuile décodée. */
export function sampleH(T, u, v) {
  const N = 2 ** T.z, L = TS - 1;
  let fx = (u * N - T.x) * TS - .5, fy = (v * N - T.y) * TS - .5;
  fx = Math.max(0, Math.min(L, fx)); fy = Math.max(0, Math.min(L, fy));
  const x0 = fx | 0, y0 = fy | 0, x1 = Math.min(L, x0 + 1), y1 = Math.min(L, y0 + 1), wx = fx - x0, wy = fy - y0, H = T.H;
  return (H[y0 * TS + x0] * (1 - wx) + H[y0 * TS + x1] * wx) * (1 - wy) + (H[y1 * TS + x0] * (1 - wx) + H[y1 * TS + x1] * wx) * wy;
}
/** Altitude d'un point (m), lue dans Mapterhorn au zoom demandé. */
export async function altitude(lon, lat, z = 14, tag = 'alt') {
  const u = mercU(lon), v = mercV(lat), N = 2 ** z;
  const T = await mtBest(z, Math.floor(u * N), Math.floor(v * N), tag);
  return T ? sampleH(T, u, v) : 0;
}
/** Pour MapLibre : tuile Terrarium telle que servie, ou reconstruite depuis l'ancêtre disponible. */
export async function mtTerrarium(z, x, y, tag) {
  const b = await getBlob(MT.url(z, x, y, tag), tag);
  if (b) return b.arrayBuffer();
  const T = await mtBest(z - 1, x >> 1, y >> 1, tag);
  if (!T) { const f = new ImageData(TS, TS); for (let j = 0; j < f.data.length; j += 4) { f.data[j] = 128; f.data[j + 3] = 255; } return createImageBitmap(f); }
  const N = 2 ** z, img = new ImageData(TS, TS), d = img.data;
  for (let py = 0, j = 0; py < TS; py++) for (let px = 0; px < TS; px++, j += 4) {
    const h = sampleH(T, (x + (px + .5) / TS) / N, (y + (py + .5) / TS) / N) + 32768;
    d[j] = h / 256 | 0; d[j + 1] = h % 256 | 0; d[j + 2] = (h - Math.floor(h)) * 256 | 0; d[j + 3] = 255;
  }
  return createImageBitmap(img);
}

/* ---------- limites (fichiers de la v3) ---------- */
let LIM = null;
export async function limites() {
  if (LIM) return LIM;
  const j = n => fetch(BASE_V3 + 'data/geo/' + n + '.json').then(r => r.json());
  const [deps, frontieres] = await Promise.all([j('departements'), j('frontieres')]);
  LIM = { deps, frontieres }; return LIM;
}

/* ---------- attributions communes ---------- */
export const CREDITS = [MT.credit, ORTHO.ign.credit, ORTHO.ch.credit,
  'Image hors France et Suisse : Copernicus Sentinel-2 L2A (ESA), été 2022-2025, mosaïque de la v3',
  'Limites : IGN ADMIN EXPRESS, Natural Earth'];
