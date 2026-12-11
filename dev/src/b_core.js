<script>
{
'use strict';
/* ============================================================
   Jump Weather: skydiving forecast board
   Data: Open-Meteo (models), NOAA AWC / NWS (METAR, TAF)
   ============================================================ */

/* ---------- basics ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const ok = x => typeof x === 'number' && isFinite(x);
const deg = Math.PI / 180;
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage unavailable */ } }
};
const COMPASS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
const card16 = d => ok(d) ? COMPASS[Math.round((((d % 360) + 360) % 360) / 22.5) % 16] : '-';
const hav = (la1, lo1, la2, lo2) => { const R = 6371000, a = Math.sin((la2 - la1) * deg / 2) ** 2 + Math.cos(la1 * deg) * Math.cos(la2 * deg) * Math.sin((lo2 - lo1) * deg / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(a)); };
const bearing = (la1, lo1, la2, lo2) => { const y = Math.sin((lo2 - lo1) * deg) * Math.cos(la2 * deg), x = Math.cos(la1 * deg) * Math.sin(la2 * deg) - Math.sin(la1 * deg) * Math.cos(la2 * deg) * Math.cos((lo2 - lo1) * deg); return (Math.atan2(y, x) / deg + 360) % 360; };
const dest = (la, lo, brg, m) => { const R = 6371000, d = m / R, b = brg * deg, p1 = la * deg, l1 = lo * deg; const p2 = Math.asin(Math.sin(p1) * Math.cos(d) + Math.cos(p1) * Math.sin(d) * Math.cos(b)); const l2 = l1 + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(p1), Math.cos(d) - Math.sin(p1) * Math.sin(p2)); return [p2 / deg, l2 / deg]; };
const uvTo = (ws, wd) => (ok(ws) && ok(wd)) ? [-ws * Math.sin(wd * deg), -ws * Math.cos(wd * deg)] : [NaN, NaN];
const fromUV = (u, v) => (Math.atan2(-u, -v) / deg + 360) % 360;
const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

/* ---------- reference data ---------- */
// Coordinates and field elevations from FAA airport records (AirNav / AOPA / SkyVector), Dec 2026.
const PRESETS = [
  { id: 'skydive-utah', name: 'Skydive Utah', place: 'Bolinder Field-Tooele Valley Airport (KTVY), Erda, Utah', lat: 40.612556, lon: -112.350778, elevFt: 4322, metar: 'KTVY', taf: ['KTVY', 'KSLC'], jrAxis: 0 },   // jump run north or south, parallel to runway 17/35
  { id: 'skydive-the-wasatch', name: 'Skydive the Wasatch', place: 'Nephi Municipal Airport (U14), Nephi, Utah', lat: 39.736583, lon: -111.870056, elevFt: 5022, metar: 'KU14', taf: ['KU14', 'KPVU', 'KSLC'] },
  { id: 'skydive-perris', name: 'Skydive Perris', place: 'Perris Valley Airport (L65), Perris, California', lat: 33.764639, lon: -117.219, elevFt: 1413, metar: 'KRIV', taf: ['KRIV', 'KONT'] },
  { id: 'skydive-elsinore', name: 'Skydive Elsinore', place: 'Skylark Airport (CA89), Lake Elsinore, California', lat: 33.632978, lon: -117.301572, elevFt: 1262, metar: 'KF70', taf: ['KRIV', 'KONT'] }
];

// Default places in the search list (not dropzones). City points and elevations from the Open-Meteo
// geocoder (GeoNames). Home comes from the address entered in Settings, which stays in this browser
// (this file is public, so no personal address belongs here). Its coordinates are looked up the first
// time Home is picked, then kept in this browser.
const PLACES = [
  { id: 'south-jordan', name: 'South Jordan', place: 'Utah, United States', lat: 40.56217, lon: -111.92966, elevFt: 4439 },
  { id: 'salt-lake-city', name: 'Salt Lake City', place: 'Utah, United States', lat: 40.76078, lon: -111.89105, elevFt: 4262 },
  { id: 'boise', name: 'Boise', place: 'Idaho, United States', lat: 43.6135, lon: -116.20345, elevFt: 2700 }
];

// Open-Meteo model identifiers (confirmed against the Open-Meteo source, Dec 2026)
const MODELS = [
  { id: 'best_match', name: 'Best match', note: 'Open-Meteo picks the best regional models' },
  { id: 'mb_mlm', name: 'Meteoblue mLM', note: 'Meteoblue Learning MultiModel for surface data (needs a Meteoblue key in Settings); upper air from GFS + HRRR' },
  { id: 'gfs_seamless', name: 'GFS + HRRR', note: 'NOAA GFS with 3 km HRRR blended in for the first 18-48 h (US)' },
  { id: 'ncep_hrrr_conus', name: 'HRRR 3 km', note: 'NOAA HRRR, CONUS only, 18 h (48 h on 00/06/12/18Z runs)' },
  { id: 'ncep_rrfs_conus', name: 'RRFS 3 km', note: 'NOAA Rapid Refresh Forecast System, CONUS' },
  { id: 'ncep_nbm_conus', name: 'NBM', note: 'NOAA National Blend of Models. Surface only, no upper air' },
  { id: 'gfs_global', name: 'GFS', note: 'NOAA GFS global 0.25°, ~27 km pressure levels, 16 days' },
  { id: 'ecmwf_ifs025', name: 'ECMWF IFS 0.25°', note: 'ECMWF open data. Coarse pressure levels' },
  { id: 'ecmwf_aifs025_single', name: 'ECMWF AIFS', note: 'ECMWF machine-learning model' },
  { id: 'icon_seamless', name: 'DWD ICON', note: 'German Weather Service ICON' },
  { id: 'gem_seamless', name: 'GEM (Canada)', note: 'Environment Canada GEM / HRDPS' },
  { id: 'ukmo_seamless', name: 'UK Met Office', note: 'UKMO global' },
  { id: 'meteofrance_seamless', name: 'Météo-France', note: 'ARPEGE / AROME' },
  { id: 'jma_seamless', name: 'JMA', note: 'Japan Meteorological Agency' }
];
const modelName = id => (MODELS.find(m => m.id === id) || { name: id }).name;
// Open-Meteo model used for the forecast request (Meteoblue mLM has no upper air, so pair it with GFS + HRRR)
const omModel = () => S.model === 'mb_mlm' ? 'gfs_seamless' : S.model;
const useMLM = () => S.model === 'mb_mlm' && !!S.mbKey && S.mbUse;
// Comparison set: each model keeps a fixed colour slot (validated categorical order).
// The GFS + HRRR blend is left out on purpose: it is HRRR for the first 18 to 48 h and GFS after that,
// so it only duplicates the HRRR and GFS lines.
const CMP_MODELS = [
  { id: 'ncep_hrrr_conus', c: ['#f47230', '#e76624'] },
  { id: 'gfs_global', c: ['#00b894', '#00a888'] },
  { id: 'ecmwf_ifs025', c: ['#f2a600', '#d28e05'] },
  { id: 'icon_seamless', c: ['#ee7fac', '#e24d8b'] },
  { id: 'gem_seamless', c: ['#008a17', '#0aac23'] },
  { id: 'ecmwf_aifs025_single', c: ['#6a4ce2', '#9887ef'] },
  { id: 'ncep_nbm_conus', c: ['#ec4647', '#eb6263'] }
];

const LEVELS = [1000, 975, 950, 925, 900, 875, 850, 825, 800, 775, 750, 725, 700, 675, 650, 625, 600, 575, 550, 525, 500, 475, 450, 425, 400, 350, 300];
const STD_LEVELS = [1000, 975, 950, 925, 900, 850, 800, 700, 600, 500, 400, 300];
const PVARS = ['temperature', 'relative_humidity', 'cloud_cover', 'wind_speed', 'wind_direction', 'geopotential_height'];
const SURF = ['temperature_2m', 'dew_point_2m', 'relative_humidity_2m', 'apparent_temperature', 'precipitation', 'precipitation_probability', 'rain', 'showers', 'snowfall', 'weather_code', 'pressure_msl', 'surface_pressure', 'cloud_cover', 'cloud_cover_low', 'cloud_cover_mid', 'cloud_cover_high', 'visibility', 'wind_speed_10m', 'wind_direction_10m', 'wind_gusts_10m', 'cape', 'lifted_index', 'convective_inhibition', 'freezing_level_height', 'boundary_layer_height', 'is_day'];
const DAILY = ['weather_code', 'temperature_2m_max', 'temperature_2m_min', 'precipitation_sum', 'precipitation_probability_max', 'wind_speed_10m_max', 'wind_gusts_10m_max', 'sunrise', 'sunset'];
const CURR = ['temperature_2m', 'relative_humidity_2m', 'apparent_temperature', 'dew_point_2m', 'precipitation', 'weather_code', 'cloud_cover', 'pressure_msl', 'surface_pressure', 'wind_speed_10m', 'wind_direction_10m', 'wind_gusts_10m', 'is_day'];

/* ============================================================
   SITE DEFAULTS
   Every device and browser starts from these values. Changes a
   person makes in Settings are saved in that browser only and
   override these until "Reset to defaults" is used.
   ============================================================ */
