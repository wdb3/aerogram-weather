# Aerogram Weather: developer notes

The live site is the single file `index.html` at the repo root. It is built from the parts in `dev/src`; edit those, never `index.html` directly.

## Source parts (concatenated in this order)

| File | Contents |
|---|---|
| `src/a_head.html` | head, all CSS, page markup, opening `<script>` |
| `src/b_core.js` | settings, units, presets, data loading (Open-Meteo, Meteoblue, NWS, CheckWX, AWC), METAR/TAF parsing, `APP_VERSION`, feature flags |
| `src/c_render1.js` | current conditions, daily timeline, Aerogram canvas (sky aloft and surface panels), hover overlay |
| `src/d_render2.js` | vertical profile (Stuve / Skew-T, winds aloft), hodograph, METAR and TAF panel, dropzone map and spot planner, model comparison, summary |
| `src/e_app.js` | settings sheet, controls, collapsible panels, refresh timers, startup |

Feature flags in `b_core.js`: `MAP_BETA` (spot planner, now on in live) and `GRID_BETA` (winds-by-hour table, preview only). `PAST_H` is the number of past hours shown in the 12, 24 and 48 h ranges.

## Build

```sh
sh dev/build.sh        # writes index.html (live) and dev/preview.html (GRID_BETA on, not committed)
```

Bump `APP_VERSION` in `b_core.js` by 0.01 for every pushed iteration.

## Offline test

Mocks Open-Meteo, NWS, AWC, Meteoblue, map tiles and Google Fonts, so no network is needed.

```sh
cd dev && npm i                     # Leaflet and the web fonts, served locally by the mock
pip install playwright && playwright install chromium
python3 dev/test/mock_test.py /tmp/out awc     # modes: awc, nws, nwsdec, mb
python3 -c "import sys; sys.path.insert(0,'dev/test'); from shot import go; print(go({'range':'7d'}, [('#mgPanel','/tmp/mg.png')]))"
```

- `awc`: METAR and TAF from the AWC mock (NWS returns 404, which shows as expected console errors)
- `nws`: NWS with raw text; `nwsdec`: NWS without raw text (lines rebuilt from decoded fields)
- `mb`: needs a saved Meteoblue response at `dev/test/mb-sample.json` (not committed)
- Set `CHROME=/path/to/chrome` to use an installed Chrome instead of Playwright's Chromium
- Add `?debug` to the page URL to expose `window.AW` (state, settings, drift helpers)

## API keys

Meteoblue and CheckWX keys are entered in the app's Settings and kept only in the browser's localStorage. Never put a key in this repo.

## Icons

`icon-32.png`, `icon-64.png`, `icon-192.png` and `apple-touch-icon.png` (repo root) are made from the logo mark in `src/a_head.html`. If the logo changes, run `python3 dev/tools/make_icons.py`.
