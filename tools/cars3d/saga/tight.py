"""Reduces a dense panel with a hard limit on the angle between the true and the drawn normal, so that reflections stay clean.
It began as a copy of the Cobalt's reducer (tools/cars3d/cobalt/reduce.py) and has two things more: where the metal is nearly flat the limit on the
angle is tighter, so that no light edge moves by more than `shift` metres (see reduce), and at the end the normals of the vertices are fitted to all
dense points their triangles replaced (see fit), which about halves the error of the drawn normals for the same number of triangles. A vertex is pulled into a neighbour only when every dense point it stood for stays within three limits: distance to the
new triangle (tol), angle between the true normal and the interpolated one (ang, radians) and, on a border, distance to the new edge (edge)."""
import numpy as np
from numba import njit
CAP = 40


@njit(cache=True)
def _score(s, V, N, A, B, C, m, tol, ang, edge):
    """Error of dense point s against m triangles (1 = at the limit) and the triangle it falls into."""
    best, where = -1e9, -1; b0 = b1 = b2 = 0.0; px, py, pz = V[s]; hx = 0.0
    for i in range(m):
        a, b, c = V[A[i]], V[B[i]], V[C[i]]; ux, uy, uz = b[0] - a[0], b[1] - a[1], b[2] - a[2]; vx, vy, vz = c[0] - a[0], c[1] - a[1], c[2] - a[2]; wx, wy, wz = px - a[0], py - a[1], pz - a[2]
        uu = ux * ux + uy * uy + uz * uz; uv = ux * vx + uy * vy + uz * vz; vv = vx * vx + vy * vy + vz * vz; wu = wx * ux + wy * uy + wz * uz; wv = wx * vx + wy * vy + wz * vz; d = uu * vv - uv * uv
        if d < 1e-18: continue
        q = (vv * wu - uv * wv) / d; r = (uu * wv - uv * wu) / d; p = 1 - q - r; k = min(p, q, r)
        if k > best: best, where, b0, b1, b2 = k, i, p, q, r
    if where < 0: return 1e9, -1
    a, b, c = A[where], B[where], C[where]; lat = 0.0
    if best < 0:
        q0, q1, q2 = max(b0, 0.0), max(b1, 0.0), max(b2, 0.0); t = q0 + q1 + q2; q0 /= t; q1 /= t; q2 /= t
        for k in range(3): lat += ((b0 - q0) * V[a, k] + (b1 - q1) * V[b, k] + (b2 - q2) * V[c, k]) ** 2
        lat = np.sqrt(lat); b0, b1, b2 = q0, q1, q2
    dx = dn = nl = 0.0; n3 = np.empty(3)
    for k in range(3): dx += (V[s, k] - b0 * V[a, k] - b1 * V[b, k] - b2 * V[c, k]) ** 2; n3[k] = b0 * N[a, k] + b1 * N[b, k] + b2 * N[c, k]; nl += n3[k] * n3[k]
    nl = np.sqrt(nl) + 1e-12
    for k in range(3): dn += (n3[k] / nl - N[s, k]) ** 2
    dist = np.sqrt(max(dx - lat * lat, 0.0)); return max(dist / tol, lat / edge, np.sqrt(dn) / ang[s]), where


