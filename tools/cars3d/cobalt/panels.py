"""Panels: a region drawn in a flat chart becomes a trimmed piece of the smooth body with rolled edges.
chart = a way to look at the body (side, from above, round the nose, round the tail ...): 2D point <-> ray <-> point on the surface F = 0."""
import numpy as np, shapely
from shapely.geometry import Polygon, LineString, MultiPolygon, Point
from shapely.ops import unary_union
from scipy.spatial import Delaunay, cKDTree
from scipy.interpolate import CubicSpline
import surface as S


class Chart:
    def __init__(self, kind, axis=(0, 0), r=1.0): self.kind, self.axis, self.r = kind, axis, r
    def rays(self, q):
        a, b = np.asarray(q, float).T; o, k = np.zeros(len(a)), self.kind
        if k == "side": return np.stack([o + 1.05, b, a], 1), np.stack([o - 1, o, o], 1), 0.05, 1.05            # (z, y)
        if k == "top": return np.stack([b, o + 1.75, a], 1), np.stack([o, o - 1, o], 1), 0.1, 1.3               # (z, x)
        if k in ("face", "stern"): s = 1 if k == "face" else -1; return np.stack([a, b, o + 2.6 * s], 1), np.stack([o, o, o - s], 1), 0.1, 1.6      # (x, y)
        z0, y0 = self.axis; t = a / self.r
        if k in ("nose", "tail"): s = 1 if k == "nose" else -1; d = np.stack([np.sin(t), o, s * np.cos(t)], 1); return np.stack([o, b, o + z0], 1) + d * 1.6, -d, 0.1, 1.55      # (angle, y)
        s = 1 if k == "front" else -1; d = np.stack([o, np.cos(t), s * np.sin(t)], 1); return np.stack([b, o + y0, o + z0], 1) + d * 1.7, -d, 0.05, 1.6      # front, back: (angle, x) round an axis along x
    def to3d(self, q): O, D, a, b = self.rays(q); P = S.cast(O, D, a, b); return P
    def to2d(self, P):
        P = np.asarray(P, float); x, y, z = P.T; k = self.kind; z0, y0 = self.axis
        if k == "side": return np.stack([z, y], 1)
        if k == "top": return np.stack([z, x], 1)
        if k in ("face", "stern"): return np.stack([x, y], 1)
        if k in ("nose", "tail"): return np.stack([np.arctan2(x, (z - z0) * (1 if k == "nose" else -1)) * self.r, y], 1)
        return np.stack([np.arctan2((z - z0) * (1 if k == "front" else -1), y - y0) * self.r, x], 1)


SIDE, TOP, FACE, STERN = Chart("side"), Chart("top"), Chart("face"), Chart("stern"); NOSE, TAIL = Chart("nose", (1.25, 0), 1.0), Chart("tail", (-1.25, 0), 1.0); FRONT, BACK = Chart("front", (1.25, 0.0), 1.05), Chart("back", (-1.55, .55), .65)


def smooth(points, step=.008, closed=False):
    """A curve through 2D or 3D points, spline between corners. A corner is a point given as (coordinates, "c") or [coords..., "c"]."""
    P, C = [], []
    for p in points:
        c = len(p) and p[-1] == "c"; P.append([float(v) for v in (p[:-1] if c else p)]); C.append(bool(c))
    P = np.array(P); n = len(P)
    if closed:
        k = next((i for i, c in enumerate(C) if c), None)
        if k is None:
            Q = np.vstack([P, P[:1]]); t = np.concatenate([[0], np.cumsum(np.sqrt(np.linalg.norm(np.diff(Q, axis=0), axis=1)))]); f = CubicSpline(t, Q, bc_type="periodic"); L = np.linalg.norm(np.diff(Q, axis=0), axis=1).sum(); return f(np.linspace(0, t[-1], max(8, int(L / step)) + 1))[:-1]
        P = np.vstack([P[k:], P[:k + 1]]); C = C[k:] + C[:k] + [True]
    else: C[0] = C[-1] = True
    out = []; ends = [i for i, c in enumerate(C) if c]
    for a, b in zip(ends[:-1], ends[1:]):
        Q = P[a:b + 1]; L = np.linalg.norm(np.diff(Q, axis=0), axis=1).sum(); m = max(1, int(np.ceil(L / step)))
        if len(Q) == 2: out.append(Q[0] + (Q[1] - Q[0]) * np.linspace(0, 1, m + 1)[:-1, None]); continue
        t = np.concatenate([[0], np.cumsum(np.sqrt(np.linalg.norm(np.diff(Q, axis=0), axis=1)))]); out.append(CubicSpline(t, Q, bc_type="natural")(np.linspace(0, t[-1], m + 1)[:-1]))
    if not closed: out.append(P[-1:])
    return np.concatenate(out)


