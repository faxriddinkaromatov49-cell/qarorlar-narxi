#!/usr/bin/env python3
"""
Qarorlar narxi · tools/stage/land_atlas.py
Paints the one set of plants of the whole page into img/land.webp: poplars, mulberry trees, hedge pieces, village
houses, a power pole, cotton plants, rows of cotton seen from afar and one ready strip of country that repeats
sideways. js/stage/land.js builds the landscape of the three scenes from it, css/sections.css shows the strip above
the footer. The model is the owner's road illustration (img/yol-1600.webp): slim poplars, lumpy mulberry trees, low
hedges, cotton with open bolls, a warm horizon behind everything.

    python3 tools/stage/land_atlas.py                 writes img/land.webp and the table of cells in js/stage/land.js
    python3 tools/stage/land_atlas.py --sheet DIR     also writes large looks at the pictures on a dusk background

Needs Pillow and numpy only. Everything is drawn by seeded random rows: the same script gives the same picture.
The light stands behind the plants and to the right of them (the glow at the end of the road): dark bodies in four or
five tones of blue, a thin warm rim on the right. land.js mirrors a picture where the glow is on the left.
"""
import math
import os
import random
import re
import sys

import numpy as np
from PIL import Image, ImageDraw

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SS = 4                       # drawn this many times larger, then averaged down: that is where the soft edges come from
W = 2048

# dusk palette. Leaves of trees: from the deep middle of a crown to its thin edge against the sky
TREE = ["#11172f", "#171f3e", "#1f2a4d", "#2a365f", "#3a4774", "#4d5a8a"]
WARM = (222, 166, 150)       # the glow of the horizon caught by the edge of a crown
BARK = ["#161a30", "#1f2238", "#2c2c44"]
GRASS = ["#141d33", "#1a2740", "#22324b", "#2b3d55"]
COTTON = ["#13222c", "#192d37", "#203a43", "#2b4950", "#39595e", "#4a6c6f"]
STEM = ["#2a2430", "#3a2f3a"]


def rgb(h):
    return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))


def mix(a, b, k):
    return tuple(int(round(x + (y - x) * k)) for x, y in zip(a, b))


def shifted(a, d, axis):
    b = np.zeros_like(a); n = a.shape[axis]; src, dst = [slice(None)] * a.ndim, [slice(None)] * a.ndim
    if abs(d) < n:
        dst[axis] = slice(max(d, 0), n + min(d, 0)); src[axis] = slice(max(-d, 0), n + min(-d, 0)); b[tuple(dst)] = a[tuple(src)]
    return b


def gauss(a, s):
    r = max(1, int(3 * s)); k = np.exp(-(np.arange(-r, r + 1) ** 2) / (2 * s * s)); k /= k.sum()
    for axis in (0, 1): a = sum(shifted(a, d, axis) * k[d + r] for d in range(-r, r + 1)).astype(np.float32)
    return a


def box(a, r):
    for axis in (0, 1):
        pad = [(0, 0)] * a.ndim; pad[axis] = (r + 1, r); c = np.cumsum(np.pad(a, pad), axis=axis, dtype=np.float64); n = a.shape[axis]
        a = ((np.take(c, range(2 * r + 1, 2 * r + 1 + n), axis=axis) - np.take(c, range(0, n), axis=axis)) / (2 * r + 1)).astype(np.float32)
    return a


class Cell:
    """One picture. Coordinates are final pixels; the foot of the plant stands at y = h - foot."""

    def __init__(self, name, w, h, seed, foot=4):
        self.name, self.w, self.h, self.foot = name, w, h, foot
        self.r = random.Random(seed)
        self.im = Image.new("RGBA", (w * SS, h * SS), (0, 0, 0, 0))
        self.d = ImageDraw.Draw(self.im)
        self.wrap = False                        # pieces that repeat sideways: every stroke is drawn on both sides of the seam
        self.tile = False                        # its left end meets its right end: edges are measured around the seam

    def poly(self, pts, c, a=255):
        c = rgb(c) if isinstance(c, str) else c
        for dx in ((-self.w, 0, self.w) if self.wrap else (0,)):
            self.d.polygon([((x + dx) * SS, y * SS) for x, y in pts], fill=c + (a,))

    def leaf(self, x, y, ln, wd, ang, c, a=255):
        """a lens-shaped stroke: centre, length, width, direction (radians, 0 = to the right)"""
        ca, sa = math.cos(ang), math.sin(ang)
        pts = []
        for u, v in ((-0.5, 0), (-0.2, 0.42), (0.12, 0.5), (0.5, 0), (0.12, -0.5), (-0.2, -0.42)):
            u *= ln; v *= wd
            pts.append((x + u * ca - v * sa, y + u * sa + v * ca))
        self.poly(pts, c, a)

    def line(self, pts, w0, w1, c):
        """a tapering stroke through points"""
        n = len(pts)
        left, right = [], []
        for i, (x, y) in enumerate(pts):
            x0, y0 = pts[max(0, i - 1)]; x1, y1 = pts[min(n - 1, i + 1)]
            d = math.hypot(x1 - x0, y1 - y0) or 1
            w = (w0 + (w1 - w0) * i / (n - 1)) / 2
            nx, ny = -(y1 - y0) / d * w, (x1 - x0) / d * w
            left.append((x + nx, y + ny)); right.append((x - nx, y - ny))
        self.poly(left + right[::-1], c)

    def grass(self, x0, x1, tall, n, tones=GRASS):
        base = self.h - self.foot
        for _ in range(n):
            x = self.r.uniform(x0, x1); mid = 1 - abs((x - (x0 + x1) / 2) / ((x1 - x0) / 2)) ** 2
            ln = tall * (0.35 + 0.65 * self.r.random()) * (0.35 + 0.65 * mid)
            self.leaf(x, base - ln * 0.42, ln, 1.3 + self.r.random() * 0.9, -math.pi / 2 + self.r.gauss(0, 0.32), self.r.choice(tones))

    # ── finishing ──
    def out(self, rim=0.0, rim_px=2.2, foot_dark=0.0, soft=0.0):
        """to final size with premultiplied averaging → float array (h, w, 4), colours spread under the edges"""
        a = np.asarray(self.im, dtype=np.float32) / 255.0
        a[..., :3] *= a[..., 3:4]
        h, w = self.h, self.w
        a = a.reshape(h, SS, w, SS, 4).mean(axis=(1, 3))
        if soft:
            a = gauss(a, soft)
        al = a[..., 3]
        col = a[..., :3] / np.maximum(al, 1e-4)[..., None]
        if rim:
            bl, k = gauss(al, 1.0), int(round(rim_px))
            sh, up = np.roll(bl, -k, 1) if self.tile else shifted(bl, -k, 1), shifted(bl, k, 0)      # what stands to the right, toward the light, and above
            e = np.clip(al - 0.72 * sh - 0.28 * up, 0, 1) * np.clip(al, 0, 1)
            yy = np.linspace(0, 1, h)[:, None]
            e = np.clip(e * 1.5, 0, 1) * rim * (1 - 0.55 * yy ** 2)
            warm = np.array(WARM, dtype=np.float32) / 255
            col = col * (1 - e[..., None]) + warm * e[..., None]
        if foot_dark:
            yy = np.clip((np.arange(h) - (h - self.foot - foot_dark)) / foot_dark, 0, 1)[:, None, None]
            col = col * (1 - 0.35 * yy)
        return spread(np.dstack([col, al]))


