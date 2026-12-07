import sys, json
import os
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'mock_test.py')).read().rsplit('\nrun()', 1)[0]
exec(src)
from playwright.sync_api import sync_playwright
def go(settings, shots, w=1440, scheme='light'):
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=os.environ.get('CHROME') or None, args=['--no-sandbox'])
        ctx = b.new_context(viewport={'width': w, 'height': 900}, color_scheme=scheme, device_scale_factor=1); pg = ctx.new_page()
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.add_init_script("localStorage.setItem('jw.settings', JSON.stringify(%s))" % json.dumps(settings))
        pg.route('**/*', handle); pg.goto('file://' + APP); pg.wait_for_timeout(2600)
        pg.add_style_tag(content='.top,.stick{position:static!important}'); pg.wait_for_timeout(300)
        out = {}
        for sel, path in shots:
            if sel.startswith('js:'): out[path] = pg.evaluate(sel[3:]); continue
            pg.locator(sel).screenshot(path=path)
        b.close(); return errs, out
if __name__ == '__main__':
    pass
