/* Alpes 2100 v7 : worker du drapé climatique (lecture des tuiles de calcul, indices, coloration). Voir js/clim.js. */
importScripts('clim.js?v=7.0');
const K = self.CLIM, TS = K.TS;
let CF = null, have = null;
const files = K.lru(6), decoded = K.lru(40), idx = K.lru(80), luts = new Map(), sent = new Set();
const EXT = { t: 'webp', d: 'png' };
// tuiles : zooms 6-7 un fichier par tuile ; zooms 8-11 mosaïques de 4 x 4 tuiles
function getTile(layer, z, x, y) {
  const TJ = CF.TJ, R = TJ.range[z]; if (!R || x < R[0] || x > R[1] || y < R[2] || y > R[3]) return Promise.resolve(null);
  const hv = have[layer][z]; if (!hv || !hv.has((x - R[0]) + (y - R[2]) * (R[1] - R[0] + 1))) return Promise.resolve(null);
  const G = z >= TJ.groupFrom ? TJ.group : 1, X = Math.floor(x / G), Y = Math.floor(y / G), url = `${CF.base}tiles/${layer}/${z}/${X}${G > 1 ? '_' : '/'}${Y}.${EXT[layer]}`;
  let p = files.get(url);
  if (!p) { p = fetch(url).then(r => r.ok ? r.blob() : null).then(b => { if (!b) return null; postMessage({ k: 'octets', n: b.size }); return createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); }).catch(() => { files.delete(url); return null; }); files.set(url, p); }
  return p.then(bm => bm ? pixels(bm, (x - X * G) * TS, (y - Y * G) * TS) : null);
}
const cv = new OffscreenCanvas(TS, TS), cx = cv.getContext('2d', { willReadFrequently: true });
function pixels(bm, ox, oy) { cx.clearRect(0, 0, TS, TS); cx.drawImage(bm, ox, oy, TS, TS, 0, 0, TS, TS); return cx.getImageData(0, 0, TS, TS).data; }
function decode(z, x, y) {
  const k = z + '/' + x + '/' + y; let p = decoded.get(k); if (p) return p;
  p = (async () => {
    const [t, d] = await Promise.all([getTile('t', z, x, y), getTile('d', z, x, y)]); if (!t) return null;
    const T = K.decode(z, x, y, t, d);
    // copie pour la page : altitude et département sous le curseur, coupe topographique
    if (!sent.has(k)) { sent.add(k); const H = T.H.slice(), D = T.D.slice(); postMessage({ k: 'relief', id: k, z, x, y, H, D }, [H.buffer, D.buffer]); }
    return T;
  })();
  decoded.set(k, p); return p;
}
function index(z, x, y, expo) {
  const k = z + '/' + x + '/' + y + (expo ? 'e' : ''); let p = idx.get(k); if (p) return p;
  p = (async () => {
    const mz = CF.TJ.maxzoom; let zs = Math.min(z, mz), dz = z - zs, T = await decode(zs, x >> dz, y >> dz);
    if (!T && zs === mz) { dz++; T = await decode(zs - 1, x >> dz, y >> dz); } // hors zone d'étude : pas de z11
    return T ? K.index(T, z, x, y, expo ? K.expoH(T, CF.EX) : T.H) : null;
  })();
  idx.set(k, p); return p;
}
onmessage = async e => {
  const m = e.data;
  if (m.k === 'init') { CF = m; have = {}; for (const l of ['t', 'd']) { have[l] = {}; for (const z in m.TJ.have[l]) have[l][z] = new Set(m.TJ.have[l][z]); } return; }
  if (m.k === 'lut') { luts.set(m.v, m.P); return; }
  if (m.k === 'oubli') { luts.delete(m.v); return; }
  if (m.k === 'renvoi') { sent.delete(m.id); return; } // la page a oublié ce relief : le renvoyer à la prochaine lecture
  try {
    if (m.k === 'relief') { const key = m.z + '/' + m.x + '/' + m.y; if (!sent.has(key)) decoded.delete(key); const T = await decode(m.z, m.x, m.y); postMessage({ k: 'fin', id: m.id, ok: !!T }); return; }
    const P = luts.get(m.v), ix = await index(m.z, m.x, m.y, P && P.expo), im = new ImageData(TS, TS);
    if (ix && P) K.paint(new Uint32Array(im.data.buffer), ix, P, m.z);
    const bm = await createImageBitmap(im); postMessage({ k: 'fin', id: m.id, bm }, [bm]);
  } catch (err) { postMessage({ k: 'fin', id: m.id, err: String(err && err.message || err) }); }
};
