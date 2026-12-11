
/* ============================================================
   Vertical profile: sounding (Stüve / Skew-T), hodograph, winds table
   ============================================================ */
function ensureOverlay(c) { let o = c.nextElementSibling; if (!o || !o.classList.contains('ov')) { o = document.createElement('canvas'); o.className = 'ov'; o.style.cssText = 'position:absolute;left:0;top:0;pointer-events:none'; c.after(o); } return o; }
const sideBySide = () => getComputedStyle($('.prof-grid')).gridTemplateColumns.split(' ').length > 1;
function renderProfile() {
  const D = st.D; if (!D) return;
  const sl = $('#hSlider'); sl.max = D.N - 1; sl.value = st.sel;
  $('#hLabel').textContent = D.tz.full(D.t[st.sel]);
  renderWT(); renderSnd();
}
function renderSnd() {
  const D = st.D, c = $('#snd'); if (!D) return;
  const W = c.parentElement.clientWidth || 600, narrow = W < 560;
  let H = clamp(Math.round(W * (narrow ? 1.18 : 0.72)), 400, 640);
  // side by side with the winds table: match its height (the table stretches if the diagram is taller)
  const tb = $('#wtbl'), ww = $('#wtWrap');
  if (tb && ww && c.offsetParent && sideBySide()) { tb.style.height = 'auto'; const th = tb.offsetHeight; tb.style.height = ''; if (th > H) H = Math.min(th, 960); }
  const x = sizeCanvas(c, W, H); const ov = ensureOverlay(c); sizeCanvas(ov, W, H);
  const P = D.prof[st.sel];
  $('#sndTitle').textContent = (S.sndMode === 'stuve' ? 'Stüve Diagram' : 'Skew-T Log-P') + ' · ' + D.tz.dh(D.t[st.sel]);
  x.clearRect(0, 0, W, H);
  if (!P || P.length < 3) { x.font = FONT(500, 13); x.fillStyle = CV['--muted']; x.textAlign = 'center'; x.fillText('No upper-air data for this model and hour.', W / 2, H / 2); st.snd = null; renderSummary(); return; }
  const sfc = P[0]; const ps = ok(sfc.p) ? sfc.p : P[1].p;
  const pB = Math.min(1050, Math.ceil((ps + 20) / 10) * 10), pT = S.sndTop;
  // layout: [cloud strip][hPa][ thermo plot ][ wind panel ][shear][labels]
  const CLw = narrow ? 18 : 30, padL = CLw + (narrow ? 32 : 44);
  const wpW = narrow ? 58 : 118, shW = narrow ? 9 : 12, lbW = narrow ? 0 : 74;
  const padR = 8 + wpW + 6 + shW + (lbW ? 8 + lbW : 4);
  const plotL = padL, plotR = W - padR, plotT = 10, plotB = H - (S.u2 ? 40 : 30), pw = plotR - plotL, phh = plotB - plotT;
  const wpL = plotR + 8, wpR = wpL + wpW, shX = wpR + 6, lbX = shX + shW + 8;
  const k = 0.2857, kB = Math.pow(pB, k), kT = Math.pow(pT, k);
  const yy = p => S.sndMode === 'stuve' ? (kB - Math.pow(p, k)) / (kB - kT) : Math.log(pB / p) / Math.log(pB / pT);
  const Y = p => plotB - yy(p) * phh;
  const inR = P.filter(q => q.p >= pT - 1 || q.sfc);
  let lo = Infinity, hi = -Infinity; inR.forEach(q => { lo = Math.min(lo, ok(q.td) ? q.td : q.t); hi = Math.max(hi, q.t); });
  let span = Math.max(44, hi - lo + 16), Tmin = lo - 8, skew = 0;
  if (S.sndMode === 'skewt') { skew = span * phh / pw; let l2 = Infinity, h2 = -Infinity; inR.forEach(q => { const yv = yy(q.p || ps); l2 = Math.min(l2, (ok(q.td) ? q.td : q.t) + skew * yv); h2 = Math.max(h2, q.t + skew * yv); }); Tmin = l2 - 6; span = Math.max(span, h2 - l2 + 12); }
  const XT = (t, p) => plotL + ((t + skew * yy(p)) - Tmin) / span * pw;
  st.snd = { P, ps, pB, pT, Y, XT, yy, plotL, plotR, plotT, plotB, W, H, kB, kT };
  const pAt = ft => { const q = at(P, D.elev + ft * 0.3048); return q && ok(q.p) ? q.p : NaN; };
  const pOf = q => q.sfc ? ps : q.p;
  // ---------- thermodynamic plot ----------
  x.fillStyle = CV['--surface']; x.fillRect(plotL, plotT, pw, phh);
  x.save(); x.beginPath(); x.rect(plotL, plotT, pw, phh); x.clip();
  const pPath = (fnT, p0, p1, step) => { x.beginPath(); let f = true; for (let p = p0; p >= p1 - 0.01; p -= step) { const t = fnT(p); if (!ok(t)) continue; const px = XT(t, p), py = Y(p); if (f) { x.moveTo(px, py); f = false; } else x.lineTo(px, py); } x.stroke(); };
  x.strokeStyle = CV['--grid']; x.lineWidth = 1;
  for (let p = 1050; p >= pT; p -= 50) { if (p > pB) continue; const y = Math.round(Y(p)) + .5; x.beginPath(); x.moveTo(plotL, y); x.lineTo(plotR, y); x.stroke(); }
  x.strokeStyle = isDark() ? 'rgba(235,98,99,.28)' : 'rgba(220,60,61,.22)';
  for (let th = 220; th <= 480; th += 10) pPath(p => TH.dryT(th, p), pB, pT, 10);
  x.strokeStyle = isDark() ? 'rgba(0,168,136,.35)' : 'rgba(0,140,110,.26)'; x.setLineDash([5, 3]);
  for (let t0 = Math.floor((Tmin - 10) / 4) * 4; t0 <= Tmin + span + 4; t0 += 4) { if (t0 > 40) break; const path = TH.moistPath(t0, pB, pT, -10); x.beginPath(); path.forEach(([t, p], j) => { const px = XT(t, p), py = Y(p); if (j) x.lineTo(px, py); else x.moveTo(px, py); }); x.stroke(); }
  x.strokeStyle = isDark() ? 'rgba(106,171,241,.45)' : 'rgba(35,112,205,.35)'; x.setLineDash([2, 3]);
  [0.4, 1, 2, 4, 7, 10, 16, 24].forEach(w => pPath(p => TH.tFromW(w / 1000, p), pB, Math.max(pT, 500), 10));
  x.setLineDash([]);
  const step = 10; const v0 = Math.floor(U.t(Tmin - skew - 20) / step) * step, v1 = U.t(Tmin + span + 10);
  for (let v = v0; v <= v1; v += step) { const tc = U.tInv(v); const fz = Math.abs(tc) < 0.01; x.strokeStyle = fz ? CV['--s-fz'] : CV['--grid-strong']; x.lineWidth = fz ? 1.6 : 1; x.beginPath(); x.moveTo(XT(tc, pB), Y(pB)); x.lineTo(XT(tc, pT), Y(pT)); x.stroke(); }
  if (S.units.temp === 'F') { x.strokeStyle = CV['--s-fz']; x.lineWidth = 1.6; x.beginPath(); x.moveTo(XT(0, pB), Y(pB)); x.lineTo(XT(0, pT), Y(pT)); x.stroke(); }
  x.fillStyle = CV['--surface-3']; x.globalAlpha = .75; x.fillRect(plotL, Y(ps), pw, plotB - Y(ps) + 1); x.globalAlpha = 1;
  if (ok(sfc.t) && ok(sfc.td)) {
    const lcl = TH.lcl(sfc.t, sfc.td, ps), th = TH.theta(sfc.t, ps);
    x.strokeStyle = CV['--muted']; x.lineWidth = 1.4; x.setLineDash([4, 3]); x.beginPath(); x.moveTo(XT(sfc.t, ps), Y(ps));
    for (let p = ps; p >= Math.max(lcl.p, pT); p -= 5) x.lineTo(XT(TH.dryT(th, p), p), Y(p));
    if (lcl.p > pT) TH.moistPath(lcl.t, lcl.p, pT, -5).forEach(([t, p]) => x.lineTo(XT(t, p), Y(p)));
    x.stroke(); x.setLineDash([]);
    if (lcl.p > pT && lcl.p < ps) { const ly = Y(lcl.p), lx = XT(lcl.t, lcl.p); x.strokeStyle = CV['--text']; x.lineWidth = 1.5; x.beginPath(); x.moveTo(lx - 8, ly); x.lineTo(lx + 8, ly); x.stroke(); haloText(x, 'LCL', lx + 11, ly, CV['--text'], 'left', FONT(700, 10)); }
  }
  const prof = (key, color) => { x.strokeStyle = color; x.lineWidth = 2.4; x.lineJoin = 'round'; x.beginPath(); let f = true; inR.forEach(q => { const v = q[key]; const p = pOf(q); if (!ok(v) || !ok(p)) return; const px = XT(v, p), py = Y(p); if (f) { x.moveTo(px, py); f = false; } else x.lineTo(px, py); }); x.stroke(); };
  prof('td', CV['--s-dew']); prof('t', CV['--s-temp']);
  x.restore();
  // exit / open lines across thermo plot and wind panel
  [[S.exitFt, 'Exit'], [S.deployFt, 'Open']].forEach(([ft, t]) => { const p = pAt(ft); if (!ok(p) || p < pT) return; const y = Y(p); x.strokeStyle = CV['--text']; x.globalAlpha = .35; x.setLineDash([6, 4]); x.beginPath(); x.moveTo(plotL, y); x.lineTo(wpR, y); x.stroke(); x.setLineDash([]); x.globalAlpha = 1; haloText(x, t + ' ' + kAft(ft), plotR - 6, y - 8, CV['--text'], 'right', FONT(700, 10)); });
  x.strokeStyle = CV['--muted']; x.lineWidth = 2; x.beginPath(); x.moveTo(plotL, Y(ps)); x.lineTo(wpR, Y(ps)); x.stroke();
  haloText(x, (narrow ? 'Sfc ' : 'Surface ') + fAft(D.loc.elevFt) + ' MSL · ' + Math.round(ps) + ' hPa', plotL + 6, Y(ps) - 9, CV['--text'], 'left', FONT(700, narrow ? 9.5 : 10.5));
  x.strokeStyle = CV['--border-strong']; x.lineWidth = 1; x.strokeRect(plotL + .5, plotT + .5, pw - 1, phh - 1);
  // left axis
  x.font = FONT(500, 10.5); x.fillStyle = CV['--faint']; x.textAlign = 'right'; x.textBaseline = 'middle';
  for (let p = 1050; p >= pT; p -= 50) { if (p > pB) continue; x.fillText(String(p), plotL - 6, Y(p)); }
  if (!narrow) { x.save(); x.translate(CLw + 8, plotT + phh / 2); x.rotate(-Math.PI / 2); x.textAlign = 'center'; x.fillText('hPa', 0, 0); x.restore(); }
  // bottom axis (primary, with secondary unit underneath)
  x.textAlign = 'center'; x.textBaseline = 'top';
  for (let v = v0; v <= v1; v += step) { const tc = U.tInv(v); const px = XT(tc, pB); if (px < plotL + 8 || px > plotR - 8) continue; const fz = Math.abs(tc) < .01; x.font = FONT(500, 10.5); x.fillStyle = fz ? CV['--s-fz'] : CV['--faint']; x.fillText(Math.round(v) + '°', px, plotB + 5); if (S.u2) { x.font = FONT(500, 9); x.fillStyle = CV['--faint']; x.globalAlpha = .8; x.fillText(U2.t(tc).replace(/°[CF]/, '°'), px, plotB + 18); x.globalAlpha = 1; } }
  x.font = FONT(600, 10); x.textAlign = 'right'; x.fillStyle = CV['--faint']; x.fillText(U.tU() + (S.u2 ? ' / ' + (S.units.temp === 'F' ? '°C' : '°F') : ''), plotR, plotB + (S.u2 ? 29 : 18));
  // cloud strip
  x.font = FONT(600, narrow ? 9 : 10); x.fillStyle = CV['--faint']; x.textAlign = 'center'; x.textBaseline = 'top'; x.fillText(narrow ? 'Cld' : 'Cloud', CLw / 2 + 2, plotB + 5);
  for (let j = 1; j < P.length; j++) { const q = P[j]; if (q.p < pT || !ok(q.cc)) continue; const pu = j + 1 < P.length ? P[j + 1].p : q.p - 12, pd = pOf(P[j - 1]); const ya = Y((q.p + Math.max(pu, pT)) / 2), yb = Y((q.p + pd) / 2); const w = q.cc / 100 * (CLw - 5); x.fillStyle = 'rgba(' + CV['--cloud'] + ',' + (0.25 + 0.65 * q.cc / 100) + ')'; x.fillRect(CLw - w, ya, w, Math.max(1, yb - ya - 1)); }
  x.strokeStyle = CV['--grid-strong']; x.beginPath(); x.moveTo(CLw + .5, plotT); x.lineTo(CLw + .5, plotB); x.stroke();
  // ---------- wind speed, direction and shear panel ----------
  const lv = inR.filter(q => ok(q.ws) && ok(pOf(q)));
  const maxS = Math.max(10, ...lv.map(q => U.w(q.ws))) * 1.08; const sTicks = niceTicks(0, maxS, narrow ? 2 : 3); const sMax = sTicks[sTicks.length - 1] >= maxS ? sTicks[sTicks.length - 1] : sTicks[sTicks.length - 1] + (sTicks[1] - sTicks[0]);
  const SX = v => wpL + v / sMax * wpW;
  x.fillStyle = CV['--surface']; x.fillRect(wpL, plotT, wpW, phh);
  x.fillStyle = CV['--surface-3']; x.globalAlpha = .75; x.fillRect(wpL, Y(ps), wpW, plotB - Y(ps) + 1); x.globalAlpha = 1;
  x.strokeStyle = CV['--grid']; x.lineWidth = 1; x.font = FONT(500, 10); x.textAlign = 'center'; x.textBaseline = 'top';
  sTicks.concat(sMax > sTicks[sTicks.length - 1] ? [sMax] : []).forEach(v => { const px = Math.round(SX(v)) + .5; x.beginPath(); x.moveTo(px, plotT); x.lineTo(px, plotB); x.stroke(); if (px > wpR - 9) return; x.fillStyle = CV['--faint']; x.font = FONT(500, 10); x.fillText(String(Math.round(v)), px, plotB + 5); if (S.u2) { x.font = FONT(500, 9); x.globalAlpha = .8; x.fillText(U2.w(U.wInv(v)).split(' ')[0], px, plotB + 18); x.globalAlpha = 1; } });
  x.font = FONT(600, 10); x.fillStyle = CV['--faint']; x.textAlign = 'center'; x.fillText(U.wU() + (S.u2 ? ' / ' + U2.wU() : ''), wpL + wpW / 2, plotB + (S.u2 ? 29 : 18));
  x.strokeStyle = CV['--s-wind']; x.lineWidth = 2; x.lineJoin = 'round'; x.beginPath(); lv.forEach((q, j) => { const px = SX(U.w(q.ws)), py = Y(pOf(q)); if (j) x.lineTo(px, py); else x.moveTo(px, py); }); x.stroke();
  let lastY = Infinity;
  lv.forEach(q => { const px = SX(U.w(q.ws)), py = Y(pOf(q)); x.fillStyle = CV['--s-wind']; x.beginPath(); x.arc(px, py, 2.4, 0, Math.PI * 2); x.fill(); if (lastY - py >= 18 || q.sfc) { x.strokeStyle = CV['--s-press']; x.fillStyle = CV['--s-press']; x.lineWidth = 2; drawArrow(x, px, py, (q.wd + 180) % 360, narrow ? 7 : 10); lastY = py; } });
  x.strokeStyle = CV['--border-strong']; x.lineWidth = 1; x.strokeRect(wpL + .5, plotT + .5, wpW - 1, phh - 1);
  // shear bar: vector change per 1,000 ft between adjacent levels
  const shearCol = s => s < 5 ? CV['--good'] : s < 10 ? '#9cc93a' : s < 15 ? CV['--warn'] : CV['--bad'];
  for (let j = 1; j < lv.length; j++) { const a = lv[j - 1], b = lv[j]; const dzFt = (b.z - a.z) * 3.28084; if (dzFt <= 0) continue; const sh = Math.hypot(b.u - a.u, b.v - a.v) / dzFt * 1000; const ya = Y(pOf(b)), yb = Y(pOf(a)); x.fillStyle = shearCol(sh); x.fillRect(shX, ya, shW, Math.max(1, yb - ya)); }
  x.strokeStyle = CV['--border-strong']; x.strokeRect(shX + .5, plotT + .5, shW - 1, phh - 1);
  if (!narrow) { x.save(); x.font = FONT(600, 9); x.fillStyle = CV['--faint']; x.textAlign = 'left'; x.textBaseline = 'top'; x.fillText('Shear', shX - 2, plotB + 5); x.restore(); }
  // altitude labels (AGL, MSL, secondary)
  if (lbW) {
    let span2 = (zAtP(P, pT) - D.elev) * 3.28084; if (!ok(span2)) span2 = (P[P.length - 1].z - D.elev) * 3.28084;
    const as = metric() ? (span2 > 16000 ? 1200 / 0.3048 : 600 / 0.3048) : (span2 > 16000 ? 4000 : 2000);
    x.textBaseline = 'middle'; x.textAlign = 'left';
    for (let ft = as; ft < span2; ft += as) {
      const p = pAt(ft); if (!ok(p)) continue; const y = Y(p);
      x.strokeStyle = CV['--grid-strong']; x.beginPath(); x.moveTo(shX + shW, y); x.lineTo(lbX - 3, y); x.stroke();
      x.font = FONT(700, 10); x.fillStyle = CV['--text']; x.fillText(kAft(ft) + ' AGL', lbX, y - (S.u2 ? 10 : 5));
      x.font = FONT(500, 9.5); x.fillStyle = CV['--muted']; x.fillText(kAft(ft + D.loc.elevFt) + ' MSL', lbX, y + (S.u2 ? 1 : 6));
      if (S.u2) { x.fillStyle = CV['--faint']; x.font = FONT(500, 9); x.fillText(U2.aFt(ft), lbX, y + 12); }
    }
  }
  renderSummary();
}
function sndHover(e) {
  const s2 = st.snd, D = st.D; if (!s2 || !D) return; const c = $('#snd'), ov = ensureOverlay(c);
  const r = c.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top; const x = ov.getContext('2d'); const dpr = Math.min(window.devicePixelRatio || 1, 2.5); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, s2.W, s2.H);
  if (mx < s2.plotL || mx > s2.plotR || my < s2.plotT || my > s2.plotB) return;
  const f = (s2.plotB - my) / (s2.plotB - s2.plotT); const p = S.sndMode === 'stuve' ? Math.pow(s2.kB - f * (s2.kB - s2.kT), 1 / 0.2857) : s2.pB / Math.exp(f * Math.log(s2.pB / s2.pT));
  if (p > s2.ps) return; const z = zAtP(s2.P, p); const q = ok(z) ? at(s2.P, z) : null; if (!q) return;
  x.strokeStyle = CV['--text']; x.globalAlpha = .6; x.setLineDash([3, 3]); x.beginPath(); x.moveTo(s2.plotL, my); x.lineTo(s2.plotR, my); x.stroke(); x.setLineDash([]); x.globalAlpha = 1;
  [[q.t, CV['--s-temp']], [q.td, CV['--s-dew']]].forEach(([t, col]) => { if (!ok(t)) return; x.fillStyle = col; x.beginPath(); x.arc(s2.XT(t, p), my, 4, 0, Math.PI * 2); x.fill(); });
  const lines = [kAft((z - D.elev) * 3.28084) + ' AGL · ' + kAft(z * 3.28084) + ' MSL · ' + Math.round(p) + ' hPa', 'T ' + fT(q.t) + '  Td ' + fT(q.td) + '  RH ' + (ok(q.rh) ? Math.round(q.rh) + '%' : '-'), fDir(q.wd) + ' ' + fW(q.ws) + '  Cloud ' + (ok(q.cc) ? Math.round(q.cc) + '%' : '-')];
  x.font = FONT(600, 11); const bw = Math.max(...lines.map(l => x.measureText(l).width)) + 16, bh = 54; const bxx = s2.plotR - bw - 8, byy = s2.plotT + 8;
  x.fillStyle = CV['--surface']; x.strokeStyle = CV['--border-strong']; x.lineWidth = 1; x.beginPath(); if (x.roundRect) x.roundRect(bxx, byy, bw, bh, 6); else x.rect(bxx, byy, bw, bh); x.fill(); x.stroke();
  x.fillStyle = CV['--text']; x.textAlign = 'left'; x.textBaseline = 'top'; lines.forEach((l, j) => { x.font = FONT(j ? 500 : 700, 11); x.fillText(l, bxx + 8, byy + 7 + j * 15); });
}
// Hodograph in the meteoblue style: rings every 5 (mph or kt), eight spokes with degree labels.
// A point's position is the wind vector, so the rim label shows the direction the wind comes from.
function renderHodo() {
  const D = st.D, c = $('#hodo'); if (!D || !c || !c.offsetParent) return;
  const par = c.parentElement, cs = getComputedStyle(par), W = Math.max(120, par.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight));
  const H = clamp(Math.round(W * 0.86), 130, 230); const x = sizeCanvas(c, W, H); x.clearRect(0, 0, W, H);
  const P = D.prof[st.sel]; const pts = [];
  const ht = $('#hodoHr'); if (ht) ht.textContent = D.tz.dh(D.t[st.sel]);
  const hStep = metric() ? 100 / 0.3048 : 250;
  for (let k = 0, ft = 0; ft <= S.tableTopFt + 1; k++, ft = k * hStep) { const q = at(P, D.elev + Math.max(ft, 8) * 0.3048); if (q && ok(q.u)) pts.push({ ft, u: q.u, v: q.v, ws: q.ws }); }
  if (pts.length < 3) { x.font = FONT(500, 11); x.fillStyle = CV['--muted']; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('No upper-air data', W / 2, H / 2); return; }
  const cx = W / 2, cy = H / 2, R = Math.max(30, Math.min(W / 2 - 25, H / 2 - 11));
  let step = { mph: 5, kt: 5, kmh: 10, ms: 2 }[S.units.wind] || 5;
  const mx = Math.max(step * 2, ...pts.map(p => U.w(p.ws)));
  let rmax = Math.ceil(mx * 1.02 / step) * step; if (rmax / step > 10) { step *= 2; rmax = Math.ceil(mx * 1.02 / step) * step; }
  const sc = R / rmax, gap = step * sc;
  // spokes every 45 degrees, rings every step
  x.strokeStyle = CV['--grid']; x.lineWidth = 1;
  for (let a = 0; a < 360; a += 45) { const t = a * Math.PI / 180; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.sin(t) * R, cy - Math.cos(t) * R); x.stroke(); }
  for (let r = step; r <= rmax + 0.01; r += step) { x.strokeStyle = r >= rmax - 0.01 ? CV['--border-strong'] : CV['--grid-strong']; x.beginPath(); x.arc(cx, cy, r * sc, 0, Math.PI * 2); x.stroke(); }
  // ring labels along the 360 spoke (every ring, or every other ring when they get close)
  const every = gap < 10 ? 2 : 1; x.font = FONT(600, 8.5); x.fillStyle = CV['--faint']; x.textAlign = 'right'; x.textBaseline = 'middle';
  for (let r = step, k = 1; r <= rmax + 0.01; r += step, k++) if (k % every === 0) haloText(x, String(r), cx - 2, cy + r * sc - Math.min(gap / 2, 5), CV['--faint'], 'right', FONT(600, 8.5));
  // degree labels on every spoke (where the wind comes from)
  x.font = FONT(600, 9); x.fillStyle = CV['--muted'];
  [[0, '180°'], [45, '225°'], [90, '270°'], [135, '315°'], [180, '360°'], [225, '45°'], [270, '90°'], [315, '135°']].forEach(([a, t]) => {
    const r = a * Math.PI / 180, sx = Math.sin(r), sy = -Math.cos(r), lx = cx + sx * (R + 4), ly = cy + sy * (R + 6);
    x.textAlign = Math.abs(sx) < 0.2 ? 'center' : sx > 0 ? 'left' : 'right'; x.textBaseline = Math.abs(sy) < 0.2 ? 'middle' : sy > 0 ? 'top' : 'bottom'; x.fillText(t, lx, ly + (Math.abs(sy) < 0.2 ? 0 : sy > 0 ? -3 : 3));
  });
  // trace: canopy, freefall, above exit; surface dot like meteoblue
  const px = p => cx + U.w(p.u) * sc, py = p => cy - U.w(p.v) * sc;
  const zone = ft => ft <= S.deployFt ? CV['--s-dew'] : ft <= S.exitFt ? CV['--s-wind'] : CV['--faint'];
  x.lineWidth = 2.2; x.lineCap = 'round'; x.lineJoin = 'round';
  for (let j = 1; j < pts.length; j++) { x.strokeStyle = zone(pts[j].ft); x.beginPath(); x.moveTo(px(pts[j - 1]), py(pts[j - 1])); x.lineTo(px(pts[j]), py(pts[j])); x.stroke(); }
  x.fillStyle = CV['--s-temp']; x.beginPath(); x.arc(px(pts[0]), py(pts[0]), 3.6, 0, Math.PI * 2); x.fill();
  [[S.exitFt, 'Exit'], [S.deployFt, 'Open']].forEach(([ft, t]) => { const q = at(P, D.elev + ft * 0.3048); if (!q || !ok(q.u)) return; const pp = { u: q.u, v: q.v }; x.fillStyle = CV['--surface']; x.strokeStyle = CV['--text']; x.lineWidth = 1.6; x.beginPath(); x.arc(px(pp), py(pp), 3.6, 0, Math.PI * 2); x.fill(); x.stroke(); haloText(x, t, px(pp) + 6, py(pp) + 7, CV['--text'], 'left', FONT(700, 9)); });
}
function cloudTop(P, elev, baseM) {
  if (!ok(baseM) || !P || P.length < 3) return NaN;
  const topZ = P[P.length - 1].z; let last = NaN;
  for (let z = elev + baseM; z <= topZ; z += 50) { const q = at(P, z); if (!q) break; if (q.cc >= 35) last = z - elev; else if (ok(last)) break; }
  return last;
}
function stormRisk(cape, li, wc) {
  if (ok(wc) && wc >= 95) return 'Forecast by model';
  if (!ok(cape) && !ok(li)) return '-';
  const c = ok(cape) ? cape : 0, l = ok(li) ? li : 10;
  if (c >= 1500 || l <= -4) return 'High (est.)'; if (c >= 500 || l <= -1) return 'Moderate (est.)'; if (c >= 100 || l <= 2) return 'Low (est.)'; return 'Very low (est.)';
}
function renderSummary() {
  const D = st.D, el = $('#sumList'); if (!D) { el.innerHTML = ''; $('#sumSub').textContent = 'For the selected hour'; return; }
  const i = st.sel, s = D.s, d = D.der[i], P = D.prof[i], L = D.loc;
  const ctop = cloudTop(P, D.elev, d.base);
  const agl = m => ok(m) ? fAm(m) + ' AGL' + sec(U2.aFt(m * 3.28084) + ' · ' + fAft(m * 3.28084 + L.elevFt) + ' MSL') : '-';
  const rows = [
    ['Location altitude', fAft(L.elevFt) + ' MSL' + sec(U2.aFt(L.elevFt))],
    ['2 m temperature', hT(s.temperature_2m[i])],
    ['2 m relative humidity', ok(s.relative_humidity_2m[i]) ? Math.round(s.relative_humidity_2m[i]) + '%' : '-'],
    ['Dew point', hT(s.dew_point_2m[i])],
    ['Temp / dew spread', ok(s.temperature_2m[i]) && ok(s.dew_point_2m[i]) ? (S.units.temp === 'F' ? Math.round((s.temperature_2m[i] - s.dew_point_2m[i]) * 1.8) + ' °F' : Math.round(s.temperature_2m[i] - s.dew_point_2m[i]) + ' °C') : '-'],
    ['Convective cloud base (LCL)', agl(d.lcl)],
    ['Model cloud base', ok(d.base) ? agl(d.base) : 'None below ' + esc(kAft(Math.max(S.exitFt + 3000, 8000)))],
    ['Model cloud top', ok(ctop) ? agl(ctop) : '-'],
    ['Model ceiling (≥ 5/8)', ok(d.ceil) ? agl(d.ceil) : 'None'],
    ['CAPE', ok(s.cape[i]) ? Math.round(s.cape[i]) + ' J/kg' : '-'],
    ['Lifted index', ok(s.lifted_index[i]) ? s.lifted_index[i].toFixed(1) : '-'],
    ['Convective inhibition', ok(s.convective_inhibition[i]) ? Math.round(s.convective_inhibition[i]) + ' J/kg' : '-'],
    D.mbx && ok(D.mbx.thunder[i]) ? ['Thunderstorm probability', Math.round(D.mbx.thunder[i]) + '%<span class="u2">Meteoblue</span>'] : ['Thunderstorm risk', esc(stormRisk(s.cape[i], s.lifted_index[i], s.weather_code[i]))],
    ...(D.mbx ? [
      ['Convective cloud base (Meteoblue)', ok(D.mbx.ccbp[i]) ? (ok(zAtP(P, D.mbx.ccbp[i])) ? agl(zAtP(P, D.mbx.ccbp[i]) - D.elev) : Math.round(D.mbx.ccbp[i]) + ' hPa') : 'None'],
      ['Convective cloud top (Meteoblue)', ok(D.mbx.cctp[i]) ? (ok(zAtP(P, D.mbx.cctp[i])) ? agl(zAtP(P, D.mbx.cctp[i]) - D.elev) : Math.round(D.mbx.cctp[i]) + ' hPa') : 'None'],
      ['Convective updraft', ok(D.mbx.updraft[i]) ? D.mbx.updraft[i].toFixed(1) + ' m/s<span class="u2">' + Math.round(D.mbx.updraft[i] * 196.85) + ' ft/min</span>' : '-'],
      ['Helicity', ok(D.mbx.helicity[i]) ? Math.round(D.mbx.helicity[i]) + ' m²/s²' : '-'],
      ['K-index', ok(D.mbx.kindex[i]) ? D.mbx.kindex[i].toFixed(1) : '-'],
      ['Fog probability', ok(D.mbx.fog[i]) ? Math.round(D.mbx.fog[i]) + '%' : '-']
    ] : []),
    ['PBL height', ok(s.boundary_layer_height[i]) ? hAm(s.boundary_layer_height[i]) : '-'],
    ['Freezing level', ok(d.fz) ? (d.fz < 30 ? 'Surface' : agl(d.fz)) : '-'],
    ['10 m wind', ok(s.wind_speed_10m[i]) ? fDir(s.wind_direction_10m[i]) + ' ' + hW(s.wind_speed_10m[i]) : '-'],
    ['10 m gust', hW(s.wind_gusts_10m[i])],
    ['MSL pressure', hP(s.pressure_msl[i])],
    ['Altimeter (QNH)', hP(d.alt)],
    ['Station pressure (QFE)', hP(s.surface_pressure[i])],
    ['Pressure altitude', hAft(d.pa)],
    ['Density altitude', hAft(d.da)],
    ['Air density', ok(d.rho) ? d.rho.toFixed(3) + ' kg/m³<span class="u2">' + Math.round(d.rho / 1.225 * 100) + '% of std</span>' : '-'],
    ['Visibility', hVis(s.visibility[i])],
    ['Precipitation (1 h)', fPr(s.precipitation[i]) + (ok(s.precipitation_probability[i]) ? ' · ' + Math.round(s.precipitation_probability[i]) + '%' : '') + sec(U2.pr(s.precipitation[i]))],
    ['Cloud total / L / M / H', [s.cloud_cover[i], s.cloud_cover_low[i], s.cloud_cover_mid[i], s.cloud_cover_high[i]].map(v => ok(v) ? Math.round(v) : '-').join(' / ') + '%'],
    ['Uppers, exit to open', d.drift ? fDir(d.drift.avgFrom) + ' ' + hW(d.drift.avgKn) : '-'],
    ['Freefall drift (est.)', d.drift ? fD(d.drift.distM) + ' to ' + card16(d.drift.brgTo) + sec(U2.d(d.drift.distM)) : '-']
  ];
  $('#sumSub').textContent = D.tz.full(D.t[i]) + ' · ' + (st.mbInfo ? 'surface: Meteoblue mLM, upper air: ' : '') + modelName(omModel()) + ' via Open-Meteo';
  const lead = v => { const m = /^([\s\S]*?)(<span class="u2">[\s\S]*?<\/span>)([\s\S]*)$/.exec(v); return m ? m[2] + '<span class="pv">' + m[1] + m[3] + '</span>' : v; };
  el.innerHTML = '<dl class="sumlist">' + rows.map(([k, v]) => '<div><dt title="' + esc(k.replace(/<[^>]+>/g, '')) + '">' + k + '</dt><dd>' + lead(String(v)) + '</dd></div>').join('') + '</dl>' +
    '<div class="tiny faint" style="margin-top:8px">LCL is estimated from the surface temperature and dew point spread (about 125 m per °C, 228 ft per °F). Model cloud base, top and ceiling scan the upper-air model cloud profile.' + (D.mbx ? ' Thunderstorm probability, convective cloud base and top, updraft, helicity, K-index and fog come from Meteoblue; convective heights are converted from Meteoblue pressure levels using the upper-air profile.' : ' Thunderstorm risk is estimated from CAPE and lifted index.') + '</div>';
}
function renderWT() {
  const D = st.D; if (!D) return; const P = D.prof[st.sel], d = D.der[st.sel];
  const rows = tableAlts();
  const fzFt = ok(d.fz) ? d.fz * 3.28084 : NaN;
  let h = '<thead><tr><th>' + U.aU() + ' AGL</th><th>MSL</th><th>Wind</th><th>Speed</th><th>Temp</th><th>Cloud</th></tr></thead><tbody>';
  rows.forEach((ft, j) => {
    const q = ft === 0 ? P[0] : at(P, D.elev + ft * 0.3048); const ff = ft >= S.deployFt - 1 && ft <= S.exitFt + 1;
    const fz = ok(fzFt) && fzFt >= ft && fzFt < (rows[j - 1] != null ? rows[j - 1] : Infinity) && ft > 0;
    const cc = q && ok(q.cc) ? Math.round(q.cc) : null;
    h += '<tr class="' + (ff ? 'ff' : '') + (fz ? ' fz' : '') + '"><td><b>' + (ft === 0 ? 'Surface' : esc(fAft(ft, false))) + '</b>' + (ft ? sec(U2.aFt(ft)) : '') + '</td><td class="muted">' + esc(fAft(ft + D.loc.elevFt, false)) + '</td>' +
      '<td>' + (q && ok(q.wd) ? arrowSVG(q.wd) + ' ' + fDir(q.wd) : '-') + '</td><td><b>' + (q ? fW(q.ws, false) : '-') + '</b>' + (q && ok(q.ws) ? sec(U2.w(q.ws)) : '') + '</td><td>' + (q ? fT(q.t) : '-') + (q && ok(q.t) ? sec(U2.t(q.t)) : '') + '</td>' +
      '<td class="cl">' + (cc != null ? (cc >= 1 ? '<span class="cb" style="width:' + Math.max(2, cc * 0.3) + 'px"></span>' : '') + cc + '%' : '-') + '</td></tr>';
  });
  $('#wtbl').innerHTML = h + '</tbody>';
  $('#wtNote').textContent = U.wU() + ' · shaded rows = freefall · blue rule = freezing level';
}
function renderGrid() {
  const D = st.D, el = $('#gridWrap'); if (!el) return; if (!D) { el.innerHTML = '<div class="skel" style="height:300px"></div>'; return; }
  if (!D.hasUpper) { el.innerHTML = '<div class="empty">No upper-air data from ' + esc(modelName(omModel())) + '.</div>'; return; }
  const step = S.gridStep, n0 = nowIndex(D); let start = n0 - (D.lh[n0] % step); if (start < 0) start = 0;
  const ncol = step === 1 ? 36 : 24; const cols = []; for (let i = start; i < D.N && cols.length < ncol; i += step) cols.push(i);
  const alts = tableAlts();
  let h = '<table class="wg"><thead><tr><th></th>';
  let lastDay = ''; cols.forEach(i => { const o = D.tz.parts(D.t[i]); const dl = o.weekday; h += '<th class="' + (D.s.is_day[i] === 0 ? 'night' : '') + '">' + (dl !== lastDay ? '<div style="color:var(--text)">' + dl + '</div>' : '<div>&nbsp;</div>') + esc(D.tz.hShort(D.t[i])) + '</th>'; lastDay = dl; });
  h += '</tr></thead><tbody>';
  alts.forEach(a => {
    const ff = a >= S.deployFt - 1 && a <= S.exitFt + 1;
    h += '<tr><td class="rh' + (ff ? ' ffr' : '') + '">' + (a === 0 ? 'SFC' : esc(kAft(a))) + '</td>';
    cols.forEach(i => {
      const q = a === 0 ? D.prof[i][0] : at(D.prof[i], D.elev + a * 0.3048);
      if (!q || !ok(q.ws)) { h += '<td data-i="' + i + '" class="' + (i === st.sel ? 'sel' : '') + '">-</td>'; return; }
      const rgb = rampColor(isDark() ? W_RAMP_D : W_RAMP_L, q.ws); const lum = (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]);
      h += '<td data-i="' + i + '" class="' + (i === st.sel ? 'sel' : '') + '" style="background:rgb(' + rgb.map(Math.round).join(',') + ');color:' + (lum < 140 ? '#fff' : '#16181d') + '" title="' + esc(kAft(a) + ' AGL ' + fDir(q.wd) + ' ' + fW(q.ws) + ' (' + U2.w(q.ws) + '), ' + fT(q.t) + ' (' + U2.t(q.t) + ')') + '">' + arrowSVG(q.wd) + fW(q.ws, false) + '</td>';
    });
    h += '</tr>';
  });
  el.innerHTML = h + '</tbody></table><div class="tiny faint" style="margin-top:8px">' + esc(U.wU()) + ' · heights ' + esc(U.aU()) + ' AGL in ' + (metric() ? '300 m' : '1,000 ft') + ' steps · colors match the airgram wind scale · darker height labels = freefall band · hover a cell for secondary units</div>';
  $$('td[data-i]', el).forEach(td => td.onclick = () => select(+td.dataset.i, false));
}

