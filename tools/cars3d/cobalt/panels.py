"""Panels: a region drawn in a flat chart becomes a trimmed piece of the smooth body with rolled edges.
chart = a way to look at the body (side, from above, round the nose, round the tail ...): 2D point <-> ray <-> point on the surface F = 0."""
import os, subprocess, tempfile, numpy as np, shapely
from shapely.geometry import Polygon, LineString, MultiPolygon, Point
from shapely.ops import unary_union
from scipy.spatial import Delaunay, cKDTree
from scipy.interpolate import CubicSpline
import surface as S
HERE = os.path.dirname(os.path.abspath(__file__))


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


def thin(meshes):
    """meshes: list of (V, N, F, error in metres, weight of the normals). Returns the reduced (V, N, F)."""
    if not meshes: return []
    a, b = tempfile.mktemp(), tempfile.mktemp()
    with open(a, "wb") as f:
        f.write(np.uint32(len(meshes)).tobytes())
        for V, N, F, e, w in meshes: L = (np.zeros(len(V), "u1")).tobytes(); f.write(np.array([len(V), len(F)], "<u4").tobytes() + np.array([e, w], "<f4").tobytes() + V.astype("<f4").tobytes() + N.astype("<f4").tobytes() + L + b"\0" * (-len(V) % 4) + F.astype("<u4").tobytes())
    r = subprocess.run(["node", HERE + "/thin.mjs", a, b], capture_output=True, text=True)
    if r.returncode: raise RuntimeError(r.stderr[-900:])
    q = np.fromfile(b, "<u4"); os.unlink(a); os.unlink(b); o = 0; out = []
    for V, N, F, e, w in meshes: k = q[o]; G = q[o + 1: o + 1 + 3 * k].reshape(-1, 3).astype(int); o += 1 + 3 * k; use = np.unique(G); m = np.zeros(len(V), int); m[use] = np.arange(len(use)); out.append((V[use], N[use], m[G]))
    return out


def relax(V, N, F, tol):
    """Fewer points along the borders: a border point goes when the straight edge stays within tol of every point it replaces."""
    F = [tuple(f) for f in F]; at = {}
    for i, f in enumerate(F):
        for v in f: at.setdefault(v, set()).add(i)
    alive = [True] * len(F)
    for loop in border(np.array(F)):
        n = len(loop)
        if n < 5: continue
        P = V[loop]; nx = {int(loop[i]): int(loop[(i + 1) % n]) for i in range(n)}; pv = {b: a for a, b in nx.items()}; gone = {int(v): [] for v in loop}      # points already replaced by the edge v -> next
        def dev(a, c, pts): d = V[c] - V[a]; L2 = d @ d + 1e-18; q = np.asarray(pts) - V[a]; t = np.clip(q @ d / L2, 0, 1); return np.linalg.norm(q - t[:, None] * d, axis=1).max()
        todo = True; rounds = 0
        while todo and rounds < 12:
            todo = False; rounds += 1; done = set(); order = sorted(nx, key=lambda b: dev(pv[b], nx[b], [V[b]]))
            for b in order:
                if b not in nx or b in done or len(nx) < 5: continue
                a, c = pv[b], nx[b]
                if a in done or c in done or (abs(V[a, 0]) < 1e-6) != (abs(V[c, 0]) < 1e-6) and abs(V[b, 0]) < 1e-6 or abs(V[b, 0]) < 1e-6 and not (abs(V[a, 0]) < 1e-6 and abs(V[c, 0]) < 1e-6): continue
                pts = gone[a] + [V[b]] + gone[b]
                if dev(a, c, pts) > tol or np.linalg.norm(V[c] - V[a]) > .30: continue
                for keep in ((a, c) if np.linalg.norm(V[a] - V[b]) < np.linalg.norm(V[c] - V[b]) else (c, a)):
                    ok = True; T = [i for i in at[b] if alive[i]]
                    for i in T:
                        f = F[i]
                        if keep in f: continue
                        g = [keep if v == b else v for v in f]; n0 = np.cross(V[f[1]] - V[f[0]], V[f[2]] - V[f[0]]); n1 = np.cross(V[g[1]] - V[g[0]], V[g[2]] - V[g[0]]); l0, l1 = np.linalg.norm(n0), np.linalg.norm(n1)
                        if l1 < 1e-9 or n0 @ n1 < .80 * l0 * l1 or n1 @ N[g[0]] < .5 * l1 or n1 @ N[g[1]] < .5 * l1 or n1 @ N[g[2]] < .5 * l1: ok = False; break
                    if ok: break
                if not ok: continue
                for i in T:
                    f = F[i]
                    if keep in f: alive[i] = False; continue
                    F[i] = tuple(keep if v == b else v for v in f); at[keep].add(i)
                nx[a] = c; pv[c] = a; del nx[b], pv[b]; gone[a] = pts; done |= {a, c}; todo = True
    F = np.array([f for f, k in zip(F, alive) if k]); use = np.unique(F); m = np.zeros(len(V), int); m[use] = np.arange(len(use)); return V[use], N[use], m[F]