def ribbon(chart, P, r):
    """The strip that reaches r metres to both sides of a curve on the body, measured on the body itself, drawn in a chart. Taking it out of a panel gives a gap that is even everywhere."""
    P = np.asarray(P); P = P[np.concatenate([[True], np.linalg.norm(np.diff(P, axis=0), axis=1) > 1e-4])]; t = np.gradient(P, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True) + 1e-12; s = np.cross(S.normal(P), t); s /= np.linalg.norm(s, axis=1, keepdims=True) + 1e-12
    A, B = chart.to2d(P + s * r), chart.to2d(P - s * r); w = np.linspace(0, 2 * np.pi, 16, endpoint=False); D = np.stack([chart.to2d(P + (s * np.cos(a) + t * np.sin(a)) * r) for a in w], 1)
    return unary_union([shapely.make_valid(Polygon([A[i], A[i + 1], B[i + 1], B[i]])) for i in range(len(P) - 1)] + [shapely.make_valid(Polygon(d)) for d in D])


def thinned(p, ii, dev=.0030, far=.22):
    """Of the border steps ii (each runs from point i to i + 1) keeps longer steps (a, b) where the border is nearly straight."""
    out, k, m = [], 0, len(p)
    while k < len(ii):
        a = ii[k]; e = k
        while e + 1 < len(ii) and ii[e + 1] == ii[e] + 1:
            b = (ii[e + 1] + 1) % m; c = p[b] - p[a]; l = np.linalg.norm(c)
            if l > far or l < 1e-6: break
            q = p[ii[k + 1:e + 2]] - p[a]; q = q - np.outer(q @ c / l, c / l)
            if np.linalg.norm(q, axis=1).max() > dev: break
            e += 1
        out.append((a, (ii[e] + 1) % m)); k = e + 1
    return np.array(out).reshape(-1, 2).T


def polys(g):
    if g.is_empty: return []
    return [g] if isinstance(g, Polygon) else [p for p in getattr(g, "geoms", []) if isinstance(p, Polygon)]


def triangulate(poly, h, extra=None):
    """Even triangles inside a 2D polygon (with holes) that follow its border exactly."""
    poly = shapely.segmentize(shapely.simplify(poly, h * .012), h); rings = [np.array(poly.exterior.coords)[:-1]] + [np.array(r.coords)[:-1] for r in poly.interiors]
    x0, y0, x1, y1 = poly.bounds; gx, gy = np.meshgrid(np.arange(x0, x1 + h, h), np.arange(y0, y1 + h, h * .866)); gx = gx + (np.arange(gx.shape[0]) % 2)[:, None] * h / 2; G = np.stack([gx.ravel(), gy.ravel()], 1)
    if extra is not None and len(extra): G = np.concatenate([G[cKDTree(extra).query(G)[0] > h * .55], extra])
    G = G[shapely.contains_xy(poly.buffer(-.56 * h), G)] if len(G) else G
    for _ in range(9):
        B = np.concatenate(rings); P = np.concatenate([B, G]); T = Delaunay(P).simplices; E = np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1); have = set(map(tuple, E)); o = 0; new = []; miss = 0
        for r in rings:
            i = np.arange(len(r)) + o; j = np.roll(i, -1); m = np.array([(min(a, b), max(a, b)) not in have for a, b in zip(i, j)]); miss += m.sum(); o += len(r); q = []
            for k in range(len(r)):
                q.append(r[k])
                if m[k]: q.append((r[k] + r[(k + 1) % len(r)]) / 2)
            new.append(np.array(q))
        if not miss: break
        rings = new
    c = P[T].mean(1); T = T[shapely.contains_xy(poly, c)]; a, b, d = P[T[:, 0]], P[T[:, 1]], P[T[:, 2]]; ar = (b[:, 0] - a[:, 0]) * (d[:, 1] - a[:, 1]) - (b[:, 1] - a[:, 1]) * (d[:, 0] - a[:, 0]); T[ar < 0] = T[ar < 0][:, ::-1]; T = T[np.abs(ar) > 1e-12]
    use = np.unique(T); idx = np.full(len(P), -1); idx[use] = np.arange(len(use)); return P[use], idx[T]


def lift(poly, chart, h=.014, extra=None, sink=0.0):
    """Region of a chart to a dense mesh on the body (sink = metres below the skin, a number or a function of the chart points), counter-clockwise from outside."""
    q, F = triangulate(poly, h, extra); P = chart.to3d(q); bad = np.isnan(P[:, 0])
    if bad.any(): F = F[~bad[F].any(1)]; P[bad] = 0
    flat = np.abs(chart.to2d(P)[:, 1] if chart.kind in ("top", "front", "back") else P[:, 0]) < 2e-4; N = S.normal(P); mid = (np.abs(P[:, 0]) < 2e-4); P[mid, 0] = 0; N[mid, 0] = 0; N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-20
    fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); flip = (fn * N[F[:, 0]]).sum(1) < 0
    F = np.where(flip[:, None], F[:, ::-1], F); return P - N * (sink(q)[:, None] if callable(sink) else sink), N, F


