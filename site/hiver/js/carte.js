/* Alpes 2100, carte d'hiver : pose la nouvelle 3D dans la carte de la v6 (../v6/js/maps.js), sans toucher à l'interface.
   Seule l'image du terrain change : la neige du paysage suit la période, le scénario, la statistique et le seuil choisis. */
(function () {
  const M = window.M, A = window.A, HV = window.HIVER, S0 = A.S, View = M.View, init = M.init, etats = new Map();
  M.CREDITS = 'Neige et paysage : Copernicus Sentinel-2 L2A (ESA), 14 février 2019 et 26 septembre 2023, détail fin reconstruit avec les orthophotos IGN (Etalab 2.0) et © swisstopo · ' + M.CREDITS.replace(/ · Image : .*? · Climat/, ' · Climat');
  M.init = async () => {
    await Promise.all([init(), HV.init()]);
    // légende d'origine, avec une ligne qui dit ce que montre la neige du paysage
    const U = window.U, legende = U.legend;
    U.legend = () => { legende(); if (S0.layers.img === false) return; const e = document.getElementById('legend'), n = document.createElement('p'); n.className = 'lq';
      n.innerHTML = `Neige du paysage : au moins ${S0.seuil} jours par an${S0.layers.data ? '' : '. Pour les couleurs : Couches, « Données climatiques drapées »'}.`; e.prepend(n); };
  };

  /* durée d'enneigement par altitude, lissée et croissante (les tranches de 100 m sont bruitées), prolongée hors des tranches connues */
  function profil(code, s) {
    const alts = A.byCode[code].alts, P = [], out = new Float32Array(64);
    alts.forEach((a, i) => { const v = A.raw(code, 'jours', s.ti, i, s.scn, s.stat || 'moy', s.lisse); if (v != null) P.push([a / 100, v]); });
    if (!P.length) return out;
    const Q = []; for (const [a, v] of P) { Q.push({ v, n: 1, a: [a] }); while (Q.length > 1 && Q[Q.length - 2].v > Q[Q.length - 1].v) { const q = Q.pop(), p = Q[Q.length - 1]; p.v = (p.v * p.n + q.v * q.n) / (p.n + q.n); p.n += q.n; p.a.push(...q.a); } }
    const V = Q.flatMap(q => q.a.map(a => [a, q.v])), n = V.length, l = V.map(([a], i) => { const t = V.slice(Math.max(0, i - 1), i + 2); return [a, t.reduce((x, y) => x + y[1], 0) / t.length]; });
    const pente = Math.max(3, (l[n - 1][1] - l[Math.max(0, n - 7)][1]) / Math.min(6, n - 1)); // au-dessus de la dernière tranche : même progression
    for (let b = 0; b < 64; b++) out[b] = b <= l[0][0] ? Math.max(0, l[0][1] * (1 - (l[0][0] - b) / 6)) : b >= l[n - 1][0] ? Math.min(365, l[n - 1][1] + pente * (b - l[n - 1][0])) : l[b - l[0][0]][1];
    return out;
  }
  function etat(st) {
    const s = st.diff ? { ...st, ...st.diff[1] } : st, seuil = st.seuil || 100, cle = [s.ti, A.isFut(s.ti) ? s.scn : '', A.isModel(s.ti) ? s.stat || 'moy' : '', A.isSeason(s.ti) && s.lisse ? 1 : 0, seuil].join('_');
    if (!etats.has(cle)) { const J = new Float32Array(6 * 64); A.DEPS.forEach(d => J.set(profil(d.code, s), (d.idx - 1) * 64)); etats.set(cle, { cle, jours: J, seuil }); }
    return cle;
  }
  M.neigeA = (code, alt, st = S0) => { const E = etats.get(etat(st)); return E.jours[(A.byCode[code].idx - 1) * 64 + Math.round(alt / 100)]; };

  /* à l'ouverture, le paysage lui-même montre la donnée : on part de la neige de 1986-2005 et les couleurs restent à portée
     (Couches, « Données climatiques drapées »). Elles reviennent seules quand le paysage ne peut pas montrer ce qui est demandé. */
  S0.ti = 54; S0.layers.data = false;
  let auto = false; // couleurs allumées par la page (et non par la personne) : elles s'éteignent dès que le paysage suffit
  const neige = q => q.var === 'jours' && q.rep === 'abs';
  A.on((p, src) => {
    if (src === 'hiver') return;
    if ('layers' in p && src === 'ui') { auto = false; return; }
    const c = S0.mode === 'comparer' && S0.cmp, faut = S0.mode === 'recit' || (c ? c.vue === 'diff' || !neige(c.A) || !neige(c.B) : !neige(S0)); // le récit commente les couleurs
    if (faut === S0.layers.data || (!faut && !auto)) return;
    auto = faut; setTimeout(() => { S0.layers.data = faut; A.set({ layers: S0.layers }, 'hiver'); }, 0);
  });

  let pose = false;
  function protocole() {
    if (pose) return; pose = true;
    maplibregl.addProtocol('hiver', async p => {
      const [, cle, z, x, y] = p.url.match(/^hiver:\/\/([^/]+)\/(\d+)\/(\d+)\/(\d+)/), b = await HV.tuile(etats.get(cle), +z, +x, +y);
      return { data: b || await createImageBitmap(new ImageData(1, 1)) };
    });
  }
  const compose = M.compose;
  M.compose = (st, view) => { const v = compose(st, view); view.setHiver && view.setHiver(etat(st)); return v; };

  M.View = function (host, opts = {}) {
    protocole(); View.call(this, host, opts);
    const v = this, map = v.map, FONDS = ['img', 'img-hi', 'ign', 'ch', 'hs']; let voulu = etat(S0), pret = false, affiche = null;
    // finesse d'une tuile selon sa distance réelle : premier plan net, lointain léger
    const finesse = (c, d2, dz, dc) => c + (innerWidth < 760 ? -.4 : .1) + Math.min(3, Math.log2(dc / Math.max(1e-9, Math.hypot(d2, dz * .6))));
    map.once('style.load', () => {
      affiche = voulu;
      map.addSource('hiver', { type: 'raster', tiles: [`hiver://${voulu}/{z}/{x}/{y}`], tileSize: 512, minzoom: 7, maxzoom: 17, bounds: [1.5, 41.5, 13.5, 48.5] });
      map.addLayer({ id: 'hiver', type: 'raster', source: 'hiver', paint: { 'raster-fade-duration': 180, 'raster-resampling': 'linear' } }, 'clim0');
      FONDS.forEach(id => map.getLayer(id) && map.setLayoutProperty(id, 'visibility', 'none'));
      map.setPaintProperty('bg', 'background-color', '#aebccb');
      for (const id of ['hiver', 'dem']) { const s = map.getSource(id); if (s) s.calculateTileZoom = finesse; }
      map.setSky({ 'sky-color': '#3c74b4', 'horizon-color': '#d3e0ec', 'fog-color': '#c5d5e6', 'sky-horizon-blend': .7, 'horizon-fog-blend': .6, 'fog-ground-blend': ['interpolate', ['linear'], ['zoom'], 6, .5, 9, .72, 12, .84, 15, .92], 'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 5, 1, 9, .5, 12, .1] });
      pret = true; if (voulu !== affiche) v.setHiver(voulu);
    });
    v.setHiver = cle => {
      voulu = cle; if (!pret || cle === affiche) return; affiche = cle;
      const s = map.getSource('hiver'); s.setTiles([`hiver://${cle}/{z}/{x}/{y}`]);
    };
    const overlay = v.overlay;
    v.overlay = st => {
      overlay(st); if (!v.loaded || !map.getLayer('hiver')) return;
      FONDS.forEach(id => map.getLayer(id) && map.setLayoutProperty(id, 'visibility', 'none'));
      map.setLayoutProperty('hiver', 'visibility', st.layers.img !== false ? 'visible' : 'none');
      const k = st.layers.data && st.layers.attenue !== false ? Math.max(0, Math.min(1, (st.op ?? .72) / .72)) : 0;
      map.setPaintProperty('hiver', 'raster-saturation', -.45 * k); map.setPaintProperty('hiver', 'raster-brightness-max', 1 - .12 * k);
    };
  };
})();
