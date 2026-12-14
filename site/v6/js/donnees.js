/* Alpes 2100 v6 : espace « Données climatiques ».
   Tous les graphiques utiles, consultables librement, chacun avec une lecture courte, son unité, sa source et ses limites.
   Les lectures sont écrites par un calcul déterministe à partir des mêmes fichiers que la carte : aucun chiffre n'est
   saisi à la main. Les tendances modestes ou irrégulières sont dites comme telles (R², p, écart type), sans amplification :
   les axes des valeurs partent de zéro, les échelles sont annoncées. Les analyses avancées (ancien espace Analyses) sont
   repliées en bas de page. */
window.D = (function () {
  const D = {}, A = window.A, C = window.C, S = A.S, $ = id => document.getElementById(id);
  const nf = A.nf, sg = A.sg, esc = A.esc, HK = 'HIST|1986-2005', PER = A.PER, SCN = ['RCP4.5', 'RCP8.5'];
  const COL = { u: '#9fc4dd', roll: '#f2f4f7', trend: '#ff9f5a', ref: '#9fb3c4', 'RCP4.5': '#e8c26a', 'RCP8.5': '#ff8a4c', n: '#7cc4ff', s: '#ff9f5a' };
  const SRC = 'Copernicus C3S, jeu sis-tourism-snow-indicators';
  const SRC_U = SRC + ', réanalyse UERRA (passé reconstitué)';
  const SRC_M = SRC + ', projections EURO-CORDEX ajustées (ADAMONT), 9 couples de modèles par scénario';
  // lieu choisi dans l'espace (indépendant de la carte) : 'Alpes', 'Nord', 'Sud' ou un code de département
  let lieu = 'Alpes', rub = 'hist', alt = 1800;

  /* ---------- statistiques ---------- */
  const mean = a => { const v = a.filter(x => x != null); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };
  const sd = a => { const v = a.filter(x => x != null), m = mean(v); return Math.sqrt(v.reduce((s, x) => s + (x - m) ** 2, 0) / (v.length - 1)); };
  // fonction bêta incomplète régularisée (fraction continue de Lentz), pour la loi de Student
  function betacf(a, b, x) { let qab = a + b, qap = a + 1, qam = a - 1, c = 1, d = 1 - qab * x / qap; if (Math.abs(d) < 1e-30) d = 1e-30; d = 1 / d; let h = d;
    for (let m = 1; m <= 200; m++) { const m2 = 2 * m; let aa = m * (b - m) * x / ((qam + m2) * (a + m2)); d = 1 + aa * d; if (Math.abs(d) < 1e-30) d = 1e-30; c = 1 + aa / c; if (Math.abs(c) < 1e-30) c = 1e-30; d = 1 / d; h *= d * c;
      aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2)); d = 1 + aa * d; if (Math.abs(d) < 1e-30) d = 1e-30; c = 1 + aa / c; if (Math.abs(c) < 1e-30) c = 1e-30; d = 1 / d; const del = d * c; h *= del; if (Math.abs(del - 1) < 3e-12) break; }
    return h; }
  function lgamma(z) { const g = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, .1208650973866179e-2, -.5395239384953e-5]; let x = z, y = z, t = x + 5.5; t -= (x + .5) * Math.log(t); let s = 1.000000000190015; for (const c of g) s += c / ++y; return -t + Math.log(2.5066282746310005 * s / x); }
  function ibeta(a, b, x) { if (x <= 0) return 0; if (x >= 1) return 1; const bt = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x)); return x < (a + 1) / (a + b + 2) ? bt * betacf(a, b, x) / a : 1 - bt * betacf(b, a, 1 - x) / b; }
  const pStudent = (t, df) => ibeta(df / 2, .5, df / (df + t * t)); // bilatéral
  function reg(xs, ys) {
    const P = xs.map((x, i) => [x, ys[i]]).filter(p => p[1] != null), n = P.length, mx = mean(P.map(p => p[0])), my = mean(P.map(p => p[1]));
    let sxy = 0, sxx = 0, syy = 0; P.forEach(([x, y]) => { sxy += (x - mx) * (y - my); sxx += (x - mx) ** 2; syy += (y - my) ** 2; });
    const b = sxy / sxx, r = sxy / Math.sqrt(sxx * syy), r2 = r * r, se = Math.sqrt((syy - b * sxy) / (n - 2) / sxx), t = b / se;
    return { a: my - b * mx, b, r, r2, n, p: pStudent(Math.abs(t), n - 2) };
  }
  D.reg = reg;
  const pTxt = p => p < .001 ? 'p < 0,001' : 'p = ' + nf(p, p < .01 ? 3 : 2);
  // lecture honnête d'une tendance : part des variations expliquée, significativité
  const force = (r2, p) => p >= .05 ? 'pas statistiquement nette (p ≥ 0,05) : elle se confond avec les variations d\'une saison à l\'autre'
    : r2 < .1 ? `statistiquement décelable mais faible : elle n'explique que ${nf(r2 * 100)} % des écarts entre saisons`
    : r2 < .3 ? `nette mais modeste : elle explique ${nf(r2 * 100)} % des écarts entre saisons`
    : `nette : elle explique ${nf(r2 * 100)} % des écarts entre saisons`;

  /* ---------- lieux et séries ---------- */
  const codesOf = l => l === 'Alpes' ? A.DEPS.map(d => d.code) : l === 'Nord' || l === 'Sud' ? A.DEPS.filter(d => d.alpes === l).map(d => d.code) : [l];
  const isDep = l => !!A.byCode[l];
  const nomOf = l => l === 'Alpes' ? 'Alpes françaises (6 départements)' : l === 'Nord' ? 'Alpes du Nord' : l === 'Sud' ? 'Alpes du Sud' : A.byCode[l].nom;
  const dans = l => l === 'Alpes' ? 'dans les Alpes françaises' : l === 'Nord' || l === 'Sud' ? 'dans les ' + nomOf(l) : E.dans({ type: 'dep', code: l, nom: A.byCode[l].nom });
  const place = l => l === 'Alpes' ? E.place({ type: 'all' }) : l === 'Nord' || l === 'Sud' ? E.place({ type: 'region', g: l }) : E.place({ type: 'dep', code: l });
  const altsOf = l => isDep(l) ? A.byCode[l].alts : A.I.regional.alts;
  // série de la réanalyse à une altitude : pour une région, moyenne des départements pondérée par la surface de la tranche
  function serie(l, v, a) {
    const cs = codesOf(l).filter(c => A.byCode[c].alts.includes(a)); if (!cs.length) return null;
    return A.YEARS.map((_, y) => { let s = 0, w = 0; cs.forEach(c => { const i = A.ai(c, a), x = A.C.passe[c][v][i][y], b = cs.length === 1 ? 1 : (A.SU.departements[c].bandes[a] || 0); if (x != null && b) { s += x * b; w += b; } }); return w ? s / w : null; });
  }
  const roll10 = ys => ys.map((_, j) => j < 9 ? null : mean(ys.slice(j - 9, j + 1)));
  const iC1 = () => A.YEARS.map((y, i) => y <= 1990 ? i : -1).filter(i => i >= 0), iC2 = () => A.YEARS.map((y, i) => y >= 1985 ? i : -1).filter(i => i >= 0);
  const mOf = (ys, ix) => mean(ix.map(i => ys[i]));
  const pv = (l, v, k, a) => E.pv(place(l), v, k, a);
  const fu = (v, x) => x == null ? '–' : `${nf(x, A.VARS[v].d)} ${A.VARS[v].u}`;
  const fd = (v, x) => x == null ? '–' : `${sg(x, A.VARS[v].d)} ${A.VARS[v].u}`;
  const pc = (a, b) => a > 0 && b != null ? (b - a) / a * 100 : null;
  const unitOf = v => A.VARS[v].unite;

  /* ---------- cartes ---------- */
  // chaque carte : rubrique, titre, rendu (html de la figure + dessin), lecture, unité, source, limites, réglage de carte associé
  // l'onglet Exposition n'apparaît que si data/exposition.json est chargé (lu après le chargement du module)
  const RUB0 = [['hist', 'Passé reconstitué'], ['proj', 'Projections'], ['alt', 'Altitude'], ['terr', 'Territoires']], RUB = () => A.EXPO ? RUB0.concat([['expo', 'Exposition']]) : RUB0;
  const CARDS = [];
  const card = o => CARDS.push(o);

  card({ id: 'h1', leg: () => [[COL.u, 'chaque saison'], [COL.roll, 'moyenne des 10 dernières saisons'], [COL.trend, 'tendance linéaire']], rub: 'hist', titre: v => 'Saison par saison depuis 1961', v: 'jours', tags: ['reanalyse'], h: 250,
    draw(el, ctx) {
      const ys = serie(lieu, ctx.v, alt); if (!ys) return null;
      const r = reg(A.YEARS, ys), c1 = mOf(ys, iC1()), c2 = mOf(ys, iC2()), V = A.VARS[ctx.v];
      C.series(el, { x: A.YEARS, series: [{ n: 'Saison', v: ys, c: COL.u, w: 1.1, type: 'bar', op: .5 }, { n: 'Moyenne des 10 dernières saisons', v: roll10(ys), c: COL.roll, w: 2.4 }, { n: 'Tendance linéaire', v: A.YEARS.map(x => r.a + r.b * x), c: COL.trend, dash: 1 }],
        unit: unitOf(ctx.v), zero: ctx.v !== 'temp', d: V.d, anim: true, xfmt: y => 'Saison ' + A.saison(y) });
      return `${esc(nomOf(lieu))}, ${nf(alt)} m. Moyenne ${fu(ctx.v, c1)} sur 1961-1991, puis ${fu(ctx.v, c2)} sur 1985-2015 (${fd(ctx.v, c2 - c1)}${ctx.v !== 'temp' && pc(c1, c2) != null ? `, ${sg(pc(c1, c2))} %` : ''}). Tendance : ${sg(r.b * 10, ctx.v === 'temp' ? 2 : 1)} ${V.u} par décennie, ${force(r.r2, r.p)} (R² ${nf(r.r2, 2)}, ${pTxt(r.p)}). D'une saison à l'autre, l'écart type est de ${fu(ctx.v, sd(ys))}.`;
    },
    varSel: true, unite: v => unitOf(v), source: SRC_U,
    limites: 'Une saison va d\'août à juillet (2006-2007 = août 2006 à juillet 2007). La réanalyse est un modèle nourri d\'observations, pas une mesure directe. Pour une région, moyenne des départements pondérée par la surface de la tranche. Une tendance linéaire résume 54 saisons ; elle ne dit pas que la baisse est régulière.',
    map: ctx => ({ var: ctx.v, rep: 'delta', ti: A.NY + 5, lisse: false }), ask: () => `Comment la neige a-t-elle évolué depuis 1961 ${dans(lieu)} à ${nf(alt)} m ?` });

  card({ id: 'h2', rub: 'hist', titre: () => 'Les saisons au-dessus et au-dessous de la normale', v: 'jours', tags: ['reanalyse'], h: 150, varSel: true,
    draw(el, ctx) {
      const ys = serie(lieu, ctx.v, alt); if (!ys) return null;
      const c1 = mOf(ys, iC1()), an = ys.map(x => x == null ? null : x - c1), V = A.VARS[ctx.v], M0 = Math.max(...an.filter(x => x != null).map(Math.abs));
      const sc = { ...A.scale(ctx.v, 'delta'), d: [-M0, M0] };
      C.mount(el, (svg, W, H) => { const w = (W - 40) / ys.length, Y = v => H / 2 - v / M0 * (H / 2 - 14); let g = `<line class="gr" x1="34" x2="${W}" y1="${H / 2}" y2="${H / 2}"/><text x="30" y="12" text-anchor="end">${sg(M0, V.d)}</text><text x="30" y="${H - 4}" text-anchor="end">${sg(-M0, V.d)}</text>`;
        an.forEach((v, i) => { if (v == null) return; g += `<rect data-i="${i}" x="${36 + i * w}" width="${Math.max(1, w - 1)}" y="${Math.min(Y(v), H / 2)}" height="${Math.abs(Y(v) - H / 2)}" fill="${A.col(sc, v)}"/>`; });
        [1961, 1970, 1980, 1990, 2000, 2010].forEach(y => g += `<text x="${36 + (y - 1961) * w}" y="${H / 2 + 12}" opacity=".7">${y}</text>`);
        svg.innerHTML = g; svg.onmousemove = e => { const r = e.target.closest('rect[data-i]'); if (!r) return A.untip(); const i = +r.dataset.i; A.tip(e, `<b>Saison ${A.saison(A.YEARS[i])}</b><br>${fu(ctx.v, ys[i])} · écart à 1961-1991 : ${fd(ctx.v, an[i])}`); }; svg.onmouseleave = A.untip; });
      const half = Math.floor(ys.length / 2), neg = (a, b) => an.slice(a, b).filter(x => x != null && (ctx.v === 'temp' ? x > 0 : x < 0)).length;
      const n1 = neg(0, half), n2 = neg(half, ys.length);
      return `Chaque barre est une saison, en écart à la moyenne 1961-1991 (${fu(ctx.v, c1)}). ${ctx.v === 'temp' ? 'Saisons plus chaudes que cette moyenne' : 'Saisons sous cette moyenne'} : ${n1} sur ${half} de 1961-1962 à ${A.saison(A.YEARS[half - 1])}, puis ${n2} sur ${ys.length - half} de ${A.saison(A.YEARS[half])} à 2014-2015. Échelle : ±${nf(M0, V.d)} ${V.u}, l'écart le plus fort de la série.`;
    },
    unite: v => `écart à la moyenne 1961-1991, ${unitOf(v)}`, source: SRC_U,
    limites: 'La moyenne 1961-1991 sert de repère, ce n\'est pas un climat « normal » idéal. Les couleurs vont jusqu\'à l\'écart le plus fort de la série affichée : elles ne se comparent pas d\'un graphique à l\'autre.',
    map: ctx => ({ var: ctx.v, rep: 'delta', ti: A.NY - 1, lisse: true }), ask: () => `Quelles ont été les saisons les plus pauvres en neige ${dans(lieu)} ?` });

  card({ id: 'h3', rub: 'hist', titre: () => 'Moyennes par décennie', v: 'jours', tags: ['reanalyse'], h: 210, varSel: true,
    draw(el, ctx) {
      const ys = serie(lieu, ctx.v, alt); if (!ys) return null;
      const dec = []; for (let y0 = 1961; y0 <= 2011; y0 += 10) { const ix = A.YEARS.map((y, i) => y >= y0 && y < y0 + 10 ? i : -1).filter(i => i >= 0); dec.push({ n: `${A.saison(y0)} à ${A.saison(A.YEARS[ix[ix.length - 1]])}`, short: `${y0}-${A.YEARS[ix[ix.length - 1]] + 1}`, v: mOf(ys, ix), k: ix.length }); }
      C.bars(el, { rows: dec.map(d => ({ n: d.short, v: [d.v] })), c: [COL.u], ml: 92, d: A.VARS[ctx.v].d, u: '', tipf: i => `<b>Saisons ${dec[i].n}</b><br>${fu(ctx.v, dec[i].v)} (${dec[i].k} saisons)` });
      const hi = dec.reduce((a, b) => (ctx.v === 'temp' ? b.v < a.v : b.v > a.v) ? b : a), lo = dec.reduce((a, b) => (ctx.v === 'temp' ? b.v > a.v : b.v < a.v) ? b : a);
      const mono = dec.every((d, i) => i === 0 || (ctx.v === 'temp' ? d.v >= dec[i - 1].v : d.v <= dec[i - 1].v));
      return `Décennie la plus ${ctx.v === 'temp' ? 'froide' : 'enneigée'} : ${hi.short} (${fu(ctx.v, hi.v)}) ; la plus ${ctx.v === 'temp' ? 'chaude' : 'pauvre'} : ${lo.short} (${fu(ctx.v, lo.v)}). ${mono ? 'L\'évolution d\'une décennie à l\'autre va toujours dans le même sens.' : 'L\'évolution n\'est pas régulière : certaines décennies récentes dépassent des décennies plus anciennes.'} La dernière barre ne compte que ${dec[dec.length - 1].k} saisons.`;
    },
    unite: v => unitOf(v), source: SRC_U, limites: 'Les décennies sont des découpages commodes, sans signification climatique propre ; une décennie mêle des saisons très différentes.',
    map: ctx => ({ var: ctx.v, rep: 'delta', ti: A.NY + 5, lisse: false }), ask: () => `Comment la neige a-t-elle évolué depuis 1961 ${dans(lieu)} à ${nf(alt)} m ?` });

  card({ id: 'h4', leg: () => [[COL.u, 'chaque saison'], [COL.roll, 'moyenne des 10 dernières saisons'], [COL.trend, 'tendance linéaire']], rub: 'hist', titre: () => 'Le réchauffement de l\'hiver déjà enregistré', v: 'temp', tags: ['reanalyse'], h: 230,
    draw(el) {
      const T = serie(lieu, 'temp', alt), J = serie(lieu, 'jours', alt); if (!T) return null;
      const rt = reg(A.YEARS, T), rj = reg(A.YEARS, J);
      C.series(el, { x: A.YEARS, series: [{ n: 'Saison', v: T, c: COL.u, w: 1.1 }, { n: 'Moyenne des 10 dernières saisons', v: roll10(T), c: COL.roll, w: 2.4 }, { n: 'Tendance', v: A.YEARS.map(x => rt.a + rt.b * x), c: COL.trend, dash: 1 }], unit: unitOf('temp'), d: 1, anim: true, xfmt: y => 'Saison ' + A.saison(y) });
      return `À ${nf(alt)} m ${dans(lieu)}, l'hiver (novembre-avril) s'est réchauffé de ${sg(rt.b * 10, 2)} °C par décennie : tendance ${force(rt.r2, rt.p)} (R² ${nf(rt.r2, 2)}). Pour les jours de neige au sol, la tendance est ${force(rj.r2, rj.p)} (R² ${nf(rj.r2, 2)}). Le réchauffement est un signal plus net que le recul de la neige, qui dépend aussi des chutes de neige, très variables.`;
    },
    unite: () => unitOf('temp'), source: SRC_U, limites: 'Température moyenne de novembre à avril, à l\'altitude de la tranche. Une association entre température et neige n\'est pas à elle seule une preuve de cause.',
    map: () => ({ var: 'temp', rep: 'delta', ti: A.NY + 5, lisse: false }), ask: () => `De combien l'hiver s'est-il réchauffé ${dans(lieu)} ?` });

  card({ id: 'h5', rub: 'hist', titre: () => 'Saisons extrêmes', v: 'jours', tags: ['reanalyse'], table: true, varSel: true,
    draw(el, ctx) {
      const ys = serie(lieu, ctx.v, alt); if (!ys) return null;
      const o = ys.map((x, i) => [x, i]).filter(p => p[0] != null).sort((a, b) => a[0] - b[0]), lo = o.slice(0, 5), hi = o.slice(-5).reverse();
      el.innerHTML = `<table class="tb"><tr><th>${ctx.v === 'temp' ? 'Plus froides' : 'Plus basses'}</th><th>${ctx.v === 'temp' ? 'Plus chaudes' : 'Plus hautes'}</th></tr>${[0, 1, 2, 3, 4].map(k => `<tr><td>${A.saison(A.YEARS[lo[k][1]])} : ${fu(ctx.v, lo[k][0])}</td><td>${A.saison(A.YEARS[hi[k][1]])} : ${fu(ctx.v, hi[k][0])}</td></tr>`).join('')}</table>`;
      const late = lo.filter(p => A.YEARS[p[1]] >= 1988).length;
      return `${late} des 5 saisons les plus ${ctx.v === 'temp' ? 'froides' : 'basses'} sont postérieures à 1988 (la moitié la plus récente de la série). Une saison extrême isolée ne suffit pas à établir une tendance.`;
    },
    unite: v => unitOf(v), source: SRC_U, limites: 'Classement sur la série affichée (lieu et altitude choisis). Une saison est désignée par ses deux années, d\'août à juillet.',
    map: ctx => ({ var: ctx.v, rep: 'abs', ti: A.NY - 1, lisse: false }), ask: () => `Quelle a été la pire saison ${dans(lieu)} ?` });

  // ---------- projections ----------
  const trajCard = (id, v, titre) => card({ id, leg: () => [[COL.u, 'passé reconstitué, chaque saison'], [COL.roll, 'moyenne des 10 dernières saisons'], [COL['RCP4.5'], 'émissions modérées'], [COL['RCP8.5'], 'fortes émissions']], rub: 'proj', titre: () => titre, v, tags: ['projection', 'climatologie'], h: 240,
    draw(el) {
      const P = place(lieu), ys = serie(lieu, v, alt), dep = isDep(lieu), i = dep ? A.ai(lieu, alt) : -1;
      const groups = SCN.map(s => ({ n: A.SCN[s], c: COL[s], pts: [{ x: 1995, k: HK, lab: '1986-2005' }, ...PER.map((p, q) => ({ x: [2030, 2050, 2090][q], k: s + '|' + p, lab: p }))].map(o => { const m = E.pv(P, v, o.k, alt); const lo = dep && S.expert && i >= 0 ? A.C.futur[lieu][o.k][v].q10[i] : m, hi = dep && S.expert && i >= 0 ? A.C.futur[lieu][o.k][v].q90[i] : m; return { x: o.x, lab: o.lab, v: m, lo, hi }; }) }));
      C.traj(el, { years: ys ? A.YEARS : [], past: ys || [], roll: ys ? roll10(ys) : null, groups, d: A.VARS[v].d, unit: unitOf(v), zero: v !== 'temp', anim: true });
      const r0 = E.pv(P, v, HK, alt), r4 = E.pv(P, v, 'RCP4.5|2081-2100', alt), r8 = E.pv(P, v, 'RCP8.5|2081-2100', alt), m30 = E.pv(P, v, 'RCP8.5|2021-2040', alt), m30b = E.pv(P, v, 'RCP4.5|2021-2040', alt);
      return `${esc(nomOf(lieu))}, ${nf(alt)} m. Des simulations de 1986-2005 (${fu(v, r0)}) à 2081-2100 : ${fu(v, r4)} avec des émissions modérées (${fd(v, r4 - r0)}), ${fu(v, r8)} avec de fortes émissions (${fd(v, r8 - r0)}). En 2021-2040, les deux scénarios sont encore proches (${fu(v, m30b)} et ${fu(v, m30)}) : ils divergent surtout après 2050.`;
    },
    unite: () => unitOf(v), source: SRC_M,
    limites: () => 'Points : moyennes de 20 ans des simulations, pas des années précises ; ils ne sont pas reliés car il n\'y a pas de valeur entre deux périodes. Le passé (gris) vient de la réanalyse : les deux sources ne se raccordent pas exactement. 1986-2005 n\'est pas le climat actuel.' + (isDep(lieu) ? ' En mode Expert, barres : dispersion Q10-Q90 des valeurs annuelles simulées.' : ''),
    map: () => ({ var: v, rep: v === 'temp' ? 'delta' : 'abs', ti: A.NY + 3 }), ask: () => `${v === 'temp' ? 'De combien l\'hiver va-t-il se réchauffer' : v === 'neige' ? 'Combien de neige tombera' : 'Combien de jours de neige'} ${dans(lieu)} à ${nf(alt)} m en 2081-2100 ?` });
  trajCard('p1', 'jours', 'Jours de neige au sol, de 1961 à 2100');
  trajCard('p2', 'temp', 'Température de l\'hiver, de 1961 à 2100');
  trajCard('p3', 'neige', 'Neige tombée de novembre à avril, de 1961 à 2100');

  card({ id: 'p4', leg: () => [[COL['RCP4.5'], 'émissions modérées (RCP4.5)'], [COL['RCP8.5'], 'fortes émissions (RCP8.5)']], rub: 'proj', titre: () => 'Ce qui dépend du niveau d\'émissions', v: 'jours', tags: ['projection', 'climatologie'], h: 200, varSel: true,
    draw(el, ctx) {
      const P = place(lieu), v = ctx.v, r0 = E.pv(P, v, HK, alt);
      const rows = PER.map(p => ({ n: p, v: SCN.map(s => { const x = E.pv(P, v, s + '|' + p, alt); return x == null || r0 == null ? null : x - r0; }) }));
      C.bars(el, { rows, c: [COL['RCP4.5'], COL['RCP8.5']], ml: 86, d: A.VARS[v].d, u: ' ' + A.VARS[v].u, allLabels: true, tipf: (i, j) => `<b>${PER[i]}, ${A.SCN[SCN[j]]}</b><br>écart à 1986-2005 : ${fd(v, rows[i].v[j])}` });
      const g = rows.map(r => r.v[1] - r.v[0]);
      return `Écart à 1986-2005 (${fu(v, r0)}) à ${nf(alt)} m ${dans(lieu)}. Différence entre fortes et modérées émissions : ${fd(v, g[0])} en 2021-2040, ${fd(v, g[1])} en 2041-2060, ${fd(v, g[2])} en 2081-2100. Le changement d'ici 2040 est en grande partie déjà engagé ; la fin du siècle dépend surtout des émissions.`;
    },
    unite: v => `écart à 1986-2005, ${unitOf(v)}`, source: SRC_M, limites: 'Moyennes d\'ensemble des simulations. RCP4.5 et RCP8.5 sont des trajectoires d\'émissions hypothétiques, pas des prévisions.',
    map: ctx => ({ var: ctx.v, rep: 'delta', ti: A.NY + 3 }), cmp: 1, ask: () => `Quelle différence entre les deux scénarios ${dans(lieu)} ?` });

  // ---------- altitude ----------
  card({ id: 'a1', leg: () => [[COL.ref, '1986-2005'], [COL['RCP4.5'], 'émissions modérées (RCP4.5)'], [COL['RCP8.5'], 'fortes émissions (RCP8.5)']], rub: 'alt', titre: () => 'Selon l\'altitude : aujourd\'hui et demain', v: 'jours', tags: ['projection', 'climatologie'], h: 300, varSel: true,
    draw(el, ctx) {
      const P = place(lieu), v = ctx.v, alts = altsOf(lieu), k = 'RCP8.5|2081-2100', k4 = 'RCP4.5|2081-2100', get = kk => alts.map(a => E.pv(P, v, kk, a));
      const h0 = get(HK), f8 = get(k), f4 = get(k4);
      C.profile(el, { alts, series: [{ n: '1986-2005', v: h0, c: COL.ref, dash: 1 }, { n: 'Émissions modérées, 2081-2100', v: f4, c: COL['RCP4.5'], w: 2.2 }, { n: 'Fortes émissions, 2081-2100', v: f8, c: COL['RCP8.5'], w: 2.4 }], sel: alt, d: A.VARS[v].d, unit: unitOf(v), zero: v !== 'temp', vline: v === 'jours' ? S.seuil : v === 'temp' ? 0 : null, vlab: v === 'jours' ? S.seuil + ' j' : '0 °C', onPick: a => { alt = a; D.refresh(true); }, anim: true });
      if (v === 'temp') { const dt = h0.map((x, i) => f8[i] - x).filter(x => x != null); return `Avec de fortes émissions, le réchauffement de l'hiver en 2081-2100 va de ${sg(Math.min(...dt), 1)} à ${sg(Math.max(...dt), 1)} °C selon l'altitude. L'isotherme 0 °C de l'hiver monte avec lui.`; }
      let bi = -1, bd = 0; h0.forEach((x, i) => { const d = x - f8[i]; if (x != null && f8[i] != null && d > bd) { bd = d; bi = i; } });
      return `Altitude en ordonnée. Avec de fortes émissions, la perte la plus forte ${v === 'jours' ? 'de jours de neige' : 'de neige tombée'} est vers ${nf(alts[bi])} m (${fd(v, -bd)}). En bas, il y avait déjà peu de neige à perdre ; en haut, l'hiver reste assez froid.`;
    },
    unite: v => unitOf(v), source: SRC_M, limites: 'Un point par tranche de 100 m ; pour une région, moyenne des départements pondérée par la surface de chaque tranche. Cliquer une altitude la sélectionne.',
    map: ctx => ({ var: ctx.v, rep: 'delta', ti: A.NY + 3 }), ask: () => `À quelle altitude la neige tiendra-t-elle encore ${dans(lieu)} en 2081-2100 ?` });

  card({ id: 'a2', leg: () => [[COL.ref, '1986-2005'], [COL['RCP4.5'], 'émissions modérées (RCP4.5)'], [COL['RCP8.5'], 'fortes émissions (RCP8.5)']], rub: 'alt', titre: () => 'La remontée de l\'altitude des 100 jours', v: 'jours', tags: ['projection', 'derive'], h: 210,
    draw(el) {
      const P = place(lieu), T = S.seuil, ks = [HK, ...PER.flatMap(p => SCN.map(s => s + '|' + p))];
      const val = k => { const r = E.seuil(P, T, k); return r && r.alt != null && r.statut !== 'non_atteint' ? r.alt : null; };
      const rows = [{ n: '1986-2005', v: [val(HK)], c: [COL.ref] }, ...PER.map(p => ({ n: p, v: SCN.map(s => val(s + '|' + p)) }))];
      C.bars(el, { rows, c: [COL['RCP4.5'], COL['RCP8.5']], ml: 86, u: ' m', allLabels: true, tipf: (i, j) => `<b>${rows[i].n}${i ? ', ' + A.SCN[SCN[j]] : ''}</b><br>${nf(rows[i].v[j])} m` });
      const a0 = val(HK), a8 = val('RCP8.5|2081-2100'), a4 = val('RCP4.5|2081-2100');
      return `Altitude au-dessus de laquelle la neige tient au moins ${T} jours ${dans(lieu)} : vers ${nf(E.R.alt(a0))} m en 1986-2005, vers ${a4 ? nf(E.R.alt(a4)) + ' m' : 'hors d\'atteinte'} en 2081-2100 avec des émissions modérées et ${a8 ? nf(E.R.alt(a8)) + ' m' : 'hors d\'atteinte'} avec de fortes émissions${a0 && a8 ? `, soit environ ${nf(E.R.alt(a8 - a0))} m plus haut` : ''}. Le seuil se choisit dans le panneau Couches de la carte.`;
    },
    unite: () => 'altitude en mètres (arrondie à 50 m dans le texte)', source: SRC_M + ' ; calcul du projet (interpolation entre tranches)',
    limites: 'Repère statistique (OCDE, 2007), ni limite pluie-neige ni seuil de viabilité. Interpolation linéaire entre deux tranches de 100 m, sans extrapolation ; un profil irrégulier peut franchir le seuil plusieurs fois.',
    map: () => ({ var: 'jours', rep: 'abs', ti: A.NY + 3, layers: { ...S.layers, seuil: true, data: true } }), anim: true, ask: () => `À quelle altitude la neige tiendra-t-elle 100 jours ${dans(lieu)} en 2081-2100 ?` });

  card({ id: 'a3', rub: 'alt', titre: () => 'Jours perdus pour chaque degré de réchauffement', v: 'jours', tags: ['projection', 'derive'], h: 160,
    draw(el) {
      const s = A.I.sensibilite, ks = Object.keys(s);
      C.bars(el, { rows: ks.map(k => ({ n: k.split(' (')[0], v: [s[k].jours_par_degC] })), c: [COL.trend], ml: 110, d: 1, u: ' j/°C', tipf: r => `<b>${esc(ks[r])}</b><br>${nf(s[ks[r]].jours_par_degC, 1)} jours par °C (R² ${nf(s[ks[r]].r2, 2)}, n = ${s[ks[r]].n})` });
      const vals = ks.map(k => s[k].jours_par_degC), mx = ks[vals.indexOf(Math.min(...vals))];
      return `Dans les projections, chaque degré de réchauffement de l'hiver s'accompagne d'une perte de jours de neige au sol qui dépend de l'altitude ; elle est la plus forte pour la classe « ${esc(mx.split(' (')[0])} ». C'est une relation statistique entre deux sorties de modèles, pas une loi physique.`;
    },
    unite: () => 'jours de neige au sol par °C de réchauffement hivernal', source: SRC_M + ' ; régression du projet sur les écarts horizon − 1986-2005',
    limites: 'Régression sur toutes les tranches de la classe, les six départements, les deux scénarios et les trois horizons. Corrélation n\'est pas causalité : la durée d\'enneigement dépend aussi des chutes de neige, du vent, du rayonnement.',
    map: () => ({ var: 'temp', rep: 'delta', ti: A.NY + 3 }), ask: () => 'Combien de jours de neige perd-on par degré de réchauffement ?' });

  // ---------- territoires ----------
  card({ id: 't1', leg: () => [[COL.ref, '1986-2005'], [COL[S.scn], '2081-2100, ' + A.SCN[S.scn]]], rub: 'terr', titre: () => 'Les six départements', v: 'jours', tags: ['projection', 'departement'], h: 230, varSel: true, global: true,
    draw(el, ctx) {
      const v = ctx.v, k = S.scn + '|2081-2100', rows = A.DEPS.map(d => ({ d, h: E.wmean([d.code], HK, v), f: E.wmean([d.code], k, v) }));
      C.bars(el, { rows: rows.map(r => ({ n: r.d.nom, v: [r.h, r.f], sel: r.d.code === lieu })), c: [COL.ref, COL[S.scn]], ml: 150, d: A.VARS[v].d, u: '', tipf: (i, j) => `<b>${esc(rows[i].d.nom)}</b><br>${j ? '2081-2100, ' + A.SCN[S.scn] : '1986-2005'} : ${fu(v, rows[i][j ? 'f' : 'h'])}` });
      if (v === 'temp') { const o = rows.slice().sort((a, b) => (b.f - b.h) - (a.f - a.h)); return `Moyenne de chaque département sur toutes ses altitudes. Réchauffement en 2081-2100 (${A.SCN[S.scn]}) : de ${fd(v, o[o.length - 1].f - o[o.length - 1].h)} (${esc(o[o.length - 1].d.nom)}) à ${fd(v, o[0].f - o[0].h)} (${esc(o[0].d.nom)}).`; }
      const o = rows.map(r => ({ ...r, p: pc(r.h, r.f) })).sort((a, b) => a.p - b.p);
      return `Moyenne de chaque département sur toutes ses altitudes, pondérée par la surface. En 2081-2100 (${A.SCN[S.scn]}), la baisse relative va de ${sg(o[o.length - 1].p)} % (${esc(o[o.length - 1].d.nom)}) à ${sg(o[0].p)} % (${esc(o[0].d.nom)}). Les départements du Sud, plus bas et plus chauds, perdent proportionnellement plus.`;
    },
    unite: v => unitOf(v) + ', moyenne départementale pondérée par la surface', source: SRC_M,
    limites: 'Une moyenne départementale mélange vallées et sommets : elle dépend de la répartition des altitudes. Elle ne remplace pas la lecture par altitude.',
    map: ctx => ({ var: ctx.v, rep: ctx.v === 'temp' ? 'delta' : 'pct', ti: A.NY + 3 }), ask: () => 'Quels départements sont les plus touchés ?' });

  card({ id: 't2', leg: () => [[COL.n, 'Alpes du Nord'], [COL.s, 'Alpes du Sud'], ['dash', 'pointillés : 1986-2005 ; trait plein : 2081-2100']], rub: 'terr', titre: () => 'Alpes du Nord et Alpes du Sud', v: 'jours', tags: ['projection', 'climatologie'], h: 280, varSel: true, global: true,
    draw(el, ctx) {
      const v = ctx.v, Rg = A.I.regional, k = S.scn + '|2081-2100';
      C.profile(el, { alts: Rg.alts, series: [{ n: 'Nord 1986-2005', v: Rg.Nord[HK][v], c: COL.n, dash: 1 }, { n: 'Nord 2081-2100', v: Rg.Nord[k][v], c: COL.n, w: 2.4 }, { n: 'Sud 1986-2005', v: Rg.Sud[HK][v], c: COL.s, dash: 1 }, { n: 'Sud 2081-2100', v: Rg.Sud[k][v], c: COL.s, w: 2.4 }], sel: alt, d: A.VARS[v].d, unit: unitOf(v) + ', ' + A.SCN[S.scn], zero: v !== 'temp', anim: true });
      const g = (G, kk) => E.reg(G, v, kk, alt);
      return `À ${nf(alt)} m, ${A.SCN[S.scn]} : Alpes du Nord ${fu(v, g('Nord', HK))} → ${fu(v, g('Nord', k))}, Alpes du Sud ${fu(v, g('Sud', HK))} → ${fu(v, g('Sud', k))}. À altitude égale, le Sud part de plus bas.`;
    },
    unite: v => unitOf(v), source: SRC_M, limites: () => A.I.meta.methode_regionale,
    map: ctx => ({ var: ctx.v, rep: ctx.v === 'temp' ? 'delta' : 'pct', ti: A.NY + 3 }), ask: () => 'Le Nord et le Sud sont-ils touchés de la même façon ?' });

  card({ id: 't3', leg: () => [[COL.ref, '1986-2005'], [COL['RCP4.5'], 'émissions modérées (RCP4.5)'], [COL['RCP8.5'], 'fortes émissions (RCP8.5)']], rub: 'terr', titre: () => 'Stations de ski comparées', v: 'jours', tags: ['projection', 'departement'], h: 200, global: true,
    draw(el) {
      const st = A.G.stations.features.map(f => f.properties), sel = (S.cmpStations.length ? S.cmpStations : st.filter(p => p.dep === (isDep(lieu) ? lieu : '73')).slice(0, 4).map(p => p.nom)).map(n => st.find(p => p.nom === n)).filter(Boolean);
      const ks = [HK, 'RCP4.5|2081-2100', 'RCP8.5|2081-2100'], row = p => { const i = A.ai(p.dep, Math.round(p.alt_station / 100) * 100); return ks.map(k => i < 0 ? null : A.C.futur[p.dep][k].jours.moy[i]); };
      C.bars(el, { rows: sel.map(p => ({ n: `${p.nom} (${nf(p.alt_station)} m)`, v: row(p) })), c: [COL.ref, COL['RCP4.5'], COL['RCP8.5']], ml: 170, u: ' j', allLabels: true, tipf: (r, j) => `<b>${esc(sel[r].nom)}</b><br>${['1986-2005', 'émissions modérées, 2081-2100', 'fortes émissions, 2081-2100'][j]}` });
      return `Jours de neige naturelle au sol à l'altitude de la station (tranche départementale de 100 m) : 1986-2005, puis 2081-2100 avec des émissions modérées et fortes. ${S.cmpStations.length ? 'Stations choisies sur la carte.' : 'Par défaut, stations du département choisi (Savoie pour une région) ; on en choisit d\'autres sur la carte avec « Comparer ».'}`;
    },
    unite: () => 'jours par an avec au moins 30 cm de neige naturelle', source: SRC_M + ' ; altitudes des stations : alti-mag.com',
    limites: 'Valeur de la tranche départementale contenant l\'altitude de la station : ni versant, ni neige de culture, ni domaine skiable en altitude. Aucune conclusion économique n\'en est tirée.',
    map: () => ({ var: 'jours', rep: 'abs', ti: A.NY + 3, layers: { ...S.layers, stations: true } }), ask: () => 'Combien de jours de neige à Val Thorens en 2081-2100 ?' });

  card({ id: 't4', leg: () => [[COL.ref, '1986-2005'], [COL['RCP4.5'], 'émissions modérées (RCP4.5)'], [COL['RCP8.5'], 'fortes émissions (RCP8.5)']], rub: 'terr', titre: () => 'Surface où la neige tient au moins 100 jours', v: 'jours', tags: ['projection', 'derive'], h: 190,
    draw(el) {
      const T = S.seuil, cs = codesOf(lieu), rows = [{ n: '1986-2005', v: [E.surf(cs, T, HK).km2], c: [COL.ref] }, ...PER.map(p => ({ n: p, v: SCN.map(s => E.surf(cs, T, s + '|' + p).km2) }))];
      C.bars(el, { rows, c: [COL['RCP4.5'], COL['RCP8.5']], ml: 86, u: ' km²', allLabels: true, tipf: (i, j) => `<b>${rows[i].n}${i ? ', ' + A.SCN[SCN[j]] : ''}</b><br>${nf(rows[i].v[j])} km²` });
      const s0 = E.surf(cs, T, HK), s8 = E.surf(cs, T, 'RCP8.5|2081-2100'), s4 = E.surf(cs, T, 'RCP4.5|2081-2100');
      return `${esc(nomOf(lieu))} : ${nf(E.R.km(s0.km2))} km² (${nf(s0.pct, 1)} % du territoire) atteignaient ${T} jours en 1986-2005 ; en 2081-2100, ${nf(E.R.km(s4.km2))} km² avec des émissions modérées et ${nf(E.R.km(s8.km2))} km² avec de fortes émissions.`;
    },
    unite: () => 'km² (surface des tranches de 100 m, MNT Copernicus)', source: SRC_M + ' ; surfaces calculées par le projet',
    limites: () => A.I.meta.methode_surface + ' Les surfaces évoluent par paliers de tranches entières.',
    map: () => ({ var: 'jours', rep: 'abs', ti: A.NY + 3, layers: { ...S.layers, seuil: true, perte: true, data: true } }), ask: () => 'Quelle surface gardera 100 jours de neige ?' });

  // ---------- exposition des versants (observations Sentinel-2, scripts 12-13 ; estimation pour les projections) ----------
  const SRC_X = 'Copernicus Sentinel-2 L2A (ESA), classification de scène 20 m, toutes les images 2018-2025 ; relief Copernicus GLO-30 ; masque ESA WorldCover 2021';
  const XC = { N: '#7cc4ff', S: '#ff9f5a', E: '#b8d98a', O: '#d6a6ff', tous: '#f2f4f7' };
  const secsOf = l => codesOf(l).map(c => A.expoSec(c)).filter(Boolean);
  const secNom = l => isDep(l) ? `secteur ${A.expoSec(l).nom}` : `moyenne des ${secsOf(l).length} secteurs observés`;
  const avgArr = arrs => arrs[0].map((_, i) => { const v = arrs.map(a => a[i]).filter(x => x != null); return v.length === arrs.length ? mean(v) : null; });
  const decMoy = (l, k) => mean(secsOf(l).map(s => s.decalage_retenu[k]));
  {
    const XZf = () => A.EXPO.z, ZSf = () => XZf().map((z, i) => z >= 700 && z <= 3600 ? i : -1).filter(i => i >= 0);
    card({ id: 'x1', leg: () => [[XC.N, 'versants nord'], [XC.E, 'versants est'], [XC.O, 'versants ouest'], [XC.S, 'versants sud'], [XC.tous, 'toutes expositions']], rub: 'expo', titre: () => 'Ce que voit le satellite : la neige selon l\'exposition', v: 'jours', tags: ['observation'], h: 320,
      draw(el) {
        const ss = secsOf(lieu); if (!ss.length) return null;
        const XZ = XZf(), ZS = ZSf();
        const cur = k => avgArr(ss.map(s => s.jours[k])), alts = ZS.map(i => XZ[i]), pick = a => ZS.map(i => a[i]);
        const N = cur('N'), S2 = cur('S'), T = cur('tous');
        C.profile(el, { alts, series: [{ n: 'Nord', v: pick(N), c: XC.N, w: 2.4 }, { n: 'Est', v: pick(cur('E')), c: XC.E, w: 1.4 }, { n: 'Ouest', v: pick(cur('O')), c: XC.O, w: 1.4 }, { n: 'Sud', v: pick(S2), c: XC.S, w: 2.4 }, { n: 'Toutes expositions', v: pick(T), c: XC.tous, w: 1.6, dash: 1 }], d: 0, unit: 'jours par an où le sol est vu enneigé', zero: true, anim: true, xlab: 'jours d\'enneigement observés par an' });
        const at = z => XZ.indexOf(z), z0 = [1800, 2000, 2200].find(z => N[at(z)] != null && S2[at(z)] != null) || 2000, gap = N[at(z0)] - S2[at(z0)];
        return `${esc(secNom(lieu))}, années 2018-2019 à 2024-2025. Vers ${nf(z0)} m, le sol reste enneigé en moyenne <b>${nf(N[at(z0)])} jours</b> par an sur les versants nord et <b>${nf(S2[at(z0)])} jours</b> sur les versants sud, soit <b>${nf(gap)} jours d'écart</b> à la même altitude. Est et ouest se placent entre les deux.`;
      },
      unite: () => 'jours par an où le pixel est classé « neige » (toute épaisseur), entre deux images claires raccord linéaire', source: SRC_X + ' ; calcul du projet (scripts 12 et 13)',
      limites: 'Six secteurs de 30 km × 30 km (un par département), pas tout le département. Neige vue d\'en haut, quelle que soit son épaisseur : ce n\'est pas le même indicateur que les « jours avec au moins 30 cm » du jeu C3S. Forêts, bâti et eau exclus (la neige sous les arbres est invisible). Les ombres d\'hiver comptent comme absence d\'observation : sur les versants nord, le milieu de l\'hiver est en partie raccordé entre deux dates.',
      map: () => ({ var: 'jours', rep: 'abs', ti: A.NY, layers: { ...S.layers, expo: true, data: true } }), ask: () => 'Quelle différence entre un versant nord et un versant sud ?' });

    card({ id: 'x2', leg: () => [[XC.N, 'garde la neige comme plus haut'], [XC.S, 'la perd comme plus bas']], rub: 'expo', titre: () => 'Le décalage d\'altitude dû à l\'exposition', v: 'jours', tags: ['observation', 'derive'], h: 250,
      draw(el) {
        const ss = secsOf(lieu); if (!ss.length) return null;
        const rows = A.EXPO_DIR.map(k => { const v = mean(ss.map(s => s.decalage_retenu[k])), ys = ss.flatMap(s => s.decalage_annees[k]).filter(x => x != null); return { n: 'Versant ' + A.EXPO_NOM[k], k, v, lo: Math.min(...ys), hi: Math.max(...ys) }; });
        C.bars(el, { rows: rows.map(r => ({ n: r.n, v: [Math.round(r.v)], c: [r.v >= 0 ? XC.N : XC.S] })), ml: 130, u: ' m', tipf: i => `<b>${esc(rows[i].n)}</b><br>décalage retenu : ${sg(Math.round(rows[i].v))} m<br><span class="m">selon les années : de ${sg(rows[i].lo)} à ${sg(rows[i].hi)} m</span>` });
        const n = rows[0], s2 = rows[4];
        return `${esc(secNom(lieu))}. Un versant nord garde la neige comme un terrain <b>${nf(Math.round(n.v / 10) * 10)} m plus haut</b> en moyenne, un versant sud la perd comme un terrain <b>${nf(Math.round(-s2.v / 10) * 10)} m plus bas</b> : entre les deux faces d'une même montagne, l'écart équivaut à <b>≈ ${nf(Math.round((n.v - s2.v) / 10) * 10)} m d'altitude</b>. Le résultat se répète chaque année (de ${sg(n.lo)} à ${sg(n.hi)} m pour le nord, de ${sg(s2.lo)} à ${sg(s2.hi)} m pour le sud).`;
      },
      unite: () => 'mètres d\'altitude équivalente (médiane entre 1 500 et 3 000 m)', source: SRC_X + ' ; calcul du projet',
      limites: 'Pour une exposition et une altitude, on cherche l\'altitude à laquelle la moyenne « toutes expositions » du secteur a la même durée d\'enneigement ; le décalage est la différence, résumée par sa médiane entre 1 500 et 3 000 m (pondérée par la surface). Pentes de moins de 10° comptées à part (replats).',
      map: () => ({ var: 'jours', rep: 'abs', ti: A.NY, layers: { ...S.layers, expo: true, data: true } }), ask: () => 'Quelle différence entre un versant nord et un versant sud ?' });

    card({ id: 'x3', leg: () => [[XC.N, 'versant nord (estimation)'], [XC.tous, 'valeur du jeu C3S (toutes expositions)'], [XC.S, 'versant sud (estimation)'], ['dash', 'pointillés : 1986-2005 ; trait plein : 2081-2100']], rub: 'expo', titre: () => 'Ce que l\'exposition change dans les projections', v: 'jours', tags: ['projection', 'estimation'], h: 300,
      draw(el) {
        const P = place(lieu), alts = altsOf(lieu), k8 = S.scn + '|2081-2100';
        const prof = k => alts.map(a => pv(lieu, 'jours', k, a)), h0 = prof(HK), f = prof(k8), dN = decMoy(lieu, 'N'), dS = decMoy(lieu, 'S');
        const sh = (v, dz) => A.profShift(alts, v, dz);
        C.profile(el, { alts, series: [{ n: 'Nord, 1986-2005', v: sh(h0, dN), c: XC.N, dash: 1 }, { n: 'Sud, 1986-2005', v: sh(h0, dS), c: XC.S, dash: 1 }, { n: 'Jeu C3S, 2081-2100', v: f, c: XC.tous, w: 1.6 }, { n: 'Nord, 2081-2100', v: sh(f, dN), c: XC.N, w: 2.4 }, { n: 'Sud, 2081-2100', v: sh(f, dS), c: XC.S, w: 2.4 }], sel: alt, d: 0, unit: unitOf('jours'), zero: true, vline: S.seuil, vlab: S.seuil + ' j', anim: true, onPick: a => { alt = a; D.refresh(true); } });
        const lim = (v, dz) => { const r = A.seuilProfil(alts, v, S.seuil); return r && r.alt != null && r.statut !== 'non_atteint' ? r.alt - dz : null; };
        const L0 = lim(f, 0), LN = lim(f, dN), LS = lim(f, dS), H0 = lim(h0, 0);
        const ft = x => x == null ? 'hors des tranches du jeu' : `vers ${nf(E.R.alt(x))} m`;
        return `${esc(nomOf(lieu))}, ${A.SCN[S.scn]}. Limite des ${S.seuil} jours en 2081-2100 : ${ft(L0)} pour la valeur du jeu (${ft(H0)} en 1986-2005) ; en décalant le profil, <b>${ft(LN)} sur un versant nord</b> et <b>${ft(LS)} sur un versant sud</b>. Le réchauffement fait remonter la limite partout ; l'exposition la place plus bas au nord et plus haut au sud. Ce sont des estimations : le décalage observé aujourd'hui est supposé constant.`;
      },
      unite: () => unitOf('jours'), source: SRC_M + ' ; décalage par exposition : ' + SRC_X,
      limites: 'Hypothèse du projet : le décalage d\'altitude mesuré par satellite en 2018-2025 (neige de toute épaisseur) s\'applique aux jours avec au moins 30 cm et ne change pas avec le climat. C\'est une estimation, pas une sortie de modèle : un modèle de neige par versant (réanalyse S2M de Météo-France, projections ADAMONT par massif) serait la référence.',
      map: () => ({ var: 'jours', rep: 'abs', ti: A.NY + 3, layers: { ...S.layers, expo: true, seuil: true, data: true } }), ask: () => 'Quelle différence entre un versant nord et un versant sud ?' });

    card({ id: 'x4', rub: 'expo', titre: () => 'Altitude où la neige tient 100 jours, selon l\'exposition (observée)', v: 'jours', tags: ['observation', 'derive'], table: true, global: true,
      draw(el) {
        const ids = Object.keys(A.EXPO.secteurs), K = ['tous', 'N', 'E', 'O', 'S'];
        const f = x => x == null ? '–' : nf(Math.round(x / 10) * 10) + ' m';
        el.innerHTML = `<table class="tb"><tr><th>Secteur</th>${K.map(k => `<th>${k === 'tous' ? 'Toutes' : A.EXPO_NOM[k][0].toUpperCase() + A.EXPO_NOM[k].slice(1)}</th>`).join('')}</tr>${ids.map(id => { const s = A.EXPO.secteurs[id], L = s.limites['100']; return `<tr><td>${esc(s.nom)} <span class="m">(${s.dep})</span></td>${K.map(k => `<td>${f(L[k])}</td>`).join('')}</tr>`; }).join('')}</table>`;
        const g = ids.map(id => A.EXPO.secteurs[id].limites['100']).filter(L => L.N != null && L.S != null).map(L => L.S - L.N);
        return `Altitude au-dessus de laquelle le sol est vu enneigé au moins 100 jours par an (2018-2025). Sur les ${g.length} secteurs, la limite est de ${nf(Math.round(Math.min(...g) / 10) * 10)} à ${nf(Math.round(Math.max(...g) / 10) * 10)} m plus haute au sud qu'au nord.`;
      },
      unite: () => 'm (premier passage sous 100 jours en descendant, interpolé entre tranches de 100 m)', source: SRC_X + ' ; calcul du projet',
      limites: 'Neige de toute épaisseur vue par satellite : ces altitudes sont plus basses que celles des « 100 jours avec au moins 30 cm » du jeu C3S et ne se comparent pas directement à elles. Les basses altitudes sont en partie boisées, donc moins représentées.',
      map: () => ({ var: 'jours', rep: 'abs', ti: A.NY, layers: { ...S.layers, expo: true, seuil: true, data: true } }), ask: () => 'Quelle différence entre un versant nord et un versant sud ?' });
  }

  const TAG = t => { const g = E.TAGS[t]; return g ? `<span class="tag t-${t}">${g[1] ? A.gl(g[1], g[0]) : g[0]}</span>` : ''; };
  const cv = {}; // variable choisie par carte

  /* ---------- rendu ---------- */
  function ctl() {
    const alts = altsOf(lieu); if (!alts.includes(alt)) alt = alts.reduce((a, b) => Math.abs(b - alt) < Math.abs(a - alt) ? b : a);
    return `<label>Lieu <select data-d="lieu"><option value="Alpes" ${lieu === 'Alpes' ? 'selected' : ''}>Alpes françaises (6 départements)</option><option value="Nord" ${lieu === 'Nord' ? 'selected' : ''}>Alpes du Nord</option><option value="Sud" ${lieu === 'Sud' ? 'selected' : ''}>Alpes du Sud</option>${A.DEPS.map(d => `<option value="${d.code}" ${lieu === d.code ? 'selected' : ''}>${esc(d.nom)}</option>`).join('')}</select></label>
      <label>Altitude <select data-d="alt">${alts.map(a => `<option value="${a}" ${a === alt ? 'selected' : ''}>${nf(a)} m</option>`).join('')}</select></label>
      <label>Scénario <select data-d="scn">${SCN.map(s => `<option value="${s}" ${S.scn === s ? 'selected' : ''}>${A.SCN[s]}</option>`).join('')}</select></label>`;
  }
  function render() {
    if ($('donnees').hidden) return;
    $('dTabs').innerHTML = RUB().map(r => `<button role="tab" data-r="${r[0]}" aria-selected="${r[0] === rub}">${r[1]}</button>`).join('');
    $('dCtl').innerHTML = ctl();
    const list = CARDS.filter(c => c.rub === rub);
    $('dCards').innerHTML = list.map(c => { const v = cv[c.id] || c.v;
      return `<article class="dcard" id="dc-${c.id}"><header><h3>${esc(c.titre(v))}</h3><div class="tags">${c.tags.map(TAG).join('')}</div></header>
      ${c.varSel ? `<div class="seg mini dvar" data-c="${c.id}">${Object.keys(A.VARS).map(k => `<button data-v="${k}" aria-pressed="${k === v}">${A.VARS[k].court}</button>`).join('')}</div>` : ''}
      ${c.table ? `<div class="dtab" id="df-${c.id}"></div>` : `<div class="fig" id="df-${c.id}" style="height:${c.h}px"><svg></svg></div>`}
      ${c.leg ? `<div class="dleg">${c.leg().map(([col, t]) => col === 'dash' ? `<span>${esc(t)}</span>` : `<span><i style="background:${col}"></i>${esc(t)}</span>`).join('')}</div>` : ''}
      <p class="lire" id="dl-${c.id}"></p>
      <dl class="dmeta"><dt>Unité</dt><dd>${esc(c.unite(v))}</dd><dt>Source</dt><dd>${esc(c.source)}</dd><dt>Limites</dt><dd>${esc(typeof c.limites === 'function' ? c.limites() : c.limites)}</dd></dl>
      <div class="dact"><button class="btn sm" data-map="${c.id}">Voir sur la carte</button>${c.anim ? `<button class="btn sm" data-anim="${c.id}">Animer sur le relief</button>` : ''}${c.cmp ? `<button class="btn sm" data-cmp="${c.id}">Comparer les deux scénarios</button>` : ''}<button class="btn sm" data-ask="${c.id}">Poser une question</button></div></article>`; }).join('');
    requestAnimationFrame(() => list.forEach(c => { const el = $('df-' + c.id); if (!el) return; let txt = null; try { txt = c.draw(el, { v: cv[c.id] || c.v }); } catch (e) { console.warn(c.id, e); } $('dl-' + c.id).innerHTML = txt ? `<b>Ce qu'on lit.</b> ${txt}` : `<span class="m">Pas de donnée pour ce lieu à ${nf(alt)} m.</span>`; }));
    $('dCtx').textContent = `${nomOf(lieu)} · ${nf(alt)} m`;
  }
  D.render = render;
  D.refresh = force => { if (!$('donnees').hidden && (force || D._dirty)) render(); };
  D.open = () => { $('donnees').hidden = false; if (isDep(S.dep) && D._fromMap !== false) { /* le lieu de la carte sert de point de départ la première fois */ if (!D._init) { lieu = 'Alpes'; alt = 1800; D._init = 1; } } render(); if ($('dAdv').open) L.open(); };
  D.cardFor = r => { const it = r && r.q && r.q.intent; return { passe: 'h1', futur: 'p1', classement: 't1', altitude: 'a2', nordsud: 't2', exposition: 'x3', temperature: 'p2', scenarios: 'p4', station: 't3', comparer: 't1', relation: 'a3' }[it] || null; };
  D.show = (id, opts = {}) => {
    const c = CARDS.find(x => x.id === id); if (!c) return;
    rub = c.rub; if (opts.lieu) lieu = opts.lieu; if (opts.alt) alt = opts.alt;
    U.go('donnees'); render();
    setTimeout(() => { const el = $('dc-' + id); if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); el.classList.add('hl'); setTimeout(() => el.classList.remove('hl'), 2200); } }, 80);
  };
  D.init = () => {
    $('dTabs').onclick = e => { const b = e.target.closest('[data-r]'); if (!b) return; rub = b.dataset.r; $('dBody').scrollTop = 0; render(); };
    $('dCtl').onchange = e => { const k = e.target.dataset.d; if (!k) return; if (k === 'lieu') lieu = e.target.value; if (k === 'alt') alt = +e.target.value; if (k === 'scn') A.set({ scn: e.target.value }, 'donnees'); render(); };
    $('dCards').onclick = e => {
      const vb = e.target.closest('.dvar [data-v]'); if (vb) { cv[vb.parentElement.dataset.c] = vb.dataset.v; render(); return; }
      const m = e.target.closest('[data-map],[data-anim],[data-cmp],[data-ask]'); if (!m) return;
      const id = m.dataset.map || m.dataset.anim || m.dataset.cmp || m.dataset.ask, c = CARDS.find(x => x.id === id), ctx = { v: cv[id] || c.v };
      if (m.dataset.ask) { U.assistant(true); const q = c.ask(ctx); $('qIn').value = q; $('qIn').focus(); return; }
      const dep = isDep(lieu) ? lieu : S.dep, depAlt = A.byCode[dep].alts.includes(alt) ? alt : S.alt;
      if (m.dataset.cmp) { S.cmp = { A: { ti: A.NY + 3, scn: 'RCP4.5', var: ctx.v, rep: 'abs', stat: 'moy', lisse: false }, B: { ti: A.NY + 3, scn: 'RCP8.5', var: ctx.v, rep: 'abs', stat: 'moy', lisse: false }, split: .5, vue: 'rideau', preset: ctx.v === 'jours' ? 1 : -1 }; U.go('carte'); U.compare(true); A.set({ dep, alt: depAlt, cmp: S.cmp }, 'donnees'); return; }
      U.go('carte'); if (S.mode === 'comparer') U.compare(false);
      A.set({ dep, alt: depAlt, ...c.map(ctx) }, 'donnees');
      if (m.dataset.anim) U.animSeuil();
    };
    $('dAdv').ontoggle = () => { if ($('dAdv').open) L.open(); };
  };
  A.on((p) => { if (!$('donnees').hidden && ('scn' in p || 'seuil' in p || 'expert' in p)) render(); });
  return D;
})();
