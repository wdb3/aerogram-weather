"""Offline render test: serves the app with mocked Open-Meteo / AWC / NWS responses."""
import json, math, sys, time, random, urllib.parse as up
from datetime import datetime, timezone, timedelta
from playwright.sync_api import sync_playwright

import os
HERE = os.path.dirname(os.path.abspath(__file__))
DEV = os.path.dirname(HERE)
APP = os.environ.get('APP', os.path.join(os.path.dirname(DEV), 'index.html'))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, 'out')
MODE = sys.argv[2] if len(sys.argv) > 2 else 'awc'
SCEN = [(MODE, {'width': 1280, 'height': 900}, 'light')] if MODE in ('nws', 'nwsdec') else ([('mb', {'width': 1440, 'height': 900}, 'light')] if MODE == 'mb' else None)
# a saved Meteoblue response (not committed); only the 'mb' mode needs it
MBP = os.environ.get('MB_SAMPLE', os.path.join(HERE, 'mb-sample.json'))
MBJSON = open(MBP).read() if os.path.exists(MBP) else '{}'
LEAF = os.path.join(DEV, 'node_modules/leaflet/dist/')
random.seed(4)
TZ_OFF = -7 * 3600
PNG = bytes.fromhex('89504e470d0a1a0a0000000d4948445200000001000000010806000000'
                    '1f15c4890000000d49444154789c6360f8cfc0000003010100c9fe92ef0000000049454e44ae426082')

