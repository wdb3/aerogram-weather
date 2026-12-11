
/* ============================================================
   App state, canvas helpers
   ============================================================ */
const st = { loc: null, D: null, sel: 0, hover: null, cmp: null, metar: null, taf: null, metarStn: null, req: 0, map: null };
let CV = {};
function readCss() {
  const cs = getComputedStyle(document.documentElement);
  ['--text', '--muted', '--faint', '--border', '--border-strong', '--grid', '--grid-strong', '--night', '--sky', '--cloud', '--halo', '--surface', '--surface-2', '--surface-3', '--accent', '--good', '--warn', '--bad', '--lifr', '--s-temp', '--s-dew', '--s-wind', '--s-gust', '--s-snow', '--s-rain', '--s-press', '--s-fz', '--bg'].forEach(k => { CV[k] = cs.getPropertyValue(k).trim(); });
}
const isDark = () => document.documentElement.classList.contains('dark');
function sizeCanvas(c, w, h) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); c.style.width = w + 'px'; c.style.height = h + 'px';
  const x = c.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0); return x;
}
const TFONT = s => '600 ' + s + 'px Oswald, "Arial Narrow", Inter, sans-serif';
const FONT = (w, s) => w + ' ' + s + 'px Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif';
function niceTicks(min, max, n = 4) {
  const span = (max - min) || 1, s0 = span / n, mag = Math.pow(10, Math.floor(Math.log10(s0))), e = s0 / mag;
  const step = (e >= 7.5 ? 10 : e >= 3.5 ? 5 : e >= 1.5 ? 2 : 1) * mag; const out = [];
  for (let v = Math.ceil(min / step) * step; v <= max + step * 1e-6; v += step) out.push(+v.toFixed(8));
  return out;
}
function hexRGB(h) { h = h.replace('#', ''); if (h.length === 3) h = h.split('').map(c => c + c).join(''); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; }
function rampColor(stops, v) { // stops: [[value,[r,g,b]],...]
  if (v <= stops[0][0]) return stops[0][1]; if (v >= stops[stops.length - 1][0]) return stops[stops.length - 1][1];
  for (let k = 1; k < stops.length; k++) if (v <= stops[k][0]) { const [a, ca] = stops[k - 1], [b, cb] = stops[k]; const f = (v - a) / (b - a); return [ca[0] + (cb[0] - ca[0]) * f, ca[1] + (cb[1] - ca[1]) * f, ca[2] + (cb[2] - ca[2]) * f]; }
  return stops[0][1];
}
// temperature at altitude: meteoblue-style banded scale (purple cold, green near freezing, red warm)
const T_RAMP = [[-45, [75, 25, 105]], [-35, [128, 38, 158]], [-25, [172, 66, 196]], [-18, [142, 82, 232]], [-12, [92, 98, 228]], [-7, [62, 142, 236]], [-3, [112, 198, 246]], [0, [96, 222, 190]], [3, [80, 204, 112]], [8, [168, 220, 82]], [14, [246, 214, 72]], [20, [246, 160, 60]], [27, [236, 100, 56]], [34, [210, 44, 50]], [42, [140, 20, 40]]];
// wind speed (knots): calm pale, then green, yellow, orange, red, magenta for strong
const W_RAMP_L = [[0, [247, 247, 242]], [5, [214, 236, 196]], [10, [152, 214, 122]], [15, [238, 226, 92]], [20, [248, 182, 62]], [25, [240, 122, 50]], [30, [222, 62, 62]], [40, [182, 40, 122]], [50, [122, 40, 152]], [65, [70, 30, 110]]];
const W_RAMP_D = [[0, [30, 35, 42]], [5, [46, 94, 70]], [10, [96, 160, 82]], [15, [204, 192, 72]], [20, [236, 166, 58]], [25, [236, 114, 50]], [30, [220, 60, 60]], [40, [190, 50, 130]], [50, [140, 60, 170]], [65, [100, 50, 140]]];
const bandT = () => (S.units.temp === 'F' ? 5 : 2.5) / (S.fillFine ? 2 : 1);
const bandW = () => (S.units.wind === 'ms' ? 2 : 5) / (S.fillFine ? 2 : 1);
const cloudStep = () => S.fillFine ? 5 : 10;
const tBand = c => { const st0 = bandT(), v = U.t(c); return U.tInv(Math.floor(v / st0) * st0 + st0 / 2); };
const wBand = kn => { const st0 = bandW(), v = U.w(kn); return U.wInv(Math.floor(v / st0) * st0 + st0 / 2); };
function drawBarb(x, cx, cy, kn, from, len = 17) {
  if (!ok(kn) || !ok(from)) return;
  x.beginPath();
  if (kn < 2.5) { x.arc(cx, cy, 3.2, 0, Math.PI * 2); x.stroke(); return; }
  const a = from * deg, dx = Math.sin(a), dy = -Math.cos(a);       // staff toward where wind comes from
  const px = -dy, py = dx;                                         // perpendicular (barbs on the clockwise side)
  const ex = cx + dx * len, ey = cy + dy * len;
  x.moveTo(cx, cy); x.lineTo(ex, ey); x.stroke();
  let v = Math.round(kn / 5) * 5, pos = 0; const sp = 3.6, bl = 7.5;
  x.beginPath();
  while (v >= 50) { const bx = ex - dx * pos, by = ey - dy * pos; x.moveTo(bx, by); x.lineTo(bx + px * bl - dx * 1.5, by + py * bl - dy * 1.5); x.lineTo(bx - dx * sp * 1.4, by - dy * sp * 1.4); x.closePath(); x.fill(); pos += sp * 1.8; v -= 50; }
  while (v >= 10) { const bx = ex - dx * pos, by = ey - dy * pos; x.moveTo(bx, by); x.lineTo(bx + px * bl + dx * 2.4, by + py * bl + dy * 2.4); pos += sp; v -= 10; }
  if (v >= 5) { if (pos === 0) pos = sp; const bx = ex - dx * pos, by = ey - dy * pos; x.moveTo(bx, by); x.lineTo(bx + px * bl * 0.55 + dx * 1.3, by + py * bl * 0.55 + dy * 1.3); }
  x.stroke();
}
function drawArrow(x, cx, cy, to, size = 8) { // arrow pointing downwind
  if (!ok(to)) return; const a = to * deg, dx = Math.sin(a), dy = -Math.cos(a), px = -dy, py = dx;
  const hx = cx + dx * size, hy = cy + dy * size, tx = cx - dx * size, ty = cy - dy * size;
  x.beginPath(); x.moveTo(tx, ty); x.lineTo(hx, hy); x.stroke();
  x.beginPath(); x.moveTo(hx, hy); x.lineTo(hx - dx * 4.5 + px * 3.2, hy - dy * 4.5 + py * 3.2); x.lineTo(hx - dx * 4.5 - px * 3.2, hy - dy * 4.5 - py * 3.2); x.closePath(); x.fill();
}
function haloText(x, txt, tx, ty, color, align = 'left', font = FONT(600, 10.5)) {
  x.font = font; x.textAlign = align; x.textBaseline = 'middle';
  x.lineWidth = 3; x.strokeStyle = CV['--halo']; x.lineJoin = 'round'; x.strokeText(txt, tx, ty);
  x.fillStyle = color; x.fillText(txt, tx, ty);
}
const arrowSVG = (from, cls = 'arr') => ok(from) ? '<svg class="' + cls + '" viewBox="0 0 16 16" style="transform:rotate(' + Math.round((from + 180) % 360) + 'deg)" aria-hidden="true"><path d="M8 1.5 12.5 9H9.2v5.5H6.8V9H3.5Z"/></svg>' : '';

/* ============================================================
   Location header, now cards, daily strip
   ============================================================ */
function renderLoc() {
  const L = st.loc, D = st.D;
  $('#locName').textContent = L.name; $('#miniName').textContent = L.name;
  $('#locPlace').textContent = L.place || (L.lat.toFixed(4) + ', ' + L.lon.toFixed(4));
  document.title = L.name + ' · Aerogram Weather';
  const f = [];
  f.push('Field <b>' + esc(fAft(L.elevFt)) + ' MSL</b>' + sec(U2.aFt(L.elevFt)));
  f.push('<b>' + L.lat.toFixed(4) + ', ' + L.lon.toFixed(4) + '</b>');
  if (D) {
    const day = D.days.find(d => Date.now() / 1000 < d.t + 86400) || D.days[0];
    if (day && ok(day.rise)) f.push('Sunrise <b>' + D.tz.hm(day.rise) + '</b>');
    if (day && ok(day.set)) { f.push('Sunset <b>' + D.tz.hm(day.set) + '</b>'); f.push('Last load about <b>' + D.tz.hm(day.set - S.turnMin * 60) + '</b>'); }
    f.push('Local <b>' + D.tz.hm(Date.now() / 1000) + '</b>');
    $('#locTime').textContent = 'Local ' + D.tz.hm(Date.now() / 1000) + (day && ok(day.set) ? ' · sunset ' + D.tz.hm(day.set) + ' · last load ' + D.tz.hm(day.set - S.turnMin * 60) : '');
    $('#miniTime').textContent = $('#locTime').textContent;
    f.push('Surface data <b>' + (st.mbInfo ? 'Meteoblue' : 'Open-Meteo') + '</b>');
  }
  const savedL = store.get('jw.saved', []);
  const isSaved = PRESETS.some(p => p.id === L.id) || placesList().some(p => p.id === L.id) || savedL.some(p => p.id === L.id);
  $('#locFacts').innerHTML = f.map(x => '<span>' + x + '</span>').join('') + (isSaved ? '' : '<button class="btn sm save" id="saveLoc">Save location</button>');
  const sb = $('#saveLoc'); if (sb) sb.onclick = () => { const a = store.get('jw.saved', []); a.push(Object.assign({}, L)); store.set('jw.saved', a); renderLoc(); toast('Saved ' + L.name); };
}

