"""Panels on the body surface. A chart maps two flat coordinates (about metres) to a ray that meets the surface once; a panel is a flat
polygon in a chart. It is sampled densely, lifted onto the surface with the exact normals, then reduced by meshoptimizer with an error
limit. Its border gets a rolled lip: that is what makes the shut lines and the openings real."""
import os, struct, subprocess, tempfile
import numpy as np, shapely
from shapely.geometry import Polygon, LineString, MultiPolygon, Point
from shapely.ops import unary_union
from scipy.spatial import Delaunay, cKDTree
from scipy.interpolate import splprep, splev
import shape, tight
HERE = os.path.dirname(os.path.abspath(__file__)); NPM = os.environ.get("CARS3D_NPM", "/tmp/L/v")


class Chart:
    def __init__(self, kind, c, r): self.kind, self.c, self.r = kind, np.array(c, float), r
    def ray(self, q):
        q = np.asarray(q, float); n = len(q)
        if self.kind == "side":                          # around a line along the car: u = z, v = angle
            a = q[:, 1] / self.r; return np.stack([np.full(n, self.c[0]), np.full(n, self.c[1]), q[:, 0]], 1), np.stack([np.cos(a), np.sin(a), 0 * a], 1), .1, 1.4, 1
        if self.kind == "top": return np.stack([q[:, 0], np.full(n, 1.62), q[:, 1]], 1), np.tile([0., -1, 0], (n, 1)), 0, 1.3, -1
        a, b = q[:, 0] / self.r, q[:, 1] / self.r; s = 1 if self.kind == "front" else -1     # from a point inside the nose or the tail
        return np.tile(self.c, (n, 1)), np.stack([np.sin(a) * np.cos(b), np.sin(b), s * np.cos(a) * np.cos(b)], 1), .2, 1.7, 1
    def flat(self, P):
        P = np.asarray(P, float).reshape(-1, 3); d = P - self.c
        if self.kind == "side": return np.stack([P[:, 2], np.arctan2(d[:, 1], d[:, 0]) * self.r], 1)
        if self.kind == "top": return P[:, [0, 2]].copy()
        s = 1 if self.kind == "front" else -1; return np.stack([np.arctan2(d[:, 0], s * d[:, 2]), np.arctan2(d[:, 1], np.hypot(d[:, 0], d[:, 2]))], 1) * self.r
    def lift(self, q, f=shape.body):
        O, D, t0, t1, way = self.ray(q); n = len(O); T = np.linspace(t0, t1, 28); val = np.stack([f(O + D * t) for t in T], 1)
        out = val > 0; k = np.full(n, 0)
        if way > 0: inside = ~out; k = len(T) - 1 - np.argmax(inside[:, ::-1], 1); lo, hi = T[k], T[np.minimum(k + 1, len(T) - 1)]          # last point inside, going out
        else: k = np.argmax(~out, 1); lo, hi = T[k], T[np.maximum(k - 1, 0)]                                                               # first point inside, going in
        for _ in range(26): m = (lo + hi) / 2; g = f(O + D * m[:, None]) > 0; hi = np.where(g, m, hi); lo = np.where(g, lo, m)
        return O + D * ((lo + hi) / 2)[:, None]

SIDE = Chart("side", (.12, .75, 0), .72); FRONT = Chart("front", (0, .50, 1.05), 1.05); REAR = Chart("rear", (0, .78, -1.15), .98); TOP = Chart("top", (0, 0, 0), 1)