const APP_VERSION = '3.30';
const MAP_BETA = /*MAP_BETA*/true;    // interactive spot planner (on in the live page since 3.21)
const GRID_BETA = /*GRID_BETA*/false; // winds aloft by hour table, preview builds only
const PAST_H = 3;                      // hours of history shown in the 12h, 24h and 48h ranges (day ranges start now)
const DEFAULT_LOCATION = 'skydive-utah';   // id from PRESETS below
const DEF = {
  units: {
    temp: 'F',        // 'F' or 'C'
    wind: 'mph',      // 'mph', 'kt', 'kmh', 'ms'
    alt: 'ft',        // 'ft' or 'm'
    pres: 'inHg',     // 'inHg' or 'hPa'
    dist: 'mi',       // 'mi', 'nm', 'km'
    precip: 'in',     // 'in' or 'mm'
    time: '12'        // '12' or '24' hour clock
  },
  u2: true,           // show secondary units in small grey text
  u2wind: 'ms',       // secondary wind unit
  exitFt: 13500,      // exit altitude, ft AGL
  deployFt: 3000,     // opening altitude, ft AGL
  fallMph: 120,       // freefall speed for drift estimates
  cautionKt: 12.17,   // wind caution threshold (14 mph), stored in knots
  limitKt: 21.72,     // wind hold threshold (25 mph), stored in knots
  turnMin: 20,        // minutes before sunset for the last load
  model: 'gfs_seamless',
  range: '7d',        // one of RANGES: 12h, 24h, 48h, then 3d to 10d in whole days
  cmp: ['ncep_hrrr_conus', 'gfs_global', 'ecmwf_ifs025', 'icon_seamless'],
  fill: 'clouds',     // airgram fill: 'clouds', 'temp', 'wind'
  barbs: true, iso: true,
  airTopFt: 15000,    // airgram top, ft AGL
  tableTopFt: 14000,  // winds table and grid top, ft AGL
  gridStep: 1,        // winds-by-hour step: 1 or 3 hours
  sndMode: 'stuve',   // 'stuve' or 'skewt'
  sndTop: 500,        // sounding top, hPa
  mapLayer: 'sat',    // 'sat' or 'map'
  theme: 'system',    // 'system', 'light', 'dark'
  days: 7,            // legacy, kept for older saved settings
  mbKey: '',          // Meteoblue key: never put a real key here (this file is public)
  mbUse: true,        // load Meteoblue data when a key is set (mLM model choice and comparison lines)
  cwxKey: '',         // optional CheckWX key for complete raw METAR and TAF text (stored in this browser only)
  homeAddr: '',       // Home in the search list; entered in Settings, stored in this browser only
  fillFine: false,    // Aerogram colour steps: false = 10% cloud / 5 deg / 5 mph, true = 5% / 2.5 / 2.5
  cmpMb: true,        // show the Meteoblue mLM line in the Open-Meteo comparison
  cmpSrc: 'om',       // comparison source: 'om' (Open-Meteo models) or 'mb' (Meteoblue multimodel)
  cmpMbModels: ['NEMSGLOBAL', 'HRRR', 'GFS05', 'IFSHRES', 'ICON'],
  cmpChart: 'wind',   // comparison chart shown: 'wind', 'gust', 'exit', 'temp', 'cloud', 'prob'
  metarCmp: false,    // show the latest METAR beside the model values in Current conditions
  sfcShow: { temp: true, dew: true, wind: true, gust: true, precip: true, pres: true },  // surface chart series
  open: { now: true, prof: true, sum: true, grid: false, obs: true, map: true, cmp: true, taf: false, spot: false }   // collapsible sections: true = expanded
};
const saved = store.get('jw.settings', {});
const S = Object.assign({}, DEF, saved, { units: Object.assign({}, DEF.units, saved.units || {}), sfcShow: Object.assign({}, DEF.sfcShow, saved.sfcShow || {}), open: Object.assign({}, DEF.open, saved.open || {}) });
if (!saved.range && saved.days) S.range = saved.days + 'd';
if (![1, 3].includes(+S.gridStep)) S.gridStep = 1;
if (Array.isArray(S.cmp) && S.cmp.includes('gfs_seamless')) { S.cmp = S.cmp.filter(m => m !== 'gfs_seamless'); if (!S.cmp.includes('gfs_global')) S.cmp.unshift('gfs_global'); }
delete S.wtView;
const saveS = () => store.set('jw.settings', S);
const RANGES = ['12h', '24h', '48h', '3d', '4d', '5d', '6d', '7d', '8d', '9d', '10d'];
const rangeLbl = r => /h$/.test(r) ? parseInt(r, 10) + ' hours' : parseInt(r, 10) + ' days';
if (!RANGES.includes(S.range)) S.range = '7d';
const rangeHours = r => /h$/.test(r) ? parseInt(r, 10) : null;
const fetchDays = () => rangeHours(S.range) ? 3 : parseInt(S.range, 10);

/* ---------- units ---------- */
const U = {
  t: c => S.units.temp === 'F' ? c * 9 / 5 + 32 : c,
  tInv: v => S.units.temp === 'F' ? (v - 32) * 5 / 9 : v,
  tU: () => S.units.temp === 'F' ? '°F' : '°C',
  w: kn => ({ kt: kn, mph: kn * 1.150779, kmh: kn * 1.852, ms: kn * 0.514444 })[S.units.wind],
  wInv: v => ({ kt: v, mph: v / 1.150779, kmh: v / 1.852, ms: v / 0.514444 })[S.units.wind],
  wU: () => ({ kt: 'kt', mph: 'mph', kmh: 'km/h', ms: 'm/s' })[S.units.wind],
  a: ft => S.units.alt === 'ft' ? ft : ft * 0.3048,           // input feet
  aInv: v => S.units.alt === 'ft' ? v : v / 0.3048,
  aU: () => S.units.alt === 'ft' ? 'ft' : 'm',
  p: hpa => S.units.pres === 'inHg' ? hpa * 0.0295300 : hpa,
  pU: () => S.units.pres === 'inHg' ? 'inHg' : 'hPa',
  d: m => ({ mi: m / 1609.344, km: m / 1000, nm: m / 1852 })[S.units.dist],
  dU: () => S.units.dist,
  pr: mm => S.units.precip === 'in' ? mm / 25.4 : mm,
  prU: () => S.units.precip === 'in' ? 'in' : 'mm'
};
const grp = (v, d = 0) => ok(v) ? v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }) : '-';
const fT = (c, u = true) => ok(c) ? Math.round(U.t(c)) + (u ? U.tU() : '°') : '-';
const fW = (kn, u = true) => ok(kn) ? Math.round(U.w(kn)) + (u ? ' ' + U.wU() : '') : '-';
const fAft = (ft, u = true) => { if (!ok(ft)) return '-'; const v = U.a(ft); const r = Math.abs(v) >= 1000 ? Math.round(v / 10) * 10 : Math.round(v); return grp(r) + (u ? ' ' + U.aU() : ''); };
const fAm = (m, u = true) => fAft(m * 3.28084, u);
const kAft = ft => S.units.alt === 'ft' ? (ft >= 1000 ? (Math.round(ft / 100) / 10) + 'k' : String(Math.round(ft))) : grp(Math.round(ft * 0.3048));
const fP = (hpa, u = true) => ok(hpa) ? (S.units.pres === 'inHg' ? U.p(hpa).toFixed(2) : Math.round(hpa)) + (u ? ' ' + U.pU() : '') : '-';
const fD = (m, u = true) => { if (!ok(m)) return '-'; const v = U.d(m); return (v < 10 ? v.toFixed(v < 1 ? 2 : 1) : Math.round(v)) + (u ? ' ' + U.dU() : ''); };
const fPr = (mm, u = true) => ok(mm) ? (S.units.precip === 'in' ? (mm / 25.4).toFixed(2) : mm.toFixed(1)) + (u ? ' ' + U.prU() : '') : '-';
const fVis = m => { if (!ok(m)) return '-'; if (S.units.dist === 'km') return m >= 10000 ? '10+ km' : (m / 1000).toFixed(m < 5000 ? 1 : 0) + ' km'; const sm = m / 1609.344; return sm >= 10 ? '10+ mi' : (sm < 3 ? sm.toFixed(1) : Math.round(sm)) + ' mi'; };
// altitude steps that are round in the display unit, returned in feet
const altTicksFt = (topFt, n = 6) => niceTicksCore(0, U.a(topFt), n).filter(v => v <= U.a(topFt) + 1e-6).map(v => U.aInv(v));
function niceTicksCore(min, max, n = 4) {
  const span = (max - min) || 1, s0 = span / n, mag = Math.pow(10, Math.floor(Math.log10(s0))), e = s0 / mag;
  const step = (e >= 7.5 ? 10 : e >= 3.5 ? 5 : e >= 1.5 ? 2 : 1) * mag; const out = [];
  for (let v = Math.ceil(min / step) * step; v <= max + step * 1e-6; v += step) out.push(+v.toFixed(8));
  return out;
}
const metric = () => S.units.alt === 'm';
function tableAlts() { // winds table rows, feet, top to bottom
  const out = [];
  if (metric()) { const top = Math.floor(S.tableTopFt * 0.3048 / 300) * 300; for (let m = top; m >= 300; m -= 300) out.push(m / 0.3048); }
  else for (let ft = S.tableTopFt; ft >= 1000; ft -= 1000) out.push(ft);
  out.push(0); return out;
}
function gridAlts() {
  const out = [];
  if (metric()) { const top = Math.floor(S.tableTopFt * 0.3048 / 600) * 600; for (let m = top; m >= 1800; m -= 600) out.push(m / 0.3048); [1200, 900, 600, 300].forEach(m => out.push(m / 0.3048)); }
  else { for (let a = S.tableTopFt; a >= 6000; a -= 2000) out.push(a); out.push(4000, 3000, 2000, 1000); }
  out.push(0); return out;
}
const WX_I = { '-': 'Light ', '+': 'Heavy ', 'VC': 'Nearby ' };
const WX_D = { MI: 'shallow ', PR: 'partial ', BC: 'patchy ', DR: 'drifting ', BL: 'blowing ', SH: 'showers of ', TS: 'thunderstorm ', FZ: 'freezing ' };
const WX_P = { DZ: 'drizzle', RA: 'rain', SN: 'snow', SG: 'snow grains', IC: 'ice crystals', PL: 'ice pellets', GR: 'hail', GS: 'small hail', UP: 'unknown precipitation', BR: 'mist', FG: 'fog', FU: 'smoke', VA: 'volcanic ash', DU: 'dust', SA: 'sand', HZ: 'haze', PY: 'spray', PO: 'dust whirls', SQ: 'squalls', FC: 'funnel cloud', SS: 'sandstorm', DS: 'duststorm' };
function wxDecode(list) {
  return list.map(t => { const m = /^(\+|-|VC)?(MI|PR|BC|DR|BL|SH|TS|FZ)?((?:DZ|RA|SN|SG|IC|PL|GR|GS|UP|BR|FG|FU|VA|DU|SA|HZ|PY|PO|SQ|FC|SS|DS)*)$/.exec(t); if (!m) return t;
    const ph = (m[3].match(/.{2}/g) || []).map(p => WX_P[p] || p).join(' and '); let s = (WX_I[m[1]] || '') + (WX_D[m[2]] || '') + ph; s = s.trim() || (m[2] === 'TS' ? 'thunderstorm' : t); return s.charAt(0).toUpperCase() + s.slice(1); }).join(', ');
}
/* secondary units (small grey text for learning the other system) */
const U2 = {
  wUnit: () => S.u2wind !== S.units.wind ? S.u2wind : (S.units.wind === 'ms' ? 'kt' : 'ms'),
  wU: () => ({ kt: 'kt', mph: 'mph', kmh: 'km/h', ms: 'm/s' })[U2.wUnit()],
  t: c => ok(c) ? (S.units.temp === 'F' ? Math.round(c) + '°C' : Math.round(c * 9 / 5 + 32) + '°F') : '',
  w: kn => { if (!ok(kn)) return ''; const u = U2.wUnit(); const v = ({ kt: kn, mph: kn * 1.150779, kmh: kn * 1.852, ms: kn * 0.514444 })[u]; return (u === 'ms' && v < 10 ? v.toFixed(1) : Math.round(v)) + ' ' + U2.wU(); },
  aFt: ft => { if (!ok(ft)) return ''; if (S.units.alt === 'ft') { const m = ft * 0.3048; return grp(m >= 1000 ? Math.round(m / 10) * 10 : Math.round(m)) + ' m'; } return grp(Math.round(ft / 10) * 10) + ' ft'; },
  p: h => ok(h) ? (S.units.pres === 'inHg' ? Math.round(h) + ' hPa' : (h * 0.02953).toFixed(2) + ' inHg') : '',
  d: m => { if (!ok(m)) return ''; if (S.units.dist === 'km') { const v = m / 1609.344; return (v < 10 ? v.toFixed(v < 1 ? 2 : 1) : Math.round(v)) + ' mi'; } const v = m / 1000; return (v < 10 ? v.toFixed(v < 1 ? 2 : 1) : Math.round(v)) + ' km'; },
  pr: mm => ok(mm) ? (S.units.precip === 'in' ? mm.toFixed(1) + ' mm' : (mm / 25.4).toFixed(2) + ' in') : '',
  vis: m => { if (!ok(m)) return ''; if (S.units.dist === 'km') { const sm = m / 1609.344; return sm >= 10 ? '10+ mi' : sm.toFixed(1) + ' mi'; } return m >= 10000 ? '10+ km' : (m / 1000).toFixed(1) + ' km'; }
};
const sec = s => S.u2 && s ? '<span class="u2">' + s + '</span>' : '';
const hT = c => ok(c) ? fT(c) + sec(U2.t(c)) : '-';
const hW = kn => ok(kn) ? fW(kn) + sec(U2.w(kn)) : '-';
const hAft = ft => ok(ft) ? fAft(ft) + sec(U2.aFt(ft)) : '-';
const hAm = m => ok(m) ? hAft(m * 3.28084) : '-';
const hP = h => ok(h) ? fP(h) + sec(U2.p(h)) : '-';
const hD = m => ok(m) ? fD(m) + sec(U2.d(m)) : '-';
const hPr = mm => ok(mm) ? fPr(mm) + sec(U2.pr(mm)) : '-';
const hVis = m => ok(m) ? fVis(m) + sec(U2.vis(m)) : '-';
const fDir = d => ok(d) ? Math.round(d).toString().padStart(3, '0') + '°' : '-';

