"""Genera els mapes de fons (mapes/*.webp) i els traçats orientatius (tracats.js).

Relleu: Terrain Tiles d'AWS. Camins, aigua i cims: OpenStreetMap, via Overture Maps.
El traçat és el camí de menys cost sobre el relleu: evita pendents forts i aprofita
camins. És una ajuda visual, no un track gravat.

Ús: pip install numpy scipy scikit-image pillow pyarrow shapely
    python3 genera_mapes.py CARPETA_DE_DADES   (hi desa les descàrregues)
"""
import io, json, math, os, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
import pyarrow as pa, pyarrow.fs as pafs, pyarrow.parquet as pq
import shapely
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter, zoom
from skimage.graph import MCP_Geometric
from skimage.measure import find_contours

DADES = Path(sys.argv[1]); SORTIDA = Path(__file__).resolve().parent.parent
VERSIO = '2026-12-16.0'
Z = 13; N = 2 ** Z * 256
ZONES = {'cerd': (1.68, 42.36, 2.18, 42.65), 'aneto': (.59, 42.60, .71, 42.70)}  # oest, sud, est, nord

# id: (punts lon/lat pels quals passa, cota on s'atura o None)
EINA = [(2.0817, 42.4696), (2.1238, 42.4374)]
PORTA = [(1.8247, 42.5259), (1.7979, 42.5119), (1.7528, 42.506)]
ERR = [(2.0589, 42.4101)]
RUTES = {
    'cambraesp': ([(2.1007, 42.4753), (2.1099, 42.4612), (2.1151, 42.4615), (2.132, 42.4521)], 2480),
    'einavall': (EINA + [(2.1501, 42.4209)], 2335),
    'campcardos': (PORTA + [(1.7256, 42.5047)], 2235),
    'comador': ([(1.8105, 42.56), (1.8737, 42.5836)], 2740),
    'portella': (PORTA + [(1.7256, 42.5047)], None),
    'puigmal': (ERR + [(2.0885, 42.3888), (2.1168, 42.3833)], None),
    'puigmalllo': (ERR + [(2.0885, 42.3888), (2.1089, 42.395)], None),
    'petitperic': ([(2.07, 42.6242), (2.0322, 42.6279), (1.9931, 42.6262), (1.9948, 42.6147)], None),
    'cambracim': ([(2.1007, 42.4753), (2.1099, 42.4612), (2.1151, 42.4615), (2.132, 42.4521)], None),
    'einapic': (EINA + [(2.1501, 42.4209), (2.1569, 42.4235)], None),
    'finestrelles': (EINA + [(2.1335, 42.4144)], None),
    'negre': (PORTA + [(1.7299, 42.5173), (1.7214, 42.5173)], None),
    'carlit': ([(2.0402, 42.5464), (2.0019, 42.5596), (1.9321, 42.5698)], 2350),  # el relleu no reflecteix el corredor final
    'puigpedros': (PORTA + [(1.7514, 42.4923), (1.7619, 42.4876)], None),
    'aneto': ([(.6118, 42.6841), (.6498, 42.679), (.651, 42.6697), (.6509, 42.6581), (.6535, 42.6500), (.6545, 42.6420), (.6531, 42.6341), (.6567, 42.6311)], None),
}

def px(lon, lat):
    return (lon + 180) / 360 * N, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * N

def geo(x, y):
    return x / N * 360 - 180, math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * y / N))))