def spread(a, n=6):
    """colour of the nearest leaf under the transparent pixels, so that neither the encoder nor a mipmap makes a fringe"""
    col, al = a[..., :3].copy(), a[..., 3]
    known = (al > 0.02).astype(np.float32)
    acc, w = col * known[..., None], known.copy()
    for r in (1, 2, 4, 8, 16, 32):
        bw, bc = box(w, r), box(acc, r)
        fill = (w <= 0) & (bw > 1e-5)
        acc[fill] = bc[fill] / bw[fill][:, None]; w[fill] = 1
    rest = w <= 0
    acc[rest] = col[known > 0].mean(axis=0) if known.any() else 0
    return np.dstack([np.where(known[..., None] > 0, col, acc), al])


# ───────────────────────── trees ─────────────────────────
def poplar(name, seed, h, wide, bare=0.07, lean=0.0, peak=0.34, w=None):
    """A Lombardy poplar: a slim flame made of steep branches, each a tongue of leaves with its own tip."""
    c = Cell(name, w or int(wide * h + 26), h + 12, seed, foot=6)
    r, cx, base = c.r, c.w / 2, c.h - 6
    env = lambda t: (0 if t <= 0 or t >= 1 else (min(1, (t / peak)) ** 0.62 if t < peak else (1 - ((t - peak) / (1 - peak)) ** 1.75) ** 0.92))
    axis = lambda t: cx + lean * h * t * t + math.sin(t * 5 + seed) * 0.006 * h
    c.line([(axis(t) , base - t * h) for t in (0, 0.02, 0.10, 0.3, 0.6)], 0.030 * h, 0.010 * h, BARK[1])
    c.line([(axis(0) + 0.006 * h, base), (axis(0.1) + 0.004 * h, base - 0.1 * h)], 0.007 * h, 0.004 * h, BARK[2])
    tongues = []
    n = int(34 + wide * 60)
    for i in range(n):
        top = 1 - (i / n) ** 0.86 * 0.80                                       # height of the tip
        top = min(0.995, top + r.uniform(-0.03, 0.03)) if i else 1.0
        ln = r.uniform(0.17, 0.30) * (0.75 + 0.5 * (1 - top)); root = max(bare, top - ln)
        side = r.uniform(-1, 1); side = math.copysign(abs(side) ** 0.7, side)
        xt = side * env(max(top - 0.05, 0.02)) * wide * h / 2 * r.uniform(0.86, 1.10) if i else 0
        xr = xt * r.uniform(0.25, 0.60)
        tongues.append((abs(side), top, root, xt, xr, r.uniform(0.020, 0.032) * h * (1.1 - 0.35 * top)))
    # deep middle of the crown first: no sky shines through it
    for _ in range(int(h * 4.2)):
        t = bare + (0.95 - bare) * r.random() ** 0.9
        c.leaf(axis(t) + r.uniform(-1, 1) * env(t) * wide * h * 0.40, base - t * h, r.uniform(5, 9), r.uniform(2.2, 3.6), -math.pi / 2 + r.gauss(0, 0.45), TREE[0] if r.random() < 0.6 else TREE[1])
    tongues.sort(key=lambda q: -q[0] + r.uniform(-0.35, 0.35))                  # branches at the sides lie behind those in front
    for k, (s, top, root, xt, xr, wd) in enumerate(tongues):
        front, own = k / len(tongues), r.uniform(-0.55, 0.55)
        x0, y0, x1, y1 = axis(root) + xr, base - root * h, axis(top) + xt, base - top * h
        L = math.hypot(x1 - x0, y1 - y0); ang = math.atan2(y1 - y0, x1 - x0); nx, ny = -math.sin(ang), math.cos(ang)
        for _ in range(int(L * wd * 0.20 + 26)):
            u = r.random() ** 0.82; v = max(-1, min(1, r.gauss(0, 0.5)))
            sh = math.sin(math.pi * min(1, u ** 0.62 * 0.97 + 0.03)) ** 0.75 if u < 0.98 else 0.12
            bend = math.sin(u * math.pi) * 0.03 * L * (1 if xt >= 0 else -1)
            x = x0 + (x1 - x0) * u + nx * (v * sh * wd) + bend; y = y0 + (y1 - y0) * u + ny * (v * sh * wd)
            right = v * (1 if nx > 0 else -1)                                  # toward the light
            tone = 0.15 + own + 1.75 * u + 1.15 * right + 0.7 * (front - 0.5) + r.gauss(0, 0.45) + 0.55 * (xt / (wide * h / 2 + 1))
            c.leaf(x, y, r.uniform(3.4, 6.4), r.uniform(1.5, 2.7), ang + r.gauss(0, 0.42), TREE[max(0, min(5, int(tone + 0.4)))])
    # single leaves and twigs that leave the outline
    for _ in range(int(h * 0.5)):
        t = r.uniform(bare + 0.03, 0.97); s = r.choice((-1, 1))
        c.leaf(axis(t) + s * env(t) * wide * h / 2 * r.uniform(0.70, 0.99), base - t * h, r.uniform(3.0, 5.4), r.uniform(1.4, 2.2), -math.pi / 2 + s * r.uniform(-0.1, 0.7), TREE[r.choice((1, 2, 2, 3))])
    c.grass(cx - 0.05 * h, cx + 0.05 * h, 0.040 * h, 46)
    return c, c.out(rim=0.44, foot_dark=0.10 * h)


