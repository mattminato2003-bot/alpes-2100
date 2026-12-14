/* Alpes 2100 v4 : explorateur 3D (MapLibre GL JS 6, WebGL 2).
   Ce que l'on voit et ce que l'on calcule sont séparés :
   - RELIEF AFFICHÉ : Mapterhorn (tuiles Terrarium 512 px en ligne), qui assemble IGN RGE ALTI 1 m et LiDAR HD en
     France, swissALTI3D en Suisse, TINITALY 10 m en Italie et Copernicus DEM ailleurs : un seul relief continu sur
     tout l'arc alpin, sans bord ni changement de source visible. Lu jusqu'au zoom 14 (≈ 2,4 m au sol à 45° N).
   - IMAGE : mosaïque Sentinel-2 L2A d'été propre à la v4 (≈ 54 m au sol, de 1,5 à 13,5° E et de 41,5 à 48,5° N), puis,
     en se rapprochant, orthophotos IGN (France, 20 cm) et swisstopo SWISSIMAGE (Suisse) en fondu, découpées sur le
     contour de chaque pays.
   - CLIMAT : inchangé. Chaque pixel reçoit la valeur de la tranche de 100 m de son département, la tranche étant lue
     sur le MNT Copernicus GLO-30 livré avec l'atlas (tuiles t et d, zooms 6 à 11). Un relief affiché plus fin ne rend
     donc pas la donnée climatique plus fine : elle reste départementale.
   La caméra garde l'interface des versions précédentes : x, y (grille indicative de data/raster/meta.json), d (distance),
   yaw (cap, radians), tilt (hauteur angulaire au-dessus de l'horizon, radians). */
