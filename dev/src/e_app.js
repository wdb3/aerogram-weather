
/* ============================================================
   Loading and orchestration
   ============================================================ */
function banner(html, err) { const b = $('#banner'); if (!html) { b.className = 'banner'; b.innerHTML = ''; return; } b.className = 'banner show' + (err ? ' err' : ''); b.innerHTML = html; }
function toast(msg) {
  let t = $('#toast'); if (!t) { t = document.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); t.style.cssText = 'position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:4000;background:var(--text);color:var(--bg);padding:9px 14px;border-radius:8px;font-size:13px;font-weight:500;box-shadow:0 8px 24px rgba(0,0,0,.2);opacity:0;transition:opacity .2s'; document.body.appendChild(t); }
  t.textContent = msg; t.style.opacity = '1'; clearTimeout(t._h); t._h = setTimeout(() => { t.style.opacity = '0'; }, 1800);
}
function renderSkeletons() {
  $('#mg').style.display = 'none';
  const w = $('#mgWrap'); if (!$('#mgSkel')) { const d = document.createElement('div'); d.id = 'mgSkel'; d.className = 'skel'; d.style.cssText = 'height:640px;margin:12px 16px'; w.appendChild(d); }
  renderNow(); renderDays(); renderGrid();
  ['#snd'].forEach(id => { const c = $(id); const x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height); });
  $('#wtbl').innerHTML = ''; $('#sumList').innerHTML = ''; $('#sumSub').textContent = 'For the selected hour';
}
function clearSkel() { const s = $('#mgSkel'); if (s) s.remove(); }
async function loadAll() {
  const req = ++st.req, loc = st.loc;
  st.D = null; st.metar = null; st.taf = null; st.cmp = null; st.stnPos = null;
  renderLoc(); renderSkeletons(); renderObs(); renderCmp(); banner('');
  $('#refresh').classList.add('spin');
  const mbP = S.mbKey && S.mbUse ? loadMB(loc, st.forceMB).then(j => ({ j }), e => ({ e })) : null; st.forceMB = false;
  let om;
  try { om = await loadForecast(loc, omModel(), fetchDays()); }
  catch (e) {
    if (req !== st.req) return; $('#refresh').classList.remove('spin'); clearSkel();
    const blocked = e.name === 'TypeError' || e.name === 'AbortError';
    banner('<div><b>Could not load the forecast.</b> ' + esc(e.message || 'Network error') + '. ' + (blocked ? 'If this page is open inside a viewer that blocks outside connections (for example a Claude artifact preview), open the saved HTML file directly in Chrome, Safari, Edge or Firefox instead.' : 'Try another model or refresh.') + '</div><button class="btn sm" id="retry" style="margin-left:auto">Retry</button>', true);
    const rb = $('#retry'); if (rb) rb.onclick = loadAll; return;
  }
  if (req !== st.req) return;
  $('#refresh').classList.remove('spin'); clearSkel();
  if (om && ok(om.elevation) && !ok(st.loc.elevFt)) st.loc.elevFt = om.elevation * 3.28084;
  st.mb = null; st.mbInfo = null; st.mbMulti = null; st.mbErr = null;
  if (mbP) {
    const r = await mbP; if (req !== st.req) return;
    if (r.j) { try { st.mb = r.j; st.mbMulti = mbMulti(r.j); if (useMLM()) { const info = mergeMB(om, r.j); if (info && info.n) st.mbInfo = info; else st.mbErr = 'no hours overlap the Open-Meteo forecast'; } } catch (e) { st.mbErr = e.message; } }
    else if (r.e && /^waiting until/.test(r.e.message)) st.mbErr = null;   // tab opened in the background: fetch once it is viewed
    else st.mbErr = (r.e && (r.e.name === 'TypeError' ? 'the browser could not reach Meteoblue (network, or Meteoblue blocks requests from web pages)' : r.e.message)) || 'request failed';
  }
  st.D = build(om, st.loc, rangeHours(S.range)); st.sel = nowIndex(st.D); st.fetched = Date.now();
  const notes = [];
  if (st.mbErr) notes.push('<b>Meteoblue did not load:</b> ' + esc(st.mbErr) + '.' + (S.model === 'mb_mlm' ? ' Surface data is from GFS + HRRR instead.' : ''));
  if (S.model === 'mb_mlm' && !S.mbKey) notes.push('<b>Meteoblue mLM needs a Meteoblue API key.</b> Add it in Settings. Showing GFS + HRRR for now.');
  if (!st.D.hasUpper) notes.push('<b>' + esc(modelName(omModel())) + ' has no upper-air data here.</b> Surface charts still work. For winds aloft, the airgram and the sounding, choose GFS + HRRR, HRRR, GFS, ICON or GEM.');
  if (notes.length) banner('<div>' + notes.join('<br>') + '</div>');
  renderCmpChips();
  renderAll();
  $('#footMeta').textContent = 'Aerogram Weather v' + APP_VERSION + (st.mbInfo ? ' · surface: Meteoblue mLM (model update ' + (st.mbInfo.updated || '-') + ' UTC' + (st.mbInfo.cached ? ', cached' : '') + ')' : '') + ' · upper air: ' + modelName(omModel()) + ' via Open-Meteo · fetched ' + new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) + ' · grid elevation ' + (ok(om.elevation) ? fAm(om.elevation) : '-') + ' · timezone ' + (om.timezone || '-');
  loadObs(req); loadCmp(req);
}
function renderAll() { readCss(); renderLoc(); renderNow(); renderDays(); renderMG(); renderProfile(); renderGrid(); renderObs(); renderMap(); }
function stnOverrides() { return store.get('jw.stn', {}); }
async function loadObs(req) {
  const loc = st.loc, ov = stnOverrides()[loc.id] || {};
  let metarId = ov.metar || loc.metar || null; let tafC = ov.taf ? [ov.taf] : (loc.taf || null);
  if (!metarId || !tafC) {
    try { const near = await nearStations(loc.lat, loc.lon); if (req !== st.req) return; if (!metarId && near[0]) metarId = near[0].id; if (!tafC) tafC = near.map(s => s.id).slice(0, 6); if (near[0] && near[0].id === metarId) st.stnPos = { id: metarId, lat: near[0].lat, lon: near[0].lon }; }
    catch (e) { /* NWS lookup failed (non-US location or blocked) */ }
  }
  st.metarStn = metarId; st.tafCands = tafC || []; st.tafWant = (tafC || [])[0] || '';
  renderObs();
  const tasks = [metarId ? loadMetar(metarId) : Promise.reject(new Error('No nearby METAR station found')), tafC && tafC.length ? loadTaf(tafC) : Promise.resolve({ id: null })];
  const [m, t] = await Promise.allSettled(tasks); if (req !== st.req) return;
  st.metar = m.status === 'fulfilled' ? m.value : { err: (m.reason && m.reason.message) || 'unavailable' };
  st.taf = t.status === 'fulfilled' ? t.value : { id: null };
  if (st.metar.list && st.metar.list[0] && ok(st.metar.list[0].lat)) st.stnPos = { id: metarId, lat: st.metar.list[0].lat, lon: st.metar.list[0].lon };
  renderObs(); renderNow(); renderMap();
  if (!st.stnPos && metarId) { const info = await stationInfo(metarId); if (req !== st.req) return; if (info) { st.stnPos = { id: metarId, lat: info.lat, lon: info.lon }; renderMap(); } }
}
function select(i, scrollTo) {
  const D = st.D; if (!D) return; st.sel = clamp(i, 0, D.N - 1);
  drawMgOverlay(); renderProfile(); renderGrid(); renderDays(); renderMap(); renderHodo();
  if (scrollTo) $('#profPanel').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
}
function setLocation(loc) { st.loc = loc; store.set('jw.loc', loc); st.mapKey = null; closeResults(); $('#q').value = ''; drawer(false); $('#q').blur(); loadAll(); }