/* ============================================================
   METAR / TAF
   ============================================================ */
function renderObs() {
  const el = $('#obsBody'), D = st.D;
  const tz = D ? D.tz : mkTZ(Intl.DateTimeFormat().resolvedOptions().timeZone);
  $('#metarId').value = st.metarStn || ''; $('#tafId').value = (st.taf && st.taf.id) || st.tafWant || '';
  let h = '';
  if (st.metar === null) h += '<div class="skel" style="height:150px"></div>';
  else if (st.metar.err) h += '<div class="empty">Could not load METAR for ' + esc(st.metarStn || '-') + ': ' + esc(st.metar.err) + '</div>';
  else if (!st.metar.list.length) h += '<div class="empty">No METAR from ' + esc(st.metarStn) + ' in the last 12 hours.</div>';
  else {
    const o = st.metar.list[0], M = parseMetar(o.raw);
    h += '<div class="metar-top"><span class="fc" style="background:' + CAT_COLOR[M.cat] + '">' + M.cat + '</span><b>' + esc(M.id) + '</b><span class="muted small">' + esc(tz.dh(o.time)) + ' local · ' + esc(ago(o.time)) + (M.auto ? ' · automated' : '') + '</span><span class="tiny faint" style="margin-left:auto">' + esc(st.metar.src) + '</span></div>';
    const sky = M.clouds.length ? M.clouds.map(c => c.cover + ' ' + kAft(c.base) + (c.type ? ' ' + c.type : '')).join(', ') : (M.clear ? 'Clear' : '-');
    const u2f = x => S.u2 && x ? '<span class="u2">' + x + '</span>' : '';
    const cell = (k, v, s2) => '<div><dt>' + k + '</dt><dd>' + u2f(s2) + '<span class="pv">' + v + '</span></dd></div>';
    h += '<div class="mwrap"><div class="mchart">' + metarSky(M, sky) + '</div><dl class="mlist">' +
      cell('Wind', (M.vrb ? 'VRB' : fDir(M.wd)) + ' ' + fW(M.ws) + (ok(M.wg) ? ' G' + fW(M.wg, false) : ''), U2.w(M.ws)) +
      cell('Visibility', ok(M.vis) ? (M.vis > 6 ? '10+ mi' : fVis(M.vis * 1609.344)) : '-') +
      cell('Ceiling', isFinite(M.ceil) ? fAft(M.ceil) : M.clear ? 'None, sky clear' : 'None', isFinite(M.ceil) ? U2.aFt(M.ceil) : '') +
      cell('Temp / dew', fT(M.t) + ' / ' + fT(M.td), U2.t(M.t) + ' / ' + U2.t(M.td)) +
      cell('Altimeter', ok(M.altIn) ? fP(M.altIn / 0.02953) : '-', ok(M.altIn) ? U2.p(M.altIn / 0.02953) : '') +
      cell('Weather', esc(M.wx.length ? wxDecode(M.wx) : 'No precip, fog or haze')) + '</dl></div>';
    h += '<div class="raw">' + esc(o.raw) + '</div>';
    if (st.metar.decoded) h += '<div class="tiny faint" style="margin-top:6px">NWS does not publish the raw METAR text for this station, so this line is rebuilt from the NWS decoded observation. Remarks are not included.</div>';
    if (st.metar.list.length > 1) {
      h += '<details style="margin-top:10px"><summary class="small" style="cursor:pointer;font-weight:600">Last ' + st.metar.list.length + ' observations</summary><div class="scroll" style="margin-top:8px"><table class="tbl"><thead><tr><th>Local</th><th>Cat</th><th>Wind</th><th>Vis</th><th>Sky</th><th>T / Td</th><th>Alt</th></tr></thead><tbody>' +
        st.metar.list.map(r => { const m = parseMetar(r.raw); return '<tr><td>' + esc(tz.hm(r.time)) + '</td><td><span style="color:' + CAT_COLOR[m.cat] + ';font-weight:700">' + m.cat + '</span></td><td>' + (m.vrb ? 'VRB' : fDir(m.wd)) + ' ' + fW(m.ws, false) + (ok(m.wg) ? 'G' + fW(m.wg, false) : '') + '</td><td>' + (ok(m.vis) ? (m.vis > 6 ? '10+' : m.vis.toFixed(m.vis < 3 ? 1 : 0)) : '-') + '</td><td>' + esc(m.clouds.map(c => c.cover + kAft(c.base)).join(' ') || (m.clear ? 'CLR' : '-')) + '</td><td>' + fT(m.t, false) + ' / ' + fT(m.td, false) + '</td><td>' + (ok(m.altIn) ? fP(m.altIn / 0.02953, false) : '-') + '</td></tr>'; }).join('') +
        '</tbody></table></div></details>';
    }
  }
  h += '<div style="height:1px;background:var(--border);margin:12px 0 4px"></div>';
  if (st.taf === null) h += '<div class="skel" style="height:40px"></div>';
  else if (!st.taf.id) h += '<div class="small muted">No TAF found for ' + esc((st.tafCands || []).join(', ') || 'nearby airports') + '. Enter another station in the TAF box.</div>';
  else {
    const T = parseTaf(st.taf.raw); const t0 = T.from, t1 = T.to;
    h += '<div class="metar-top" style="margin-top:8px"><b>TAF ' + esc(T.id) + '</b><span class="muted small">' + (ok(t0) ? 'Valid ' + esc(tz.dh(t0)) + ' to ' + esc(tz.dh(t1)) : '') + '</span><span class="tiny faint" style="margin-left:auto">' + esc(st.taf.src) + '</span></div>';
    if (ok(t0) && ok(t1) && t1 > t0) {
      const pct = t => clamp((t - t0) / (t1 - t0) * 100, 0, 100);
      h += '<div class="taf-tl">' + T.groups.filter(g => g.type === 'BASE' || g.type === 'FM').map(g => { const a = pct(g.from), b = pct(g.to); return '<div class="seg2" style="left:' + a + '%;width:' + (b - a) + '%;background:' + CAT_COLOR[g.cat] + '" title="' + esc(tz.dh(g.from) + ' ' + g.cat) + '">' + (b - a > 9 ? g.cat : '') + '</div>'; }).join('') +
        T.groups.filter(g => g.type !== 'BASE' && g.type !== 'FM' && ok(g.from)).map(g => { const a = pct(g.from), b = pct(g.to); return '<div class="ov2" style="left:' + a + '%;width:' + Math.max(1, b - a) + '%;background:' + CAT_COLOR[g.cat] + '" title="' + esc(g.type + ' ' + tz.dh(g.from) + ' to ' + tz.dh(g.to)) + '">' + esc(g.type) + '</div>'; }).join('') + '</div>';
    }
    h += '<div class="scroll"><table class="tbl"><thead><tr><th>Group</th><th>From (local)</th><th>Wind</th><th>Vis</th><th>Sky</th><th>Wx</th></tr></thead><tbody>' +
      T.groups.map(g => '<tr><td><span style="color:' + CAT_COLOR[g.cat] + ';font-weight:700">●</span> ' + esc(g.type === 'BASE' ? 'Initial' : g.type) + '</td><td>' + (ok(g.from) ? esc(tz.dh(g.from)) : '-') + '</td><td>' + (g.ws != null ? (g.vrb ? 'VRB' : fDir(g.wd)) + ' ' + fW(g.ws, false) + (ok(g.wg) ? 'G' + fW(g.wg, false) : '') : '') + '</td><td>' + (g.vis != null ? (g.vis > 6 ? '6+' : g.vis.toFixed(g.vis < 3 ? 1 : 0)) : '') + '</td><td>' + esc(g.clouds.map(c => c.cover + kAft(c.base)).join(' ') || (g.clear ? 'SKC' : '')) + '</td><td>' + esc(g.wx.join(' ')) + '</td></tr>').join('') +
      '</tbody></table></div>';
    if (st.metarStn && T.id !== st.metarStn) h += '<div class="tiny faint" style="margin-top:6px">TAF is for ' + esc(T.id) + ', not the dropzone field. Conditions can differ.</div>';
  }
  el.innerHTML = h;
  $$('[data-copy]', el).forEach(b => b.onclick = async () => { try { await navigator.clipboard.writeText(b.dataset.copy); toast('Copied'); } catch (e) { toast('Copy is blocked here. Select the text instead.'); } });
  $('#obsSub').textContent = st.metarStn ? 'METAR ' + st.metarStn + (st.taf && st.taf.id ? ' · TAF ' + st.taf.id : '') : 'Observed and forecast airport weather';
}

