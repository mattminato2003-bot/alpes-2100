/* Alpes 2100 v5 : compréhension des questions en français, sans intelligence artificielle.
   Transforme une phrase libre en requête structurée pour le moteur (js/engine.js) : intention, lieu(x), altitude,
   période, scénario, variable, seuil. Les questions de suite (« et en 2050 ? », « et pour la Savoie ? ») reprennent
   ce qui manque dans la requête précédente. Si une couche de langage (assistant.js) est branchée, elle produit la même
   requête structurée, validée ici par P.check avant tout calcul. */
window.P = (function () {
  const A = window.A, P = {};
  const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[’`']/g, ' ').replace(/[-_–]/g, ' ').replace(/rcp ?(\d) ?[.,]? ?(\d)/g, 'rcp$1$2').replace(/\s+/g, ' ').trim();
  P.norm = norm;
  let LEX = null;
  function lexicon() {
    if (LEX) return LEX;
    const L = [];
    const add = (keys, val, w = 1) => keys.forEach(k => L.push({ k: ' ' + norm(k) + ' ', val, w, len: norm(k).length }));
    // départements (les noms longs d'abord : « haute savoie » avant « savoie »)
    add(['haute savoie', 'hte savoie', '74'], { type: 'dep', code: '74' });
    add(['savoie', '73'], { type: 'dep', code: '73' });
    add(['isere', '38'], { type: 'dep', code: '38' });
    add(['hautes alpes', '05'], { type: 'dep', code: '05' });
    add(['alpes de haute provence', 'alpes haute provence', 'haute provence', 'ahp', '04'], { type: 'dep', code: '04' });
    add(['alpes maritimes', 'alpes mar', '06'], { type: 'dep', code: '06' });
    // régions
    add(['alpes du nord', 'alpes nord', 'nord des alpes'], { type: 'region', g: 'Nord' });
    add(['alpes du sud', 'alpes sud', 'sud des alpes', 'alpes du sud'], { type: 'region', g: 'Sud' });
    add(['alpes francaises', 'les alpes', 'massif alpin', 'arc alpin'], { type: 'all' }, .5);
    // massifs et vallées (département principal)
    [['vercors', '38'], ['chartreuse', '38'], ['belledonne', '38'], ['oisans', '38'], ['trieves', '38'], ['vanoise', '73'], ['tarentaise', '73'], ['maurienne', '73'], ['beaufortain', '73'], ['bauges', '73'],
      ['aravis', '74'], ['chablais', '74'], ['mont blanc', '74'], ['ecrins', '05'], ['queyras', '05'], ['devoluy', '05'], ['champsaur', '05'], ['brianconnais', '05'], ['ubaye', '04'], ['verdon', '04'], ['mercantour', '06'], ['vesubie', '06'], ['tinee', '06']]
      .forEach(([n, c]) => add([n], { type: 'dep', code: c, via: n }, .8));
    // stations (noms et formes courtes)
    A.G.stations.features.forEach(f => { const n = f.properties.nom, k = [n]; const short = norm(n).replace(/^(les|la|le|l') ?/, '').replace(/ (mont blanc|montjoie|la vanoise|sur arc|la foux|merlette)$/, ''); if (short.length > 3) k.push(short);
      if (/alpe d.huez/i.test(n)) k.push('alpe d huez', 'alpe dhuez', 'huez'); if (/2 alpes/.test(n)) k.push('deux alpes', 'les deux alpes'); if (/Isola/.test(n)) k.push('isola'); if (/Val d'Is/.test(n)) k.push('val disere', 'val d isere'); if (/Saint/.test(n)) k.push(norm(n).replace('saint', 'st'));
      add(k, { type: 'station', nom: n }, 1.2); });
    // villes (département de la commune)
    A.G.villes.features.forEach(f => add([f.properties.nom], { type: 'dep', code: f.properties.dep, ville: f.properties.nom, alt: f.properties.alt_mnt }, .9));
    L.sort((a, b) => b.len - a.len);
    return (LEX = L);
  }
  const OUT = ['pyrenees', 'jura', 'vosges', 'massif central', 'corse', 'suisse', 'italie', 'autriche', 'allemagne', 'slovenie', 'canada', 'norvege', 'himalaya', 'rocheuses', 'drome', 'var ', 'vaucluse', 'ain '];
  const TERMS = [['rcp45', 'rcp45'], ['rcp85', 'rcp85'], ['4 5', 'rcp45'], ['8 5', 'rcp85'], ['rcp', 'rcp'], ['scenario', 'rcp'], ['reanalyse', 'reanalyse'], ['uerra', 'reanalyse'], ['projection', 'projection'], ['ensemble', 'ensemble'], ['q10', 'dispersion'], ['q90', 'dispersion'], ['dispersion', 'dispersion'], ['incertitude', 'dispersion'], ['fourchette', 'dispersion'], ['reference', 'reference'], ['1986 2005', 'reference'], ['tranche', 'tranche'], ['30 cm', 'jours30'], ['jours de neige', 'jours30'], ['mm', 'neigemm'], ['equivalent en eau', 'neigemm'], ['kg m', 'neigemm'], ['100 jours', 'seuil100'], ['crocus', 'crocus'], ['nuts', 'nuts3'], ['moyenne de 20 ans', 'climatologie'], ['2050 c est', 'climatologie']];

  /* ---------- exposition des versants (orientation nord / sud d'une pente, à ne pas confondre avec Alpes du Nord / du Sud) ---------- */
  const EXPO_W = [' versant', ' ubac', ' adret', ' exposition', ' expose au nord', ' expose au sud', ' expose nord', ' expose sud', ' orientation', ' oriente', ' face nord', ' face sud', ' pente nord', ' pente sud', ' pentes nord', ' pentes sud', ' a l ombre', ' ombrage', ' ensoleille', ' au soleil', ' sentinel'];
  const isExpo = t => EXPO_W.some(w => t.includes(w));
  P.isExpo = text => isExpo(' ' + norm(text).replace(/[?!.,;:()«»"]/g, ' ').replace(/\s+/g, ' ') + ' ');

  /* ---------- analyse ---------- */
  P.parse = (text, prev) => {
    const raw = String(text || ''), t = ' ' + norm(raw).replace(/[?!.,;:()«»"]/g, ' ').replace(/\s+/g, ' ') + ' ';
    const q = { intent: null, notes: [] }, has = (...ws) => ws.some(w => t.includes(w));
    // lieux (sans recouvrement : une fois un nom reconnu, son texte est masqué)
    let rest = t; const places = [];
    for (const e of lexicon()) { const i = rest.indexOf(e.k); if (i >= 0 && e.val.type !== 'all') { places.push({ ...e.val, at: i }); rest = rest.slice(0, i) + ' '.repeat(e.k.length - 1) + rest.slice(i + e.k.length - 1); } }
    places.sort((a, b) => a.at - b.at);
    const uniq = []; places.forEach(p => { if (!uniq.some(u => u.type === p.type && u.code === p.code && u.nom === p.nom && u.g === p.g)) uniq.push(p); });
    // hors champ
    const out = OUT.find(w => t.includes(' ' + w));
    if (out && !uniq.length) return { intent: 'indispo', why: `Le projet ne couvre que six départements des Alpes françaises : ${out.trim()} n'en fait pas partie.` };
    if (has(' rcp26', ' 2 6 ')) q.notes.push("Le RCP2.6 (le plus proche de l'accord de Paris) n'est pas dans le jeu de données : réponse donnée avec les RCP4.5 et RCP8.5.");
    // altitude
    let ma = t.match(/ (\d) (\d{3}) ?(m|metres?) /), n = ma ? +(ma[1] + ma[2]) : null;
    if (n == null) { ma = t.match(/ (\d{3,4}) ?(m|metres?) /); if (ma) n = +ma[1]; }
    if (n == null) { ma = t.match(/ a (\d{4}) /); if (ma && (+ma[1] < 1960 || +ma[1] > 2100)) n = +ma[1]; }
    if (n != null && n >= 300 && n <= 4900) q.alt = Math.round(n / 100) * 100;
    if (!q.alt) { if (has(' basse altitude', ' en plaine', ' fond de vallee', ' basse montagne')) q.alt = 1000; else if (has(' moyenne montagne', ' moyenne altitude')) q.alt = 1500; else if (has(' haute montagne', ' haute altitude', ' glacier')) q.alt = 2500; }
    // période
    // v6 : une saison va d'août à juillet ; les fichiers la désignent par son année de début (2006 = 2006-2007).
    // « 2006-2007 » désigne cette saison ; une année seule désigne l'hiver de cette année (janvier-février), donc la saison qui l'encadre.
    const two = t.match(/ (19[6-9]\d|20[01]\d) (\d{4}) /), pair = two && +two[2] === +two[1] + 1 && +two[1] >= 1961 && +two[1] <= 2014 ? +two[1] : null;
    const years = [...t.matchAll(/ (19[4-9]\d|20\d\d|2100) (?!m |metres? )/g)].map(m => +m[1]).filter(y => pair == null || (y !== pair && y !== pair + 1));
    const since = new Set([...t.matchAll(/ (?:depuis|annees) (19\d\d|20\d\d) /g)].map(m => +m[1]));
    const fut = years.filter(y => y >= 2016), past = years.filter(y => y >= 1961 && y <= 2015 && !since.has(y));
    const per = y => y <= 2040 ? '2021-2040' : y <= 2070 ? '2041-2060' : '2081-2100';
    if (fut.length) { q.per = per(Math.max(...fut)); if (fut.some(y => y > 2060 && y < 2081)) q.notes.push('Les projections ne couvrent pas 2061-2080 : réponse pour la période la plus proche.'); if (fut.length > 1 && new Set(fut.map(per)).size > 1) q.per = null; }
    if (has(' fin du siecle', ' fin de siecle', ' horizon 2100')) q.per = '2081-2100';
    if (has(' milieu du siecle', ' milieu de siecle')) q.per = '2041-2060';
    if (has(' prochaines annees', ' bientot', ' proche avenir', ' futur proche', ' prochaine decennie')) q.per = '2021-2040';
    if (!fut.length && pair != null) q.year = pair;
    else if (past.length && !fut.length) {
      if (past.length === 1) { const y = past[0]; q.year = y >= 1962 ? y - 1 : y; q.notes.push(y >= 1962 ? `L'hiver ${y} appartient à la saison ${y - 1}-${y} (août ${y - 1} à juillet ${y}).` : 'Première saison disponible : 1961-1962.'); }
      else q.year = null;
    }
    if (has(' aujourd hui', ' actuel', ' maintenant', ' de nos jours', ' en ce moment')) q.notes.push("Le jeu ne contient pas le climat actuel : le passé s'arrête en 2014, et la référence des simulations est 1986-2005.");
    // scénario
    if (has(' rcp85', ' 8 5 ', ' pessimiste', ' fortes emissions', ' forte emission', ' sans politique', ' business as usual', ' si rien ne change', ' laisser faire', ' le pire')) q.scn = 'RCP8.5';
    if (has(' rcp45', ' 4 5 ', ' modere', ' optimiste', ' intermediaire', ' si on reduit', ' reduction des emissions')) q.scn = q.scn ? 'both' : 'RCP4.5';
    if (has(' deux scenarios', ' les scenarios', ' scenarios', ' selon le scenario', ' difference entre')) q.scn = q.scn || 'both';
    // variable
    if (has(' temperature', ' rechauff', ' degre', ' chaud', ' doux', ' froid', ' °c', ' thermique')) q.var = 'temp';
    if (has(' chute de neige', ' chutes de neige', ' neige tombee', ' tombe ', ' precipitation', ' cumul', ' equivalent en eau', ' mm ', ' quantite de neige', ' combien de neige', ' neige fraiche', ' neigera')) q.var = 'neige';
    if (has(' jours de neige', ' enneigement', ' neige au sol', ' manteau', ' 30 cm', ' jours ', ' duree', ' saison de ski', ' skiable')) q.var = q.var === 'neige' && !has(' jours') ? 'neige' : (q.var && has(' et ') ? q.var : 'jours');
    const ms = t.match(/ (30|60|90|100|120) jours/); if (ms) q.seuil = +ms[1];
    // intention
    const st = uniq.filter(p => p.type === 'station'), expo = isExpo(t);
    if (has(" c est quoi", " qu est ce qu", " que signifie", " que veut dire", " definition", " ca veut dire", " explique moi ce", " explique ce qu") && !has(' change', ' perd', ' combien')) { const term = TERMS.find(([k]) => t.includes(' ' + k)); if (term) return { intent: 'definition', terme: term[1] }; }
    if (has(' source', ' viennent', ' provien', ' d ou viennent', ' d ou vient', ' fiable', ' methode', ' comment sont calcul', ' comment calcul', ' ia ', ' intelligence artificielle', ' invente')) q.intent = 'methode';
    else if (has(' bonjour', ' salut', ' aide', ' que peux tu', ' que sais tu', ' quoi demander') && t.length < 40) q.intent = 'aide';
    else if (expo) q.intent = 'exposition';
    else if (has(' lien', ' correl', ' relation', ' par degre', ' chaque degre', ' influence', ' depend')) q.intent = 'relation';
    else if (uniq.length >= 2 && has(' compar', ' versus', ' vs ', ' ou ', ' et ', ' entre ', ' par rapport')) q.intent = 'comparer';
    else if (st.length) q.intent = 'station';
    else if ((has(' nord') && has(' sud')) || has(' nord sud', ' nord ou le sud', ' nord que', ' sud que')) q.intent = 'nordsud';
    else if (has(' quel departement', ' quels departements', ' le plus touche', ' les plus touches', ' plus menace', ' classement', ' le plus expose', ' plus affecte', ' le moins', ' le plus')) q.intent = 'classement';
    else if (has(' altitude') && has(' resist', ' seuil', ' limite', ' garder', ' monter', ' remonte', ' faudra', ' faut il', ' a partir de', ' au dessus', ' 100 jours', ' ou trouver', ' fiable')) q.intent = 'altitude';
    else if (has(' limite de la neige', ' limite des neiges', ' seuil de 100', ' altitude des 100', ' ligne des 100', ' remontee')) q.intent = 'altitude';
    else if (has(' scenarios', ' emissions', ' limiter', ' politique climatique', ' accord de paris', ' entre les scenarios', ' deux scenarios') || (has(' rcp45') && has(' rcp85'))) q.intent = 'scenarios';
    else if (q.var === 'temp' && !q.alt && !uniq.length) q.intent = 'temperature';
    else if (q.var === 'temp' && has(' rechauff', ' combien de degre', ' de combien')) q.intent = 'temperature';
    else if (q.year || has(' deja perdu', ' deja ', ' depuis 1961', ' depuis les annees', ' observe', ' passe ', ' dans le passe', ' historique', ' tendance', ' a evolue', ' evolution depuis', ' ces dernieres decennies', ' autrefois', ' avant ')) q.intent = 'passe';
    else if (uniq.length || q.per || q.scn || q.alt || q.var) q.intent = 'futur';
    // lieu
    if (q.intent === 'comparer') q.places = uniq.map(({ at, via, ville, ...p }) => p);
    else if (uniq.length) { const p0 = st[0] || uniq[0]; const { at, via, ville, alt, ...p } = p0; q.place = p; if (p0.ville) q.notes.push(`${p0.ville} : valeur de son département (${A.byCode[p0.code].nom}), à l'altitude choisie.`); if (p0.via) q.notes.push(`Le massif est lu à travers son département principal (${A.byCode[p0.code].nom}) : le jeu ne distingue pas les massifs.`); }
    else if (q.intent === 'exposition') { /* « versant nord » ne désigne pas les Alpes du Nord */ }
    else if (has(' nord ') && !has(' sud')) q.place = { type: 'region', g: 'Nord' };
    else if (has(' sud ') && !has(' nord')) q.place = { type: 'region', g: 'Sud' };
    if (q.intent === 'altitude' && q.var && q.var !== 'jours') q.var = 'jours';
    // suite d'une conversation : on complète par la requête précédente
    const follow = /^ (et|mais|alors|puis|ou|meme chose|pareil) /.test(t) || (t.length < 40 && /^ (en|pour|avec|a|au|dans|sous) /.test(t)) || (!q.intent && t.length < 30);
    if (prev && follow) {
      const keepIntent = !q.intent || q.intent === 'futur' || (q.intent === 'scenarios' && !has(' limiter', ' emissions'));
      if (keepIntent && prev.intent && !['definition', 'methode', 'aide', 'indispo'].includes(prev.intent)) q.intent = q.place && q.place.type === 'station' ? 'station' : (q.place && (prev.intent === 'station' || (['classement', 'nordsud'].includes(prev.intent) && q.place.type !== 'region' && q.place.type !== 'all')) ? 'futur' : prev.intent);
      ['var', 'alt', 'per', 'scn', 'seuil'].forEach(k => { if (q[k] == null && prev[k] != null && !(k === 'alt' && q.place && q.place.type === 'station')) q[k] = prev[k]; });
      if (!q.place && !q.places && prev.place) q.place = prev.place;
    }
    if (!q.intent) q.intent = q.notes.length ? 'futur' : 'aide';
    return P.check(q);
  };

  /* ---------- validation (aussi pour la requête produite par une couche de langage) ---------- */
  const INT = ['passe', 'futur', 'classement', 'altitude', 'nordsud', 'exposition', 'temperature', 'scenarios', 'station', 'comparer', 'relation', 'definition', 'methode', 'indispo', 'aide'];
  const okPlace = p => p && (p.type === 'all' || (p.type === 'region' && ['Nord', 'Sud', 'Alpes'].includes(p.g)) || (p.type === 'dep' && A.byCode[p.code]) || (p.type === 'station' && A.G.stations.features.some(f => f.properties.nom === p.nom)));
  P.check = q => {
    const o = { intent: INT.includes(q.intent) ? q.intent : 'aide', notes: Array.isArray(q.notes) ? q.notes.slice(0, 4).map(String) : [] };
    if (['jours', 'neige', 'temp'].includes(q.var)) o.var = q.var;
    if (E.PER.includes(q.per)) o.per = q.per;
    if (['RCP4.5', 'RCP8.5', 'both'].includes(q.scn)) o.scn = q.scn;
    if (Number.isFinite(+q.alt) && q.alt) o.alt = Math.max(600, Math.min(3100, Math.round(+q.alt / 100) * 100)), (+q.alt < 600 || +q.alt > 3100) && o.notes.push(`Les données vont de 600 à 3 100 m : altitude ramenée à ${A.nf(o.alt)} m.`);
    if ([30, 60, 90, 100, 120].includes(+q.seuil)) o.seuil = +q.seuil;
    if (Number.isFinite(+q.year) && +q.year >= 1961 && +q.year <= 2014) o.year = +q.year;
    if (okPlace(q.place)) o.place = q.place;
    if (Array.isArray(q.places)) { o.places = q.places.filter(okPlace).slice(0, 3); if (o.places.length < 2) { if (o.places[0] && !o.place) o.place = o.places[0]; delete o.places; if (o.intent === 'comparer') o.intent = 'futur'; } }
    if (o.intent === 'station' && (!o.place || o.place.type !== 'station')) o.intent = o.place ? 'futur' : 'station';
    if (o.intent === 'definition') o.terme = A.GL[q.terme] ? q.terme : null;
    if (o.intent === 'indispo') o.why = String(q.why || '').slice(0, 300);
    if (o.intent === 'station' && !o.place) o.ask = 'station';
    return o;
  };
  return P;
})();
