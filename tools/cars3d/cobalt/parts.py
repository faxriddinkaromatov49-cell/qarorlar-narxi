# ───────────────────────── glass ─────────────────────────
def pane(chart, poly, material, sink, h=.03, err=.0008, w=.006):
    for p in polys(poly):
        if p.area < 2e-4: continue
        V, N, F = lift(p, chart, h, sink=sink); V, N, F = thin([(V, N, F, err, w)])[0]; car.add(material, material, V, F, N, mirror=True)
def glazed(chart, outline, frame_w, sink=.0045, over=.010):
    """Black border under the body edge, clear pane inside it."""
    clear = outline.buffer(-frame_w, join_style="round").buffer(-.010).buffer(.010); clip = half.get(chart.kind); a, b = outline.buffer(over, join_style="mitre").difference(clear), clear
    if clip is not None: a, b = a.intersection(clip), b.intersection(clip)
    pane(chart, a, "gloss-black", sink, .022); pane(chart, b, "glass", sink, .035); return clear
def mirrored(chart, *curves): q = np.concatenate([chart.to2d(c) for c in curves]); m = q * [1, -1]; return shapely.make_valid(Polygon(np.vstack([q, m[::-1]])))
SCREEN = mirrored(TOP, L.BONNET_REAR[::-1] - [0, 0, .030], L.SCREEN_SIDE, L.SCREEN_TOP); screen_clear = glazed(TOP, SCREEN, .030)
REAR = mirrored(TOP, L.REAR_TOP[::-1], L.REAR_SIDE, L.REAR_LOW); rear_clear = glazed(TOP, REAR, .026)
w_all = Polygon(L.WINDOWS); clear_f = w_all.intersection(box(-.055, .5, 2, 2)).buffer(-.013).buffer(-.012).buffer(.012); clear_r = w_all.intersection(box(-.985, .5, -.240, 2)).buffer(-.013).buffer(-.012).buffer(.012)
pane(SIDE, w_all.buffer(.010, join_style="mitre").difference(clear_f).difference(clear_r), "gloss-black", .0045, .02); pane(SIDE, clear_f, "glass", .0045); pane(SIDE, clear_r, "glass", .0045)
say("glass", car.triangles())

# ───────────────────────── wheels ─────────────────────────
TY = S.TYRE; n = 40
V, F = revolve([(.205, -.080), (.262, -.0975), (.303, -.086), (TY - .001, -.060), (TY, -.030), (TY - .007, -.026), (TY, -.022), (TY, .022), (TY - .007, .026), (TY, .030), (TY - .001, .060), (.303, .086), (.268, .0975), (.236, .0945), (.232, .0905), (.206, .086)], (0, 0, 0), (1, 0, 0), n); car.add("tyre", "rubber", V, F, wheel=True, angle=40)
V, F = revolve([(.206, .088), (.200, .0895), (.1935, .083), (.187, .060), (.180, -.050)], (0, 0, 0), (1, 0, 0), n); car.add("rim", "rim", V, F, wheel=True, angle=50)
def spoke(a):
    """One slim spoke: a flat bright face with rolled edges and sloping sides, bowed outward."""
    rows = []; R = np.array([.040, .085, .135, .188]); X = np.array([.0610, .0690, .0745, .0770]); Wd = np.array([.0092, .0088, .0098, .0128]); D = np.array([.030, .026, .022, .018])
    for r, x, wd, d in zip(R, X, Wd, D): rows.append([(x - d, r, -wd * .55), (x - .004, r, -wd), (x, r, -wd * .62), (x, r, wd * .62), (x - .004, r, wd), (x - d, r, wd * .55)])
    q = np.array(rows, float); c, s = np.cos(a), np.sin(a); q = np.stack([q[..., 0], q[..., 1] * c - q[..., 2] * s, q[..., 1] * s + q[..., 2] * c], -1); return grid(q)
