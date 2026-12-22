"""Error-bounded reduction of a dense panel. A vertex is pulled into a neighbour only when every dense point it stood for stays within three limits:
distance to the new triangle (tol), angle between the true normal and the interpolated one (ang, radians: this keeps reflections clean) and,
on a border, distance to the new border edge (edge). The angle limit is tighter on nearly flat metal, where a small error bends a wide reflection,
and looser in folds, where stripes are narrow anyway (flat = 1 switches that off). row = a number per point: points of one row (the edge of a fold) are
only pulled along that row, so a fold stays one clean line. Vertices keep the exact position and normal of the smooth surface."""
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
def _run(V, N, F, bn, bp, loop, start, size, lof, pos, fixed, mid, tol, ang, edge, steps, long, row):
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
                    if row[b] > 0 and row[a] != row[b] and bn[b] < 0: continue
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
    return F, live


def reduce(V, N, F, tol=.0009, ang=.035, edge=.0009, corner=24, long=.40, flat=1.0, fold=1.0, row=None):
    from panels import border
    V = np.ascontiguousarray(V, float); N = np.ascontiguousarray(N, float); F = np.ascontiguousarray(F, np.int32).copy(); n = len(V); bn = np.full(n, -1, np.int32); bp = bn.copy(); lof = bn.copy(); pos = bn.copy(); fixed = np.zeros(n, bool); mid = np.abs(V[:, 0]) < 1e-6; L = border(F); start, size, o = [], [], 0
    for k, l in enumerate(L):
        bn[l] = np.roll(l, -1); bp[l] = np.roll(l, 1); lof[l] = k; pos[l] = np.arange(len(l)); start.append(o); size.append(len(l)); o += len(l); e = np.roll(V[l], -1, 0) - V[l]; e /= np.linalg.norm(e, axis=1, keepdims=True) + 1e-12
        turn = np.degrees(np.arccos(np.clip((e * np.roll(e, 1, 0)).sum(1), -1, 1))); fixed[l[turn > corner]] = True; m = mid[l]; fixed[l[m & ~(np.roll(m, 1) & np.roll(m, -1))]] = True
    if flat != 1 or fold != 1:
        E = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); E = np.vstack([E, E[:, ::-1]]); k = np.linalg.norm(N[E[:, 0]] - N[E[:, 1]], axis=1) / (np.linalg.norm(V[E[:, 0]] - V[E[:, 1]], axis=1) + 1e-6); w = np.bincount(E[:, 0], minlength=n) + 1e-9; k = np.bincount(E[:, 0], k, n) / w                 # bending, radians per metre
        for _ in range(4): k = np.bincount(E[:, 0], k[E[:, 1]], n) / w
        ang = ang * np.exp(np.interp(np.log(k + 1e-6), np.log([.7, 2.0, 12.0]), np.log([flat, 1.0, fold])))
    ang = np.broadcast_to(np.asarray(ang, float), (n,)).copy(); mid = mid & (bn >= 0); G, live = _run(V, N, F, bn, bp, np.concatenate(L).astype(np.int32), np.array(start, np.int32), np.array(size, np.int32), lof, pos, fixed, mid, tol, ang, edge, np.array([.04, .1, .2, .35, .5, .65, .8, .9, 1.0]), long, np.zeros(n, np.int32) if row is None else np.asarray(row, np.int32))
    G = G[live]; use = np.unique(G); m = np.full(n, -1); m[use] = np.arange(len(use)); return V[use], N[use], m[G]