/* ============================================================
   Search
   ============================================================ */
let resItems = [], resAct = -1, resBest = 0;
function closeResults() { $('#results').classList.remove('open'); $('#q').setAttribute('aria-expanded', 'false'); resAct = -1; }
// groups: [title, items]; an item with best:true is what Enter picks when nothing is highlighted
function showResults(groups, foot) {
  resItems = []; resBest = 0; let h = '';
  groups.forEach(([title, items]) => {
    if (!items.length) return; h += '<div class="grp">' + esc(title) + '</div>';
    items.forEach(it => {
      if (it.best && !resItems.some(x => x.best)) resBest = resItems.length;
      resItems.push(it);
      h += '<button role="option" data-k="' + (resItems.length - 1) + '"' + (it.dz ? ' class="dz"' : '') + '><b>' + esc(it.label) + (it.tag ? '<i>' + esc(it.tag) + '</i>' : '') + '</b><span>' + esc(it.sub || '') + '</span></button>';
    });
  });
  if (foot) h += '<div class="rfoot">' + foot + '</div>';
  const r = $('#results'); r.innerHTML = h || '<div class="grp">No matches</div>'; r.classList.add('open'); $('#q').setAttribute('aria-expanded', 'true');
  $$('button', r).forEach(b => b.onclick = () => pick(resItems[+b.dataset.k]));
}
async function pick(it) {
  if (!it) return;
  if (it.setHome) { closeResults(); openSettings(); setTimeout(() => { const f = $('#setBody [data-k=homeAddr]'); if (f) { f.focus(); f.scrollIntoView({ block: 'center' }); } }, 60); return; }
  if (it.place) {   // default place that may need its address looked up first
    let p = it.place;
    if (!ok(p.lat)) { toast('Finding ' + p.name); try { p = await placeLL(p); } catch (e) { toast('Could not find that address'); return; } }
    return setLocation({ id: p.id, name: p.name, place: p.place, lat: p.lat, lon: p.lon, elevFt: ok(p.elevFt) ? p.elevFt : null });
  }
  if (it.loc) return setLocation(it.loc);
  if (it.icao) {
    toast('Looking up ' + it.icao); const s = await stationInfo(it.icao);
    if (!s) { toast('Station ' + it.icao + ' not found'); return; }
    setLocation({ id: 'stn-' + it.icao, name: s.name || it.icao, place: it.icao + ' · ' + s.lat.toFixed(4) + ', ' + s.lon.toFixed(4), lat: s.lat, lon: s.lon, elevFt: ok(s.elevM) ? s.elevM * 3.28084 : null, metar: it.icao, taf: [it.icao] });
  }
}
// One search at a time: presets, places and saved show at once; Photon fills addresses and places;
// OpenStreetMap dropzones near the reference point arrive last (cached per area).
const SR = { seq: 0, osm: {} };
const fMi = m => m < 10 ? m.toFixed(1) + ' mi' : Math.round(m) + ' mi';
function dzItems(ql, ref, extraDz) {
  const pool = [];
  const add = d => { if (!pool.some(x => x.id === d.id || miBetween(x, d) < 1.5)) pool.push(d); };
  PRESETS.forEach(p => add({ id: p.id, name: p.name, lat: p.lat, lon: p.lon, area: p.place, loc: p }));
  (extraDz || []).forEach(add);
  Object.values(SR.osm).forEach(list => list.forEach(d => add({ id: d.id, name: d.name, lat: d.lat, lon: d.lon, area: d.area || 'Dropzone (OpenStreetMap)', loc: { id: d.id, name: d.name, place: d.area ? 'Dropzone, ' + d.area : 'Dropzone', lat: d.lat, lon: d.lon } })));
  const hit = d => !!ql && (d.name + ' ' + d.area).toLowerCase().includes(ql);
  pool.forEach(d => { d.mi = ref ? miBetween(ref, d) : NaN; d.hit = hit(d); });
  const named = pool.filter(d => d.hit).sort((a, b) => (a.mi || 0) - (b.mi || 0));
  const near = pool.filter(d => !d.hit && ok(d.mi) && d.mi <= 300).sort((a, b) => a.mi - b.mi);
  return named.concat(near).slice(0, ql ? 4 : 8).map(d => ({ label: d.name, sub: (ok(d.mi) ? (d.mi < 0.3 ? 'Here' : fMi(d.mi)) + ' · ' : '') + d.area, loc: d.loc, dz: true, best: d.hit }));
}
async function osmFor(ref, seq, redraw) {
  if (!ref || !ok(ref.lat)) return;
  const k = (Math.round(ref.lat * 2) / 2) + ',' + (Math.round(ref.lon * 2) / 2); if (SR.osm[k]) return;
  try { SR.osm[k] = await dzNear(ref.lat, ref.lon); if (seq === SR.seq) redraw(); } catch (e) { /* Overpass busy: presets only */ }
}
const doSearch = debounce(async q => {
  const seq = ++SR.seq, raw = q.trim(), ql = raw.toLowerCase();
  const has = t => !ql || t.toLowerCase().includes(ql);
  const placeLLs = store.get('jw.placeLL', {});
  // a name match outranks an address match (typing "south jordan" means the city, not Home)
  const mine = placesList().filter(p => has(p.name + ' ' + p.place)).map(p => { const ll = ok(p.lat) ? p : placeLLs[p.id] && placeLLs[p.id].addr === p.addr ? placeLLs[p.id] : null; return { label: p.name, sub: p.place, place: p, ll: ll && ok(ll.lat) ? ll : null, best: !!ql && p.name.toLowerCase().includes(ql) }; }).sort((a, b) => b.best - a.best);
  if (!S.homeAddr && (!ql || 'home'.includes(ql))) mine.unshift({ label: 'Home', sub: 'Add your home address in Settings', setHome: true });
  const sav = store.get('jw.saved', []).filter(p => !placesList().some(x => x.id === p.id) && has(p.name + ' ' + (p.place || ''))).map(p => ({ label: p.name, sub: p.place || '', loc: p }));
  const extra = []; let m;
  if ((m = /^\s*(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)\s*$/.exec(raw))) { const la = +m[1], lo = +m[2]; if (Math.abs(la) <= 90 && Math.abs(lo) <= 180) extra.push({ label: 'Go to ' + la.toFixed(4) + ', ' + lo.toFixed(4), sub: 'Coordinates', loc: { id: 'pt-' + la.toFixed(4) + ',' + lo.toFixed(4), name: la.toFixed(4) + ', ' + lo.toFixed(4), place: 'Coordinates', lat: la, lon: lo }, best: true }); }
  if (/^[A-Za-z][A-Za-z0-9]{2,3}$/.test(raw)) { const id = raw.toUpperCase(); const icao = id.length === 3 ? 'K' + id : id; extra.push({ label: 'Airport or weather station ' + icao, sub: 'Look up by identifier', icao }); }
  let geo = [], phDz = [], ref = null, refName = '';
  const pickRef = () => {
    const pl = mine.find(x => x.best && x.ll), g = geo[0], dz = dzItems(ql, null, phDz).find(x => x.best);
    if (!ql) { ref = st.loc; refName = st.loc && st.loc.name; }
    else if (pl) { ref = pl.ll; refName = pl.label; }
    else if (g) { ref = g.loc; refName = g.label; }
    else if (dz) { ref = dz.loc; refName = dz.label; }
    else { ref = st.loc; refName = st.loc && st.loc.name; }
  };
  const draw = () => {
    if (seq !== SR.seq) return;
    pickRef();
    const dz = dzItems(ql, ref, phDz);
    if (!dz.some(d => d.best) && !mine.some(x => x.best) && geo[0]) geo[0].best = true;
    const title = ql ? 'Closest dropzones' + (refName ? ' to ' + refName : '') : 'Dropzones near ' + (refName || 'here');
    showResults([[title, dz], ['My places', mine], ['Saved', sav], ['Addresses and places', geo], ['Go to', extra]],
      'Search by Photon · Dropzones and addresses © OpenStreetMap contributors');
    osmFor(ref, seq, draw);
  };
  draw();
  if (ql.length >= 3 && !m) {
    try {
      const fs = await photon(raw, st.loc, 10); if (seq !== SR.seq) return;
      const items = fs.map(photonItem).filter(Boolean);
      phDz = items.filter(it => it.dz).map(it => ({ id: it.id, name: it.label, lat: it.loc.lat, lon: it.loc.lon, area: it.area, loc: Object.assign({}, it.loc, { name: it.label, place: 'Dropzone' + (it.area ? ', ' + it.area : '') }) }));
      geo = items.filter(it => !it.dz).map(it => ({ label: it.label, sub: it.kind + (it.area ? ' · ' + it.area : ''), loc: it.loc }));
      draw();
    } catch (e) { /* geocoder unavailable */ }
  }
}, 250);
function initSearch() {
  const q = $('#q');
  q.addEventListener('focus', () => doSearch(q.value));
  q.addEventListener('input', () => doSearch(q.value));
  q.addEventListener('keydown', e => {
    const btns = $$('#results button'); if (e.key === 'Escape') { closeResults(); q.blur(); drawer(false); return; }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!btns.length) return; resAct = (resAct + (e.key === 'ArrowDown' ? 1 : -1) + btns.length) % btns.length; btns.forEach((b, k) => b.classList.toggle('act', k === resAct)); btns[resAct].scrollIntoView({ block: 'nearest' }); }
    if (e.key === 'Enter') { e.preventDefault(); const k = resAct >= 0 ? resAct : resBest; if (btns[k]) pick(resItems[+btns[k].dataset.k]); }
  });
  document.addEventListener('pointerdown', e => { if (!e.target.closest('.search')) closeResults(); });
}

