"""Draws the small one-colour icons with the sticker brush and writes src/components/icons/drawn.ts.

Each stroke is a centre line on a 24 grid. The brush leans, thickens and lets go
the way it does in the hand-drawn set, and the result is one outline that takes
the colour of the text around it.   python tools/stickers/icons.py
"""
import re, sys, json, zlib
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
from skimage.measure import find_contours, approximate_polygon
Z = 44; PAD = 3; N = int((24 + 2 * PAD) * Z); BASE = 2.5

def pts(p):
    """'x y x y ...' : a start, then cubic triples."""
    P = np.array([float(v) for v in re.findall(r'-?\d*\.?\d+', p)]).reshape(-1, 2); out = []; c = P[0]; u = np.linspace(0, 1, 60)[:, None]
    for i in range(1, len(P) - 2, 3):
        a, b, d = P[i:i + 3]; out.append((1-u)**3*c + 3*(1-u)**2*u*a + 3*(1-u)*u*u*b + u**3*d); c = d
    return np.concatenate(out)
def line(*xy, bow=.35):
    """Straight-ish: a chain of points, each leg very slightly bowed."""
    P = np.array(xy, float).reshape(-1, 2); out = []
    for k, (a, b) in enumerate(zip(P, P[1:])):
        d = b - a; n = np.array([-d[1], d[0]]) / (np.hypot(*d) + 1e-6); u = np.linspace(0, 1, 40)[:, None]
        out.append(a + d * u + n * np.sin(u * np.pi) * bow * (1 if k % 2 else -1))
    return np.concatenate(out)
def ring(x, y, r, start=-70, turn=372, squash=.96, drift=.5):
    """A circle in one go, whose end passes its beginning."""
    t = np.radians(start + np.linspace(0, turn, 160)); k = r + drift * np.linspace(-.5, .5, 160)
    return np.stack([x + k * np.cos(t) * (2 - squash), y + k * np.sin(t) * squash], 1)

class Pen:
    def __init__(s, name): s.r = np.random.default_rng(zlib.crc32(name.encode())); s.ink = Image.new('1', (N, N)); s.d = ImageDraw.Draw(s.ink); s.tone = None
    def stroke(s, p, w=1., ends=(.72, .6), wob=.09):
        q = np.concatenate([[p[0]], p[1:][np.hypot(*np.diff(p, axis=0).T) > 1e-6]]); d = np.r_[0, np.cumsum(np.hypot(*np.diff(q, axis=0).T))]; L = max(d[-1], .01); n = max(int(L * 14), 6); x = np.linspace(0, L, n)
        X = np.interp(x, d, q[:, 0]); Y = np.interp(x, d, q[:, 1]); g = lambda k: (lambda v: v / (np.abs(v).max() + 1e-6))(nd.gaussian_filter1d(s.r.standard_normal(n), k, mode='nearest'))
        u = x / L; e = min(.4, 3.2 / L)
        pr = np.minimum(ends[0] + (1 - ends[0]) * np.clip(u / e, 0, 1) ** .7, ends[1] + (1 - ends[1]) * np.clip((1 - u) / e, 0, 1) ** .7)
        W = BASE * w * (pr + g(n / 7) * wob); X = X + g(n / 6) * .14; Y = Y + g(n / 6) * .14
        for a, b, z in zip(X, Y, W): s.d.ellipse([(a + PAD - z / 2) * Z, (b + PAD - z / 2) * Z, (a + PAD + z / 2) * Z, (b + PAD + z / 2) * Z], fill=1)
        return s
    def fill(s, *ps, ink=False):
        """Colour goes down loosely, a touch off the line."""
        off = 0 if ink else .25
        if ink: d = s.d
        else:
            s.tone = s.tone or Image.new('1', (N, N)); d = ImageDraw.Draw(s.tone)
        for p in ps: d.polygon([((x + PAD + off) * Z, (y + PAD + off) * Z) for x, y in p], fill=1)
        return s