/* ---------- time ---------- */
function mkTZ(tz) {
  let f;
  try { f = new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', hourCycle: 'h23' }); }
  catch (e) { f = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', hourCycle: 'h23' }); }
  const cache = new Map();
  const parts = ts => {
    if (cache.has(ts)) return cache.get(ts);
    const o = {}; for (const p of f.formatToParts(new Date(ts * 1000))) o[p.type] = p.value;
    o.H = (+o.hour) % 24; o.M = +o.minute; cache.set(ts, o); return o;
  };
  const hm = ts => { const o = parts(ts); if (S.units.time === '12') return (o.H % 12 || 12) + ':' + String(o.M).padStart(2, '0') + ' ' + (o.H < 12 ? 'AM' : 'PM'); return String(o.H).padStart(2, '0') + ':' + String(o.M).padStart(2, '0'); };
  const hShort = ts => { const o = parts(ts); if (S.units.time === '12') return (o.H % 12 || 12) + (o.H < 12 ? 'a' : 'p'); return String(o.H).padStart(2, '0'); };
  return {
    tz, parts, hm, hShort,
    day: ts => { const o = parts(ts); return o.weekday + ' ' + o.day; },
    full: ts => { const o = parts(ts); return o.weekday + ' ' + o.month + ' ' + o.day + ', ' + hm(ts); },
    dh: ts => { const o = parts(ts); return o.weekday + ' ' + hm(ts); }
  };
}
const ago = ts => { const m = Math.round((Date.now() / 1000 - ts) / 60); if (m < 1) return 'just now'; if (m < 60) return m + ' min ago'; const h = Math.floor(m / 60); return h + ' h ' + (m % 60) + ' min ago'; };

/* ---------- thermodynamics ---------- */
const TH = {
  es: t => 6.112 * Math.exp(17.67 * t / (t + 243.5)),                  // hPa, t in C
  tdFromRh: (t, rh) => { const g = Math.log(Math.max(rh, 1) / 100) + 17.67 * t / (t + 243.5); return 243.5 * g / (17.67 - g); },
  rh: (t, td) => clamp(100 * TH.es(td) / TH.es(t), 0, 100),
  ws: (t, p) => { const e = TH.es(t); return 0.622 * e / (p - e); },     // kg/kg
  tFromW: (w, p) => { const e = w * p / (0.622 + w); const l = Math.log(e / 6.112); return 243.5 * l / (17.67 - l); }, // C
  dryT: (thetaK, p) => thetaK * Math.pow(p / 1000, 0.2857) - 273.15,
  theta: (t, p) => (t + 273.15) * Math.pow(1000 / p, 0.2857),
  lcl(t, td, p) { const T = t + 273.15, Td = td + 273.15; const Tl = 1 / (1 / (Td - 56) + Math.log(T / Td) / 800) + 56; return { t: Tl - 273.15, p: p * Math.pow(Tl / T, 1 / 0.2857) }; },
  moistLapse(t, p) { // dT/dp (K/hPa) along a pseudo-adiabat
    const T = t + 273.15, Rd = 287.04, cp = 1005.7, Lv = 2.501e6, eps = 0.622; const rs = TH.ws(t, p);
    return (Rd * T + Lv * rs) / (p * (cp + Lv * Lv * rs * eps / (Rd * T * T)));
  },
  moistPath(t0, p0, p1, step = -5) { // integrate from p0 to p1 (p1 < p0)
    const out = [[t0, p0]]; let t = t0, p = p0;
    while (p + step >= p1) { const k1 = TH.moistLapse(t, p); const k2 = TH.moistLapse(t + k1 * step / 2, p + step / 2); t += k2 * step; p += step; out.push([t, p]); }
    return out;
  },
  pressAltFt: p => (1 - Math.pow(p / 1013.25, 0.190284)) * 145366.45,
  densAltFt(p, t, td) { const e = TH.es(td); const Tk = t + 273.15; const Tv = Tk / (1 - 0.379 * e / p); const TvF = (Tv - 273.15) * 9 / 5 + 32; const pin = p * 0.0295300; return 145442.16 * (1 - Math.pow(17.326 * pin / (459.67 + TvF), 0.235)); },
  airDensity(p, t, td) { const e = TH.es(td) * 100, P = p * 100, T = t + 273.15; return (P - e) / (287.058 * T) + e / (461.495 * T); },
  stationFromAlt(aHpa, hM) { const n = 0.190284, K = Math.pow(1013.25, n) * 0.0065 / 288; return Math.pow(Math.pow(aHpa, n) - K * hM, 1 / n) + 0.3; },
  altimeter(ps, hM) { const a = ps - 0.3, n = 0.190284; return a * Math.pow(1 + Math.pow(1013.25, n) * 0.0065 / 288 * hM / Math.pow(a, n), 1 / n); }
};
const estCC = (rh, p) => { if (!ok(rh)) return NaN; const r0 = p >= 700 ? 80 : p >= 450 ? 70 : 60; return rh <= r0 ? 0 : clamp(100 * (1 - Math.sqrt(Math.max(0, 100 - rh) / (100 - r0))), 0, 100); };

/* ---------- profile interpolation ---------- */
function at(pts, z) {
  if (!pts || pts.length < 2) return null;
  if (z < pts[0].z - 1 || z > pts[pts.length - 1].z + 1) return null;
  let j = 1; while (j < pts.length - 1 && pts[j].z < z) j++;
  const a = pts[j - 1], b = pts[j];
  const f = b.z === a.z ? 0 : clamp((z - a.z) / (b.z - a.z), 0, 1);
  const L = (x, y) => ok(x) && ok(y) ? x + (y - x) * f : (ok(x) ? x : y);
  const u = L(a.u, b.u), v = L(a.v, b.v);
  const p = ok(a.p) && ok(b.p) ? Math.exp(Math.log(a.p) + (Math.log(b.p) - Math.log(a.p)) * f) : NaN;
  return { z, p, t: L(a.t, b.t), td: L(a.td, b.td), rh: L(a.rh, b.rh), cc: L(a.cc, b.cc), u, v, ws: ok(u) && ok(v) ? Math.hypot(u, v) : NaN, wd: ok(u) && ok(v) ? fromUV(u, v) : NaN };
}
function zAtP(pts, p) { // height for pressure (log interpolation)
  if (!pts || pts.length < 2) return NaN;
  for (let j = 1; j < pts.length; j++) {
    const a = pts[j - 1], b = pts[j];
    if (ok(a.p) && ok(b.p) && p <= a.p && p >= b.p) { const f = (Math.log(a.p) - Math.log(p)) / (Math.log(a.p) - Math.log(b.p)); return a.z + (b.z - a.z) * f; }
  }
  return NaN;
}

/* ---------- network ---------- */
async function getJSON(url, ms = 20000) {
  const ctl = new AbortController(); const id = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { signal: ctl.signal });
    const txt = await r.text(); let j = null; try { j = JSON.parse(txt); } catch (e) { j = null; }
    if (!r.ok) { const err = new Error((j && (j.reason || j.detail || j.title || j.error_message)) || ('HTTP ' + r.status)); err.status = r.status; throw err; }
    return j;
  } finally { clearTimeout(id); }
}
function omURL(loc, model, days, levels) {
  const hourly = SURF.concat(levels.flatMap(l => PVARS.map(v => v + '_' + l + 'hPa')));
  const q = new URLSearchParams({ latitude: loc.lat.toFixed(5), longitude: loc.lon.toFixed(5), hourly: hourly.join(','), daily: DAILY.join(','), current: CURR.join(','), timezone: 'auto', timeformat: 'unixtime', wind_speed_unit: 'kn', forecast_days: String(days), models: model });
  if (ok(loc.elevFt)) q.set('elevation', (loc.elevFt * 0.3048).toFixed(1));
  if (rangeHours(S.range)) q.set('past_days', '1');   // history for the hours just after midnight
  return 'https://api.open-meteo.com/v1/forecast?' + q.toString();
}
async function loadForecast(loc, model, days) {
  try { return await getJSON(omURL(loc, model, days, LEVELS)); }
  catch (e) { if (e.status === 400) return await getJSON(omURL(loc, model, days, STD_LEVELS)); throw e; }
}
const CMP_LV = [750, 700, 650, 600, 550, 500, 450];
function cmpURL(loc, models, days) {
  const hourly = ['temperature_2m', 'wind_speed_10m', 'wind_gusts_10m', 'cloud_cover', 'precipitation', 'precipitation_probability'].concat(CMP_LV.flatMap(l => ['wind_speed_' + l + 'hPa', 'wind_direction_' + l + 'hPa', 'geopotential_height_' + l + 'hPa']));
  const q = new URLSearchParams({ latitude: loc.lat.toFixed(5), longitude: loc.lon.toFixed(5), hourly: hourly.join(','), timezone: 'auto', timeformat: 'unixtime', wind_speed_unit: 'kn', forecast_days: String(days), models: models.join(',') });
  if (ok(loc.elevFt)) q.set('elevation', (loc.elevFt * 0.3048).toFixed(1));
  if (rangeHours(S.range)) q.set('past_days', '1');
  return 'https://api.open-meteo.com/v1/forecast?' + q.toString();
}
// Photon (komoot): OpenStreetMap search built for search-as-you-type, covering addresses, streets,
// places and points of interest. Biased toward the current location so nearby US results rank first.
async function photon(q, bias, limit) {
  const p = new URLSearchParams({ q, limit: String(limit || 10), lang: 'en' });
  if (bias && ok(bias.lat)) { p.set('lat', bias.lat.toFixed(3)); p.set('lon', bias.lon.toFixed(3)); }
  const j = await getJSON('https://photon.komoot.io/api/?' + p, 8000);
  return (j && j.features) || [];
}
const isDZName = s => /skydiv|parachut|free ?fall|drop ?zone|jump (center|zone)/i.test(s || '');
const PLACE_V = ['city', 'town', 'village', 'hamlet', 'suburb', 'neighbourhood', 'quarter', 'locality', 'county', 'state', 'country', 'isolated_dwelling'];
function photonItem(f) {
  const p = f.properties || {}, c = f.geometry && f.geometry.coordinates; if (!c || !ok(c[1])) return null;
  const line = p.housenumber && p.street ? p.housenumber + ' ' + p.street : (p.name || p.street || '');
  if (!line) return null;
  const town = p.city || p.town || p.village || p.district || p.locality || p.county || '';
  const kind = p.housenumber ? 'Address' : p.osm_value === 'aerodrome' ? 'Airport' : p.type === 'street' || p.osm_key === 'highway' ? 'Street' : PLACE_V.includes(p.osm_value) || ['city', 'district', 'locality', 'county', 'state'].includes(p.type) ? 'Place' : 'Point of interest';
  const area = [town && town !== line ? town : '', p.state && p.state !== line ? p.state : '', p.postcode, p.countrycode === 'US' ? 'US' : p.country].filter(Boolean).join(', ');
  const id = 'ph-' + (p.osm_type || '') + (p.osm_id || (c[1].toFixed(4) + c[0].toFixed(4)));
  return { id, label: line, kind, area, dz: isDZName(p.name), loc: { id, name: line, place: area, lat: c[1], lon: c[0] } };
}
// Skydiving dropzones from OpenStreetMap (Overpass), within 200 mi of a 0.5 degree grid point.
// One request per grid cell, kept 14 days in this browser.
const DZ_TTL = 14 * 864e5;
async function dzNear(lat, lon) {
  const g = [Math.round(lat * 2) / 2, Math.round(lon * 2) / 2], ck = 'jw.dz.' + g.join(','), c = store.get(ck, null);
  if (c && Date.now() - c.ts < DZ_TTL) return c.list;
  const a = '(around:322000,' + g[0] + ',' + g[1] + ')';
  const q = '[out:json][timeout:20];(nwr["sport"~"^(skydiving|parachuting)$"]' + a + ';nwr["name"~"skydiv|parachut",i]["highway"!~"."]' + a + ';);out center tags 150;';
  const j = await getJSON('https://overpass-api.de/api/interpreter?data=' + encodeURIComponent(q), 25000);
  const list = [];
  ((j && j.elements) || []).forEach(e => {
    const t = e.tags || {}, la = ok(e.lat) ? e.lat : e.center && e.center.lat, lo = ok(e.lon) ? e.lon : e.center && e.center.lon;
    if (!t.name || !ok(la) || !ok(lo)) return;
    if (list.some(d => miBetween(d, { lat: la, lon: lo }) < 1)) return;   // building, airfield and node for the same DZ
    list.push({ id: 'osm-' + e.type[0] + e.id, name: t.name, lat: +la.toFixed(5), lon: +lo.toFixed(5), area: [t['addr:city'], t['addr:state']].filter(Boolean).join(', ') });
  });
  store.set(ck, { ts: Date.now(), list });
  return list;
}
const miBetween = (a, b) => { const R = 3958.8, p1 = a.lat * deg, p2 = b.lat * deg, dp = p2 - p1, dl = (b.lon - a.lon) * deg; const h = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2; return 2 * R * Math.asin(Math.min(1, Math.sqrt(h))); };
// Places with an address but no stored coordinates (Home): look up once, keep in this browser
const placesList = () => (S.homeAddr ? [{ id: 'home', name: 'Home', place: S.homeAddr, addr: S.homeAddr }] : []).concat(PLACES);
async function placeLL(p) {
  if (ok(p.lat)) return p;
  const all = store.get('jw.placeLL', {}); if (all[p.id] && ok(all[p.id].lat) && all[p.id].addr === p.addr) return Object.assign({}, p, all[p.id]);
  const fs = (await photon(p.addr, st.loc, 5)).map(f => ({ f, it: photonItem(f) })).filter(x => x.it);
  const num = (p.addr.match(/^\s*(\d+)/) || ['', ''])[1], low = p.addr.toLowerCase();
  const best = (num && fs.find(x => x.f.properties.housenumber === num)) || fs.find(x => (x.f.properties.street || x.f.properties.name || '') && low.includes((x.f.properties.street || x.f.properties.name).toLowerCase())) || fs[0];
  if (!best) throw new Error('address not found');
  const ll = { addr: p.addr, lat: +best.it.loc.lat.toFixed(6), lon: +best.it.loc.lon.toFixed(6), match: num && best.f.properties.housenumber === num ? 'address' : 'street' };
  all[p.id] = ll; store.set('jw.placeLL', all);
  return Object.assign({}, p, ll);
}
async function geocode(name) {
  const q = new URLSearchParams({ name, count: '8', language: 'en', format: 'json' });
  const j = await getJSON('https://geocoding-api.open-meteo.com/v1/search?' + q, 10000);
  return (j && j.results) || [];
}
async function stationInfo(id) {
  try {
    const j = await getJSON('https://api.weather.gov/stations/' + id, 8000);
    const c = j.geometry && j.geometry.coordinates; if (!c) return null;
    const el = j.properties && j.properties.elevation && j.properties.elevation.value;
    return { id, name: j.properties.name, lat: c[1], lon: c[0], elevM: ok(el) ? el : NaN };
  } catch (e) { /* fall through */ }
  try {
    const j = await getJSON('https://aviationweather.gov/api/data/airport?ids=' + id + '&format=json', 8000);
    const a = Array.isArray(j) && j[0]; if (!a) return null;
    return { id, name: a.name, lat: +a.lat, lon: +a.lon, elevM: ok(+a.elev) ? +a.elev : NaN };
  } catch (e) { return null; }
}
async function nearStations(lat, lon) {
  const pt = await getJSON('https://api.weather.gov/points/' + lat.toFixed(4) + ',' + lon.toFixed(4), 10000);
  const url = pt && pt.properties && pt.properties.observationStations; if (!url) return [];
  const j = await getJSON(url, 10000);
  return (j.features || []).map(f => ({ id: f.properties.stationIdentifier, name: f.properties.name, lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0] }))
    .filter(s => /^[KP][A-Z0-9]{3}$/.test(s.id)).map(s => Object.assign(s, { d: hav(lat, lon, s.lat, s.lon) })).sort((a, b) => a.d - b.d).slice(0, 8);
}
// Rebuild a METAR-style line from NWS decoded values, for stations whose raw text NWS does not pass on
function nwsToMetar(id, p) {
  const v = o => o && ok(o.value) ? o.value : NaN, kmh = o => { const x = v(o); if (!ok(x)) return NaN; return /m_s-1/.test(o.unitCode || '') ? x * 1.94384 : x / 1.852; };
  const t = Date.parse(p.timestamp) / 1000; if (!ok(t)) return null; const d = new Date(t * 1000);
  const tk = [id, String(d.getUTCDate()).padStart(2, '0') + String(d.getUTCHours()).padStart(2, '0') + String(d.getUTCMinutes()).padStart(2, '0') + 'Z', 'AUTO'];
  const wd = v(p.windDirection), ws = kmh(p.windSpeed), wg = kmh(p.windGust);
  if (ok(ws)) tk.push((ok(wd) && ws >= 1 ? String(Math.round(wd / 10) * 10 % 360 || 360).padStart(3, '0') : (ws < 1 ? '000' : 'VRB')) + String(Math.round(ws)).padStart(2, '0') + (ok(wg) && wg > ws + 1 ? 'G' + String(Math.round(wg)).padStart(2, '0') : '') + 'KT');
  const vis = v(p.visibility); if (ok(vis)) { const sm = vis / 1609.344; tk.push(sm >= 9.9 ? '10SM' : sm >= 3 ? Math.round(sm) + 'SM' : sm >= 1 ? (Math.round(sm * 4) / 4).toFixed(2).replace(/\.?0+$/, '') + 'SM' : 'M1SM'); }
  (p.presentWeather || []).forEach(w => { if (w.rawString && /^[+\-A-Z]{2,9}$/.test(w.rawString)) tk.push(w.rawString); });
  const cl = (p.cloudLayers || []).filter(c => c.amount);
  if (!cl.length || cl.every(c => /CLR|SKC/.test(c.amount))) tk.push('CLR');
  else cl.forEach(c => { const b = v(c.base); if (/FEW|SCT|BKN|OVC|VV/.test(c.amount) && ok(b)) tk.push(c.amount + String(Math.round(b * 3.28084 / 100)).padStart(3, '0')); });
  const tc = v(p.temperature), dc = v(p.dewpoint), f2 = x => (x < 0 ? 'M' : '') + String(Math.abs(Math.round(x))).padStart(2, '0');
  if (ok(tc)) tk.push(f2(tc) + '/' + (ok(dc) ? f2(dc) : ''));
  const pa = v(p.barometricPressure); if (ok(pa)) tk.push('A' + String(Math.round(pa / 100 * 0.0295300 * 100)).padStart(4, '0'));
  return { raw: tk.join(' '), time: t, decoded: true };
}
// CheckWX (optional key): complete raw METAR and TAF text. Key goes as a query parameter so the request
// stays a simple GET (no preflight). The free plan allows 200 calls a day, so calls are rationed:
// - never while the page is hidden, never twice within 10 minutes for the same request
// - the METAR is fetched only when NWS (free) shows a report newer than the cached one
// - TAF comes from NWS first; CheckWX only when NWS has none
// - a per-browser daily counter (UTC day) stops at CWX_CAP and the app falls back to NWS
const CWX_CAP = 180, CWX_MIN = 10 * 60 * 1000;
function cwxCount(add) {
  const d = new Date().toISOString().slice(0, 10); let c = store.get('jw.cwxCount', null);
  if (!c || c.d !== d) c = { d, n: 0 };
  if (add) { c.n += add; store.set('jw.cwxCount', c); }
  return c.n;
}
async function cwxRaw(kind, ids, cacheOk) {
  if (!S.cwxKey) return null;
  const ck = 'jw.cwx.' + kind + '.' + ids.join(','), c = store.get(ck, null), age = c && c.ts ? Date.now() - c.ts : Infinity;
  if (c && (age < CWX_MIN || document.hidden || (cacheOk && cacheOk(c)))) return c.data;
  if (document.hidden) return null;
  if (cwxCount(0) >= CWX_CAP) { if (c) return c.data; const e = new Error('daily call limit reached in this browser'); e.limit = true; throw e; }
  cwxCount(1);
  const j = await getJSON('https://api.checkwx.com/v2/' + kind + '/' + ids.join(',') + '?x-api-key=' + encodeURIComponent(S.cwxKey), 8000);
  const data = j && Array.isArray(j.data) ? j.data.filter(x => typeof x === 'string' && x.trim()) : null;
  if (data) store.set(ck, { ts: Date.now(), data, obs: kind === 'metar' && data[0] ? metarTime(data[0]) || 0 : 0 });
  return data;
}
// Time of a METAR from its DDHHMMZ group, relative to now
function metarTime(raw) {
  const m = /\b(\d{2})(\d{2})(\d{2})Z\b/.exec(raw); if (!m) return NaN;
  const now = new Date(); let t = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), +m[1], +m[2], +m[3]) / 1000;
  if (t > now / 1000 + 3600) { const d = new Date(now); d.setUTCMonth(d.getUTCMonth() - 1); t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), +m[1], +m[2], +m[3]) / 1000; }
  return t;
}
const mPre = r => { r = (r || '').trim(); return !r || /^(METAR|SPECI)\s/.test(r) ? r : 'METAR ' + r; };   // one display form for every source
async function loadMetar(id) {
  const why = []; let nws = null, cwx = null;
  try { nws = await getJSON('https://api.weather.gov/stations/' + id + '/observations?limit=12', 10000); }
  catch (e) { why.push('NWS: ' + (e.status === 404 ? 'station not found' : e.message || 'request failed')); }
  const feats = (nws && nws.features) || [];
  // newest NWS report time decides whether the cached CheckWX report is still the latest
  const nwsT = feats.reduce((m, f) => Math.max(m, Date.parse(f.properties.timestamp) / 1000 || 0), 0);
  const cacheOk = c => nwsT ? (c.obs || 0) >= nwsT - 300 : Date.now() < Math.max(c.ts + 15 * 60 * 1000, (c.obs || 0) * 1000 + 62 * 60 * 1000);
  // stations where NWS already carries the raw text (most of them) never need CheckWX
  const newest = feats.slice().sort((a, b) => Date.parse(b.properties.timestamp) - Date.parse(a.properties.timestamp))[0];
  const nwsRaw = !!(newest && (newest.properties.rawMessage || '').trim());
  try { const d = nwsRaw ? null : await cwxRaw('metar', [id], cacheOk); if (d && d.length) cwx = { raw: mPre(d[0]), time: metarTime(d[0]) }; }
  catch (e) { why.push('CheckWX: ' + (e.name === 'TypeError' ? 'blocked by the browser' : e.status === 401 || e.status === 403 ? 'key not accepted' : e.message)); }
  const raw = feats.map(f => ({ raw: mPre(f.properties.rawMessage), time: Date.parse(f.properties.timestamp) / 1000 })).filter(o => o.raw).sort((a, b) => b.time - a.time);
  if (cwx) { // newest report from CheckWX, history from NWS where it has raw text (or rebuilt lines)
    const hist = (raw.length ? raw : feats.map(f => nwsToMetar(id, f.properties)).filter(Boolean).map(o => Object.assign(o, { raw: mPre(o.raw) }))).filter(o => !ok(cwx.time) || Math.abs(o.time - cwx.time) > 300);
    const list = [cwx].concat(hist).sort((a, b) => b.time - a.time);
    return { src: list[0] === cwx ? 'CheckWX' : raw.length ? 'NWS' : 'NWS decoded', list, decoded: list[0] !== cwx && !raw.length };
  }
  if (raw.length) return { src: 'NWS', list: raw };
  if (nws && !feats.length) why.push('NWS: no recent observations');
  try {
    const j = await getJSON('https://aviationweather.gov/api/data/metar?ids=' + id + '&format=json&hours=12', 8000);
    if (Array.isArray(j) && j.length) return { src: 'NOAA AWC', list: j.filter(o => o.rawOb).map(o => ({ raw: mPre(o.rawOb), time: o.obsTime, name: o.name, lat: o.lat, lon: o.lon })).sort((a, b) => b.time - a.time) };
    why.push('AWC: no data');
  } catch (e) { why.push('AWC: ' + (e.name === 'TypeError' ? 'blocked by the browser (no cross-site access)' : e.message)); }
  const dec = feats.map(f => nwsToMetar(id, f.properties)).filter(Boolean).map(o => Object.assign(o, { raw: mPre(o.raw) })).sort((a, b) => b.time - a.time);
  if (dec.length) return { src: 'NWS decoded', list: dec, decoded: true };
  const err = new Error(why.join('; ') || 'no data'); throw err;
}
async function loadTaf(ids) {
  ids = ids.filter(Boolean);
  for (const id of ids) {
    if (!/^K[A-Z0-9]{3}$/.test(id)) continue;
    try {
      const lst = await getJSON('https://api.weather.gov/products/types/TAF/locations/' + id.slice(1), 8000);
      const g = (lst && lst['@graph'] || [])[0]; if (!g) continue;
      const p = await getJSON(g['@id'], 8000); const txt = (p && p.productText) || '';
      const m = txt.match(/\bTAF\b(?:\s+(?:AMD|COR))?\s+[A-Z][A-Z0-9]{3}\b[\s\S]*?(?==|$)/);
      if (m) return { src: 'NWS', id, raw: m[0].replace(/\s+/g, ' ').trim() };
    } catch (e) { /* next */ }
  }
  // CheckWX only when NWS has no TAF (outside the US, or NWS down); a fetched TAF is reused for an hour
  try { const d = await cwxRaw('taf', ids, c => Date.now() - c.ts < 60 * 60 * 1000); if (d && d.length) { for (const id of ids) { const r = d.find(x => new RegExp('(^|\\s)' + id + '\\s').test(x)); if (r) return { src: 'CheckWX', id, raw: r.replace(/^TAF\s+/, '').trim() }; } } } catch (e) { /* AWC next */ }
  try {
    const j = await getJSON('https://aviationweather.gov/api/data/taf?ids=' + ids.join(',') + '&format=json', 8000);
    if (Array.isArray(j)) { for (const id of ids) { const o = j.find(x => x.icaoId === id); if (o && o.rawTAF) return { src: 'NOAA AWC', id, raw: o.rawTAF, name: o.name }; } }
  } catch (e) { /* AWC is blocked in browsers */ }
  return { src: null, id: null };
}