window.M = (function () {
  const A = window.A, M = {};
  let W, H, TJ, BASE, have = { t: {}, i: {}, d: {} };
  M.EXAG = 1.2;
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
  /* exposition des versants : pente et azimut de descente lus sur le relief GLO-30 de la tuile (différences centrées),
     puis altitude « équivalente » = altitude + décalage observé par Sentinel-2 pour cette exposition (A.expoShift).
     Calculé une fois par tuile décodée. */
  const mpp = (z, y) => { const n = Math.PI - 2 * Math.PI * (y + .5) / 2 ** z; return 40075016.686 * Math.cos(Math.atan(Math.sinh(n))) / (2 ** z * TS); };
  // pas de 2 pixels au zoom 11 (≈ 55 m de part et d'autre) : orientation du versant, pas du moindre ressaut
  function slopeAt(T, i, px) {
    const H = T.H, s = T.z >= 11 ? 2 : 1, x = i % TS, y = (i / TS) | 0, x0 = Math.max(0, x - s), x1 = Math.min(TS - 1, x + s), y0 = Math.max(0, y - s), y1 = Math.min(TS - 1, y + s);
    const gx = (H[y * TS + x1] - H[y * TS + x0]) / (((x1 - x0) || 1) * px), gy = (H[y1 * TS + x] - H[y0 * TS + x]) / (((y1 - y0) || 1) * px); // gy : vers le sud
    return { az: (Math.atan2(-gx, gy) * 180 / Math.PI + 360) % 360, pente: Math.atan(Math.hypot(gx, gy)) * 180 / Math.PI };
  }
  M.slopeAt = slopeAt;
  function expoH(T) {
    if (T.He) return T.He;
    const n = TS * TS, He = new Float32Array(n), px = mpp(T.z, T.y), codes = A.DEPS.map(d => d.code);
    for (let i = 0; i < n; i++) { const d = T.D[i]; He[i] = T.H[i]; if (d >= 1 && d <= 6) { const g = slopeAt(T, i, px); He[i] += A.expoShift(codes[d - 1], g.az, g.pente); } }
    return (T.He = He);
  }
  function indexTile(z, x, y, expo) {
    const k = z + '/' + x + '/' + y + (expo ? 'e' : ''); let p = idxCache.get(k); if (p) return p;
    p = (async () => {
      let zs = Math.min(z, TJ.maxzoom), dz = z - zs, sx = x >> dz, sy = y >> dz, T = await decode(zs, sx, sy);
      if (!T && zs === TJ.maxzoom) { zs--; dz++; sx >>= 1; sy >>= 1; T = await decode(zs, sx, sy); } // hors zone d'étude : pas de z11
      if (!T) return null;
      const out = new Uint16Array(TS * TS), Hs = expo ? expoH(T) : T.H, D = T.D;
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
      const ii = Math.round(v) * TS + Math.round(u), r = T.D[ii], g = slopeAt(T, ii, mpp(z, y));
      return { h, r, band: Math.round(h / 100) * 100, z, az: g.az, pente: g.pente };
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
  const luts = new Map(); let ver = 0; M.pend = {}; M.done = {};
  const LINE = (255 << 24) | (252 << 16) | (252 << 8) | 252, HALO = (150 << 24) | (20 << 16) | (14 << 8) | 10, REFL = (255 << 24) | (255 << 16) | (196 << 8) | 110;
  // v6.1 : hachures blanches fines (1 px) doublées d'un liseré sombre, lisibles sur la neige comme sur la couleur
  const HW = (205 << 24) | (255 << 16) | (255 << 8) | 255, HD = (120 << 24) | (26 << 16) | (18 << 8) | 12;
  // valeur affichée par une tranche, pour un état simple ou une carte de différence (B − A, même variable)
  M.cell = (st, code, i) => {
    if (st.diff) { const [a, b] = st.diff, va = A.raw(code, st.var, a.ti, i, a.scn, a.stat, a.lisse), vb = A.raw(code, st.var, b.ti, i, b.scn, b.stat, b.lisse); return va == null || vb == null ? null : vb - va; }
    return A.val(code, st.var, st.ti, i, st.rep, st.scn, st.stat, st.lisse);
  };
  M.scaleOf = st => st.diff ? A.scale(st.var, 'delta') : A.scale(st.var, st.rep);
  /* v6.1 : lignes de seuil et hachures d'une carte, décidées en un seul endroit (carte et légende s'y réfèrent)
     - carte simple : ligne blanche = seuil de la période affichée ; ligne bleue = même seuil à la référence implicite
       (1961-1991 pour la réanalyse, 1986-2005 pour les simulations) ; hachures = seuil perdu depuis cette référence,
       seulement pour une moyenne climatique (pas pour une saison isolée, dominée par la variabilité)
     - rideau : la carte de gauche n'a que sa ligne blanche ; sur celle de droite, la ligne bleue et les hachures
       se rapportent à la carte de gauche, c'est-à-dire à la situation réellement comparée
     - carte de différence : hachures = seuil atteint à gauche et plus à droite
     Rien n'est tracé si la variable n'est pas « jours » des deux côtés, ni entre réanalyse et simulations. */
  const fam = ti => A.isU(ti) ? 'u' : 'm';
  M.lines = st => {
    const out = { iso: false, cur: null, ref: null, lost: false, why: '' };
    if (st.var !== 'jours') return out;
    const on = st.layers.perte !== false;
    if (st.diff) {
      const [a, b] = st.diff; out.cur = b; out.ref = a; out.lost = on; return out;
    }
    out.iso = !!st.layers.seuil; out.cur = st;
    if (st.side === 'A') return out;
    if (st.side === 'B') {
      const a = st.cmpA; if (!a || a.var !== 'jours') { out.why = 'la carte de gauche ne montre pas les jours de neige'; return out; }
      if (fam(a.ti) !== fam(st.ti)) { out.why = 'réanalyse et simulations ne se comparent pas tranche à tranche'; return out; }
      if (a.ti === st.ti && (a.scn === st.scn || !A.isFut(st.ti)) && (a.stat || 'moy') === (st.stat || 'moy')) return out;
      out.ref = { ti: a.ti, scn: a.scn, stat: a.stat || 'moy', lisse: false }; out.lost = on; return out;
    }
    if (st.ti === A.NY || st.ti === A.NY + 4) return out;
    out.ref = { ti: A.refTi(st.ti), scn: st.scn, stat: 'moy', lisse: false };
    out.lost = on && !A.isSeason(st.ti);
    return out;
  };
  function buildLut(st) {
    const sc = M.scaleOf(st), lut = new Uint32Array(8 * 64), above = new Uint8Array(8 * 64), refAb = new Uint8Array(8 * 64);
    const Ln = M.lines(st), cur = Ln.cur, R = Ln.ref;
    A.DEPS.forEach(d => d.alts.forEach((alt, i) => {
      const b = alt / 100, v = M.cell(st, d.code, i), c = A.rgb(sc, v);
      if (c) lut[d.idx * 64 + b] = (A.alpha(sc, v) << 24) | (c[2] << 16) | (c[1] << 8) | c[0];
      if (cur) { const j = A.raw(d.code, 'jours', cur.ti, i, cur.scn, cur.stat, st.diff ? false : cur.lisse); above[d.idx * 64 + b] = j != null && j >= st.seuil ? 2 : 1; }
      if (R) { const r = A.raw(d.code, 'jours', R.ti, i, R.scn, R.stat || 'moy', false); refAb[d.idx * 64 + b] = r != null && r >= st.seuil ? 2 : 1; }
    }));
    return { lut, above, iso: Ln.iso, ref: Ln.iso && R ? refAb : null, lost: Ln.lost && R ? refAb : null, expo: A.expoOn(st) };
  }
  // nouvel état climatique -> nouvelle palette, puis rechargement en fondu de la couche climatique de la vue
  // v6 : on garde 48 versions et jamais celles qu'une vue affiche ou attend (des changements rapides vidaient des tuiles)
  M.inUse = new Set();
  M.lutOf = v => luts.get(v); // lecture seule, pour les tests de cohérence
  M.compose = (st, view) => {
    const v = ++ver; luts.set(v, buildLut(st));
    for (const k of luts.keys()) { if (luts.size <= 48) break; if (!M.inUse.has(k)) luts.delete(k); }
    view.setClim(v, !!st.layers.data, st.op);
    return v;
  };
  async function climTile(v, z, x, y) {
    const P = luts.get(v), idx = await indexTile(z, x, y, P && P.expo);
    const img = new ImageData(TS, TS);
    if (idx && P) {
      const u = new Uint32Array(img.data.buffer), lut = P.lut, ab = P.above;
      for (let i = 0; i < idx.length; i++) u[i] = lut[idx[i]];
      if (P.lost) { const lo = P.lost; for (let yy = 0; yy < TS; yy++) for (let xx = 0, i = yy * TS; xx < TS; xx++, i++) { const k = idx[i]; if (lo[k] === 2 && ab[k] === 1) { const m = (xx + yy) % 9; if (m === 0) u[i] = HW; else if (m === 1) u[i] = HD; } } }
      if (P.iso) {
        // isoligne du seuil : trait clair de 2 px bordé d'un liseré sombre, lisible sur la neige comme sur la forêt
        const edges = t => { const L = new Uint8Array(TS * TS);
          for (let yy = 0; yy < TS - 1; yy++) for (let xx = 0, i = yy * TS; xx < TS - 1; xx++, i++) {
            const a = t[idx[i]]; if (!a) continue;
            const r = t[idx[i + 1]], dn = t[idx[i + TS]];
            if (r && r !== a) { L[i] = 1; L[i + 1] = 1; }
            if (dn && dn !== a) { L[i] = 1; L[i + TS] = 1; }
          } return L; };
        const L = edges(ab), R = P.ref ? edges(P.ref) : null;
        for (let yy = 1; yy < TS - 1; yy++) for (let xx = 1, i = yy * TS + 1; xx < TS - 1; xx++, i++) {
          if (L[i]) { u[i] = LINE; continue; }
          if (R && R[i]) { u[i] = REFL; continue; }
          if (L[i - 1] | L[i + 1] | L[i - TS] | L[i + TS] | (R ? R[i - 1] | R[i + 1] | R[i - TS] | R[i + TS] : 0)) u[i] = HALO;
        }
      }
    }
    return createImageBitmap(img);
  }
  /* ---------- orthophotos IGN et swisstopo, découpées sur le contour du pays ----------
     Hors de son pays, l'IGN renvoie du blanc ou une erreur, SWISSIMAGE du blanc ou une image étrangère : chaque tuile est
     masquée par le contour du pays (data/pays.json, script 09_v4_france.py). Une grille d'index repère les tuiles
     traversées par la frontière : seules celles-ci sont découpées, les autres sont gardées ou écartées en bloc.
     Aucun pixel n'est retiré d'après sa couleur, pour ne jamais effacer de neige. */
  const ORTHO = {
    ign: { iso: 'FRA', marge: 30, url: (z, x, y) => `https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&STYLE=normal&TILEMATRIXSET=PM&TILEMATRIX=${z}&TILEROW=${y}&TILECOL=${x}&FORMAT=image/jpeg` },
    ch: { iso: 'CHE', marge: 500, url: (z, x, y) => `https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.swissimage/default/current/3857/${z}/${x}/${y}.jpeg` }
  };
  const OS = 256, GZ = 10, mU = lon => (lon + 180) / 360, mV = lat => { const r = lat * Math.PI / 180; return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2; };
  let PAYS = null;
  function initPays() {
    if (PAYS) return PAYS;
    PAYS = fetch(A.v4 + 'data/pays.json').then(r => r.json()).then(d => {
      const out = {};
      for (const f of d.features) {
        const rings = [], cells = new Set(), N = 2 ** GZ; let bb = [1, 1, 0, 0];
        const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
        for (const poly of polys) for (const ring of poly) {
          const r = new Float64Array(ring.length * 2);
          ring.forEach(([lon, lat], i) => { const u = mU(lon), v = mV(lat); r[2 * i] = u; r[2 * i + 1] = v; bb = [Math.min(bb[0], u), Math.min(bb[1], v), Math.max(bb[2], u), Math.max(bb[3], v)]; });
          for (let i = 2; i < r.length; i += 2) {
            const x0 = Math.floor(Math.min(r[i - 2], r[i]) * N), x1 = Math.floor(Math.max(r[i - 2], r[i]) * N), y0 = Math.floor(Math.min(r[i - 1], r[i + 1]) * N), y1 = Math.floor(Math.max(r[i - 1], r[i + 1]) * N);
            for (let X = x0; X <= x1; X++) for (let Y = y0; Y <= y1; Y++) cells.add(X * N + Y);
          }
          rings.push(r);
        }
        out[f.properties.iso] = { rings, cells, bb };
      }
      return out;
    });
    return PAYS;
  }
  const inside = (P, u, v) => { let c = false; for (const r of P.rings) for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { if ((r[i + 1] > v) !== (r[j + 1] > v) && u < (r[j] - r[i]) * (v - r[i + 1]) / (r[j + 1] - r[i + 1]) + r[i]) c = !c; } return c; };
  // null : hors du pays ; true : entièrement dedans ; sinon masque alpha (Uint8ClampedArray RGBA)
  function maskFor(P, o, z, x, y) {
    const N = 2 ** z, mpp = 40075016.686 / (N * OS), lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * (y + .5) / N))) * 180 / Math.PI;
    const band = o.marge / (mpp * Math.cos(lat * Math.PI / 180)), pad = (band + 2) / OS / N;
    const t = [x / N - pad, y / N - pad, (x + 1) / N + pad, (y + 1) / N + pad];
    if (t[2] < P.bb[0] || t[0] > P.bb[2] || t[3] < P.bb[1] || t[1] > P.bb[3]) return null;
    if (z >= GZ) {
      const G = 2 ** GZ, X0 = Math.floor(t[0] * G), X1 = Math.floor(t[2] * G), Y0 = Math.floor(t[1] * G), Y1 = Math.floor(t[3] * G); let border = false;
      for (let X = X0; X <= X1 && !border; X++) for (let Y = Y0; Y <= Y1; Y++) if (P.cells.has(X * G + Y)) { border = true; break; }
      if (!border) return inside(P, (x + .5) / N, (y + .5) / N) ? true : null;
    }
    const c = new OffscreenCanvas(OS, OS), g = c.getContext('2d', { willReadFrequently: true });
    g.beginPath();
    for (const r of P.rings) { for (let i = 0; i < r.length; i += 2) { const px = (r[i] * N - x) * OS, py = (r[i + 1] * N - y) * OS; i ? g.lineTo(px, py) : g.moveTo(px, py); } g.closePath(); }
    g.fillStyle = '#fff'; g.fill('evenodd');
    if (band >= .5) { g.strokeStyle = '#fff'; g.lineWidth = 2 * band; g.lineJoin = 'round'; g.stroke(); }
    const m = g.getImageData(0, 0, OS, OS).data; let any = false, all = true;
    for (let i = 3; i < m.length; i += 4) { if (m[i]) any = true; else all = false; }
    return !any ? null : all ? true : m;
  }
  M.net = { ortho: 0, err: 0 };
  async function orthoTile(kind, z, x, y, signal) {
    const P = (await initPays())[ORTHO[kind].iso], o = ORTHO[kind]; if (!P) return null;
    const m = maskFor(P, o, z, x, y); if (!m) return null;
    let b; try { const r = await fetch(o.url(z, x, y), { signal, mode: 'cors', credentials: 'omit' }); if (!r.ok) { M.net.err++; return null; } b = await r.blob(); } catch (e) { M.net.err++; return null; }
    M.net.ortho++; M.bytes += b.size;
    let bm; try { bm = await createImageBitmap(b); } catch (e) { return null; }
    if (m === true) return bm;
    const c = new OffscreenCanvas(OS, OS), g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(bm, 0, 0, OS, OS); bm.close();
    const img = g.getImageData(0, 0, OS, OS), d = img.data;
    for (let i = 3; i < d.length; i += 4) d[i] = m[i];
    return createImageBitmap(img);
  }
  let EMPTY = null;
  const empty = async () => { if (!EMPTY) EMPTY = await createImageBitmap(new ImageData(1, 1)); return createImageBitmap(EMPTY); };

  function protocols() {
    maplibregl.addProtocol('clim', async (params) => {
      const [, v, z, x, y] = params.url.match(/^clim:\/\/(\d+)\/(\d+)\/(\d+)\/(\d+)/);
      // v6 : comptage des tuiles en cours par version, pour ne basculer qu'une couche entièrement calculée
      const k = +v; M.pend[k] = (M.pend[k] || 0) + 1;
      try { return { data: await climTile(k, +z, +x, +y) }; } finally { M.pend[k]--; M.done[k] = (M.done[k] || 0) + 1; }
    });
    maplibregl.addProtocol('ortho', async (params, ac) => {
      const [, k, z, x, y] = params.url.match(/^ortho:\/\/(\w+)\/(\d+)\/(\d+)\/(\d+)/);
      return { data: (await orthoTile(k, +z, +x, +y, ac && ac.signal)) || await empty() };
    });
  }

  M._dbg = { getTile: (...a) => getTile(...a), decode: (...a) => decode(...a), indexTile: (...a) => indexTile(...a), climTile: (...a) => climTile(...a), luts, orthoTile: (...a) => orthoTile(...a) };
  M.init = async function () {
    W = A.RM.width; H = A.RM.height; BASE = A.base;
    const [r, r2] = await Promise.all([fetch(BASE + 'tiles/tiles.json'), fetch(A.v4 + 'tiles/s2/index.json')]);
    if (!r.ok) throw new Error('tiles/tiles.json : ' + r.status);
    if (!r2.ok) throw new Error('v4/tiles/s2/index.json : ' + r2.status);
    TJ = await r.json(); M.TJ = TJ; M.S2 = await r2.json();
    M.S2HI = await fetch(A.v4 + 'tiles/s2hi/index.json').then(x => x.ok ? x.json() : null).catch(() => null); // zoom 11, Alpes hors France et Suisse
    for (const l in TJ.have) for (const z in TJ.have[l]) have[l][z] = new Set(TJ.have[l][z]);
    if (!window.maplibregl) throw new Error('la bibliothèque MapLibre GL JS n\'a pas pu être chargée');
    protocols(); initPays();
  };

  /* ---------- style ---------- */
  M.CREDITS = 'Relief : <a href="https://mapterhorn.com" target="_blank" rel="noopener">Mapterhorn</a> (IGN RGE ALTI et LiDAR HD, swisstopo swissALTI3D, TINITALY, Copernicus DEM) · Image : Copernicus Sentinel-2 L2A (ESA), été 2022-2025 · Orthophotos : IGN (Etalab 2.0), © swisstopo · Climat : C3S, sis-tourism-snow-indicators · Limites : IGN Admin Express, Natural Earth';
  const MT = 'https://tiles.mapterhorn.com/{z}/{x}/{y}.webp';
  const ARC = [[1.6, 41.6], [13.4, 48.4]];
  const fcLine = (a, b) => ({ type: 'FeatureCollection', features: a && b ? [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [M.toLL(a[0], a[1]), M.toLL(b[0], b[1])] } }] : [] });
  const Z = (...stops) => ['interpolate', ['linear'], ['zoom'], ...stops];
  // le drapé s'efface un peu de près pour laisser voir le terrain (valeur numérique : MapLibre n'accepte pas ici d'expression de zoom)
  M.climFade = z => z <= 10.5 ? 1 : z >= 15 ? .6 : 1 - .4 * (z - 10.5) / 4.5;
  function style() {
    const B = TJ.bounds, S2 = M.S2;
    const climSrc = () => ({ type: 'raster', tiles: ['clim://0/{z}/{x}/{y}'], tileSize: TS, minzoom: TJ.minzoom, maxzoom: 15, bounds: B });
    const dem = () => ({ type: 'raster-dem', tiles: [MT], tileSize: 512, encoding: 'terrarium', minzoom: 0, maxzoom: 14 });
    const ortho = (k, bounds) => ({ type: 'raster', tiles: [`ortho://${k}/{z}/{x}/{y}`], tileSize: OS, minzoom: 11, maxzoom: 19, bounds });
    return {
      version: 8,
      terrain: { source: 'dem', exaggeration: M.EXAG },
      sources: {
        s2: { type: 'raster', tiles: [A.v4 + 'tiles/s2/{z}/{x}/{y}.webp'], tileSize: TS, minzoom: S2.minzoom, maxzoom: S2.maxzoom, bounds: S2.bounds },
        ...(M.S2HI ? { s2hi: { type: 'raster', tiles: [A.v4 + 'tiles/s2hi/{z}/{x}/{y}.webp'], tileSize: TS, minzoom: M.S2HI.minzoom, maxzoom: M.S2HI.maxzoom, bounds: M.S2HI.bounds } } : {}),
        ign: ortho('ign', [4.3, 42.8, 8.3, 47.9]), ch: ortho('ch', [5.9, 45.8, 10.5, 47.85]),
        dem: dem(), demh: dem(),
        clim0: climSrc(), clim1: climSrc(),
        deps: { type: 'geojson', data: A.G.deps }, voisins: { type: 'geojson', data: A.G.voisins }, frontieres: { type: 'geojson', data: A.G.frontieres },
        rivieres: { type: 'geojson', data: A.G.rivieres }, lacs: { type: 'geojson', data: A.G.lacs }, cut: { type: 'geojson', data: fcLine() }
      },
      // ciel de plein jour : bleu profond au zénith, horizon voilé ; la perspective aérienne bleuit les lointains
      sky: { 'sky-color': '#3f6f9e', 'horizon-color': '#c9d7e2', 'fog-color': '#c3d0db', 'sky-horizon-blend': .62, 'horizon-fog-blend': .58, 'fog-ground-blend': Z(6, .4, 9, .66, 12, .8, 15, .9), 'atmosphere-blend': Z(5, 1, 9, .6, 12, .15) },
      layers: [
        { id: 'bg', type: 'background', paint: { 'background-color': '#54563c' } },
        { id: 'img', type: 'raster', source: 's2', paint: { 'raster-saturation': .04, 'raster-contrast': .05, 'raster-brightness-min': .02, 'raster-fade-duration': 200, 'raster-resampling': 'linear' } },
        ...(M.S2HI ? [{ id: 'img-hi', type: 'raster', source: 's2hi', minzoom: 10.4, paint: { 'raster-opacity': Z(10.4, 0, 11, 1), 'raster-saturation': .04, 'raster-contrast': .05, 'raster-brightness-min': .02, 'raster-fade-duration': 200 } }] : []),
        { id: 'ch', type: 'raster', source: 'ch', minzoom: 10, paint: { 'raster-opacity': Z(10, 0, 11.6, 1), 'raster-fade-duration': 260, 'raster-saturation': -.04, 'raster-contrast': .03 } },
        { id: 'ign', type: 'raster', source: 'ign', minzoom: 10, paint: { 'raster-opacity': Z(10, 0, 11.6, 1), 'raster-fade-duration': 260, 'raster-saturation': -.06, 'raster-contrast': .04 } },
        { id: 'clim0', type: 'raster', source: 'clim0', paint: { 'raster-opacity': 0, 'raster-opacity-transition': { duration: 420 }, 'raster-fade-duration': 0, 'raster-resampling': 'nearest' } },
        { id: 'clim1', type: 'raster', source: 'clim1', paint: { 'raster-opacity': 0, 'raster-opacity-transition': { duration: 420 }, 'raster-fade-duration': 0, 'raster-resampling': 'nearest' } },
        // ombrage multidirectionnel discret ; il s'efface quand l'orthophoto (qui a ses propres ombres) prend le relais
        { id: 'hs', type: 'hillshade', source: 'demh', maxzoom: 15, paint: {
          'hillshade-method': 'multidirectional', 'hillshade-exaggeration': Z(6, .38, 10, .3, 12, .16, 14, .06),
          'hillshade-illumination-direction': [270, 315, 0, 45], 'hillshade-illumination-altitude': [30, 30, 30, 30],
          'hillshade-shadow-color': ['rgba(10,18,30,.55)', 'rgba(10,18,30,.55)', 'rgba(10,18,30,.42)', 'rgba(10,18,30,.42)'],
          'hillshade-highlight-color': ['rgba(255,248,235,.14)', 'rgba(255,248,235,.14)', 'rgba(255,248,235,.08)', 'rgba(255,248,235,.08)'],
          'hillshade-accent-color': 'rgba(0,0,0,0)', 'hillshade-illumination-anchor': 'map' } },
        { id: 'riv', type: 'line', source: 'rivieres', paint: { 'line-color': 'rgba(150,200,235,.7)', 'line-width': Z(7, .5, 12, 1.6) } },
        { id: 'fr', type: 'line', source: 'frontieres', paint: { 'line-color': 'rgba(255,255,255,.7)', 'line-width': 1.2, 'line-dasharray': [3, 2] } },
        { id: 'vois', type: 'line', source: 'voisins', paint: { 'line-color': 'rgba(255,255,255,.26)', 'line-width': .7 } },
        { id: 'deps-halo', type: 'line', source: 'deps', paint: { 'line-color': 'rgba(8,14,22,.45)', 'line-width': Z(7, 2.4, 12, 4), 'line-blur': 1.5 } },
        { id: 'deps', type: 'line', source: 'deps', paint: { 'line-color': 'rgba(255,255,255,.8)', 'line-width': Z(7, 1, 12, 2) } },
        { id: 'cut-h', type: 'line', source: 'cut', paint: { 'line-color': '#111', 'line-width': 5 } },
        { id: 'cut', type: 'line', source: 'cut', paint: { 'line-color': '#ffd166', 'line-width': 2.4 } }
      ]
    };
  }
  M.ARC = ARC;

  /* ---------- vue ---------- */
  const MINZ = 7.1, MAXZ = 17.5, pitchMax = z => Math.max(58, Math.min(82, 58 + (z - 8.6) * 9));
  M.pitchMax = pitchMax;
  M.View = function (host, opts = {}) {
    const v = this;
    const map = new maplibregl.Map({
      container: host, style: style(), center: [6.4, 45.2], zoom: 7, pitch: 50, bearing: -10, maxPitch: 82, minZoom: MINZ, maxZoom: MAXZ,
      maxBounds: ARC, attributionControl: false, fadeDuration: 0, interactive: !opts.passive, maxTileCacheZoomLevels: 6,
      canvasContextAttributes: { antialias: true, powerPreference: 'high-performance' }, pixelRatio: Math.min(2, window.devicePixelRatio || 1)
    });
    v.map = map; v.mode = '3d'; v.auto = false; v.split = null; v.ready = new Promise(res => map.once('load', res));
    if (!opts.passive) map.addControl(new maplibregl.AttributionControl({ compact: true, customAttribution: M.CREDITS }), 'bottom-left');
    // style.loaded() de MapLibre est faux tant qu'une source charge (relief en ligne) : on suit l'événement load
    v.loaded = false;
    // v6 : la couche climatique démarre dès que le style est prêt (« style.load »), sans attendre « load » qui attend
    // toutes les sources en ligne (relief, orthophotos) et peut tarder de plusieurs secondes sur une machine lente
    let started = false; const start = () => { if (started) return; started = true; v.loaded = true; v.climApply(true); v.onLoaded && v.onLoaded(); };
    map.once('style.load', () => setTimeout(start, 0)); map.on('load', start);
    // tuiles Mapterhorn absentes (mer, bord du monde) : sans conséquence, le niveau parent est utilisé
    map.on('error', e => { const m = String((e && e.error && e.error.message) || ''); if (/mapterhorn|geopf|geo\.admin/.test(m)) e.preventDefault && e.preventDefault(); });
    v.canvas = map.getCanvas(); v.layer = host;
    // inclinaison maximale selon l'altitude de vue : de haut, MapLibre ne charge pas le terrain jusqu'à l'horizon et
    // laisse un bord ; on autorise la vue rasante seulement quand le terrain chargé va jusqu'au ciel
    // (pendant un vol programmé, la borne suit la destination ; elle reprend la règle à la fin du mouvement)
    let flying = false;
    map.on('zoom', () => { if (flying || opts.passive) return; const m = pitchMax(map.getZoom()); if (Math.abs(map.getMaxPitch() - m) > .5) map.setMaxPitch(m); });
    map.on('moveend', () => { flying = false; if (opts.passive) return; const m = pitchMax(map.getZoom()); if (Math.abs(map.getMaxPitch() - m) > .5) map.setMaxPitch(m); });
    const allow = t => { flying = true; map.setMaxPitch(Math.max(t.pitch, pitchMax(map.getZoom()))); };
    v.invalidate = () => map.triggerRepaint(); v.resize = () => map.resize();

    /* caméra au format historique */
    const cosL = lat => Math.cos(lat * Math.PI / 180);
    const toMap = c => {
      const ll = M.toLL(c.x, c.y), hh = map.getCanvas().clientHeight || 800, dist = Math.max(500, c.d * PX_M());
      const zoom = Math.log2(1.5 * hh * 78271.517 * cosL(ll[1]) / dist);
      const z = Math.max(MINZ, Math.min(MAXZ, zoom));
      return { center: ll, zoom: z, bearing: c.yaw * 180 / Math.PI, pitch: v.mode === '2d' ? 0 : Math.max(0, Math.min(pitchMax(z), 90 - c.tilt * 180 / Math.PI)) };
    };
    Object.defineProperty(v, 'cam', {
      get() {
        const c = map.getCenter(), p = M.toPx(c.lng, c.lat), hh = map.getCanvas().clientHeight || 800;
        const dist = 1.5 * hh * 78271.517 * cosL(c.lat) / 2 ** map.getZoom();
        return { x: p[0], y: p[1], d: dist / PX_M(), yaw: map.getBearing() * Math.PI / 180, tilt: (90 - map.getPitch()) * Math.PI / 180 };
      },
      set(c) { const t = toMap({ ...v.cam, ...c }); allow(t); map.jumpTo(t); flying = false; }
    });
    v.flyTo = (to, dur = 2200, cb, arc = 0) => {
      const t = toMap({ ...v.cam, ...to }); let done = false;
      const fin = () => { if (done) return; done = true; cb && cb(); };
      map.once('moveend', fin); allow(t);
      // mouvements longs : vol en arc (on prend de la hauteur, puis on redescend) ; courts : glissé à vitesse douce
      const ease = e => e < .5 ? 16 * e ** 5 : 1 - Math.pow(-2 * e + 2, 5) / 2, soft = e => -(Math.cos(Math.PI * e) - 1) / 2;
      if (arc || dur > 2500) map.flyTo({ ...t, duration: dur, curve: 1.32, easing: soft, essential: true });
      else map.easeTo({ ...t, duration: dur, easing: dur > 1200 ? soft : ease, essential: true });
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
    let act = 0, pend = -1, pendTimer = 0, want = 0, shown = 0, pendVer = 0, climOn = true, climOp = .72, waiters = [];
    const flush = () => { if (shown !== want) return; const w = waiters; waiters = []; w.forEach(f => f()); };
    // promesse résolue quand la couche affichée correspond au dernier état demandé (l'animation attend la carte)
    v.climReady = () => shown === want && pend < 0 ? Promise.resolve() : new Promise(r => waiters.push(r));
    v.climVer = () => ({ shown, want });
    v.setClim = (vv, on, op) => { if (want) M.inUse.delete(want); want = vv; M.inUse.add(vv); climOn = on; climOp = op; v.climApply(); };
    v.climOpacity = (on, op) => { climOn = on; climOp = op; if (v.loaded) map.setPaintProperty('clim' + act, 'raster-opacity', on ? op * M.climFade(map.getZoom()) : 0); };
    const swap = () => {
      if (pend < 0) return; clearTimeout(pendTimer);
      map.setPaintProperty('clim' + pend, 'raster-opacity', climOn ? climOp * M.climFade(map.getZoom()) : 0); map.setPaintProperty('clim' + act, 'raster-opacity', 0);
      // le relief 3D garde des textures intermédiaires (une par tuile de terrain) : la même tuile z/x/y avec un nouveau
      // contenu ne les invalide pas toujours. On les libère à la bascule et après le fondu, sinon des zones gardent l'état précédent.
      const rtt = () => { try { if (map.terrain && map.terrain.tileManager && map.terrain.tileManager.releaseAllRTT) map.terrain.tileManager.releaseAllRTT(); } catch (e) { } map.triggerRepaint(); };
      rtt(); setTimeout(rtt, 480);
      if (shown && shown !== want) M.inUse.delete(shown);
      act = pend; pend = -1; shown = pendVer; M.inUse.add(shown);
      if (shown !== want) v.climApply(); else flush();
    };
    v.climApply = (first) => {
      if (!v.loaded && !first) return;
      if (first) { map.getSource('clim0').setTiles([`clim://${want}/{z}/{x}/{y}`]); map.setPaintProperty('clim0', 'raster-opacity', climOn ? climOp * M.climFade(map.getZoom()) : 0); act = 0; shown = pendVer = want; map.once('idle', flush); return; }
      if (pendVer === want && pend >= 0) return;
      const nx = pend >= 0 ? pend : 1 - act; pend = nx; pendVer = want;
      // la source cachée est vidée avant de recevoir la nouvelle version : sinon MapLibre peut afficher, là où une tuile
      // tarde, une tuile d'un état précédent restée en cache (repéré en vérifiant les couleurs de la carte de différence)
      try { const tm = map.style && map.style.tileManagers && map.style.tileManagers['clim' + nx]; if (tm && tm.clearTiles) tm.clearTiles(); } catch (e) { }
      map.getSource('clim' + nx).setTiles([`clim://${want}/{z}/{x}/{y}`]);
      // bascule quand la nouvelle couche est chargée ; secours après 6 s, prolongé deux fois si des tuiles se calculent encore
      clearTimeout(pendTimer); let tries = 0;
      const fallback = () => { if (pend < 0) return; if (ready() || ++tries >= 3) swap(); else pendTimer = setTimeout(fallback, 4000); };
      pendTimer = setTimeout(fallback, 6000);
    };
    map.on('zoomend', () => { if (v.loaded && pend < 0) map.setPaintProperty('clim' + act, 'raster-opacity', climOn ? climOp * M.climFade(map.getZoom()) : 0); });
    // prête : MapLibre a chargé la source et aucune tuile de cette version n'est encore en calcul
    const ready = () => pend >= 0 && map.isSourceLoaded('clim' + pend) && !(M.pend[pendVer] > 0) && (M.done[pendVer] > 0);
    map.on('sourcedata', e => { if (pend >= 0 && e.sourceId === 'clim' + pend && ready()) swap(); });
    map.on('idle', () => { if (ready()) swap(); });

    /* couches vectorielles */
    v.overlay = st => {
      if (!v.loaded) { const prev = v.onLoaded; v.onLoaded = () => { prev && prev(); v.overlay(st); }; return; }
      const vis = (id, on) => map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none');
      vis('riv', st.layers.hydro); vis('fr', st.layers.frontieres); vis('vois', st.layers.deps); vis('deps', st.layers.deps); vis('deps-halo', st.layers.deps);
      vis('hs', st.layers.relief); ['img', 'img-hi', 'ign', 'ch'].forEach(id => map.getLayer(id) && vis(id, st.layers.img !== false));
      // v6 : image satellite atténuée sous les données (désaturée, blancs abaissés) pour que la neige d'été des
      // glaciers ne se confonde pas avec la légende ; l'image d'origine revient dès que les données sont masquées
      // v6.1 : l'atténuation suit le curseur d'opacité (pleine à 72 % et au-delà, nulle à 0 %) : à 0 %, paysage d'origine intégral
      const k = st.layers.data && st.layers.attenue !== false ? Math.max(0, Math.min(1, (st.op ?? .72) / .72)) : 0;
      ['img', 'img-hi', 'ign', 'ch'].forEach(id => { if (!map.getLayer(id)) return; const base = id === 'ign' ? -.06 : id === 'ch' ? -.04 : .04; map.setPaintProperty(id, 'raster-saturation', base + (-.5 - base) * k); map.setPaintProperty(id, 'raster-brightness-max', 1 - .2 * k); });
      const sel = ['==', ['get', 'code'], st.dep];
      map.setPaintProperty('deps', 'line-width', Z(7, ['case', sel, 2.6, 1], 12, ['case', sel, 4, 2]));
      map.setPaintProperty('deps', 'line-color', ['case', ['==', ['get', 'code'], st.dep], '#ffffff', 'rgba(255,255,255,.72)']);
      map.getSource('cut').setData(st.cut ? fcLine(st.cut.a, st.cut.b) : fcLine());
    };

    /* rotation lente d'accueil */
    let last = 0;
    const spin = t => { if (v.auto && !map.isMoving() && document.visibilityState === 'visible') { const dt = last ? Math.min(50, t - last) : 16; map.setBearing(map.getBearing() + dt * .0011); } last = t; requestAnimationFrame(spin); };
    requestAnimationFrame(spin);
    ['mousedown', 'touchstart', 'wheel'].forEach(ev => map.on(ev, () => { v.auto = false; }));
    map.on('move', () => v.onFrame && v.onFrame());
    map.on('mousemove', e => v.onHover && v.onHover(e.originalEvent));
    map.on('click', e => v.onClick && v.onClick(e.originalEvent));
    map.getCanvas().addEventListener('keydown', () => { v.auto = false; });
  };
  return M;
})();