@njit(cache=True)
def _run(V, N, F, bn, bp, loop, start, size, lof, pos, fixed, mid, tol, ang, edge, steps, long):
    n, m = len(V), len(F); vt = np.full((n, CAP), -1, np.int32); vc = np.zeros(n, np.int32); live = np.ones(m, np.bool_); here = np.ones(n, np.bool_); head = np.full(m, -1, np.int32); nxt = np.full(n, -1, np.int32); dirty = np.ones(n, np.bool_)
    for t in range(m):
        for k in range(3): v = F[t, k]; vt[v, vc[v]] = t; vc[v] += 1
    A, B, C, T = np.empty(CAP, np.int32), np.empty(CAP, np.int32), np.empty(CAP, np.int32), np.empty(CAP, np.int32); S = np.empty(60000, np.int32); W = np.empty(60000, np.int32); bestW = np.empty(60000, np.int32); cand = np.empty(CAP * 2, np.int32); state = 12345
    for limit in steps:
        dirty[:] = True
        for sweep in range(6):
            moved = 0
            for i0 in range(n):
                state = (state * 1103515245 + 12345) & 0x7fffffff; b = (i0 * 7919 + state % 7) % n if n % 7919 else i0
                if not here[b] or fixed[b] or not dirty[b]: continue
                dirty[b] = False; nc = 0
                if bn[b] >= 0:
                    a, c = bn[b], bp[b]
                    if mid[b] and not (mid[a] and mid[c]): continue
                    if (V[a, 0] - V[c, 0]) ** 2 + (V[a, 1] - V[c, 1]) ** 2 + (V[a, 2] - V[c, 2]) ** 2 > long * long: continue
                    s0, L = start[lof[b]], size[lof[b]]; i, j = pos[c], pos[a]; worst = 0.0; d = V[a] - V[c]; d2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2] + 1e-18; k = (i + 1) % L
                    while k != j:
                        w = V[loop[s0 + k]] - V[c]; q = min(max((w[0] * d[0] + w[1] * d[1] + w[2] * d[2]) / d2, 0.0), 1.0); e = w - d * q; worst = max(worst, np.sqrt(e[0] * e[0] + e[1] * e[1] + e[2] * e[2])); k = (k + 1) % L
                    if worst > edge * limit: continue
                    cand[0] = a; cand[1] = c; nc = 2
                else:
                    for i in range(vc[b]):
                        t = vt[b, i]
                        for k in range(3):
                            v = F[t, k]
                            if v == b: continue
                            new = True
                            for j in range(nc):
                                if cand[j] == v: new = False; break
                            if new and nc < 2 * CAP: cand[nc] = v; nc += 1
                ns = 1; S[0] = b
                for i in range(vc[b]):
                    s = head[vt[b, i]]
                    while s >= 0 and ns < 59990: S[ns] = s; ns += 1; s = nxt[s]
                best, take, bm = 1e18, -1, 0
                for ic in range(nc):
                    a = cand[ic]; mm = 0; ok = True; shared = 0
                    if vc[a] + vc[b] - 2 > CAP - 2: continue
                    for i in range(vc[b]):
                        t = vt[b, i]
                        if F[t, 0] == a or F[t, 1] == a or F[t, 2] == a: shared += 1; continue
                        x, y, z = F[t]; x = a if x == b else x; y = a if y == b else y; z = a if z == b else z; e, f = V[y] - V[x], V[z] - V[x]; gx, gy, gz = e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]; gl = np.sqrt(gx * gx + gy * gy + gz * gz)
                        if gl < 1e-9: ok = False; break
                        for v in (x, y, z):
                            if (gx * N[v, 0] + gy * N[v, 1] + gz * N[v, 2]) < .55 * gl: ok = False
                        if not ok: break
                        A[mm], B[mm], C[mm], T[mm] = x, y, z, t; mm += 1
                    if not ok or mm == 0 or shared == 0 or shared > 2: continue
                    # the only common neighbours may be the tips of the shared triangles
                    common = 0
                    for i in range(vc[b]):
                        t = vt[b, i]
                        for k in range(3):
                            v = F[t, k]
                            if v == b or v == a: continue
                            isn = False
                            for j in range(vc[a]):
                                r = vt[a, j]
                                if F[r, 0] == v or F[r, 1] == v or F[r, 2] == v: isn = True; break
                            if isn: common += 1
                    if common != (2 * shared if bn[b] < 0 else common) and common > 2 * shared: continue
                    err = 0.0; stop = min(best, limit)
                    for i in range(ns):
                        e, w = _score(S[i], V, N, A, B, C, mm, tol, ang, edge); W[i] = w
                        if e > err: err = e
                        if err > stop: break
                    if err <= stop and err < best: best, take, bm = err, a, mm; bestW[:ns] = W[:ns]
                if take < 0: continue
                a = take; mm = 0
                for i in range(vc[b]):
                    t = vt[b, i]; head[t] = -1
                    if F[t, 0] == a or F[t, 1] == a or F[t, 2] == a:
                        live[t] = False
                        for k in range(3):
                            v = F[t, k]
                            if v == b: continue
                            for j in range(vc[v]):
                                if vt[v, j] == t: vt[v, j] = vt[v, vc[v] - 1]; vc[v] -= 1; break
                    else:
                        for k in range(3):
                            if F[t, k] == b: F[t, k] = a
                        vt[a, vc[a]] = t; vc[a] += 1; T[mm] = t; mm += 1
                for i in range(ns): t = T[bestW[i]]; nxt[S[i]] = head[t]; head[t] = S[i]
                here[b] = False; vc[b] = 0; moved += 1
                if bn[b] >= 0: x, y = bp[b], bn[b]; bn[x] = y; bp[y] = x
                for i in range(vc[a]):
                    t = vt[a, i]
                    for k in range(3): dirty[F[t, k]] = True
            if moved < 2: break
    return F, live, head, nxt


