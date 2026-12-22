"""Small building blocks: revolve, loft, tube, slab, wave. All return (V, F) counter-clockwise from outside unless said otherwise."""
import numpy as np


def grid(rows, closed=False, flip=False):
    """Rows of points (r x n x 3) joined to a skin."""
    R = np.asarray(rows, float); r, n = R.shape[:2]; k = n if closed else n - 1; i = np.arange(k); j = (i + 1) % n; F = []
    for a in range(r - 1): A, B = a * n, (a + 1) * n; F += [np.stack([A + i, A + j, B + j], 1), np.stack([A + i, B + j, B + i], 1)]
    F = np.concatenate(F); return R.reshape(-1, 3), F[:, ::-1] if flip else F


def fan(ring, centre, flip=False):
    n = len(ring); i = np.arange(n); F = np.stack([i, (i + 1) % n, np.full(n, n)], 1); return np.vstack([ring, centre]), F[:, ::-1] if flip else F


def join(*parts):
    V, F, o = [], [], 0
    for v, f in parts: V.append(v); F.append(np.asarray(f) + o); o += len(v)
    return np.concatenate(V), np.concatenate(F)


def frame(axis, up=(0, 1, 0)):
    a = np.asarray(axis, float); a = a / np.linalg.norm(a); u = np.cross(up, a); u /= np.linalg.norm(u); return u, np.cross(a, u), a


def toward(g, d):
    """Turns a consistently wound skin so that it faces direction d (or away from the point d["from"], or to d["to"])."""
    V, F = g; F = np.asarray(F); a = V[F[:, 0]]; n = np.cross(V[F[:, 1]] - a, V[F[:, 2]] - a); c = V[F].mean(1); D = c - np.asarray(d["from"]) if isinstance(d, dict) and "from" in d else np.asarray(d["to"]) - c if isinstance(d, dict) else np.asarray(d, float)[None]
    return V, (F if (n * D).sum() >= 0 else F[:, ::-1])


def revolve(profile, centre, axis, n=32, up=(0, 1, 0), turn=0.0, cap=False):
    """profile: list of (radius, along the axis), seen so that the surface looks outward/forward when the radius falls as the profile goes on."""
    u, v, a = frame(axis, up); t = np.linspace(0, 2 * np.pi, n, endpoint=False) + turn; c = np.asarray(centre, float)
    rows = [c + a * h + r * (u * np.cos(t)[:, None] + v * np.sin(t)[:, None]) for r, h in profile if r > 1e-6 or not cap]
    tip = fan(rows[-1], c + a * profile[-1][1]) if cap else None
    return tip if len(rows) == 1 else join(grid(rows, True), tip) if cap else grid(rows, True)


def tube(path, radius, n=8, caps=True):
    """A round bar along a path; radius a number or one per point."""
    P = np.asarray(path, float); r = np.broadcast_to(radius, len(P)); T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); ref = np.array([0, 1, 0.]) if abs(T[0][1]) < .9 else np.array([1., 0, 0]); rows = []
    for p, t, q in zip(P, T, r): u = np.cross(ref, t); u /= np.linalg.norm(u); v = np.cross(t, u); a = np.linspace(0, 2 * np.pi, n, endpoint=False); rows.append(p + q * (u * np.cos(a)[:, None] + v * np.sin(a)[:, None]))
    g = grid(rows, True)
    return join(g, fan(rows[0], P[0], True), fan(rows[-1], P[-1])) if caps else g


def block(centre, size, r=.006, axes=None, steps=2):
    """A box with rounded edges (superellipse in plan, rolled front and back). size = full lengths along the three axes; the last one is the short depth."""
    A = np.eye(3) if axes is None else np.asarray(axes, float); a, b, d = np.asarray(size, float) / 2; r = min(r, a * .98, b * .98); c = []
    for sx, sy, t0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        for t in np.radians(np.linspace(t0, t0 + 90, steps + 1)): c.append((sx * (a - r) + r * np.cos(t), sy * (b - r) + r * np.sin(t)))
    c = np.array(c); e = min(r, d); rows = []
    for k, z in ((1 - .9 * e / min(a, b), -d), (1, -d + e), (1, d - e), (1 - .9 * e / min(a, b), d)): q = c * k if k < 1 else c; rows.append(np.asarray(centre) + q[:, :1] * A[0] + q[:, 1:] * A[1] + z * A[2])
    V, F = join(grid(rows, True), fan(rows[0], np.asarray(centre) - d * A[2], True), fan(rows[-1], np.asarray(centre) + d * A[2])); return toward((V, F), {"from": centre})


def ellipsoid(centre, radii, n=20, m=10, power=(1, 1), axes=None):
    A = np.eye(3) if axes is None else np.asarray(axes, float); s = lambda v, p: np.sign(v) * np.abs(v) ** p; t = np.linspace(0, 2 * np.pi, n, endpoint=False); rows = []
    for ph in np.linspace(-np.pi / 2, np.pi / 2, m + 1)[1:-1]: q = np.stack([s(np.cos(ph), power[0]) * s(np.cos(t), power[1]) * radii[0], s(np.cos(ph), power[0]) * s(np.sin(t), power[1]) * radii[1], np.full(n, s(np.sin(ph), power[0]) * radii[2])], 1); rows.append(np.asarray(centre) + q @ A)
    c = np.asarray(centre, float); return toward(join(grid(rows, True), fan(rows[0], c - radii[2] * A[2], True), fan(rows[-1], c + radii[2] * A[2])), {"from": centre})
