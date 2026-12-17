#!/usr/bin/env python3
"""Pull the illustrated art out of the Little Empires design boards.

Usage: python3 tools/extract_art.py <folder with the .dc.html boards> <output json>
Each board is a page of inline SVG drawings. This script picks the drawings the game uses,
strips the display plinths and backdrops, and writes one record per sprite. tools/measure_art.js
then measures and saves them as .svg files.
"""
import re, sys, json, html

SRC, OUT = sys.argv[1], sys.argv[2]

def svgs(board):
    s = open(f'{SRC}/{board}.dc.html', encoding='utf-8').read()
    return [m.group(0) for m in re.finditer(r'<svg[\s\S]*?</svg>', s)]

def split_defs(svg):
    """-> (viewBox, {id: def element}, [top-level elements])"""
    head = svg[:svg.index('>') + 1]
    vb = re.search(r'viewBox="([^"]+)"', head)
    body = svg[svg.index('>') + 1:-6]
    defs = {}
    for d in re.findall(r'<defs>([\s\S]*?)</defs>', body):
        for m in re.finditer(r'<(\w+)\b[^>]*\sid="([^"]+)"[^>]*?(?:/>|>[\s\S]*?</\1>)', d):
            defs[m.group(2)] = m.group(0)
    body = re.sub(r'<defs>[\s\S]*?</defs>', '', body)
    els = top_level(body)
    return (vb.group(1) if vb else None), defs, els

def top_level(body):
    out, i, n = [], 0, len(body)
    while i < n:
        m = re.compile(r'<(\w+)\b[^>]*?(/?)>').search(body, i)
        if not m: break
        tag, selfc = m.group(1), m.group(2)
        if selfc: out.append(m.group(0)); i = m.end(); continue
        depth, j = 1, m.end()
        pat = re.compile(r'<(/?)%s\b[^>]*?(/?)>' % tag)
        while depth:
            k = pat.search(body, j)
            if not k: j = n; break
            if k.group(1): depth -= 1
            elif not k.group(2): depth += 1
            j = k.end()
        out.append(body[m.start():j]); i = j
    return out

def used_defs(els, pool):
    need, text, seen = [], ''.join(els), set()
    stack = re.findall(r'url\(#([^)]+)\)', text) + re.findall(r'href="#([^"]+)"', text)
    while stack:
        i = stack.pop()
        if i in seen or i not in pool: continue
        seen.add(i); need.append(pool[i])
        stack += re.findall(r'url\(#([^)]+)\)', pool[i]) + re.findall(r'href="#([^"]+)"', pool[i])
    return need

def attr(el, name):
    m = re.search(r'\s%s="([^"]*)"' % name, el[:el.index('>') + 1] if '>' in el else el)
    return m.group(1) if m else None

def pts(el):
    p = attr(el, 'points') or ''
    v = [float(x) for x in re.split(r'[ ,]+', p.strip()) if x]
    return list(zip(v[0::2], v[1::2]))

sprites = {}
def add(name, els, pool, **meta):
    sprites[name] = dict(defs=used_defs(els, pool), els=els, **meta)

# ---------- buildings: drop the display slab, keep a dirt yard, remember the footprint ----------
B = svgs('Buildings'); _, shared, _ = split_defs(B[0])
names = ['house', 'farm', 'granary', 'lumber', 'mine', 'barracks', 'range', 'stable', 'siege', 'dock', 'market', 'school', 'healer', 'tower', 'stonewall']
for name, svg in zip(names, B[1:]):
    vb, own, els = split_defs(svg); pool = dict(shared, **own)
    keep, slab, phase = [], None, 0
    for e in els:
        if phase == 0:
            tag = re.match(r'<(\w+)', e).group(1); fill = attr(e, 'fill') or ''
            if tag == 'ellipse' and fill == '#000000': continue                       # display shadow
            if tag == 'polygon' and ('slabL' in fill or 'slabR' in fill): continue     # slab sides
            if tag == 'polygon' and slab is None and len(pts(e)) == 4:
                slab = pts(e)
                if 'grass' not in fill: keep.append(e)                                 # dirt or paved yard stays
                continue
            if tag == 'line' and slab is not None: continue                            # slab edge lines
            phase = 1
        keep.append(e)
    # the slab's edge highlights are plain lines between its corners (top face or the 7-unit drop below it)
    corners = slab + [(x, y + 7) for x, y in slab]
    def on_slab(e):
        if not e.startswith('<line'): return False
        ends = [(float(attr(e, 'x1')), float(attr(e, 'y1'))), (float(attr(e, 'x2')), float(attr(e, 'y2')))]
        return all(any(abs(px - cx) < 1.5 and abs(py - cy) < 4.5 for cx, cy in corners) for px, py in ends)
    keep = [e for e in keep if not on_slab(e)]
    if name in ('siege', 'dock', 'stonewall'): continue   # Empire Era and ships: not in the game yet
    add('b_' + name, keep, pool, kind='building', slab=slab)

# ---------- government seats (one per nation) ----------
Sx = svgs('Seats'); _, shared, _ = split_defs(Sx[0])
for name, i in (('mac', 1), ('rom', 3), ('grk', 5)):
    vb, own, els = split_defs(Sx[i]); pool = dict(shared, **own)
    best, area = None, 0
    for e in els[:40]:
        if not e.startswith('<polygon'): continue
        q = pts(e)
        if len(q) != 4 or float(attr(e, 'fill-opacity') or 1) < 0.9: continue
        ar = abs(sum(q[k][0] * q[(k + 1) % 4][1] - q[(k + 1) % 4][0] * q[k][1] for k in range(4))) / 2
        if ar > area: best, area = q, ar
    add('b_gov_' + name, els[2:], pool, kind='seat', vb=vb, slab=best)   # without the display glow