def reduce(V, N, F, L, tol=.0009, ang=.035, edge=.0009, corner=24, long=.40, polish=True, shift=.013, least=.0030):
    """L: the border loops of F as lists of vertex numbers. ang is the limit where the metal bends; where it is nearly flat a small angle already moves
    a reflection by centimetres, so there the limit shrinks: no light edge may move by more than about `shift` metres (but never below `least` radians)."""
    V = np.ascontiguousarray(V, float); N = np.ascontiguousarray(N, float); F = np.ascontiguousarray(F, np.int32).copy(); n = len(V); bn = np.full(n, -1, np.int32); bp = bn.copy(); lof = bn.copy(); pos = bn.copy(); fixed = np.zeros(n, bool); mid = np.abs(V[:, 0]) < 1e-6; start, size, o = [], [], 0
    for k, l in enumerate(L):
        bn[l] = np.roll(l, -1); bp[l] = np.roll(l, 1); lof[l] = k; pos[l] = np.arange(len(l)); start.append(o); size.append(len(l)); o += len(l); e = np.roll(V[l], -1, 0) - V[l]; e /= np.linalg.norm(e, axis=1, keepdims=True) + 1e-12
        turn = np.degrees(np.arccos(np.clip((e * np.roll(e, 1, 0)).sum(1), -1, 1))); fixed[l[turn > corner]] = True; m = mid[l]; fixed[l[m & ~(np.roll(m, 1) & np.roll(m, -1))]] = True
    e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); k = np.linalg.norm(N[e[:, 0]] - N[e[:, 1]], axis=1) / (np.linalg.norm(V[e[:, 0]] - V[e[:, 1]], axis=1) + 1e-9); bend, cnt = np.zeros(n), np.zeros(n)
    for c in (0, 1): np.add.at(bend, e[:, c], k * k); np.add.at(cnt, e[:, c], 1)
    ang = np.clip(shift * np.sqrt(bend / np.maximum(cnt, 1)), least, ang)
    mid = mid & (bn >= 0); G, live, head, nxt = _run(V, N, F, bn, bp, np.concatenate(L).astype(np.int32), np.array(start, np.int32), np.array(size, np.int32), lof, pos, fixed, mid, tol, ang, edge, np.array([.04, .1, .2, .35, .5, .65, .8, .9, 1.0]), long)
    M = fit(V, N, G, live, head, nxt, bn >= 0, np.abs(V[:, 0]) < 1e-6) if polish else N
    G = G[live]; use = np.unique(G); m = np.full(n, -1); m[use] = np.arange(len(use)); return V[use], M[use], m[G]


def fit(V, N, F, live, head, nxt, border, mid, rounds=8):
    """Vertex normals that serve the whole triangle: instead of the true normal at each corner (all errors on one side), the corner normals
    are solved so that the interpolated normal is as close as possible to the true ones of every dense point the triangle replaced. The largest
    error falls to about half at the same number of triangles. Borders count more, so that neighbours still agree across a shut line."""
    from scipy.sparse import coo_matrix, diags
    from scipy.sparse.linalg import splu
    S, T = [], []
    for t in np.nonzero(live)[0]:
        s = head[t]
        while s >= 0: S.append(s); T.append(t); s = nxt[s]
    if not S: return N
    S, T = np.array(S), np.array(T); A, B, C = (V[F[T, k]] for k in range(3)); u, v, w = B - A, C - A, V[S] - A
    uu, uv, vv, wu, wv = (u * u).sum(1), (u * v).sum(1), (v * v).sum(1), (w * u).sum(1), (w * v).sum(1); d = uu * vv - uv * uv + 1e-24; q, r = (vv * wu - uv * wv) / d, (uu * wv - uv * wu) / d
    b = np.clip(np.stack([1 - q - r, q, r], 1), 0, 1); b /= b.sum(1, keepdims=True)
    use = np.unique(F[live]); at = np.full(len(V), -1); at[use] = np.arange(len(use)); k, m = len(S), len(use)
    M = coo_matrix((np.concatenate([b.ravel(), np.ones(m)]), (np.concatenate([np.repeat(np.arange(k), 3), k + np.arange(m)]), np.concatenate([at[F[T]].ravel(), np.arange(m)]))), shape=(k + m, m)).tocsr()
    want = np.concatenate([N[S], N[use]]); base = np.concatenate([np.where(border[S], 3., 1.), np.where(border[use], 3., 1.)]); x = N[use].copy(); g = np.ones(k + m)
    for _ in range(rounds):                                     # weights grow with the error: close to the smallest possible maximum
        W = diags(base * g); x = splu((M.T @ W @ M).tocsc()).solve(M.T @ (W @ want)); x[mid[use], 0] = 0; x /= np.linalg.norm(x, axis=1, keepdims=True); y = M @ x; y /= np.linalg.norm(y, axis=1, keepdims=True); e = np.linalg.norm(y - want, axis=1) * np.sqrt(base); g = g * (.35 + e / (np.percentile(e, 90) + 1e-9)); g /= g.mean()
    out = N.copy(); out[use] = x; REPORT.append(np.degrees(np.linalg.norm(y - want, axis=1))); return out

REPORT = []                                                     # errors in degrees, for the build log