function compassSVG(from, kn) {
  const ring = '<circle cx="22" cy="22" r="19" fill="none" stroke="var(--border-strong)" stroke-width="1.5"/>' +
    '<text x="22" y="9.5" text-anchor="middle" font-size="7" font-weight="700" fill="var(--faint)">N</text>';
  const a = ok(from) && kn >= 1 ? '<g transform="rotate(' + Math.round((from + 180) % 360) + ' 22 22)"><path d="M22 6 27 17h-3.2v19h-3.6V17H17Z" fill="var(--s-wind)"/></g>' : '<circle cx="22" cy="22" r="3" fill="var(--faint)"/>';
  return '<svg class="compass" viewBox="0 0 44 44" aria-hidden="true">' + ring + a + '</svg>';
}
function badge(lvl) { const r = RATE[lvl] || RATE.good; return '<span class="badge"><span class="dot" style="background:' + r.c + '"></span>' + r.t + '</span>'; }
function metarNow() {
  if (!st.metar || !st.metar.list || !st.metar.list[0]) return null;
  const o = st.metar.list[0], M = parseMetar(o.raw); M.obsTime = o.time; M.age = o.time ? ago(o.time) : '';
  if (ok(M.altIn) && st.D) { const elevM = st.D.loc.elevFt * 0.3048, A = M.altIn / 0.0295300; M.altHpa = A; M.ps = TH.stationFromAlt(A, elevM); if (ok(M.t)) M.da = TH.densAltFt(M.ps, M.t, ok(M.td) ? M.td : M.t - 10); }
  return M;
}
function renderNow() {
  const D = st.D, el = $('#now');
  syncMetarToggles();
  if (!D) { el.innerHTML = Array.from({ length: 7 }, () => '<div class="card"><div class="skel" style="height:14px;width:60%"></div><div class="skel" style="height:28px;width:70%;margin-top:6px"></div><div class="skel" style="height:56px;margin-top:auto"></div></div>').join(''); $('#nowSub').textContent = 'Loading'; return; }
  const c = D.om.current || {}; const i = nowIndex(D); const s = D.s, d = D.der[i];
  const M = metarNow(), cmp = S.metarCmp && M;
  const ws = ok(c.wind_speed_10m) ? c.wind_speed_10m : s.wind_speed_10m[i], wd = ok(c.wind_direction_10m) ? c.wind_direction_10m : s.wind_direction_10m[i], wg = ok(c.wind_gusts_10m) ? c.wind_gusts_10m : s.wind_gusts_10m[i];
  const t = ok(c.temperature_2m) ? c.temperature_2m : s.temperature_2m[i], td = ok(c.dew_point_2m) ? c.dew_point_2m : s.dew_point_2m[i];
  const rh = ok(c.relative_humidity_2m) ? c.relative_humidity_2m : s.relative_humidity_2m[i], fl = ok(c.apparent_temperature) ? c.apparent_temperature : s.apparent_temperature[i];
  const P = D.prof[i]; const qx = at(P, D.elev + S.exitFt * 0.3048);
  const row = (k, v) => '<div><span>' + k + '</span><b>' + v + '</b></div>';
  const v2 = x => S.u2 && x ? '<div class="v2">' + x + '</div>' : '';
  // METAR comparison block: observed value, then (observed minus model) in faint text
  const dlt = (obs, mod, f, dec = 0) => ok(obs) && ok(mod) ? '<span class="dl">' + ((obs - mod) >= 0 ? '+' : '') + (Math.round((obs - mod) * Math.pow(10, dec)) / Math.pow(10, dec)).toFixed(dec) + ' vs model</span>' : '';
  const obs = rows => cmp ? '<div class="obs"><div class="ok">METAR<span>' + esc(M.age.replace(/ ago$/, '')) + '</span></div>' + rows.map(([k, v]) => '<div><span>' + k + '</span><b>' + v + '</b></div>').join('') + '</div>' : '';
  const cards = [];
  // wind
  cards.push('<div class="card"><div class="k">Wind ' + badge(d.rate.lvl) + '</div>' +
    '<div class="vrow">' + compassSVG(wd, ws) + '<div><div class="v">' + fW(ws, false) + '<small>' + U.wU() + '</small></div><div class="v2" style="margin-top:-2px;color:var(--muted)">from ' + card16(wd) + (S.u2 ? ' · ' + U2.w(ws) : '') + '</div></div></div>' +
    '<div class="rows">' + row('Gusts', hW(wg)) + row('Direction', fDir(wd)) + '</div>' +
    obs([['Wind', (M && (M.vrb ? 'VRB' : fDir(M.wd))) + ' ' + (M ? fW(M.ws, false) + (ok(M.wg) ? 'G' + fW(M.wg, false) : '') + ' ' + U.wU() : '') + (M ? dlt(U.w(M.ws), U.w(ws)) : '')]]) + '</div>');
  // temperature
  cards.push('<div class="card"><div class="k">Temperature</div><div class="v">' + fT(t) + '</div>' + v2(U2.t(t)) +
    '<div class="rows">' + row('Dew point', hT(td)) + row('Humidity', ok(rh) ? Math.round(rh) + '%' : '-') + row('Feels like', hT(fl)) + row('At exit', qx ? hT(qx.t) : '-') + '</div>' +
    obs(M ? [['Temp', fT(M.t) + dlt(ok(M.t) ? U.t(M.t) : NaN, U.t(t))], ['Dew point', fT(M.td) + dlt(ok(M.td) ? U.t(M.td) : NaN, U.t(td))]] : []) + '</div>');
  // clouds (model first; METAR layers in the comparison block)
  const mBase = ok(d.ceil) ? d.ceil : d.base;
  const cv = ok(d.ceil) ? '~' + fAm(d.ceil, false) + '<small>' + U.aU() + ' ceiling</small>' : (ok(d.base) ? '~' + fAm(d.base, false) + '<small>' + U.aU() + ' base</small>' : 'No ceiling');
  const layers = M && M.clouds.length ? M.clouds.map(x => x.cover + ' ' + kAft(x.base) + (x.type ? ' ' + x.type : '')).join(' · ') : (M && M.clear ? 'Clear' : '-');
  cards.push('<div class="card"><div class="k">Clouds and ceiling</div><div class="v">' + cv + '</div>' + v2(ok(mBase) ? U2.aFt(mBase * 3.28084) : '') + '<div class="rows">' +
    row('Model base', ok(d.base) ? hAm(d.base) : 'none') + row('Cloud L/M/H', [s.cloud_cover_low[i], s.cloud_cover_mid[i], s.cloud_cover_high[i]].map(v => ok(v) ? Math.round(v) : '-').join(' · ') + '%') + row('Visibility', hVis(s.visibility[i])) + '</div>' +
    obs(M ? [['Sky', esc(layers).replace(/ · /g, '<br>')], ['Ceiling', isFinite(M.ceil) ? fAft(M.ceil) : 'None'], ['Visibility', ok(M.vis) ? (M.vis > 6 ? '10+ mi' : fVis(M.vis * 1609.344)) : '-'], ['Category', '<span style="color:' + CAT_COLOR[M.cat] + '">' + M.cat + '</span>']] : []) + '</div>');
  // precipitation
  let pmax = NaN, psum = 0; for (let k = i; k < Math.min(D.N, i + 3); k++) { if (ok(s.precipitation_probability[k])) pmax = Math.max(ok(pmax) ? pmax : 0, s.precipitation_probability[k]); if (ok(s.precipitation[k])) psum += s.precipitation[k]; }
  const wxm = wxText(ok(c.weather_code) ? c.weather_code : s.weather_code[i]);
  cards.push('<div class="card"><div class="k">Precipitation</div><div class="v">' + (ok(pmax) ? Math.round(pmax) + '<small>% next 3 h</small>' : fPr(psum, false) + '<small>' + U.prU() + ' next 3 h</small>') + '</div><div class="rows">' +
    row('Next 3 h', hPr(psum)) + row('Freezing', ok(d.fz) ? (d.fz < 30 ? 'Surface' : hAm(d.fz)) : '-') + row('Weather', esc(wxm || '-')) + row('CAPE', ok(s.cape[i]) ? Math.round(s.cape[i]) + ' J/kg' : '-') + '</div>' +
    obs(M ? [['Weather', esc(M.wx.length ? wxDecode(M.wx) : 'No precip, fog or haze')]] : []) + '</div>');
  // pressure and density (model altimeter; METAR altimeter and density altitude in the comparison block)
  const inHg = S.units.pres === 'inHg';
  cards.push('<div class="card"><div class="k">Altimeter and density</div><div class="v">' + fP(d.alt, false) + '<small>' + U.pU() + '</small></div>' + v2(U2.p(d.alt)) + '<div class="rows">' +
    row('QFE', hP(s.surface_pressure[i])) + row('Press. alt', hAft(d.pa)) + row('Density alt', hAft(d.da)) + row('Air density', ok(d.rho) ? Math.round(d.rho / 1.225 * 100) + '%' : '-') + '</div>' +
    obs(M ? [['Altimeter', (ok(M.altHpa) ? fP(M.altHpa) : '-') + (ok(M.altHpa) ? dlt(U.p(M.altHpa), U.p(d.alt), null, inHg ? 2 : 0) : '')], ['Density alt', ok(M.da) ? fAft(M.da) + dlt(U.a(M.da), U.a(d.da), null, 0) : '-']] : []) + '</div>');
  // uppers and spot
  const dr = d.drift;
  cards.push('<div class="card"><div class="k">Uppers and spot</div>' + (dr ? '<div class="v">' + fW(dr.avgKn, false) + '<small>' + U.wU() + ' from ' + fDir(dr.avgFrom) + '</small></div>' + v2(U2.w(dr.avgKn)) + '<div class="rows">' +
    row('Drift', fD(dr.distM) + ' to ' + card16(dr.brgTo) + sec(U2.d(dr.distM))) + row('Exit point', fD(dr.distM) + ' up') + row('Freefall', '~' + Math.round(dr.time) + ' s') + row('Canopy', d.canopy ? fW(d.canopy.kn) + ' ' + card16(d.canopy.from) + sec(U2.w(d.canopy.kn)) : '-') +
    '</div><div class="src">' + kAft(S.exitFt) + ' to ' + kAft(S.deployFt) + ' AGL, ' + S.fallMph + ' mph</div>' : '<div class="v muted">-</div><div class="rows muted">This model has no upper-air data.</div>') + '</div>');
  // hodograph
  cards.push('<div class="card hcard"><div class="k">Hodograph<span class="tiny faint" style="font-weight:500" id="hodoHr"></span></div><canvas id="hodo"></canvas><div class="hl"><span><i style="background:var(--s-temp);width:6px;height:6px;border-radius:50%"></i>Surface</span><span><i style="background:var(--s-dew)"></i>Canopy</span><span><i style="background:var(--s-wind)"></i>Freefall</span><span>' + esc(U.wU()) + ', rim = wind from</span></div></div>');
  el.innerHTML = cards.join('');
  $('#nowSub').textContent = (st.mbInfo ? 'Surface: Meteoblue mLM' : 'Model: ' + modelName(omModel())) + ' for ' + D.tz.hm(D.t[i]) + (S.metarCmp ? (M ? ' · METAR ' + M.id + ' observed ' + (M.obsTime ? D.tz.hm(M.obsTime) : '') + ' (' + M.age + ')' : st.metar && st.metar.err ? ' · METAR unavailable' : ' · METAR loading') : '');
  renderHodo();
}
function syncMetarToggles() { ['#tMetar', '#tMetar2'].forEach(id => { const b = $(id); if (b) b.setAttribute('aria-pressed', String(!!S.metarCmp)); }); }
const GLYPH = {
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
  part: '<path d="M8.5 5.5a4 4 0 0 1 6.9 2.3"/><path d="M8 2.5v1.2M3.8 4.3l.9.9M2.5 8.5h1.2"/><path d="M7 19h10a3.5 3.5 0 0 0 .3-7 5 5 0 0 0-9.6 1.2A3 3 0 0 0 7 19Z"/>',
  cloud: '<path d="M6.5 18.5h11a4 4 0 0 0 .3-8 6 6 0 0 0-11.5 1.6 3.3 3.3 0 0 0 .2 6.4Z"/>',
  fog: '<path d="M4 9h16M3 13h18M5 17h14"/>',
  rain: '<path d="M6.5 14.5h11a4 4 0 0 0 .3-8 6 6 0 0 0-11.5 1.6 3.3 3.3 0 0 0 .2 6.4Z"/><path d="M9 17.5l-1 2.5M13 17.5l-1 2.5M17 17.5l-1 2.5"/>',
  snow: '<path d="M6.5 14.5h11a4 4 0 0 0 .3-8 6 6 0 0 0-11.5 1.6 3.3 3.3 0 0 0 .2 6.4Z"/><path d="M8.5 18.5h.01M12 20h.01M15.5 18.5h.01" stroke-width="2.6"/>',
  storm: '<path d="M6.5 14.5h11a4 4 0 0 0 .3-8 6 6 0 0 0-11.5 1.6 3.3 3.3 0 0 0 .2 6.4Z"/><path d="M12.5 15.5 10.5 19h3l-2 3"/>'
};
const glyphFor = c => !ok(c) ? 'cloud' : c === 0 ? 'sun' : c <= 2 ? 'part' : c === 3 ? 'cloud' : (c === 45 || c === 48) ? 'fog' : (c >= 71 && c <= 77) || c === 85 || c === 86 ? 'snow' : c >= 95 ? 'storm' : c >= 51 ? 'rain' : 'cloud';
const ICON_DROP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5s-6 6.6-6 10.8a6 6 0 0 0 12 0C18 10.1 12 3.5 12 3.5Z"/></svg>';
const ICON_WIND = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8.5h10.5a3 3 0 1 0-3-3M3 12.5h15a3 3 0 1 1-3 3M3 16.5h6"/></svg>';
// The daily timeline lines up with the Aerogram's day columns, and the Aerogram then drops its own jump
// strip. When the Aerogram fits, the columns stretch with it ('fit'); when it is wider than the screen
// (phones), the timeline uses the same pixel widths and scrolls sideways together with it ('scroll').
function tlMode(D) {
  const ww = ($('#mgWrap') || {}).clientWidth || 0; if (!D || !ww) return '';
  return MG.L + MG.R + D.N * 4.2 <= ww ? 'fit' : 'scroll';
}
function tlAligned(D) { return !!tlMode(D); }
// keep the timeline, its mini copy and the Aerogram scrolled to the same hours
function tlSync() {
  const els = ['#mgWrap', '#dayStrip', '#miniDays'].map(q => $(q)); if (els.some(e => !e) || els[0]._sync) return; els[0]._sync = true;
  let lock = false;
  els.forEach(from => from.addEventListener('scroll', () => {
    if (lock) return; lock = true;
    els.forEach(to => { if (to !== from && (to.id === 'mgWrap' || to.classList.contains('synced'))) to.scrollLeft = from.scrollLeft; });
    requestAnimationFrame(() => { lock = false; });
  }, { passive: true }));
}
function renderDays() { renderDaysInto($('#dayStrip')); renderDaysInto($('#miniDays')); }
function renderDaysInto(el) {
  const D = st.D; if (!el) return;
  if (!D) { el.innerHTML = Array.from({ length: 7 }, () => '<div class="tl-d"><div class="skel tl-sk"></div></div>').join(''); return; }
  const now = Date.now() / 1000, nowF = (now - D.t[0]) / 3600, mode = tlMode(D), al = !!mode;
  el.classList.toggle('aligned', al); el.classList.toggle('synced', mode === 'scroll');
  // gutters follow the Aerogram's position inside its panel, so day lines land on the chart's day lines
  const wr = al ? $('#mgWrap').getBoundingClientRect() : null, er = al ? el.getBoundingClientRect() : null;
  const gl = al ? Math.round(MG.L + Math.max(0, wr.left - er.left)) : 0, gr = al ? Math.round(MG.R + Math.max(0, er.right - wr.right)) : 0;
  const W = al ? Math.max($('#mgWrap').clientWidth, MG.L + MG.R + D.N * 4.2) : 0, cwPx = al ? (W - MG.L - MG.R) / D.N : 0;
  el.style.gridTemplateColumns = !al ? '' : mode === 'fit'
    ? gl + 'px ' + D.days.map(d => 'minmax(0,' + (d.i1 - d.i0) + 'fr)').join(' ') + ' ' + gr + 'px'
    : gl + 'px ' + D.days.map(d => ((d.i1 - d.i0) * cwPx).toFixed(2) + 'px').join(' ') + ' ' + gr + 'px';
  tlSync();
  el.innerHTML = (al ? '<div class="tl-g" aria-hidden="true"><span class="gu">Daily</span><span>Jump</span></div>' : '') + D.days.map((d, k) => {
    const sel = st.sel >= d.i0 && st.sel < d.i1, today = now >= d.t && now < d.t + 86400;
    let g = 0, w = 0, b = 0, cells = '';
    for (let i = d.i0; i < d.i1; i++) { const r = D.der[i].rate.lvl; if (r === 'good') g++; else if (r === 'warn') w++; else if (r === 'bad') b++; cells += '<i' + (r === 'night' ? '' : ' style="background:' + RATE[r].c + '"') + '></i>'; }
    const n = d.i1 - d.i0, mk = nowF >= d.i0 && nowF < d.i1 ? '<b style="left:' + ((nowF - d.i0 + 0.5) / n * 100).toFixed(1) + '%"></b>' : '';
    const o = D.tz.parts(d.t + 43200), colPx = (d.i1 - d.i0) * cwPx;
    if (al && colPx < 96) return '<button class="tl-d narrow' + (sel ? ' sel' : '') + '" data-k="' + k + '" title="' + esc(o.weekday + ' ' + o.month + ' ' + o.day + ': ' + fT(d.tmax) + ' / ' + fT(d.tmin) + ', daylight hours ' + g + ' jumpable, ' + w + ' marginal, ' + b + ' hold') + '">' + (colPx >= 26 ? '<span class="tl-dn' + (today ? ' today' : '') + '">' + esc(colPx >= 54 ? (today ? 'Today' : o.weekday) : (today ? 'Tdy' : o.weekday.slice(0, 2))) + '</span>' : '') + '<span class="tl-j" aria-hidden="true">' + cells + mk + '</span></button>';
    return '<button class="tl-d' + (sel ? ' sel' : '') + '" data-k="' + k + '" title="' + esc(o.weekday + ' ' + o.month + ' ' + o.day + ': daylight hours ' + g + ' jumpable, ' + w + ' marginal, ' + b + ' hold') + '">' +
      '<span class="tl-dn' + (today ? ' today' : '') + '">' + (today ? 'Today' : esc(o.weekday + ' ' + o.day)) + '</span>' +
      '<span class="tl-top"><svg class="tl-ic" viewBox="0 0 24 24" aria-hidden="true">' + GLYPH[glyphFor(d.wc)] + '</svg><span><span class="tl-hi">' + fT(d.tmax, false) + '</span><span class="tl-lo">' + fT(d.tmin, false) + '</span></span></span>' +
      '<span class="tl-x"><span title="Precipitation chance">' + ICON_DROP + (ok(d.pmax) ? Math.round(d.pmax) + '%' : fPr(d.psum)) + '</span><span title="Max gust">' + ICON_WIND + fW(d.gmax) + '</span></span>' +
      '<span class="tl-j" aria-hidden="true">' + cells + mk + '</span></button>';
  }).join('') + (al ? '<div class="tl-g r" aria-hidden="true"><span class="gu">' + U.tU() + '<br>' + esc(U.wU()) + ' gust</span><span></span></div>' : '');
  $$('.tl-d', el).forEach(b => b.onclick = () => { const d = D.days[+b.dataset.k]; let best = d.i0; for (let i = d.i0; i < d.i1; i++) if (D.lh[i] === 12) best = i; select(best, false); });
  if (mode === 'scroll') el.scrollLeft = $('#mgWrap').scrollLeft;
}