def crown(name, seed, w, h, clumps, trunk, squash=0.80, holes=12, shoots=0, flat=1.0):
    """A mulberry or elm: a lumpy round crown of leaf clumps on a short trunk, with spots of sky in it.
    clumps: (x, y, r) in shares of the crown box, trunk: share of the height below the crown."""
    c = Cell(name, w, h, seed, foot=6)
    r, base, H = c.r, h - 6, h - 12
    cw, ch = w - 14, H * (1 - trunk)
    X = lambda x: 7 + x * cw
    Y = lambda y: base - H * trunk - y * ch
    cx = X(0.5)
    fork = base - H * trunk * 0.80
    lumps = [(X(x), Y(y), q * ch) for x, y, q in clumps]
    c.line([(cx - 1, base + 1), (cx + 1, base - H * trunk * 0.4), (cx, fork)], 0.085 * H, 0.052 * H, BARK[1])
    c.line([(cx + 0.026 * H, base), (cx + 0.020 * H, fork)], 0.018 * H, 0.010 * H, BARK[2])
    for lx, ly, q in lumps[: 7]:
        mx = cx + (lx - cx) * 0.45 + r.uniform(-3, 3); my = fork + (ly - fork) * 0.55
        c.line([(cx, fork + 2), (mx, my), (lx, ly - q * 0.2)], 0.034 * H, 0.009 * H, BARK[r.choice((0, 1))])
    for _ in range(shoots):                                                    # a pollarded mulberry: straight young shoots from a thick head
        a = r.uniform(-1.05, 1.05); ln = H * r.uniform(0.30, 0.58)
        c.line([(cx + r.uniform(-4, 4), fork + 3), (cx + math.sin(a) * ln * 0.55, fork - math.cos(a) * ln * 0.55), (cx + math.sin(a * 0.86) * ln, fork - math.cos(a * 0.86) * ln)], 0.016 * H, 0.004 * H, BARK[r.choice((0, 1, 2))])
    order = sorted(lumps, key=lambda q: q[1] + r.uniform(-4, 4))                 # the top ones lie behind
    n = len(order)
    for i, (lx, ly, q) in enumerate(order):
        p = [r.uniform(0, 6.3) for _ in range(3)]
        edge = lambda a: 1 + 0.10 * math.sin(3 * a + p[0]) + 0.08 * math.sin(5 * a + p[1]) + 0.05 * math.sin(9 * a + p[2])
        for layer, count in ((0, 0.10), (1, 0.13)):
            for _ in range(int(q * q * count * 3.0)):
                a = r.uniform(0, 2 * math.pi); d = (r.random() ** 0.5) * edge(a) * (0.94 if layer == 0 else 1.0)
                x = lx + math.cos(a) * d * q * flat; y = ly + math.sin(a) * d * q * squash
                up, right = -math.sin(a) * d, math.cos(a) * d
                tone = 1.20 + 1.60 * up + 1.00 * right + r.gauss(0, 0.50) - (1.2 if layer == 0 else 0) + 0.5 * (i / n - 0.5) + 1.2 * (0.50 - (ly - Y(1)) / ch * 0.9)
                c.leaf(x, y, r.uniform(3.8, 7.2), r.uniform(2.0, 3.8), r.uniform(-0.9, 0.9) + (0.5 if right > 0 else -0.5) + (math.pi / 2 if r.random() < 0.3 else 0), TREE[max(0, min(5, int(tone)))])
    # spots of sky: small ragged holes, never one round one; a twig crosses some of them
    for _ in range(holes):
        lx, ly, q = r.choice(lumps); a = r.uniform(0, 2 * math.pi); d = r.uniform(0.55, 0.98)
        hx, hy = lx + math.cos(a) * d * q, ly + math.sin(a) * d * q * squash
        if hy > base - H * trunk * 0.9: continue
        for _ in range(r.randint(3, 8)):
            c.leaf(hx + r.gauss(0, 3.0), hy + r.gauss(0, 2.2), r.uniform(2.5, 5.5), r.uniform(1.6, 3.0), r.uniform(0, 3.1), (0, 0, 0), 0)
        if r.random() < 0.7: c.line([(hx - 6, hy + 5), (hx + r.uniform(2, 6), hy - 6)], 1.0, 0.5, BARK[1])
        for _ in range(3): c.leaf(hx + r.gauss(0, 4), hy + r.gauss(0, 3), r.uniform(3, 5), 2.0, r.uniform(0, 3.1), TREE[r.choice((1, 2, 3))])
    for lx, ly, q in lumps:                                                    # loose leaves around the outline
        for _ in range(int(q * 0.8)):
            a = r.uniform(-math.pi, 0.25); c.leaf(lx + math.cos(a) * q * flat * r.uniform(0.92, 1.05), ly + math.sin(a) * q * squash * r.uniform(0.92, 1.06), r.uniform(2.6, 4.8), r.uniform(1.4, 2.4), a + r.gauss(0, 0.7), TREE[r.choice((1, 2, 2, 3))])
    c.grass(cx - 0.16 * H, cx + 0.16 * H, 0.075 * H, 80)
    return c, c.out(rim=0.40, foot_dark=0.16 * h)