/* ---------- Meteoblue (optional; the API key stays in this browser) ---------- */
const MB_PACKAGES = 'basic-1h_clouds-1h_wind-1h_air-1h_multimodel-1h';
const MB_MODELS = [ // Meteoblue multimodel members shown in the comparison, fixed colour slots
  { id: 'NEMSGLOBAL', name: 'NEMS (meteoblue)', c: ['#257de0', '#338ced'] },
  { id: 'HRRR', name: 'HRRR', c: ['#f47230', '#e76624'] },
  { id: 'GFS05', name: 'GFS 0.5°', c: ['#00b894', '#00a888'] },
  { id: 'IFSHRES', name: 'ECMWF IFS HRES', c: ['#f2a600', '#d28e05'] },
  { id: 'ICON', name: 'DWD ICON', c: ['#ee7fac', '#e24d8b'] },
  { id: 'GEM15', name: 'GEM 15 km', c: ['#008a17', '#0aac23'] },
  { id: 'AIFS025', name: 'ECMWF AIFS', c: ['#6a4ce2', '#9887ef'] },
  { id: 'NBM', name: 'NBM', c: ['#ec4647', '#eb6263'] }
];
const MB_COL = ['#0b1d3a', '#eef3fa'];
const MB_EXTRA = ['mb_thunder', 'mb_ccbp', 'mb_cctp', 'mb_updraft', 'mb_helicity', 'mb_kindex', 'mb_fog'];
function mbURL(loc) {
  const q = new URLSearchParams({ apikey: S.mbKey, lat: loc.lat.toFixed(4), lon: loc.lon.toFixed(4), format: 'json', temperature: 'C' });
  if (ok(loc.elevFt)) q.set('asl', String(Math.round(loc.elevFt * 0.3048)));
  return 'https://my.meteoblue.com/packages/' + MB_PACKAGES + '?' + q.toString();
}
// Meteoblue is billed per call, so each location is fetched at most every 4 hours, and only while the page is visible.
const MB_TTL = 4 * 3600 * 1000;
const mbKeyFor = loc => 'jw.mb.' + loc.lat.toFixed(3) + ',' + loc.lon.toFixed(3);
const mbCacheTs = loc => { const c = store.get(mbKeyFor(loc), null); return c && c.ts ? c.ts : 0; };
async function loadMB(loc, force) {
  const ck = mbKeyFor(loc), c = store.get(ck, null), have = c && c.ts && c.data && c.data.data_1h;
  if (have && !force && Date.now() - c.ts < MB_TTL) { c.data._cached = c.ts; return c.data; }
  if (document.hidden && !force) { if (have) { c.data._cached = c.ts; return c.data; } throw new Error('waiting until the page is visible'); }
  const j = await getJSON(mbURL(loc), 25000);
  if (!j || !j.data_1h || !Array.isArray(j.data_1h.time)) throw new Error((j && (j.error_message || j.message)) || 'unexpected response from Meteoblue');
  try { // keep the 4 most recent locations, drop older copies
    const ks = []; for (let k = 0; k < localStorage.length; k++) { const key = localStorage.key(k); if (key && key.startsWith('jw.mb.') && key !== ck) ks.push([key, (store.get(key, {}) || {}).ts || 0]); }
    ks.sort((a, b) => b[1] - a[1]).slice(3).forEach(([key]) => localStorage.removeItem(key));
  } catch (e) { /* storage unavailable */ }
  store.set(ck, { ts: Date.now(), data: j });
  return j;
}
const mbUnix = (s, off) => { const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(String(s)); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) / 1000 - off * 3600 : NaN; };
const mbTempC = u => (u && /F/i.test(u.temperature || '')) ? v => (v - 32) * 5 / 9 : v => v;
const mbKn = u => { const w = String((u && u.windspeed) || 'ms-1').toLowerCase(); if (w.startsWith('kn')) return v => v; if (w.startsWith('kmh') || w.startsWith('km')) return v => v / 1.852; if (w.startsWith('mph')) return v => v / 1.150779; return v => v / 0.514444; };
// Every hourly Meteoblue field the app reads; mbCheck reports which ones a response is missing
const MB_FIELDS = ['temperature', 'relativehumidity', 'felttemperature', 'precipitation', 'precipitation_probability', 'snowfraction', 'convective_precipitation',
  'sealevelpressure', 'surfaceairpressure', 'totalcloudcover', 'lowclouds', 'midclouds', 'highclouds', 'visibility', 'windspeed', 'winddirection', 'gust',
  'cape', 'liftedindex', 'convectiveinhibition', 'freezinglevelheight', 'boundarylayerheight', 'isdaylight', 'thunderstorm_probability', 'fog_probability',
  'convectiveupdraftvelocity', 'helicity', 'k_index', 'convectivecloudbase_pressure', 'convectivecloudtop_pressure'];