def local_midnight():
    now = time.time()
    loc = now + TZ_OFF
    return int(loc // 86400 * 86400 - TZ_OFF)

def gen_forecast(q):
    days = int(q.get('forecast_days', ['7'])[0])
    models = q.get('models', ['gfs_seamless'])[0].split(',')
    hourly = q.get('hourly', [''])[0].split(',')
    daily = [d for d in q.get('daily', [''])[0].split(',') if d]
    current = [c for c in q.get('current', [''])[0].split(',') if c]
    elev = float(q.get('elevation', ['1317'])[0])
    t0 = local_midnight(); N = 24 * days
    times = [t0 + 3600 * i for i in range(N)]
    def surf(i, m):
        h = (i % 24); d = i / 24.0
        bias = {'gfs_seamless': 0, 'ncep_hrrr_conus': 1.5, 'gfs_global': -1, 'ecmwf_ifs025': 0.8, 'icon_seamless': -0.6}.get(m, 0.3)
        t = 1 + 5 * math.sin(2 * math.pi * (h - 9) / 24) + 2 * math.sin(d / 2.3) + bias
        storm = math.exp(-((i - 12) / 7.0) ** 2)
        td = t - 1.5 - 4 * (1 - storm)
        pr = max(0, 1.6 * storm * (0.6 + 0.4 * math.sin(i * 1.7))) if i < 30 else (0.4 if 100 < i < 106 else 0)
        ws = 6 + 4 * math.sin(2 * math.pi * (h - 14) / 24) + 9 * storm + bias
        g = ws + 4 + 6 * storm
        wd = (330 + 25 * math.sin(i / 9)) % 360
        isday = 1 if 8 <= h <= 16 else 0
        lo = min(100, 95 * storm + 20 + 15 * math.sin(i / 5)); mid = min(100, 70 * storm + 10); hi = 30 + 20 * math.sin(i / 11)
        msl = 1012 + 8 * (1 - math.exp(-i / 30)) + 2 * math.sin(i / 20)
        return dict(temperature_2m=t, dew_point_2m=td, relative_humidity_2m=min(100, 100 * math.exp(17.67 * td / (td + 243.5) - 17.67 * t / (t + 243.5))),
                    apparent_temperature=t - 0.3 * ws, precipitation=pr, precipitation_probability=min(100, 95 * storm + (40 if 98 < i < 108 else 3)),
                    rain=pr if t > 1 else 0, showers=0, snowfall=pr * 0.7 if t <= 1 else 0, weather_code=73 if pr > 0.2 and t <= 1 else (61 if pr > 0.2 else (3 if lo > 60 else 2)),
                    pressure_msl=msl, surface_pressure=msl * math.exp(-elev / 8400), cloud_cover=max(lo, mid, hi), cloud_cover_low=lo, cloud_cover_mid=mid, cloud_cover_high=hi,
                    visibility=6000 if pr > 0.3 else 24000, wind_speed_10m=ws, wind_direction_10m=wd, wind_gusts_10m=g, cape=10 + 40 * storm, lifted_index=6 - 2 * storm,
                    convective_inhibition=-5, freezing_level_height=elev + t * 150, boundary_layer_height=900 + 500 * isday, is_day=isday)
    def level(i, L, m):
        if m == 'ncep_nbm_conus': return None
        if m == 'ecmwf_ifs025' and L not in (1000, 925, 850, 700, 600, 500, 400, 300): return None
        h = i % 24; storm = math.exp(-((i - 12) / 8.0) ** 2)
        z = 44330.8 * (1 - (L / 1013.25) ** 0.190263)
        s = surf(i, m); t = s['temperature_2m'] - 6.5 * (z - elev) / 1000 + (2 if 1800 < z - elev < 2200 and h < 9 else 0)
        incloud = (1700 + elev) < z < (4500 + elev)
        rh = 96 * storm + 45 if incloud else 40 + 10 * math.sin(L)
        rh = min(100, rh); za = z - elev
        cc = min(100, max(0, 105 * math.exp(-((za - 2600) / 1100) ** 2) * (0.55 + 0.45 * math.sin(i / 9.0)) + 80 * math.exp(-((za - 6500) / 900) ** 2) * (0.5 + 0.5 * math.cos(i / 6.0))))
        ws = 8 + (z - elev) / 1000 * 5 + 6 * storm; wd = (335 + (z - elev) / 1000 * 4 + 10 * math.sin(i / 13)) % 360
        return dict(temperature=t, relative_humidity=rh, cloud_cover=cc, wind_speed=ws, wind_direction=wd, geopotential_height=z, dew_point=t - 2)
    out = {'latitude': float(q['latitude'][0]), 'longitude': float(q['longitude'][0]), 'elevation': elev, 'timezone': 'America/Denver', 'utc_offset_seconds': TZ_OFF, 'generationtime_ms': 5}
    H = {'time': times}
    for m in models:
        suf = '' if len(models) == 1 else '_' + m
        for v in hourly:
            arr = []
            for i in range(N):
                if m in ('ncep_hrrr_conus',) and i > 47: arr.append(None); continue
                if 'hPa' in v:
                    name, L = v.rsplit('_', 1); L = int(L[:-3]); r = level(i, L, m)
                    arr.append(None if r is None else round(r[name], 2))
                else:
                    sv = surf(i, m).get(v)
                    if v == 'precipitation_probability' and m in ('icon_seamless', 'gem_seamless'): sv = None
                    arr.append(None if sv is None else round(sv, 2))
            H[v + suf] = arr
    out['hourly'] = H
    if daily:
        D = {'time': [t0 + 86400 * k for k in range(days)]}
        for v in daily:
            arr = []
            for k in range(days):
                sl = [surf(i, models[0]) for i in range(24 * k, 24 * k + 24)]
                if v == 'sunrise': arr.append(t0 + 86400 * k + 7 * 3600 + 37 * 60)
                elif v == 'sunset': arr.append(t0 + 86400 * k + 17 * 3600 + 2 * 60)
                elif v == 'temperature_2m_max': arr.append(max(x['temperature_2m'] for x in sl))
                elif v == 'temperature_2m_min': arr.append(min(x['temperature_2m'] for x in sl))
                elif v == 'precipitation_sum': arr.append(sum(x['precipitation'] for x in sl))
                elif v == 'precipitation_probability_max': arr.append(max(x['precipitation_probability'] for x in sl))
                elif v == 'wind_speed_10m_max': arr.append(max(x['wind_speed_10m'] for x in sl))
                elif v == 'wind_gusts_10m_max': arr.append(max(x['wind_gusts_10m'] for x in sl))
                elif v == 'weather_code': arr.append(max(x['weather_code'] for x in sl))
            D[v] = arr
        out['daily'] = D
    if current:
        i = int((time.time() - t0) // 3600); s = surf(i, models[0])
        C = {'time': int(time.time() // 900 * 900), 'interval': 900}
        for v in current: C[v] = round(s.get(v, 0), 2)
        out['current'] = C
    return out

def metar_json():
    now = datetime.now(timezone.utc)
    out = []
    for k in range(6):
        t = now - timedelta(minutes=14 + 60 * k)
        raw = 'METAR KTVY %02d%02d%02dZ AUTO 33009KT 10SM UP FEW024 OVC034 01/01 A3003 RMK AO2' % (t.day, t.hour, 55)
        if k == 2: raw = 'METAR KTVY %02d%02d55Z AUTO 32012G19KT 2 1/2SM -SN BR BKN012 OVC020 M01/M02 A2998 RMK AO2' % (t.day, t.hour)
        out.append({'icaoId': 'KTVY', 'obsTime': int(t.timestamp()), 'rawOb': raw, 'lat': 40.6126, 'lon': -112.3508, 'name': 'Tooele/Bolinder Fld, UT, US'})
    return out

def taf_json():
    now = datetime.now(timezone.utc)
    d0 = now.replace(minute=0, second=0, microsecond=0)
    a = d0; b = d0 + timedelta(hours=30)
    f1 = d0 + timedelta(hours=4); f2 = d0 + timedelta(hours=12); t1 = d0 + timedelta(hours=1); t2 = d0 + timedelta(hours=5)
    raw = ('TAF KSLC %02d%02d20Z %02d%02d/%02d%02d 33012G20KT P6SM -SN BKN025 OVC040 '
           'TEMPO %02d%02d/%02d%02d 2SM -SN BR OVC012 '
           'FM%02d%02d00 32008KT P6SM SCT050 BKN080 '
           'FM%02d%02d00 VRB04KT P6SM FEW100') % (a.day, a.hour, a.day, a.hour, b.day, b.hour, t1.day, t1.hour, t2.day, t2.hour, f1.day, f1.hour, f2.day, f2.hour)
    return [{'icaoId': 'KSLC', 'rawTAF': raw, 'name': 'Salt Lake City Intl, UT, US'}]


FD = os.path.join(DEV, 'node_modules/@fontsource/')
FONTMAP = {
  ('Inter', 'normal', 400): 'inter/files/inter-latin-400-normal.woff2', ('Inter', 'normal', 500): 'inter/files/inter-latin-500-normal.woff2',
  ('Inter', 'normal', 600): 'inter/files/inter-latin-600-normal.woff2', ('Inter', 'normal', 700): 'inter/files/inter-latin-700-normal.woff2',
  ('Roboto Condensed', 'normal', 600): 'roboto-condensed/files/roboto-condensed-latin-600-normal.woff2', ('Roboto Condensed', 'normal', 700): 'roboto-condensed/files/roboto-condensed-latin-700-normal.woff2',
  ('Saira Condensed', 'normal', 600): 'saira-condensed/files/saira-condensed-latin-600-normal.woff2', ('Saira Condensed', 'normal', 700): 'saira-condensed/files/saira-condensed-latin-700-normal.woff2',
  ('Saira', 'italic', 800): 'saira/files/saira-latin-800-italic.woff2', ('Saira', 'italic', 900): 'saira/files/saira-latin-900-italic.woff2',
  ('Oswald', 'normal', 500): 'oswald/files/oswald-latin-500-normal.woff2', ('Oswald', 'normal', 600): 'oswald/files/oswald-latin-600-normal.woff2', ('Oswald', 'normal', 700): 'oswald/files/oswald-latin-700-normal.woff2',
  ('Poppins', 'normal', 400): 'poppins/files/poppins-latin-400-normal.woff2', ('Poppins', 'normal', 500): 'poppins/files/poppins-latin-500-normal.woff2',
  ('Poppins', 'normal', 600): 'poppins/files/poppins-latin-600-normal.woff2', ('Poppins', 'normal', 700): 'poppins/files/poppins-latin-700-normal.woff2',
}
def font_css():
    out = []
    for (fam, sty, w), f in FONTMAP.items():
        out.append("@font-face{font-family:'%s';font-style:%s;font-weight:%d;font-display:block;src:url(https://fonts.gstatic.com/local/%s) format('woff2')}" % (fam, sty, w, f.split('/')[-1]))
    return '\n'.join(out)
FILEOF = {f.split('/')[-1]: f for f in FONTMAP.values()}

def handle(route):
    url = route.request.url; u = up.urlparse(url); q = up.parse_qs(u.query)
    try:
        if url.startswith('https://fonts.googleapis.com/'):
            return route.fulfill(status=200, content_type='text/css', headers={'Access-Control-Allow-Origin': '*'}, body=font_css())
        if url.startswith('https://fonts.gstatic.com/local/'):
            return route.fulfill(status=200, content_type='font/woff2', headers={'Access-Control-Allow-Origin': '*'}, body=open(FD + FILEOF[url.rsplit('/', 1)[1]], 'rb').read())
        if 'geocoding-api.open-meteo.com' in url:
            return route.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'}, body=json.dumps({'results': [{'id': 1, 'name': 'Moab', 'latitude': 38.57, 'longitude': -109.55, 'elevation': 1227, 'admin1': 'Utah', 'country': 'United States'}]}))
        if 'photon.komoot.io' in url:   # address and place search: one generic town for any query
            f = {'type': 'Feature', 'geometry': {'type': 'Point', 'coordinates': [-109.5498, 38.5733]}, 'properties': {'osm_type': 'R', 'osm_id': 1, 'name': 'Moab', 'county': 'Grand County', 'state': 'Utah', 'country': 'United States', 'countrycode': 'US', 'osm_key': 'place', 'osm_value': 'city', 'type': 'city'}}
            return route.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'}, body=json.dumps({'type': 'FeatureCollection', 'features': [f]}))
        if 'overpass-api.de' in url:   # OpenStreetMap dropzones: none beyond the built-in presets
            return route.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'}, body=json.dumps({'elements': []}))
        if 'my.meteoblue.com' in url:
            print('MB REQUEST', url.split('?')[0], 'apikey=' in url, 'temperature=C' in url)
            return route.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'}, body=MBJSON)
        if url.startswith('https://api.open-meteo.com'):
            return route.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'}, body=json.dumps(gen_forecast(q)))
        if MODE in ('nws', 'nwsdec') and 'aviationweather.gov' in url:
            return route.abort()
        if MODE in ('nws', 'nwsdec') and 'api.weather.gov/stations/KTVY/observations' in url:
            if MODE == 'nwsdec':
                feats = [{'properties': {'rawMessage': '', 'timestamp': datetime.fromtimestamp(o['obsTime'], timezone.utc).isoformat(),
                    'windDirection': {'unitCode': 'wmoUnit:degree_(angle)', 'value': 330}, 'windSpeed': {'unitCode': 'wmoUnit:km_h-1', 'value': 18.5}, 'windGust': {'unitCode': 'wmoUnit:km_h-1', 'value': 33.3},
                    'visibility': {'unitCode': 'wmoUnit:m', 'value': 16090}, 'presentWeather': [{'rawString': '-SN'}],
                    'cloudLayers': [{'base': {'unitCode': 'wmoUnit:m', 'value': 730}, 'amount': 'FEW'}, {'base': {'unitCode': 'wmoUnit:m', 'value': 1040}, 'amount': 'BKN'}],
                    'temperature': {'unitCode': 'wmoUnit:degC', 'value': 1.1}, 'dewpoint': {'unitCode': 'wmoUnit:degC', 'value': -0.6}, 'barometricPressure': {'unitCode': 'wmoUnit:Pa', 'value': 101660}}} for o in metar_json()]
            else:
                feats = [{'properties': {'rawMessage': o['rawOb'], 'timestamp': datetime.fromtimestamp(o['obsTime'], timezone.utc).isoformat()}} for o in metar_json()]
            return route.fulfill(status=200, content_type='application/geo+json', headers={'Access-Control-Allow-Origin': '*'}, body=json.dumps({'features': feats}))
        if MODE in ('nws', 'nwsdec') and 'api.weather.gov/stations/KTVY' in url:
            return route.fulfill(status=200, content_type='application/geo+json', headers={'Access-Control-Allow-Origin': '*'}, body=json.dumps({'geometry': {'coordinates': [-112.35, 40.61]}, 'properties': {'name': 'Tooele', 'elevation': {'value': 1317}}}))
        if MODE in ('nws', 'nwsdec') and 'products/types/TAF/locations/TVY' in url:
            return route.fulfill(status=200, content_type='application/ld+json', headers={'Access-Control-Allow-Origin': '*'}, body=json.dumps({'@graph': []}))
        if MODE in ('nws', 'nwsdec') and 'products/types/TAF/locations/SLC' in url:
            return route.fulfill(status=200, content_type='application/ld+json', headers={'Access-Control-Allow-Origin': '*'}, body=json.dumps({'@graph': [{'@id': 'https://api.weather.gov/products/abc'}]}))
        if MODE in ('nws', 'nwsdec') and 'api.weather.gov/products/abc' in url:
            txt = '000\nFTUS45 KSLC 051720\nTAFSLC\n\n' + taf_json()[0]['rawTAF'].replace(' FM', '\n     FM') + '='
            return route.fulfill(status=200, content_type='application/ld+json', headers={'Access-Control-Allow-Origin': '*'}, body=json.dumps({'productText': txt}))
        if 'aviationweather.gov/api/data/metar' in url:
            return route.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'}, body=json.dumps(metar_json()))
        if 'aviationweather.gov/api/data/taf' in url:
            return route.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'}, body=json.dumps(taf_json()))
        if 'api.weather.gov' in url:
            return route.fulfill(status=404, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'}, body='{}')
        if 'leaflet.min.js' in url:
            return route.fulfill(status=200, content_type='application/javascript', body=open(LEAF + 'leaflet.js').read())
        if 'leaflet.min.css' in url:
            return route.fulfill(status=200, content_type='text/css', body=open(LEAF + 'leaflet.css').read())
        if 'arcgisonline' in url or 'tile.openstreetmap' in url:
            return route.fulfill(status=200, content_type='image/png', body=PNG)
        if url.startswith('file://'):
            return route.continue_()
        return route.abort()
    except Exception as e:
        print('ROUTE ERR', url[:120], e); return route.abort()

def run():
    import os; os.makedirs(OUT, exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=os.environ.get('CHROME') or None, args=['--no-sandbox'])
        for name, vp, scheme in SCEN or [('desktop', {'width': 1440, 'height': 900}, 'light'), ('mobile', {'width': 390, 'height': 844}, 'light'), ('dark', {'width': 1280, 'height': 900}, 'dark')]:
            ctx = b.new_context(viewport=vp, color_scheme=scheme, device_scale_factor=1)
            pg = ctx.new_page(); errs = []
            pg.on('console', lambda m, errs=errs: errs.append(m.type + ': ' + m.text) if m.type in ('error', 'warning') else None)
            pg.on('pageerror', lambda e, errs=errs: errs.append('PAGEERROR: ' + str(e)))
            pg.route('**/*', handle)
            if name == 'mb': pg.add_init_script("localStorage.setItem('jw.settings', JSON.stringify({mbKey:'TESTKEY'}))")
            pg.goto('file://' + APP); pg.wait_for_timeout(2500)
            pg.screenshot(path=f'{OUT}/{name}_full.png', full_page=True)
            if name == 'mb':
                pg.locator('#cmpPanel').screenshot(path=f'{OUT}/mb_cmp_om.png')
                pg.locator('#cmpSrcSeg button[data-v=mb]').click(); pg.wait_for_timeout(300)
                pg.locator('#cmpPanel').screenshot(path=f'{OUT}/mb_cmp_mb.png')
                pg.locator('#sumPanel').screenshot(path=f'{OUT}/mb_summary.png')
                pg.locator('#openSettings').click(); pg.wait_for_timeout(200)
                pg.locator('.sheet').screenshot(path=f'{OUT}/mb_settings.png')
            if name in ('nws', 'nwsdec'):
                pg.locator('#obsPanel').screenshot(path=f'{OUT}/{name}_obs.png')
                pg.locator('#tMetar').click(); pg.wait_for_timeout(250)
                pg.locator('#nowPanel').screenshot(path=f'{OUT}/{name}_now.png')
            if name in ('desktop', 'mobile', 'dark'):
                pg.locator('#mgPanel').screenshot(path=f'{OUT}/{name}_mg.png')
                pg.locator('#profPanel').screenshot(path=f'{OUT}/{name}_prof.png')
                pg.locator('#sumPanel').screenshot(path=f'{OUT}/{name}_sum.png')
                pg.locator('.two').screenshot(path=f'{OUT}/{name}_two.png')
                pg.locator('#cmpPanel').screenshot(path=f'{OUT}/{name}_cmp.png')
                if pg.locator('#gridPanel').count(): pg.locator('#gridPanel').screenshot(path=f'{OUT}/{name}_grid_closed.png')
                pg.screenshot(path=f'{OUT}/{name}_top.png')
                pg.locator('#obsPanel').screenshot(path=f'{OUT}/{name}_obs.png')
                pg.locator('#tMetar').click(); pg.wait_for_timeout(250)
                pg.locator('#nowPanel').screenshot(path=f'{OUT}/{name}_now_metar.png')
                pg.locator('#tMetar').click(); pg.wait_for_timeout(150)
                pg.mouse.wheel(0, 1400); pg.wait_for_timeout(500)
                pg.screenshot(path=f'{OUT}/{name}_scrolled.png')
                pg.mouse.wheel(0, -5000); pg.wait_for_timeout(400)
            if name == 'desktop':
                if pg.locator('#gridPanel').count():
                    pg.locator('#gridPanel .ph-tog').click(); pg.wait_for_timeout(200)
                    pg.locator('#gridPanel').screenshot(path=f'{OUT}/desktop_grid_open.png')
                pg.locator('#sumPanel .panel-h .sub').click(); pg.wait_for_timeout(200)
                pg.locator('#sumPanel').screenshot(path=f'{OUT}/desktop_sum_closed.png')
                pg.locator('#sumPanel .ph-tog').click(); pg.wait_for_timeout(200)
                pg.locator('#cmpChartSeg button[data-v=exit]').click(); pg.wait_for_timeout(200)
                pg.locator('#cmpPanel').screenshot(path=f'{OUT}/desktop_cmp_exit.png')
                cb = pg.locator('#cmpGrid canvas[data-j]').bounding_box(); pg.mouse.move(cb['x'] + cb['width'] * 0.4, cb['y'] + 100); pg.wait_for_timeout(150)
                pg.screenshot(path=f'{OUT}/desktop_cmp_hover.png', clip={'x': 0, 'y': cb['y'] - 120, 'width': 1440, 'height': 520})
                pg.mouse.move(5, 5)
                pg.locator('#mgLegend .lchip[data-s=pres]').click(); pg.locator('#mgLegend .lchip[data-s=dew]').click(); pg.wait_for_timeout(200)
                pg.locator('#mgPanel').screenshot(path=f'{OUT}/desktop_mg_toggled.png')
                pg.locator('#mgLegend .lchip[data-s=pres]').click(); pg.locator('#mgLegend .lchip[data-s=dew]').click(); pg.wait_for_timeout(200)
                box = pg.locator('#mg').bounding_box()
                pg.mouse.move(box['x'] + 300, box['y'] + 520); pg.wait_for_timeout(200)
                pg.screenshot(path=f'{OUT}/desktop_hover.png', clip={'x': 0, 'y': box['y'] - 10, 'width': 1440, 'height': 760})
                pg.mouse.click(box['x'] + 520, box['y'] + 330); pg.wait_for_timeout(300)
                pg.locator('#sndMode button[data-v=skewt]').click(); pg.wait_for_timeout(200)
                sb = pg.locator('#snd').bounding_box(); pg.mouse.move(sb['x'] + sb['width'] * 0.5, sb['y'] + sb['height'] * 0.4); pg.wait_for_timeout(150)
                pg.locator('#profPanel').screenshot(path=f'{OUT}/desktop_profile_skewt.png')
                pg.locator('#fillSeg button[data-v=temp]').click(); pg.wait_for_timeout(200)
                pg.locator('#mgPanel').screenshot(path=f'{OUT}/desktop_mg_temp.png')
                pg.locator('#fillSeg button[data-v=wind]').click(); pg.wait_for_timeout(200)
                pg.locator('#mgPanel').screenshot(path=f'{OUT}/desktop_mg_wind.png')
                pg.locator('#crit summary').click(); pg.wait_for_timeout(100)
                pg.locator('#crit').screenshot(path=f'{OUT}/desktop_crit.png')
                pg.locator('.rng-ticks span[data-k="0"]').click(); pg.wait_for_timeout(1500)
                pg.locator('#fillSeg button[data-v=temp]').click(); pg.wait_for_timeout(200)
                pg.locator('#mgPanel').screenshot(path=f'{OUT}/desktop_mg_12h.png')
                if pg.locator('#gridPanel').count(): pg.locator('#gridPanel').screenshot(path=f'{OUT}/desktop_grid_12h.png')
                pg.locator('.rng-ticks span[data-k="2"]').click(); pg.wait_for_timeout(1500)
                pg.locator('#mgPanel').screenshot(path=f'{OUT}/desktop_mg_48h.png')
                pg.locator('#profPanel').screenshot(path=f'{OUT}/desktop_prof_48h.png')
                pg.locator('.rng-ticks span[data-k="7"]').click(); pg.wait_for_timeout(1500)
                pg.locator('#openSettings').click(); pg.wait_for_timeout(200)
                pg.screenshot(path=f'{OUT}/desktop_settings.png')
                pg.select_option('[data-k="u.temp"]', 'C'); pg.wait_for_timeout(150)
                pg.select_option('[data-k="u.wind"]', 'kt'); pg.wait_for_timeout(150)
                pg.select_option('[data-k="u.alt"]', 'm'); pg.wait_for_timeout(300)
                pg.locator('#doneS').click(); pg.wait_for_timeout(300)
                pg.screenshot(path=f'{OUT}/desktop_metric.png', full_page=True)
                pg.select_option('#model', 'ncep_nbm_conus'); pg.wait_for_timeout(1500)
                pg.screenshot(path=f'{OUT}/desktop_nbm.png', full_page=False)
                pg.fill('#q', 'moab'); pg.wait_for_timeout(800)
                pg.screenshot(path=f'{OUT}/desktop_search.png', clip={'x': 0, 'y': 0, 'width': 1440, 'height': 500})
                pg.keyboard.press('ArrowDown'); pg.keyboard.press('Enter'); pg.wait_for_timeout(1500)
                pg.screenshot(path=f'{OUT}/desktop_geo.png', full_page=False)
            print(name, 'errors:', len(errs)); [print('  ', e[:300]) for e in errs[:20]]
            ctx.close()
        b.close()
run()