# ───────────────────────── hedge ─────────────────────────
def hedge(name, seed, w, h, tall, bumps):
    """A piece of the field's edge: bushes, reeds and young trees grown into one line. The first and the last few metres are the same in
    every piece, so any piece can follow any other without a step."""
    c = Cell(name, w, h, seed, foot=3)
    c.tile = True
    r, base, seam = c.r, h - 3, 46
    hs = lambda x: sum(a * math.exp(-((x - m) / s) ** 2) for m, a, s in bumps)
    top = lambda x: tall * (0.42 + 0.05 * math.sin(x * 0.11 + 1) + hs(x) * smooth(0, seam, x) * smooth(w, w - seam, x))
    def fill(rr, xs):
        for x, u, k in xs:
            t = top(x % w) * u; y = base - t
            tone = 0.15 + 2.9 * u ** 1.7 + rr.gauss(0, 0.55)
            for dx in ((0, w, -w) if (x < seam or x > w - seam) else (0,)):      # drawn at both ends
                c.leaf(x + dx, y, k * rr.uniform(0.8, 1.3), k * rr.uniform(0.38, 0.62), rr.gauss(-math.pi / 2, 0.85), TREE[max(0, min(5, int(tone)))])
    c.poly([(-8, h)] + [(x, base - top(max(0, min(w, x))) * 0.90) for x in range(-8, w + 9, 4)] + [(w + 8, h)], TREE[0])
    c.poly([(-8, h)] + [(x, base - top(max(0, min(w, x))) * 0.52) for x in range(-8, w + 9, 4)] + [(w + 8, h)], mix(rgb(TREE[0]), rgb(GRASS[0]), 0.5))
    s = random.Random(99)                                                       # the shared ends
    def strokes(rr, a, b, n): return sorted(((rr.uniform(a, b), rr.random() ** 0.72 * rr.uniform(0.90, 1.06), rr.uniform(3.4, 6.6)) for _ in range(n)), key=lambda q: q[1] + rr.gauss(0, 0.12))
    body = strokes(r, seam * 0.5, w - seam * 0.5, int(w * tall * 0.12))
    fill(r, body)
    fill(s, strokes(s, -seam * 0.55, seam * 0.55, int(seam * 1.1 * tall * 0.20)))
    for _ in range(int(w * 0.30)):                                              # shoots and reeds that leave the line
        x = r.uniform(seam * 0.6, w - seam * 0.6); t = top(x)
        ln = r.uniform(3, 9) * (1.0 if r.random() < 0.85 else 1.7); c.leaf(x, base - t - ln * 0.30, ln, r.uniform(1.0, 2.0), -math.pi / 2 + r.gauss(0, 0.34), TREE[r.choice((1, 2, 2, 3))])
    for _ in range(int(w * 0.9)):
        x = r.uniform(0, w); ln = r.uniform(4, 11)
        for dx in (0, w, -w): c.leaf(x + dx, base - ln * 0.4, ln, r.uniform(1.0, 1.9), -math.pi / 2 + r.gauss(0, 0.35), GRASS[r.choice((0, 0, 1, 2))])
    return c, c.out(rim=0.26, foot_dark=0.25 * h)


def smooth(a, b, v):
    t = max(0.0, min(1.0, (v - a) / (b - a)))
    return t * t * (3 - 2 * t)


# ───────────────────────── houses, pole ─────────────────────────
def house(name, seed, w, h, kind):
    """A low village house at the field's edge: plastered walls, a low roof of corrugated sheets, one lit window, a yard wall."""
    c = Cell(name, w, h, seed, foot=3)
    r, base = c.r, h - 3
    wall, wall2, roof, roof2, edge, dark = "#262f55", "#1d2546", "#1a2140", "#232c50", "#4a4a6c", "#121830"
    lamp, lamp2 = "#f0bd7c", "#ffd9a0"
    if kind == 0:                                                              # seen from its long side, hipped roof, a veranda on the left
        x0, x1, eave, ridge = 0.20 * w, 0.80 * w, base - 0.44 * h, base - 0.80 * h
        c.poly([(x0, base), (x1, base), (x1, eave), (x0, eave)], wall)
        c.poly([(x0, base), (x0 + 0.20 * (x1 - x0), base), (x0 + 0.20 * (x1 - x0), eave), (x0, eave)], dark)              # the open veranda, two posts
        for t in (0.02, 0.105, 0.19): c.poly([(x0 + t * (x1 - x0), base), (x0 + (t + 0.014) * (x1 - x0), base), (x0 + (t + 0.014) * (x1 - x0), eave), (x0 + t * (x1 - x0), eave)], "#343e68")
        c.poly([(x0 - 7, eave + 2), (x1 + 7, eave + 2), (x1 - 0.13 * w, ridge), (x0 + 0.12 * w, ridge)], roof)
        c.poly([(x1 + 7, eave + 2), (x1 - 0.13 * w, ridge), (x1 - 0.22 * w, eave + 2)], roof2)
        for i in range(26): t = i / 26; xa = x0 - 7 + (x1 - x0 + 14 - 0.13 * w) * t; xb = x0 + 0.12 * w + (x1 - x0 - 0.25 * w) * t; c.line([(xa, eave + 1), (xb, ridge + 1)], 0.8, 0.6, "#202848")
        c.line([(x0 + 0.12 * w, ridge), (x1 - 0.13 * w, ridge)], 1.5, 1.5, edge); c.line([(x1 - 0.13 * w, ridge), (x1 + 7, eave + 2)], 1.4, 1.6, "#7d6a80"); c.line([(x0 - 7, eave + 2), (x1 + 7, eave + 2)], 1.6, 1.6, "#141a34")
        c.poly([(x0 + 0.36 * w, ridge - 0.07 * h), (x0 + 0.385 * w, ridge - 0.07 * h), (x0 + 0.385 * w, ridge + 3), (x0 + 0.36 * w, ridge + 3)], wall2)       # chimney
        win = [(0.34, 0), (0.53, 1), (0.83, 0)]
    else:                                                                       # seen from the gable end, with a shed
        x0, x1, eave, ridge = 0.27 * w, 0.66 * w, base - 0.44 * h, base - 0.74 * h
        c.poly([(x1 - 2, base), (0.90 * w, base), (0.90 * w, base - 0.34 * h), (x1 - 2, base - 0.42 * h)], wall2)
        c.line([(x1 - 4, base - 0.43 * h), (0.915 * w, base - 0.335 * h)], 3.0, 2.6, roof); c.line([(x1, base - 0.445 * h), (0.915 * w, base - 0.35 * h)], 0.9, 0.9, "#5f5874")
        c.poly([(x0, base), (x1, base), (x1, eave), ((x0 + x1) / 2, ridge), (x0, eave)], wall)
        c.line([(x0 - 7, eave + 5), ((x0 + x1) / 2, ridge)], 3.4, 3.4, roof); c.line([((x0 + x1) / 2, ridge), (x1 + 7, eave + 5)], 3.4, 3.4, roof)
        c.line([((x0 + x1) / 2, ridge - 1.6), (x1 + 7, eave + 3.4)], 1.0, 1.2, "#8b7486")
        c.poly([((x0 + x1) / 2 - 5, ridge + 0.13 * h), ((x0 + x1) / 2 + 5, ridge + 0.13 * h), ((x0 + x1) / 2 + 5, ridge + 0.20 * h), ((x0 + x1) / 2 - 5, ridge + 0.20 * h)], dark)
        win = [(0.27, 1), (0.70, 0)]
    for u, lit in win:
        wx, ww, wh, wy = x0 + u * (x1 - x0), 0.046 * w, 0.155 * h, base - 0.33 * h
        c.poly([(wx - 1.3, wy - 1.3), (wx + ww + 1.3, wy - 1.3), (wx + ww + 1.3, wy + wh + 1.3), (wx - 1.3, wy + wh + 1.3)], "#3a4470")
        c.poly([(wx, wy), (wx + ww, wy), (wx + ww, wy + wh), (wx, wy + wh)], lamp if lit else dark)
        if lit: c.poly([(wx + 1, wy + wh * 0.45), (wx + ww - 1, wy + wh * 0.45), (wx + ww - 1, wy + wh), (wx + 1, wy + wh)], lamp2)
        c.line([(wx + ww / 2, wy), (wx + ww / 2, wy + wh)], 1.0, 1.0, "#5b4a52" if lit else "#2a335c"); c.line([(wx, wy + wh * 0.36), (wx + ww, wy + wh * 0.36)], 0.9, 0.9, "#5b4a52" if lit else "#2a335c")
    # the yard wall and what grows over it
    for a, b in (((0.03, 0.21), (0.79, 0.97)) if kind == 0 else ((0.03, 0.31), (0.89, 0.98))):
        c.poly([(a * w, base), (b * w, base), (b * w, base - 0.23 * h), (a * w, base - 0.21 * h)], wall2); c.line([(a * w, base - 0.215 * h), (b * w, base - 0.235 * h)], 1.4, 1.4, "#333d68")
    def bush(x, y, q, m):
        for _ in range(m):
            a = r.uniform(0, 6.3); d = r.random() ** 0.5; up = -math.sin(a) * d
            c.leaf(x + math.cos(a) * d * q, y + math.sin(a) * d * q * 0.78, r.uniform(3, 5.6), r.uniform(1.8, 3.0), r.uniform(0, 3.1), TREE[max(0, min(4, int(1.2 + 1.3 * up + 0.5 * math.cos(a) * d + r.gauss(0, 0.5))))])
    for x, y, q in (((0.075, 0.20, 0.17), (0.90, 0.17, 0.15), (0.965, 0.12, 0.11), (0.03, 0.12, 0.12)) if kind == 0 else ((0.07, 0.20, 0.18), (0.17, 0.13, 0.12), (0.955, 0.17, 0.17))):
        bush(x * w, base - y * h, q * h, int(2.2 * q * h * q * h * 0.35 + 60))
    c.grass(0.02 * w, 0.98 * w, 0.075 * h, int(w * 0.8))
    return c, c.out(rim=0.18, rim_px=1.6, foot_dark=0.14 * h)