sp = join(*[spoke(np.radians(30 * k + (4.2 if k % 2 else -4.2) + 90)) for k in range(12)]); car.add("spokes", "rim", *sp, wheel=True, angle=35)
V, F = revolve([(.052, .045), (.052, .0595), (.047, .0640), (.030, .0655), (.029, .0700), (.0, .0720)], (0, 0, 0), (1, 0, 0), 24, cap=True); car.add("hub", "rim", V, F, wheel=True, angle=30)
for k in range(4): a = np.radians(45 + 90 * k); car.add("nut", "disc", *revolve([(.0085, .055), (.0085, .0700), (.0055, .0725), (0, .0725)], (0, .0395 * np.cos(a) * 1.0, .0395 * np.sin(a)), (1, 0, 0), 6, cap=True), wheel=True, angle=30)
V, F = revolve([(.128, .018), (.128, .026), (.060, .028), (.058, .040), (.0, .040)], (0, 0, 0), (1, 0, 0), 28, cap=True); car.add("disc", "disc", V, F, wheel=True)
V, F = revolve([(.186, .010), (.0, .010)], (0, 0, 0), (1, 0, 0), 24, cap=True); car.add("well", "gap", V, F, wheel=True)
say("wheels", car.triangles())

# ───────────────────────── dark wheel wells and floor ─────────────────────────
for c in (S.AXLE_F, S.AXLE_R):
    q = L.arch(c, .012); q[[0, -1], 1] = under(c) + .02; q = q[::3] if len(q) % 3 == 1 else np.vstack([q[::3], q[-1:]]); xo = SIDE.to3d(np.maximum(q, [-9, .30]))[:, 0] - .030; rows = [np.stack([np.full(len(q), .50) if k else xo, q[:, 1], q[:, 0]], 1) for k in (0, 1)]
    V, F = grid(rows); car.add("well", "gap", V, F[:, ::-1], mirror=True); ring = rows[1]; V, F = fan(ring, [.50, .30, c]); car.add("well", "gap", V, F[:-1], mirror=True)
z = np.linspace(-2.02, 2.05, 24); x = np.where(np.abs(z - S.AXLE_F) < .40, .50, np.where(np.abs(z - S.AXLE_R) < .40, .50, .76)); x[[0, -1]] = .60; y = under(z) + .012
rows = [np.stack([x, y, z], 1), np.stack([np.zeros(len(z)), y, z], 1)]; V, F = grid(rows); fn = np.cross(V[F[0, 1]] - V[F[0, 0]], V[F[0, 2]] - V[F[0, 0]]); car.add("floor", "gap", V, F if fn[1] < 0 else F[:, ::-1], mirror=True)

# ───────────────────────── openings with a back: grille, intake, lamps ─────────────────────────
def on_face(pts, step=.012, sink=0.0): P = FACE.to3d(smooth(pts, step)); return P - S.normal(P) * sink
def match(curve, n): d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(curve, axis=0), axis=1))]); return np.stack([np.interp(np.linspace(0, d[-1], n), d, curve[:, k]) for k in range(curve.shape[1])], 1)
def corner_match(outer, inner, step=.022):
    """Same number of points between matching corners of two outlines (lists with "c" marks)."""
    def parts(o): i = [0] + [k for k, p in enumerate(o) if p[-1] == "c"] + [len(o) - 1]; return [smooth([tuple(q[:2]) for q in o[a:b + 1]], .004) for a, b in zip(i[:-1], i[1:])]
    A, B = parts(outer), parts(inner); X, Y = [], []
    for a, b in zip(A, B): n = max(2, int(np.linalg.norm(np.diff(a, axis=0), axis=1).sum() / step) + 1); X.append(match(a, n)[:-1]); Y.append(match(b, n)[:-1])
    return np.vstack(X + [A[-1][-1:]]), np.vstack(Y + [B[-1][-1:]])
def chrome_frame(outer, inner, high=.0075, deep=.022):
    a, b = corner_match(outer, inner); f = lambda k, up: (lambda P: P + S.normal(P) * up)(FACE.to3d(a * (1 - k) + b * k)); rows = [f(0, -.006), f(.02, .002), f(.16, high), f(.55, high * .92), f(.90, high * .3), f(1, -.004), f(1, -deep)]
    V, F = grid(rows); ok = (V[F][:, :, 0] > -.02).any(1); car.add("chrome", "chrome", np.maximum(V, [-.0, -9, -9]) if False else V, F, mirror=False, angle=34); return b
def clip_half(name_from):
    """Cuts everything added since index name_from at x = 0 and mirrors it."""
    import trimesh
    ps = car.parts[name_from:]; del car.parts[name_from:]
    for p in ps:
        m = trimesh.Trimesh(p["V"], p["F"], process=False); m = trimesh.intersections.slice_mesh_plane(m, [1, 0, 0], [0, 0, 0], cap=False); V = np.asarray(m.vertices); V[np.abs(V[:, 0]) < 1e-6, 0] = 0; car.add(p["name"], p["material"], V, np.asarray(m.faces), mirror=True, angle=34)