function metarSky(M, skyText) {
  const bw = ($('#obsBody').clientWidth || 600) - 32, VW = clamp(Math.round(bw > 470 ? bw - 222 : bw), 240, 900), VH = 214, pl = 46, pr = 92, pt = 10, pb = 20, pw = VW - pl - pr, ph = VH - pt - pb;
  const lay = M.clouds.filter(c => ok(c.base)), hiFt = lay.length ? Math.max(...lay.map(c => c.base)) : 0;
  const top = Math.max(S.airTopFt, Math.ceil(hiFt * 1.12 / 1000) * 1000);
  const Y = ft => pt + ph - ft / top * ph;
  let g = '';
  niceTicks(0, U.a(top), 5).forEach(v => { const ft = U.aInv(v); if (ft > top + 1) return; const y = Y(ft).toFixed(1); g += '<line class="gl" x1="' + pl + '" x2="' + (VW - 6) + '" y1="' + y + '" y2="' + y + '"/><text class="ax" x="' + (pl - 6) + '" y="' + y + '" dy="4" text-anchor="end">' + (v === 0 ? '0 ' + U.aU() : kAft(ft)) + '</text>'; });
  let jl = '';   // exit and opening lines under the clouds, their labels on top
  [[S.exitFt, 'Exit'], [S.deployFt, 'Open']].forEach(([ft, t]) => { if (ft >= top) return; const y = Y(ft).toFixed(1); g += '<line class="jl" x1="' + pl + '" x2="' + (VW - pr + 4) + '" y1="' + y + '" y2="' + y + '"/>'; jl += '<text class="jt" x="' + (pl + 4) + '" y="' + y + '" dy="-3">' + t + ' ' + kAft(ft) + '</text>'; });
  const cloud = (cx, yb, sc) => '<g class="cl" transform="translate(' + (cx - 25 * sc).toFixed(1) + ' ' + (yb - 26 * sc).toFixed(1) + ') scale(' + sc + ')"><circle cx="13" cy="16" r="9"/><circle cx="25" cy="11" r="11"/><circle cx="37" cy="15" r="8"/><rect x="5" y="15" width="40" height="11" rx="5.5"/></g>';
  const full = Math.max(4, Math.round(pw / 30)), COUNT = { FEW: Math.max(1, Math.round(full * 0.22)), SCT: Math.max(2, Math.round(full * 0.45)), BKN: Math.max(3, Math.round(full * 0.72)), OVC: full + 1 };
  let pills = [], lastPy = Infinity;
  lay.slice().sort((a, b) => a.base - b.base).forEach((c, j) => {
    const yb = Y(c.base), cig = isFinite(M.ceil) && c.base === M.ceil;
    if (c.cover === 'VV') g += '<rect class="vv" x="' + pl + '" y="' + yb.toFixed(1) + '" width="' + pw + '" height="' + (Y(0) - yb).toFixed(1) + '"/>';
    else { const n = COUNT[c.cover] || 2, sc = 0.6 + (j % 2) * 0.08; for (let k = 0; k < n; k++) { const off = n >= full ? 0 : (j % 2 ? 0.5 : 0.25); g += cloud(pl + ((k + off) / n) * pw + (n >= full ? pw / n / 2 : 0), yb, sc); } }
    let py = yb - 8; if (lastPy - py < 21) py = lastPy - 21; lastPy = py;
    pills.push('<g class="pill' + (cig ? ' cig' : '') + '"><rect x="' + (VW - pr + 8) + '" y="' + (py - 9).toFixed(1) + '" width="' + (pr - 12) + '" height="18" rx="9"/><text x="' + (VW - pr + 8 + (pr - 12) / 2) + '" y="' + py.toFixed(1) + '" dy="4" text-anchor="middle"><tspan class="b">' + c.cover + '</tspan> ' + Math.round(U.a(c.base)).toLocaleString() + (c.type ? ' ' + c.type : '') + '</text></g>');
  });
  if (!lay.length) g += '<text class="clr" x="' + (pl + pw / 2) + '" y="' + (pt + ph / 2) + '" text-anchor="middle">' + (M.clear ? (/CLR/.test(M.raw) ? 'Clear below ' + fAft(12000) + ' (automated)' : 'Sky clear') : 'No cloud layers reported') + '</text>';
  return '<div class="sky" role="img" aria-label="Sky: ' + esc(skyText) + '"><svg viewBox="0 0 ' + VW + ' ' + VH + '" width="' + VW + '" height="' + VH + '" aria-hidden="true">' + g + jl + pills.join('') + '</svg></div>';
}