def pole(name, seed, h):
    """A wooden power pole on a concrete foot, with a cross-arm."""
    c = Cell(name, 64, h + 12, seed, foot=6)
    base, cx = c.h - 6, 32
    c.line([(cx, base), (cx + 0.6, base - h)], 4.2, 2.8, BARK[1]); c.line([(cx + 1.4, base), (cx + 1.6, base - h)], 1.1, 0.8, "#5a4f64")
    c.line([(cx - 2.4, base), (cx - 1.8, base - 0.17 * h)], 3.4, 3.0, "#2f3658")
    c.line([(cx - 17, base - 0.93 * h), (cx + 18, base - 0.93 * h)], 2.2, 2.2, BARK[1]); c.line([(cx - 17, base - 0.936 * h), (cx + 18, base - 0.936 * h)], 0.7, 0.7, "#4f4a62")
    c.line([(cx, base - 0.86 * h), (cx + 10, base - 0.925 * h)], 1.2, 1.2, BARK[1]); c.line([(cx, base - 0.86 * h), (cx - 10, base - 0.925 * h)], 1.2, 1.2, BARK[1])
    for x in (-16, -8, 9, 17): c.line([(cx + x, base - 0.93 * h), (cx + x, base - 0.957 * h)], 2.2, 1.6, "#59628c")
    c.grass(cx - 12, cx + 12, 14, 34)
    return c, c.out(rim=0.0, foot_dark=0.08 * h)


# ───────────────────────── cotton ─────────────────────────
def cotton_leaf(c, x, y, q, a, tone):
    """a broad leaf of three round lobes with a light middle vein"""
    pts = []
    for ang, d in ((-2.7, 0.30), (-1.75, 0.60), (-1.12, 0.90), (-0.80, 0.74), (-0.52, 0.72), (-0.20, 0.96), (0.0, 1.10), (0.20, 0.96), (0.52, 0.72), (0.80, 0.74), (1.12, 0.90), (1.75, 0.60), (2.7, 0.30)):
        pts.append((x + math.cos(a + ang) * d * q, y + math.sin(a + ang) * d * q * 0.80))
    base, light = rgb(COTTON[tone]), rgb(COTTON[min(5, tone + 1)])
    c.poly(pts, base)
    c.poly(pts[1:7] + [(x, y)], mix(base, light, 0.45))
    c.line([(x - math.cos(a) * 0.2 * q, y - math.sin(a) * 0.2 * q), (x + math.cos(a) * 0.92 * q, y + math.sin(a) * 0.74 * q)], 0.09 * q, 0.03 * q, light)


def boll(c, x, y, q, open_=4):
    """an open boll: soft white locks in a brown cup"""
    for k in (-1.35, 1.35, -0.5, 0.5):                                          # the dry cup, its points spread like a star
        a = math.pi / 2 + k * 0.72
        c.leaf(x + math.cos(a) * q * 0.66, y + 0.10 * q + math.sin(a) * q * 0.62, q * 1.20, q * 0.52, a, "#33262d" if abs(k) > 1 else "#46343c")
    lobes = [(-0.56, 0.02, 0.60), (0.56, 0.02, 0.60), (0.0, -0.40, 0.64), (0.0, 0.22, 0.60)][:max(3, open_)]
    for i, col in enumerate(("#7f80a0", "#a5a6c0", "#c6c6d9", "#dedde9", "#ebeaf1")):
        k = 1 - 0.17 * i
        for lx, ly, lr in lobes:
            rr = lr * q * k; ox, oy = x + (lx + 0.06 * i) * q, y + (ly - 0.10 * i) * q
            c.poly([(ox + math.cos(t * math.pi / 6) * rr, oy + math.sin(t * math.pi / 6) * rr * 0.95) for t in range(12)], col)
    for lx in (-0.26, 0.28): c.leaf(x + lx * q, y + 0.10 * q, q * 0.62, q * 0.10, math.pi / 2 + lx * 0.7, "#8586a6")


