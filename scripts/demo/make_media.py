#!/usr/bin/env python3
"""Médias de la conversation de démonstration (site, captures du panneau, .zip d'exemple).

Tout est dessiné ici, à part `media/reference.jpg` (photo du domaine public, voir
media/CREDITS.md). Rejouer : python3 -I scripts/demo/make_media.py  (Pillow, numpy, ffmpeg)
"""
import json, math, random, subprocess, tempfile, wave, base64
from pathlib import Path
import numpy as np
from PIL import Image

OUT = Path(__file__).parent / 'media'
BAYER = np.array([[0, 32, 8, 40, 2, 34, 10, 42], [48, 16, 56, 24, 50, 18, 58, 26], [12, 44, 4, 36, 14, 46, 6, 38], [60, 28, 52, 20, 62, 30, 54, 22],
                  [3, 35, 11, 43, 1, 33, 9, 41], [51, 19, 59, 27, 49, 17, 57, 25], [15, 47, 7, 39, 13, 45, 5, 37], [63, 31, 55, 23, 61, 29, 53, 21]]) / 64
rgb = lambda h: tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))

PAL = {'o': 'e8833a', 'd': '8a3d24', 'w': 'fdf3dd', 'k': '1f1a33', 'b': '8c6a55', 'm': '3b2c33', 'l': 'e6cfae', 'c': '58a6e8', 'y': 'f0b54a',
       'g': '7d8798', 'p': 'f2a0b5', 'v': '5d4eae', 'f': 'f4ebd4', 'r': 'b3a6e6', 't': '5fd39b', 'n': '2e7d5b', 'a': 'e0566b', 's': 'c7d3e8'}
FOX = """..................o..o
.................oo.oo
.................ooooo
................ooookoo
oo..............ooooowk
ooo....ooooooooooooww..
wooo.oooooooooooooow...
wwoooooooooooooooow....
.wwooooooooooooooo.....
..wwoooooooooooooo.....
....ooowwwwwwoooo......""".split('\n')
LEGS = [['....dd.dd....dd.dd', '....kk.kk....kk.kk'], ['...dd...dd..dd...dd', '..kk....kk..kk...kk'], ['.....ddd......ddd', '.....kkk......kkk'], ['....d.dd.....d.dd', '...k..kk....k..kk']]
HEADS = {
    'kitsune': """.oo........oo.
.odo......odo.
.oddo....oddo.
.oooooooooooo.
oooooooooooooo
oookkoooookkoo
oowkkoooowkkoo
.owwwoooowwwo.
..wwwwwwwwww..
...wwwwwwww...
....wwkkww....
.....wwww.....""",
    'tanuki': """..mm......mm..
.mbbm....mbbm.
.bbbbbbbbbbbb.
bbblbbbbbblbbb
bbllbbbbbbllbb
bmmmmbbbbmmmmb
mmmwkmllmmwkmm
bmmmmllllmmmmb
.bbllllllllbb.
..bblllkkllb..
...bbllllbb...
....bbbbbb....""",
    'sora': """.......cc.....
......ccc.....
...cccccccc...
..cccccccccc..
.cccccccccccc.
.ccwwccccwwcc.
.ccwkccccwkcc.
.ccccccyccccc.
..cccyyyyycc..
..cwwwyyywwc..
...wwwwwwww...
....wwwwww....""",
    'nami': """.g..........g.
.gg........gg.
.gpg......gpg.
.gggggggggggg.
gggggggggggggg
gggyyggggyyggg
gggkyggggkyggg
gggggggggggggg
ggwwwwppwwwwgg
.gwwwwwwwwwwg.
..ggwwwwwwgg..
....gggggg....""",
    'hibou': """...kk....kk...
..kvvk..kvvk..
.kvvvvvvvvvvk.
kvvvvvvvvvvvvk
kvffffffffffvk
kvfwwwffwwwfvk
kvfwkwffwkwfvk
kvfwwwffwwwfvk
kvffffyyffffvk
kvffffffffffvk
.kvffffffffvk.
..kvffffffvk..
...kvvvvvvk...""",
    'lanterne': """....kkkk....
...k....k...
...k....k...
..kkkkkkkk..
..kyyyyyyk..
..kyywwyyk..
..kywwwwyk..
..kywwwwyk..
..kyywwyyk..
..kyyyyyyk..
..kkkkkkkk..
...kkkkkk...""",
    'fleur': """....aaaa....
...aaaaaa...
.aaaayyaaaa.
aaaayyyyaaaa
aaaayyyyaaaa
.aaaayyaaaa.
...aaaaaa...
....anna....
..n..nn.....
..nn.nn.nn..
...nnnnnn...
.....nn.....""",
    'manette': """............
............
.ssssssssss.
ssssssssssss
sskssssssass
skkksssstsas
sskssssssyss
ssssssssssss
ssss....ssss
sss......sss
.s........s.
............""",
    'fiole': """....kkkk....
....kffk....
....kffk....
....kffk....
...kffffk...
...kfttfk...
..kfttttfk..
..kttwtttk..
.kttttttttk.
.kttttwtttk.
.ktttttttttk
..kkkkkkkk..""",
    'sommet': """.....ff.....
....ffff....
...ffsfff...
...fssssf...
..ssssssss..
..sssgsssss.
.sssggssgss.
.ssggggsggs.
sggggggggggs
gggggggggggg
gnnggnngggnn
nnnnnnnnnnnn""",
}