/* ============================================================
   Map with spot estimate
   ============================================================ */
function renderMap() {
  if (MAP_BETA) return renderSpot();
  const el = $('#map'); const L0 = window.L;
  if (!L0) { el.innerHTML = '<div class="empty">The map library could not load. Check your connection.</div>'; return; }
  const loc = st.loc; if (!loc) return;
  if (!st.map) {
    st.map = L0.map(el, { zoomControl: true, scrollWheelZoom: false });
    st.mapLayers = {
      sat: L0.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: 'Imagery &copy; Esri' }),
      map: L0.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap contributors' })
    };
    st.mapGroup = L0.layerGroup().addTo(st.map);
    if (window.ResizeObserver) new ResizeObserver(debounce(() => st.map && st.map.invalidateSize(), 120)).observe(el);
  }
  Object.entries(st.mapLayers).forEach(([k, l]) => { if (k === S.mapLayer) { if (!st.map.hasLayer(l)) l.addTo(st.map); } else if (st.map.hasLayer(l)) st.map.removeLayer(l); });
  const g = st.mapGroup; g.clearLayers();
  const acc = CV['--accent'];
  const ctr = [loc.lat, loc.lon];
  L0.circleMarker(ctr, { radius: 7, color: '#fff', weight: 2, fillColor: acc, fillOpacity: 1 }).bindTooltip(esc(loc.name), { direction: 'top', offset: [0, -6] }).addTo(g);
  if (st.stnPos && hav(loc.lat, loc.lon, st.stnPos.lat, st.stnPos.lon) > 300) L0.circleMarker([st.stnPos.lat, st.stnPos.lon], { radius: 5, color: '#fff', weight: 1.5, fillColor: '#5d636d', fillOpacity: 1 }).bindTooltip('METAR ' + esc(st.stnPos.id), { direction: 'top' }).addTo(g);
  const D = st.D; let bounds = [ctr]; let sub = 'Estimated exit point and jump run for the selected hour';
  if (D) {
    const d = D.der[st.sel], dr = d.drift;
    if (dr && dr.distM > 20) {
      const ex = dest(loc.lat, loc.lon, (dr.brgTo + 180) % 360, dr.distM);
      L0.polyline([ctr, ex], { color: '#ffffff', weight: 4, opacity: .8 }).addTo(g);
      L0.polyline([ctr, ex], { color: acc, weight: 2.5, dashArray: '6 5' }).addTo(g);
      L0.circleMarker(ex, { radius: 7, color: acc, weight: 3, fillColor: '#fff', fillOpacity: 1 }).bindTooltip('Exit point est. ' + esc(fD(dr.distM)) + ' upwind', { permanent: true, direction: 'right', offset: [10, 0], className: 'spot-lbl' }).addTo(g);
      const hd = dr.avgFrom; const a = dest(ex[0], ex[1], (hd + 180) % 360, 1609), b = dest(ex[0], ex[1], hd, 900);
      L0.polyline([a, b], { color: '#ffffff', weight: 5, opacity: .75 }).addTo(g);
      L0.polyline([a, b], { color: '#16181d', weight: 2.5 }).addTo(g);
      const tip = dest(b[0], b[1], (hd + 180) % 360, 160), l1 = dest(tip[0], tip[1], (hd + 90) % 360, 70), l2 = dest(tip[0], tip[1], (hd + 270) % 360, 70);
      L0.polygon([b, l1, l2], { color: '#16181d', weight: 1, fillColor: '#16181d', fillOpacity: 1 }).addTo(g);
      L0.marker(a, { icon: L0.divIcon({ className: '', html: '<div class="spot-lbl">Jump run ' + fDir(hd) + '</div>', iconAnchor: [0, 10] }) }).addTo(g);
      bounds = [ctr, ex, a, b];
      sub = D.tz.dh(D.t[st.sel]) + ': uppers ' + fW(dr.avgKn) + ' from ' + fDir(dr.avgFrom) + ', exit about ' + fD(dr.distM) + ' upwind of the DZ';
    }
  }
  $('#mapSub').textContent = sub;
  const key = loc.id + '|' + S.mapLayer;
  if (st.mapKey !== loc.id) { st.mapKey = loc.id; st.map.setView(ctr, 14); }
  if (bounds.length > 1) { const bb = L0.latLngBounds(bounds.slice(0, 2)).pad(0.25); if (!st.map.getBounds().contains(bb)) st.map.fitBounds(bb, { maxZoom: 15 }); }
  setTimeout(() => st.map.invalidateSize(), 50);
  return key;
}