/* ============================================================
   Meteogram and airgram (one canvas, shared time axis)
   ============================================================ */
const MG = { L: 62, R: 72 };
function mgLayout(D, W) {
  const panels = [
    { id: 'hdr', h: 36 }, { id: 'jump', h: tlAligned(D) ? 0 : 11 },
    { id: 'air', h: 340, title: 'Sky Aloft Conditions' },
    { id: 'sfc', h: 238, title: 'Surface Conditions' }
  ];
  let y = 0; panels.forEach(p => { p.y0 = y; p.top = y + (p.title ? 22 : 0); p.bot = y + p.h; y += p.h + (p.title ? 10 : 2); });
  const cw = (W - MG.L - MG.R) / D.N;
  return { panels, H: y + 18, W, cw, P: Object.fromEntries(panels.map(p => [p.id, p])) };
}
function renderMG() {
  const D = st.D, wrap = $('#mgWrap'), base = $('#mg'), ov = $('#mgOv');
  if (!D) { base.style.display = 'none'; return; }
  base.style.display = 'block';
  const W = Math.max(wrap.clientWidth, MG.L + MG.R + D.N * 4.2);
  const lay = mgLayout(D, W); st.mg = lay;
  const x = sizeCanvas(base, W, lay.H); sizeCanvas(ov, W, lay.H);
  const { L, R } = MG, cw = lay.cw, N = D.N, s = D.s, P = lay.P;
  const X = i => L + (i + 0.5) * cw, X0 = i => L + i * cw, PW = W - L - R;
  x.clearRect(0, 0, W, lay.H);
  const yTop = P.jump.top, yBot = P.sfc.bot;
  // night: a band behind the hour labels only, so no data is dimmed
  x.fillStyle = isDark() ? 'rgba(0,0,0,.38)' : 'rgba(16,24,40,.075)';
  for (let i = 0; i < N; i++) if (s.is_day[i] === 0) { let j = i; while (j + 1 < N && s.is_day[j + 1] === 0) j++; x.fillRect(X0(i), 19, (j - i + 1) * cw, 17); i = j; }
  // header: days + hour ticks
  x.textBaseline = 'middle';
  D.dayStart.forEach((i0, k) => {
    const i1 = D.dayStart[k + 1] != null ? D.dayStart[k + 1] : N; const wpx = (i1 - i0) * cw; const o = D.tz.parts(D.t[i0]);
    const lbl = wpx > 90 ? o.weekday + ' ' + o.month + ' ' + o.day : wpx > 46 ? o.weekday + ' ' + o.day : o.weekday.slice(0, 2);
    x.font = TFONT(13); x.fillStyle = CV['--text']; x.textAlign = 'center'; x.fillText(lbl, X0(i0) + wpx / 2, 11);
    x.strokeStyle = CV['--grid-strong']; x.lineWidth = 1; x.beginPath(); x.moveTo(Math.round(X0(i0)) + .5, 2); x.lineTo(Math.round(X0(i0)) + .5, yBot); x.stroke();
  });
  const tickH = [1, 2, 3, 6, 12].find(hh => hh * cw >= 24) || 24;
  x.font = FONT(500, 10); x.fillStyle = CV['--faint']; x.textAlign = 'center';
  x.strokeStyle = CV['--grid-strong']; x.lineWidth = 1;
  for (let i = 0; i < N; i++) { const h = D.lh[i]; if (h % tickH === 0 && h !== 0) { x.fillText(D.tz.hShort(D.t[i]), X(i), 27); x.beginPath(); x.moveTo(Math.round(X(i)) + .5, 33); x.lineTo(Math.round(X(i)) + .5, 37); x.stroke(); } }
  // jump strip
  const pj = P.jump;
  if (pj.h > 0) {
    for (let i = 0; i < N; i++) { const r = D.der[i].rate.lvl; x.fillStyle = r === 'night' ? CV['--surface-3'] : RATE[r].c.startsWith('var') ? CV[RATE[r].c.slice(4, -1)] : RATE[r].c; x.fillRect(X0(i) + (cw > 3 ? .5 : 0), pj.top + 3, Math.max(1, cw - (cw > 3 ? 1 : 0)), 5); }
    leftLabel(x, 'Jump', pj.top + 5.5);
  }
  // panels
  panelAir(x, D, lay, X, X0); panelSfc(x, D, lay, X, X0);
  // now line
  const nowF = (Date.now() / 1000 - D.t[0]) / 3600;
  if (nowF >= 0 && nowF < N) { const nx = L + (nowF + 0.5) * cw; x.strokeStyle = CV['--text']; x.globalAlpha = .55; x.setLineDash([3, 3]); x.beginPath(); x.moveTo(nx, yTop); x.lineTo(nx, yBot); x.stroke(); x.setLineDash([]); x.globalAlpha = 1; haloText(x, 'Now', nx, yBot + 9, CV['--text'], 'center', FONT(700, 10)); }
  drawMgOverlay();
  renderMgLegend();
}
function leftLabel(x, t, y) { x.font = FONT(600, 10.5); x.fillStyle = CV['--muted']; x.textAlign = 'right'; x.textBaseline = 'middle'; x.fillText(t, MG.L - 8, y); }
function panelFrame(x, D, lay, p, ticks, fmt, yv, opts = {}) {
  const { L, R } = MG, W = lay.W;
  x.strokeStyle = CV['--grid']; x.lineWidth = 1; x.font = FONT(500, 10.5); x.fillStyle = CV['--faint']; x.textAlign = 'right'; x.textBaseline = 'middle';
  ticks.forEach(t => { const y = Math.round(yv(t)) + .5; if (y < p.top - 1 || y > p.bot + 1) return; x.beginPath(); x.moveTo(L, y); x.lineTo(W - R, y); x.stroke(); x.fillText(fmt(t), L - 8, y); });
  // title row
  x.textAlign = 'left'; x.font = TFONT(15); x.fillStyle = CV['--text']; x.fillText(p.titleText || p.title, L + 10, p.y0 + 10);
  if (p.hint) { const tw0 = x.measureText(p.titleText || p.title).width; x.font = FONT(500, 11); x.fillStyle = CV['--faint']; x.fillText(p.hint, L + 10 + tw0 + 12, p.y0 + 10); }
  if (opts.legend) { let lx = L + x.measureText(p.titleText || p.title).width + 16; x.font = FONT(500, 11); opts.legend.forEach(([c, t, dash]) => { x.strokeStyle = c; x.fillStyle = c; x.lineWidth = 2.5; if (dash) x.setLineDash([4, 3]); x.beginPath(); x.moveTo(lx, p.y0 + 10); x.lineTo(lx + 14, p.y0 + 10); x.stroke(); x.setLineDash([]); x.fillStyle = CV['--muted']; x.fillText(t, lx + 19, p.y0 + 10); lx += 19 + x.measureText(t).width + 14; }); }
  if (opts.unit) { x.font = FONT(500, 10); x.fillStyle = CV['--faint']; x.textAlign = 'right'; x.fillText(opts.unit, L - 8, p.y0 + 10); }
  if (opts.sec && S.u2) { x.font = FONT(500, 9.5); x.fillStyle = CV['--faint']; x.globalAlpha = .85; x.textAlign = 'left'; x.textBaseline = 'middle'; ticks.forEach(t => { const y = yv(t); if (y < p.top + (opts.secSkipTop || 0) || y > p.bot + 1) return; x.fillText(opts.sec(t), W - R + 8, y); }); if (opts.secUnit) x.fillText(opts.secUnit, W - R + 8, p.y0 + 10); x.globalAlpha = 1; }
  x.strokeStyle = CV['--border-strong']; x.lineWidth = 1; x.beginPath(); x.moveTo(L, Math.round(p.bot) + .5); x.lineTo(W - R, Math.round(p.bot) + .5); x.stroke();
}
function line(x, D, X, yv, arr, color, w = 2, dash) {
  x.strokeStyle = color; x.lineWidth = w; x.lineJoin = 'round'; x.lineCap = 'round'; if (dash) x.setLineDash(dash);
  x.beginPath(); let pen = false; for (let i = 0; i < D.N; i++) { const v = arr[i]; if (!ok(v)) { pen = false; continue; } const px = X(i), py = yv(v); if (!pen) { x.moveTo(px, py); pen = true; } else x.lineTo(px, py); } x.stroke(); x.setLineDash([]);
}
function panelAir(x, D, lay, X, X0) {
  const p = lay.P.air, { L, R } = MG, W = lay.W, N = D.N, G = D.G, top = S.airTopFt, ph = p.bot - p.top;
  const yA = ft => p.bot - ft / top * ph; p.yA = yA;
  p.hint = ({ clouds: 'cloud cover', temp: 'temperature', wind: 'wind speed' })[S.fill] + (S.iso ? ' · isotherms' : '') + (S.barbs ? ' · wind barbs (kt)' : '');
  x.fillStyle = CV['--sky']; x.fillRect(L, p.top, W - L - R, ph);
  const ticks = altTicksFt(top, 6);
  panelFrame(x, D, lay, p, ticks, v => kAft(v), yA, { unit: U.aU() + ' AGL' });
  // right axis (MSL)
  x.font = FONT(500, 10.5); x.fillStyle = CV['--faint']; x.textAlign = 'left'; x.textBaseline = 'middle';
  ticks.forEach(v => x.fillText(kAft(v + D.loc.elevFt), W - R + 8, yA(v)));
  x.font = FONT(500, 10); x.fillText(U.aU() + ' MSL', W - R + 8, p.y0 + 10);
  if (!D.hasUpper) { x.font = FONT(500, 13); x.fillStyle = CV['--muted']; x.textAlign = 'center'; x.fillText('No upper-air data from ' + modelName(omModel()) + '. Try GFS + HRRR, HRRR, GFS, ICON or GEM.', L + (W - L - R) / 2, p.top + ph / 2); return; }
  // field image: bilinear interpolation of the model grid at screen resolution, then stepped bands with crisp edges
  const nR = G.nR, PWp = Math.max(1, Math.round(W - L - R)), PHp = Math.max(1, Math.round(ph));
  const oc = document.createElement('canvas'); oc.width = PWp; oc.height = PHp; const ic = oc.getContext('2d'); const img = ic.createImageData(PWp, PHp), px = img.data;
  const dark = isDark(), cloudTint = dark ? [150, 156, 166] : [252, 253, 255], WR = dark ? W_RAMP_D : W_RAMP_L;
  const cols = cloudSteps(), rowFt = G.dz * 3.28084;
  const cI0 = new Int32Array(PWp), cI1 = new Int32Array(PWp), cA = new Float32Array(PWp);
  for (let c = 0; c < PWp; c++) { const f = (c + 0.5) / PWp * N - 0.5, i0 = Math.floor(f); cI0[c] = clamp(i0, 0, N - 1); cI1[c] = clamp(i0 + 1, 0, N - 1); cA[c] = clamp(f - i0, 0, 1); }
  const lerp2 = (F, i0, i1, ax, r0, r1, ay) => {
    const a = F[i0 * nR + r0], b = F[i1 * nR + r0], c = F[i0 * nR + r1], d = F[i1 * nR + r1]; let sm = 0, wt = 0, ww;
    ww = (1 - ax) * (1 - ay); if (ww > 0 && a === a) { sm += a * ww; wt += ww; } ww = ax * (1 - ay); if (ww > 0 && b === b) { sm += b * ww; wt += ww; }
    ww = (1 - ax) * ay; if (ww > 0 && c === c) { sm += c * ww; wt += ww; } ww = ax * ay; if (ww > 0 && d === d) { sm += d * ww; wt += ww; }
    return wt > 1e-6 ? sm / wt : NaN;
  };
  const cache = new Map(), bandCol = (key, fn) => { let v = cache.get(key); if (!v) { v = fn(); cache.set(key, v); } return v; };
  const cs = cloudStep(), nb = cols.length - 1, WASH = cols.map(() => 0);   // temp and wind fills show only their own field
  for (let y = 0; y < PHp; y++) {
    const fr = ((PHp - y - 0.5) / PHp * top) / rowFt - 0.5, r0 = Math.floor(fr), ay = clamp(fr - r0, 0, 1), R0 = clamp(r0, 0, nR - 1), R1 = clamp(r0 + 1, 0, nR - 1);
    for (let c = 0; c < PWp; c++) {
      const o = (y * PWp + c) * 4, i0 = cI0[c], i1 = cI1[c], ax = cA[c];
      const tv = lerp2(G.t, i0, i1, ax, R0, R1, ay); if (tv !== tv) { px[o + 3] = 0; continue; }
      const cc = lerp2(G.cc, i0, i1, ax, R0, R1, ay), b = cc === cc ? Math.min(nb, Math.max(0, Math.floor(cc / cs))) : 0;
      let rgb;
      if (S.fill === 'clouds') rgb = cols[b];
      else {
        let base;
        if (S.fill === 'temp') { const tb = tBand(tv); base = bandCol('t' + tb, () => rampColor(T_RAMP, tb)); }
        else { const wv = lerp2(G.ws, i0, i1, ax, R0, R1, ay); if (wv !== wv) base = cols[0]; else { const wb = wBand(wv); base = bandCol('w' + wb, () => rampColor(WR, wb)); } }
        const k = WASH[b]; rgb = k ? bandCol('m' + base.join() + b, () => [base[0] + (cloudTint[0] - base[0]) * k, base[1] + (cloudTint[1] - base[1]) * k, base[2] + (cloudTint[2] - base[2]) * k]) : base;
      }
      px[o] = rgb[0]; px[o + 1] = rgb[1]; px[o + 2] = rgb[2]; px[o + 3] = 255;
    }
  }
  ic.putImageData(img, 0, 0);
  x.save(); x.beginPath(); x.rect(L, p.top, W - L - R, ph); x.clip();
  x.imageSmoothingEnabled = true; x.drawImage(oc, L, p.top, W - L - R, ph);
  // light grid on top of the fill
  x.strokeStyle = CV['--grid']; x.lineWidth = 1; ticks.forEach(v => { const y = Math.round(yA(v)) + .5; x.beginPath(); x.moveTo(L, y); x.lineTo(W - R, y); x.stroke(); });
  // night tint over field
  const gy = r => p.bot - ((r + 0.5) * G.dz * 3.28084) / top * ph, gx = gi => L + (gi + 0.5) * lay.cw;
  // isotherms
  if (S.iso) {
    const step = S.units.temp === 'F' ? 10 : 5; const T = new Float32Array(G.t.length); for (let k = 0; k < T.length; k++) T[k] = ok(G.t[k]) ? U.t(G.t[k]) : NaN;
    let mn = Infinity, mx = -Infinity; for (const v of T) if (ok(v)) { mn = Math.min(mn, v); mx = Math.max(mx, v); }
    const fzv = U.t(0); const lvls = []; for (let v = Math.ceil(mn / step) * step; v <= mx; v += step) lvls.push(v); if (fzv > mn && fzv < mx && !lvls.includes(fzv)) lvls.push(fzv);
    lvls.forEach(lv => {
      const segs = contour(T, N, nR, lv); if (!segs.length) return; const isFz = Math.abs(lv - fzv) < 1e-6;
      x.strokeStyle = isFz ? CV['--s-fz'] : (dark ? 'rgba(255,255,255,.55)' : 'rgba(20,24,30,.42)'); x.lineWidth = isFz ? 1.8 : 1; if (!isFz) x.setLineDash([]);
      x.beginPath(); segs.forEach(sg => { x.moveTo(gx(sg[0]), gy(sg[1])); x.lineTo(gx(sg[2]), gy(sg[3])); }); x.stroke();
      // labels about every 260 px
      const every = 260; let nextX = L + 60;
      segs.slice().sort((a, b) => a[0] - b[0]).forEach(sg => { const px = gx(sg[0]), py = gy(sg[1]); if (px >= nextX && py > p.top + 16 && py < p.bot - 10) { haloText(x, Math.round(lv) + '°', px, py, isFz ? CV['--s-fz'] : CV['--text'], 'center', FONT(600, 10)); nextX = px + every; } });
    });
  } else {
    x.strokeStyle = CV['--s-fz']; x.lineWidth = 1.6; x.setLineDash([5, 4]); x.beginPath(); let pen = false;
    for (let i = 0; i < N; i++) { const f = D.der[i].fz; if (!ok(f)) { pen = false; continue; } const ft = f * 3.28084; if (ft > top) { pen = false; continue; } const py = yA(ft); if (!pen) { x.moveTo(X(i), py); pen = true; } else x.lineTo(X(i), py); }
    x.stroke(); x.setLineDash([]);
  }
  // exit / deploy reference lines
  [[S.exitFt, 'Exit'], [S.deployFt, 'Open']].forEach(([ft, t]) => { if (ft >= top) return; const y = Math.round(yA(ft)) + .5; x.strokeStyle = CV['--text']; x.globalAlpha = .35; x.setLineDash([6, 4]); x.beginPath(); x.moveTo(L, y); x.lineTo(W - R, y); x.stroke(); x.setLineDash([]); x.globalAlpha = 1; haloText(x, t + ' ' + kAft(ft), W - R - 6, y - 8, CV['--text'], 'right', FONT(700, 10)); });
  // barbs
  if (S.barbs) {
    const hs = [1, 2, 3, 4, 6, 8, 12].find(h => h * lay.cw >= 40) || 24;
    const as = (metric() ? [150, 300, 600, 900, 1200, 1500].map(m => m / 0.3048) : [500, 1000, 2000, 3000, 4000, 5000]).find(a => a / top * ph >= 36) || 5000;
    x.strokeStyle = dark ? 'rgba(235,237,240,.5)' : 'rgba(22,24,29,.42)'; x.fillStyle = x.strokeStyle; x.lineWidth = 1.2;
    for (let i = 0; i < N; i++) { if (D.lh[i] % hs !== 0) continue; const Pp = D.prof[i]; for (let a = as; a < top - as * 0.4; a += as) { const q = at(Pp, D.elev + a * 0.3048); if (q) drawBarb(x, X(i), yA(a), q.ws, q.wd, 14); } }
  }
  x.restore();
  // ground
  x.strokeStyle = CV['--muted']; x.lineWidth = 2; x.beginPath(); x.moveTo(L, p.bot); x.lineTo(W - R, p.bot); x.stroke();
}
function contour(F, N, nR, lv) {
  const out = [];
  for (let i = 0; i < N - 1; i++) for (let r = 0; r < nR - 1; r++) {
    const a = F[i * nR + r], b = F[(i + 1) * nR + r], c = F[(i + 1) * nR + r + 1], d = F[i * nR + r + 1];
    if (!ok(a) || !ok(b) || !ok(c) || !ok(d)) continue;
    const idx = (a > lv ? 1 : 0) | (b > lv ? 2 : 0) | (c > lv ? 4 : 0) | (d > lv ? 8 : 0); if (idx === 0 || idx === 15) continue;
    const B = () => [i + (lv - a) / (b - a), r], Rr = () => [i + 1, r + (lv - b) / (c - b)], T = () => [i + (lv - d) / (c - d), r + 1], Lf = () => [i, r + (lv - a) / (d - a)];
    const add = (p, q) => out.push([p[0], p[1], q[0], q[1]]);
    switch (idx) {
      case 1: case 14: add(Lf(), B()); break; case 2: case 13: add(B(), Rr()); break; case 3: case 12: add(Lf(), Rr()); break;
      case 4: case 11: add(Rr(), T()); break; case 6: case 9: add(B(), T()); break; case 7: case 8: add(Lf(), T()); break;
      case 5: if ((a + b + c + d) / 4 > lv) { add(Lf(), T()); add(B(), Rr()); } else { add(Lf(), B()); add(Rr(), T()); } break;
      case 10: if ((a + b + c + d) / 4 > lv) { add(Lf(), B()); add(Rr(), T()); } else { add(Lf(), T()); add(B(), Rr()); } break;
    }
  }
  return out;
}
/* Surface chart: temperature and dew point (left axis), wind and gusts (right axis, from zero),
   precipitation bars (own scale, peak labelled per day), MSL pressure (own scale, highs and lows labelled).
   Both axes share the same gridlines so neither needs its own grid. */
