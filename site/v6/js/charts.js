/* Alpes 2100 : graphiques SVG légers, redimensionnés à la taille réelle de leur boîte */
window.C = (function () {
  const C = {}, A = window.A;
  const tip = () => document.getElementById('tip');
  A.tip = (e, h) => { const t = tip(); t.innerHTML = h; t.style.opacity = 1; const r = t.getBoundingClientRect(); let x = e.clientX + 14, y = e.clientY + 14; if (x + r.width > innerWidth - 8) x = e.clientX - r.width - 14; if (y + r.height > innerHeight - 8) y = e.clientY - r.height - 14; t.style.left = x + 'px'; t.style.top = y + 'px'; };
  A.untip = () => { tip().style.opacity = 0; };
  const reg = new WeakMap();
  C.mount = (el, fn) => {
    const svg = el.querySelector('svg') || el.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'svg'));
    const run = () => { const W = svg.clientWidth, H = svg.clientHeight; if (W > 10 && H > 10) fn(svg, W, H); };
    // l'observateur redessine toujours le dernier état demandé (en v6.4, il rejouait le premier dessin à l'ouverture d'un panneau)
    if (!reg.has(el)) { const o = {}; o.ro = new ResizeObserver(() => o.run()); reg.set(el, o); o.run = run; o.ro.observe(svg); }
    reg.get(el).run = run; run();
  };
  C.nice = (lo, hi, n = 5) => { const span = hi - lo || 1, st = Math.pow(10, Math.floor(Math.log10(span / n))), err = span / n / st, s = st * (err >= 7.5 ? 10 : err >= 3.5 ? 5 : err >= 1.5 ? 2 : 1); const a = Math.floor(lo / s) * s, b = Math.ceil(hi / s) * s, t = []; for (let v = a; v <= b + s / 2; v += s) t.push(+v.toFixed(6)); return { a, b, t }; };
  const ext = arrs => { let lo = Infinity, hi = -Infinity; arrs.forEach(a => a.forEach(v => { if (v != null && isFinite(v)) { lo = Math.min(lo, v); hi = Math.max(hi, v); } })); return lo === Infinity ? [0, 1] : [lo, hi]; };
  const pathOf = pts => { let d = '', on = false; pts.forEach(p => { if (!p) { on = false; return; } d += (on ? 'L' : 'M') + p[0].toFixed(1) + ',' + p[1].toFixed(1); on = true; }); return d; };
  C.pathOf = pathOf;
  const animate = svg => svg.querySelectorAll('path.draw').forEach(p => { try { p.style.setProperty('--len', Math.ceil(p.getTotalLength())); } catch (e) { } });

  /* Profil altitudinal : altitude en ordonnée */
  C.profile = (el, o) => C.mount(el, (svg, W, H) => {
    const m = { l: 46, r: 12, t: 8, b: 30 }, alts = o.alts;
    let [lo, hi] = ext(o.series.flatMap(s => [s.v, ...(s.band || [])]));
    if (o.zero !== false) lo = Math.min(lo, 0);
    const nx = C.nice(lo, hi, W < 300 ? 3 : 5), a0 = alts[0] - 50, a1 = alts[alts.length - 1] + 50;
    const X = v => m.l + (v - nx.a) / (nx.b - nx.a) * (W - m.l - m.r), Y = a => H - m.b - (a - a0) / (a1 - a0) * (H - m.t - m.b);
    let g = '';
    nx.t.forEach(v => g += `<line class="gr" x1="${X(v)}" x2="${X(v)}" y1="${m.t}" y2="${H - m.b}"/><text x="${X(v)}" y="${H - m.b + 15}" text-anchor="middle">${A.nf(v)}</text>`);
    for (let a = Math.ceil(a0 / 500) * 500; a <= a1; a += 500) g += `<text x="${m.l - 6}" y="${Y(a) + 4}" text-anchor="end">${A.nf(a)} m</text><line class="gr" x1="${m.l}" x2="${W - m.r}" y1="${Y(a)}" y2="${Y(a)}"/>`;
    if (o.xlab) g += `<text x="${(m.l + W - m.r) / 2}" y="${H - 2}" text-anchor="middle">${A.esc(o.xlab)}</text>`;
    if (o.vline != null && o.vline >= nx.a && o.vline <= nx.b) g += `<line x1="${X(o.vline)}" x2="${X(o.vline)}" y1="${m.t}" y2="${H - m.b}" stroke="var(--ink)" stroke-dasharray="3 3" opacity=".5"/><text x="${X(o.vline) + 4}" y="${m.t + 10}" class="lbl">${A.esc(o.vlab || '')}</text>`;
    o.series.forEach(s => { if (s.band) g += `<path d="${pathOf(alts.map((a, i) => s.band[1][i] == null ? null : [X(s.band[1][i]), Y(a)]))}L${alts.slice().reverse().map((a, j) => { const i = alts.length - 1 - j; return s.band[0][i] == null ? '' : X(s.band[0][i]).toFixed(1) + ',' + Y(a).toFixed(1); }).filter(Boolean).join('L')}Z" fill="${s.c}" opacity=".14"/>`; });
    o.series.forEach(s => g += `<path class="${o.anim && !s.dash ? 'draw' : ''}" d="${pathOf(alts.map((a, i) => s.v[i] == null ? null : [X(s.v[i]), Y(a)]))}" fill="none" stroke="${s.c}" stroke-width="${s.w || 2}" ${s.dash ? 'stroke-dasharray="5 4"' : ''} stroke-linejoin="round"/>`);
    if (o.sel != null && alts.includes(o.sel)) { const y = Y(o.sel); g += `<line x1="${m.l}" x2="${W - m.r}" y1="${y}" y2="${y}" stroke="var(--ink)" opacity=".35"/>`; o.series.forEach(s => { const v = s.v[alts.indexOf(o.sel)]; if (v != null) g += `<circle cx="${X(v)}" cy="${y}" r="4" fill="${s.c}" stroke="var(--solid)" stroke-width="1.5"/>`; }); }
    g += `<line id="hx" x1="${m.l}" x2="${W - m.r}" y1="-9999" y2="-9999" stroke="var(--mute)" pointer-events="none"/><rect class="hit" x="${m.l}" y="${m.t}" width="${W - m.l - m.r}" height="${H - m.t - m.b}" fill="transparent"/>`;
    svg.innerHTML = g; animate(svg);
    const near = e => { const r = svg.getBoundingClientRect(), a = a0 + (H - m.b - (e.clientY - r.top)) / (H - m.t - m.b) * (a1 - a0); return alts.reduce((p, c) => Math.abs(c - a) < Math.abs(p - a) ? c : p); };
    const hit = svg.querySelector('.hit'), hx = svg.querySelector('#hx');
    hit.onmousemove = e => { const a = near(e), i = alts.indexOf(a); hx.setAttribute('y1', Y(a)); hx.setAttribute('y2', Y(a)); A.tip(e, `<b>${A.nf(a)} m</b><br>` + o.series.map(s => `<span style="color:${s.c}">■</span> ${A.esc(s.n)} : ${A.nf(s.v[i], o.d ?? 0)}${s.band ? ` <span class="m">(${A.nf(s.band[0][i], o.d ?? 0)} à ${A.nf(s.band[1][i], o.d ?? 0)})</span>` : ''}`).join('<br>') + (o.unit ? `<div class="m">${A.esc(o.unit)}</div>` : '')); };
    hit.onmouseleave = () => { A.untip(); hx.setAttribute('y1', -9999); hx.setAttribute('y2', -9999); };
    if (o.onPick) hit.onclick = e => o.onPick(near(e));
  });

  /* Série temporelle (années) avec tendance et moyenne mobile */
  C.series = (el, o) => C.mount(el, (svg, W, H) => {
    const m = { l: 44, r: o.rlab ? 92 : 12, t: 10, b: 24 }, xs = o.x;
    let [lo, hi] = ext(o.series.map(s => s.v)); if (o.zero) lo = Math.min(lo, 0);
    const ny = C.nice(lo, hi, 4), X = v => m.l + (v - xs[0]) / (xs[xs.length - 1] - xs[0]) * (W - m.l - m.r), Y = v => H - m.b - (v - ny.a) / (ny.b - ny.a) * (H - m.t - m.b);
    let g = '';
    ny.t.forEach(v => g += `<line class="gr" x1="${m.l}" x2="${W - m.r}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${m.l - 6}" y="${Y(v) + 4}" text-anchor="end">${A.nf(v, o.d ?? 0)}</text>`);
    for (let y = Math.ceil(xs[0] / 10) * 10; y <= xs[xs.length - 1]; y += (W < 360 ? 20 : 10)) g += `<text x="${X(y)}" y="${H - 6}" text-anchor="middle">${y}</text>`;
    if (o.shade) g += `<rect x="${X(o.shade[0])}" y="${m.t}" width="${X(o.shade[1]) - X(o.shade[0])}" height="${H - m.t - m.b}" fill="var(--line)" opacity=".6"/><text x="${X(o.shade[0]) + 4}" y="${m.t + 11}">${A.esc(o.shade[2] || '')}</text>`;
    o.series.forEach(s => {
      if (s.type === 'bar') { const bw = Math.max(1, (W - m.l - m.r) / xs.length - 1.5); s.v.forEach((v, i) => { if (v == null) return; const y0 = Y(Math.max(ny.a, 0)), y = Y(v); g += `<rect x="${X(xs[i]) - bw / 2}" y="${Math.min(y, y0)}" width="${bw}" height="${Math.abs(y0 - y)}" rx="1" fill="${s.c}" opacity="${s.op ?? .55}"/>`; }); }
      else g += `<path class="${o.anim && !s.dash ? 'draw' : ''}" d="${pathOf(xs.map((x, i) => s.v[i] == null ? null : [X(x), Y(s.v[i])]))}" fill="none" stroke="${s.c}" stroke-width="${s.w || 2}" ${s.dash ? 'stroke-dasharray="5 4"' : ''}/>`;
      if (s.lab && o.rlab) { const li = s.v.map((v, i) => v == null ? -1 : i).filter(i => i >= 0).pop(); if (li != null && li >= 0) g += `<text x="${W - m.r + 6}" y="${Y(s.v[li]) + 4}" style="fill:${s.c};font-weight:600">${A.esc(s.lab)}</text>`; }
    });
    if (o.mark != null) g += `<line x1="${X(o.mark)}" x2="${X(o.mark)}" y1="${m.t}" y2="${H - m.b}" stroke="var(--ink)" opacity=".5"/>`;
    g += `<line id="vx" y1="${m.t}" y2="${H - m.b}" x1="-9999" x2="-9999" stroke="var(--mute)" pointer-events="none"/><rect class="hit" x="${m.l}" y="${m.t}" width="${W - m.l - m.r}" height="${H - m.t - m.b}" fill="transparent"/>`;
    svg.innerHTML = g; animate(svg);
    const hit = svg.querySelector('.hit'), vx = svg.querySelector('#vx');
    const near = e => { const r = svg.getBoundingClientRect(), x = xs[0] + (e.clientX - r.left - m.l) / (W - m.l - m.r) * (xs[xs.length - 1] - xs[0]); let bi = 0; xs.forEach((v, i) => { if (Math.abs(v - x) < Math.abs(xs[bi] - x)) bi = i; }); return bi; };
    hit.onmousemove = e => { const i = near(e); vx.setAttribute('x1', X(xs[i])); vx.setAttribute('x2', X(xs[i])); A.tip(e, `<b>${o.xfmt ? o.xfmt(xs[i]) : xs[i]}</b><br>` + o.series.filter(s => !s.notip).map(s => `<span style="color:${s.c}">■</span> ${A.esc(s.n)} : ${A.nf(s.v[i], o.d ?? 0)}`).join('<br>') + (o.unit ? `<div class="m">${A.esc(o.unit)}</div>` : '')); };
    hit.onmouseleave = () => { A.untip(); vx.setAttribute('x1', -9999); vx.setAttribute('x2', -9999); };
    if (o.onPick) hit.onclick = e => o.onPick(xs[near(e)]);
  });

  /* Trajectoire : passé annuel UERRA puis moyennes de modèles (points + Q10-Q90) */
  C.traj = (el, o) => C.mount(el, (svg, W, H) => {
    const m = { l: 42, r: 10, t: 12, b: 24 }, x0 = 1960, x1 = 2100;
    const vals = [o.past, ...o.groups.flatMap(g => g.pts.flatMap(p => [p.v, p.lo, p.hi]))];
    let [lo, hi] = ext([o.past, o.groups.flatMap(g => g.pts.flatMap(p => [p.lo, p.hi, p.v]))]); if (o.zero) lo = Math.min(lo, 0);
    const ny = C.nice(lo, hi, 4), X = v => m.l + (v - x0) / (x1 - x0) * (W - m.l - m.r), Y = v => H - m.b - (v - ny.a) / (ny.b - ny.a) * (H - m.t - m.b);
    let g = `<rect x="${X(2014.5)}" y="${m.t}" width="${X(2020.5) - X(2014.5)}" height="${H - m.t - m.b}" fill="var(--line)" opacity=".7"/>`;
    ny.t.forEach(v => g += `<line class="gr" x1="${m.l}" x2="${W - m.r}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${m.l - 6}" y="${Y(v) + 4}" text-anchor="end">${A.nf(v, o.d ?? 0)}</text>`);
    [1970, 1990, 2010, 2030, 2050, 2070, 2090].forEach(y => g += `<text x="${X(y)}" y="${H - 6}" text-anchor="middle">${y}</text>`);
    g += `<path class="${o.anim ? 'draw' : ''}" d="${pathOf(o.years.map((y, i) => o.past[i] == null ? null : [X(y), Y(o.past[i])]))}" fill="none" stroke="var(--mute)" stroke-width="1.2" opacity=".8"/>`;
    if (o.roll) g += `<path d="${pathOf(o.years.map((y, i) => o.roll[i] == null ? null : [X(y), Y(o.roll[i])]))}" fill="none" stroke="var(--ink)" stroke-width="2"/>`;
    o.groups.forEach((gr, k) => {
      const off = (k - (o.groups.length - 1) / 2) * 2.2;
      g += `<path d="${pathOf(gr.pts.map(p => p.v == null ? null : [X(p.x + off), Y(p.v)]))}" fill="none" stroke="${gr.c}" stroke-width="1.5" stroke-dasharray="3 3"/>`;
      gr.pts.forEach(p => { if (p.v == null) return; g += `<line x1="${X(p.x + off)}" x2="${X(p.x + off)}" y1="${Y(p.lo)}" y2="${Y(p.hi)}" stroke="${gr.c}" stroke-width="2" opacity=".45"/><circle cx="${X(p.x + off)}" cy="${Y(p.v)}" r="${p.sel ? 5.5 : 4}" fill="${gr.c}" stroke="var(--solid)" stroke-width="1.5"/>`; });
    });
    if (o.markYear != null) g += `<line x1="${X(o.markYear)}" x2="${X(o.markYear)}" y1="${m.t}" y2="${H - m.b}" stroke="var(--ink)" opacity=".55"/>`;
    g += `<rect class="hit" x="${m.l}" y="${m.t}" width="${W - m.l - m.r}" height="${H - m.t - m.b}" fill="transparent"/>`;
    svg.innerHTML = g; animate(svg);
    svg.querySelector('.hit').onmousemove = e => {
      const r = svg.getBoundingClientRect(), x = x0 + (e.clientX - r.left - m.l) / (W - m.l - m.r) * (x1 - x0);
      if (x <= 2016) { const i = Math.max(0, Math.min(o.years.length - 1, Math.round(x - o.years[0]))); A.tip(e, `<b>Saison ${A.saison(o.years[i])}</b><br>UERRA : ${A.nf(o.past[i], o.d ?? 0)}${o.roll && o.roll[i] != null ? `<br>moyenne mobile 10 ans : ${A.nf(o.roll[i], o.d ?? 0)}` : ''}<div class="m">${A.esc(o.unit || '')}</div>`); }
      else { const p0 = o.groups[0].pts.reduce((p, c) => Math.abs(c.x - x) < Math.abs(p.x - x) ? c : p); A.tip(e, `<b>${A.esc(p0.lab)}</b><br>` + o.groups.map(gr => { const p = gr.pts.find(q => q.x === p0.x); return p && p.v != null ? `<span style="color:${gr.c}">■</span> ${A.esc(gr.n)} : ${A.nf(p.v, o.d ?? 0)} <span class="m">(Q10 ${A.nf(p.lo, o.d ?? 0)}, Q90 ${A.nf(p.hi, o.d ?? 0)})</span>` : ''; }).filter(Boolean).join('<br>') + `<div class="m">${A.esc(o.unit || '')}</div>`); }
    };
    svg.querySelector('.hit').onmouseleave = A.untip;
    if (o.onPick) svg.querySelector('.hit').onclick = e => { const r = svg.getBoundingClientRect(); o.onPick(x0 + (e.clientX - r.left - m.l) / (W - m.l - m.r) * (x1 - x0)); };
  });

  /* Nuage de points avec droite de régression */
  C.scatter = (el, o) => C.mount(el, (svg, W, H) => {
    const m = { l: 50, r: 14, t: 10, b: 38 };
    const [xl, xh] = ext([o.pts.map(p => p.x)]), [yl, yh] = ext([o.pts.map(p => p.y)]);
    const nx = C.nice(xl, xh, W < 400 ? 4 : 6), ny = C.nice(yl, yh, 5);
    const X = v => m.l + (v - nx.a) / (nx.b - nx.a) * (W - m.l - m.r), Y = v => H - m.b - (v - ny.a) / (ny.b - ny.a) * (H - m.t - m.b);
    let g = '';
    nx.t.forEach(v => g += `<line class="gr" x1="${X(v)}" x2="${X(v)}" y1="${m.t}" y2="${H - m.b}"/><text x="${X(v)}" y="${H - m.b + 15}" text-anchor="middle">${A.nf(v, o.dx ?? 0)}</text>`);
    ny.t.forEach(v => g += `<line class="gr" x1="${m.l}" x2="${W - m.r}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${m.l - 6}" y="${Y(v) + 4}" text-anchor="end">${A.nf(v, o.dy ?? 0)}</text>`);
    g += `<text x="${(m.l + W - m.r) / 2}" y="${H - 4}" text-anchor="middle" class="lbl">${A.esc(o.xl)}</text><text transform="translate(12,${(m.t + H - m.b) / 2}) rotate(-90)" text-anchor="middle" class="lbl">${A.esc(o.yl)}</text>`;
    (o.fits || []).forEach(f => { const xa = Math.max(nx.a, f.x0 ?? nx.a), xb = Math.min(nx.b, f.x1 ?? nx.b); g += `<line x1="${X(xa)}" x2="${X(xb)}" y1="${Y(f.a + f.b * xa)}" y2="${Y(f.a + f.b * xb)}" stroke="${f.c || 'var(--ink)'}" stroke-width="2" ${f.dash ? 'stroke-dasharray="6 4"' : ''}/>`; });
    o.pts.forEach((p, i) => g += `<circle data-i="${i}" cx="${X(p.x).toFixed(1)}" cy="${Y(p.y).toFixed(1)}" r="${p.r || 4}" fill="${p.c}" fill-opacity="${p.op ?? .75}" stroke="var(--solid)" stroke-width="1"/>`);
    svg.innerHTML = g;
    svg.onmousemove = e => { const c = e.target.closest('circle[data-i]'); if (!c) return A.untip(); A.tip(e, o.tipf(o.pts[+c.dataset.i])); };
    svg.onmouseleave = A.untip;
  });

  /* Matrice colorée */
  C.heat = (el, o) => C.mount(el, (svg, W, H) => {
    const m = { l: o.ml || 120, r: 8, t: o.mt || 22, b: 8 }, nr = o.rows.length, nc = o.cols.length;
    const cw = (W - m.l - m.r) / nc, rh = (H - m.t - m.b) / nr;
    let g = '';
    o.cols.forEach((c, j) => { if (nc < 30 || j % Math.ceil(nc / 14) === 0) g += `<text x="${m.l + (j + .5) * cw}" y="${m.t - 7}" text-anchor="middle">${A.esc(c)}</text>`; });
    o.rows.forEach((r, i) => { g += `<text x="${m.l - 6}" y="${m.t + (i + .5) * rh + 4}" text-anchor="end" class="${o.selRow === i ? 'lbl' : ''}">${A.esc(r)}</text>`; o.cols.forEach((c, j) => { const v = o.v[i][j]; g += `<rect data-i="${i}" data-j="${j}" x="${(m.l + j * cw + .5).toFixed(1)}" y="${(m.t + i * rh + .5).toFixed(1)}" width="${Math.max(.5, cw - 1).toFixed(1)}" height="${Math.max(.5, rh - 1).toFixed(1)}" rx="1.5" fill="${v == null ? 'var(--line)' : A.col(o.sc, v)}"/>`; if (o.text && v != null && cw > 34 && rh > 15) g += `<text x="${m.l + (j + .5) * cw}" y="${m.t + (i + .5) * rh + 4}" text-anchor="middle" style="fill:${Math.abs(v) > (o.sc.d[1] - o.sc.d[0]) * .32 + (o.sc.mid ?? o.sc.d[0]) - (o.sc.mid ?? 0) ? '#fff' : '#1d2630'};font-size:11px;pointer-events:none">${A.nf(v, o.d ?? 0)}</text>`; }); });
    svg.innerHTML = g;
    svg.onmousemove = e => { const r = e.target.closest('rect[data-i]'); if (!r) return A.untip(); const i = +r.dataset.i, j = +r.dataset.j; A.tip(e, o.tipf(i, j, o.v[i][j])); };
    svg.onmouseleave = A.untip;
    if (o.onPick) svg.onclick = e => { const r = e.target.closest('rect[data-i]'); if (r) o.onPick(+r.dataset.i, +r.dataset.j); };
  });

  /* Barres horizontales */
  C.bars = (el, o) => C.mount(el, (svg, W, H) => {
    const m = { l: o.ml || 150, r: 56, t: 6, b: 18 }, n = o.rows.length, rh = (H - m.t - m.b) / n;
    let [lo, hi] = ext([o.rows.flatMap(r => r.v)]); lo = Math.min(0, lo); hi = Math.max(0, hi);
    const nx = C.nice(lo, hi, 4), X = v => m.l + (v - nx.a) / (nx.b - nx.a) * (W - m.l - m.r);
    let g = ''; nx.t.forEach(v => g += `<line class="gr" x1="${X(v)}" x2="${X(v)}" y1="${m.t}" y2="${H - m.b}"/><text x="${X(v)}" y="${H - 4}" text-anchor="middle">${A.nf(v)}</text>`);
    o.rows.forEach((r, i) => {
      const y = m.t + i * rh, k = r.v.length, bh = Math.min(16, (rh - 6) / k);
      g += `<text x="${m.l - 8}" y="${y + rh / 2 + 4}" text-anchor="end" class="${r.sel ? 'lbl' : ''}">${A.esc(r.n)}</text>`;
      const last = r.v.reduce((m, v, j) => v == null ? m : j, -1);
      r.v.forEach((v, j) => { if (v == null) return; const yy = y + (rh - bh * k) / 2 + j * bh; g += `<rect data-i="${i}" data-j="${j}" x="${Math.min(X(0), X(v))}" y="${yy + 1}" width="${Math.abs(X(v) - X(0))}" height="${bh - 2}" rx="2" fill="${(r.c || o.c)[j]}"/>`; if (o.allLabels || j === last) g += `<text x="${Math.max(X(0), X(v)) + 4}" y="${yy + bh / 2 + 3}" style="fill:var(--ink)">${A.nf(v, o.d ?? 0)}${A.esc(o.u || '')}</text>`; });
    });
    svg.innerHTML = g;
    svg.onmousemove = e => { const r = e.target.closest('rect[data-i]'); if (!r) return A.untip(); const i = +r.dataset.i, j = +r.dataset.j; A.tip(e, o.tipf(i, j)); };
    svg.onmouseleave = A.untip;
  });
  return C;
})();