def relleu(nom):
    f = DADES / f'{nom}.npz'
    if not f.exists():
        w, s, e, n = ZONES[nom]
        x0, y0 = (int(v // 256) for v in px(w, n)); x1, y1 = (int(v // 256) for v in px(e, s))
        A = np.zeros(((y1 - y0 + 1) * 256, (x1 - x0 + 1) * 256), np.float32)
        def tros(t):
            u = f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{t[0]}/{t[1]}.png'
            return t, np.asarray(Image.open(io.BytesIO(urllib.request.urlopen(u, timeout=30).read())).convert('RGB')).astype(np.float32)
        with ThreadPoolExecutor(16) as ex:
            for (x, y), a in ex.map(tros, [(x, y) for y in range(y0, y1 + 1) for x in range(x0, x1 + 1)]):
                A[(y - y0) * 256:(y - y0 + 1) * 256, (x - x0) * 256:(x - x0 + 1) * 256] = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
        np.savez_compressed(f, A=A, x0=x0 * 256, y0=y0 * 256)
    d = np.load(f)
    return gaussian_filter(d['A'], 1.2), int(d['x0']), int(d['y0'])

def capa(tema, tipus):
    f = DADES / f'{tipus}.parquet'
    if not f.exists():
        s3 = pafs.S3FileSystem(anonymous=True, region='us-west-2', proxy_options=os.environ.get('HTTPS_PROXY'),
                               tls_ca_file_path=os.environ.get('SSL_CERT_FILE'))
        toca = lambda a, b, c, d: any(b >= z[0] and a <= z[2] and d >= z[1] and c <= z[3] for z in ZONES.values())
        def un(cami):
            p = pq.ParquetFile(s3.open_input_file(cami)); m = p.metadata
            ix = {m.schema.column(i).path: i for i in range(m.num_columns)}; grups = []
            for r in range(m.num_row_groups):
                a, b, c, d = (m.row_group(r).column(ix['bbox.' + k]).statistics for k in ('xmin', 'xmax', 'ymin', 'ymax'))
                if toca(a.min, b.max, c.min, d.max): grups.append(r)
            if not grups: return None
            t = p.read_row_groups(grups, columns=['bbox', 'geometry', 'class', 'names'])
            return t.filter(pa.array([toca(b['xmin'], b['xmax'], b['ymin'], b['ymax']) for b in t['bbox'].to_pylist()]))
        fitxers = s3.get_file_info(pafs.FileSelector(f'overturemaps-us-west-2/release/{VERSIO}/theme={tema}/type={tipus}'))
        with ThreadPoolExecutor(24) as ex: parts = [t for t in ex.map(un, [i.path for i in fitxers if i.path.endswith('parquet')]) if t is not None]
        pq.write_table(pa.concat_tables(parts, promote_options='default'), f)
    return [(shapely.from_wkb(r['geometry']), r['class'], (r['names'] or {}).get('primary')) for r in pq.read_table(f, columns=['geometry', 'class', 'names']).to_pylist()]

def trossos(g):
    if g.geom_type in ('LineString',): yield list(g.coords)
    elif g.geom_type == 'Polygon': yield list(g.exterior.coords)
    elif hasattr(g, 'geoms'):
        for x in g.geoms: yield from trossos(x)

CAMINS = capa('transportation', 'segment'); AIGUA = capa('base', 'water'); TERRA = capa('base', 'land')
CARRETERA = {'motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'service'}
SENDER = {'track', 'path', 'footway', 'cycleway', 'bridleway', 'steps'}
ZR = {k: relleu(k) for k in ZONES}

def genera(nom, punts, fins):
    A, ox, oy = ZR['aneto' if nom == 'aneto' else 'cerd']
    P = [px(*p) for p in punts]; X = [p[0] for p in P]; Y = [p[1] for p in P]
    m = 90
    x0, x1 = int(max(ox, min(X) - m)), int(min(ox + A.shape[1], max(X) + m)); y0, y1 = int(max(oy, min(Y) - m)), int(min(oy + A.shape[0], max(Y) + m))
    T = A[y0 - oy:y1 - oy, x0 - ox:x1 - ox]; h, w = T.shape
    mida = 40075016.7 * math.cos(math.radians(geo(0, (y0 + y1) / 2)[1])) / N  # metres per píxel
    gy, gx = np.gradient(T, mida); pend = np.degrees(np.arctan(np.hypot(gx, gy)))
    cost = 1 + (pend / 15) ** 2 + np.where(pend > 27, np.exp(np.minimum(pend - 27, 30) / 3) - 1, 0)
    mask = Image.new('L', (w, h)); d = ImageDraw.Draw(mask); llac = Image.new('L', (w, h)); dl = ImageDraw.Draw(llac)
    loc = lambda c, k=1: [((a - x0) * k, (b - y0) * k) for a, b in (px(q[0], q[1]) for q in c)]
    for g, cl, _ in CAMINS:
        if cl in CARRETERA | SENDER:
            for c in trossos(g): d.line(loc(c), fill=255, width=2)
    for g, _, _ in AIGUA:
        if 'Polygon' in g.geom_type:
            for c in trossos(g): dl.polygon(loc(c), fill=255)
    cost = np.where(np.asarray(mask) > 0, cost * .5, cost) + np.where(np.asarray(llac) > 0, 40, 0)
    cami = []
    for a, b in zip(P, P[1:]):
        ini, fi = ((int(q[1] - y0), int(q[0] - x0)) for q in (a, b))
        mcp = MCP_Geometric(cost); mcp.find_costs([ini], [fi]); cami += mcp.traceback(fi)[1 if cami else 0:]
    c = np.array(cami, float); s = np.array([c[max(0, i - (k := min(4, i, len(c) - 1 - i))):i + k + 1].mean(0) for i in range(len(c))])
    alt = T[s[:, 0].round().astype(int), s[:, 1].round().astype(int)]
    if fins:
        k = int(np.argmax(alt >= fins)) + 1; assert k > 1, nom; s, alt = s[:k], alt[:k]
    dist = np.r_[0, np.cumsum(np.hypot(*np.diff(s, axis=0).T) * mida)]
    t = np.linspace(0, dist[-1], min(300, int(dist[-1] / 30)) + 1)
    sy, sx, sa = (np.interp(t, dist, v) for v in (s[:, 0], s[:, 1], alt))
    lin = [[round(v, 5) for v in geo(x0 + a + .5, y0 + b + .5)[::-1]] for a, b in zip(sx, sy)]
    sobre = pend[sy.round().astype(int), sx.round().astype(int)]

    # Retall del mapa a l'entorn del traçat
    k = 3; r = 45
    cx0, cx1 = int(max(0, sx.min() - r)), int(min(w, sx.max() + r)); cy0, cy1 = int(max(0, sy.min() - r)), int(min(h, sy.max() + r))
    H = zoom(T, k, order=1); H = gaussian_filter(H, 2); PD = zoom(pend, k, order=1)
    gy, gx = np.gradient(H, mida / k); a = np.arctan(np.hypot(gx, gy) * 1.2); asp = np.arctan2(gy, -gx)
    ombra = np.clip(math.sin(math.radians(45)) * np.cos(a) + math.cos(math.radians(45)) * np.sin(a) * np.cos(math.radians(135) - asp), 0, 1)
    base = np.stack([150 + 105 * ombra, 162 + 92 * ombra, 185 + 70 * ombra], -1).clip(0, 255)
    for lo, hi, col in ((30, 35, (247, 205, 70)), (35, 40, (240, 130, 40)), (40, 45, (214, 50, 50)), (45, 91, (140, 60, 160))):
        q = (PD >= lo) & (PD < hi); base[q] = base[q] * .55 + np.array(col) * .45
    im = Image.fromarray(base.astype(np.uint8)); d = ImageDraw.Draw(im)
    for g, cl, _ in AIGUA:
        for c in trossos(g):
            if 'Polygon' in g.geom_type: d.polygon(loc(c, k), fill=(110, 165, 225))
            else: d.line(loc(c, k), fill=(110, 165, 225), width=2)
    for n in range(int(T.min() // 50) * 50 + 50, int(T.max()) + 1, 50):
        for c in find_contours(H, n):
            if len(c) > 20: d.line([(q[1], q[0]) for q in c], fill=(120, 95, 75) if n % 250 == 0 else (175, 160, 150), width=2 if n % 250 == 0 else 1)
    for g, cl, _ in CAMINS:
        for c in trossos(g):
            l = loc(c, k)
            if cl in CARRETERA: d.line(l, fill=(90, 90, 100), width=7); d.line(l, fill=(255, 255, 255), width=4)
            elif cl in SENDER: d.line(l, fill=(95, 80, 70), width=2)
    im = im.crop((cx0 * k, cy0 * k, cx1 * k, cy1 * k))
    im.save(SORTIDA / 'mapes' / f'{nom}.webp', quality=62, method=6)
    ow, on = geo(x0 + cx0, y0 + cy0); oe, os_ = geo(x0 + cx1, y0 + cy1)
    llocs = []
    for g, cl, n in TERRA:
        if n and cl in ('peak', 'saddle'):
            c = g.representative_point()
            if ow < c.x < oe and os_ < c.y < on and not n.isdigit(): llocs.append([n, round(c.y, 5), round(c.x, 5), int(cl == 'saddle')])
    # Els 8 més propers al traçat, separats entre ells perquè es puguin llegir
    met = lambda a, b: math.hypot((a[1] - b[1]) * 82000, (a[0] - b[0]) * 111195)
    llocs.sort(key=lambda l: min(met(l[1:3], q) for q in lin) + .3 * met(l[1:3], lin[-1])); tria = []
    for l in llocs:
        if len(tria) < 8 and all(met(l[1:3], t[1:3]) > 900 for t in tria): tria.append(l)
    llocs = tria
    puja = 0; ref = sa[0]
    for v in sa:
        if v - ref >= 5: puja += v - ref; ref = v
        elif ref - v >= 5: ref = v
    print(f'{nom:13}{dist[-1]/1000:5.1f} km {sa[0]:.0f}->{sa[-1]:.0f} +{puja:.0f}  pendent max {sobre.max():.0f} >30: {(sobre>30).mean()*100:.0f}%  {im.size} {os.path.getsize(SORTIDA/"mapes"/f"{nom}.webp")//1024} KB')
    return {'km': round(dist[-1] / 1000, 1), 'puja': int(round(puja)), 'marc': [[round(os_, 5), round(ow, 5)], [round(on, 5), round(oe, 5)]],
            'llocs': llocs, 'alt': [int(round(v)) for v in sa], 'linia': lin}

if __name__ == '__main__':
    with ThreadPoolExecutor(4) as ex: res = list(ex.map(lambda kv: (kv[0], genera(kv[0], *kv[1])), RUTES.items()))
    (SORTIDA / 'tracats.js').write_text("'use strict';\n\n// Fitxer generat per eines/genera_mapes.py: no l'editis a mà.\nconst TRACATS = {\n"
        + ''.join(f"  {n}: {json.dumps(r, ensure_ascii=False, separators=(',', ':'))},\n" for n, r in res) + '};\n')