def cotton(name, seed, w, h, bolls, above=False):
    """A cotton plant with open bolls. above: a clump of the row, seen from above at a flat angle."""
    c = Cell(name, w, h, seed, foot=3)
    r, cx, base, H = c.r, w / 2, h - 3, h - 8
    q0 = H * (0.078 if not above else 0.112)
    half = lambda t: 0.43 * w * math.sin(math.pi * min(1, 0.17 + 0.70 * t)) ** 0.75                   # half width of the plant at height t
    spots = []
    for i in range(bolls):                                                     # the bolls: spread over the upper part, never in a heap
        for _ in range(80):
            if above: a = r.uniform(0, 6.3); d = r.random() ** 0.5 * 0.80; x, y = cx + math.cos(a) * d * 0.43 * w, base - H * (0.52 + 0.34 * math.sin(a) * d)
            else: t = 0.36 + 0.52 * r.random() ** 0.85; x, y = cx + r.uniform(-0.86, 0.86) * half(t), base - H * t
            if all(math.hypot(x - a_, (y - b_) * 1.15) > q0 * 2.35 for a_, b_, _ in spots): spots.append((x, y, q0 * r.uniform(0.80, 1.14))); break
    if not above:
        for k in range(5):
            a = -math.pi / 2 + (k - 2) * 0.27 + r.gauss(0, 0.05); ln = H * r.uniform(0.62, 0.84) * (1 - 0.10 * abs(k - 2))
            c.line([(cx + (k - 2) * 1.0, base), (cx + math.cos(a) * ln * 0.5, base + math.sin(a) * ln * 0.55), (cx + math.cos(a) * ln, base + math.sin(a) * ln)], 0.022 * H, 0.008 * H, STEM[k % 2])
    for x, y, q in spots: c.line([(cx + (x - cx) * 0.25, base - (base - y) * 0.35), (cx + (x - cx) * 0.75, base - (base - y) * 0.72), (x, y + q * 0.6)], 0.016 * H, 0.011 * H, STEM[1])
    leaves = []
    for i in range(170 if not above else 150):
        if above: a = r.uniform(0, 6.3); d = r.random() ** 0.5; x = cx + math.cos(a) * d * 0.45 * w; y = base - H * (0.46 + 0.38 * math.sin(a) * d); t = 0.5 + 0.5 * math.sin(a) * d
        else: t = r.random() ** 0.80; x = cx + r.uniform(-1, 1) * half(t); y = base - H * (0.05 + 0.80 * t)
        leaves.append((t + r.gauss(0, 0.22) if not above else 1 - t + r.gauss(0, 0.08), x, y, t))
    leaves.sort()                                                               # side view: the crown last; from above: the near edge last
    n = len(leaves); spots.sort(key=lambda s: s[1])
    cut = int(n * (0.80 if not above else 0.86))
    for i, (k, x, y, t) in enumerate(leaves):
        depth = i / n
        if i == cut:                                                           # the bolls sit on the plant; the last leaves only lean over their edges
            for sx, sy, q in spots: boll(c, sx, sy, q, r.choice((3, 4, 4)))
        size = H * r.uniform(0.066, 0.100) * (1.35 if above else 1.0)
        if i >= cut:
            size *= 0.86
            if any(math.hypot(x - sx, y - sy) < q * 0.95 + size * 0.80 for sx, sy, q in spots): continue
        tone = 0.1 + 1.7 * depth + 1.7 * t * (1.1 if above else 0.9) + r.gauss(0, 0.5) + 0.45 * (x - cx) / (0.4 * w)
        cotton_leaf(c, x, y, size, r.uniform(-2.7, -0.4) if r.random() < 0.45 else r.uniform(0.1, 3.0), max(0, min(4, int(tone))))
    c.grass(cx - 0.24 * w, cx + 0.24 * w, 0.07 * H, 30, COTTON[:3])
    return c, c.out(rim=0.0, foot_dark=0.30 * h)


def cotton_row(name, seed, w, h):
    """A row of the field seen from its side, far away: a low dark band with an uneven top and small white bolls. Repeats sideways."""
    c = Cell(name, w, h, seed, foot=2)
    c.wrap = c.tile = True
    r, base, H = c.r, h - 2, h - 8
    top = lambda x: H * (0.74 + 0.10 * math.sin(2 * math.pi * x / w * 7 + 1) + 0.07 * math.sin(2 * math.pi * x / w * 17 + 2) + 0.05 * math.sin(2 * math.pi * x / w * 31))
    st = sorted(((r.random() ** 0.8, r.uniform(0, w)) for _ in range(int(w * H * 0.085))), key=lambda q: q[0] + r.gauss(0, 0.12))
    for u, x in st:
        c.leaf(x, base - top(x) * u, r.uniform(4, 7.5), r.uniform(2.4, 4.2), r.uniform(-1.2, 1.2), COTTON[max(0, min(4, int(0.3 + 2.4 * u + r.gauss(0, 0.6))))])
    n = int(w / 11)
    for i in range(n):
        x = (i + r.random()) * w / n; u = 0.30 + 0.66 * r.random() ** 0.7; q = r.uniform(2.0, 3.3)
        y = base - top(x) * u
        for dx, dy, k, col in ((0, 0.5, 1.0, "#6f7392"), (-0.5, 0, 0.8, "#b9bad0"), (0.5, 0, 0.8, "#c4c5d8"), (0, -0.4, 0.85, "#dcdbe7")):
            c.poly([(x + dx * q + math.cos(t * math.pi / 4) * q * k, y + dy * q + math.sin(t * math.pi / 4) * q * k * 0.9) for t in range(8)], col)
    return c, c.out(rim=0.0, foot_dark=0.55 * h)


# ───────────────────────── the ready strip ─────────────────────────
def over(dst, src, x, y, wrap=True):
    """src (straight colours) over dst (premultiplied), at whole pixels, around the seam"""
    H, Wd = dst.shape[:2]; h, w = src.shape[:2]
    y0, y1 = max(0, y), min(H, y + h)
    xs = np.arange(x, x + w)
    keep = np.ones(w, bool) if wrap else (xs >= 0) & (xs < Wd)
    s = src[y0 - y:y1 - y][:, keep]; a = s[..., 3:4]
    idx = xs[keep] % Wd
    dst[y0:y1, idx, :3] = dst[y0:y1, idx, :3] * (1 - a) + s[..., :3] * a
    dst[y0:y1, idx, 3:4] = dst[y0:y1, idx, 3:4] * (1 - a) + a


def scaled(a, k, flip=False, tint=None, amount=0.0):
    h, w = a.shape[:2]; nw, nh = max(1, round(w * k)), max(1, round(h * k))
    p = a.copy(); p[..., :3] *= p[..., 3:4]
    out = np.stack([np.asarray(Image.fromarray(p[..., i]).resize((nw, nh), Image.LANCZOS)) for i in range(4)], axis=-1)
    out = np.clip(out, 0, 1); out[..., :3] /= np.maximum(out[..., 3:4], 1e-4); out = np.clip(out, 0, 1)
    if flip: out = out[:, ::-1]
    if tint is not None: out[..., :3] += (np.array(rgb(tint), dtype=np.float32) / 255 - out[..., :3]) * amount
    return out


