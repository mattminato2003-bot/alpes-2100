/* Alpes 2100 v7 : calcul du drapé climatique, partagé par la page et par ses workers.
   Mêmes règles que la v6 (tranche de 100 m du département, exposition, isolignes) ; le calcul des tuiles se fait
   hors du fil principal, pour que la carte reste fluide pendant un changement de période ou un déplacement. */
self.CLIM = (function () {
  const K = {}, TS = K.TS = 512;
  K.lru = max => { const m = new Map(); return { get(k) { const v = m.get(k); if (v !== undefined) { m.delete(k); m.set(k, v); } return v; }, set(k, v) { m.set(k, v); while (m.size > max) m.delete(m.keys().next().value); }, delete: k => m.delete(k), has: k => m.has(k) }; };
  // indice (département x 64 + tranche) d'un pixel
  K.code = (d, h) => d >= 1 && d <= 6 ? d * 64 + Math.max(0, Math.min(63, Math.round(h / 100))) : d === 7 ? 7 * 64 : 0;
  K.mpp = (z, y) => { const n = Math.PI - 2 * Math.PI * (y + .5) / 2 ** z; return 40075016.686 * Math.cos(Math.atan(Math.sinh(n))) / (2 ** z * TS); };
  // pente et azimut de descente (différences centrées ; pas de 2 pixels au zoom 11, ≈ 55 m de part et d'autre)
  K.slopeAt = (T, i, px) => {
    const H = T.H, s = T.z >= 11 ? 2 : 1, x = i % TS, y = (i / TS) | 0, x0 = Math.max(0, x - s), x1 = Math.min(TS - 1, x + s), y0 = Math.max(0, y - s), y1 = Math.min(TS - 1, y + s);
    const gx = (H[y * TS + x1] - H[y * TS + x0]) / (((x1 - x0) || 1) * px), gy = (H[y1 * TS + x] - H[y0 * TS + x]) / (((y1 - y0) || 1) * px); // gy : vers le sud
    return { az: (Math.atan2(-gx, gy) * 180 / Math.PI + 360) % 360, pente: Math.atan(Math.hypot(gx, gy)) * 180 / Math.PI };
  };
  // décalage d'altitude (m) d'un versant : D = 8 valeurs, de N à NO ; nul sous 5° de pente, plein au-delà de 15°
  K.shift = (D, az, pente) => {
    if (!D || !(pente > 5)) return 0;
    const t = ((az % 360) + 360) % 360 / 45, i = Math.floor(t) % 8, j = (i + 1) % 8, f = t - Math.floor(t);
    const v = D[i] * (1 - f) + D[j] * f, w = Math.min(1, (pente - 5) / 10);
    return v * w * w * (3 - 2 * w);
  };
  // altitude équivalente de chaque pixel, exposition comprise ; EX[d] : les 8 décalages du département d (1 à 6)
  K.expoH = (T, EX) => {
    if (T.He) return T.He;
    const n = TS * TS, He = new Float32Array(n), px = K.mpp(T.z, T.y);
    for (let i = 0; i < n; i++) { const d = T.D[i]; He[i] = T.H[i]; if (d >= 1 && d <= 6) { const g = K.slopeAt(T, i, px); He[i] += K.shift(EX[d], g.az, g.pente); } }
    return (T.He = He);
  };
  K.decode = (z, x, y, t, d) => {
    const n = TS * TS, H = new Float32Array(n), D = new Uint8Array(n);
    for (let i = 0, j = 0; i < n; i++, j += 4) { H[i] = t[j] * 256 + t[j + 1] + t[j + 2] / 256 - 32768; D[i] = d ? d[j] : 0; }
    return { z, x, y, H, D };
  };
  // indices d'une tuile de zoom quelconque, lus dans la tuile décodée T (altitude interpolée au-delà du zoom 11)
  K.index = (T, z, x, y, Hs) => {
    const out = new Uint16Array(TS * TS), D = T.D, dz = z - T.z, code = K.code;
    if (!dz) { for (let i = 0; i < out.length; i++) out[i] = code(D[i], Hs[i]); return out; }
    const n = 1 << dz, s = 1 / n, ox = (x - (T.x << dz)) * TS / n, oy = (y - (T.y << dz)) * TS / n, L = TS - 1;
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
  };
  const LINE = (255 << 24) | (255 << 16) | (255 << 8) | 255, HALO = (150 << 24) | (34 << 16) | (22 << 8) | 12, REFL = (255 << 24) | (255 << 16) | (196 << 8) | 110;
  // seuil perdu : rayures corail (la couleur de la perte dans tout le site), la valeur reste lisible entre les rayures
  const CORAIL = (235 << 24) | (74 << 16) | (112 << 8) | 255, BLANC = (235 << 24) | (255 << 16) | (252 << 8) | 248, OMBRE = (110 << 24) | (26 << 16) | (18 << 8) | 12;
  // peint une tuile : couleur de la tranche, rayures du seuil perdu, isolignes. Vue d'ensemble (z <= 9) : traits
  // d'un pixel sans liseré, et pas de ligne de référence quand les rayures en montrent déjà le bord.
  K.paint = (u, idx, P, z) => {
    const lut = P.lut, ab = P.above, N = TS, loin = z <= 9, RAYE = P.clair ? BLANC : CORAIL; // sur une carte d'écart, déjà orangée, les rayures passent en blanc
    for (let i = 0; i < idx.length; i++) u[i] = lut[idx[i]];
    if (P.lost) { const lo = P.lost; for (let yy = 0; yy < N; yy++) for (let xx = 0, i = yy * N; xx < N; xx++, i++) { const k = idx[i]; if (lo[k] === 2 && ab[k] === 1) { const m = (xx + yy) % 8; if (loin ? m < 4 : m < 2) u[i] = RAYE; else if (!loin && m === 2) u[i] = OMBRE; } } }
    if (!P.iso) return;
    const edges = t => { const L = new Uint8Array(N * N);
      for (let yy = 0; yy < N - 1; yy++) for (let xx = 0, i = yy * N; xx < N - 1; xx++, i++) {
        const a = t[idx[i]]; if (!a) continue;
        const r = t[idx[i + 1]], dn = t[idx[i + N]];
        if (r && r !== a) { L[i] = 1; if (!loin) L[i + 1] = 1; }
        if (dn && dn !== a) { L[i] = 1; if (!loin) L[i + N] = 1; }
      } return L; };
    const L = edges(ab), R = P.ref && !(loin && P.lost) ? edges(P.ref) : null;
    for (let yy = 1; yy < N - 1; yy++) for (let xx = 1, i = yy * N + 1; xx < N - 1; xx++, i++) {
      if (L[i]) { u[i] = LINE; continue; }
      if (R && R[i]) { u[i] = REFL; continue; }
      if (loin) continue;
      if (L[i - 1] | L[i + 1] | L[i - N] | L[i + N] | (R ? R[i - 1] | R[i + 1] | R[i - N] | R[i + N] : 0)) u[i] = HALO;
    }
  };
  return K;
})();