def sprite(rows):
    w = max(map(len, rows))
    a = np.zeros((len(rows), w, 4), np.uint8)
    for y, row in enumerate(rows):
        for x, c in enumerate(row):
            if c != '.':
                a[y, x] = (*rgb(PAL[c]), 255)
    return Image.fromarray(a)


def dither_grad(w, h, stops):
    ys = np.linspace(0, 1, h)
    img = np.zeros((h, w, 3), np.uint8)
    tile = np.tile(BAYER, (h // 8 + 1, w // 8 + 1))[:h, :w]
    for y, p in enumerate(ys):
        i = max(k for k in range(len(stops) - 1) if p >= stops[k][0])
        f = (p - stops[i][0]) / (stops[i + 1][0] - stops[i][0])
        img[y] = np.where((f > tile[y])[:, None], rgb(stops[i + 1][1]), rgb(stops[i][1]))
    return img


def trees(img, seed, base, size, color, edge, offset=0, period=None):
    h, w, _ = img.shape
    r = random.Random(seed)
    period = period or w * 2
    x = 0
    while x < period:
        t = int(size * (.6 + r.random() * .7))
        for copy in (-period, 0, period):
            cx = int(x - offset % period + copy)
            if -size < cx < w + size:
                for k in range(t):
                    half = int((k % 6) * .5 + k * .27)
                    y = base - t + k
                    if 0 <= y < h:
                        a, b = max(0, cx - half), min(w, cx + half + 1)
                        if a < b:
                            img[y, a:b] = rgb(color)
                            if cx + half < w and cx + half >= 0 and k % 6 > 2:
                                img[y, cx + half] = rgb(edge)
        x += max(3, int(size * (.22 + r.random() * .5)))
    img[base:] = rgb(color)


def glow(img, cx, cy, radius):
    h, w, _ = img.shape
    yy, xx = np.mgrid[0:h, 0:w]
    d = np.hypot(xx - cx, (yy - cy) * 1.15) / radius
    tile = np.tile(BAYER, (h // 8 + 1, w // 8 + 1))[:h, :w]
    for lim, col, k in ((1, 'b0703f', .35), (.62, 'f0b54a', .5)):
        mask = (lim - d) / lim > tile * 1.25
        img[mask] = (img[mask] * (1 - k) + np.array(rgb(col)) * k).astype(np.uint8)


def forest(w=320, h=180, shift=0, leg=0, fox_x=None, sky='dusk', fox=True):
    skies = {'dusk': [(0, '15122a'), (.35, '2b2554'), (.62, '5d4eae'), (.8, 'b0669a'), (1, 'f0a35a')],
             'snow': [(0, '0f1830'), (.4, '1f3b66'), (.7, '4f86ad'), (1, 'cfe6ea')]}
    img = dither_grad(w, h, skies[sky])
    r = random.Random(5)
    for _ in range(70):
        img[int(r.random() ** 1.5 * h * .55), r.randrange(w)] = rgb('f4ebd4' if r.random() > .4 else '8f82c9')
    yy, xx = np.mgrid[0:h, 0:w]
    img[((xx - w * .74) ** 2 + (yy - h * .2) ** 2 < 170) & ((xx - w * .74 - 6) ** 2 + (yy - h * .2 + 5) ** 2 > 130)] = rgb('f4ebd4')
    C = {'dusk': [('4a3d86', '6a5ab8'), ('32295f', '4d4190'), ('1c1833', '37305f')], 'snow': [('6f9dbb', 'b7d6e2'), ('3d6688', '9cc3d6'), ('1b3350', 'dcecf0')]}[sky]
    for i, (size, base, k) in enumerate(((46, .74, .25), (66, .82, .5), (92, .9, 1))):
        trees(img, 11 + i * 9, int(h * base), size * h // 180, *C[i], offset=int(shift * k), period=w * 2)
    ground = int(h * .9)
    img[ground:] = rgb(C[2][0])
    r = random.Random(3)
    for _ in range(90):
        x, y = (r.randrange(w * 2) - int(shift)) % (w * 2), r.randrange(ground - 2, h)
        if x < w:
            img[y, x] = rgb(C[2][1])
    if fox:
        fx = fox_x if fox_x is not None else int(w * .4)
        scale = 2
        s = sprite(FOX + LEGS[leg]).resize((23 * scale, 13 * scale), Image.NEAREST)
        lx, ly = fx + 49, ground - 17
        glow(img, lx + 3, ly + 5, 62)
        im = Image.fromarray(img)
        im.paste(s, (fx, ground - 26 + (leg % 2)), s)
        lan = sprite(HEADS['lanterne'].split('\n'))
        im.paste(lan, (lx - 2, ly - 2), lan)
        img = np.array(im)
    return Image.fromarray(img)


def village(w=320, h=180):
    im = forest(w, h, shift=90, sky='snow', fox=False)
    a = np.array(im)
    for x, t in ((40, 44), (112, 58), (196, 48), (262, 62)):
        base = int(h * .9)
        a[base - t // 2:base, x:x + 42] = rgb('26304a')
        for k in range(24):
            a[base - t // 2 - 24 + k, max(0, x + 21 - k - 2):x + 21 + k + 2] = rgb('dcecf0' if k < 6 or k % 8 == 0 else '7b4a52')
        for wx in (8, 26):
            a[base - t // 2 + 6:base - t // 2 + 15, x + wx:x + wx + 8] = rgb('f0b54a')
    glow(a, 133, 140, 46); glow(a, 283, 140, 46)
    return Image.fromarray(a)


def palette():
    im = Image.new('RGB', (320, 150), rgb('221d2e'))
    cols = ['15122a', '2b2554', '5d4eae', 'b0669a', 'e8833a', 'f0b54a', 'fdf3dd', '5fd39b']
    for i, c in enumerate(cols):
        im.paste(rgb(c), (12 + i * 37, 12, 12 + i * 37 + 33, 45))
        dark = tuple(int(v * .7) for v in rgb(c))
        im.paste(dark, (12 + i * 37, 45, 12 + i * 37 + 33, 55))
    for i in range(4):
        s = sprite(FOX + LEGS[i]).resize((46, 26), Image.NEAREST)
        im.paste(s, (14 + i * 54, 92 + i % 2), s)
    for i, n in enumerate(('lanterne', 'hibou')):
        s = sprite(HEADS[n].split('\n')).resize((36, 36), Image.NEAREST)
        im.paste(s, (232 + i * 42, 84), s)
    return im


def badge(name, bg, size=160):
    s = sprite(HEADS[name].split('\n'))
    k = size * 5 // 8 // max(s.size)
    s = s.resize((s.width * k, s.height * k), Image.NEAREST)
    im = Image.new('RGB', (size, size), rgb(bg))
    im.paste(s, ((size - s.width) // 2, (size - s.height) // 2), s)
    return im


def music():
    """« Thème du menu » : deux voix carrées et une basse triangle, 12 s."""
    sr, bpm = 24000, 96
    beat = 60 / bpm
    note = lambda n: 440 * 2 ** ((n - 69) / 12)
    lead = [76, 79, 81, 79, 76, 74, 72, 74, 76, 79, 84, 83, 79, 76, 74, None, 72, 76, 79, 81, 83, 81, 79, 76, 74, 76, 79, 76, 72, 69, 72, None]
    bass = [45, 45, 41, 41, 36, 36, 43, 43, 45, 45, 41, 41, 43, 43, 45, 45]
    out = np.zeros(int(sr * (len(lead) * beat / 2 + 1.5)))
    def add(n, t, d, shape, vol):
        ts = np.arange(int(sr * d)) / sr
        ph = (ts * note(n)) % 1
        s = np.where(ph < .25, 1., -1.) if shape == 'sq' else 4 * np.abs(ph - .5) - 1
        env = np.minimum(1, ts / .01) * np.exp(-ts * 3.2)
        i = int(sr * t); out[i:i + len(s)] += s * env * vol
    for i, n in enumerate(lead):
        if n:
            add(n, i * beat / 2, beat * .9, 'sq', .22); add(n - 12 if i % 4 else n - 5, i * beat / 2 + beat / 4, beat * .4, 'sq', .07)
    for i, n in enumerate(bass):
        add(n, i * beat, beat, 'tri', .42)
    out /= np.abs(out).max() * 1.1
    return sr, out


def ffmpeg(*args):
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', *map(str, args)], check=True)


if __name__ == '__main__':
    OUT.mkdir(exist_ok=True)
    up = lambda im, k: im.resize((im.width * k, im.height * k), Image.NEAREST)
    up(forest(fox_x=96), 4).save(OUT / 'forest.png', optimize=True)
    up(village(), 3).save(OUT / 'village.png', optimize=True)
    up(palette(), 3).save(OUT / 'palette.png', optimize=True)
    for n, bg in (('kitsune', '3a2f63'), ('tanuki', '2f5b4c'), ('sora', 'f4d9a4'), ('nami', '274a6b'), ('hibou', 'f0b54a')):
        badge(n, bg).save(OUT / f'avatar-{n}.png', optimize=True)
    for n, bg in (('kitsune', '5d4eae'), ('hibou', '1b2742'), ('fleur', 'cfe8c8'), ('manette', '8c2f4b'), ('fiole', '23344a'), ('sommet', '2a6f97')):
        badge(n, bg).save(OUT / f'server-{n}.png', optimize=True)
    for n in ('kitsune', 'lanterne', 'hibou'):
        s = sprite(HEADS[n].split('\n')); k = 64 // max(s.size)
        im = Image.new('RGBA', (64, 64)); s = s.resize((s.width * k, s.height * k), Image.NEAREST); im.paste(s, ((64 - s.width) // 2, (64 - s.height) // 2), s)
        im.save(OUT / f'emoji-{n}.png', optimize=True)
    fox = sprite(FOX + LEGS[0]); st = Image.new('RGBA', (34, 20)); st.paste(fox, (0, 6), fox); lan = sprite(HEADS['lanterne'].split('\n')); st.paste(lan, (22, 8), lan)
    st = st.resize((340, 200), Image.NEAREST); c = Image.new('RGBA', (360, 220)); c.paste(st, (10, 10)); c.save(OUT / 'sticker.png', optimize=True)
    with tempfile.TemporaryDirectory() as tmp:
        for i in range(96):
            up(forest(240, 136, shift=i * 2.5, leg=(i // 4) % 4, fox_x=88), 3).save(f'{tmp}/{i:03}.png')
        ffmpeg('-framerate', 24, '-i', f'{tmp}/%03d.png', '-c:v', 'libx264', '-crf', 24, '-preset', 'veryslow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', OUT / 'walk.mp4')
        sr, snd = music()
        with wave.open(f'{tmp}/m.wav', 'wb') as f:
            f.setnchannels(1); f.setsampwidth(2); f.setframerate(sr); f.writeframes((snd * 32000).astype('<i2').tobytes())
        ffmpeg('-i', f'{tmp}/m.wav', '-c:a', 'libopus', '-b:a', '40k', OUT / 'voice-message.ogg')
    env = np.array([np.abs(c).max() for c in np.array_split(snd, 64)])
    (OUT / 'voice.json').write_text(json.dumps({'duration_secs': round(len(snd) / sr, 2), 'waveform': base64.b64encode((env / env.max() * 255).astype(np.uint8).tobytes()).decode()}) + '\n')