def back(outline, depth, material="gap", first=.0):
    """Side walls and back of an opening, straight back along -z."""
    P = FACE.to3d(outline); a = P.copy(); a[:, 2] -= first; b = P.copy(); b[:, 2] = np.minimum(P[:, 2] - .03, P[:, 2].max() - depth); V, F = grid([a, b]); car.add("back", material, V, F); c = b.mean(0); V, F = fan(b, c); car.add("back", material, V, F)
def waves(outline, rows_y, pitch, amp, sink, thick=.0035, deep=.016, material="trim"):
    """Rows of flat hexagons: each row is a bar that steps up and down; neighbours are shifted by half a step."""
    poly = Polygon(outline).buffer(.004); u = pitch / 4
    for i, y in enumerate(rows_y):
        x = np.arange(-1, int(poly.bounds[2] / u) + 6) * u; lev = np.array([0, 1, 1, 0])[(np.arange(len(x)) + (2 if i % 2 else 0)) % 4] * 2 - 1; yy = y + lev * amp; on = shapely.contains_xy(poly, np.stack([x, yy], 1)) ; idx = np.nonzero(on)[0]
        if len(idx) < 2: continue
        idx = np.arange(max(idx[0] - 1, 0), min(idx[-1] + 2, len(x))); q = np.stack([x[idx], yy[idx]], 1); P = FACE.to3d(q); P[:, 2] -= sink; ok = ~np.isnan(P[:, 0]); P = P[ok]
        r = [P + [0, thick, -deep], P + [0, thick, 0], P + [0, -thick, 0], P + [0, -thick * .4, -deep]]; V, F = grid(r[::-1]); car.add("mesh", material, V, F, angle=20)
k0 = len(car.parts); b = chrome_frame(L.GRILLE_UP, L.GRILLE_UP_IN); back(b, .06, first=.015); waves(b, [.8035], .062, .0052, .016, .0030)
b = chrome_frame(L.GRILLE_LOW, L.GRILLE_LOW_IN); back(b, .075, first=.015); waves(b, [.7085, .6855, .6625, .6395, .6165], .074, .0058, .018, .0034)
b = np.array(smooth(L.INTAKE, .02)); back(b, .07, first=.004); waves(b, [.445, .4245, .404, .3835, .363, .3425], .050, .0050, .014, .0026)
clip_half(k0); say("grille", car.triangles())

