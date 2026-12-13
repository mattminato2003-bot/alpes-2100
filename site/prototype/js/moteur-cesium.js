/* Moteurs CesiumJS 1.148.1 (copie locale, licence Apache 2.0), sans Cesium ion et sans aucune clé :
   - « cs » : globe Cesium avec les mêmes sources que MapLibre 6 (relief Mapterhorn, IGN, swisstopo, Sentinel-2) ;
   - « gg » : Google Photorealistic 3D Tiles, chargé seulement après un clic, avec la clé de l'utilisateur. */
import { FOVY, distance, mpp } from './camera.js';
import * as S from './sources.js';

const CS_BASE = new URL('../lib/cesium-1.148.1/', import.meta.url).href;
let loading = null;
function loadCesium() {
  if (loading) return loading;
  window.CESIUM_BASE_URL = CS_BASE;
  loading = new Promise((res, rej) => {
    const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = CS_BASE + 'Widgets/widgets.css'; document.head.appendChild(l);
    const s = document.createElement('script'); s.src = CS_BASE + 'Cesium.js';
    s.onload = () => { const C = window.Cesium; C.Ion.defaultAccessToken = ''; res(C); };
    s.onerror = () => rej(new Error('Cesium.js introuvable')); document.head.appendChild(s);
  });
  return loading;
}
const DPR = () => Math.min(2, window.devicePixelRatio || 1);
const RAD = Math.PI / 180;

/* relief Mapterhorn pour Cesium : grille géographique de 65 x 65 altitudes par tuile, échantillonnée de façon
   bilinéaire dans les tuiles Mercator de Mapterhorn au zoom dont le pas est au moins aussi fin. */
const GRID = 65;
function terrain(C) {
  return new C.CustomHeightmapTerrainProvider({
    width: GRID, height: GRID, credit: S.MT.credit,
    callback: async (x, y, level) => {
      const d = 180 / 2 ** level, west = -180 + x * d, north = 90 - y * d;
      const zm = Math.max(0, Math.min(S.MT.maxzoom, Math.ceil(Math.log2(45 / d))));
      const out = new Float32Array(GRID * GRID), N = 2 ** zm, tiles = new Map();
      const need = async (tx, ty) => { const k = tx + '/' + ty; if (!tiles.has(k)) tiles.set(k, S.mtBest(zm, tx, ty, 'cs')); return tiles.get(k); };
      const pts = [];
      for (let r = 0; r < GRID; r++) {
        const lat = Math.max(-85, Math.min(85, north - r * d / (GRID - 1))), v = S.mercV(lat);
        for (let c = 0; c < GRID; c++) {
          const u = S.mercU(west + c * d / (GRID - 1));
          pts.push([u, v, Math.min(N - 1, Math.floor(u * N)), Math.min(N - 1, Math.floor(v * N))]);
        }
      }
      for (let i = 0; i < pts.length; i++) { const [u, v, tx, ty] = pts[i], T = await need(tx, ty); out[i] = T ? S.sampleH(T, u, v) : 0; }
      return out;
    }
  });
}

/* fournisseur d'images Mercator dont chaque tuile est produite par une fonction (masquage, mosaïques) */
function provider(C, { size, minzoom, maxzoom, bounds, credit, fn }) {
  const p = new C.UrlTemplateImageryProvider({
    url: 'data:,{z}{x}{y}', tilingScheme: new C.WebMercatorTilingScheme(), tileWidth: size, tileHeight: size,
    minimumLevel: minzoom, maximumLevel: maxzoom, rectangle: C.Rectangle.fromDegrees(...bounds), credit, hasAlphaChannel: true
  });
  p.requestImage = async (x, y, level) => (await fn(level, x, y)) || await S.emptyBitmap();
  return p;
}