/* ============================================================
   Spot planner (preview builds only, MAP_BETA): landing target, jump run,
   exit offsets in 0.1 mi steps, freefall drift path from exit to opening
   ============================================================ */
const MI = 1609.344;
const dayKey = () => { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
const r1 = v => Math.round(v * 10) / 10;
const angDiff = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
// Saved per dropzone. Target and runway axis are kept; jump run choice and offsets reset each day.
function spotGet(loc) {
  const all = store.get('jw.spot', {}); let s = Object.assign({}, all[loc.id] || {});
  if (s.day !== dayKey()) s = { tLat: s.tLat, tLon: s.tLon, axis: s.axis, mode: s.mode === 'manual' ? null : s.mode, day: dayKey() };
  const pre = PRESETS.find(p => p.id === loc.id);
  if (!ok(s.axis) && pre && ok(pre.jrAxis)) s.axis = pre.jrAxis;
  if (!s.mode) s.mode = ok(s.axis) ? 'axis' : 'uppers';
  return s;
}
function spotSet(loc, patch) { const all = store.get('jw.spot', {}); all[loc.id] = Object.assign(spotGet(loc), patch, { day: dayKey() }); store.set('jw.spot', all); }
function driftPath(P, elev) {
  const top = S.exitFt, bot = S.deployFt; if (!P || P.length < 3 || top <= bot) return null;
  const vT = S.fallMph * 1.46667; let sx = 0, sy = 0; const pts = [{ ft: top, x: 0, y: 0 }];
  for (let ft = top; ft > bot; ft -= 100) {
    const q = at(P, elev + (ft - 50) * 0.3048); if (!q || !ok(q.u)) return null;
    const v = (top - ft) < 1000 ? Math.max(60, vT * 0.6) : vT, dt = 100 / v; sx += q.u * dt; sy += q.v * dt;
    pts.push({ ft: Math.max(bot, ft - 100), x: sx / 3600 * 1852, y: sy / 3600 * 1852 });
  }
  return pts;
}
const offLL = (o, x, y) => [o[0] + y / 111320, o[1] + x / (111320 * Math.cos(o[0] * deg))];
function spotCalc(D, loc, sp) {
  const d = D.der[st.sel], dr = d.drift, path = driftPath(D.prof[st.sel], D.elev);
  const T = [ok(sp.tLat) ? sp.tLat : loc.lat, ok(sp.tLon) ? sp.tLon : loc.lon];
  let H;
  if (sp.mode === 'manual' && ok(sp.hdg)) H = sp.hdg;
  else if (sp.mode === 'axis' && ok(sp.axis)) { const a = (sp.axis % 360 + 360) % 360, b = (a + 180) % 360; H = dr ? (angDiff(a, dr.avgFrom) <= angDiff(b, dr.avgFrom) ? a : b) : a; }
  else H = dr ? dr.avgFrom : (ok(sp.axis) ? sp.axis : 0);
  H = Math.round(H) % 360;
  const h = [Math.sin(H * deg), Math.cos(H * deg)], n = [Math.cos(H * deg), -Math.sin(H * deg)];
  const Dv = path ? [path[path.length - 1].x, path[path.length - 1].y] : [0, 0];
  // auto: put the opening point over the target
  const autoAlong = r1(-(Dv[0] * h[0] + Dv[1] * h[1]) / MI) + 0, autoAcross = r1(-(Dv[0] * n[0] + Dv[1] * n[1]) / MI) + 0;
  const along = ok(sp.along) ? sp.along : autoAlong, across = ok(sp.across) ? sp.across : autoAcross;
  const E = offLL(T, (along * h[0] + across * n[0]) * MI, (along * h[1] + across * n[1]) * MI);
  const pts = path ? path.map(p => ({ ft: p.ft, ll: offLL(E, p.x, p.y) })) : null;
  const O = pts ? pts[pts.length - 1].ll : E;
  return { T, H, E, O, pts, along, across, autoAlong, autoAcross, dr, canopyM: hav(O[0], O[1], T[0], T[1]), driftM: Math.hypot(Dv[0], Dv[1]) };
}
const alongTxt = v => Math.abs(v) < 0.05 ? 'over target' : Math.abs(v).toFixed(1) + ' mi ' + (v > 0 ? 'after' : 'before');
const acrossTxt = v => Math.abs(v) < 0.05 ? 'on line' : Math.abs(v).toFixed(1) + ' mi ' + (v > 0 ? 'right' : 'left');
function renderSpotCtl(sp, c) {
  const el = $('#mapCtl'); if (!el) return;
  const km = v => S.u2 ? '<span class="u2">' + (Math.abs(v) * 1.609344).toFixed(2) + ' km</span>' : '';
  const auto = !ok(sp.along) && !ok(sp.across), modeName = { uppers: 'into uppers', axis: 'runway axis', manual: 'manual' }[sp.mode];
  const summary = c ? 'Jump run <b>' + String(c.H).padStart(3, '0') + '°</b> ' + modeName + ' · exit <b>' + alongTxt(c.along) + '</b>' + (Math.abs(c.across) >= 0.05 ? ', <b>' + acrossTxt(c.across) + '</b>' : '') + (auto ? ' (auto)' : '') : 'Waiting for forecast data';
  el.innerHTML = '<details class="mctl" id="spotCtl"' + (S.open.spot ? ' open' : '') + '><summary><svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg><span class="ml">Spot</span><span class="msum">' + summary + '</span></summary>' +
    '<div class="mrow"><span class="ml2">Jump run</span><div class="seg" id="jrMode" role="group" aria-label="Jump run direction"><button data-v="uppers" title="Fly straight into the winds aloft">Uppers</button><button data-v="axis" title="Fly along the runway axis, in the direction closest to into the uppers">Runway</button><button data-v="manual">Manual</button></div>' +
    '<button class="stepb" data-jr="-5" aria-label="Turn jump run left 5 degrees">−</button><b class="mv">' + (c ? String(c.H).padStart(3, '0') + '°' : '-') + '</b><button class="stepb" data-jr="5" aria-label="Turn jump run right 5 degrees">+</button>' +
    '<label class="ml2">Axis <input class="input" id="jrAxis" type="number" min="0" max="359" step="10" value="' + (ok(sp.axis) ? String(Math.round(sp.axis)).padStart(3, '0') : '') + '" placeholder="170"></label></div>' +
    '<div class="mrow"><span class="ml2">Exit along</span><button class="stepb" data-off="along" data-d="-0.1" aria-label="Move exit point 0.1 mile earlier">−</button><b class="mv w">' + (c ? alongTxt(c.along) + km(c.along) : '-') + '</b><button class="stepb" data-off="along" data-d="0.1" aria-label="Move exit point 0.1 mile later">+</button>' +
    '<span class="ml2">across</span><button class="stepb" data-off="across" data-d="-0.1" aria-label="Move exit point 0.1 mile left">−</button><b class="mv w">' + (c ? acrossTxt(c.across) + km(c.across) : '-') + '</b><button class="stepb" data-off="across" data-d="0.1" aria-label="Move exit point 0.1 mile right">+</button>' +
    '<button class="chip" id="spotAuto" aria-pressed="' + auto + '" title="Auto places the exit so you open over the target">Auto</button></div></details>';
  const dd = $('#spotCtl'); dd.addEventListener('toggle', () => { S.open.spot = dd.open; saveS(); });
  $$('#jrMode button').forEach(b => { b.setAttribute('aria-pressed', String(b.dataset.v === sp.mode)); b.onclick = () => { spotSet(st.loc, { mode: b.dataset.v, hdg: b.dataset.v === 'manual' && c ? c.H : sp.hdg }); renderMap(); }; });
  $$('[data-jr]', el).forEach(b => b.onclick = () => { if (!c) return; spotSet(st.loc, { mode: 'manual', hdg: (c.H + +b.dataset.jr + 360) % 360 }); renderMap(); });
  $$('[data-off]', el).forEach(b => b.onclick = () => { if (!c) return; const k = b.dataset.off; spotSet(st.loc, { along: c.along, across: c.across, [k]: r1(c[k] + +b.dataset.d) }); renderMap(); });
  $('#spotAuto').onclick = () => { if (auto && c) spotSet(st.loc, { along: c.along, across: c.across }); else spotSet(st.loc, { along: null, across: null }); renderMap(); };
  $('#jrAxis').onchange = e => { const v = parseFloat(e.target.value); spotSet(st.loc, { axis: ok(v) ? ((v % 360) + 360) % 360 : null, mode: ok(v) ? 'axis' : sp.mode }); renderMap(); };
}
// Map buttons for the landing target (top right of the map)
function spotTargetControl(L0) {
  const C = L0.Control.extend({ options: { position: 'topright' }, onAdd() {
    const d = L0.DomUtil.create('div', 'leaflet-bar mapbtns'); d.innerHTML = '<button type="button" id="tgtPick" title="Click, then click the map to place the landing target">Move target</button><button type="button" id="tgtReset" title="Put the landing target back on the airport">Airport</button>';
    L0.DomEvent.disableClickPropagation(d);
    d.querySelector('#tgtPick').onclick = () => { st.tgtPick = !st.tgtPick; renderMap(); };
    d.querySelector('#tgtReset').onclick = () => { spotSet(st.loc, { tLat: null, tLon: null }); st.tgtPick = false; st.mapFit = true; renderMap(); };
    return d; } });
  return new C();
}
function renderSpot() {
  const el = $('#map'); const L0 = window.L;
  if (!L0) { el.innerHTML = '<div class="empty">The map library could not load. Check your connection.</div>'; return; }
  const loc = st.loc; if (!loc) return;
  if (!st.map) {
    st.map = L0.map(el, { zoomControl: true, scrollWheelZoom: false });
    st.mapLayers = { sat: L0.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: 'Imagery &copy; Esri' }), map: L0.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap contributors' }) };
    st.mapGroup = L0.layerGroup().addTo(st.map);
    st.map.on('click', e => { if (!st.tgtPick) return; st.tgtPick = false; spotSet(st.loc, { tLat: e.latlng.lat, tLon: e.latlng.lng }); renderMap(); });
    spotTargetControl(L0).addTo(st.map);
    if (window.ResizeObserver) new ResizeObserver(debounce(() => st.map && st.map.invalidateSize(), 120)).observe(el);
  }
  Object.entries(st.mapLayers).forEach(([k, l]) => { if (k === S.mapLayer) { if (!st.map.hasLayer(l)) l.addTo(st.map); } else if (st.map.hasLayer(l)) st.map.removeLayer(l); });
  el.classList.toggle('pick', !!st.tgtPick);
  const tp = $('#tgtPick'); if (tp) { tp.classList.toggle('on', !!st.tgtPick); tp.textContent = st.tgtPick ? 'Click the map' : 'Move target'; }
  const g = st.mapGroup; g.clearLayers();
  const D = st.D, sp = spotGet(loc), c = D ? spotCalc(D, loc, sp) : null;
  renderSpotCtl(sp, c);
  const ctr = [loc.lat, loc.lon], T = c ? c.T : [ok(sp.tLat) ? sp.tLat : loc.lat, ok(sp.tLon) ? sp.tLon : loc.lon];
  const lbl = (ll, html, anchor) => L0.marker(ll, { interactive: false, icon: L0.divIcon({ className: '', html: '<div class="spot-lbl">' + html + '</div>', iconAnchor: anchor || [-10, 10] }) }).addTo(g);
  if (hav(T[0], T[1], ctr[0], ctr[1]) > 30) L0.circleMarker(ctr, { radius: 5, color: '#fff', weight: 1.5, fillColor: '#5d636d', fillOpacity: 1 }).bindTooltip('Airport reference point', { direction: 'top' }).addTo(g);
  if (st.stnPos && hav(loc.lat, loc.lon, st.stnPos.lat, st.stnPos.lon) > 300) L0.circleMarker([st.stnPos.lat, st.stnPos.lon], { radius: 5, color: '#fff', weight: 1.5, fillColor: '#5d636d', fillOpacity: 1 }).bindTooltip('METAR ' + esc(st.stnPos.id), { direction: 'top' }).addTo(g);
  for (let k = 1; k <= 6; k++) {
    const r = k * 0.25 * MI; L0.circle(T, { radius: r, color: '#ffffff', weight: k % 4 ? 1.4 : 2, opacity: k % 4 ? .7 : .9, fill: false, interactive: false }).addTo(g);
    L0.marker(dest(T[0], T[1], 0, r), { interactive: false, icon: L0.divIcon({ className: '', html: '<div class="ring-lbl">' + (k * 0.25).toString().replace(/^0/, '') + (k === 4 ? ' mi' : '') + '</div>', iconAnchor: [10, 7] }) }).addTo(g);
  }
  let bounds = [T], sub = 'Landing target, jump run, exit point and freefall drift for the selected hour';
  if (c) {
    const a = dest(c.E[0], c.E[1], (c.H + 180) % 360, 1.0 * MI), b = dest(c.E[0], c.E[1], c.H, 0.6 * MI);
    L0.polyline([a, b], { color: '#ffffff', weight: 6, opacity: .8, interactive: false }).addTo(g);
    L0.polyline([a, b], { color: '#16181d', weight: 2.5, interactive: false }).addTo(g);
    const tip = dest(b[0], b[1], (c.H + 180) % 360, 90), l1 = dest(tip[0], tip[1], (c.H + 90) % 360, 38), l2 = dest(tip[0], tip[1], (c.H + 270) % 360, 38);
    L0.polygon([b, l1, l2], { color: '#16181d', weight: 1, fillColor: '#16181d', fillOpacity: 1, interactive: false }).addTo(g);
    lbl(a, 'Jump run ' + String(c.H).padStart(3, '0') + '°', [-10, 22]);
    if (c.pts) {
      const ll = c.pts.map(p => p.ll);
      L0.polyline([c.O, T], { color: '#ffffff', weight: 2, dashArray: '4 6', opacity: .9, interactive: false }).addTo(g);
      L0.polyline(ll, { color: '#ffffff', weight: 6, opacity: .75, interactive: false }).addTo(g);
      L0.polyline(ll, { color: CV['--accent'], weight: 3, interactive: false }).addTo(g);
      const tick = metric() ? 600 / 0.3048 : 2000;
      c.pts.forEach(p => { if (p.ft % tick !== 0 || p.ft >= S.exitFt || p.ft <= S.deployFt) return; L0.circleMarker(p.ll, { radius: 3, color: '#fff', weight: 1.5, fillColor: CV['--accent'], fillOpacity: 1 }).bindTooltip(kAft(p.ft) + ' AGL', { direction: 'right' }).addTo(g); L0.marker(p.ll, { interactive: false, icon: L0.divIcon({ className: '', html: '<div class="alt-lbl">' + kAft(p.ft) + '</div>', iconAnchor: [-6, 6] }) }).addTo(g); });
      L0.circleMarker(c.O, { radius: 6, color: CV['--accent'], weight: 3, fillColor: '#fff', fillOpacity: 1 }).addTo(g);
      lbl(c.O, 'Open ' + kAft(S.deployFt) + ' · ' + fD(c.canopyM) + ' to target');
      bounds = bounds.concat(ll);
    }
    L0.circleMarker(c.E, { radius: 7, color: '#fff', weight: 2.5, fillColor: '#0aac23', fillOpacity: 1 }).addTo(g);
    lbl(c.E, 'Exit ' + kAft(S.exitFt) + ' · ' + alongTxt(c.along) + (Math.abs(c.across) >= 0.05 ? ', ' + acrossTxt(c.across) : ''));
    bounds = bounds.concat([c.E]);
    sub = D.tz.dh(D.t[st.sel]) + (c.dr ? ' · uppers ' + fW(c.dr.avgKn) + ' from ' + fDir(c.dr.avgFrom) + ' · drift ' + fD(c.driftM) + ' ' + card16(c.dr.brgTo) : '') + ' · opens ' + fD(c.canopyM) + ' from target';
  }
  const tm = L0.marker(T, { draggable: true, keyboard: true, title: 'Landing target (drag to move)', icon: L0.divIcon({ className: '', html: '<div class="tgt"></div>', iconSize: [22, 22], iconAnchor: [11, 11] }) }).addTo(g);
  tm.on('dragend', e => { const p = e.target.getLatLng(); spotSet(loc, { tLat: p.lat, tLon: p.lng }); renderMap(); });
  $('#mapSub').textContent = sub;
  if (st.mapKey !== loc.id) { st.mapKey = loc.id; st.map.setView(T, 14); st.mapFit = true; }
  if (st.mapFit && bounds.length > 1) { st.mapFit = false; st.map.fitBounds(L0.latLngBounds(bounds).pad(0.45), { maxZoom: 16 }); }
  setTimeout(() => st.map.invalidateSize(), 50);
}