# ───────────────────────── head lamps ─────────────────────────
def resample(P, n): Q = np.vstack([P, P[:1]]); return match(Q, n + 1)[:-1]
ring = resample(L.HEAD, 44); nr = S.normal(ring); mid = ring.mean(0); inward = np.array([-.42, -.05, -.90]); inward /= np.linalg.norm(inward)
r0 = ring - nr * .004 + (mid - ring) * .012; r1 = r0 + inward * .030 + (mid - r0) * .03; r2 = r0 + inward * .085 + (mid - r0) * .16; r2[:, 0] = np.minimum(r2[:, 0], .775)
V, F = grid([r0, r1, r2], True); car.add("lamp housing", "lamp-dark", V, F, mirror=True, angle=50); V, F = fan(r2, r2.mean(0)); car.add("lamp housing", "lamp-dark", V, F, mirror=True)
glassp = Polygon(NOSE.to2d(L.HEAD_GLASS)).buffer(-.0035); V, N, F = lift(glassp, NOSE, .016, sink=.0008); V, N, F = thin([(V, N, F, .0006, .006)])[0]; car.add("lamp cover", "lamp-cover", V, F, N, mirror=True)
face = np.array([.36, .02, .93]); face /= np.linalg.norm(face)
def bowl(px, py, r, clear, segs, led):
    c = photo.on_body("T", L.LAMP_CROP([(px, py)]))[0]; nn = S.normal(c[None])[0]; c = c - nn * clear
    V, F = revolve([(r * 1.10, -.022), (r * 1.10, .004), (r * 1.03, .009), (r * .97, .003), (r * .90, -.010), (r * .72, -.026), (r * .48, -.038), (r * .40, -.041)], c, face, segs); car.add("bowl", "lamp-bowl", V, F, mirror=True, angle=30)
    V, F = revolve([(r * .42, -.045), (r * .42, -.018), (r * .36, -.010), (r * .30, -.013)], c, face, max(14, segs // 2)); car.add("bowl", "chrome", V, F, mirror=True, angle=40)
    V, F = revolve([(r * .32, -.016), (r * .26, -.006), (r * .14, .001), (0, .003)], c, face, max(12, segs // 2), cap=True); car.add("led", "lamp-led", V, F, mirror=True, angle=60); return c
import photo
head_c = bowl(560, 508, .0800, .050, 30, True); bowl(828, 580, .0360, .030, 20, True)
say("head lamps", car.triangles())

# ───────────────────────── tail lamps ─────────────────────────
ring = resample(L.TAIL_L, 36); nr = S.normal(ring); mid = ring.mean(0); r0 = ring - nr * .004 + (mid - ring) * .012; r1 = r0 + np.array([-.25, 0, .97]) * .05
V, F = grid([r0, r1], True); car.add("tail housing", "lamp-dark", V, F, mirror=True, angle=50); V, F = fan(r1, r1.mean(0)); car.add("tail housing", "lamp-dark", V, F, mirror=True)
tp = Polygon(TAIL.to2d(L.TAIL_L)).buffer(-.0035); ty0, ty1 = tp.bounds[1], tp.bounds[3]
bands = [(ty0 - .01, .815, "tail-red", 0), (.815, .868, "tail-clear", .006), (.868, .925, "tail-red", 0), (.925, .978, "tail-clear", .006), (.978, ty1 + .01, "tail-red", 0)]
for a, b, m, k in bands:
    for p in polys(tp.intersection(box(-1, a, 3, b)).buffer(-.0008)): V, N, F = lift(p, TAIL, .014, sink=k); V, N, F = thin([(V, N, F, .0006, .006)])[0]; lip, _ = rolled(V, N, F, lambda q: [np.full(len(q), .0016), np.full(len(q), .012), np.zeros(len(q))]); car.add("tail", m, V, F, N, mirror=True); car.add("tail", m, *[lip[0], lip[2], lip[1]], mirror=True)
tail_c = L.TAIL_L.mean(0); say("tail lamps", car.triangles())

# ───────────────────────── fog lamps ─────────────────────────
ring = resample(FOG, 32); c = photo.on_body("T", [(735, 746)])[0]; nn = S.normal(c[None])[0]; c = c - nn * .034; ax = np.array([.30, 0, .954]); u, v, _ = frame(ax); t = np.linspace(0, 2 * np.pi, 32, endpoint=False)
d = ring - ring.mean(0); a = np.arctan2(d @ v, d @ u); q = c + .052 * (u * np.cos(a)[:, None] + v * np.sin(a)[:, None]); n0 = S.normal(ring); r0 = ring - n0 * .0105; V, F = grid([r0, r0 * .45 + q * .55 - n0 * .006, q], True); car.add("fog pocket", "paint", V, F, mirror=True, angle=50)
V, F = revolve([(.052, .001), (.047, .008), (.0425, .006), (.040, -.004), (.030, -.018), (.012, -.026), (0, -.026)], c, ax, 24, cap=True); car.add("fog", "chrome", V, F, mirror=True, angle=40); V, F = revolve([(.041, .001), (.028, .007), (0, .010)], c, ax, 20, cap=True); car.add("fog", "lamp-cover", V, F, mirror=True); V, F = revolve([(.013, -.020), (.009, -.010), (0, -.008)], c, ax, 10, cap=True); car.add("fog", "lamp-led", V, F, mirror=True)

# ───────────────────────── small parts ─────────────────────────
def on_plane_half(fn): k = len(car.parts); fn(); clip_half(k)
py, pz = .480, 2.2315; tilt = np.array([[1, 0, 0], [0, .9925, -.122], [0, .122, .9925]])
car.add("plate frame", "trim", *block((0, py, pz), (.536, .128, .012), .008, tilt)); car.add("plate", "plate", *block((0, py, pz + .0065), (.520, .112, .004), .006, tilt))
zc = photo.pixel  # keep the name
ry = .492; rz = -2.232; tr = np.array([[-1, 0, 0], [0, 1, 0], [0, 0, -1.]]); car.add("plate frame", "trim", *block((0, ry, rz), (.536, .128, .012), .008, tr)); car.add("plate", "plate", *block((0, ry, rz - .0065), (.520, .112, .004), .006, tr))
P = STERN.to3d(smooth([(0, .604), (.25, .604), (.475, .606)], .05)); V, F = grid([P + [0, .008, .004], P + [0, .008, -.006], P + [0, -.008, -.006], P + [0, -.008, .004]]); k = len(car.parts); car.add("rear bar", "chrome", V, F, mirror=True)
for zc_, yc_ in ((.080, .880), (-.975, .907)):
    P = SIDE.to3d([(zc_, yc_)])[0]; nn = S.normal(P[None])[0]; ez = np.array([0, 0, 1.]); up = np.cross(ez, nn); up = -up if up[1] < 0 else up; car.add("handle", "paint", *block(P + nn * .020, (.165, .030, .016), .014, [ez, up, nn], 3), mirror=True, angle=50); car.add("handle foot", "paint", *block(P + nn * .006 + ez * .066, (.030, .024, .026), .010, [ez, up, nn], 2), mirror=True, angle=50); car.add("handle foot", "paint", *block(P + nn * .006 - ez * .066, (.030, .024, .026), .010, [ez, up, nn], 2), mirror=True, angle=50)
m = np.array([.945, 1.035, .835]); ax3 = np.array([[1, 0, -.12], [0, 1, 0], [.12, 0, 1.]]); ax3 /= np.linalg.norm(ax3, axis=1, keepdims=True)
V, F = ellipsoid(m, (.105, .068, .060), 24, 12, (.62, .62), ax3); hi = V[F].mean(1)[:, 1] > m[1] - .022; car.add("mirror", "paint", V, F[hi], mirror=True, angle=60); car.add("mirror", "trim", V, F[~hi], mirror=True, angle=60)
car.add("mirror arm", "trim", *tube([(.90, .990, .835), (.845, .985, .845), (.800, .990, .855)], [.018, .020, .026], 8), mirror=True)
base = TOP.to3d([(.330, 0)])[0]; car.add("aerial", "trim", *ellipsoid(base + [0, .004, 0], (.020, .016, .045), 12, 6)); car.add("aerial", "trim", *tube([base + [0, .010, 0], base + [0, .115, -.125]], [.0040, .0022], 6))
P = SIDE.to3d([(1.036, .856)])[0]; nn = S.normal(P[None])[0]; car.add("repeater", "tail-clear", *block(P + nn * .002, (.034, .022, .008), .005, [[0, 0, 1], [0, 1, 0], nn]), mirror=True)
for x0, x1, z0 in ((.10, .60, 1.330), (-.52, .02, 1.345)):
    q = TOP.to3d([(z0 - .26 * x * x - .034, abs(x)) for x in np.linspace(x0, x1, 7)]) * np.stack([np.sign(np.linspace(x0, x1, 7) + 1e-9), np.ones(7), np.ones(7)], 1); q += S.normal(q) * .010; car.add("wiper", "trim", *tube(q, .0055, 6))
say("small parts", car.triangles())

# ───────────────────────── cabin ─────────────────────────
V, N, F = lift(shapely.box(-1.60, .32, 1.10, 1.02), SIDE, .20, sink=.05); car.add("cabin side", "interior", V, F[:, ::-1], -N, mirror=True)
def slab(rows): V, F = grid(rows); car.add("cabin", "interior", V, F, mirror=True)
slab([[(0, .34, 1.10), (0, .34, -1.60)], [(.80, .34, 1.10), (.80, .34, -1.60)]]); slab([[(0, 1.00, 1.34), (0, 1.00, 1.02), (0, .72, .98), (0, .34, 1.05)], [(.78, .99, 1.22), (.78, .98, .98), (.78, .72, .95), (.78, .34, 1.05)]][::-1]); slab([[(0, .52, -.80), (0, .56, -1.12), (0, 1.09, -1.30), (0, 1.09, -1.72)], [(.72, .52, -.80), (.72, .56, -1.12), (.72, 1.07, -1.28), (.66, 1.07, -1.62)]])
for x in (.37,): car.add("seat", "interior", *block((x, .60, .18), (.50, .16, .50), .05), mirror=True, angle=60); q = np.array([[1, 0, 0], [0, .966, -.259], [0, .259, .966]]); car.add("seat", "interior", *block((x, .88, -.13), (.50, .62, .13), .09, q), mirror=True, angle=60); car.add("seat", "interior", *block((x, 1.24, -.235), (.26, .16, .10), .06, q), mirror=True, angle=60)
sw = np.array([0, .42, -.90]); u, v, a = frame(-sw); t = np.linspace(0, 2 * np.pi, 21); car.add("wheel rim", "interior", *tube(np.array([.37, .97, .70]) + .185 * (u * np.cos(t)[:, None] + v * np.sin(t)[:, None]), .014, 6, False))
say("cabin", car.triangles())