def levels(chart, ys, above=(), n=70, umax=1.25):
    """Rows for Skin that run at constant heights ys over the front or the rear, so that folds along the bumper stay straight;
    `above`: further rows at these distances over the last one."""
    uu = np.linspace(0, umax, n); a = uu / chart.r; s = 1 if chart.kind == "front" else -1; T = []
    for y in ys:
        D = np.stack([np.sin(a), 0 * a, s * np.cos(a)], 1); O = np.tile([0, y, chart.c[2]], (n, 1)); t = np.linspace(.2, 1.7, 40); ins = np.stack([shape.body(O + D * k) < 0 for k in t], 1); i = np.clip(len(t) - 1 - np.argmax(ins[:, ::-1], 1), 0, len(t) - 2); lo, hi = t[i], t[i + 1]
        for _ in range(22): m = (lo + hi) / 2; g = shape.body(O + D * m[:, None]) > 0; hi = np.where(g, m, hi); lo = np.where(g, lo, m)
        T.append(np.arctan2(y - chart.c[1], lo) * chart.r)
    T = np.array(T)
    def rows(u, base=False):
        v = np.stack([np.interp(u, uu, r) for r in T], 1)
        return v[:, len(T) // 2] if base else np.concatenate([v] + [v[:, -1:] + d for d in above], 1)
    return rows

def smooth(P, s=.0008, step=.008, closed=False):
    """Smooth curve through measured points (n, 2 or 3): spline that may miss each point by about s metres."""
    P = np.asarray(P, float)
    if len(P) < 3:
        n = max(2, int(np.linalg.norm(P[-1] - P[0]) / step)); return P[0] + (P[-1] - P[0]) * np.linspace(0, 1, n + 1)[:, None]
    L = np.linalg.norm(np.diff(P, axis=0), axis=1).sum(); w = np.ones(len(P))
    if not closed: w[[0, -1]] = 20
    tck, _ = splprep(P.T, w=w / s, s=len(P), k=min(3, len(P) - 1), per=closed); return np.stack(splev(np.linspace(0, 1, max(8, int(L / step))), tck), 1)

def outline(*segs, r=0, s=.0008):
    """Closed polygon from smooth segments that meet in corners; r rounds the corners."""
    q = np.concatenate([smooth(x, s) for x in segs]); p = Polygon(q).buffer(0)
    if p.geom_type != "Polygon": p = max(p.geoms, key=lambda g: g.area)
    return rounded(p, r) if r else p
def rounded(p, r): return p.buffer(-r, quad_segs=6).buffer(2 * r, quad_segs=6).buffer(-r, quad_segs=6)
def polys(p): return [g for g in (p.geoms if hasattr(p, "geoms") else [p]) if g.geom_type == "Polygon" and g.area > 2e-6]


JOBS = []                                                # every panel waits here, one meshoptimizer run reduces them all
class Skin:
    """A panel: poly in a chart, moved by `off` metres along the normal (a number, or a function of flat points and their distance to the border)."""
    def __init__(self, chart, poly, material, name, off=0., grid=(.012, .012), err=.0005, nw=.010, rows=None, edge=.007, f=shape.body, flip=False, ang=None, keep=False):
        """rows(u) -> v of every row at station u: keeps the vertices in lines along a crease; ang: hard limit for the angle of the normals (radians, or a function of the points); keep: the grid is final, for patches whose shade changes inside"""
        self.name, self.material, self.err, self.nw, self.ang = name, material, err, nw, ang
        poly = poly.segmentize(edge); B = np.concatenate([np.array(r.coords)[:-1] for r in [poly.exterior, *poly.interiors]])
        B = B[np.unique(np.round(B * 2e4), axis=0, return_index=True)[1]]
        x0, y0, x1, y1 = poly.bounds; gx, gy = np.meshgrid(np.arange(x0 + grid[0] / 2, x1, grid[0]), np.arange(y0 + grid[1] / 2, y1, grid[1])); gx[1::2] += grid[0] / 2; G = np.stack([gx.ravel(), gy.ravel()], 1)
        if rows is not None: uu = np.arange(x0 + grid[0] / 2, x1, grid[0]); vv = rows(uu); G = np.stack([np.repeat(uu, vv.shape[1]), vv.ravel()], 1)
        core = poly.buffer(-.6 * edge); G = G[shapely.contains_xy(core, G[:, 0], G[:, 1])] if not core.is_empty else G[:0]
        q = np.concatenate([B, G]); T = Delaunay(q if rows is None else np.stack([q[:, 0], q[:, 1] - rows(q[:, 0], True)], 1)).simplices; c = q[T].mean(1); T = T[shapely.contains_xy(poly, c[:, 0], c[:, 1])]
        a = q[T]; ar = (a[:, 1, 0] - a[:, 0, 0]) * (a[:, 2, 1] - a[:, 0, 1]) - (a[:, 1, 1] - a[:, 0, 1]) * (a[:, 2, 0] - a[:, 0, 0]); T = T[np.abs(ar) > 1e-9]
        P = chart.lift(q, f); N = shape.normal(P, f=f)
        if not np.isscalar(off): off = np.asarray(off(q, shapely.distance(poly.boundary, shapely.points(q))))[:, None]
        P = P + N * off; fn = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); back = (fn * N[T].mean(1)).sum(1) < 0; T[back] = T[back][:, ::-1]
        if not np.isscalar(off):                         # a dish has its own normals
            fn = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); N = np.zeros_like(P)
            for k in range(3): np.add.at(N, T[:, k], fn)
            N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-20
        self.V, self.N, self.F = (P, -N, T[:, ::-1]) if flip else (P, N, T); keep or JOBS.append(self)      # flip: a lining, seen from inside

    def loops(self):
        e = np.concatenate([self.F[:, [0, 1]], self.F[:, [1, 2]], self.F[:, [2, 0]]]); rev = {(b, a) for a, b in e.tolist()}; nxt = {}
        for a, b in e.tolist():
            if (a, b) not in rev: nxt.setdefault(a, []).append(b)
        out = []
        while nxt:
            a = next(iter(nxt)); L = [a]
            while a in nxt:
                b = nxt[a].pop()
                if not nxt[a]: del nxt[a]
                a = b
                if a == L[0]: break
                L.append(a)
            if len(L) > 2: out.append(np.array(L))
        return out

    def edge(self, L):
        """points, normals, outward directions (in the surface) along a border loop, and which edges lie on the middle line"""
        P, N = self.V[L], self.N[L]; mid = np.abs(P[:, 0]) < 1e-4; on = mid & np.roll(mid, -1)
        t = np.roll(P, -1, 0) - P; t /= np.linalg.norm(t, axis=1, keepdims=True) + 1e-12; a = np.roll(t, 1, 0); m = t + a; m = np.where(on[:, None], a, np.where(np.roll(on, 1)[:, None], t, m)); m /= np.linalg.norm(m, axis=1, keepdims=True) + 1e-9
        o = np.cross(m, N); o[mid, 0] = 0; o /= np.linalg.norm(o, axis=1, keepdims=True) + 1e-12; c = np.clip((m * t).sum(1), .5, 1); return P, N, np.where((on & np.roll(on, 1))[:, None], [[1., 0, 0]], o / np.where(on, 1, c)[:, None]), on

