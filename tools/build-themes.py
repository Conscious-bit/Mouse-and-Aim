#!/usr/bin/env python3
"""Generate js/themes-data.js from two MIT-licensed theme libraries.

  daisyUI     https://github.com/saadeghi/daisyui   (npm: daisyui)
  Catppuccin  https://github.com/catppuccin/palette (npm: @catppuccin/palette)

Usage:
  mkdir -p /tmp/themes && cd /tmp/themes
  npm pack daisyui@5.8.3 @catppuccin/palette@1.8.0
  for f in *.tgz; do mkdir -p "${f%.tgz}" && tar xzf "$f" -C "${f%.tgz}"; done
  python3 -I tools/build-themes.py /tmp/themes/daisyui-5.8.3/package /tmp/themes/catppuccin-palette-1.8.0/package

The libraries are only *read* as data (CSS custom properties); nothing from them is executed.
"""
import itertools, json, math, os, re, sys

# ------------------------------------------------------------------ colour maths
def srgb_to_lin(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

def lin_to_srgb(c):
    c = max(0.0, min(1.0, c))
    return 12.92 * c if c <= 0.0031308 else 1.055 * c ** (1 / 2.4) - 0.055

def oklab_to_lin(L, a, b):
    l_ = L + 0.3963377774 * a + 0.2158037573 * b
    m_ = L - 0.1055613458 * a - 0.0638541728 * b
    s_ = L - 0.0894841775 * a - 1.2914855480 * b
    l, m, s = l_ ** 3, m_ ** 3, s_ ** 3
    return (4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
            -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
            -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s)

def oklch_to_hex(L, C, h):
    """OKLCH -> #rrggbb, reducing chroma until the colour fits sRGB."""
    hr = math.radians(h)
    lo, hi = 0.0, C
    def inside(c):
        r, g, b = oklab_to_lin(L, c * math.cos(hr), c * math.sin(hr))
        return all(-0.0005 <= v <= 1.0005 for v in (r, g, b))
    c = C
    if not inside(C):
        for _ in range(24):
            mid = (lo + hi) / 2
            if inside(mid): lo = mid
            else: hi = mid
        c = lo
    r, g, b = (lin_to_srgb(v) for v in oklab_to_lin(L, c * math.cos(hr), c * math.sin(hr)))
    return '#%02x%02x%02x' % tuple(round(v * 255) for v in (r, g, b))

def hex_to_rgb(h):
    return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))

def luminance(h):
    r, g, b = (srgb_to_lin(v / 255) for v in hex_to_rgb(h))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b

def contrast(a, b):
    la, lb = sorted((luminance(a), luminance(b)), reverse=True)
    return (la + 0.05) / (lb + 0.05)

def to_oklab(h):
    r, g, b = (srgb_to_lin(v / 255) for v in hex_to_rgb(h))
    l = (0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b) ** (1 / 3)
    m = (0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b) ** (1 / 3)
    s = (0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b) ** (1 / 3)
    return (0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
            1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
            0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s)

def delta(a, b):
    return math.dist(to_oklab(a), to_oklab(b))

def readable(on, preferred, dark, light):
    """Text colour for use on `on`: `preferred` if it has enough contrast, else the better of dark/light."""
    if preferred and contrast(on, preferred) >= 4.5:
        return preferred
    return max((dark, light, '#000000', '#ffffff'), key=lambda c: contrast(on, c))

def mix_hex(a, b, t):
    """t of colour a, (1 - t) of colour b."""
    x, y = hex_to_rgb(a), hex_to_rgb(b)
    return '#%02x%02x%02x' % tuple(round(p * t + q * (1 - t)) for p, q in zip(x, y))

def tint(color, text, backgrounds, target=4.8):
    """`color` nudged toward the text colour until it is readable as text on every background."""
    for i in range(0, 21):
        cand = mix_hex(color, text, 1 - i / 20)
        if all(contrast(cand, bg) >= target for bg in backgrounds):
            return cand
    return text

def pick_devices(cands, order=('info', 'secondary', 'warning')):
    """Choose three distinguishable colours for mouse / trackpad / trackball."""
    pick = [cands[k][0] for k in order]
    def score(p): return min(delta(p[0], p[1]), delta(p[0], p[2]), delta(p[1], p[2]))
    if score(pick) >= 0.11:
        return list(order)
    best, best_s = list(order), score(pick)
    for combo in itertools.permutations(cands.keys(), 3):
        s = score([cands[k][0] for k in combo]) - 0.02 * sum(k not in order for k in combo)
        if s > best_s: best, best_s = list(combo), s
    return best

