/* Alpes 2100 v6 : assistant (panneau ouvert depuis toutes les pages).
   Étage 1 (toujours actif, gratuit, sans serveur) : js/parser.js comprend la question, js/engine.js calcule la réponse.
   Étage 2 (facultatif) : si A.CFG.assistant est renseigné (adresse d'un relais Cloudflare Worker, voir le dossier assistant/ du dépôt),
   un modèle de langage interprète les questions libres en requête structurée, puis reformule la réponse. Il ne fournit
   jamais un chiffre : sa requête est validée par P.check, et sa rédaction est rejetée si elle contient un nombre absent
   du calcul. En cas d'échec, de délai ou de quota atteint, l'étage 1 répond seul. */
window.Q = (function () {
  const A = window.A, C = window.C, Q = {}, $ = id => document.getElementById(id), esc = A.esc, nf = A.nf;
  let prev = null, busy = false, n = 0;
  const hist = []; // échanges récents, pour la couche de langage

  /* ---------- graphiques des réponses ---------- */
  const COL = { ref: '#9fb3c4', 'RCP4.5': '#e8c26a', 'RCP8.5': '#ff9f5a' };
  function chart(el, sp) {
    if (!sp) return;
    const HK = E.HK, expert = A.S.expert;
    if (sp.kind === 'profile' || sp.kind === 'profileSeuil') {
      const P = sp.P, v = sp.kind === 'profileSeuil' ? 'jours' : sp.v, alts = E.alts(P), get = (k, st = 'moy') => alts.map(a => E.pv(P, v, k, a, st));
      const series = [{ n: '1986-2005', v: get(HK), c: COL.ref, dash: 1 }, ...sp.scns.map(s => { const k = E.k(s, sp.per); return { n: `${s} ${sp.per}`, v: get(k), c: COL[s], w: 2.4, band: expert && P.type === 'dep' ? [get(k, 'q10'), get(k, 'q90')] : null }; })];
      C.profile(el, { alts, series, d: v === 'temp' ? 1 : 0, unit: A.VARS[v].unite, zero: v !== 'temp', vline: v === 'jours' ? (sp.T || 100) : v === 'temp' ? 0 : null, vlab: v === 'jours' ? (sp.T || 100) + ' j' : '0 °C', anim: true });
      return `Altitude en ordonnée. Pointillés : 1986-2005 ; jaune : émissions modérées ; orange : fortes émissions${expert && P.type === 'dep' ? ' ; bande : dispersion Q10-Q90' : ''}.`;
    }
    if (sp.kind === 'passe') {
      const i = A.ai(sp.code, sp.alt), ys = A.C.passe[sp.code][sp.v][i], roll = ys.map((_, j) => j < 9 ? null : ys.slice(j - 9, j + 1).reduce((s, x) => s + x, 0) / 10);
      C.series(el, { x: A.YEARS, series: [{ n: 'Saison', v: ys, c: 'var(--mute)', w: 1.1 }, { n: 'Moyenne sur 10 saisons', v: roll, c: 'var(--acc)', w: 2.4 }], unit: A.VARS[sp.v].unite, zero: sp.v !== 'temp', d: A.VARS[sp.v].d, anim: true, xfmt: y => `Saison ${A.saison(y)}` });
      return 'Trait fin : chaque saison ; trait épais : moyenne des 10 dernières saisons. Passé reconstitué (réanalyse UERRA).';
    }
    if (sp.kind === 'barsPasse') { C.bars(el, { rows: sp.rows.map(r => ({ n: r.nom, v: [E.R.j(r.b - r.a)] })), c: ['#ff9f5a'], ml: 150, u: ' j', tipf: k => `<b>${esc(sp.rows[k].nom)}</b><br>${nf(sp.rows[k].a)} → ${nf(sp.rows[k].b)} jours` }); return 'Écart entre les moyennes 1961-1991 et 1985-2015, en jours.'; }
    if (sp.kind === 'barsDeps') { C.bars(el, { rows: sp.rows, c: [COL.ref, COL[sp.s]], ml: 160, u: sp.v === 'temp' ? ' °C' : sp.v === 'jours' ? ' j' : ' mm', d: sp.v === 'temp' ? 1 : 0, tipf: (r, j) => `<b>${esc(sp.rows[r].n)}</b><br>${j ? sp.per + ', ' + sp.s : '1986-2005'} : ${nf(sp.rows[r].v[j], sp.v === 'temp' ? 1 : 0)}` }); return `Moyenne de chaque département sur toutes ses altitudes. Gris : 1986-2005 ; orange : ${sp.per}, ${A.SCN[sp.s]}.`; }
    if (sp.kind === 'nordsud') { const Rg = A.I.regional, alts = Rg.alts; C.profile(el, { alts, series: [{ n: 'Nord 1986-2005', v: Rg.Nord[HK][sp.v], c: '#7cc4ff', dash: 1 }, { n: 'Nord ' + sp.per, v: Rg.Nord[sp.k][sp.v], c: '#7cc4ff', w: 2.4 }, { n: 'Sud 1986-2005', v: Rg.Sud[HK][sp.v], c: '#ff9f5a', dash: 1 }, { n: 'Sud ' + sp.per, v: Rg.Sud[sp.k][sp.v], c: '#ff9f5a', w: 2.4 }], d: sp.v === 'temp' ? 1 : 0, zero: sp.v !== 'temp', unit: A.VARS[sp.v].unite, vline: sp.v === 'jours' ? 100 : null, vlab: '100 j', anim: true }); return `Bleu : Alpes du Nord ; orange : Alpes du Sud. Pointillés : 1986-2005 ; trait plein : ${sp.per}, ${A.SCN[sp.s]}.`; }
    if (sp.kind === 'expo') {
      const alts = A.byCode[sp.code].alts, prof = k => alts.map(a => E.at(sp.code, 'jours', k, a)), h0 = prof(HK), f = prof(sp.k), sh = (v, dz) => A.profShift(alts, v, dz);
      C.profile(el, { alts, series: [{ n: 'Nord 1986-2005', v: sh(h0, sp.dN), c: '#7cc4ff', dash: 1 }, { n: 'Sud 1986-2005', v: sh(h0, sp.dS), c: '#ff9f5a', dash: 1 }, { n: 'Versant moyen ' + sp.per, v: f, c: '#f2f4f7', w: 1.6 }, { n: 'Nord ' + sp.per, v: sh(f, sp.dN), c: '#7cc4ff', w: 2.4 }, { n: 'Sud ' + sp.per, v: sh(f, sp.dS), c: '#ff9f5a', w: 2.4 }], sel: sp.alt, d: 0, unit: A.VARS.jours.unite, zero: true, vline: 100, vlab: '100 j', anim: true });
      return `${A.byCode[sp.code].nom}. Bleu : versant nord ; orange : versant sud (estimations d'après Sentinel-2) ; blanc : versant moyen du jeu C3S. Pointillés : 1986-2005 ; trait plein : ${sp.per}, ${A.SCN[sp.s]}.`;
    }
    if (sp.kind === 'traj') {
      const reg = sp.regional, code = sp.code, i = A.ai(code, sp.alt), v = sp.v;
      const pv = (k, st) => reg ? (st === 'moy' ? E.pv(reg, v, k, sp.alt) : null) : A.C.futur[code][k][v][st][i];
      const groups = E.SC.map(s => ({ n: A.SCN[s], c: COL[s], pts: [{ x: 1995, k: HK, lab: '1986-2005' }, ...E.PER.map((p, q) => ({ x: [2030, 2050, 2090][q], k: E.k(s, p), lab: p }))].map(o => { const m = pv(o.k, 'moy'), lo = pv(o.k, 'q10'), hi = pv(o.k, 'q90'); return { x: o.x, lab: o.lab, v: m, lo: expert && lo != null ? lo : m, hi: expert && hi != null ? hi : m }; }) }));
      const past = reg ? [] : A.C.passe[code][v][i];
      C.traj(el, { years: reg ? [] : A.YEARS, past, roll: reg ? null : past.map((_, j) => j < 9 ? null : past.slice(j - 9, j + 1).reduce((s, x) => s + x, 0) / 10), groups, d: v === 'temp' ? 1 : 0, unit: A.VARS[v].unite, zero: v !== 'temp', anim: true });
      return `${reg ? reg.court : A.byCode[code].nom}, ${nf(sp.alt)} m. ${reg ? '' : 'Gris : passé reconstitué année par année (1961-2015). '}Points : moyennes de 20 ans des simulations (1986-2005, 2030, 2050, 2090), jaune : émissions modérées, orange : fortes émissions${expert ? ', barres : dispersion Q10-Q90' : ''}. Les points ne sont pas reliés : il n'y a pas de valeur entre deux périodes.`;
    }
    if (sp.kind === 'sens') { const s = A.I.sensibilite, ks = Object.keys(s); C.bars(el, { rows: ks.map(k => ({ n: k.split(' (')[0], v: [s[k].jours_par_degC] })), c: ['#ff9f5a'], ml: 90, d: 1, u: ' j/°C', tipf: r => `<b>${esc(ks[r])}</b><br>${nf(s[ks[r]].jours_par_degC, 1)} jours par °C (R² ${nf(s[ks[r]].r2, 2)})` }); return 'Jours de neige au sol perdus pour chaque degré de réchauffement hivernal, par classe d\'altitude.'; }
    return '';
  }

  /* ---------- application d'une réponse à la carte ---------- */
  // v6 : l'assistant est un panneau ouvert sur toutes les pages. La réponse règle la carte ; on ne quitte la page en cours
  // (Données, Méthode, Récit, Accueil) que si la personne le demande avec « Voir sur la carte ».
  Q.apply = (r, fly = true, force = false) => {
    const a = r && r.action; if (!a) return;
    const onMap = U.space && U.space() === 'carte';
    if (a.space) { U.go(a.space); return; }
    if (!onMap && !force) return;
    if (a.cmp) { A.S.cmp = U.fixCmp({ vue: 'rideau', preset: -1, split: .5, ...a.cmp, A: { lisse: false, stat: 'moy', ...a.cmp.A }, B: { lisse: false, stat: 'moy', ...a.cmp.B } }); U.go('carte'); U.compare(true); }
    else if (!onMap) U.go('carte');
    if (a.set) { if (A.S.mode === 'comparer' && !a.cmp) U.compare(false); A.set({ lisse: false, ...a.set, station: a.set.station || null }, 'question'); }
    if (fly && a.fly && U.view) { const p = M.toPx(a.fly.ll[0], a.fly.ll[1]); U.view.flyTo({ x: p[0], y: p[1], d: a.fly.d, tilt: a.fly.tilt || .74 }, 2400); }
  };

  /* ---------- rendu ---------- */
  const TAGH = t => { const g = E.TAGS[t]; return g ? (g[1] ? A.gl(g[1], g[0]) : g[0]) : ''; };
  function card(r, question, extra) {
    const id = 'qa' + (++n), q = r.q || {};
    const notes = (q.notes || []).map(x => `<p class="qn">${esc(x)}</p>`).join('');
    const lead = extra && extra.lead ? `<div class="lead">${extra.lead}</div><details class="calc"><summary>Calcul détaillé</summary>${r.html}</details>` : r.html;
    const ask = q.ask === 'station' ? stationPicker() : '';
    const html = `<article class="qa" id="${id}"><p class="qq">${esc(question)}</p><div class="qr"><h3>${esc(r.titre)}</h3>${notes}${lead}${ask}
      ${r.chart ? `<div class="fig qf" id="${id}f"><svg></svg></div><p class="src" id="${id}s"></p>` : ''}
      ${r.tags.length ? `<div class="tags">${r.tags.map(t => `<span class="tag t-${t}">${TAGH(t)}</span>`).join('')}</div>` : ''}
      <div class="qact">${r.action && (r.action.set || r.action.cmp) ? '<button class="btn sm" data-a="map">Voir sur la carte</button>' : ''}${window.D && D.cardFor(r) ? `<button class="btn sm" data-a="data" data-card="${D.cardFor(r)}">Voir le graphique commenté</button>` : ''}${r.action && r.action.anim ? '<button class="btn sm" data-a="anim">Animer la remontée</button>' : ''}<button class="btn sm" data-a="link">Copier le lien</button></div>
      <p class="src">Source : C3S, sis-tourism-snow-indicators. Calcul déterministe du projet${extra && extra.lead ? ' ; reformulation par un modèle de langage, chiffres vérifiés' : ''}.</p></div>
      ${r.suite && r.suite.length ? `<div class="sugg">${r.suite.map(s => `<button data-s="${esc(s)}">${esc(s)}</button>`).join('')}</div>` : ''}</article>`;
    const log = $('qLog'); log.insertAdjacentHTML('beforeend', html);
    const el = $(id); el._r = r; el._q = question;
    if (r.chart) requestAnimationFrame(() => { const cap = chart($(id + 'f'), r.chart); $(id + 's').textContent = cap || ''; });
    requestAnimationFrame(() => el.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    return el;
  }
  function stationPicker() {
    const by = {}; A.G.stations.features.forEach(f => (by[f.properties.dep] = by[f.properties.dep] || []).push(f.properties));
    return `<label class="stpick">Choisir une station <select data-st><option value="">…</option>${A.DEPS.map(d => `<optgroup label="${esc(d.nom)}">${(by[d.code] || []).sort((a, b) => a.nom.localeCompare(b.nom, 'fr')).map(s => `<option>${esc(s.nom)}</option>`).join('')}</optgroup>`).join('')}</select></label>`;
  }

  /* ---------- couche de langage facultative ---------- */
  async function llm(path, body, ms = 9000) {
    const url = A.CFG && A.CFG.assistant; if (!url) return null;
    const ac = new AbortController(), to = setTimeout(() => ac.abort(), ms);
    try { const r = await fetch(url.replace(/\/$/, '') + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: ac.signal }); if (!r.ok) return null; return await r.json(); } catch (e) { return null; } finally { clearTimeout(to); }
  }
  // garde-fou : tout nombre de la reformulation doit figurer dans le calcul (texte affiché ou faits)
  const nums = s => (String(s).replace(/<[^>]+>/g, ' ').replace(/(\d)[\s  ](\d{3})/g, '$1$2').match(/\d+(?:[.,]\d+)?/g) || []).map(x => x.replace(',', '.'));
  Q.guard = (text, r) => { const ok = new Set([...nums(r.html), ...nums(r.titre), ...r.faits.map(f => String(f.val).replace(',', '.')), ...nums((r.q && r.q.notes || []).join(' '))]); return nums(text).every(x => ok.has(x) || ok.has(String(+x))); };
  Q.llmOn = () => !!(A.CFG && A.CFG.assistant);

  // la requête du modèle nomme les lieux en texte : on les résout avec le lexique du site ; un lieu inconnu n'est jamais deviné
  function fromLLM(r, local, text) {
    if (local.intent === 'indispo' || local.intent === 'definition') return local;
    const o = { ...r }, names = Array.isArray(r.lieux) ? r.lieux.slice(0, 3).map(String) : [];
    delete o.lieux; delete o.place; delete o.places;
    const found = names.map(x => P.parse(x).place || null);
    const own = P.parse(text, null); // lieux écrits dans cette question même (pas hérités de la précédente)
    if (found.some(x => !x)) return own.place || own.places ? local : P.check({ intent: 'indispo', why: `Lieu non couvert par les données : ${names.filter((_, i) => !found[i]).join(', ')}.` });
    if (found.length >= 2) o.places = found; else if (found[0]) o.place = found[0];
    else if (own.place) o.place = own.place; // le modèle a omis un lieu écrit dans la question : on garde celui que le site a lu
    for (const k of ['alt', 'per', 'scn', 'var', 'seuil', 'year', 'terme']) if (o[k] === null || o[k] === 'null') delete o[k];
    // versant nord / sud : la lecture du site prime (un relais plus ancien ne connaît pas l'intention « exposition »
    // et la confondrait avec la comparaison Alpes du Nord / Alpes du Sud)
    if (local.intent === 'exposition') o.intent = 'exposition';
    else if (o.intent === 'exposition' && !P.isExpo(text)) o.intent = local.intent;
    return P.check(o);
  }

  /* ---------- question ---------- */
  Q.ask = async (text, opts = {}) => {
    text = String(text || '').trim(); if (!text || busy) return;
    busy = true; $('qSend').disabled = true; $('qIn').value = '';
    $('qHello').hidden = true;
    let q = opts.q ? P.check(opts.q) : P.parse(text, prev), lead = null;
    if (Q.llmOn() && !opts.q) {
      $('qLog').insertAdjacentHTML('beforeend', '<p class="qwait" id="qWait">Analyse de la question…</p>');
      const j = await llm('/interpreter', { question: text, precedente: prev, locale: q, historique: hist.slice(-4) });
      if (j && j.requete && typeof j.requete === 'object') { const c = fromLLM(j.requete, q, text); if (c && (c.intent !== 'aide' || q.intent === 'aide')) q = c; }
    }
    const r = E.answer(q);
    if (Q.llmOn() && !opts.q && r.faits.length) {
      const j = await llm('/rediger', { question: text, titre: r.titre, calcul: r.html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 3500), notes: q.notes || [] });
      if (j && j.texte && Q.guard(j.texte, r)) lead = `<p>${esc(j.texte)}</p>`;
    }
    const w = $('qWait'); if (w) w.remove();
    if (q.intent !== 'aide' && q.intent !== 'definition') prev = q;
    hist.push({ q: text, intent: q.intent }); if (hist.length > 8) hist.shift();
    card(r, text, { lead });
    if (opts.apply !== false) Q.apply(r);
    Q.last = r; A.share && A.share();
    busy = false; $('qSend').disabled = false;
    if (!opts.noFocus && innerWidth > 900) $('qIn').focus();
  };

  Q.init = () => {
    $('qHello').innerHTML = `<p class="kick">Poser une question aux données</p><h2>${A.gl('jours30', 'Neige')}, altitude, territoires, scénarios</h2>
      <p>Écrivez librement, ou choisissez une des huit questions. Chaque réponse est calculée avec les données du projet, porte ses sources et s'affiche sur la carte.</p>
      <div class="q8">${E.Q8.map((x, i) => `<button data-q8="${i}"><span>${i + 1}</span>${esc(x.t)}</button>`).join('')}</div>
      <p class="m" id="qMode">${Q.llmOn() ? 'Assistant conversationnel actif : un modèle de langage aide à comprendre la question ; les chiffres restent calculés par le site.' : 'Compréhension des questions par le site, sans intelligence artificielle ni compte : chaque chiffre est calculé à partir des données.'}</p>`;
    $('qForm').onsubmit = e => { e.preventDefault(); Q.ask($('qIn').value); };
    $('ask').addEventListener('click', e => {
      const b8 = e.target.closest('[data-q8]'); if (b8) { const it = E.Q8[+b8.dataset.q8]; Q.ask(it.t, { q: it.q }); return; }
      const s = e.target.closest('[data-s]'); if (s) { Q.ask(s.dataset.s); return; }
      const a = e.target.closest('[data-a]'); if (a) { const card = a.closest('.qa'), r = card._r;
        if (a.dataset.a === 'map') Q.apply(r, true, true);
        if (a.dataset.a === 'data') D.show(a.dataset.card);
        if (a.dataset.a === 'anim') { Q.apply(r, false, true); U.animSeuil(); }
        if (a.dataset.a === 'link') { const u = location.href.replace(/#.*$/, '') + '#questions?q=' + encodeURIComponent(card._q); navigator.clipboard && navigator.clipboard.writeText(u).then(() => { a.textContent = 'Lien copié'; setTimeout(() => a.textContent = 'Copier le lien', 1800); }, () => U.toast(u)); } }
      if (e.target.closest('#qReset')) { $('qLog').innerHTML = ''; prev = null; $('qHello').hidden = false; }
    });
    $('ask').addEventListener('change', e => { if (e.target.matches('[data-st]') && e.target.value) Q.ask(`Et à ${e.target.value} ?`, { q: { intent: 'station', place: { type: 'station', nom: e.target.value } } }); });
    $('qIn').addEventListener('keydown', e => { if (e.key === 'Escape') $('qIn').blur(); });
  };
  return Q;
})();
