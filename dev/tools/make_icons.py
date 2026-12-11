"""Builds the browser and home-screen icons from the logo mark embedded in dev/src/a_head.html.
Run from the repo root: python3 dev/tools/make_icons.py  (writes icon-32.png, icon-64.png,
icon-192.png and apple-touch-icon.png next to index.html)."""
import base64, io, os, re
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
src = open(os.path.join(ROOT, 'dev/src/a_head.html')).read()
b64 = re.search(r'class="mark mark-l" alt="" src="data:image/png;base64,([^"]+)"', src).group(1)
mark = Image.open(io.BytesIO(base64.b64decode(b64))).convert('RGBA')

def tile(size, radius, pad):
    """Mark centred on a white tile so it reads on light and dark browser bars."""
    S = size * 4                                   # draw large, then scale down for clean edges
    im = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    if radius is None: im.paste((255, 255, 255, 255), (0, 0, S, S))
    else: ImageDraw.Draw(im).rounded_rectangle((0, 0, S - 1, S - 1), radius=int(S * radius), fill=(255, 255, 255, 255))
    w = int(S * (1 - 2 * pad)); h = round(w * mark.height / mark.width)
    m = mark.resize((w, h), Image.LANCZOS)
    im.alpha_composite(m, ((S - w) // 2, (S - h) // 2))
    return im.resize((size, size), Image.LANCZOS)

for name, size, radius, pad in (('icon-32.png', 32, .2, .02), ('icon-64.png', 64, .2, .03),
                                ('icon-192.png', 192, .22, .10), ('apple-touch-icon.png', 180, None, .10)):
    tile(size, radius, pad).save(os.path.join(ROOT, name), optimize=True)
    print(name, os.path.getsize(os.path.join(ROOT, name)), 'bytes')
