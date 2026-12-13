/* Moteurs de type MapLibre :
   - « v3 » : l'atlas en ligne, chargé tel quel dans un cadre (MapLibre 5.24.1, GLO-30 au zoom 11, Sentinel-2) ;
   - « ml » : MapLibre GL JS 6.22.0 avec relief Mapterhorn, orthophotos IGN et swisstopo en flux. */
import { zoomML, wFromZoom } from './camera.js';
import * as S from './sources.js';

let ML = null;
const loadML = async () => ML || (ML = await import('../lib/maplibre-gl-6.22.0/maplibre-gl.mjs'));
const DPR = () => Math.min(2, window.devicePixelRatio || 1);

/* Interface commune d'un moteur :
   ready (Promise), setCam(cam), getCam(), setExag(x), setLimites(on), onRender(cb), onUserMove(cb),
   idle() -> Promise résolue quand toutes les tuiles de la vue sont affichées, resize(), net() -> {n, bytes, err},
   info (texte), destroy(). */

function baseML(map, el) {
  const E = { map, renderCbs: [], moveCbs: [] };
  map.on('render', () => { const t = performance.now(); E.renderCbs.forEach(f => f(t)); });
  map.on('move', e => { if (e.originalEvent) E.moveCbs.forEach(f => f()); });
  E.setCam = cam => map.jumpTo({ center: [cam.lon, cam.lat], zoom: zoomML(cam, el.clientWidth), pitch: cam.pitch, bearing: cam.bearing });
  E.getCam = () => { const c = map.getCenter(); return { lon: c.lng, lat: c.lat, w: wFromZoom(map.getZoom(), c.lat, el.clientWidth), pitch: map.getPitch(), bearing: map.getBearing() }; };
  E.onRender = f => E.renderCbs.push(f);
  E.onUserMove = f => E.moveCbs.push(f);
  E.idle = () => new Promise(res => { if (map.loaded() && map.areTilesLoaded()) { map.once('idle', res); map.triggerRepaint(); } else map.once('idle', res); });
  E.resize = () => map.resize();
  return E;
}