# ---------- soldiers: drop the backdrop and plinth ----------
def feet(els, H):
    """Where the figure stands: the centre of its ground shadows."""
    sh = []
    for m in re.finditer(r'<ellipse\b[^>]*>', ''.join(els)):
        e = m.group(0); cx, cy, rx, ry = (float(attr(e, k) or 0) for k in ('cx', 'cy', 'rx', 'ry'))
        if cy > H * 0.84 and 14 < rx < 140 and ry < 16: sh.append((cx, cy, rx))
    if not sh: return None
    return [round(sum(x for x, _, _ in sh) / len(sh), 1), round(max(y for _, y, _ in sh), 1)]

def roster(board, ids, plinth_y):
    R = svgs(board)
    for name, svg in zip(ids, R[1:]):
        vb, own, els = split_defs(svg)
        H = float(vb.split()[3]); W = float(vb.split()[2])
        # the plinth is the last wide, flat ellipse or arc low in the frame; everything up to it is scenery
        cut = 0
        for k, e in enumerate(els[:16]):
            tag = re.match(r'<(\w+)', e).group(1)
            if tag == 'rect': cut = k + 1
            elif tag == 'ellipse':
                rx, ry, cy = float(attr(e, 'rx') or 0), float(attr(e, 'ry') or 0), float(attr(e, 'cy') or 0)
                if rx > W * 0.3 and ry > H * 0.3: cut = k + 1                           # glow
                elif rx > 80 and cy > H * 0.8 and 'sh' not in (attr(e, 'fill') or '').split('-')[-1]: cut = k + 1
            elif tag == 'path':
                d = attr(e, 'd') or ''
                if d.rstrip().endswith('H0Z') or re.search(r'A1\d\d ', d) or 'V%s' % int(H) in d: cut = k + 1
        if name: add('u_' + name, els[cut:], own, kind='unit', vb=vb, feet=feet(els[cut:], H))
roster('Greeks', ['grk_peltast', 'grk_hoplite', 'grk_thureophoros', 'grk_slinger', 'grk_cavalry', None], 224)
roster('Romans', ['rom_veles', 'rom_hastatus', 'rom_princeps', 'rom_triarius', 'rom_eques', None], 0)
roster('Macedon', ['mac_javelin', 'mac_phalangite', 'mac_hypaspist', 'mac_archer', 'mac_cavalry', None], 0)
U = svgs('Units'); _, shared, _ = split_defs(U[0])
vb, own, els = split_defs(U[1]); add('u_worker', els[6:], dict(shared, **own), kind='unit', vb=vb, feet=[150, 506])   # without the plinth

# ---------- landscape: one tree, one bush, the outcrops, the deer ----------
L = svgs('Landscape')
def after_ground(els):
    k = [i for i, e in enumerate(els) if e.startswith('<polyline')][3] + 1      # the ground tile ends at its 4th outline
    while k < len(els) and els[k].startswith('<ellipse') and float(attr(els[k], 'rx') or 9) < 6 and float(attr(els[k], 'opacity') or 1) < 0.5: k += 1
    return els[k:]
def clusters(els):
    out, cur = [], []
    for e in els:
        shadow = e.startswith('<ellipse') and attr(e, 'fill') == '#000'
        if shadow and cur and not (cur[-1].startswith('<ellipse') and attr(cur[-1], 'fill') == '#000'): out.append(cur); cur = []
        cur.append(e)
    out.append(cur); return out
for name, i, key in (('oak', 3, '-oak)'), ('pine', 4, 'pineL'), ('olive', 5, '-olive)'), ('berry', 6, '-berry)')):
    vb, own, els = split_defs(L[i])
    cl = [c for c in clusters(after_ground(els)) if key in ''.join(c)]
    add('n_' + name, cl[0], own, kind='node', shadows=sum(1 for e in cl[0] if e.startswith('<ellipse') and attr(e, 'fill') == '#000'))
for name, i in (('gold', 8), ('iron', 9), ('stone', 10)):
    vb, own, els = split_defs(L[i]); add('n_' + name, after_ground(els), own, kind='node')
vb, own, els = split_defs(L[13]); add('n_deer', els, own, kind='node', vb=vb)

# ---------- icons, banners and the big scenes ----------
Mn = svgs('Main'); _, shared, _ = split_defs(Mn[0])
for name, i in (('banner_grk', 2), ('banner_rom', 3), ('banner_mac', 4), ('banner_alt', 5), ('i_food', 6), ('i_wood', 7), ('i_gold', 8), ('i_iron', 9), ('i_stone', 10), ('i_idle', 11), ('i_rally', 12)):
    vb, own, els = split_defs(Mn[i]); add(name, els, dict(shared, **own), kind='icon', vb=vb)
vb, own, els = split_defs(L[0]); add('map_thessaly', els, own, kind='icon', vb=vb)
for name, board in (('scene_title', 'Title'), ('scene_victory', 'Victory')):
    vb, own, els = split_defs(svgs(board)[0]); add(name, els, own, kind='scene', vb=vb)

json.dump(sprites, open(OUT, 'w'))
for k, v in sprites.items(): print(k, len(v['els']), 'els', len(v['defs']), 'defs', {a: b for a, b in v.items() if a not in ('els', 'defs')})