def reduce_all():
    for j in [j for j in JOBS if getattr(j, "ang", None)]: JOBS.remove(j); j.V, j.N, j.F = tight.reduce(j.V, j.N, j.F, j.loops(), j.err, j.ang(j.V) if callable(j.ang) else j.ang, j.err)
    if not JOBS: return
    buf = [struct.pack("<i", len(JOBS))]
    for j in JOBS: buf += [struct.pack("<iiff", len(j.V), j.F.size, j.err, j.nw), j.V.astype("<f4").tobytes(), j.N.astype("<f4").tobytes(), j.F.astype("<u4").tobytes()]
    d = tempfile.mkdtemp(); open(d + "/i", "wb").write(b"".join(buf)); subprocess.run(["node", HERE + "/reduce.mjs", d + "/i", d + "/o"], check=True, env=dict(os.environ, CARS3D_NPM=NPM)); b = open(d + "/o", "rb").read(); o = 0
    for j in JOBS:
        n, = struct.unpack_from("<i", b, o); F = np.frombuffer(b, "<u4", n, o + 4).reshape(-1, 3).astype(int); o += 4 + 4 * n; u, i = np.unique(F, return_inverse=True); j.V, j.N, j.F = j.V[u], j.N[u], i.reshape(-1, 3)
        fn = np.cross(j.V[j.F[:, 1]] - j.V[j.F[:, 0]], j.V[j.F[:, 2]] - j.V[j.F[:, 0]]); back = (fn * j.N[j.F].sum(1)).sum(1) < 0; j.F[back] = j.F[back][:, ::-1]      # slivers that folded over
    JOBS.clear()