/* ---------- v3 dans un cadre ---------- */
export async function creerV3(el) {
  const f = document.createElement('iframe');
  f.src = S.BASE_V3 + 'index.html#explorer'; f.title = 'Atlas v3'; f.className = 'v3frame';
  el.appendChild(f);
  const W = await new Promise((res, rej) => {
    const t0 = Date.now();
    const poll = () => {
      const w = f.contentWindow;
      if (w && w.VIEW && w.VIEW.map && w.VIEW.map.loaded && w.VIEW.map.isStyleLoaded()) return res(w);
      if (Date.now() - t0 > 90000) return rej(new Error('la v3 ne s\'est pas chargée en 90 s'));
      setTimeout(poll, 250);
    };
    f.addEventListener('load', poll);
  });
  // on ne garde que la carte : l'interface de la v3 est masquée, rien n'est modifié dans ses fichiers
  const css = W.document.createElement('style');
  css.textContent = '#app>*:not(#map){display:none!important}#map{position:fixed!important;inset:0!important}.maplibregl-ctrl-bottom-left,.maplibregl-ctrl-bottom-right{display:block!important}';
  W.document.head.appendChild(css);
  const map = W.VIEW.map; map.resize();
  // comparaison du fond seul : drapé climatique de la v3 masqué, attributions repliées
  ['clim0', 'clim1'].forEach(id => map.getLayer(id) && map.setLayoutProperty(id, 'visibility', 'none'));
  const at = W.document.querySelector('.maplibregl-ctrl-attrib'); at && at.classList.remove('maplibregl-compact-show');
  const E = baseML(map, el);
  E.kind = 'v3'; E.ready = Promise.resolve();
  E.info = 'MapLibre 5.24.1 · relief GLO-30 (≈27 m/px, zoom 11) · Sentinel-2 L2A (10 m) · tuiles locales';
  let exag = 1.3;
  E.setExag = x => { exag = x; W.M && (W.M.EXAG = x); map.setTerrain({ source: 'dem', exaggeration: x }); };
  E.setLimites = on => ['deps', 'deps-halo', 'fr', 'vois'].forEach(id => map.getLayer(id) && map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none'));
  E.net = () => {
    const r = W.performance.getEntriesByType('resource').filter(e => /\/tiles\//.test(e.name));
    return { n: r.length, bytes: W.M ? W.M.bytes : 0, err: 0 };
  };
  E.destroy = () => f.remove();
  return E;
}

/* ---------- MapLibre 6 + IGN / swisstopo / Mapterhorn ---------- */
let protocols = false;
async function addProtocols(M) {
  if (protocols) return; protocols = true;
  await Promise.all([S.initPays(), S.initV3Tiles()]);
  const parse = (u, re) => u.match(re).slice(1).map(Number);
  M.addProtocol('mt', async p => {
    const [z, x, y] = parse(p.url, /^mt:\/\/(\d+)\/(\d+)\/(\d+)/);
    return { data: await S.mtTerrarium(z, x, y, 'ml') };
  });
  M.addProtocol('s2', async p => {
    const [z, x, y] = parse(p.url, /^s2:\/\/(\d+)\/(\d+)\/(\d+)/);
    return { data: (await S.s2Tile(z, x, y, 'ml')) || await S.emptyBitmap() };
  });
  M.addProtocol('ortho', async p => {
    const [, k, z, x, y] = p.url.match(/^ortho:\/\/(\w+)\/(\d+)\/(\d+)\/(\d+)/);
    return { data: (await S.orthoTile(k, +z, +x, +y, 'ml')) || await S.emptyBitmap() };
  });
}

function styleML(lim, exag) {
  const dem = { type: 'raster-dem', tiles: ['mt://{z}/{x}/{y}'], tileSize: 512, maxzoom: S.MT.maxzoom, encoding: 'terrarium' };
  const ortho = k => ({ type: 'raster', tiles: [`ortho://${k}/{z}/{x}/{y}`], tileSize: 256, minzoom: S.ORTHO[k].minzoom, maxzoom: S.ORTHO[k].maxzoom });
  const lines = (src, id, color, w) => ({ id, type: 'line', source: src, paint: { 'line-color': color, 'line-width': w } });
  return {
    version: 8,
    sources: {
      dem, demh: { ...dem },
      s2: { type: 'raster', tiles: ['s2://{z}/{x}/{y}'], tileSize: 512, minzoom: 6, maxzoom: 11, bounds: S.S2_BOUNDS },
      ign: ortho('ign'), ch: ortho('ch'),
      deps: { type: 'geojson', data: lim.deps }, frontieres: { type: 'geojson', data: lim.frontieres }
    },
    terrain: { source: 'dem', exaggeration: exag },
    sky: { 'sky-color': '#0b1520', 'horizon-color': '#a9bccb', 'fog-color': '#b7c6d2', 'sky-horizon-blend': .55, 'horizon-fog-blend': .7, 'fog-ground-blend': .35, 'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 6, .9, 12, .3] },
    layers: [
      { id: 'bg', type: 'background', paint: { 'background-color': '#0e151d' } },
      { id: 's2', type: 'raster', source: 's2', paint: { 'raster-saturation': -.08, 'raster-contrast': .06, 'raster-fade-duration': 150 } },
      { id: 'ch', type: 'raster', source: 'ch', paint: { 'raster-fade-duration': 150 } },
      { id: 'ign', type: 'raster', source: 'ign', paint: { 'raster-fade-duration': 150 } },
      { id: 'hs', type: 'hillshade', source: 'demh', paint: {
        'hillshade-method': 'multidirectional', 'hillshade-exaggeration': .22,
        'hillshade-illumination-direction': [270, 315, 0, 45], 'hillshade-illumination-altitude': [30, 30, 30, 30],
        'hillshade-shadow-color': ['rgba(8,14,22,.5)', 'rgba(8,14,22,.5)', 'rgba(8,14,22,.4)', 'rgba(8,14,22,.4)'],
        'hillshade-highlight-color': ['rgba(255,250,240,.12)', 'rgba(255,250,240,.12)', 'rgba(255,250,240,.08)', 'rgba(255,250,240,.08)'],
        'hillshade-accent-color': 'rgba(0,0,0,0)', 'hillshade-illumination-anchor': 'map' } },
      lines('frontieres', 'fr', 'rgba(255,255,255,.75)', 1.4),
      { id: 'deps-halo', type: 'line', source: 'deps', paint: { 'line-color': 'rgba(10,16,24,.5)', 'line-width': 3.5, 'line-blur': 1.5 } },
      lines('deps', 'deps', 'rgba(255,255,255,.8)', 1.6)
    ]
  };
}

export async function creerML(el) {
  const M = await loadML(); await addProtocols(M);
  const lim = await S.limites();
  const host = document.createElement('div'); host.className = 'mapc'; el.appendChild(host);
  const map = new M.Map({
    container: host, style: styleML(lim, 1), center: [6.88, 45.86], zoom: 11, pitch: 60, maxPitch: 85,
    attributionControl: false, fadeDuration: 0, pixelRatio: DPR(), canvasContextAttributes: { antialias: true },
    anisotropicFilterPitch: 20
  });
  map.addControl(new M.AttributionControl({ compact: true, customAttribution: S.CREDITS.join(' · ') }), 'bottom-left');
  const E = baseML(map, host);
  E.kind = 'ml';
  E.info = 'MapLibre 6.22.0 · relief Mapterhorn (jusqu\'au zoom 17 en France et en Suisse) · orthos IGN 20 cm et SWISSIMAGE en flux';
  let exag = 1;
  E.ready = new Promise(res => map.once('load', () => {
    if (exag !== 1) map.setTerrain({ source: 'dem', exaggeration: exag });
    // attributions repliées derrière le bouton i (MapLibre les déplie d'office sur les grandes cartes)
    map.once('idle', () => { const a = host.querySelector('.maplibregl-ctrl-attrib'); a && a.classList.remove('maplibregl-compact-show'); });
    res();
  }));
  E.setExag = x => { exag = x; if (map.isStyleLoaded()) map.setTerrain({ source: 'dem', exaggeration: x }); };
  E.setLimites = on => E.ready.then(() => ['deps', 'deps-halo', 'fr'].forEach(id => map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none')));
  E.net = () => S.NET.ml || { n: 0, bytes: 0, err: 0 };
  E.destroy = () => { map.remove(); host.remove(); };
  map.on('error', e => console.warn('[ml]', e && e.error && e.error.message));
  return E;
}
