/* Alpes 2100 v6.5 : MapLibre GL JS 6 et les scripts de l'atlas sont téléchargés en même temps, puis exécutés dans l'ordre
   (en v6.4, chaque script attendait la fin du précédent). */
const msg = document.getElementById('bootMsg');
for (const s of ['config', 'clim', 'core', 'charts', 'maps', 'ui', 'engine', 'parser', 'assistant', 'story', 'labo', 'donnees', 'main']) {
  const l = document.createElement('link'); l.rel = 'preload'; l.as = 'script'; l.href = 'js/' + s + '.js?v=6.5'; document.head.appendChild(l);
}
try {
  window.maplibregl = await import('../../v4/lib/maplibre-gl.mjs');
} catch (e) { if (msg) msg.textContent = 'La bibliothèque cartographique n\'a pas pu être chargée (navigateur trop ancien ?) : ' + e.message; throw e; }
await Promise.all(['config', 'clim', 'core', 'charts', 'maps', 'ui', 'engine', 'parser', 'assistant', 'story', 'labo', 'donnees', 'main'].map(s => new Promise((res, rej) => {
  const el = document.createElement('script'); el.async = false; el.src = 'js/' + s + '.js?v=6.5'; el.onload = res; el.onerror = () => rej(new Error(s)); document.body.appendChild(el);
})));