# ------------------------------------------------------------------ readers
def read_daisy(pkg):
    out = []
    tdir = os.path.join(pkg, 'theme')
    for fn in sorted(os.listdir(tdir)):
        if not fn.endswith('.css'): continue
        tid = fn[:-4]
        css = open(os.path.join(tdir, fn), encoding='utf-8').read()
        v = {}
        for name, L, C, h in re.findall(r'--color-([a-z0-9-]+):\s*oklch\(([\d.]+)%\s+([\d.]+)\s+([\d.]+)', css):
            v[name] = oklch_to_hex(float(L) / 100, float(C), float(h))
        scheme = (re.search(r'color-scheme:\s*(\w+)', css) or [None, 'dark'])[1]
        def rem(name, default):
            m = re.search(r'--radius-%s:\s*([\d.]+)rem' % name, css)
            return round(float(m.group(1)) * 16) if m else default
        need = ['base-100', 'base-200', 'base-300', 'base-content', 'primary', 'primary-content', 'info', 'secondary', 'warning', 'accent', 'success', 'error']
        if any(k not in v for k in need):
            print('skip', tid, 'missing', [k for k in need if k not in v], file=sys.stderr); continue
        out.append((tid, v, scheme, min(24, rem('box', 14)), min(16, rem('field', 8))))
    return out

def read_catppuccin(pkg):
    css = open(os.path.join(pkg, 'css', 'catppuccin.css'), encoding='utf-8').read()
    flavors = {}
    for fl, name, hx in re.findall(r'--ctp-(latte|frappe|macchiato|mocha)-([a-z0-9]+):\s*(#[0-9a-fA-F]{6})', css):
        flavors.setdefault(fl, {})[name] = hx.lower()
    return flavors

def mk(tid, name, lib, scheme, r, rf, c):
    # A slightly-off library surface is nudged toward the main surface until body text is readable on it.
    for _ in range(10):
        if contrast(c['text'], c['surface2']) >= 4.5: break
        c['surface2'] = mix_hex(c['surface2'], c['surface'], 0.8)
    bgs = [c['bg'], c['surface'], c['surface2']]
    # Muted text: dimmer than body text, but never below 4.5:1 on any surface.
    for pct in range(60, 101, 2):
        m = mix_hex(c['text'], c['surface'], pct / 100)
        if all(contrast(m, bg) >= 4.6 for bg in bgs):
            c['muted'] = m
            break
    else:
        c['muted'] = c['text']
    for role, src in (('accentT', 'accent'), ('mouseT', 'mouse'), ('padT', 'pad'), ('ballT', 'ball'), ('goodT', 'good')):
        c[role] = tint(c[src], c['text'], bgs)
    return {'id': tid, 'name': name, 'lib': lib, 'scheme': scheme, 'r': r, 'rf': rf, 'c': c}

PRETTY = {'caramellatte': 'Caramel Latte', 'cmyk': 'CMYK', 'lofi': 'Lo-fi', 'abyss': 'Abyss'}

def from_daisy(tid, v, scheme, r, rf):
    dark, light = v['base-100'] if scheme == 'dark' else v['base-content'], v['base-content'] if scheme == 'dark' else v['base-100']
    cands = {
        'info': (v['info'], v.get('info-content')), 'secondary': (v['secondary'], v.get('secondary-content')),
        'warning': (v['warning'], v.get('warning-content')), 'accent': (v['accent'], v.get('accent-content')),
        'success': (v['success'], v.get('success-content')), 'primary': (v['primary'], v.get('primary-content')),
    }
    m, p, b = pick_devices({k: cands[k] for k in ('info', 'secondary', 'warning', 'accent', 'success')})
    ink = lambda k: readable(cands[k][0], cands[k][1], '#0b0f14', '#ffffff')
    c = {
        'bg': v['base-200'], 'surface': v['base-100'], 'surface2': v['base-300'], 'text': v['base-content'],
        'accent': v['primary'], 'accentInk': readable(v['primary'], v['primary-content'], '#0b0f14', '#ffffff'),
        'mouse': cands[m][0], 'mouseInk': ink(m), 'pad': cands[p][0], 'padInk': ink(p), 'ball': cands[b][0], 'ballInk': ink(b),
        'bad': v['error'], 'good': v['success'], 'pink': v['accent'],
    }
    return mk(tid, PRETTY.get(tid, tid.replace('-', ' ').title()), 'daisyUI', scheme, r, rf, c)