/* ============================================================
   Controls and settings
   ============================================================ */
function segInit(sel, val, onPick) { const el = $(sel); const set = v => $$('button', el).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === String(v)))); set(val); $$('button', el).forEach(b => b.onclick = () => { set(b.dataset.v); onPick(b.dataset.v); }); }
// Forecast range slider: labels under every step; the data reloads when the thumb is released
function initRange() {
  const n = RANGES.length - 1, el = $('#days');
  el.innerHTML = '<input type="range" id="rangeIn" min="0" max="' + n + '" step="1" aria-label="Forecast range">' +
    '<div class="rng-ticks" aria-hidden="true">' + RANGES.map((r, k) => '<span data-k="' + k + '" title="' + rangeLbl(r) + '" style="left:' + (k / n * 100) + '%"></span>').join('') + '<output class="rng-val"></output></div>';
  const inp = $('#rangeIn'), show = k => {
    inp.style.setProperty('--p', (k / n * 100) + '%'); inp.setAttribute('aria-valuetext', rangeLbl(RANGES[k])); el.title = 'Forecast range: ' + rangeLbl(RANGES[k]);
    $$('.rng-ticks span', el).forEach(t => t.classList.toggle('on', +t.dataset.k === k));
    const v = $('.rng-val', el); v.textContent = rangeLbl(RANGES[k]); v.style.left = (k / n * 100) + '%'; v.classList.toggle('first', k === 0); v.classList.toggle('last', k === n);
  };
  const commit = debounce(() => { const r = RANGES[+inp.value]; if (r !== S.range) { S.range = r; saveS(); loadAll(); } }, 350);
  inp.value = String(Math.max(0, RANGES.indexOf(S.range))); show(+inp.value);
  inp.oninput = () => show(+inp.value); inp.onchange = commit;
  $$('.rng-ticks span', el).forEach(t => t.onclick = () => { inp.value = t.dataset.k; show(+inp.value); commit(); });
}
function syncControls() {
  $('#model').innerHTML = MODELS.map(m => '<option value="' + m.id + '"' + (m.id === S.model ? ' selected' : '') + ' title="' + esc(m.note) + '">' + esc(m.name + (m.id === 'mb_mlm' && !S.mbKey ? ' (add key in Settings)' : '')) + '</option>').join('');
  $('#model').onchange = e => { S.model = e.target.value; saveS(); loadAll(); };
  initRange();
  $('#refresh').onclick = () => loadAll();   // Meteoblue keeps its 4-hour schedule; Settings has an update-now button
  segInit('#fillSeg', S.fill, v => { S.fill = v; saveS(); renderMG(); });
  const tog = (id, key) => { const b = $(id); b.setAttribute('aria-pressed', String(S[key])); b.onclick = () => { S[key] = !S[key]; saveS(); b.setAttribute('aria-pressed', String(S[key])); renderMG(); }; };
  tog('#tBarbs', 'barbs'); tog('#tIso', 'iso');
  fillAirTop();
  $('#airTop').onchange = e => { S.airTopFt = +e.target.value; saveS(); if (st.D) { buildGrid(st.D); renderMG(); } };
  segInit('#sndMode', S.sndMode, v => { S.sndMode = v; saveS(); renderSnd(); });
  if (S.sndTop !== 500 && S.sndTop !== 300) { S.sndTop = 500; saveS(); }   // 550 hPa option retired
  segInit('#sndTop', S.sndTop, v => { S.sndTop = +v; saveS(); renderSnd(); });
  ['#tMetar', '#tMetar2'].forEach(id => { $(id).onclick = () => { S.metarCmp = !S.metarCmp; saveS(); renderNow(); if (S.metarCmp && S.open.now === false) { S.open.now = true; saveS(); applyCollapsibles(); renderNow(); } }; });
  syncMetarToggles();
  if ($('#gridStep')) segInit('#gridStep', S.gridStep, v => { S.gridStep = +v; saveS(); renderGrid(); });
  segInit('#mapLayer', S.mapLayer, v => { S.mapLayer = v; saveS(); renderMap(); });
  $('#hSlider').oninput = e => select(+e.target.value, false);
  $('#hPrev').onclick = () => select(st.sel - 1, false); $('#hNext').onclick = () => select(st.sel + 1, false);
  $('#hNow').onclick = () => st.D && select(nowIndex(st.D), false);
  renderCmpChips();
  applyCollapsibles();
}
/* collapsible sections: header click toggles, state kept in S.open */
// METAR and TAF and the map collapse together while they sit side by side
const pairSide = () => getComputedStyle($('.two')).gridTemplateColumns.split(' ').length > 1;
const PAIR = ['obs', 'map'];
function isOpen(k) { return PAIR.includes(k) && pairSide() ? S.open.obs !== false : S.open[k] !== false; }
function applyCollapsibles() {
  $$('.panel.collapsible').forEach(p => { const open = isOpen(p.dataset.c); p.classList.toggle('closed', !open); const b = $('.ph-tog', p); if (b) b.setAttribute('aria-expanded', String(open)); });
}
function onExpand(k) {
  if (k === 'cmp') { renderCmp(); return; }
  if (k === 'now') { renderNow(); return; }
  if (k === 'map' || k === 'obs') { renderObs(); if (st.map) setTimeout(() => { st.map.invalidateSize(); renderMap(); }, 30); else renderMap(); return; }
  if (!st.D) return;
  if (k === 'sum') renderSummary(); else if (k === 'grid') renderGrid(); else if (k === 'prof') renderProfile();
}
function initCollapsibles() {
  $$('.panel.collapsible').forEach(p => $('.panel-h', p).addEventListener('click', e => {
    const path = e.composedPath ? e.composedPath() : [];
    if (!e.target.isConnected || path.some(n => n.classList && n.classList.contains('tools')) || e.target.closest('.tools, a, input, select')) return;
    if (!e.target.closest('.ph-tog') && String(getSelection && getSelection()).length) return;
    const k = p.dataset.c, now = !isOpen(k);
    if (PAIR.includes(k) && pairSide()) PAIR.forEach(q => { S.open[q] = now; }); else S.open[k] = now;
    saveS(); applyCollapsibles(); if (now) { onExpand(k); if (PAIR.includes(k) && pairSide()) onExpand(k === 'obs' ? 'map' : 'obs'); }
  }));
}
/* location and daily timeline stick under the toolbar while scrolling (wider screens only) */
function initSticky() {
  // Header: fixed, with a spacer as tall as the full header in the page flow. On phones and portrait
  // tablets it condenses once the content reaches it (logo, range slider, settings button); search
  // and model then open from the settings button. Mini bar: a fixed compact copy of the location and
  // days that fades in once the full strip has passed under the header. Neither changes the page's
  // layout, so scrolling stays smooth at any speed. Small hysteresis keeps each switch from bouncing.
  const top = $('.top'), space = $('#topSpace'), strip = $('#stick'), mini = $('#mini'), root = document.documentElement;
  const compact = matchMedia('(max-width: 1023px), (pointer: coarse)');
  let full = 0, small = 0, cond = false, shown = false, ticking = false;
  const vars = () => { const h = top.offsetHeight; root.style.setProperty('--hdr', h + 'px'); root.style.scrollPaddingTop = (h + mini.offsetHeight + 8) + 'px'; };
  const setCond = on => {
    if (on === cond) return; cond = on; top.classList.toggle('condensed', on);
    if (!on) drawer(false);
    $('#openSettings').setAttribute('aria-expanded', String(on && top.classList.contains('open'))); vars();
  };
  const update = () => {
    ticking = false; const y = window.scrollY || 0;
    if (compact.matches) { const T = full - small; setCond(cond ? y > Math.max(1, T - 6) : y > T + 2); } else setCond(false);
    const H = top.offsetHeight, mh = mini.offsetHeight, b = strip.getBoundingClientRect().bottom;
    const want = shown ? b <= H + mh + 8 : b <= H + mh;
    if (want !== shown) { shown = want; mini.classList.toggle('show', shown); if (shown) mini.removeAttribute('inert'); else mini.setAttribute('inert', ''); }
  };
  const measure = () => {
    const was = cond; top.classList.remove('condensed'); full = top.offsetHeight;
    if (compact.matches) { top.classList.add('condensed'); small = top.offsetHeight; top.classList.toggle('condensed', was); } else { small = full; cond = false; }
    root.style.setProperty('--hdrFull', full + 'px'); space.style.height = full + 'px'; vars(); update();
  };
  window.addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
  window.addEventListener('resize', debounce(measure, 120));
  window.addEventListener('orientationchange', () => setTimeout(measure, 250));
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);
  st.measureTop = measure;
  measure();
}
// Condensed header: the settings button opens a drawer with search, model, refresh and all settings
function drawer(open) {
  const top = $('.top'); open = open && top.classList.contains('condensed');
  top.classList.toggle('open', open); $('#openSettings').setAttribute('aria-expanded', String(open));
  if (!open) closeResults();
}
function mbStatus() {
  if (!S.mbKey) return 'No key set.';
  const ts = st.loc ? mbCacheTs(st.loc) : 0, tz = st.D ? st.D.tz : null, hm = t => tz ? tz.hm(t / 1000) : new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  if (st.mbErr && !ts) return 'Last attempt failed: ' + st.mbErr + '.';
  if (!ts) return 'Not loaded yet.';
  const c = store.get(mbKeyFor(st.loc), null), k = c && mbCheck(c.data);
  let f = '';
  if (k) {
    f = ' Fields received: ' + k.have + ' of ' + k.of + (k.missing.length ? ' (missing ' + k.missing.join(', ') + ')' : '') + ', ' + k.hours + ' hours, temperature in ' + (k.units.temperature || '?') + ', wind in ' + (k.units.windspeed || '?') + '.';
    f += k.mmMissing == null ? ' No multimodel data.' : ' Multimodel: ' + k.models.length + ' models' + (k.mmMissing.length ? ' (missing ' + k.mmMissing.join(', ') + ')' : '') + (k.notShown.length ? '; not shown in Model comparison: ' + k.notShown.join(', ') : '') + '.';
  }
  return 'Last update ' + hm(ts) + ', next one after ' + hm(ts + MB_TTL) + '.' + f;
}
function initListeners() {
  const mg = $('#mg');
  mg.addEventListener('pointermove', e => mgPointer(e, false));
  mg.addEventListener('pointerdown', e => mgPointer(e, true));
  mg.addEventListener('pointerleave', () => { st.hover = null; hideTip(); drawMgOverlay(); });
  const snd = $('#snd'); snd.addEventListener('pointermove', sndHover); snd.addEventListener('pointerleave', () => { const ov = ensureOverlay(snd); ov.getContext('2d').clearRect(0, 0, ov.width, ov.height); });
  $('#cmpGrid').addEventListener('pointermove', e => { const c = e.target.closest('canvas[data-j]'); if (c) cmpHover({ currentTarget: c, clientX: e.clientX, clientY: e.clientY }, +c.dataset.j); else cmpLeave(); });
  $('#cmpGrid').addEventListener('pointerleave', cmpLeave);
  const stn = (id, key) => { const inp = $(id); const apply = () => { const v = inp.value.trim().toUpperCase(); const o = stnOverrides(); o[st.loc.id] = Object.assign({}, o[st.loc.id], { [key]: v || undefined }); store.set('jw.stn', o); st.metar = null; st.taf = null; st.stnPos = null; loadObs(st.req); }; inp.addEventListener('change', apply); inp.addEventListener('keydown', e => { if (e.key === 'Enter') inp.blur(); }); };
  stn('#metarId', 'metar'); stn('#tafId', 'taf');
  initCollapsibles(); initSticky();
  $('#openSettings').onclick = () => { const top = $('.top'); if (top.classList.contains('condensed')) { const o = !top.classList.contains('open'); drawer(o); if (o && matchMedia('(pointer: fine)').matches) setTimeout(() => $('#q').focus(), 30); } else openSettings(); };
  $('#drawerSettings').onclick = () => { drawer(false); openSettings(); };
  document.addEventListener('pointerdown', e => { if ($('.top').classList.contains('open') && !e.target.closest('.top')) drawer(false); });
  $('#closeSettings').onclick = closeSettings;
  $('#settings').addEventListener('pointerdown', e => { if (e.target.id === 'settings') closeSettings(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#settings').classList.contains('open')) closeSettings(); });
}
function fillAirTop() { const opts = [10000, 12000, 15000, 18000, 25000]; if (!opts.includes(S.airTopFt)) S.airTopFt = 15000; $('#airTop').innerHTML = opts.map(v => '<option value="' + v + '"' + (v === S.airTopFt ? ' selected' : '') + '>Top ' + esc(fAft(v)) + ' AGL</option>').join(''); }
function openSettings() { renderSettings(); $('#settings').classList.add('open'); $('#settings').setAttribute('aria-hidden', 'false'); setTimeout(() => { const f = $('#setBody select, #setBody input'); if (f) f.focus(); }, 30); }
function closeSettings() { $('#settings').classList.remove('open'); $('#settings').setAttribute('aria-hidden', 'true'); $('#openSettings').focus(); }
function renderSettings() {
  const sel = (key, opts, val) => '<select class="select" data-k="' + key + '">' + opts.map(([v, t]) => '<option value="' + v + '"' + (String(v) === String(val) ? ' selected' : '') + '>' + esc(t) + '</option>').join('') + '</select>';
  const num = (key, val, step = 1) => '<input class="input" type="number" inputmode="decimal" step="' + step + '" data-k="' + key + '" value="' + esc(val) + '">';
  const row = (label, ctl, hint) => '<div class="frow"><label>' + label + '</label>' + ctl + (hint ? '<div class="hint">' + hint + '</div>' : '') + '</div>';
  const u = S.units; const savedL = store.get('jw.saved', []);
  let h = '<h3>Units</h3>' +
    row('Temperature', sel('u.temp', [['F', '°F'], ['C', '°C']], u.temp)) +
    row('Wind speed', sel('u.wind', [['mph', 'mph'], ['kt', 'knots'], ['kmh', 'km/h'], ['ms', 'm/s']], u.wind)) +
    row('Altitude', sel('u.alt', [['ft', 'feet'], ['m', 'metres']], u.alt)) +
    row('Pressure', sel('u.pres', [['inHg', 'inHg'], ['hPa', 'hPa / mb']], u.pres)) +
    row('Distance', sel('u.dist', [['mi', 'statute miles'], ['nm', 'nautical miles'], ['km', 'kilometres']], u.dist)) +
    row('Precipitation', sel('u.precip', [['in', 'inches'], ['mm', 'millimetres']], u.precip)) +
    row('Clock', sel('u.time', [['12', '12-hour'], ['24', '24-hour']], u.time)) +
    '<h3>Secondary units</h3>' +
    row('Show secondary units', sel('u2', [['1', 'On (small grey)'], ['0', 'Off']], S.u2 ? '1' : '0'), 'Shows the other system next to each value, for example °C next to °F and metres next to feet.') +
    row('Secondary wind unit', sel('u2wind', [['ms', 'm/s'], ['kt', 'knots'], ['kmh', 'km/h'], ['mph', 'mph']], S.u2wind)) +
    '<h3>Jump profile</h3>' +
    row('Exit altitude (' + U.aU() + ' AGL)', num('exit', Math.round(U.a(S.exitFt)), 100)) +
    row('Opening altitude (' + U.aU() + ' AGL)', num('deploy', Math.round(U.a(S.deployFt)), 100)) +
    row('Freefall speed (mph)', num('fall', S.fallMph, 5), 'Belly about 120 mph, sit or head-up about 150, head-down 160 to 180. Used for drift and exit point.') +
    '<h3>Wind limits</h3>' +
    row('Caution above (' + U.wU() + ')', num('caution', Math.round(U.w(S.cautionKt)))) +
    row('Hold above (' + U.wU() + ')', num('limit', Math.round(U.w(S.limitKt))), 'Set these to your license level and DZ rules. They drive the jump strip and chart lines.') +
    '<h3>Charts</h3>' +
    row('Winds table top', sel('tableTop', [[12000, fAft(12000)], [14000, fAft(14000)], [16000, fAft(16000)], [18000, fAft(18000)]], S.tableTopFt)) +
    row('Last-load turnaround (min)', num('turn', S.turnMin)) +
    row('Aerogram color steps', sel('fillFine', [['0', 'Standard: 10% cloud, 5° and 5 ' + U.wU()], ['1', 'Fine: 5% cloud, half-size temp and wind steps']], S.fillFine ? '1' : '0')) +
    row('Theme', sel('theme', [['system', 'Match system'], ['light', 'Light'], ['dark', 'Dark']], S.theme)) +
    '<h3>Places</h3>' +
    row('Home address', '<input class="input" type="text" data-k="homeAddr" value="' + esc(S.homeAddr) + '" placeholder="Street, city, state" autocomplete="street-address" spellcheck="false">', 'Shows as Home at the top of the search list. Stored only in this browser, never in the site code.') +
    '<h3>Data</h3>' +
    row('Meteoblue API key', '<input class="input" type="password" data-k="mbKey" value="' + esc(S.mbKey) + '" autocomplete="off" spellcheck="false">', 'Stored only in this browser, never in the site code. Enter it once on each device.') +
    row('Load Meteoblue data', sel('mbUse', [['1', 'On'], ['0', 'Off']], S.mbUse ? '1' : '0'), esc('Used by the Meteoblue mLM model choice and the Meteoblue lines in Model comparison. Fetched at most every 4 hours per dropzone, and only while this page is open and visible. ' + mbStatus())) +
    (S.mbKey ? row('', '<button class="btn sm" id="mbNow">Update Meteoblue now</button>', 'Uses one call now. The 4-hour schedule continues from this update.') : '') +
    row('CheckWX API key', '<input class="input" type="password" data-k="cwxKey" value="' + esc(S.cwxKey) + '" autocomplete="off" spellcheck="false">', 'Optional. Gives complete raw METAR text. Called only when NWS shows a new report and the page is open, and stops at ' + CWX_CAP + ' calls a day (free plan allows 200). Calls today in this browser: ' + cwxCount(0) + '. Stored only in this browser.') +
    '<h3>Saved locations</h3><div class="saved">' + (savedL.length ? savedL.map((p, k) => '<div><span>' + esc(p.name) + '</span><button class="btn sm ghost" data-del="' + k + '">Remove</button></div>').join('') : '<span class="small muted">None yet. Search for a place, then use Save location.</span>') + '</div>' +
    '<div style="margin-top:24px;display:flex;gap:8px"><button class="btn" id="resetS">Reset to defaults</button><button class="btn primary" id="doneS">Done</button></div>';
  const b = $('#setBody'); b.innerHTML = h;
  $$('[data-k]', b).forEach(el => el.addEventListener('change', () => applySetting(el.dataset.k, el.value)));
  $$('[data-del]', b).forEach(el => el.onclick = () => { const a = store.get('jw.saved', []); a.splice(+el.dataset.del, 1); store.set('jw.saved', a); renderSettings(); });
  const mbn = $('#mbNow'); if (mbn) mbn.onclick = () => { st.forceMB = true; loadAll(); setTimeout(renderSettings, 4000); };
  $('#resetS').onclick = () => { const keep = { mbKey: S.mbKey, cwxKey: S.cwxKey, homeAddr: S.homeAddr }; Object.keys(S).forEach(k => delete S[k]); Object.assign(S, JSON.parse(JSON.stringify(DEF)), keep); saveS(); applyTheme(); syncControls(); renderSettings(); afterSettings(true); };
  $('#doneS').onclick = closeSettings;
}
function applySetting(k, v) {
  let rederive = false, regrid = false, rerender = true;
  if (k.startsWith('u.')) { S.units[k.slice(2)] = v; fillAirTop(); }
  else if (k === 'exit') { const ft = U.aInv(+v); if (ok(ft) && ft > 1000) { S.exitFt = Math.round(ft); rederive = true; } }
  else if (k === 'deploy') { const ft = U.aInv(+v); if (ok(ft) && ft >= 1500) { S.deployFt = Math.round(ft); rederive = true; } }
  else if (k === 'fall') { if (+v >= 60 && +v <= 400) { S.fallMph = +v; rederive = true; } }
  else if (k === 'caution') { if (+v > 0) { S.cautionKt = U.wInv(+v); rederive = true; } }
  else if (k === 'limit') { if (+v > 0) { S.limitKt = U.wInv(+v); rederive = true; } }
  else if (k === 'tableTop') { S.tableTopFt = +v; }
  else if (k === 'turn') { S.turnMin = clamp(+v || 0, 0, 120); }
  else if (k === 'theme') { S.theme = v; applyTheme(); }
  else if (k === 'mbKey') { S.mbKey = v.trim(); rerender = false; saveS(); st.forceMB = true; syncControls(); loadAll(); }
  else if (k === 'mbUse') { S.mbUse = v === '1'; rerender = false; saveS(); loadAll(); }
  else if (k === 'homeAddr') { S.homeAddr = v.trim().replace(/\s+/g, ' '); rerender = false; saveS(); }
  else if (k === 'cwxKey') { S.cwxKey = v.trim(); rerender = false; saveS(); try { Object.keys(localStorage).filter(x => x.startsWith('jw.cwx.')).forEach(x => localStorage.removeItem(x)); } catch (e) { /* ignore */ } loadObs(st.req); }
  else if (k === 'u2') { S.u2 = v === '1'; }
  else if (k === 'fillFine') { S.fillFine = v === '1'; }
  else if (k === 'u2wind') { S.u2wind = v; }
  saveS();
  if (k.startsWith('u.') || k === 'exit' || k === 'deploy' || k === 'caution' || k === 'limit' || k === 'tableTop') renderSettings();
  if (rerender) afterSettings(rederive, regrid);
}
function afterSettings(rederive) {
  readCss(); renderCmpChips();
  if (st.D) { if (rederive) { derive(st.D); } buildGrid(st.D); renderAll(); }
  if (st.cmp && !st.cmp.err) { if (rederive) loadCmp(st.req); else renderCmp(); }
}
function applyTheme() {
  const dark = S.theme === 'dark' || (S.theme === 'system' && window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', dark); readCss();
}

/* ============================================================
   Boot
   ============================================================ */
function boot() {
  if (/[?&]debug\b/.test(location.search)) window.AW = { st, S, at, drift, driftPath, nowIndex, deg };   // test hook, only with ?debug
  if (!GRID_BETA) { const gp = $('#gridPanel'); if (gp) gp.remove(); }
  applyTheme();
  if (window.matchMedia) matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (S.theme === 'system') { applyTheme(); renderCmpChips(); if (st.D) renderAll(); if (st.cmp && !st.cmp.err) renderCmp(); } });
  syncControls(); initListeners(); initSearch();
  const last = store.get('jw.loc', null);
  st.loc = last && ok(last.lat) ? (PRESETS.find(p => p.id === last.id) || last) : (PRESETS.find(p => p.id === DEFAULT_LOCATION) || PRESETS[0]);
  let lastW = 0;
  const ro = new ResizeObserver(debounce(() => { const w = document.body.clientWidth; if (Math.abs(w - lastW) < 4) return; lastW = w; applyCollapsibles(); if (st.D) { renderDays(); renderMG(); renderProfile(); renderHodo(); } if (st.cmp && !st.cmp.err) renderCmp(); if (st.map) st.map.invalidateSize(); }, 150));
  ro.observe(document.body);
  loadAll();
  // canvas titles use Oswald: redraw once the web font is ready
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (st.D) { renderMG(); renderSnd(); renderHodo(); } });
  // keep "now" fresh; reload data every 30 minutes while open
  setInterval(() => { if (document.hidden || !st.D) return; if (Date.now() - (st.fetched || 0) > 30 * 60 * 1000) loadAll(); else { renderLoc(); renderMG(); } }, 5 * 60 * 1000);
  // coming back to a hidden tab: refresh if the data is old (Meteoblue only if its 4 hours are up)
  document.addEventListener('visibilitychange', () => { if (!document.hidden && st.D && (Date.now() - (st.fetched || 0) > 30 * 60 * 1000 || (S.mbKey && S.mbUse && !st.mb))) loadAll(); });
}
boot();
}
</script>
<style>
#refresh.spin svg{animation:spin 1s linear infinite}
@keyframes spin{to{transform:rotate(360deg)}}
</style>
</body>
</html>