def strip(name, pics, w, h, seed=5):
    """One stretch of country, w pixels long, that repeats sideways without a step: pale trees far behind, then hedge, groups of
    poplars and mulberry trees with wide gaps between them, two houses and a few poles."""
    r = random.Random(seed); c = Cell(name, w, h, seed, foot=2); dst = np.zeros((h, w, 4), np.float32); base = h - 2
    H = h - 6
    def put(key, x, tall, haze=0.0, flip=False, sink=0):
        cell, a = pics[key]; k = tall * H / (cell.h - cell.foot - 4); s = scaled(a, k, flip, "#565a86", haze)
        over(dst, s, int(round(x - s.shape[1] / 2)), int(round(base - s.shape[0] + cell.foot * k + sink)))
    P, M = [k for k in pics if k.startswith("poplar")], [k for k in pics if k.startswith("mulberry")]
    for g in range(15):                                                        # far behind
        x = (g + r.random() * 0.8) * w / 15
        for i in range(r.randint(1, 5)):
            if r.random() < 0.72: put(r.choice(P), x, r.uniform(0.34, 0.52), 0.58, r.random() < 0.5); x += H * r.uniform(0.07, 0.16)
            else: put(r.choice(M), x, r.uniform(0.24, 0.32), 0.58, r.random() < 0.5); x += H * r.uniform(0.2, 0.34)
    x = 0; i = 0
    while x < w - 1:                                                           # far hedge
        hd = ["hedge1", "hedge2", "hedge3"][i % 3]; cell, a = pics[hd]; k = (w / 7) / cell.w
        s = scaled(a, k, False, "#565a86", 0.42); over(dst, s, round(x), base - s.shape[0] - 1); x += w / 7; i += 1
    for cx, what in ((0.055, "ppp"), (0.150, "m"), (0.235, "h1"), (0.330, "pp"), (0.415, "mm"), (0.500, "l"), (0.560, "pppp"), (0.655, "mp"), (0.745, "h2"), (0.835, "l"), (0.905, "ppm")):
        x = cx * w; tall = r.uniform(0.80, 0.98)
        for ch in what.replace("h1", "1").replace("h2", "2"):
            if ch == "p": put(r.choice(P), x, tall * r.uniform(0.76, 1.0), r.uniform(0.02, 0.16), r.random() < 0.4); x += H * r.uniform(0.13, 0.21)
            elif ch == "m": put(r.choice(M), x + H * 0.12, tall * r.uniform(0.46, 0.60), r.uniform(0.02, 0.14), r.random() < 0.4); x += H * r.uniform(0.44, 0.60)
            elif ch == "l": put("pole", x, 0.66, 0.05)
            elif ch in "12": put("mulberry2" if ch == "1" else "mulberry1", x + H * 0.62, 0.50, 0.10); put("house" + ch, x, 0.36, 0.0)
    x = 0; i = 1
    while x < w - 1:                                                           # near hedge, lower, one unbroken line over every foot
        hd = ["hedge1", "hedge2", "hedge3"][i % 3]; cell, a = pics[hd]; k = (w / 9) / cell.w
        s = scaled(a, k); s = s[: int(s.shape[0])]; over(dst, s, round(x), base - s.shape[0] + int(0.050 * H)); x += w / 9; i += 1
    a = dst; a[..., :3] /= np.maximum(a[..., 3:4], 1e-4)
    return c, spread(np.clip(a, 0, 1))


# ───────────────────────── the sheet ─────────────────────────
def paint():
    pics = {}
    def add(res): pics[res[0].name] = res
    add(poplar("poplar1", 11, 272, 0.225, peak=0.30))
    add(poplar("poplar2", 23, 264, 0.180, peak=0.36, lean=0.012))
    add(poplar("poplar3", 37, 252, 0.250, peak=0.33, bare=0.09))
    add(poplar("poplar4", 41, 272, 0.165, peak=0.40, bare=0.05, lean=-0.014))
    add(poplar("poplar5", 59, 240, 0.215, peak=0.28))
    add(poplar("poplar6", 71, 260, 0.200, peak=0.42, bare=0.11, lean=0.02))
    add(crown("mulberry1", 5, 212, 186, [(0.24, 0.34, 0.27), (0.76, 0.36, 0.28), (0.50, 0.30, 0.30), (0.36, 0.62, 0.28), (0.66, 0.64, 0.27), (0.50, 0.78, 0.24), (0.14, 0.46, 0.18), (0.87, 0.50, 0.17), (0.50, 0.50, 0.30)], 0.20, holes=16))
    add(crown("mulberry2", 17, 186, 182, [(0.30, 0.30, 0.26), (0.68, 0.28, 0.27), (0.24, 0.52, 0.23), (0.74, 0.52, 0.26), (0.48, 0.48, 0.30), (0.42, 0.76, 0.24), (0.62, 0.78, 0.21), (0.86, 0.36, 0.14)], 0.26, holes=14))
    add(crown("mulberry3", 29, 196, 168, [(0.22, 0.42, 0.24), (0.42, 0.58, 0.29), (0.64, 0.62, 0.27), (0.80, 0.40, 0.23), (0.50, 0.34, 0.30), (0.30, 0.68, 0.20), (0.54, 0.80, 0.19), (0.10, 0.36, 0.13), (0.92, 0.32, 0.12)], 0.30, holes=18, shoots=16))
    add(hedge("hedge1", 3, 512, 76, 60, [(90, 0.32, 34), (150, 0.12, 20), (230, 0.42, 46), (300, 0.22, 26), (400, 0.36, 40), (455, 0.16, 18)]))
    add(hedge("hedge2", 13, 512, 76, 60, [(80, 0.18, 30), (170, 0.50, 40), (215, 0.24, 30), (330, 0.14, 36), (420, 0.42, 34)]))
    add(hedge("hedge3", 31, 512, 76, 60, [(110, 0.20, 46), (200, 0.10, 22), (290, 0.30, 30), (350, 0.50, 32), (440, 0.18, 30)]))
    add(house("house1", 2, 264, 104, 0)); add(house("house2", 8, 236, 104, 1)); add(pole("pole", 6, 220))
    add(cotton("cotton1", 4, 160, 156, 10)); add(cotton("cotton2", 9, 160, 150, 8)); add(cotton("cotton3", 15, 152, 156, 12))
    add(cotton("above1", 19, 204, 112, 11, True)); add(cotton("above2", 26, 204, 112, 8, True))
    add(cotton_row("row", 12, 1024, 40))
    pics["strip"] = strip("strip", pics, W, 168)
    return pics