/* ============================================================
   Model comparison
   ============================================================ */
function cmpSrc() { return S.cmpSrc === 'mb' && st.mbMulti ? 'mb' : 'om'; }
// Model choice: the source switch, then one "Models" button that opens a checklist. The chosen models
// are listed with their colours under the chart switch, as the legend.
function renderCmpChips() {
  const src = cmpSrc(), dk = isDark() ? 1 : 0, wasOpen = !!($('#cmpDD') && $('#cmpDD').classList.contains('open'));
  let items = [];
  if (src === 'om') {
    items = CMP_MODELS.map(m => ({ k: 'm', id: m.id, name: modelName(m.id), c: m.c[dk], on: S.cmp.includes(m.id) }));
    if (st.mb) items.push({ k: 'mlm', id: 'mlm', name: 'Meteoblue mLM', c: MB_COL[dk], on: !!S.cmpMb });
  } else {
    const have = new Set(st.mbMulti.models.map(m => m.code));
    items = MB_MODELS.filter(m => have.has(m.id)).map(m => ({ k: 'mb', id: m.id, name: m.name, c: m.c[dk], on: S.cmpMbModels.includes(m.id) }));
  }
  const n = items.filter(x => x.on).length;
  let h = '';
  if (st.mbMulti) h += '<div class="seg" id="cmpSrcSeg" role="group" aria-label="Comparison source"><button data-v="om" aria-pressed="' + (src === 'om') + '">Open-Meteo</button><button data-v="mb" aria-pressed="' + (src === 'mb') + '">Meteoblue multimodel</button></div>';
  h += '<div class="mdd" id="cmpDD"><button class="btn sm mdd-btn" type="button" aria-haspopup="true" aria-expanded="false">Models <b>' + n + '</b><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button>' +
    '<div class="mdd-pop" role="group" aria-label="Models to compare"><div class="mdd-hd">' + (src === 'om' ? 'Open-Meteo models' : 'Meteoblue multimodel members') + '</div>' +
    items.map(x => '<label class="mdd-row"><input type="checkbox" data-k="' + x.k + '" data-id="' + x.id + '"' + (x.on ? ' checked' : '') + '><span class="sw" style="background:' + x.c + '"></span>' + esc(x.name) + '</label>').join('') + '</div></div>';
  $('#cmpChips').innerHTML = h;
  $('#cmpLegend').innerHTML = items.filter(x => x.on).map(x => '<span><i class="sq" style="background:' + x.c + '"></i>' + esc(x.name) + '</span>').join('');
  const dd = $('#cmpDD'), btn = $('.mdd-btn', dd), pop = $('.mdd-pop', dd);
  const open = o => {
    dd.classList.toggle('open', o); btn.setAttribute('aria-expanded', String(o));
    if (o) { const r = btn.getBoundingClientRect(), fitsRight = r.left + pop.offsetWidth <= document.documentElement.clientWidth - 8; pop.style.left = fitsRight ? '0' : 'auto'; pop.style.right = fitsRight ? 'auto' : '0'; }
  };
  open(wasOpen);
  btn.onclick = e => { e.stopPropagation(); open(!dd.classList.contains('open')); };
  $$('#cmpSrcSeg button').forEach(b => b.onclick = () => { S.cmpSrc = b.dataset.v; saveS(); renderCmpChips(); renderCmp(); });
  $$('input', dd).forEach(cb => cb.onchange = () => {
    const id = cb.dataset.id;
    if (cb.dataset.k === 'm') { S.cmp = S.cmp.includes(id) ? S.cmp.filter(x => x !== id) : CMP_MODELS.map(m => m.id).filter(x => x === id || S.cmp.includes(x)); saveS(); renderCmpChips(); loadCmp(st.req); }
    else if (cb.dataset.k === 'mlm') { S.cmpMb = !S.cmpMb; saveS(); renderCmpChips(); renderCmp(); }
    else { S.cmpMbModels = S.cmpMbModels.includes(id) ? S.cmpMbModels.filter(x => x !== id) : MB_MODELS.map(m => m.id).filter(x => x === id || S.cmpMbModels.includes(x)); saveS(); renderCmpChips(); renderCmp(); }
  });
  if (!renderCmpChips._bound) {
    renderCmpChips._bound = true;
    document.addEventListener('pointerdown', e => { const d = $('#cmpDD'); if (d && d.classList.contains('open') && !e.target.closest('#cmpDD')) { d.classList.remove('open'); $('.mdd-btn', d).setAttribute('aria-expanded', 'false'); } });
    document.addEventListener('keydown', e => { const d = $('#cmpDD'); if (e.key === 'Escape' && d && d.classList.contains('open')) { d.classList.remove('open'); $('.mdd-btn', d).focus(); } });
  }
}
async function loadCmp(req) {
  const loc = st.loc; if (!loc) return;
  if (!S.cmp.length) { st.cmp = { err: 'Pick at least one model.' }; renderCmp(); return; }
  st.cmp = null; renderCmp();
  try { const j = await getJSON(cmpURL(loc, S.cmp, fetchDays()), 25000); if (req !== st.req) return; st.cmp = parseCmp(j, S.cmp.slice(), loc); }
  catch (e) { if (req !== st.req) return; st.cmp = { err: e.message }; }
  renderCmp();
}
function parseCmp(j, models, loc) {
  let h = j.hourly || {};
  if (st.D && st.D.N && h.time) { const t0 = st.D.t[0], t1 = st.D.t[st.D.N - 1]; let a = h.time.findIndex(t => t >= t0); if (a < 0) a = 0; let b = h.time.length; for (let i = h.time.length - 1; i >= 0; i--) if (h.time[i] <= t1) { b = i + 1; break; } const h2 = {}; for (const k in h) h2[k] = Array.isArray(h[k]) ? h[k].slice(a, b) : h[k]; h = h2; }
  const N = (h.time || []).length, one = models.length === 1, elev = loc.elevFt * 0.3048;
  const get = (v, m) => { const a = h[one ? v : v + '_' + m]; return a ? a.map(x => x == null ? NaN : x) : new Array(N).fill(NaN); };
  const out = { t: h.time || [], N, series: [] };
  models.forEach(m => {
    const lv = CMP_LV.map(l => ({ ws: get('wind_speed_' + l + 'hPa', m), wd: get('wind_direction_' + l + 'hPa', m), z: get('geopotential_height_' + l + 'hPa', m) }));
    const ex = new Array(N).fill(NaN);
    for (let i = 0; i < N; i++) { const pts = []; lv.forEach(q => { if (!ok(q.z[i]) || !ok(q.ws[i])) return; const [u, v] = uvTo(q.ws[i], q.wd[i]); pts.push({ z: q.z[i], u, v, p: NaN, t: NaN }); }); pts.sort((a, b) => a.z - b.z); const r = at(pts, elev + S.exitFt * 0.3048); if (r) ex[i] = r.ws; }
    const col = (CMP_MODELS.find(c => c.id === m) || { c: ['#888', '#aaa'] }).c;
    out.series.push({ id: m, name: modelName(m), col, temp: get('temperature_2m', m), wind: get('wind_speed_10m', m), gust: get('wind_gusts_10m', m), cloud: get('cloud_cover', m), precip: get('precipitation', m), prob: get('precipitation_probability', m), exit: ex });
  });
  return out;
}
const CMP_CHARTS = [
  { k: 'wind', s: 'Surface wind', t: 'Surface wind', f: v => U.w(v), u: () => U.wU() },
  { k: 'gust', s: 'Gusts', t: 'Surface gusts', f: v => U.w(v), u: () => U.wU() },
  { k: 'exit', s: 'Exit altitude wind', t: () => 'Wind at exit altitude (' + kAft(S.exitFt) + ' AGL)', f: v => U.w(v), u: () => U.wU() },
  { k: 'temp', s: 'Temperature', t: 'Temperature', f: v => U.t(v), u: () => U.tU() },
  { k: 'cloud', s: 'Cloud cover', t: 'Total cloud cover', f: v => v, u: () => '%', fixed: [0, 100] },
  { k: 'prob', s: 'Precipitation', t: 'Precipitation chance', f: v => v, u: () => '%', fixed: [0, 100], alt: { k: 'precip', t: 'Precipitation', f: v => U.pr(v), u: () => U.prU() + '/h' } }
];
const CMP_CHARTS_MB = [
  { k: 'wind', s: 'Surface wind', t: 'Surface wind', f: v => U.w(v), u: () => U.wU() },
  { k: 'temp', s: 'Temperature', t: 'Temperature', f: v => U.t(v), u: () => U.tU() },
  { k: 'cloud', s: 'Cloud cover', t: 'Total cloud cover', f: v => v, u: () => '%', fixed: [0, 100] },
  { k: 'precip', s: 'Precipitation', t: 'Precipitation', f: v => U.pr(v), u: () => U.prU() + '/h' }
];
const cmpH = () => innerWidth < 700 ? 240 : 300;
function cmpPick(charts) {
  const want = S.cmpChart === 'precip' ? 'prob' : S.cmpChart;
  return charts.find(c => c.k === S.cmpChart) || charts.find(c => c.k === want) || (S.cmpChart === 'prob' && charts.find(c => c.k === 'precip')) || charts[0];
}
function renderCmpSel(charts) {
  const cur = cmpPick(charts), el = $('#cmpChartSeg');
  el.innerHTML = charts.map(c => '<button data-v="' + c.k + '" aria-pressed="' + (c === cur) + '">' + esc(c.s) + '</button>').join('');
  $$('button', el).forEach(b => b.onclick = () => { S.cmpChart = b.dataset.v; saveS(); renderCmp(); });
  return cur;
}
function cmpView() {
  if (cmpSrc() === 'mb') {
    const M = st.mbMulti, D = st.D; let a = 0, b = M.t.length;
    if (D && D.N) { a = M.t.findIndex(t => t >= D.t[0]); if (a < 0) a = 0; for (let i = M.t.length - 1; i >= 0; i--) if (M.t[i] <= D.t[D.N - 1]) { b = i + 1; break; } }
    const series = MB_MODELS.filter(m => S.cmpMbModels.includes(m.id)).map(m => { const md = M.models.find(x => x.code === m.id); return md ? { id: m.id, name: m.name, col: m.c, temp: md.temp.slice(a, b), wind: md.wind.slice(a, b), cloud: md.cloud.slice(a, b), precip: md.precip.slice(a, b) } : null; }).filter(Boolean);
    return { src: 'mb', t: M.t.slice(a, b), N: Math.max(0, b - a), series, charts: CMP_CHARTS_MB };
  }
  const C = st.cmp; if (!C || C.err) return C;
  const series = C.series.slice(); if (st.mb && S.cmpMb) series.push(mbMainSeries(C.t));
  return { src: 'om', t: C.t, N: C.N, series, charts: CMP_CHARTS };
}
function renderCmp() {
  const el = $('#cmpGrid'), C = cmpView(); st.cmpView = C;
  const c0 = renderCmpSel(C && C.charts ? C.charts : (cmpSrc() === 'mb' ? CMP_CHARTS_MB : CMP_CHARTS));
  if (C === null || C === undefined) { el.innerHTML = '<div class="skel" style="height:14px;width:30%;margin-bottom:8px"></div><div class="skel" style="height:' + cmpH() + 'px"></div>'; return; }
  if (C.err) { el.innerHTML = '<div class="empty">Model comparison unavailable: ' + esc(C.err) + '</div>'; return; }
  if (!C.series.length) { el.innerHTML = '<div class="empty">Pick at least one model.</div>'; return; }
  let c = c0; if (c.alt && !C.series.some(s => (s[c.k] || []).some(ok))) c = c.alt;
  const H = cmpH();
  el.innerHTML = '<h3 id="cmpT"></h3><div class="fig" style="height:' + H + 'px"><canvas data-j="0"></canvas><canvas class="ov" style="position:absolute;inset:0;pointer-events:none"></canvas></div>';
  $('#cmpT').textContent = (typeof c.t === 'function' ? c.t() : c.t) + ' (' + c.u() + ')';
  const cvs = $('canvas[data-j="0"]', el); const W = cvs.parentElement.clientWidth || 800; const x = sizeCanvas(cvs, W, H); sizeCanvas(cvs.nextElementSibling, W, H);
  const Lp = 44, Rp = 12, Tp = 8, Bp = 24, pw = W - Lp - Rp, ph = H - Tp - Bp, N = C.N;
  let mn = Infinity, mx = -Infinity; C.series.forEach(s => (s[c.k] || []).forEach(v => { if (ok(v)) { const y = c.f(v); mn = Math.min(mn, y); mx = Math.max(mx, y); } }));
  if (c.fixed) { mn = c.fixed[0]; mx = c.fixed[1]; } else if (!isFinite(mn)) { mn = 0; mx = 1; } else { if (c.k !== 'temp') mn = 0; const pd = (mx - mn) * .1 || 1; mx += pd; if (c.k === 'temp') mn -= pd; }
  if ((c.k === 'wind' || c.k === 'gust') && U.w(S.limitKt) * 1.05 > mx && U.w(S.limitKt) < mx * 1.6) mx = U.w(S.limitKt) * 1.05;
  const X = i => Lp + (i + .5) / N * pw, Y = v => Tp + ph - (v - mn) / (mx - mn) * ph;
  if (st.D && st.D.t[0] === C.t[0]) { x.fillStyle = CV['--night']; for (let i = 0; i < Math.min(N, st.D.N); i++) if (st.D.s.is_day[i] === 0) x.fillRect(Lp + i / N * pw, Tp, pw / N + .5, ph); }
  x.strokeStyle = CV['--grid']; x.lineWidth = 1; x.font = FONT(500, 10.5); x.fillStyle = CV['--faint']; x.textAlign = 'right'; x.textBaseline = 'middle';
  const tks = niceTicks(mn, mx, 5), stp = tks.length > 1 ? tks[1] - tks[0] : 1, dec = stp < 0.1 ? 2 : stp < 1 ? 1 : 0; tks.forEach(t => { const y = Math.round(Y(t)) + .5; if (y < Tp - 1 || y > Tp + ph + 1) return; x.beginPath(); x.moveTo(Lp, y); x.lineTo(W - Rp, y); x.stroke(); x.fillText(t.toFixed(dec), Lp - 6, y); });
  const tz = st.D ? st.D.tz : mkTZ('UTC'); x.textAlign = 'center'; x.textBaseline = 'top';
  const every = N <= 30 ? 3 : N <= 80 ? 6 : 0;
  for (let i = 0; i < N; i++) {
    const o = tz.parts(C.t[i]), gx = Math.round(Lp + i / N * pw) + .5;
    if (o.H === 0) { x.strokeStyle = CV['--grid-strong']; x.beginPath(); x.moveTo(gx, Tp); x.lineTo(gx, Tp + ph); x.stroke(); }
    if (every ? o.H % every === 0 : o.H === 12) { x.font = FONT(o.H === 0 || !every ? 600 : 500, 10.5); x.fillStyle = o.H === 0 || !every ? CV['--muted'] : CV['--faint']; x.fillText(every ? (o.H === 0 ? o.weekday : tz.hShort(C.t[i])) : o.weekday + ' ' + o.day, every ? gx : X(i), Tp + ph + 7); }
  }
  C.series.forEach(s => { x.strokeStyle = s.col[isDark() ? 1 : 0]; x.lineWidth = s.id === 'mb' ? 2.6 : 2; x.lineJoin = 'round'; x.beginPath(); let pen = false; (s[c.k] || []).forEach((v, i) => { if (!ok(v)) { pen = false; return; } const px = X(i), py = Y(c.f(v)); if (!pen) { x.moveTo(px, py); pen = true; } else x.lineTo(px, py); }); x.stroke(); });
  if (c.k === 'wind' || c.k === 'gust') { const y = Y(U.w(S.limitKt)); if (y >= Tp) { x.strokeStyle = CV['--bad']; x.setLineDash([4, 4]); x.lineWidth = 1; x.beginPath(); x.moveTo(Lp, y); x.lineTo(W - Rp, y); x.stroke(); x.setLineDash([]); haloText(x, 'Limit ' + Math.round(U.w(S.limitKt)), W - Rp - 6, y - 8, CV['--muted'], 'right', FONT(600, 10)); } }
  st.cmpGeo = [{ c, X, Y, Lp, pw, N, W, H, Tp, ph }];
  $('#cmpNote').textContent = C.src === 'mb' ? 'Meteoblue multimodel: raw output from each model, no post-processing. Gusts, precipitation chance and winds aloft are not part of this package. The list under the chart buttons is the legend. Red dashed line: your wind limit.' : 'Each model keeps its color. The list under the chart buttons is the legend; add or remove models with the Models button. HRRR and RRFS stop at 18 to 48 h; NBM has no upper-air levels, so its exit-altitude line is empty.' + (st.mb ? ' The dark heavier line is the Meteoblue mLM forecast (its blended, corrected product).' : '') + ' Red dashed line: your wind limit.';
}
function cmpHover(e, j) {
  const C = st.cmpView, G = st.cmpGeo && st.cmpGeo[j]; if (!C || !C.series || !G) return;
  const cvs = e.currentTarget, r = cvs.getBoundingClientRect(); const mx = e.clientX - r.left; const i = clamp(Math.floor((mx - G.Lp) / G.pw * G.N), 0, G.N - 1);
  $$('#cmpGrid canvas.ov').forEach((ov, k) => { const g = st.cmpGeo[k]; if (!g) return; const x = ov.getContext('2d'); const dpr = Math.min(window.devicePixelRatio || 1, 2.5); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, g.W, g.H); x.strokeStyle = CV['--text']; x.globalAlpha = .55; x.beginPath(); x.moveTo(g.X(i), g.Tp); x.lineTo(g.X(i), g.Tp + g.ph); x.stroke(); x.globalAlpha = 1; C.series.forEach(s => { const v = (s[g.c.k] || [])[i]; if (!ok(v)) return; x.fillStyle = s.col[isDark() ? 1 : 0]; x.strokeStyle = CV['--surface']; x.lineWidth = 2; x.beginPath(); x.arc(g.X(i), g.Y(g.c.f(v)), 4, 0, Math.PI * 2); x.fill(); x.stroke(); }); });
  const tz = st.D ? st.D.tz : mkTZ('UTC');
  let h = '<div class="th">' + esc(tz.full(C.t[i])) + ' · ' + esc(typeof G.c.t === 'function' ? G.c.t() : G.c.t) + '</div><table>';
  C.series.slice().sort((a, b) => ((b[G.c.k] || [])[i] || -1e9) - ((a[G.c.k] || [])[i] || -1e9)).forEach(s => { const v = (s[G.c.k] || [])[i]; h += '<tr><td><span style="color:' + s.col[isDark() ? 1 : 0] + '">●</span> ' + esc(s.name) + '</td><td>' + (ok(v) ? (Math.round(G.c.f(v) * 10) / 10) + ' ' + esc(G.c.u()) : '-') + '</td></tr>'; });
  showTip(e.clientX, e.clientY, h + '</table>');
}
function cmpLeave() { hideTip(); $$('#cmpGrid canvas.ov').forEach((ov, k) => { const g = st.cmpGeo && st.cmpGeo[k]; if (g) ov.getContext('2d').clearRect(0, 0, g.W * 3, g.H * 3); }); }
