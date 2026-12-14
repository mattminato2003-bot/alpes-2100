/* Alpes 2100 v6 : chargement de MapLibre GL JS 6 (module ES, WebGL 2), exposé sous window.maplibregl pour les scripts
   de l'atlas, puis chargement de ces scripts dans l'ordre. */
const msg = document.getElementById('bootMsg');
try {
  const ml = await import('../../v4/lib/maplibre-gl.mjs');
  window.maplibregl = ml;
} catch (e) { if (msg) msg.textContent = 'La bibliothèque cartographique n\'a pas pu être chargée (navigateur trop ancien ?) : ' + e.message; throw e; }
for (const s of ['config', 'core', 'charts', 'maps', 'ui', 'engine', 'parser', 'assistant', 'story', 'labo', 'donnees', 'main']) {
  await new Promise((res, rej) => { const el = document.createElement('script'); el.src = 'js/' + s + '.js?v=6.4'; el.onload = res; el.onerror = () => rej(new Error(s)); document.body.appendChild(el); });
}