function sfcScales(D, K) {
  // tight fit: the data fills the plot (with a little padding), so changes read clearly
  const s = D.s, N = D.N, fdeg = S.units.temp === 'F';
  let tmn = Infinity, tmx = -Infinity;
  for (let i = 0; i < N; i++) [s.temperature_2m[i], s.dew_point_2m[i]].forEach(v => { if (ok(v)) { const u = U.t(v); tmn = Math.min(tmn, u); tmx = Math.max(tmx, u); } });
  if (!isFinite(tmn)) { tmn = 0; tmx = 10; }
  const rng = Math.max(tmx - tmn, fdeg ? 4 : 2), a = tmn - rng * 0.05, b = tmx + rng * 0.05;
  const tStep = (fdeg ? [1, 2, 2.5, 4, 5, 10, 15, 20, 25, 50] : [0.5, 1, 2, 2.5, 4, 5, 10, 20]).find(v => Math.ceil(b / v) - Math.floor(a / v) <= K) || 50;
  const used = Math.ceil(b / tStep) - Math.floor(a / tStep);
  const tLo = (Math.floor(a / tStep) - Math.floor((K - used) / 2)) * tStep;
  let wmx = 0; for (let i = 0; i < N; i++) [s.wind_speed_10m[i], s.wind_gusts_10m[i]].forEach(v => { if (ok(v)) wmx = Math.max(wmx, v); });
  let wNeed = Math.max(U.w(wmx) * 1.06, U.w(4));
  [S.cautionKt, S.limitKt].forEach(k => { if (U.w(k) <= U.w(wmx) * 1.3) wNeed = Math.max(wNeed, U.w(k) * 1.04); });   // show a limit line only when the wind gets near it
  const wStep = [1, 2, 2.5, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50, 100].find(v => v * K >= wNeed) || 100;
  const score = K * wStep / wNeed + K * tStep / (b - a) + (K === 3 ? 0.3 : K === 7 ? 0.2 : 0);
  return { K, tLo, tStep, tHi: tLo + K * tStep, wStep, wTop: K * wStep, score };
}
function panelSfc(x, D, lay, X, X0) {
  const p = lay.P.sfc, s = D.s, W = lay.W, { L, R } = MG, N = D.N, cw = lay.cw, sh = S.sfcShow;
  const yCh = p.top + 1, yAr = p.top + 16, y0 = p.top + 36, y1 = p.bot, ph = y1 - y0;
  const sc = [4, 5, 6, 3, 7].map(k => sfcScales(D, k)).sort((a, b) => a.score - b.score)[0], K = sc.K;
  const yT = v => y1 - (v - sc.tLo) / (sc.tHi - sc.tLo) * ph, yW = v => y1 - v / sc.wTop * ph;
  const fdeg = S.units.temp === 'F', u2 = S.u2;
  const showT = sh.temp || sh.dew, showW = sh.wind || sh.gust;
  const fmtT = v => (Number.isInteger(v) ? v : v.toFixed(1)) + '°', fmtW = v => Number.isInteger(v) ? String(v) : v.toFixed(1);
  // title row and axis units
  x.textBaseline = 'middle'; x.textAlign = 'left'; x.font = TFONT(15); x.fillStyle = CV['--text']; x.fillText('Surface Conditions', L + 10, p.y0 + 10);
  const tw = x.measureText('Surface Conditions').width; x.font = FONT(500, 11); x.fillStyle = CV['--faint'];
  const hint = 'left axis temperature · right axis wind · bars precipitation · dotted line pressure';
  if (L + 10 + tw + 12 + x.measureText(hint).width < W - R - 8) x.fillText(hint, L + 10 + tw + 12, p.y0 + 10);
  // label boxes: fixed labels and daily extremes win; precipitation and pressure labels are dropped where they would collide
  const boxes = [], late = [], lblBox = (t, cx, cy, al, f) => { x.font = f || FONT(600, 9.5); const w = x.measureText(t).width; const x0 = al === 'right' ? cx - w : al === 'left' ? cx : cx - w / 2; return [x0 - 2, cy - 6, x0 + w + 2, cy + 6]; };
  const hit = b => boxes.some(q => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]);
  const unitPair = (prim, secU, xr, align) => { x.font = FONT(600, 10); const pw = x.measureText(prim).width; x.font = FONT(500, 9.5); const sw = u2 ? x.measureText(secU).width + 4 : 0; x.textAlign = 'left'; const x0 = align === 'right' ? xr - pw - sw : xr; x.font = FONT(600, 10); x.fillStyle = CV['--muted']; x.fillText(prim, x0, p.y0 + 10); if (u2) { x.font = FONT(500, 9.5); x.fillStyle = CV['--faint']; x.fillText(secU, x0 + pw + 4, p.y0 + 10); } };
  if (showT) unitPair(U.tU(), fdeg ? '°C' : '°F', L - 8, 'right');
  if (showW) unitPair(U.wU(), U2.wU(), W - R + 8, 'left');
  // shared gridlines and both axes
  for (let k = 0; k <= K; k++) {
    const y = Math.round(y1 - k / K * ph) + .5;
    x.strokeStyle = k === 0 ? CV['--border-strong'] : CV['--grid']; x.lineWidth = 1; x.beginPath(); x.moveTo(L, y); x.lineTo(W - R, y); x.stroke();
    const dy = u2 ? 5.5 : 0;
    if (showT) { const v = sc.tLo + k * sc.tStep; x.textAlign = 'right'; x.font = FONT(500, 10.5); x.fillStyle = CV['--faint']; x.fillText(fmtT(v), L - 8, y - dy); if (u2) { x.font = FONT(500, 9); x.globalAlpha = .8; x.fillText(Math.round(fdeg ? (v - 32) * 5 / 9 : v * 9 / 5 + 32) + '°', L - 8, y + dy); x.globalAlpha = 1; } }
    if (showW) { const v = k * sc.wStep; x.textAlign = 'left'; x.font = FONT(500, 10.5); x.fillStyle = CV['--faint']; x.fillText(fmtW(v), W - R + 8, y - dy); if (u2) { x.font = FONT(500, 9); x.globalAlpha = .8; x.fillText(U2.w(U.wInv(v)).split(' ')[0], W - R + 8, y + dy); x.globalAlpha = 1; } }
  }
  x.save(); x.beginPath(); x.rect(L, p.top, W - L - R, y1 - p.top + 1); x.clip();
  // precipitation: chance strip on top, bars from the baseline (own scale, up to half the plot)
  if (sh.precip) {
    for (let i = 0; i < N; i++) { const pp = s.precipitation_probability[i]; if (!ok(pp) || pp <= 0) continue; x.fillStyle = CV['--accent']; x.globalAlpha = .1 + .8 * pp / 100; x.fillRect(X0(i), yCh, cw + .4, 7); }
    x.globalAlpha = 1;
    let pmx = 0; for (let i = 0; i < N; i++) if (ok(s.precipitation[i])) pmx = Math.max(pmx, s.precipitation[i]);
    const pTop = Math.max(pmx * 1.1, 1), yP = mm => y1 - Math.min(mm, pTop) / pTop * ph * 0.5, bw = Math.max(1, cw * .72);
    for (let i = 0; i < N; i++) { const v = s.precipitation[i]; if (!ok(v) || v < 0.02) continue; const snow = ok(s.snowfall[i]) && s.snowfall[i] > 0.01; x.fillStyle = snow ? CV['--s-snow'] : CV['--s-rain']; x.globalAlpha = .72; const hgt = Math.max(1.5, y1 - yP(v)); x.beginPath(); if (x.roundRect && bw > 4) x.roundRect(X(i) - bw / 2, y1 - hgt, bw, hgt, [2, 2, 0, 0]); else x.rect(X(i) - bw / 2, y1 - hgt, bw, hgt); x.fill(); }
    x.globalAlpha = 1;
    D.dayStart.forEach((i0, k) => { const i1 = D.dayStart[k + 1] != null ? D.dayStart[k + 1] : N; let bi = -1, bv = 0; for (let i = i0; i < i1; i++) { const v = s.precipitation[i]; if (ok(v) && v > bv) { bv = v; bi = i; } } if (bi >= 0 && bv >= 0.25) late.push([fPr(bv, false), X(bi), yP(bv) - 7]); });
  }
  // wind limits
  if (showW) [[S.cautionKt, 'Caution', CV['--warn']], [S.limitKt, 'Limit', CV['--bad']]].forEach(([k, t, c]) => { const y = yW(U.w(k)); if (y < y0) return; x.strokeStyle = c; x.lineWidth = 1.1; x.setLineDash([5, 4]); x.beginPath(); x.moveTo(L, y); x.lineTo(W - R, y); x.stroke(); x.setLineDash([]); boxes.push(lblBox(t + ' ' + Math.round(U.w(k)), W - R - 6, y - 8, 'right', FONT(600, 10))); haloText(x, t + ' ' + Math.round(U.w(k)), W - R - 6, y - 8, CV['--muted'], 'right', FONT(600, 10)); });
  // freezing reference
  const fz = U.t(0); if (showT && fz > sc.tLo && fz < sc.tHi) { const y = yT(fz); x.strokeStyle = CV['--s-fz']; x.globalAlpha = .7; x.lineWidth = 1; x.setLineDash([2, 3]); x.beginPath(); x.moveTo(L, y); x.lineTo(W - R, y); x.stroke(); x.setLineDash([]); x.globalAlpha = 1; boxes.push(lblBox('Freezing', L + 6, y - 8, 'left', FONT(600, 10))); haloText(x, 'Freezing', L + 6, y - 8, CV['--s-fz'], 'left', FONT(600, 10)); }
  // pressure (own scale, middle of the plot)
  if (sh.pres) {
    const pr = Array.from(s.pressure_msl, v => ok(v) ? U.p(v) : NaN); let qmn = Infinity, qmx = -Infinity, imn = -1, imx = -1, ilast = -1;
    pr.forEach((v, i) => { if (!ok(v)) return; ilast = i; if (v < qmn) { qmn = v; imn = i; } if (v > qmx) { qmx = v; imx = i; } });
    if (imn >= 0) {
      const inHg = S.units.pres === 'inHg', mid = (qmn + qmx) / 2, span = Math.max(qmx - qmn, inHg ? 0.15 : 5);
      const yQ = v => y0 + ph * 0.42 - (v - mid) / span * ph * 0.5;
      line(x, D, X, yQ, pr, CV['--muted'], 1.6, [1.5, 3]);
      const lab = v => inHg ? v.toFixed(2) : String(Math.round(v)), placed = [];
      x.font = FONT(600, 9.5);
      const put = (i, dy, al) => { const t = lab(pr[i]), hw = x.measureText(t).width / 2 + 3; let px = X(i); if (al === 'right') px = Math.min(px, W - R - 4) - hw; px = clamp(px, L + hw, W - R - hw); if (placed.some(q => Math.abs(q - px) < 46)) return; placed.push(px); late.push([t, px, yQ(pr[i]) + dy]); };
      if (qmx - qmn >= (inHg ? 0.02 : 0.6)) { put(imx, -9); put(imn, 10); }
      put(ilast, -9, 'right');
    }
  }
  // lines: dew point, temperature, gusts (band to wind), wind
  const tt = Array.from(s.temperature_2m, U.t), td = Array.from(s.dew_point_2m, U.t), ws = Array.from(s.wind_speed_10m, U.w), wg = Array.from(s.wind_gusts_10m, U.w);
  if (sh.gust && sh.wind) { x.fillStyle = CV['--s-wind']; x.globalAlpha = isDark() ? .16 : .11; x.beginPath(); let st0 = false; for (let i = 0; i < N; i++) { if (!ok(wg[i])) continue; if (!st0) { x.moveTo(X(i), yW(wg[i])); st0 = true; } else x.lineTo(X(i), yW(wg[i])); } for (let i = N - 1; i >= 0; i--) if (ok(ws[i])) x.lineTo(X(i), yW(ws[i])); x.closePath(); x.fill(); x.globalAlpha = 1; }
  if (sh.dew) line(x, D, X, yT, td, CV['--s-dew'], 1.8);
  if (sh.temp) line(x, D, X, yT, tt, CV['--s-temp'], 2.2);
  if (sh.gust) line(x, D, X, yW, wg, CV['--s-gust'], 1.1);
  if (sh.wind) line(x, D, X, yW, ws, CV['--s-wind'], 2.2);
  // daily high / low labels in the line colour (temperature and sustained wind)
  const ext = (arr, yf, col, fmt) => D.dayStart.forEach((i0, k) => {
    const i1 = D.dayStart[k + 1] != null ? D.dayStart[k + 1] : N; if ((i1 - i0) * cw < 36) return;
    let hi = -1, lo = -1; for (let i = i0; i < i1; i++) { if (!ok(arr[i])) continue; if (hi < 0 || arr[i] > arr[hi]) hi = i; if (lo < 0 || arr[i] < arr[lo]) lo = i; }
    if (hi < 0) return; const f = FONT(700, 9.5), cx = i => clamp(X(i), L + 12, W - R - 12);
    const put = (t, px, py, dir) => {
      x.font = f; const w = x.measureText(t).width + 6, cand = [[px, py], [px - w, py], [px + w, py], [px, py + dir * 13], [px + w, py + dir * 13], [px - w, py + dir * 13], [px, py + dir * 25], [px + w * 2, py]];
      let c = cand.find(([a, b]) => a > L + 8 && a < W - R - 8 && b > y0 + 4 && b < y1 - 3 && !hit(lblBox(t, a, b, 'center', f))) || cand[0];
      boxes.push(lblBox(t, c[0], c[1], 'center', f)); haloText(x, t, c[0], c[1], col, 'center', f);
    };
    put(fmt(arr[hi]), cx(hi), Math.max(y0 + 6, yf(arr[hi]) - 8), -1);
    if (lo !== hi && Math.abs(yf(arr[lo]) - yf(arr[hi])) > 12) put(fmt(arr[lo]), cx(lo), Math.min(y1 - 5, yf(arr[lo]) + 9), 1);
  });
  if (sh.temp) ext(tt, yT, CV['--s-temp'], v => Math.round(v) + '°');
  if (sh.wind) ext(ws, yW, CV['--s-wind'], v => String(Math.round(v)));
  late.forEach(([t, px, py]) => { const b = lblBox(t, px, py, 'center'); if (hit(b)) return; boxes.push(b); haloText(x, t, px, py, CV['--muted'], 'center', FONT(600, 9.5)); });
  // wind direction row
  if (sh.wind) { const hs = [1, 2, 3, 4, 6, 8, 12].find(h => h * cw >= 22) || 24; x.strokeStyle = CV['--muted']; x.fillStyle = CV['--muted']; x.lineWidth = 1.4; for (let i = 0; i < N; i++) if (D.lh[i] % hs === 0) { const wd = s.wind_direction_10m[i]; if (ok(wd)) drawArrow(x, X(i), yAr, (wd + 180) % 360, 6.5); } }
  x.restore();
  x.font = FONT(500, 9.5); x.fillStyle = CV['--faint']; x.textAlign = 'right'; x.textBaseline = 'middle';
  if (sh.precip) x.fillText('Precip %', L - 8, yCh + 3.5);
  if (sh.wind) x.fillText('Wind dir', L - 8, yAr);
  p.yT = yT; p.yW = yW;
}
// Cloud cover in 10% steps: 0-10% is clear sky, then nine shades from thin to dense
function cloudSteps() {
  const cl = CV['--cloud'].split(',').map(Number), sky = hexRGB(CV['--sky']), n = 100 / cloudStep() - 1, out = [sky];
  for (let k = 1; k <= n; k++) { const f = 0.1 + 0.86 * Math.pow((k - 1) / (n - 1), 0.92); out.push([sky[0] + (cl[0] - sky[0]) * f, sky[1] + (cl[1] - sky[1]) * f, sky[2] + (cl[2] - sky[2]) * f].map(Math.round)); }
  return out;
}
function cloudScale() {
  const cols = cloudSteps(), cs = cloudStep(), stops = [];
  cols.forEach((c, k) => { const a = k * cs, b = k === cols.length - 1 ? 100 : (k + 1) * cs; stops.push('rgb(' + c.join(',') + ') ' + a + '%', 'rgb(' + c.join(',') + ') ' + b + '%'); });
  return '<span class="scale"><span class="sw"><span class="sbar" style="background:linear-gradient(90deg,' + stops.join(',') + ');box-shadow:inset 0 0 0 1px var(--border)"></span><span class="sticks">' + [0, 20, 40, 60, 80, 100].map(t => '<i style="left:' + t + '%' + (t === 100 ? ';transform:translateX(-100%)' : t === 0 ? ';transform:none' : '') + '">' + t + '</i>').join('') + '</span></span><span class="su" style="margin-left:4px">% cloud<br><span class="faint">' + cs + '% steps</span></span></span>';
}
function scaleBar(kind) {
  const temp = kind === 'temp'; const ramp = temp ? T_RAMP : (isDark() ? W_RAMP_D : W_RAMP_L);
  const lo = temp ? (S.units.temp === 'F' ? -30 : -35) : 0, hi = temp ? (S.units.temp === 'F' ? 90 : 30) : Math.round(U.w(60) / 10) * 10;
  const stp = temp ? bandT() : bandW(), toBase = temp ? U.tInv : U.wInv, pct = v => ((v - lo) / (hi - lo) * 100).toFixed(2) + '%';
  const stops = []; for (let v = lo; v < hi; v += stp) { const c = rampColor(ramp, toBase(v + stp / 2)).map(Math.round).join(','); stops.push('rgb(' + c + ') ' + pct(v), 'rgb(' + c + ') ' + pct(Math.min(hi, v + stp))); }
  const ticks = niceTicks(lo, hi, 6);
  const unit = temp ? U.tU() : U.wU(), u2 = temp ? (S.units.temp === 'F' ? '°C' : '°F') : U2.wU();
  const t2 = v => temp ? Math.round(S.units.temp === 'F' ? (v - 32) * 5 / 9 : v * 9 / 5 + 32) : U2.w(U.wInv(v)).split(' ')[0];
  return '<span class="scale"><span class="sw"><span class="sbar" style="background:linear-gradient(90deg,' + stops.join(',') + ')"></span><span class="sticks">' + ticks.map(t => '<i style="left:' + pct(t) + '">' + t + '</i>').join('') + '</span>' +
    (S.u2 ? '<span class="sticks s2">' + ticks.map(t => '<i style="left:' + pct(t) + '">' + t2(t) + '</i>').join('') + '</span>' : '') + '</span><span class="su">' + unit + (S.u2 ? '<br><span class="faint">' + u2 + '</span>' : '') + '</span></span>';
}
const SFC_ITEMS = [['temp', 'Temperature', 'var(--s-temp)'], ['dew', 'Dew point', 'var(--s-dew)'], ['wind', 'Wind', 'var(--s-wind)'], ['gust', 'Gusts', 'var(--s-gust)'], ['precip', 'Precipitation', 'linear-gradient(90deg,var(--s-rain) 50%,var(--s-snow) 50%)'], ['pres', 'Pressure', 'repeating-linear-gradient(90deg,var(--muted) 0 2px,transparent 2px 5px)']];
function renderMgLegend() {
  const lg = [];
  lg.push('<span><i class="sq" style="background:var(--good)"></i>Jumpable</span><span><i class="sq" style="background:var(--warn)"></i>Marginal</span><span><i class="sq" style="background:var(--bad)"></i>Hold</span><span><i class="sq" style="background:var(--night);border:1px solid var(--border)"></i>Night</span>');
  if (S.fill === 'clouds') lg.push('<span class="muted">Aloft cloud cover</span>' + cloudScale());
  else lg.push('<span class="muted">Aloft ' + (S.fill === 'temp' ? 'temperature' : 'wind speed') + '</span>' + scaleBar(S.fill));
  lg.push('<span><i style="background:var(--s-fz)"></i>Freezing level</span>');
  const row1 = '<div class="lrow"><span class="lh">Surface</span>' + SFC_ITEMS.map(([k, t, c]) => '<button class="lchip" data-s="' + k + '" aria-pressed="' + !!S.sfcShow[k] + '" title="Show or hide ' + t.toLowerCase() + '"><i style="background:' + c + '"></i>' + t + '</button>').join('') + '<span class="tiny faint">Rain blue, snow violet. Top strip: precipitation chance. Click a series to hide or show it.</span></div>';
  $('#mgLegend').innerHTML = row1 + '<div class="lrow">' + lg.join('') + '</div>';
  $$('#mgLegend .lchip').forEach(b => b.onclick = () => { const k = b.dataset.s; S.sfcShow[k] = !S.sfcShow[k]; saveS(); renderMG(); const nb = $('#mgLegend .lchip[data-s="' + k + '"]'); if (nb) nb.focus(); });
  const w = k => Math.round(U.w(k)) + ' ' + U.wU(), x = (inch, mm) => S.units.precip === 'in' ? inch + ' in/h' : mm + ' mm/h';
  $('#critBody').innerHTML = '<p>Each daylight hour gets the worst rating that any rule below triggers. Night hours (sunset to sunrise, per the model) are grey and not rated. Change the wind limits and jump altitudes in Settings.</p><div class="crit-grid">' +
    '<div><b style="color:var(--bad)">Hold</b> if any:<ul><li>Wind above ' + w(S.limitKt) + '</li><li>Gusts above ' + w(S.limitKt) + '</li><li>Precipitation ' + x('0.02', '0.5') + ' or more</li><li>Visibility under ' + (S.units.dist === 'km' ? '4.8 km' : '3 mi') + '</li><li>Model ceiling below ' + fAft(2500) + ' AGL</li><li>Thunderstorm in the model weather code</li>' + (st.mbInfo ? '<li>Thunderstorm probability 40% or more (Meteoblue)</li>' : '') + '</ul></div>' +
    '<div><b style="color:var(--warn)">Marginal</b> if any:<ul><li>Wind above ' + w(S.cautionKt) + '</li><li>Gusts above ' + w(S.cautionKt + 3) + '</li><li>Light precipitation, ' + x('0.004', '0.1') + ' or more</li><li>Precipitation chance 50% or more</li><li>Visibility under ' + (S.units.dist === 'km' ? '8 km' : '5 mi') + '</li><li>Model ceiling below ' + fAft(S.exitFt + 1000) + ' AGL (exit + 1,000 ft)</li><li>Low cloud 75% or more when the model has no upper-air data</li>' + (st.mbInfo ? '<li>Thunderstorm probability 15% or more (Meteoblue)</li>' : '') + '</ul></div>' +
    '<div><b style="color:var(--good)">Jumpable</b>: none of the above.<p class="faint" style="margin-top:6px">Model ceiling = lowest height where model cloud cover reaches 62% (about 5/8, broken). Not considered yet: gust spread, uppers, wind shear, turbulence, temperature at altitude, density altitude, airspace and NOTAMs, and the cloud-clearance rules in 14 CFR 105.17.</p></div></div>';
}
function drawMgOverlay() {
  const D = st.D, lay = st.mg; if (!D || !lay) return;
  const ov = $('#mgOv'); const x = ov.getContext('2d'); const dpr = Math.min(window.devicePixelRatio || 1, 2.5); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, lay.W, lay.H);
  const X = i => MG.L + (i + 0.5) * lay.cw, y0 = lay.P.jump.top, y1 = lay.P.sfc.bot;
  x.strokeStyle = CV['--accent']; x.lineWidth = 2; x.beginPath(); x.moveTo(X(st.sel), y0); x.lineTo(X(st.sel), y1); x.stroke();
  if (st.hover) {
    const hx = X(st.hover.i); x.strokeStyle = CV['--text']; x.globalAlpha = .6; x.lineWidth = 1; x.beginPath(); x.moveTo(hx, y0); x.lineTo(hx, y1); x.stroke(); x.globalAlpha = 1;
    if (st.hover.alt != null) { const p = lay.P.air, y = p.yA(st.hover.alt); x.strokeStyle = CV['--text']; x.globalAlpha = .6; x.setLineDash([3, 3]); x.beginPath(); x.moveTo(MG.L, y); x.lineTo(lay.W - MG.R, y); x.stroke(); x.setLineDash([]); x.globalAlpha = 1; x.fillStyle = CV['--text']; x.beginPath(); x.arc(hx, y, 3, 0, Math.PI * 2); x.fill(); }
  }
}
function mgPointer(e, click) {
  const D = st.D, lay = st.mg; if (!D || !lay) return;
  const r = $('#mg').getBoundingClientRect(); const mx = e.clientX - r.left, my = e.clientY - r.top;
  if (mx < MG.L || mx > lay.W - MG.R || my < lay.P.jump.top - 4 || my > lay.P.sfc.bot) { hideTip(); st.hover = null; drawMgOverlay(); return; }
  const i = clamp(Math.floor((mx - MG.L) / lay.cw), 0, D.N - 1);
  const pa = lay.P.air; const alt = (my >= pa.top && my <= pa.bot && D.hasUpper) ? (pa.bot - my) / (pa.bot - pa.top) * S.airTopFt : null;
  st.hover = { i, alt }; drawMgOverlay(); showTip(e.clientX, e.clientY, tipHTML(i, alt));
  if (click) select(i, false);
}
function tipHTML(i, alt) {
  const D = st.D, s = D.s, d = D.der[i]; const r = (k, v) => '<tr><td>' + k + '</td><td>' + v + '</td></tr>';
  let h = '<div class="th">' + esc(D.tz.full(D.t[i])) + '</div><table>';
  h += r('Jump', '<span style="color:' + RATE[d.rate.lvl].c + '">●</span> ' + RATE[d.rate.lvl].t);
  d.rate.why.filter(w => w[0] > 0).slice(0, 3).forEach(w => { h += r('', '<span style="font-weight:500;color:var(--muted)">' + esc(w[1]) + '</span>'); });
  h += r('Temp / dew', fT(s.temperature_2m[i]) + ' / ' + fT(s.dew_point_2m[i]) + sec(U2.t(s.temperature_2m[i]) + ' / ' + U2.t(s.dew_point_2m[i])));
  h += r('Wind', card16(s.wind_direction_10m[i]) + ' ' + fW(s.wind_speed_10m[i]) + ' G' + fW(s.wind_gusts_10m[i], false) + sec(U2.w(s.wind_speed_10m[i]) + ' G' + U2.w(s.wind_gusts_10m[i]).split(' ')[0]));
  h += r('Clouds L/M/H', [s.cloud_cover_low[i], s.cloud_cover_mid[i], s.cloud_cover_high[i]].map(v => ok(v) ? Math.round(v) : '-').join(' / ') + '%');
  if (ok(d.ceil)) h += r('Model ceiling', hAm(d.ceil) + ' AGL');
  h += r('Precip', fPr(s.precipitation[i]) + (ok(s.precipitation_probability[i]) ? ' · ' + Math.round(s.precipitation_probability[i]) + '%' : ''));
  h += r('Pressure', hP(s.pressure_msl[i]));
  if (d.drift) h += r('Uppers', fW(d.drift.avgKn) + ' from ' + fDir(d.drift.avgFrom) + sec(U2.w(d.drift.avgKn)));
  if (alt != null) { const q = at(D.prof[i], D.elev + alt * 0.3048); if (q) { h += '<tr class="sep"><td>' + kAft(alt) + ' AGL' + sec(U2.aFt(alt)) + '</td><td>' + kAft(alt + D.loc.elevFt) + ' MSL</td></tr>'; h += r('Temp', hT(q.t)) + r('Wind', fDir(q.wd) + ' ' + hW(q.ws)) + r('Cloud', ok(q.cc) ? Math.round(q.cc) + '%' : '-'); } }
  return h + '</table>';
}
function showTip(cx, cy, html) { const t = $('#tip'); t.innerHTML = html; t.style.display = 'block'; const w = t.offsetWidth, hh = t.offsetHeight; let lx = cx + 16, ly = cy + 14; if (lx + w > innerWidth - 8) lx = cx - w - 16; if (ly + hh > innerHeight - 8) ly = innerHeight - hh - 8; t.style.left = Math.max(8, lx) + 'px'; t.style.top = Math.max(8, ly) + 'px'; }
function hideTip() { $('#tip').style.display = 'none'; }