function mbCheck(mb) {
  const d = mb && mb.data_1h; if (!d || !Array.isArray(d.time)) return null;
  const missing = MB_FIELDS.filter(f => !Array.isArray(d[f]) || !d[f].some(v => v != null));
  const mm = mb.multimodel && mb.multimodel.data_1h, models = (mb.metadata && mb.metadata.models) || [];
  const mmMissing = mm ? ['temperature', 'windspeed', 'cloudcover', 'precipitation'].filter(f => !Array.isArray(mm[f])) : null;
  return { have: MB_FIELDS.length - missing.length, of: MB_FIELDS.length, missing, hours: d.time.length, units: mb.units || {}, models, mmMissing,
    notShown: models.filter(m => !MB_MODELS.some(x => x.id === m)) };
}
// Overwrite Open-Meteo surface fields with Meteoblue (mLM) values where the hours overlap
function mergeMB(om, mb) {
  const h = om.hourly; if (!h || !Array.isArray(h.time) || !mb || !mb.data_1h) return null;
  const off = mb.metadata && ok(mb.metadata.utc_timeoffset) ? mb.metadata.utc_timeoffset : 0;
  const d = mb.data_1h, N = h.time.length, tc = mbTempC(mb.units), kn = mbKn(mb.units);
  const idx = new Map(); d.time.forEach((s, k) => idx.set(mbUnix(s, off), k));
  const get = (key, k, f) => { const a = d[key]; if (!Array.isArray(a)) return null; const v = a[k]; return v == null || !ok(+v) ? null : (f ? f(+v) : +v); };
  const ensure = f => { if (!Array.isArray(h[f])) h[f] = new Array(N).fill(null); };
  SURF.concat(MB_EXTRA).forEach(ensure);
  let n = 0, last = NaN;
  for (let i = 0; i < N; i++) {
    const k = idx.get(h.time[i]); if (k == null) continue;
    const t = get('temperature', k, tc), rh = get('relativehumidity', k), pr = get('precipitation', k), sf = get('snowfraction', k);
    const set = (f, v) => { if (v != null && ok(v)) h[f][i] = v; };
    set('temperature_2m', t); set('relative_humidity_2m', rh);
    if (t != null && rh != null) set('dew_point_2m', TH.tdFromRh(t, rh));
    set('apparent_temperature', get('felttemperature', k, tc));
    set('precipitation', pr); set('precipitation_probability', get('precipitation_probability', k));
    if (pr != null) { set('snowfall', sf != null ? pr * sf : 0); set('rain', sf != null ? pr * (1 - sf) : pr); }
    set('showers', get('convective_precipitation', k));
    set('pressure_msl', get('sealevelpressure', k)); set('surface_pressure', get('surfaceairpressure', k));
    set('cloud_cover', get('totalcloudcover', k)); set('cloud_cover_low', get('lowclouds', k)); set('cloud_cover_mid', get('midclouds', k)); set('cloud_cover_high', get('highclouds', k));
    set('visibility', get('visibility', k));
    set('wind_speed_10m', get('windspeed', k, kn)); set('wind_direction_10m', get('winddirection', k)); set('wind_gusts_10m', get('gust', k, kn));
    set('cape', get('cape', k)); set('lifted_index', get('liftedindex', k)); set('convective_inhibition', get('convectiveinhibition', k));
    set('freezing_level_height', get('freezinglevelheight', k)); set('boundary_layer_height', get('boundarylayerheight', k));
    set('is_day', get('isdaylight', k));
    const tp = get('thunderstorm_probability', k), fog = get('fog_probability', k), cc = get('totalcloudcover', k);
    set('mb_thunder', tp); set('mb_fog', fog); set('mb_updraft', get('convectiveupdraftvelocity', k)); set('mb_helicity', get('helicity', k)); set('mb_kindex', get('k_index', k));
    const cb = get('convectivecloudbase_pressure', k), ct = get('convectivecloudtop_pressure', k); set('mb_ccbp', cb > 0 ? cb : null); set('mb_cctp', ct > 0 ? ct : null);
    // weather code from Meteoblue's own fields (WMO-style codes used by the app)
    let wc = cc == null ? null : cc < 15 ? 0 : cc < 85 ? 2 : 3;
    if (fog != null && fog >= 50) wc = 45;
    if (pr != null && pr >= 0.1) wc = (sf != null && sf >= 0.5) ? 73 : ((get('convective_precipitation', k) || 0) > pr / 2 ? 80 : 61);
    if (tp != null && tp >= 50) wc = 95;
    set('weather_code', wc);
    n++; last = h.time[i];
  }
  if (!n) return { n: 0 };
  om.current = {}; // the now cards then read the merged hourly values
  // daily cards from the merged hours, for days Meteoblue covers
  const dd = om.daily; if (dd && Array.isArray(dd.time)) {
    dd.time.forEach((t0, k) => {
      let cnt = 0, tmx = -Infinity, tmn = Infinity, gmx = -Infinity, wmx = -Infinity, ps = 0, pp = -Infinity, wcx = -Infinity;
      for (let i = 0; i < N; i++) { const t = h.time[i]; if (t < t0 || t >= t0 + 86400 || idx.get(t) == null) continue; cnt++; const v = (f) => h[f][i]; if (ok(v('temperature_2m'))) { tmx = Math.max(tmx, v('temperature_2m')); tmn = Math.min(tmn, v('temperature_2m')); } if (ok(v('wind_gusts_10m'))) gmx = Math.max(gmx, v('wind_gusts_10m')); if (ok(v('wind_speed_10m'))) wmx = Math.max(wmx, v('wind_speed_10m')); if (ok(v('precipitation'))) ps += v('precipitation'); if (ok(v('precipitation_probability'))) pp = Math.max(pp, v('precipitation_probability')); if (ok(v('weather_code'))) wcx = Math.max(wcx, v('weather_code')); }
      if (cnt < 20) return;
      const put = (f, v) => { if (Array.isArray(dd[f]) && isFinite(v)) dd[f][k] = v; };
      put('temperature_2m_max', tmx); put('temperature_2m_min', tmn); put('wind_gusts_10m_max', gmx); put('wind_speed_10m_max', wmx); put('precipitation_sum', ps); put('precipitation_probability_max', pp); put('weather_code', wcx);
    });
  }
  const runs = (mb.metadata && mb.metadata.modelrun_updatetime_utc) || '';
  return { n, last, updated: runs, cached: mb._cached || 0 };
}
function mbMulti(mb) {
  const mm = mb && mb.multimodel && mb.multimodel.data_1h; if (!mm || !Array.isArray(mm.time)) return null;
  const off = mb.metadata && ok(mb.metadata.utc_timeoffset) ? mb.metadata.utc_timeoffset : 0, tc = mbTempC(mb.units), kn = mbKn(mb.units);
  const names = (mb.metadata && mb.metadata.models) || [];
  const col = (key, k, f) => { const a = mm[key] && mm[key][k]; return Array.isArray(a) ? a.map(v => v == null ? NaN : (f ? f(+v) : +v)) : new Array(mm.time.length).fill(NaN); };
  return { t: mm.time.map(s => mbUnix(s, off)), models: names.map((code, k) => ({ code, temp: col('temperature', k, tc), wind: col('windspeed', k, kn), cloud: col('cloudcover', k), precip: col('precipitation', k) })) };
}
function mbMainSeries(times) { // Meteoblue mLM forecast as one comparison line
  const mb = st.mb, d = mb.data_1h, off = mb.metadata && ok(mb.metadata.utc_timeoffset) ? mb.metadata.utc_timeoffset : 0, tc = mbTempC(mb.units), kn = mbKn(mb.units);
  const idx = new Map(); d.time.forEach((s, k) => idx.set(mbUnix(s, off), k));
  const pick = (key, f) => times.map(t => { const k = idx.get(t); const v = k == null || !Array.isArray(d[key]) ? null : d[key][k]; return v == null ? NaN : (f ? f(+v) : +v); });
  return { id: 'mb', name: 'Meteoblue mLM', col: MB_COL, temp: pick('temperature', tc), wind: pick('windspeed', kn), gust: pick('gust', kn), cloud: pick('totalcloudcover'), precip: pick('precipitation'), prob: pick('precipitation_probability'), exit: times.map(() => NaN) };
}