def from_catppuccin(fl, p):
    scheme = 'light' if fl == 'latte' else 'dark'
    ink = lambda col: readable(col, None, p['crust'], '#ffffff')
    cands = {k: (p[k], None) for k in ('blue', 'mauve', 'peach', 'pink', 'green', 'yellow', 'sapphire', 'lavender')}
    m, pd, b = pick_devices(cands, order=('blue', 'mauve', 'peach'))
    c = {
        'bg': p['mantle'], 'surface': p['base'], 'surface2': p['surface0'], 'text': p['text'],
        'accent': p['teal'], 'accentInk': ink(p['teal']), 'mouse': p[m], 'mouseInk': ink(p[m]),
        'pad': p[pd], 'padInk': ink(p[pd]), 'ball': p[b], 'ballInk': ink(p[b]),
        'bad': p['red'], 'good': p['green'], 'pink': p['pink'],
    }
    return mk('catppuccin-' + fl, 'Catppuccin ' + {'frappe': 'Frappé'}.get(fl, fl.title()), 'Catppuccin', scheme, 14, 10, c)

DEFAULT = mk('default', 'Mouse & Aim', 'Built-in', 'dark', 14, 10, {
    'bg': '#0b0f14', 'surface': '#151c25', 'surface2': '#1b2430', 'text': '#e8edf3',
    'accent': '#3ddbb4', 'accentInk': '#04231b', 'mouse': '#6ea8ff', 'mouseInk': '#06142b', 'pad': '#b69cff', 'padInk': '#1a1033',
    'ball': '#ffb454', 'ballInk': '#2b1700', 'bad': '#ff6b6b', 'good': '#3ddbb4', 'pink': '#ff8ac6'})

def main():
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    daisy_pkg, catp_pkg = sys.argv[1:]
    themes = [DEFAULT]
    themes += [from_daisy(*t) for t in read_daisy(daisy_pkg)]
    flav = read_catppuccin(catp_pkg)
    themes += [from_catppuccin(f, flav[f]) for f in ('latte', 'frappe', 'macchiato', 'mocha')]
    # Sanity report: text/surface and ink contrast.
    for t in themes:
        c = t['c']
        worst = min(contrast(c['text'], c['surface']), contrast(c['text'], c['bg']), contrast(c['accentInk'], c['accent']),
                    contrast(c['accentT'], c['surface']), contrast(c['mouseT'], c['surface']), contrast(c['padT'], c['surface2']), contrast(c['ballT'], c['bg']),
                    contrast(c['mouseInk'], c['mouse']), contrast(c['padInk'], c['pad']), contrast(c['ballInk'], c['ball']))
        if worst < 4.5: print('low contrast %.1f in %s' % (worst, t['id']), file=sys.stderr)
    dp = lambda t: min(delta(t['c']['mouse'], t['c']['pad']), delta(t['c']['mouse'], t['c']['ball']), delta(t['c']['pad'], t['c']['ball']))
    weak = [(t['id'], round(dp(t), 3)) for t in themes if dp(t) < 0.09]
    if weak: print('devices close in:', weak, file=sys.stderr)
    here = os.path.dirname(os.path.abspath(__file__))
    outp = os.path.join(here, '..', 'js', 'themes-data.js')
    lines = ['/* GENERATED by tools/build-themes.py: do not edit by hand.',
             ' * Colour data derived from daisyUI 5.8.3 (MIT, (c) Pouya Saadeghi) and @catppuccin/palette 1.8.0 (MIT, (c) Catppuccin).',
             ' * See THIRD_PARTY_NOTICES.md. */',
             '(function () {', "  'use strict';", '  const MA = (window.MA = window.MA || {});', '  MA.THEMES = [']
    lines += ['    ' + json.dumps(t, ensure_ascii=False, separators=(',', ':')) + ',' for t in themes]
    lines += ['  ];', '})();', '']
    open(outp, 'w', encoding='utf-8').write('\n'.join(lines))
    print('wrote %d themes -> %s' % (len(themes), os.path.normpath(outp)))

main()