def pack(pics):
    """shelves; the strip has the top of the sheet for itself, the row its own shelf (both repeat sideways)"""
    pad, at, y = 8, {}, 0
    at["strip"] = (0, 0); y = pics["strip"][0].h + pad
    names = sorted((k for k in pics if k not in ("strip",)), key=lambda k: (-pics[k][0].h, -pics[k][0].w))
    shelves = []
    for k in names:
        w, h = pics[k][0].w, pics[k][0].h
        for s in shelves:                                                     # a free place on a shelf, or on top of something low on it
            hit = next(((i, g) for i, g in enumerate(s["free"]) if g[2] >= w and g[3] >= h), None)
            if hit:
                i, (gx, gy, gw, gh) = hit; at[k] = (gx, gy); s["free"].pop(i)
                if gh - h - pad > 40: s["free"].append((gx, gy + h + pad, w, gh - h - pad))
                if gw - w - pad > 40: s["free"].append((gx + w + pad, gy, gw - w - pad, gh))
                s["free"].sort(key=lambda g: g[3]); break
        else:
            s = {"free": []}; shelves.append(s); at[k] = (0, y)
            if W - w - pad > 40: s["free"].append((w + pad, y, W - w - pad, h))
            y += h + pad
    return at, y


def main():
    pics = paint(); at, H = pack(pics); H = (H + 3) // 4 * 4
    sheet = np.zeros((H, W, 4), np.float32); sheet[..., :3] = np.array(rgb(TREE[1])) / 255
    for k, (c, a) in pics.items():
        x, y = at[k]; sheet[y:y + c.h, x:x + c.w] = a
    im = Image.fromarray((np.clip(sheet, 0, 1) * 255 + 0.5).astype(np.uint8), "RGBA")
    out = os.path.join(ROOT, "img", "land.webp")
    q = 80
    while True:
        im.save(out, "WEBP", quality=q, alpha_quality=80, method=6, exact=True)
        if os.path.getsize(out) <= 160_000 or q < 40: break
        q -= 4
    print("img/land.webp", W, "x", H, os.path.getsize(out), "bytes, quality", q)
    table = ",\n".join(f"  {k}: [{at[k][0]}, {at[k][1]}, {c.w}, {c.h}, {c.foot}]" for k, (c, _) in sorted(pics.items()))
    js = os.path.join(ROOT, "js", "stage", "land.js")
    block = f"/* atlas:start (written by tools/stage/land_atlas.py) */\nconst SHEET = [{W}, {H}];\nconst CELLS = {{      // x, y, width, height, pixels below the foot\n{table}\n}};\n/* atlas:end */"
    if os.path.exists(js):
        s = open(js, encoding="utf-8").read()
        s2 = re.sub(r"/\* atlas:start.*?atlas:end \*/", lambda _: block, s, flags=re.S)
        if s2 != s: open(js, "w", encoding="utf-8").write(s2); print("js/stage/land.js: table of cells written")
    else:
        print(block)
    if "--sheet" in sys.argv:
        d = sys.argv[sys.argv.index("--sheet") + 1]; os.makedirs(d, exist_ok=True)
        looks(Image.open(out).convert("RGBA"), at, pics, d)


def looks(im, at, pics, d):
    """large pictures for the eye: plants on the dusk sky, twice as large as in the file"""
    def ground(w, h, hor):
        g = np.zeros((h, w, 3), np.float32); stops = [(0, "#27345a"), (0.45, "#4a5488"), (0.80, "#8a78a8"), (1.0, "#c39a94")]
        for y in range(h):
            t = min(1, y / hor)
            for (a, ca), (b, cb) in zip(stops, stops[1:]):
                if a <= t <= b: g[y] = np.array(mix(rgb(ca), rgb(cb), (t - a) / (b - a)))
            if y > hor: g[y] = np.array(rgb("#1c2238"))
        return Image.fromarray(g.astype(np.uint8)).convert("RGBA")
    def crop(k): x, y = at[k]; c = pics[k][0]; return im.crop((x, y, x + c.w, y + c.h))
    def sheet(name, keys, k, w, h, hor, gap=14):
        g = ground(w, h, hor); x = gap
        for key in keys:
            c = crop(key); c = c.resize((int(c.width * k), int(c.height * k)), Image.LANCZOS); foot = pics[key][0].foot * k
            g.alpha_composite(c, (int(x), int(hor - c.height + foot + 2))) if x + c.width < w and hor - c.height + foot + 2 >= 0 else None; x += c.width + gap
        g.convert("RGB").save(os.path.join(d, name), quality=93)
    sheet("trees.jpg", [f"poplar{i}" for i in range(1, 7)] + ["pole"], 2.4, 1600, 900, 868)
    sheet("crowns.jpg", ["mulberry1", "mulberry2", "mulberry3"], 2.1, 1560, 520, 494)
    sheet("low.jpg", ["house1", "house2"], 2.6, 1500, 340, 320)
    g = ground(1560, 420, 390); hs = [crop(k) for k in ("hedge1", "hedge3", "hedge2")]; x = 0
    for c in hs: g.alpha_composite(c, (x, 200 - c.height)); x += c.width
    x = 0
    for c in hs[:2]: c = c.resize((c.width * 2, c.height * 2), Image.LANCZOS); g.alpha_composite(c.crop((0, 0, min(c.width, 1560 - x), c.height)), (x, 396 - c.height)); x += c.width
    g.convert("RGB").save(os.path.join(d, "hedge.jpg"), quality=93)
    sheet("cotton.jpg", ["cotton1", "cotton2", "cotton3", "above1"], 2.0, 1600, 420, 400)
    g = ground(2048, 400, 376); s = crop("strip"); g.alpha_composite(s, (0, 190 - s.height)); s2 = s.crop((0, 0, 1024, s.height)).resize((2048, s.height * 2), Image.LANCZOS); g.alpha_composite(s2, (0, 378 - s2.height) if s2.height <= 378 else (0, 0))
    g.convert("RGB").save(os.path.join(d, "strip.jpg"), quality=93)
    g = Image.new("RGBA", im.size, "#5a6398"); g.alpha_composite(im); g.convert("RGB").save(os.path.join(d, "atlas.jpg"), quality=90)


if __name__ == "__main__":
    main()
