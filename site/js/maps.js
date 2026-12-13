/* Alpes 2100 : carte 3D haute définition (MapLibre GL JS, WebGL).
   - Relief : Copernicus DEM GLO-30 en tuiles « Terrarium » de 512 px jusqu'au zoom 11 (≈ 27 m au sol), maillage 3D
     à niveaux de détail, ombrage calculé par la carte graphique.
   - Image : mosaïque Sentinel-2 L2A d'été (couleurs naturelles), mêmes tuiles.
   - Climat : chaque tuile est calculée dans le navigateur à partir du relief et du masque des départements :
     pixel -> (département, tranche de 100 m) -> valeur du jeu CDS. La tuile est recalculée à chaque zoom, si bien que
     les limites de tranches restent nettes quel que soit le grossissement, sans ajouter de précision aux données.
   - tiles/tiles.json liste les tuiles présentes ; zooms 8-11 regroupés en mosaïques de 4 x 4 tuiles ; au zoom 11,
     seules les tuiles qui touchent les six départements existent.
   La caméra garde l'interface de la version précédente : x, y (grille indicative de data/raster/meta.json), d (distance),
   yaw (cap, radians), tilt (hauteur angulaire au-dessus de l'horizon, radians). */
window.M = (function () {
  const A = window.A, M = {};
  let W, H, TJ, BASE, have = { t: {}, i: {}, d: {} };
  M.EXAG = 1.3;
  const TS = 512, EMPTY_LINE = 0;

  /* ---------- coordonnées (grille indicative 1200 x 1621 conservée pour la caméra, les marqueurs et la coupe) ---------- */
  const merc = (lon, lat) => [lon * 20037508.34 / 180, Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)) * 6378137];
  M.toPx = (lon, lat) => { const m = A.RM.merc, p = merc(lon, lat); return [(p[0] - m[0]) / (m[2] - m[0]) * W, (m[3] - p[1]) / (m[3] - m[1]) * H]; };
  M.toLL = (x, y) => { const m = A.RM.merc, X = m[0] + x / W * (m[2] - m[0]), Y = m[3] - y / H * (m[3] - m[1]); return [X / 20037508.34 * 180, (2 * Math.atan(Math.exp(Y / 6378137)) - Math.PI / 2) * 180 / Math.PI]; };
  const PX_M = () => (A.RM.merc[2] - A.RM.merc[0]) / W * Math.cos(45 * Math.PI / 180); // ≈ 220 m par unité de la grille
  M.PX_M = PX_M;
  const tileX = (lon, z) => (lon + 180) / 360 * 2 ** z;
  const tileY = (lat, z) => { const r = lat * Math.PI / 180; return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * 2 ** z; };

  /* ---------- accès aux tuiles livrées avec l'atlas ---------- */
  const lru = (max) => { const m = new Map(); return { get(k) { const v = m.get(k); if (v !== undefined) { m.delete(k); m.set(k, v); } return v; }, set(k, v) { m.set(k, v); while (m.size > max) m.delete(m.keys().next().value); }, has: k => m.has(k) }; };
  const files = lru(9), decoded = lru(90), idxCache = lru(160);
  const EXT = { t: 'webp', i: 'webp', d: 'png' }, LAYER = { t: 0, i: 1, d: 2 };
  M.bytes = 0;
  // tuiles : zooms 6-7 un fichier par tuile ; zooms 8-11 mosaïques de 4 x 4 tuiles (tiles/{couche}/{z}/{X}_{Y}.{ext}).
  // getTile rend une ImageBitmap neuve (512 px) que l'appelant possède, ou null.
  function getTile(layer, z, x, y) {
    const R = TJ.range[z]; if (!R || x < R[0] || x > R[1] || y < R[2] || y > R[3]) return Promise.resolve(null);
    const hv = have[layer][z]; if (!hv || !hv.has((x - R[0]) + (y - R[2]) * (R[1] - R[0] + 1))) return Promise.resolve(null);
    const G = z >= TJ.groupFrom ? TJ.group : 1, X = Math.floor(x / G), Y = Math.floor(y / G);
    const url = G > 1 ? `${BASE}tiles/${layer}/${z}/${X}_${Y}.${EXT[layer]}` : `${BASE}tiles/${layer}/${z}/${x}/${y}.${EXT[layer]}`;
    let p = files.get(url);
    if (!p) {
      p = fetch(url).then(r => r.ok ? r.blob() : null).then(b => { if (!b) return null; M.bytes += b.size; return createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); }).catch(() => null);
      files.set(url, p);
    }
    return p.then(bm => bm ? createImageBitmap(bm, (x - X * G) * TS, (y - Y * G) * TS, TS, TS, { premultiplyAlpha: 'none' }) : null);
  }
  async function pixels(bmp) {
    const c = new OffscreenCanvas(bmp.width, bmp.height), x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(bmp, 0, 0); bmp.close(); return x.getImageData(0, 0, c.width, c.height).data;
  }
  // relief et départements décodés (altitude en m, code département) pour une tuile native (z <= 11)
  function decode(z, x, y) {
    const k = z + '/' + x + '/' + y; let p = decoded.get(k); if (p) return p;
    p = (async () => {
      const [tb, db] = await Promise.all([getTile('t', z, x, y), getTile('d', z, x, y)]);
      if (!tb) return null;
      const t = await pixels(tb), d = db ? await pixels(db) : null, n = TS * TS, Ht = new Float32Array(n), D = new Uint8Array(n);
      for (let i = 0, j = 0; i < n; i++, j += 4) { Ht[i] = t[j] * 256 + t[j + 1] + t[j + 2] / 256 - 32768; D[i] = d ? d[j] : 0; }
      return { z, x, y, H: Ht, D };
    })();
    p.then(o => { p.__v = o; }, () => {}); decoded.set(k, p); return p;
  }
  // indice (département x 64 + tranche) par pixel pour une tuile de n'importe quel zoom ; au-delà du zoom 11,
  // l'altitude est interpolée de façon bilinéaire dans la tuile z11 parente (les limites de tranches suivent le relief).
  const code = (d, h) => d >= 1 && d <= 6 ? d * 64 + Math.max(0, Math.min(63, Math.round(h / 100))) : d === 7 ? 7 * 64 : 0;
  function indexTile(z, x, y) {
    const k = z + '/' + x + '/' + y; let p = idxCache.get(k); if (p) return p;
    p = (async () => {
      let zs = Math.min(z, TJ.maxzoom), dz = z - zs, sx = x >> dz, sy = y >> dz, T = await decode(zs, sx, sy);
      if (!T && zs === TJ.maxzoom) { zs--; dz++; sx >>= 1; sy >>= 1; T = await decode(zs, sx, sy); } // hors zone d'étude : pas de z11
      if (!T) return null;
      const out = new Uint16Array(TS * TS), Hs = T.H, D = T.D;
      if (!dz) { for (let i = 0; i < out.length; i++) out[i] = code(D[i], Hs[i]); return out; }
      const n = 1 << dz, s = 1 / n, ox = (x - (sx << dz)) * TS / n, oy = (y - (sy << dz)) * TS / n, L = TS - 1;
      for (let py = 0, i = 0; py < TS; py++) {
        let fy = oy + (py + .5) * s - .5; if (fy < 0) fy = 0; if (fy > L) fy = L;
        const y0 = fy | 0, y1 = Math.min(L, y0 + 1), wy = fy - y0, ry = Math.min(L, Math.round(fy)) * TS;
        for (let px = 0; px < TS; px++, i++) {
          let fx = ox + (px + .5) * s - .5; if (fx < 0) fx = 0; if (fx > L) fx = L;
          const x0 = fx | 0, x1 = Math.min(L, x0 + 1), wx = fx - x0;
          const a = Hs[y0 * TS + x0], b = Hs[y0 * TS + x1], c = Hs[y1 * TS + x0], d = Hs[y1 * TS + x1];
          out[i] = code(D[ry + Math.min(L, Math.round(fx))], (a + (b - a) * wx) * (1 - wy) + (c + (d - c) * wx) * wy);
        }
      }
      return out;
    })();
    idxCache.set(k, p); return p;
  }
  // altitude et département en un point (tuiles déjà décodées, de la plus fine à la plus grossière)
  M.sample = (lon, lat) => {
    for (let z = TJ.maxzoom; z >= TJ.minzoom; z--) {
      const fx = tileX(lon, z), fy = tileY(lat, z), x = Math.floor(fx), y = Math.floor(fy), p = decoded.get(z + '/' + x + '/' + y);
      const T = p && p.__v; if (!T) continue;
      const u = Math.min(TS - 1.001, Math.max(0, (fx - x) * TS - .5)), v = Math.min(TS - 1.001, Math.max(0, (fy - y) * TS - .5)), x0 = u | 0, y0 = v | 0, wx = u - x0, wy = v - y0, Hs = T.H;
      const h = (Hs[y0 * TS + x0] * (1 - wx) + Hs[y0 * TS + x0 + 1] * wx) * (1 - wy) + (Hs[(y0 + 1) * TS + x0] * (1 - wx) + Hs[(y0 + 1) * TS + x0 + 1] * wx) * wy;
      const r = T.D[Math.round(v) * TS + Math.round(u)];
      return { h, r, band: Math.round(h / 100) * 100, z };
    }
    return null;
  };
  // charge (zoom 11) les tuiles nécessaires à une liste de points, pour la coupe topographique
  M.ensure = lls => {
    const need = new Map();
    lls.forEach(([lon, lat]) => { const z = TJ.maxzoom, x = Math.floor(tileX(lon, z)), y = Math.floor(tileY(lat, z)); need.set(z + '/' + x + '/' + y, [z, x, y]); });
    const chain = (z, x, y) => decode(z, x, y).then(o => o || (z > TJ.minzoom ? chain(z - 1, x >> 1, y >> 1) : null));
    return Promise.all([...need.values()].map(([z, x, y]) => chain(z, x, y)));
  };

  /* ---------- palettes climatiques (une par version d'état) ---------- */
  const luts = new Map(); let ver = 0;
  const LINE = (255 << 24) | (250 << 16) | (250 << 8) | 250;
  function buildLut(st) {
    const sc = A.scale(st.var, st.rep), lut = new Uint32Array(8 * 64), above = new Uint8Array(8 * 64);
    lut[7 * 64] = (70 << 24) | (26 << 16) | (18 << 8) | 12; // hors zone d'étude : voile sombre léger
    A.DEPS.forEach(d => d.alts.forEach((alt, i) => {
      const b = alt / 100, v = A.val(d.code, st.var, st.ti, i, st.rep, st.scn, st.stat), c = A.rgb(sc, v);
      if (c) lut[d.idx * 64 + b] = (255 << 24) | (c[2] << 16) | (c[1] << 8) | c[0];
      const j = A.raw(d.code, 'jours', st.ti, i, st.scn, st.stat); above[d.idx * 64 + b] = j != null && j >= st.seuil ? 2 : 1;
    }));
    return { lut, above, iso: !!(st.layers.seuil) };
  }
  // nouvel état climatique -> nouvelle palette, puis rechargement en fondu de la couche climatique de la vue
  M.compose = (st, view) => {
    const v = ++ver; luts.set(v, buildLut(st)); while (luts.size > 8) luts.delete(luts.keys().next().value);
    view.setClim(v, !!st.layers.data, st.op);
  };
  async function climTile(v, z, x, y) {
    const P = luts.get(v), idx = await indexTile(z, x, y);
    const img = new ImageData(TS, TS);
    if (idx && P) {
      const u = new Uint32Array(img.data.buffer), lut = P.lut, ab = P.above;
      for (let i = 0; i < idx.length; i++) u[i] = lut[idx[i]];
      if (P.iso) for (let yy = 0; yy < TS - 1; yy++) for (let xx = 0, i = yy * TS; xx < TS - 1; xx++, i++) {
        const a = ab[idx[i]]; if (!a) continue;
        const r = ab[idx[i + 1]], dn = ab[idx[i + TS]];
        if (r && r !== a) { u[i] = LINE; u[i + 1] = LINE; }
        if (dn && dn !== a) { u[i] = LINE; u[i + TS] = LINE; }
      }
    }
    return createImageBitmap(img);
  }
  // tuile z11 absente (hors zone d'étude) : agrandissement de la tuile z10 parente, dans le navigateur
  async function upsample(layer, x, y) {
    const qx = (x & 1) * TS / 2, qy = (y & 1) * TS / 2;
    if (layer === 'i') {
      const bmp = await getTile('i', TJ.maxzoom - 1, x >> 1, y >> 1); if (!bmp) return null;
      const c = new OffscreenCanvas(TS, TS), g = c.getContext('2d');
      g.imageSmoothingQuality = 'high'; g.drawImage(bmp, qx, qy, TS / 2, TS / 2, 0, 0, TS, TS); bmp.close(); return c.transferToImageBitmap();
    }
    if (layer === 't') {
      const T = await decode(TJ.maxzoom - 1, x >> 1, y >> 1); if (!T) return null;
      const img = new ImageData(TS, TS), u = img.data, L = TS - 1;
      for (let py = 0, j = 0; py < TS; py++) {
        const fy = Math.min(L, Math.max(0, qy + (py + .5) / 2 - .5)), y0 = fy | 0, y1 = Math.min(L, y0 + 1), wy = fy - y0;
        for (let px = 0; px < TS; px++, j += 4) {
          const fx = Math.min(L, Math.max(0, qx + (px + .5) / 2 - .5)), x0 = fx | 0, x1 = Math.min(L, x0 + 1), wx = fx - x0, Hs = T.H;
          const h = (Hs[y0 * TS + x0] * (1 - wx) + Hs[y0 * TS + x1] * wx) * (1 - wy) + (Hs[y1 * TS + x0] * (1 - wx) + Hs[y1 * TS + x1] * wx) * wy + 32768;
          u[j] = h / 256 | 0; u[j + 1] = h % 256 | 0; u[j + 2] = (h - Math.floor(h)) * 256 | 0; u[j + 3] = 255;
        }
      }
      return createImageBitmap(img);
    }
    return null;
  }
  const flat = () => { const d = new ImageData(TS, TS); for (let j = 0; j < d.data.length; j += 4) { d.data[j] = 128; d.data[j + 3] = 255; } return createImageBitmap(d); };
  function protocols() {
    maplibregl.addProtocol('atlas', async (params) => {
      const [, layer, z, x, y] = params.url.match(/^atlas:\/\/(\w)\/(\d+)\/(\d+)\/(\d+)/);
      const b = await getTile(layer, +z, +x, +y);
      if (b) return { data: b };
      if (+z === TJ.maxzoom) { const s = await upsample(layer, +x, +y); if (s) return { data: s }; }
      if (layer === 't') return { data: await flat() };
      return { data: await createImageBitmap(new ImageData(1, 1)) };
    });
    maplibregl.addProtocol('clim', async (params) => {
      const [, v, z, x, y] = params.url.match(/^clim:\/\/(\d+)\/(\d+)\/(\d+)\/(\d+)/);
      return { data: await climTile(+v, +z, +x, +y) };
    });
  }

  M._dbg = { getTile: (...a) => getTile(...a), decode: (...a) => decode(...a), indexTile: (...a) => indexTile(...a), climTile: (...a) => climTile(...a), luts };
  M.init = async function () {
    W = A.RM.width; H = A.RM.height; BASE = A.base;
    const r = await fetch(BASE + 'tiles/tiles.json'); if (!r.ok) throw new Error('tiles/tiles.json : ' + r.status);
    TJ = await r.json(); M.TJ = TJ;
    for (const l in TJ.have) for (const z in TJ.have[l]) have[l][z] = new Set(TJ.have[l][z]);
    if (!window.maplibregl) throw new Error('la bibliothèque MapLibre GL JS (lib/maplibre-gl.js) n\'a pas pu être chargée');
    protocols();
  };

  /* ---------- couches vectorielles ---------- */
  const fcLine = (a, b) => ({ type: 'FeatureCollection', features: a && b ? [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [M.toLL(a[0], a[1]), M.toLL(b[0], b[1])] } }] : [] });
  function style(withLabels) {
    const B = TJ.bounds, src = (l, extra) => ({ type: l === 't' ? 'raster-dem' : 'raster', tiles: [`atlas://${l}/{z}/{x}/{y}`], tileSize: TS, minzoom: TJ.minzoom, maxzoom: TJ.maxzoom, bounds: B, ...extra });
    const climSrc = () => ({ type: 'raster', tiles: ['clim://0/{z}/{x}/{y}'], tileSize: TS, minzoom: TJ.minzoom, maxzoom: 15, bounds: B });
    return {
      version: 8,
      sources: {
        img: src('i'), dem: src('t', { encoding: 'terrarium' }), demh: src('t', { encoding: 'terrarium' }),
        clim0: climSrc(), clim1: climSrc(),
        deps: { type: 'geojson', data: A.G.deps }, voisins: { type: 'geojson', data: A.G.voisins }, frontieres: { type: 'geojson', data: A.G.frontieres },
        rivieres: { type: 'geojson', data: A.G.rivieres }, lacs: { type: 'geojson', data: A.G.lacs }, cut: { type: 'geojson', data: fcLine() }
      },
      sky: { 'sky-color': '#0b1520', 'horizon-color': '#a9bccb', 'fog-color': '#b7c6d2', 'sky-horizon-blend': .55, 'horizon-fog-blend': .7, 'fog-ground-blend': .35, 'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 6, .9, 12, .3] },
      layers: [
        { id: 'bg', type: 'background', paint: { 'background-color': '#0e151d' } },
        { id: 'img', type: 'raster', source: 'img', paint: { 'raster-saturation': -.08, 'raster-contrast': .06, 'raster-fade-duration': 150, 'raster-resampling': 'linear' } },
        { id: 'clim0', type: 'raster', source: 'clim0', paint: { 'raster-opacity': 0, 'raster-opacity-transition': { duration: 420 }, 'raster-fade-duration': 0, 'raster-resampling': 'nearest' } },
        { id: 'clim1', type: 'raster', source: 'clim1', paint: { 'raster-opacity': 0, 'raster-opacity-transition': { duration: 420 }, 'raster-fade-duration': 0, 'raster-resampling': 'nearest' } },
        { id: 'hs', type: 'hillshade', source: 'demh', paint: { 'hillshade-exaggeration': .32, 'hillshade-shadow-color': 'rgba(8,14,22,.55)', 'hillshade-highlight-color': 'rgba(255,250,240,.18)', 'hillshade-accent-color': 'rgba(0,0,0,0)', 'hillshade-illumination-direction': 315, 'hillshade-illumination-anchor': 'map' } },
        { id: 'riv', type: 'line', source: 'rivieres', paint: { 'line-color': 'rgba(140,195,235,.75)', 'line-width': ['interpolate', ['linear'], ['zoom'], 7, .6, 12, 1.8] } },
        { id: 'fr', type: 'line', source: 'frontieres', paint: { 'line-color': 'rgba(255,255,255,.75)', 'line-width': 1.4, 'line-dasharray': [3, 2] } },
        { id: 'vois', type: 'line', source: 'voisins', paint: { 'line-color': 'rgba(255,255,255,.3)', 'line-width': .8 } },
        { id: 'deps-halo', type: 'line', source: 'deps', paint: { 'line-color': 'rgba(10,16,24,.5)', 'line-width': ['interpolate', ['linear'], ['zoom'], 7, 2.4, 12, 4], 'line-blur': 1.5 } },
        { id: 'deps', type: 'line', source: 'deps', paint: { 'line-color': 'rgba(255,255,255,.8)', 'line-width': ['interpolate', ['linear'], ['zoom'], 7, 1, 12, 2] } },
        { id: 'cut-h', type: 'line', source: 'cut', paint: { 'line-color': '#111', 'line-width': 5 } },
        { id: 'cut', type: 'line', source: 'cut', paint: { 'line-color': '#ffd166', 'line-width': 2.4 } }
      ]
    };
  }

  /* ---------- vue ---------- */
  M.View = function (host, opts = {}) {
    const v = this;
    const map = new maplibregl.Map({
      container: host, style: style(), center: [6.4, 45.2], zoom: 7, pitch: 50, bearing: -10, maxPitch: 80, minZoom: 6.3, maxZoom: 15.5,
      maxBounds: [[3.2, 42.5], [9.3, 47.3]], attributionControl: false, fadeDuration: 0, interactive: !opts.passive,
      canvasContextAttributes: { antialias: true }, pixelRatio: Math.min(2, window.devicePixelRatio || 1)
    });
    v.map = map; v.mode = '3d'; v.auto = false; v.split = null; v.ready = new Promise(res => map.once('load', res));
    if (!opts.passive) map.addControl(new maplibregl.AttributionControl({ compact: true, customAttribution: 'Relief : Copernicus DEM GLO-30 (© DLR e.V. 2010-2014, © Airbus 2014-2018, ESA) · Image : Copernicus Sentinel-2 L2A, ESA, été 2022-2025 · Limites : IGN Admin Express, Natural Earth' }), 'bottom-left');
    map.on('load', () => { map.setTerrain({ source: 'dem', exaggeration: M.EXAG }); v.climApply(true); });
    v.canvas = map.getCanvas(); v.layer = host;
    v.invalidate = () => map.triggerRepaint(); v.resize = () => map.resize();

    /* caméra au format historique */
    const cosL = lat => Math.cos(lat * Math.PI / 180);
    const toMap = c => {
      const ll = M.toLL(c.x, c.y), hh = map.getCanvas().clientHeight || 800, dist = Math.max(500, c.d * PX_M());
      const zoom = Math.log2(1.5 * hh * 78271.517 * cosL(ll[1]) / dist);
      return { center: ll, zoom: Math.max(6.3, Math.min(15.5, zoom)), bearing: c.yaw * 180 / Math.PI, pitch: v.mode === '2d' ? 0 : Math.max(0, Math.min(80, 90 - c.tilt * 180 / Math.PI)) };
    };
    Object.defineProperty(v, 'cam', {
      get() {
        const c = map.getCenter(), p = M.toPx(c.lng, c.lat), hh = map.getCanvas().clientHeight || 800;
        const dist = 1.5 * hh * 78271.517 * cosL(c.lat) / 2 ** map.getZoom();
        return { x: p[0], y: p[1], d: dist / PX_M(), yaw: map.getBearing() * Math.PI / 180, tilt: (90 - map.getPitch()) * Math.PI / 180 };
      },
      set(c) { map.jumpTo(toMap({ ...v.cam, ...c })); }
    });
    v.flyTo = (to, dur = 2200, cb, arc = 0) => {
      const t = toMap({ ...v.cam, ...to }); let done = false;
      const fin = () => { if (done) return; done = true; cb && cb(); };
      map.once('moveend', fin);
      if (arc || dur > 2500) map.flyTo({ ...t, duration: dur, curve: 1.25, essential: true });
      else map.easeTo({ ...t, duration: dur, easing: e => e < .5 ? 4 * e * e * e : 1 - Math.pow(-2 * e + 2, 3) / 2, essential: true });
    };
    v.stop = () => map.stop();
    v.setMode = m => {
      v.mode = m;
      if (m === '2d') { map.setTerrain(null); map.easeTo({ pitch: 0, bearing: 0, duration: 900 }); map.dragRotate.disable(); map.touchZoomRotate.disableRotation(); }
      else { map.setTerrain({ source: 'dem', exaggeration: M.EXAG }); map.easeTo({ pitch: 55, duration: 900 }); map.dragRotate.enable(); map.touchZoomRotate.enableRotation(); }
    };
    v.setExag = e => { M.EXAG = e; if (v.mode === '3d') map.setTerrain({ source: 'dem', exaggeration: e }); };
    v.mPerPx = () => 78271.517 * cosL(map.getCenter().lat) / 2 ** map.getZoom();

    /* lecture d'un point à l'écran (coordonnées client) : relief 3D compris */
    v.pickClient = (cx, cy) => {
      const r = host.getBoundingClientRect(), ll = map.unproject([cx - r.left, cy - r.top]);
      if (!ll) return null;
      const s = M.sample(ll.lng, ll.lat), px = M.toPx(ll.lng, ll.lat);
      return s ? { ...s, lon: ll.lng, lat: ll.lat, px } : { h: null, r: 0, band: null, lon: ll.lng, lat: ll.lat, px };
    };

    /* couche climatique à double tampon : la nouvelle version se charge sous l'ancienne, puis fondu enchaîné */
    let act = 0, pend = -1, pendTimer = 0, want = 0, climOn = true, climOp = .72;
    v.setClim = (vv, on, op) => { want = vv; climOn = on; climOp = op; v.climApply(); };
    v.climOpacity = (on, op) => { climOn = on; climOp = op; if (map.isStyleLoaded()) map.setPaintProperty('clim' + act, 'raster-opacity', on ? op : 0); };
    const swap = () => {
      if (pend < 0) return; clearTimeout(pendTimer);
      map.setPaintProperty('clim' + pend, 'raster-opacity', climOn ? climOp : 0); map.setPaintProperty('clim' + act, 'raster-opacity', 0);
      act = pend; pend = -1;
    };
    v.climApply = (first) => {
      if (!map.isStyleLoaded() && !first) return;
      if (first) { map.getSource('clim0').setTiles([`clim://${want}/{z}/{x}/{y}`]); map.setPaintProperty('clim0', 'raster-opacity', climOn ? climOp : 0); act = 0; return; }
      const nx = pend >= 0 ? pend : 1 - act; pend = nx;
      map.getSource('clim' + nx).setTiles([`clim://${want}/{z}/{x}/{y}`]);
      clearTimeout(pendTimer); pendTimer = setTimeout(swap, 1600);
    };
    map.on('sourcedata', e => { if (pend >= 0 && e.sourceId === 'clim' + pend && map.isSourceLoaded('clim' + pend)) swap(); });

    /* couches vectorielles */
    v.overlay = st => {
      if (!map.isStyleLoaded()) { map.once('load', () => v.overlay(st)); return; }
      const vis = (id, on) => map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none');
      vis('riv', st.layers.hydro); vis('fr', st.layers.frontieres); vis('vois', st.layers.deps); vis('deps', st.layers.deps); vis('deps-halo', st.layers.deps);
      vis('hs', st.layers.relief); vis('img', st.layers.img !== false);
      map.setPaintProperty('deps', 'line-width', ['case', ['==', ['get', 'code'], st.dep], ['interpolate', ['linear'], ['zoom'], 7, 2.6, 12, 4], ['interpolate', ['linear'], ['zoom'], 7, 1, 12, 2]]);
      map.setPaintProperty('deps', 'line-color', ['case', ['==', ['get', 'code'], st.dep], '#ffffff', 'rgba(255,255,255,.72)']);
      map.getSource('cut').setData(st.cut ? fcLine(st.cut.a, st.cut.b) : fcLine());
    };

    /* rotation lente d'accueil */
    let last = 0;
    const spin = t => { if (v.auto && !map.isMoving() && document.visibilityState === 'visible') { const dt = last ? Math.min(50, t - last) : 16; map.setBearing(map.getBearing() + dt * .0016); } last = t; requestAnimationFrame(spin); };
    requestAnimationFrame(spin);
    ['mousedown', 'touchstart', 'wheel'].forEach(ev => map.on(ev, () => { v.auto = false; }));
    map.on('move', () => v.onFrame && v.onFrame());
    map.on('mousemove', e => v.onHover && v.onHover(e.originalEvent));
    map.on('click', e => v.onClick && v.onClick(e.originalEvent));
    map.getCanvas().addEventListener('keydown', () => { v.auto = false; });
  };
  return M;
})();