/* ---------- METAR / TAF text parsing ---------- */
function parseGroup(tk) {
  const r = { clouds: [], wx: [] };
  for (let k = 0; k < tk.length; k++) {
    let t = tk[k]; let m;
    if ((m = /^(VRB|\d{3})(\d{2,3})(?:G(\d{2,3}))?(KT|MPS)$/.exec(t))) { const f = m[4] === 'MPS' ? 1.94384 : 1; r.wd = m[1] === 'VRB' ? NaN : +m[1]; r.vrb = m[1] === 'VRB'; r.ws = +m[2] * f; r.wg = m[3] ? +m[3] * f : NaN; continue; }
    if (/^\d{3}V\d{3}$/.test(t)) { r.varies = t; continue; }
    if (/^\d$/.test(t) && /^\d\/\dSM$/.test(tk[k + 1] || '')) { const fr = tk[k + 1].replace('SM', '').split('/'); r.vis = +t + fr[0] / fr[1]; k++; continue; }
    if ((m = /^([PM])?(\d+)?(?:\/(\d+))?SM$/.exec(t))) { let v = m[3] ? (+m[2]) / (+m[3]) : +m[2]; if (m[1] === 'P') v = Math.max(v, 6.01); r.vis = v; continue; }
    if (/^\d{4}$/.test(t) && r.vis == null && r.ws != null) { r.vis = +t >= 9999 ? 10 : +t / 1609.344; continue; }
    if (t === 'CAVOK') { r.vis = 10; continue; }
    if ((m = /^(FEW|SCT|BKN|OVC|VV)(\d{3})(CB|TCU)?$/.exec(t))) { r.clouds.push({ cover: m[1], base: +m[2] * 100, type: m[3] || '' }); continue; }
    if (/^(SKC|CLR|NSC|NCD)$/.test(t)) { r.clear = true; continue; }
    if ((m = /^(M?\d{2})\/(M?\d{2})?$/.exec(t))) { r.t = +m[1].replace('M', '-'); r.td = m[2] ? +m[2].replace('M', '-') : NaN; continue; }
    if ((m = /^A(\d{4})$/.exec(t))) { r.altIn = +m[1] / 100; continue; }
    if ((m = /^Q(\d{4})$/.exec(t))) { r.altIn = +m[1] * 0.02953; continue; }
    if (/^(\+|-|VC)?(MI|PR|BC|DR|BL|SH|TS|FZ)?(DZ|RA|SN|SG|IC|PL|GR|GS|UP|BR|FG|FU|VA|DU|SA|HZ|PY|PO|SQ|FC|SS|DS)+$/.test(t) || /^(VC)?TS$/.test(t)) { r.wx.push(t); continue; }
    if (/^WS\d{3}\/\d{5}KT$/.test(t)) { r.wshear = t; continue; }
  }
  const cl = r.clouds.filter(c => c.cover === 'BKN' || c.cover === 'OVC' || c.cover === 'VV');
  r.ceil = cl.length ? Math.min(...cl.map(c => c.base)) : Infinity;
  r.cat = flightCat(r.ceil, r.vis);
  return r;
}
function flightCat(ceil, vis) {
  const c = ok(ceil) ? ceil : Infinity, v = ok(vis) ? vis : 10;
  if (c < 500 || v < 1) return 'LIFR';
  if (c < 1000 || v < 3) return 'IFR';
  if (c <= 3000 || v <= 5) return 'MVFR';
  return 'VFR';
}
const CAT_COLOR = { VFR: 'var(--good)', MVFR: 'var(--accent)', IFR: 'var(--bad)', LIFR: 'var(--lifr)' };
function utcFromDDHH(d, h, mi = 0) {
  const now = new Date(); let t = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), d, h, mi);
  const diff = t - now.getTime();
  if (diff > 15 * 864e5) t = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, d, h, mi);
  else if (diff < -15 * 864e5) t = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, d, h, mi);
  return t / 1000;
}
function parseMetar(raw) {
  let tk = raw.replace(/=\s*$/, '').trim().split(/\s+/);
  const ri = tk.indexOf('RMK'); const rmk = ri >= 0 ? tk.slice(ri + 1).join(' ') : ''; if (ri >= 0) tk = tk.slice(0, ri);
  let k = 0; if (tk[k] === 'METAR' || tk[k] === 'SPECI') k++;
  const id = tk[k++]; let time = NaN; const m = /^(\d{2})(\d{2})(\d{2})Z$/.exec(tk[k] || '');
  if (m) { time = utcFromDDHH(+m[1], +m[2], +m[3]); k++; }
  const auto = tk[k] === 'AUTO'; if (auto) k++;
  return Object.assign(parseGroup(tk.slice(k)), { id, time, auto, rmk, raw });
}
function parseTaf(raw) {
  const tk = raw.replace(/=/g, ' ').replace(/\s+/g, ' ').trim().split(' ');
  let k = 0; if (tk[k] === 'TAF') k++; while (tk[k] === 'AMD' || tk[k] === 'COR') k++;
  const id = tk[k++]; let m;
  if (/^\d{6}Z$/.test(tk[k] || '')) k++;
  let vFrom = NaN, vTo = NaN;
  if ((m = /^(\d{2})(\d{2})\/(\d{2})(\d{2})$/.exec(tk[k] || ''))) { vFrom = utcFromDDHH(+m[1], +m[2]); vTo = utcFromDDHH(+m[3], +m[4]); k++; }
  const groups = []; let cur = { type: 'BASE', from: vFrom, to: vTo, tk: [] }; groups.push(cur);
  for (; k < tk.length; k++) {
    const t = tk[k];
    if ((m = /^FM(\d{2})(\d{2})(\d{2})$/.exec(t))) { const f = utcFromDDHH(+m[1], +m[2], +m[3]); groups.filter(g => g.type === 'BASE').slice(-1)[0].to = f; cur = { type: 'FM', from: f, to: vTo, tk: [] }; groups.push(cur); continue; }
    if (t === 'TEMPO' || t === 'BECMG' || /^PROB\d{2}$/.test(t)) {
      let type = t; if (/^PROB/.test(t) && tk[k + 1] === 'TEMPO') { type = t + ' TEMPO'; k++; }
      const p = /^(\d{2})(\d{2})\/(\d{2})(\d{2})$/.exec(tk[k + 1] || ''); let f = NaN, to = NaN; if (p) { f = utcFromDDHH(+p[1], +p[2]); to = utcFromDDHH(+p[3], +p[4]); k++; }
      cur = { type, from: f, to, tk: [] }; groups.push(cur); continue;
    }
    cur.tk.push(t);
  }
  groups.forEach(g => Object.assign(g, parseGroup(g.tk)));
  // carry forward missing base fields so each base period reads complete
  let prev = null; groups.forEach(g => { if (g.type === 'BASE' || g.type === 'FM') { if (prev) { if (g.vis == null) g.vis = prev.vis; if (!g.clouds.length && !g.clear) { g.clouds = prev.clouds; g.ceil = prev.ceil; } g.cat = flightCat(g.ceil, g.vis); } prev = g; } });
  return { id, from: vFrom, to: vTo, groups, raw };
}