def lift(poly, chart, h=.014, extra=None, sink=0.0):
    """Region of a chart to a dense mesh on the body (sink = metres below the skin), counter-clockwise from outside."""
    q, F = triangulate(poly, h, extra); P = chart.to3d(q); bad = np.isnan(P[:, 0])
    if bad.any(): F = F[~bad[F].any(1)]; P[bad] = 0
    flat = np.abs(chart.to2d(P)[:, 1] if chart.kind in ("top", "front", "back") else P[:, 0]) < 2e-4; N = S.normal(P); mid = (np.abs(P[:, 0]) < 2e-4); P[mid, 0] = 0; N[mid, 0] = 0; N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-20
    fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); flip = (fn * N[F[:, 0]]).sum(1) < 0
    F = np.where(flip[:, None], F[:, ::-1], F); return P - N * sink, N, F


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


def rolled(V, N, F, kind):
    """The rolled edge round every border of a panel. kind(P) gives per border point (radius, depth, floor): the edge turns down with `radius`, runs `depth` into the
    gap and, when floor > 0, ends in a dark floor `floor` wide. Returns [(V, N, F)] for the painted lip and the dark floor. Borders on x = 0 are left open."""
    Lv, Ln, Lf, Gv, Gn, Gf, lo, go = [], [], [], [], [], [], 0, 0
    for loop in border(F):
        p, n = V[loop], N[loop]; mid = np.abs(p[:, 0]) < 1e-6; e = np.roll(p, -1, 0) - p; L = np.linalg.norm(e, axis=1, keepdims=True); e = e / (L + 1e-12); skip = mid & np.roll(mid, -1)
        o1 = np.cross(e, n); o1 /= np.linalg.norm(o1, axis=1, keepdims=True) + 1e-12; o0 = np.roll(o1, 1, 0); s0 = np.roll(skip, 1); a, b = np.where(s0[:, None], o1, o0), np.where(skip[:, None], o0, o1); o = a + b; ln = np.linalg.norm(o, axis=1, keepdims=True) + 1e-9; o = o / ln
        o[mid, 0] = 0; o /= np.linalg.norm(o, axis=1, keepdims=True) + 1e-12; k = 1 / np.clip((o * b).sum(1, keepdims=True), .55, 1); r, d, w = [np.asarray(v, float).reshape(-1, 1) for v in kind(p)]
        rows = [(p, n), (p + o * k * r * .80 - n * r * .32, n * .55 + o * .83), (p + o * k * r - n * d, o)]; m = len(loop); i = np.arange(m)[~skip]; j = (i + 1) % m
        for q, u in rows: Lv.append(q); Ln.append(u)
        for c in range(2): A, B = lo + c * m, lo + (c + 1) * m; Lf += [np.stack([A + i, B + j, A + j], 1), np.stack([A + i, B + i, B + j], 1)]
        lo += 3 * m; f = (w[:, 0] > 0); ii = i[f[i] & f[(i + 1) % m]]; jj = (ii + 1) % m
        if len(ii): q0 = p + o * k * (r - .0005) - n * d * .92; Gv += [q0, q0 + o * k * w]; Gn += [n, n]; Gf += [np.stack([go + ii, go + m + jj, go + jj], 1), np.stack([go + ii, go + m + ii, go + m + jj], 1)]; go += 2 * m
    def pack(v, n, f):
        if not f: return None
        v, n, f = np.concatenate(v), np.concatenate(n), np.concatenate(f); fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); flip = (fn * (n[f[:, 0]] + n[f[:, 1]] + n[f[:, 2]])).sum(1) < 0; f = np.where(flip[:, None], f[:, ::-1], f); use = np.unique(f); m = np.zeros(len(v), int); m[use] = np.arange(len(use)); return v[use], n[use], m[f]
    return pack(Lv, Ln, Lf), pack(Gv, Gn, Gf)