class Loose:
    """A ready mesh that also goes through the reducer."""
    def __init__(self, V, F, err, nw=0.): self.V, self.N, self.F, self.err, self.nw = np.asarray(V, float), np.zeros((len(V), 3)), np.asarray(F), err, nw; JOBS.append(self)

def strip(rings, closed=True, cap=False):
    """Quads between rings of points: list of (V, N) with equal counts. Turning direction: ring k+1 lies to the right of ring k."""
    n = len(rings[0][0]); V = np.concatenate([r[0] for r in rings]); N = np.concatenate([r[1] for r in rings]); F = []; i = np.arange(n if closed else n - 1); j = (i + 1) % n
    for k in range(len(rings) - 1): a, b = k * n, (k + 1) * n; F += [np.stack([a + i, b + i, b + j], 1), np.stack([a + i, b + j, a + j], 1)]
    return V, N, np.concatenate(F)

def thin(P, tol, keep):
    """Which points of a closed line are needed so that it moves by less than tol."""
    n = len(P); use = keep.copy()
    if use.sum() < 2: use[0] = True; use[np.argmax(np.linalg.norm(P - P[0], axis=1))] = True
    todo = list(zip(np.nonzero(use)[0], np.r_[np.nonzero(use)[0][1:], np.nonzero(use)[0][0] + n]))
    while todo:
        a, b = todo.pop()
        if b - a < 2: continue
        k = np.arange(a + 1, b); d = P[b % n] - P[a % n]; q = P[k % n] - P[a % n]; h = np.linalg.norm(q - np.outer(np.clip(q @ d / (d @ d + 1e-18), 0, 1), d), axis=1); m = h.argmax()
        if h[m] > tol: use[k[m] % n] = True; todo += [(a, k[m]), (k[m], b)]
    return use

def lip(skin, r=.0024, depth=.010, tol=.0006, one=False, flat=False, shut=None):
    """Rolled edge along every border of a panel, except along the middle line where the other half follows, and along the shut lines (tree of points `shut`), which are closed.
    flat: the edge is shaded like the panel. It is thinner than a pixel: turned toward the low sun it glints as a row of dots."""
    out = []
    for L in skin.loops():
        P, N, o, on = skin.edge(L)
        if shut is not None: q = shut.query(P)[0] < .0045; on = on | (q & np.roll(q, -1))
        ends = on | np.roll(on, 1); use = thin(P, tol, ends); P, N, o, on = P[use], N[use], o[use], on[use]; u = o / (np.linalg.norm(o, axis=1, keepdims=True) + 1e-12); e = P + o * r - N * r; u = N if flat else u; dp = depth(P)[:, None] if callable(depth) else depth; rings = [(P, N), (e - N * (dp - r), u)] if one else [(P, N), (e, u), (e - N * (dp - r), u)]      # one: a single quad, enough inside a shut line
        if not on.any(): out.append(strip(rings)); continue
        k = int(np.nonzero(on)[0][0]) + 1; o_ = np.roll(on, -k); i = np.roll(np.arange(len(P)), -k); start = 0                       # open chains between the edges on the middle line
        for j in range(len(P)):
            if o_[j]:
                c = i[start:j + 1]; start = j + 1
                if len(c) > 1: out.append(strip([(a[c], b[c]) for a, b in rings], closed=False))
    return out