def border(F):
    """Border edges (a, b) with the surface on their left, chained into loops."""
    e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); have = set(map(tuple, e)); nxt = {}
    for a, b in map(tuple, e):
        if (b, a) not in have: nxt.setdefault(a, []).append(b)
    loops = []
    while nxt:
        a = next(iter(nxt)); loop = [a]
        while True:
            b = nxt[loop[-1]].pop()
            if not nxt[loop[-1]]: del nxt[loop[-1]]
            if b == loop[0] or b not in nxt: break
            loop.append(b)
        if len(loop) > 2: loops.append(np.array(loop))
    return loops


SINK = .0004
def rolled(V, N, F, kind):
    """The rolled edge round every border of a panel. kind(P) gives per border point (radius, depth, floor, quiet?): the edge turns down with `radius` and runs `depth` into the
    opening. floor > 0 marks a shut line: there the painted skin runs on, SINK under the surface, `floor` past the radius, and meets its neighbour. The gap itself is a line
    (carkit.Car.line): cut into the metal it is thinner than a pixel and breaks into dots. Returns (V, N, F) for the lip and for that skin. Borders on x = 0 are left open."""
    Lv, Ln, Lf, Gv, Gn, Gf, lo, go = [], [], [], [], [], [], 0, 0
    for loop in border(F):
        p, n = V[loop], N[loop]; mid = np.abs(p[:, 0]) < 1e-6; e = np.roll(p, -1, 0) - p; L = np.linalg.norm(e, axis=1, keepdims=True); e = e / (L + 1e-12); skip = mid & np.roll(mid, -1)
        o1 = np.cross(e, n); o1 /= np.linalg.norm(o1, axis=1, keepdims=True) + 1e-12; o0 = np.roll(o1, 1, 0); s0 = np.roll(skip, 1); a, b = np.where(s0[:, None], o1, o0), np.where(skip[:, None], o0, o1); o = a + b; ln = np.linalg.norm(o, axis=1, keepdims=True) + 1e-9; o = o / ln
        o[mid, 0] = 0; o /= np.linalg.norm(o, axis=1, keepdims=True) + 1e-12; k = 1 / np.clip((o * b).sum(1, keepdims=True), .55, 1); kk = kind(p); r, d, w = [np.asarray(v, float).reshape(-1, 1) for v in kk[:3]]; plain = np.asarray(kk[3], bool) if len(kk) > 3 else np.zeros(len(p), bool)
        rows = [(p, n), (p + o * k * r * .80 - n * r * .32, n * .97 + o * .25), (p + o * k * r - n * d, n * .97 + o * .25)]; m = len(loop); i = np.arange(m)[~skip]; f = w[:, 0] > 0; shut = f & np.roll(f, -1); ii = i[shut[i]]; i = i[~shut[i]]
        for q, u in rows: Lv.append(q); Ln.append(u)
        one = plain & np.roll(plain, -1)                                            # quiet edges (windows, lamps): one strip instead of two
        for c0, c1, e in ((0, 1, ~one), (1, 2, ~one), (0, 2, one)): u = i[e[i]]; w1 = (u + 1) % m; A, B = lo + c0 * m, lo + c1 * m; Lf += [np.stack([A + u, B + w1, A + w1], 1), np.stack([A + u, B + u, B + w1], 1)]
        lo += 3 * m; ii, jj = thinned(p, ii, .0007) if len(ii) else (ii, ii)
        if len(ii): Gv += [p - o * k * .0025 - n * SINK, p + o * k * (r + w) - n * 3 * SINK]; Gn += [n, n]; Gf += [np.stack([go + ii, go + m + jj, go + jj], 1), np.stack([go + ii, go + m + ii, go + m + jj], 1)]; go += 2 * m
    def pack(v, n, f):
        if not f: return None
        v, n, f = np.concatenate(v), np.concatenate(n), np.concatenate(f); fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); flip = (fn * (n[f[:, 0]] + n[f[:, 1]] + n[f[:, 2]])).sum(1) < 0; f = np.where(flip[:, None], f[:, ::-1], f); use = np.unique(f); m = np.zeros(len(v), int); m[use] = np.arange(len(use)); return v[use], n[use], m[f]
    return pack(Lv, Ln, Lf), pack(Gv, Gn, Gf)
