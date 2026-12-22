/* Alpes 2100, carte d'hiver : l'interface EST celle de la v6. La page, les feuilles de style et la liste des scripts sont lues
   dans ../v6/ au chargement : toute amélioration de la v6 arrive ici sans rien recopier. Seule la 3D change (rendu.js, carte.js). */
const V6 = new URL('../v6/', document.baseURI).href, att = document.getElementById('attente');
const texte = async u => { const r = await fetch(u, { cache: 'no-cache' }); if (!r.ok) throw new Error(u + ' : ' + r.status); return r.text(); };
const attendre = el => new Promise((res, rej) => { el.onload = res; el.onerror = () => rej(new Error(el.src || el.href)); });
try {
  const [page, boot, ml] = await Promise.all([texte(V6 + 'index.html'), texte(V6 + 'js/boot.mjs'), import('../../v4/lib/maplibre-gl.mjs')]);
  window.maplibregl = ml;
  const doc = new DOMParser().parseFromString(page, 'text/html'), styles = [];
  for (const l of doc.querySelectorAll('link[rel="stylesheet"]')) {
    const e = document.createElement('link'); e.rel = 'stylesheet'; e.href = new URL(l.getAttribute('href'), V6).href; if (l.media) e.media = l.media;
    if (e.href.startsWith(location.origin)) styles.push(attendre(e)); document.head.append(e);
  }
  await Promise.all(styles);
  document.querySelector('head style').remove(); att.remove();
  document.body.prepend(document.importNode(doc.getElementById('app'), true));
  const noms = boot.match(/\[\s*('config'[^\]]*)\]/)[1].match(/[\w-]+/g), v = (boot.match(/\?v=([\w.]+)/) || [])[1] || '';
  const L = noms.map(n => `${V6}js/${n}.js?v=${v}`); L.splice(noms.indexOf('maps') + 1, 0, 'js/rendu.js?v=2', 'js/carte.js?v=2');
  await Promise.all(L.map(s => { const e = document.createElement('script'); e.async = false; e.src = s; const p = attendre(e); document.body.append(e); return p; }));
} catch (e) { const m = document.getElementById('bootMsg') || att; if (m) m.textContent = 'La carte n\'a pas pu être chargée : ' + e.message; throw e; }