function commun(C, viewer, el) {
  const scene = viewer.scene, cam = scene.camera, E = { viewer, renderCbs: [], moveCbs: [], prog: false, centreH: 0 };
  viewer.resolutionScale = DPR() / (window.devicePixelRatio || 1);
  const fov = () => { const f = cam.frustum, a = el.clientWidth / Math.max(1, el.clientHeight); f.fov = a > 1 ? 2 * Math.atan(Math.tan(FOVY / 2) * a) : FOVY; };
  fov();
  new ResizeObserver(() => { viewer.resize(); fov(); scene.requestRender(); }).observe(el);
  scene.postRender.addEventListener(() => { const t = performance.now(); E.renderCbs.forEach(f => f(t)); });
  // seuls les gestes de l'utilisateur sont transmis aux autres vues
  let user = false, tid = 0;
  const on = () => { user = true; clearTimeout(tid); }, off = () => { clearTimeout(tid); tid = setTimeout(() => { user = false; }, 600); };
  const cv = viewer.canvas;
  cv.addEventListener('pointerdown', on); cv.addEventListener('pointerup', off); cv.addEventListener('pointercancel', off);
  cv.addEventListener('wheel', () => { on(); off(); }, { passive: true });
  cam.percentageChanged = 0.0005;
  cam.changed.addEventListener(() => { if (user && !E.prog) E.moveCbs.forEach(f => f()); });
  scene.preRender.addEventListener(() => { if (user && !E.prog) E.moveCbs.forEach(f => f()); });
  E.onRender = f => E.renderCbs.push(f);
  E.onUserMove = f => E.moveCbs.push(f);
  E.resize = () => { viewer.resize(); fov(); scene.requestRender(); };
  E.place = (c, h) => {
    E.prog = true;
    const ex = scene.verticalExaggeration || 1;
    const target = C.Cartesian3.fromDegrees(c.lon, c.lat, h * ex);
    const range = distance(c, el.clientWidth, el.clientHeight);
    cam.lookAt(target, new C.HeadingPitchRange(c.bearing * RAD, -(90 - c.pitch) * RAD, range));
    cam.lookAtTransform(C.Matrix4.IDENTITY);
    scene.requestRender();
    E.last = c;
    setTimeout(() => { E.prog = false; }, 0);
  };
  E.setCam = async c => { E.last = c; const h = await S.altitude(c.lon, c.lat, 14, 'alt'); E.centreH = h; E.place(c, h); };
  E.orbit = c => E.place(c, E.centreH);
  E.getCam = () => {
    const w = el.clientWidth, h = el.clientHeight, px = new C.Cartesian2(w / 2, h / 2);
    let p = scene.globe.show ? scene.globe.pick(cam.getPickRay(px), scene) : undefined;
    if (!p && scene.pickPositionSupported) p = scene.pickPosition(px);
    if (!p) return E.last;
    const g = C.Cartographic.fromCartesian(p), d = C.Cartesian3.distance(cam.positionWC, p);
    return { lon: g.longitude / RAD, lat: g.latitude / RAD, w: d / (1.5 * h) * w, pitch: 90 + cam.pitch / RAD, bearing: cam.heading / RAD };
  };
  E.setExag = x => { scene.verticalExaggeration = x; if (E.last) E.place(E.last, E.centreH); };
  return E;
}

function viewerOptions(C) {
  return {
    baseLayer: false, baseLayerPicker: false, geocoder: false, homeButton: false, sceneModePicker: false,
    navigationHelpButton: false, animation: false, timeline: false, fullscreenButton: false, infoBox: false,
    selectionIndicator: false, requestRenderMode: true, maximumRenderTimeChange: Infinity, msaaSamples: 4,
    useBrowserRecommendedResolution: false, contextOptions: { webgl: { alpha: false } }
  };
}