def zipper(a, b):
    """Closes the slot between two closed loops (points, normals) that run beside each other."""
    P, N = a; Q, M = b
    k = np.linalg.norm(Q - P[0], axis=1).argmin(); Q, M = np.roll(Q, -k, 0), np.roll(M, -k, 0)
    if ((Q[1:4] - Q[0]).sum(0) * (P[1:4] - P[0]).sum(0)).sum() < 0: Q, M = np.roll(Q[::-1], 1, 0), np.roll(M[::-1], 1, 0)
    n, m = len(P), len(Q); s, t = [np.r_[0, np.cumsum(np.linalg.norm(np.roll(x, -1, 0) - x, axis=1))] for x in (P, Q)]; s, t = s / s[-1], t / t[-1]; i = j = 0; F = []
    while i < n or j < m:
        if j == m or (i < n and s[i + 1] <= t[j + 1]): F.append((i % n, (i + 1) % n, n + j % m)); i += 1
        else: F.append((i % n, n + (j + 1) % m, n + j % m)); j += 1
    V, N, F = np.concatenate([P, Q]), np.concatenate([N, M]), np.array(F); fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); w = (fn * N[F].sum(1)).sum(1) < 0; F[w] = F[w][:, ::-1]; return V, N, F

def sweep(C, up, prof, closed=False, caps=True, scale=None, open_=False):
    """A bar along the points C (n, 3). up (n, 3) = direction of the profile's second axis. prof (m, 2) runs counter-clockwise;
    open_ leaves out its last side, the one nobody sees."""
    C = np.asarray(C, float); n = len(C); t = np.gradient(C, axis=0) if not closed else np.roll(C, -1, 0) - np.roll(C, 1, 0); t /= np.linalg.norm(t, axis=1, keepdims=True)
    up = np.broadcast_to(np.asarray(up, float), C.shape); s = np.cross(up, t); s /= np.linalg.norm(s, axis=1, keepdims=True); u = np.cross(t, s); m = len(prof); k = np.ones((n, 1)) if scale is None else np.asarray(scale, float).reshape(n, -1)
    V = (C[:, None] + s[:, None] * (prof[None, :, :1] * k[:, None, :1]) + u[:, None] * (prof[None, :, 1:] * k[:, None, -1:])).reshape(-1, 3); F = []
    i, j = np.meshgrid(np.arange(n if closed else n - 1), np.arange(m - 1 if open_ else m), indexing="ij"); a = (i * m + j).ravel(); b = (i * m + (j + 1) % m).ravel(); c = (((i + 1) % n) * m + j).ravel(); d = (((i + 1) % n) * m + (j + 1) % m).ravel()
    F = np.concatenate([np.stack([a, b, d], 1), np.stack([a, d, c], 1)])
    if caps and not closed:
        q = np.arange(1, m - 1); F = np.concatenate([F, np.stack([0 * q, q + 1, q], 1), (n - 1) * m + np.stack([0 * q, q, q + 1], 1)])
    return V, F

def lathe(prof, n=32, axis="x"):
    """Turn (along, radius) points around the X axis."""
    a = np.arange(n) * 2 * np.pi / n; p = np.asarray(prof, float); m = len(p); V = np.stack([np.repeat(p[None, :, 0], n, 0), p[None, :, 1] * np.cos(a)[:, None], p[None, :, 1] * np.sin(a)[:, None]], -1).reshape(-1, 3)
    i, j = np.meshgrid(np.arange(n), np.arange(m - 1), indexing="ij"); A = (i * m + j).ravel(); B = A + 1; C = (((i + 1) % n) * m + j).ravel(); D = C + 1; return V, np.concatenate([np.stack([A, D, B], 1), np.stack([A, C, D], 1)])

def rbox(c, h, r=.004, n=1):
    """Box with rounded edges: centre, half sizes, radius."""
    import trimesh; c, h = np.asarray(c, float), np.asarray(h, float); r = min(r, h.min() * .98)
    a = np.linspace(0, np.pi / 2, n + 1); pts = []
    for sx in (-1, 1):
        for sy in (-1, 1):
            for sz in (-1, 1):
                for i in a:
                    for j in a: pts.append(((h - r) + r * np.array([np.cos(i) * np.cos(j), np.cos(i) * np.sin(j), np.sin(i)])) * [sx, sy, sz])
    m = trimesh.convex.convex_hull(np.unique(np.round(pts, 6), axis=0)); return m.vertices + c, m.faces