def outline(im):
    a = nd.gaussian_filter(np.array(im).astype(float), Z * .16); out = []
    for c in find_contours(a, .5):
        c = c[:, ::-1] / Z - PAD
        if len(c) < 20: continue
        q = approximate_polygon(c, .06)[:-1] * 10
        if len(q) < 3: continue
        q = np.concatenate([[q[i]] if np.hypot(*(q[(i+1) % len(q)] - q[i])) < 14 else [q[i], (q[i] + q[(i+1) % len(q)]) / 2] for i in range(len(q))])
        m = np.round((q + np.roll(q, -1, 0)) / 2).astype(int); q = np.round(q).astype(int)
        out.append(f'M{m[-1][0]} {m[-1][1]}' + ''.join(f'Q{a[0]} {a[1]} {b[0]} {b[1]}' for a, b in zip(q, m)) + 'Z')
    return ''.join(out)

box = lambda x, y, X, Y: line(x, y, X, y + .4, X + .2, Y, x + .3, Y + .3, x - .1, y - .2, bow=.25)
arc = lambda p: pts(p)
DRAW = {
 'chevronLeft': lambda p: p.stroke(pts('15.3 4.4 12.8 7.4 10 9.6 7.5 12.2 10 14.2 12.9 16.4 15.6 19.6')),
 'chevronRight': lambda p: p.stroke(pts('8.6 4.6 11.4 7.2 13.8 9.8 16.5 12 14 14.4 11.2 16.6 8.7 19.4')),
 'chevronDown': lambda p: p.stroke(pts('4.5 8.8 7.2 11.4 9.8 13.8 12.2 16.3 14.4 13.9 16.8 11.6 19.5 9')),
 'chevronUp': lambda p: p.stroke(pts('4.6 15.3 7 12.6 9.6 10.2 11.9 7.6 14.4 10 17 12.4 19.4 15')),
 'close': lambda p: p.stroke(pts('5.4 5.8 9.4 9 13.6 13.8 18.6 18.4')).stroke(pts('18.3 5.4 14.6 9.6 9.8 13.6 5.7 18.7')),
 'plus': lambda p: p.stroke(pts('12.2 4.2 11.8 9 12.3 14.6 11.9 19.7')).stroke(pts('4.3 12.3 9 11.7 14.6 12.3 19.7 11.8')),
 'minus': lambda p: p.stroke(pts('4.2 12.4 9 11.6 14.6 12.5 19.8 11.8')),
 'check': lambda p: p.stroke(pts('4.3 12.6 6.4 14 8 15.9 9.5 18.3 11.8 13.6 15.4 9 20 5.4'), 1.08, (.75, .45)),
 'play': lambda p: p.fill(pts('7.2 4.6 11.6 6.8 16 9.4 19.6 12.1 15.8 14.6 11.6 17.4 7.3 19.4 6.8 14.8 6.8 9.4 7.2 4.6'), ink=True).stroke(pts('7.2 4.6 11.6 6.8 16 9.4 19.6 12.1 15.8 14.6 11.6 17.4 7.3 19.4 6.8 14.8 6.8 9.4 7.2 4.6'), .7, (1, 1)),
 'flag': lambda p: p.fill(pts('6 4.6 10 2.4 13.6 6.8 18.6 4.2 18.2 7.6 18.6 10.4 18.4 13.6 13.6 15.8 10 11.6 6.2 13.8 6 10 6 8 6 4.6')).stroke(pts('5.6 3.2 6.2 9 5.7 15.6 6.2 21.4')).stroke(pts('6 4.6 10 2.4 13.6 6.8 18.8 4 18.2 7.6 18.8 10.4 18.4 13.6 13.6 15.8 10 11.6 6.2 13.8')),
 'trash': lambda p: p.fill(line(6, 8.6, 18, 8.4, 16.8, 20.6, 7.4, 20.8, 6, 8.6)).stroke(pts('3.6 7.6 9 6.6 15 6.7 20.4 5.4')).stroke(pts('9 6.2 8.8 3.6 9.8 3 11.8 2.9 13.8 2.8 14.6 3.4 14.7 5.6'), .9).stroke(pts('5.9 9.6 6.3 13 6.6 17 7.2 19.4 7.5 21.2 9 21 12 21 15.2 21 16.6 21 16.9 19 17.4 16 17.6 12.6 18.2 9.2')).stroke(line(10.2, 11.4, 10.5, 16.8), .85).stroke(line(14, 11.2, 13.6, 16.8), .85),
 'pin': lambda p: p.fill(pts('8.6 3.8 11 3.4 13.4 3.4 15.6 3.9 14.8 6 14.6 7.6 15 9.4 17 10.6 18 12 17.9 14 14 14.4 10 14.4 6.2 14.1 6.2 12 7.2 10.6 9.2 9.4 9.6 7.4 9.4 5.8 8.6 3.8')).stroke(pts('8.2 3.8 11 3.1 13.6 3.2 16 3.8')).stroke(pts('9.6 4.4 9.9 6.4 9.8 7.8 9.2 9.2 7.2 10.4 6.1 12 6.1 14.2 10 14.6 14 14.5 18 14 17.9 12 16.8 10.6 14.9 9.4 14.4 7.6 14.4 6 14.8 4.4')).stroke(pts('12 14.6 12.3 16.8 11.9 19 12.1 21.6'), .95, (1, .4)),
 'pinOff': lambda p: p.fill(pts('8.6 3.8 11 3.4 13.4 3.4 15.6 3.9 14.8 6 14.6 7.6 15 9.4 17 10.6 18 12 17.9 14 14 14.4 10 14.4 6.2 14.1 6.2 12 7.2 10.6 9.2 9.4 9.6 7.4 9.4 5.8 8.6 3.8')).stroke(pts('8.2 3.8 11 3.1 13.6 3.2 16 3.8')).stroke(pts('9.6 4.4 9.9 6.4 9.8 7.8 9.2 9.2 7.2 10.4 6.1 12 6.1 14.2 10 14.6 14 14.5 18 14 17.9 12 16.8 10.6 14.9 9.4 14.4 7.6 14.4 6 14.8 4.4')).stroke(pts('12 14.6 12.3 16.8 11.9 19 12.1 21.6'), .95, (1, .4)).stroke(pts('3.4 4.4 8.6 9.4 14.6 15.2 20.4 20.2')),
 'board': lambda p: p.fill(box(3, 3.6, 10.6, 11.8), box(14, 3.9, 21, 8.8), box(3.2, 15.2, 10.4, 20.8), box(14, 12.4, 20.8, 20.8)).stroke(box(3, 3.6, 10.4, 11.6), .74).stroke(box(14, 4, 21, 8.8), .74).stroke(box(3.2, 15.4, 10.4, 20.8), .74).stroke(box(14, 12.6, 20.8, 20.7), .74),
 'checklist': lambda p: p.stroke(pts('2.6 6.8 3.8 7.6 4.6 8.6 5.4 10 6.8 7.4 8.4 5.2 10.6 3.4'), 1, (.75, .45)).fill(box(3, 14, 9.4, 20.4)).stroke(box(3, 14, 9.4, 20.2), .78).stroke(pts('13.8 7.4 16.2 6.8 18.8 7.5 21.2 6.8')).stroke(pts('13.6 17.4 16 16.8 18.4 17.5 20.8 16.9')),
 'sort': lambda p: p.stroke(pts('7.8 19.6 8.2 15 7.7 10 8 5')).stroke(pts('4 8.8 5.6 7.4 7 6 8 4.2 9 6 10.4 7.4 11.8 8.6')).stroke(pts('16.2 4.4 15.8 9 16.3 14 16 19')).stroke(pts('12.2 15.4 13.6 16.8 15 18.2 16 19.8 17 18 18.4 16.6 20 15.2')),
 'search': lambda p: p.fill(ring(10.6, 10.4, 6.6)).stroke(ring(10.6, 10.4, 6.7, -30, 375)).stroke(pts('15.6 15.6 17 17 19 18.8 20.6 20.8'), 1.25, (.8, .85)).stroke(pts('7.4 10 7.4 8.6 8.4 7.4 9.8 7'), .6),
 'download': lambda p: p.stroke(pts('12.2 3.2 11.8 7 12.3 11 12 15')).stroke(pts('7 10.6 9 12 10.8 13.6 12.1 15.6 13.4 13.6 15 12 17 10.4')).stroke(pts('4 16.4 3.8 18.6 4.2 20.4 5.6 20.6 9.6 21 14.4 20.8 18.4 20.5 20 20.2 20.2 18.4 20 16')),
 'upload': lambda p: p.stroke(pts('11.9 15.6 12.3 11.6 11.8 7.6 12 3.6')).stroke(pts('7.2 8.6 9.2 7 10.8 5.4 12 3.2 13.4 5.4 15 7 17 8.4')).stroke(pts('4 16.4 3.8 18.6 4.2 20.4 5.6 20.6 9.6 21 14.4 20.8 18.4 20.5 20 20.2 20.2 18.4 20 16')),
 'pencil': lambda p: p.fill(line(15, 4.4, 19.6, 8.6, 9, 19, 4, 20, 5, 15, 15, 4.4)).stroke(pts('14.8 4.8 11.4 8.4 8 11.6 4.9 15.2 4.4 17 4 18.6 3.7 20.6 5.6 20.2 7.4 19.6 9.2 18.9 12.6 15.4 16 12.2 19.3 8.8')).stroke(pts('14.6 4.9 16 3 17.8 2.8 19.4 4.4 21.2 6 20.9 7.6 19.4 8.8')).stroke(line(13, 6.8, 17.4, 10.8), .8),
 'bell': lambda p: p.fill(pts('12 3.6 16 3.6 18 6.4 18 10 18 13.6 18.8 15 20.4 16.8 15 17.6 9 17.6 3.8 16.9 5.2 15 6 13.6 6 10 6 6.4 8 3.6 12 3.6')).stroke(pts('12.4 3.6 8.4 3.2 6.2 6 6.1 10 6 13.4 5.2 15 3.6 16.8 9 17.7 15 17.6 20.6 16.7 18.8 15 18 13.4 17.9 10 17.8 6.4 15.6 3.8 11.6 3.6')).stroke(pts('9.8 19.8 10.4 21.6 13.6 21.6 14.3 19.6'), .95).stroke(line(12, 3.4, 12.3, 1.8), .9),
 'clock': lambda p: p.fill(ring(12, 12, 8.6)).stroke(ring(12, 12, 8.7, -60, 374)).stroke(pts('12.2 6.8 11.9 8.8 12 10.6 12 12.4 13.2 13.2 14.4 13.8 15.8 14.4'), .92),
 'leaf': lambda p: p.fill(pts('20.4 3.8 20.4 13 15.6 18.4 9.8 18.2 6.4 18 4 15.6 4 12.4 4 6.6 10.8 3.8 20.4 3.8')).stroke(pts('20.4 3.6 20.6 13 15.6 18.4 9.8 18.2 6.4 18 4 15.6 4 12.4 4 6.6 10.8 4 20.6 3.8')).stroke(pts('15 9 11.6 12 7.6 16 4 20.8'), .9, (.45, .9)),
 'undo': lambda p: p.stroke(pts('4.4 8.4 7.6 7.8 10.8 8 13.8 8.2 17.8 8.4 19.8 11 19.6 14 19.4 17.6 17 19.8 13.6 19.9 11.4 20 9.2 19.8 7.2 20')).stroke(pts('8.4 3.6 7 5.6 5.6 7 3.8 8.4 5.4 9.8 7 11 8.6 12.8')),
 'refresh': lambda p: p.stroke(ring(11.9, 12.2, 8, -38, -302, .98, -.4)[::-1], 1, (.55, .8)).stroke(pts('20.6 3.4 20.4 5.4 20.5 7.6 20.2 9.4 18.2 9.2 16.4 9.4 14.4 9'), 1),
 'drag': lambda p: [p.stroke(line(x, y, x + .3, y + .25), 1.12, (1, 1)) for x, y in ((8, 6.8), (15.4, 7), (8.2, 12), (15.7, 11.8), (7.9, 17), (15.4, 17.1))] and p,
 'info': lambda p: p.fill(ring(12, 12, 8.6)).stroke(ring(12, 12, 8.7, -110, 374)).stroke(pts('12 11.4 12.3 13 11.8 14.8 12.1 16.6')).stroke(line(12, 7.6, 12.2, 7.8), 1.15, (1, 1)),
 'backspace': lambda p: p.fill(line(8.2, 5, 21, 4.8, 21, 19, 8.4, 19.2, 2.6, 12, 8.2, 5)).stroke(pts('8.4 4.8 12 4.6 16.4 4.8 19.6 4.7 21 4.8 21.4 5.6 21.3 7 21.5 10.4 21.2 14 21.3 17 21.2 18.6 20.6 19.2 19.4 19.2 15.6 19.4 11.8 19.1 8.4 19.3 6.4 16.8 4.6 14.4 2.5 12.1 4.4 9.6 6.6 7.4 8.6 4.6')).stroke(line(11.4, 9.2, 16.4, 14.6), .88).stroke(line(16.3, 9, 11.5, 14.7), .88),
 'calendar': lambda p: p.fill(line(3.6, 6.2, 20.4, 5.8, 20.6, 20.4, 3.6, 20.6, 3.6, 6.2)).stroke(pts('6 5.6 4.2 5.4 3.2 6.2 3.3 8 3.2 12 3.6 15.6 3.2 18.6 3 20.4 4.2 20.8 6 20.7 10.4 21 14.6 20.6 18 20.8 20 20.8 20.8 20 20.7 18.2 20.5 14 20.9 10.4 20.6 7.6 20.5 6 19.6 5.4 18 5.6')).stroke(pts('10.6 5.6 11.8 5.4 12.6 5.4 13.6 5.6'), .9).stroke(pts('3.6 11 9 10.2 15 11 20.4 10.4'), .9).stroke(line(8.2, 2.8, 8.4, 7.6), .95).stroke(line(15.8, 2.8, 15.6, 7.6), .95),
 'sun': lambda p: ([p.stroke(np.array([[12 + r * np.cos(t), 12 + r * np.sin(t)] for r in np.linspace(8.2, 10.6 + (.5 if k % 2 else 0), 12)]), .88, (.6, 1)) for k, t in enumerate(np.radians(np.arange(0, 360, 45) + 6))], p.fill(ring(12, 12, 4.4)).stroke(ring(12, 12, 4.5, 20, 376), .95))[1],
 'note': lambda p: p.fill(line(4.8, 3.6, 15, 3.4, 19.6, 8, 19.4, 21.4, 4.8, 21.4, 4.8, 3.6)).stroke(pts('15 3.3 11.6 3.6 8.6 3.2 6 3.4 4.6 3.4 4.4 4.2 4.5 5.6 4.8 10 4.3 14.8 4.6 19 4.6 21 5 21.6 6.4 21.6 10 21.9 14.4 21.5 18 21.7 19.4 21.6 19.7 21 19.6 19.4 19.3 15.6 19.8 11.6 19.6 8.2 18 6.6 16.6 5 14.8 3.2')).stroke(pts('14.6 4 14.8 5.4 14.4 6.8 14.8 8.2 16.2 8.6 17.6 8.3 19 8.6'), .85).stroke(pts('8.2 13 10.4 12.5 12.8 13.1 15.6 12.6'), .88).stroke(pts('8.2 17 9.8 16.6 11.4 17 13.2 16.7'), .88),
}
if __name__ == '__main__':
    out = {}
    for n, f in DRAW.items():
        p = Pen(n); f(p); out[n] = [outline(p.ink)] + ([outline(p.tone)] if p.tone else [])
    t = "/* Made by tools/stickers/icons.py: brush outlines on a 240 grid, the line first and the colour under it second. */\nexport const DRAWN = {\n" + ''.join(f"  {k}: [{', '.join(chr(39) + x + chr(39) for x in v)}],\n" for k, v in out.items()) + "} satisfies Record<string, [line: string, tone?: string]>;\n"
    open('src/components/icons/drawn.ts', 'w', encoding='utf8', newline='\n').write(t); print(len(t), 'bytes', len(out), 'icons')
    if len(sys.argv) > 1: json.dump(out, open(sys.argv[1], 'w'))