/* ---------- forecast processing ---------- */
function build(om, loc, hours) {
  let h = om.hourly || {};
  { // hour ranges: the last PAST_H hours, then the next `hours` hours. Day ranges: from the current hour on, no history.
    const tt = h.time || [], now = Date.now() / 1000; let a = 0; for (let i = 0; i < tt.length; i++) if (tt[i] <= now) a = i;
    // day ranges keep whole days: the forecast starts at local midnight today, so take N x 24 h from the start
    const span = hours || parseInt(S.range, 10) * 24, a0 = hours ? Math.max(0, a - PAST_H) : 0, b = Math.min(tt.length, hours ? a + span : span);
    const h2 = {}; for (const k in h) h2[k] = Array.isArray(h[k]) ? h[k].slice(a0, b) : h[k]; h = h2;
  }
  const N = (h.time || []).length;
  const elev = loc.elevFt * 0.3048;
  const A = k => { const a = h[k]; const o = new Float64Array(N); for (let i = 0; i < N; i++) { const v = a ? a[i] : null; o[i] = v == null ? NaN : v; } return o; };
  const s = {}; SURF.forEach(k => { s[k] = A(k); });
  const mbx = {}; MB_EXTRA.forEach(k => { if (Array.isArray(h[k])) mbx[k.slice(3)] = A(k); });
  const lv = LEVELS.filter(l => Array.isArray(h['temperature_' + l + 'hPa']) && h['temperature_' + l + 'hPa'].some(v => v != null));
  const L = lv.map(l => ({ l, t: A('temperature_' + l + 'hPa'), rh: A('relative_humidity_' + l + 'hPa'), cc: A('cloud_cover_' + l + 'hPa'), ws: A('wind_speed_' + l + 'hPa'), wd: A('wind_direction_' + l + 'hPa'), z: A('geopotential_height_' + l + 'hPa') }));
  const prof = new Array(N); let upper = 0;
  for (let i = 0; i < N; i++) {
    const pts = [];
    const [u0, v0] = uvTo(s.wind_speed_10m[i], s.wind_direction_10m[i]);
    let td0 = s.dew_point_2m[i]; if (!ok(td0) && ok(s.relative_humidity_2m[i])) td0 = TH.tdFromRh(s.temperature_2m[i], s.relative_humidity_2m[i]);
    const sfc = { p: s.surface_pressure[i], z: elev, t: s.temperature_2m[i], td: td0, rh: s.relative_humidity_2m[i], cc: ok(s.visibility[i]) && s.visibility[i] < 1000 ? 100 : 0, u: u0, v: v0, ws: s.wind_speed_10m[i], wd: s.wind_direction_10m[i], sfc: true };
    if (ok(sfc.t)) pts.push(sfc);
    for (const q of L) {
      const z = q.z[i], t = q.t[i]; if (!ok(z) || !ok(t)) continue;
      if (z <= elev + 20) continue; if (ok(sfc.p) && q.l >= sfc.p - 2) continue;
      const rh = q.rh[i]; const [u, v] = uvTo(q.ws[i], q.wd[i]);
      let cc = q.cc[i]; if (!ok(cc)) cc = estCC(rh, q.l);
      pts.push({ p: q.l, z, t, rh, td: ok(rh) ? TH.tdFromRh(t, rh) : NaN, cc, u, v, ws: q.ws[i], wd: q.wd[i] });
    }
    pts.sort((a, b) => a.z - b.z);
    if (pts.length >= 4) upper++;
    prof[i] = pts;
  }
  const D = { N, t: h.time || [], tz: mkTZ(om.timezone || 'UTC'), tzName: om.timezone || 'UTC', elev, loc, s, prof, levels: lv, mbx: Object.keys(mbx).length ? mbx : null, hasUpper: upper > N * 0.3, om };
  D.hasLevels = lv.length > 0;
  // local time helpers
  D.lh = new Int8Array(N); D.dayStart = []; let lastDay = null;
  for (let i = 0; i < N; i++) { const o = D.tz.parts(D.t[i]); D.lh[i] = o.H; const key = o.month + o.day; if (key !== lastDay) { D.dayStart.push(i); lastDay = key; } }
  // daily
  const dd = om.daily || {};
  D.days = (dd.time || []).map((t, k) => ({ t, k, wc: dd.weather_code && dd.weather_code[k], tmax: dd.temperature_2m_max && dd.temperature_2m_max[k], tmin: dd.temperature_2m_min && dd.temperature_2m_min[k], psum: dd.precipitation_sum && dd.precipitation_sum[k], pmax: dd.precipitation_probability_max && dd.precipitation_probability_max[k], wmax: dd.wind_speed_10m_max && dd.wind_speed_10m_max[k], gmax: dd.wind_gusts_10m_max && dd.wind_gusts_10m_max[k], rise: dd.sunrise && dd.sunrise[k], set: dd.sunset && dd.sunset[k] }));
  const startOf = new Map(); D.dayStart.forEach((i, n) => { const o = D.tz.parts(D.t[i]); startOf.set(o.month + o.day, n); });
  D.days = D.days.map(d => { const o = D.tz.parts(d.t + 43200); const n = startOf.get(o.month + o.day); if (n == null) return null; d.i0 = D.dayStart[n]; d.i1 = D.dayStart[n + 1] != null ? D.dayStart[n + 1] : N; return d; }).filter(Boolean);
  derive(D);
  buildGrid(D);
  return D;
}
function derive(D) {
  const { s, N, elev } = D; D.der = new Array(N);
  const scanTop = Math.max(S.exitFt + 3000, 8000) * 0.3048;
  for (let i = 0; i < N; i++) {
    const P = D.prof[i]; const d = {};
    const t2 = s.temperature_2m[i], td2 = ok(s.dew_point_2m[i]) ? s.dew_point_2m[i] : (P[0] && P[0].td);
    d.lcl = ok(t2) && ok(td2) ? Math.max(0, 125 * (t2 - td2)) : NaN;
    d.base = NaN; d.ceil = NaN;
    if (P.length >= 3) {
      for (let z = 30; z <= scanTop; z += 50) { const q = at(P, elev + z); if (!q) break; if (!ok(d.base) && q.cc >= 35) d.base = z; if (q.cc >= 62) { d.ceil = z; break; } }
    }
    const fl = s.freezing_level_height[i];
    if (ok(fl)) d.fz = Math.max(0, fl - elev);
    else if (P.length >= 3) { d.fz = NaN; for (let j = 1; j < P.length; j++) { if (P[j - 1].t >= 0 && P[j].t < 0) { d.fz = P[j - 1].z + (P[j].z - P[j - 1].z) * (P[j - 1].t / (P[j - 1].t - P[j].t)) - elev; break; } } if (!ok(d.fz) && P[0] && P[0].t < 0) d.fz = 0; }
    const ps = s.surface_pressure[i];
    if (ok(ps) && ok(t2) && ok(td2)) { d.pa = TH.pressAltFt(ps); d.da = TH.densAltFt(ps, t2, td2); d.rho = TH.airDensity(ps, t2, td2); d.alt = TH.altimeter(ps, elev); }
    d.drift = drift(P, elev);
    d.canopy = layerMean(P, elev, 0, S.deployFt);
    D.der[i] = d;
  }
  for (let i = 0; i < N; i++) D.der[i].rate = rate(D, i);
}
function layerMean(P, elev, botFt, topFt) {
  if (!P || P.length < 2) return null; let su = 0, sv = 0, n = 0;
  for (let ft = botFt; ft <= topFt; ft += 250) { const q = at(P, elev + Math.max(ft, 10) * 0.3048); if (!q || !ok(q.u)) continue; su += q.u; sv += q.v; n++; }
  if (!n) return null; const u = su / n, v = sv / n; return { kn: Math.hypot(u, v), from: fromUV(u, v) };
}
function drift(P, elev) {
  if (!P || P.length < 3) return null;
  const top = S.exitFt, bot = S.deployFt; if (top <= bot) return null;
  const vT = S.fallMph * 1.46667; let sx = 0, sy = 0, tt = 0, su = 0, sv = 0, n = 0;
  for (let ft = top; ft > bot; ft -= 100) {
    const q = at(P, elev + (ft - 50) * 0.3048); if (!q || !ok(q.u)) return null;
    const v = (top - ft) < 1000 ? Math.max(60, vT * 0.6) : vT; // slower during the first ~10 s
    const dt = 100 / v; sx += q.u * dt; sy += q.v * dt; tt += dt; su += q.u; sv += q.v; n++;
  }
  const dx = sx / 3600 * 1852, dy = sy / 3600 * 1852; // metres east / north
  const mu = su / n, mv = sv / n;
  return { distM: Math.hypot(dx, dy), brgTo: (Math.atan2(dx, dy) / deg + 360) % 360, time: tt, avgKn: Math.hypot(mu, mv), avgFrom: fromUV(mu, mv) };
}
function rate(D, i) {
  const s = D.s, d = D.der[i]; const why = []; let lvl = 0;
  const bump = (n, msg) => { lvl = Math.max(lvl, n); why.push([n, msg]); };
  const w = s.wind_speed_10m[i], g = s.wind_gusts_10m[i];
  if (ok(w) && w > S.limitKt) bump(2, 'Wind ' + fW(w) + ' over limit'); else if (ok(w) && w > S.cautionKt) bump(1, 'Wind ' + fW(w));
  if (ok(g) && g > S.limitKt) bump(2, 'Gusts ' + fW(g) + ' over limit'); else if (ok(g) && g > S.cautionKt + 3) bump(1, 'Gusts ' + fW(g));
  const pr = s.precipitation[i]; if (ok(pr) && pr >= 0.5) bump(2, 'Precipitation ' + fPr(pr) + '/h'); else if (ok(pr) && pr >= 0.1) bump(1, 'Light precipitation');
  const pp = s.precipitation_probability[i]; if (ok(pp) && pp >= 50) bump(1, 'Precip chance ' + Math.round(pp) + '%');
  const vis = s.visibility[i]; if (ok(vis) && vis < 4828) bump(2, 'Visibility ' + fVis(vis)); else if (ok(vis) && vis < 8047) bump(1, 'Visibility ' + fVis(vis));
  if (ok(d.ceil)) { const c = d.ceil * 3.28084; if (c < 2500) bump(2, 'Ceiling near ' + fAft(c)); else if (c < S.exitFt + 1000) bump(1, 'Ceiling near ' + fAft(c) + ', below full altitude'); }
  else if (!D.hasUpper) { const lo = s.cloud_cover_low[i]; if (ok(lo) && lo >= 75) bump(1, 'Low cloud ' + Math.round(lo) + '%'); }
  const wc = s.weather_code[i]; if (ok(wc) && wc >= 95) bump(2, 'Thunderstorms');
  const tp = D.mbx && D.mbx.thunder ? D.mbx.thunder[i] : NaN;
  if (ok(tp) && tp >= 40) bump(2, 'Thunderstorm chance ' + Math.round(tp) + '%'); else if (ok(tp) && tp >= 15) bump(1, 'Thunderstorm chance ' + Math.round(tp) + '%');
  if (s.is_day[i] === 0) return { lvl: 'night', why: [[0, 'Night']].concat(why) };
  return { lvl: ['good', 'warn', 'bad'][lvl], why };
}
const RATE = { good: { c: 'var(--good)', t: 'Jumpable' }, warn: { c: 'var(--warn)', t: 'Marginal' }, bad: { c: 'var(--bad)', t: 'Hold' }, night: { c: 'var(--faint)', t: 'Night' } };
function buildGrid(D) {
  const nR = 120, top = S.airTopFt * 0.3048, dz = top / nR, N = D.N;
  const G = { nR, dz, top, cc: new Float32Array(N * nR).fill(NaN), t: new Float32Array(N * nR).fill(NaN), ws: new Float32Array(N * nR).fill(NaN), u: new Float32Array(N * nR).fill(NaN), v: new Float32Array(N * nR).fill(NaN) };
  for (let i = 0; i < N; i++) {
    const P = D.prof[i]; if (!P || P.length < 3) continue;
    for (let r = 0; r < nR; r++) { const q = at(P, D.elev + (r + 0.5) * dz); if (!q) continue; const k = i * nR + r; G.cc[k] = q.cc; G.t[k] = q.t; G.ws[k] = q.ws; G.u[k] = q.u; G.v[k] = q.v; }
  }
  D.G = G;
}
function nowIndex(D) { const now = Date.now() / 1000; let best = 0, bd = Infinity; for (let i = 0; i < D.N; i++) { const dd = Math.abs(D.t[i] - now); if (dd < bd) { bd = dd; best = i; } } return best; }
function wxText(c) {
  if (!ok(c)) return '';
  if (c === 0) return 'Clear'; if (c <= 2) return 'Partly cloudy'; if (c === 3) return 'Overcast'; if (c === 45 || c === 48) return 'Fog';
  if (c >= 51 && c <= 57) return 'Drizzle'; if (c >= 61 && c <= 67) return 'Rain'; if (c >= 71 && c <= 77) return 'Snow'; if (c >= 80 && c <= 82) return 'Showers'; if (c === 85 || c === 86) return 'Snow showers'; if (c >= 95) return 'Thunderstorm'; return '';
}