export async function creerCesium(el) {
  const C = await loadCesium();
  await Promise.all([S.initPays(), S.initV3Tiles()]);
  const host = document.createElement('div'); host.className = 'mapc'; el.appendChild(host);
  const viewer = new C.Viewer(host, { ...viewerOptions(C), terrainProvider: terrain(C) });
  const scene = viewer.scene, globe = scene.globe;
  globe.baseColor = C.Color.fromCssColorString('#0e151d');
  globe.depthTestAgainstTerrain = true;
  globe.maximumScreenSpaceError = 2;
  scene.fog.enabled = true;
  scene.postProcessStages.fxaa.enabled = true;
  const L = viewer.imageryLayers;
  L.addImageryProvider(provider(C, { size: 512, minzoom: 6, maxzoom: 11, bounds: S.S2_BOUNDS, credit: S.CREDITS[3], fn: (z, x, y) => S.s2Tile(z, x, y, 'cs') }));
  L.addImageryProvider(provider(C, { size: 256, minzoom: 6, maxzoom: 19, bounds: [5.9, 45.8, 10.5, 47.9], credit: S.ORTHO.ch.credit, fn: (z, x, y) => S.orthoTile('ch', z, x, y, 'cs') }));
  L.addImageryProvider(provider(C, { size: 256, minzoom: 6, maxzoom: 19, bounds: [4.0, 43.0, 7.8, 46.6], credit: S.ORTHO.ign.credit, fn: (z, x, y) => S.orthoTile('ign', z, x, y, 'cs') }));
  // limites des départements et frontières, plaquées sur le relief
  const lim = await S.limites(), lignes = new C.CustomDataSource('limites');
  const addLines = (fc, color, width) => fc.features.forEach(f => {
    const g = f.geometry, parts = g.type === 'Polygon' ? g.coordinates : g.type === 'MultiPolygon' ? g.coordinates.flat() : g.type === 'LineString' ? [g.coordinates] : g.coordinates;
    parts.forEach(ring => lignes.entities.add({ polyline: { positions: C.Cartesian3.fromDegreesArray(ring.flat()), width, material: color, clampToGround: true } }));
  });
  addLines(lim.frontieres, C.Color.WHITE.withAlpha(.75), 1.4);
  addLines(lim.deps, C.Color.WHITE.withAlpha(.8), 1.6);
  viewer.dataSources.add(lignes);
  const E = commun(C, viewer, host);
  // en mode « rendu à la demande », on continue de dessiner tant que des tuiles arrivent
  scene.postRender.addEventListener(() => { if (!globe.tilesLoaded) requestAnimationFrame(() => scene.requestRender()); });
  E.kind = 'cs';
  E.info = 'CesiumJS 1.148.1 · mêmes sources que MapLibre 6 (Mapterhorn, IGN, SWISSIMAGE, Sentinel-2) · sans clé';
  E.ready = Promise.resolve();
  E.setLimites = on => { lignes.show = on; scene.requestRender(); };
  E.idle = () => new Promise(res => {
    let calm = 0;
    const check = () => {
      if (globe.tilesLoaded) { if (++calm >= 3) return res(); } else calm = 0;
      scene.requestRender(); setTimeout(check, 120);
    };
    check();
  });
  E.net = () => S.NET.cs || { n: 0, bytes: 0, err: 0 };
  E.destroy = () => { viewer.destroy(); host.remove(); };
  return E;
}

/* ---------- Google Photorealistic 3D Tiles ----------
   Rien n'est demandé à Google tant que l'utilisateur n'a pas saisi sa clé et cliqué. Chaque chargement de la
   racine du jeu de tuiles est compté dans ce navigateur (plafond journalier réglable, 30 au plus) ; la seule
   garantie réelle reste le quota fixé dans la console Google Cloud. */
export const GOOGLE = {
  jour: () => new Date().toISOString().slice(0, 10),
  compteur() { const o = JSON.parse(localStorage.getItem('a2100.google') || '{}'); return o.jour === this.jour() ? o.n : 0; },
  plafond() { return Math.min(30, +(localStorage.getItem('a2100.google.plafond') || 20)); },
  incremente() { localStorage.setItem('a2100.google', JSON.stringify({ jour: this.jour(), n: this.compteur() + 1 })); }
};

export async function creerGoogle(el, key) {
  if (!key) throw new Error('clé Google absente');
  if (GOOGLE.compteur() >= GOOGLE.plafond()) throw new Error(`plafond journalier atteint (${GOOGLE.plafond()} chargements)`);
  const C = await loadCesium();
  const host = document.createElement('div'); host.className = 'mapc'; el.appendChild(host);
  const viewer = new C.Viewer(host, viewerOptions(C));
  const scene = viewer.scene;
  scene.globe.show = false;
  scene.postProcessStages.fxaa.enabled = true;
  GOOGLE.incremente();
  // pas de géocodeur dans ce prototype : la restriction « géocodeur Google uniquement » est donc respectée
  const ts = await C.createGooglePhotorealistic3DTileset({ key, onlyUsingWithGoogleGeocoder: true });
  scene.primitives.add(ts);
  const E = commun(C, viewer, host);
  scene.postRender.addEventListener(() => { if (!ts.tilesLoaded) requestAnimationFrame(() => scene.requestRender()); });
  E.kind = 'gg';
  E.info = 'Google Photorealistic 3D Tiles dans CesiumJS · clé personnelle · une racine facturable par chargement';
  E.ready = Promise.resolve();
  E.setLimites = () => {};
  // les altitudes Google sont ellipsoïdales : le géoïde est à environ +50 m dans les Alpes
  const set0 = E.setCam; E.setCam = async c => { await set0(c); E.centreH += 50; E.place(c, E.centreH); };
  E.idle = () => new Promise(res => {
    let calm = 0;
    const check = () => { if (ts.tilesLoaded) { if (++calm >= 3) return res(); } else calm = 0; scene.requestRender(); setTimeout(check, 150); };
    check();
  });
  let n = 0; ts.tileLoad.addEventListener(() => n++);
  E.net = () => ({ n, bytes: 0, err: 0 });
  E.destroy = () => { viewer.destroy(); host.remove(); };
  return E;
}
