# ───────────────────────── glass ─────────────────────────
def pane(chart, poly, material, sink, h=.03, tol=.0012, ang=.09, dead=False):
    """dead = normals look at the ground and COLOR_0 is 0: neither sun nor evening sky is found on it, so it stays black from every side (window rubber, pillar)."""
    for p in polys(poly):
        if p.area < 2e-4: continue
        V, N, F = lift(p, chart, h, sink=sink); V, N, F = reduce(V, N, F, tol, ang, tol); car.add(material, material, V, F, N * 0 + [0, -1, 0] if dead else N, mirror=True, ao=np.zeros(len(V)) if dead else None)
def glazed(chart, outline, frame_w, sink=.0045, over=.010):
    """Black border under the body edge, clear pane inside it."""
    clear = outline.buffer(-frame_w, join_style="round").buffer(-.010).buffer(.010); clip = half.get(chart.kind); a, b = outline.buffer(over, join_style="mitre").difference(clear), clear
    if clip is not None: a, b = a.intersection(clip), b.intersection(clip)
    pane(chart, a, "gloss-black", sink, .022); pane(chart, b, "glass", sink, .035); return clear
def mirrored(chart, *curves): q = np.concatenate([chart.to2d(c) for c in curves]); m = q * [1, -1]; return shapely.make_valid(Polygon(np.vstack([q, m[::-1]])))
SCREEN = mirrored(TOP, L.BONNET_REAR[::-1] - [0, 0, .030], L.SCREEN_SIDE, L.SCREEN_TOP); screen_clear = glazed(TOP, SCREEN, .030)
REAR = mirrored(TOP, L.REAR_TOP[::-1], L.REAR_SIDE, L.REAR_LOW); rear_clear = glazed(TOP, REAR, .026)
w_all = Polygon(L.WINDOWS); clear_f = w_all.intersection(box(-.055, .5, 2, 2)).buffer(-.013).buffer(-.012).buffer(.012); clear_r = w_all.intersection(box(-.985, .5, -.240, 2)).buffer(-.013).buffer(-.012).buffer(.012)
pane(SIDE, w_all.buffer(.010, join_style="mitre").difference(clear_f).difference(clear_r), "gap", .0045, .02, dead=True); pane(SIDE, clear_f, "glass", .0045); pane(SIDE, clear_r, "glass", .0045)
rear2 = L.BONNET_REAR[:, [2, 0]]; band = np.vstack([rear2 + [.003, 0], [[rear2[-1, 0] + .003, -.02], [rear2[-1, 0] - .048, -.02]], (rear2 - [.048, 0])[::-1]]); pane(TOP, shapely.make_valid(Polygon(band)).intersection(half["top"]), "trim", .0150, .02, .0012, .15)      # cowl under the bonnet edge
rec = Polygon(PLATE).buffer(.0035).intersection(box(0, 0, 1, 1)); pane(STERN, rec, "paint", .0165, .03, .001, .05)
say("glass", car.triangles())

# ───────────────────────── wheels ─────────────────────────
TY = S.TYRE; n = 36
V, F = revolve([(.206, -.088), (TY - .004, -.076), (TY, -.020), (TY - .0025, .066), (.303, .087), (.268, .0975), (.234, .0935), (.206, .086)], (0, 0, 0), (1, 0, 0), n); V, N, F = carkit.corner_normals(*toward((V, F), {"from": (0, 0, 0)}), 60)
tread = (np.hypot(V[F][..., 1].mean(1), V[F][..., 2].mean(1)) > .300) | (V[F][..., 0].mean(1) < -.070)          # tread and inner side wall
for m_, f_ in (("rubber", F[~tread]), ("gap", F[tread])): use = np.unique(f_); idx = np.zeros(len(V), int); idx[use] = np.arange(len(use)); car.add("tyre", m_, V[use], idx[f_], N[use], wheel=True)          # tread in the darkest material: in grazing evening light plain rubber looks brown
V, F = revolve([(.2065, .0865), (.2010, .0900), (.1935, .0800), (.180, -.040)], (0, 0, 0), (1, 0, 0), n); car.add("rim", "rim", *toward((V, F), (1, 0, 0)), wheel=True, angle=50)
def spoke(a):
    """One slim spoke: a flat bright face with rolled edges and sloping sides; it leaves the hub low and rises to the rim."""
    rows = []; R = np.array([.042, .110, .1905]); X = np.array([.0600, .0745, .0820]); Wd = np.array([.0098, .0112, .0158]); D = np.array([.026, .025, .020])
    for r, x, wd, d in zip(R, X, Wd, D): rows.append([(x - d, r, -wd * .60), (x - .0045, r, -wd), (x, r, -wd * .66), (x, r, wd * .66), (x - .0045, r, wd), (x - d, r, wd * .60)])
    q = np.array(rows, float); c, s = np.cos(a), np.sin(a); q = np.stack([q[..., 0], q[..., 1] * c - q[..., 2] * s, q[..., 1] * s + q[..., 2] * c], -1); return toward(grid(q), (1, 0, 0))
sp = join(*[spoke(np.radians(30 * k + (3.6 if k % 2 else -3.6) + 90)) for k in range(12)]); car.add("spokes", "rim", *sp, wheel=True, angle=30)
V, F = revolve([(.054, .040), (.054, .0600), (.049, .0645), (.0305, .0660), (.0290, .0700), (0, .0725)], (0, 0, 0), (1, 0, 0), 12, cap=True); car.add("hub", "rim", V, F, wheel=True, angle=26)
for k in range(4): a = np.radians(45 + 90 * k); car.add("nut", "disc", *revolve([(.0084, .060), (.0076, .0715), (0, .0725)], (0, .0400 * np.cos(a), .0400 * np.sin(a)), (1, 0, 0), 5, cap=True), wheel=True, angle=30)
V, F = revolve([(.128, .022), (.066, .024), (0, .024)], (0, 0, 0), (1, 0, 0), 16, cap=True); car.add("disc", "disc", V, F, wheel=True)
V, F = revolve([(.186, .004), (0, .004)], (0, 0, 0), (1, 0, 0), 18, cap=True); car.add("well", "gap", V, F, wheel=True); V, F = revolve([(.209, -.0875), (0, -.0875)], (0, 0, 0), (1, 0, 0), 18, cap=True); car.add("well", "gap", *toward((V, F), (-1, 0, 0)), wheel=True)
say("wheels", car.triangles())

# ───────────────────────── dark wheel wells and floor ─────────────────────────
for c in (S.AXLE_F, S.AXLE_R):
    q = L.arch(c, .003); q[[0, -1], 1] = under(c) + .02; q = q[::3] if len(q) % 3 == 1 else np.vstack([q[::3], q[-1:]]); xo = SIDE.to3d(np.maximum(q, [-9, .30]))[:, 0] - .030; rows = [np.stack([np.full(len(q), .50) if k else xo, q[:, 1], q[:, 0]], 1) for k in (0, 1)]
    V, F = grid(rows); car.add("well", "gap", V, F[:, ::-1], mirror=True); ring = rows[1]; V, F = fan(ring, [.50, .30, c]); car.add("well", "gap", *toward((V, F[:-1]), (1, 0, 0)), mirror=True)
z = np.arange(-2.23, 2.23, .01); hit = S.cast(np.stack([z * 0 + 1.0, under(z) + .030, z], 1), np.stack([z * 0 - 1, z * 0, z * 0], 1), .02, .999)[:, 0]; ok = ~np.isnan(hit); plan = Polygon(np.vstack([np.stack([z, hit], 1)[ok], np.stack([z, -hit], 1)[ok][::-1]])).buffer(-.036)      # plan outline of the body just above its lower edge
z0, z1 = plan.bounds[0] + 1e-4, plan.bounds[2] - 1e-4; z = np.array([z0, z0 + .012, z0 + .05, -2.0, -1.85, -1.66, -1.62, -.89, -.85, 0, .95, 1.0, 1.73, 1.77, 1.90, 2.02, z1 - .05, z1 - .012, z1]); y = under(z) + .016
x = np.array([plan.intersection(LineString([(v, -2), (v, 2)])).bounds[3] for v in z]); x = np.minimum(x, np.where(np.minimum(np.abs(z - S.AXLE_F), np.abs(z - S.AXLE_R)) < .369, .50, 1))
rows = [np.stack([x, y, z], 1), np.stack([np.zeros(len(z)), y, z], 1)]; V, F = grid(rows); fn = np.cross(V[F[0, 1]] - V[F[0, 0]], V[F[0, 2]] - V[F[0, 0]]); car.add("floor", "gap", V, F if fn[1] < 0 else F[:, ::-1], mirror=True)

# ───────────────────────── openings with a back: grille, intake, lamps ─────────────────────────
def on_face(pts, step=.012, sink=0.0): P = FACE.to3d(smooth(pts, step)); return P - S.normal(P) * sink
def match(curve, n): d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(curve, axis=0), axis=1))]); return np.stack([np.interp(np.linspace(0, d[-1], n), d, curve[:, k]) for k in range(curve.shape[1])], 1)
def corner_match(outer, inner, step=.038):
    """Same number of points between matching corners of two outlines (lists with "c" marks)."""
    def parts(o): i = [0] + [k for k, p in enumerate(o) if p[-1] == "c"] + [len(o) - 1]; return [smooth([tuple(q[:2]) for q in o[a:b + 1]], .004) for a, b in zip(i[:-1], i[1:])]
    A, B = parts(outer), parts(inner); X, Y = [], []
    for a, b in zip(A, B): n = max(2, int(np.linalg.norm(np.diff(a, axis=0), axis=1).sum() / step) + 1); X.append(match(a, n)[:-1]); Y.append(match(b, n)[:-1])
    return np.vstack(X + [A[-1][-1:]]), np.vstack(Y + [B[-1][-1:]])
def chrome_frame(outer, inner, high=.0075, deep=.022):
    a, b = corner_match(outer, inner); f = lambda k, up: (lambda P: P + S.normal(P) * up)(FACE.to3d(a * (1 - k) + b * k)); rows = [f(-.30, -.012), f(.06, high * .72), f(.30, high), f(.82, high * .55), f(1, -.004), f(1, -.004) - [0, 0, deep]]
    car.add("chrome", "chrome", *toward(grid(rows), (0, 0, 1)), angle=34); return b
def clip_half(name_from):
    """Cuts everything added since index name_from at x = 0 and mirrors it."""
    import trimesh
    ps = car.parts[name_from:]; del car.parts[name_from:]
    for p in ps:
        m = trimesh.Trimesh(p["V"], p["F"], process=False); m = trimesh.intersections.slice_mesh_plane(m, [1, 0, 0], [0, 0, 0], cap=False); V = np.asarray(m.vertices); V[np.abs(V[:, 0]) < 1e-6, 0] = 0; car.add(p["name"], p["material"], V, np.asarray(m.faces), mirror=True, angle=34)
        for q in car.parts[-2:]: on = np.abs(q["V"][:, 0]) < 1e-6; q["N"][on, 0] = 0; q["N"][on] /= np.linalg.norm(q["N"][on], axis=1, keepdims=True) + 1e-12
def back(outline, depth, material="gap", first=.0):
    """Side walls and back of an opening, straight back along -z."""
    outline = np.vstack([outline[:1], outline[2:-2:4], outline[-1:]]); P = FACE.to3d(outline); a = P.copy(); a[:, 2] -= first; b = P.copy(); b[:, 2] = np.minimum(P[:, 2] - .03, P[:, 2].max() - depth); c = b.mean(0); car.add("back", material, *toward(grid([a, b]), {"to": c + [0, 0, .02]})); car.add("back", material, *toward(fan(b, c), (0, 0, 1)))
def waves(outline, rows_y, pitch, amp, sink, thick=.0035, deep=.016, material="trim", hidden=0.0):
    """Rows of flat hexagons: each row is a bar that steps up and down; neighbours are shifted by half a step."""
    poly = Polygon(outline).buffer(.004); u = pitch / 4
    for i, y in enumerate(rows_y):
        x = np.arange(-1, int(poly.bounds[2] / u) + 6) * u; lev = np.array([0, 1, 1, 0])[(np.arange(len(x)) + (2 if i % 2 else 0)) % 4] * 2 - 1; yy = y + lev * amp; on = shapely.contains_xy(poly, np.stack([x, yy], 1)) & ((x > hidden) | (y < .43)); idx = np.nonzero(on)[0]
        if len(idx) < 2: continue
        idx = np.arange(max(idx[0] - 1, 0), min(idx[-1] + 2, len(x))); q = np.stack([x[idx], yy[idx]], 1); P = FACE.to3d(q); P[:, 2] -= sink; ok = ~np.isnan(P[:, 0]); P = P[ok]
        r = [P + [0, thick * 1.2, -deep], P + [0, thick, -.0035], P + [0, -thick, 0]]; car.add("mesh", material, *toward(grid(r), (0, .5, 1)), angle=20)
k0 = len(car.parts); b = chrome_frame(L.GRILLE_UP, L.GRILLE_UP_IN); back(b, .06, first=.015); waves(b, [.8035], .062, .0050, .010, .0036, material="gloss-black")
b = chrome_frame(L.GRILLE_LOW, L.GRILLE_LOW_IN); back(b, .075, first=.015); waves(b, [.7085, .6855, .6625, .6395, .6165], .074, .0058, .011, .0044, material="gloss-black")
b = np.array(smooth(L.INTAKE, .02)); w_ = np.array(Polygon(np.vstack([[[-.3, b[0, 1]]], b, [[-.3, b[-1, 1]]]])).buffer(.009, join_style="mitre").exterior.coords); back(w_, .07, first=.0055); waves(b, [.4430, .4160, .3890, .3620], .070, .0066, .009, .0036, material="gloss-black", hidden=.21)
clip_half(k0); say("grille", car.triangles())

# ───────────────────────── shared by all lamps ─────────────────────────
def lit(P, N, bulbs, low):
    """COLOR_0 of a lamp part: the share of the bulb light that a facet catches, full near the bulb and where it looks at it, `low` far away."""
    e = np.full(len(P), float(low))
    for b, power, reach in bulbs: d = np.asarray(b) - P; r = np.linalg.norm(d, axis=1) + 1e-9; e += power * np.clip((d * N).sum(1) / r * 1.15, .10, 1) / (1 + (r / reach) ** 2)
    return np.clip(e, 0, 1)
def optic(name, material, chart, g, sink, light, angle=12):
    """A field of a lamp from flat points and triangles (chart, triangles), sunk by sink(q), with sharp facets. light(V, N) gives the shade."""
    q, F = g; P = chart.to3d(q); N = S.normal(P); V, N, F = carkit.corner_normals(*toward((P - N * sink(q)[:, None], F), N.mean(0)), angle); car.add(name, material, V, F, N, mirror=True, ao=light(V, N))
def ribs(poly, step, rows=1):
    """Upright ribs: the field cut by upright lines, every second line stands higher (saw)."""
    a0, _, a1, _ = poly.bounds; n = max(2, int(round((a1 - a0) / step))); u = np.linspace(a0 + 4e-4, a1 - 4e-4, n + 1); cut = [poly.intersection(LineString([(v, -1), (v, 3)])).bounds for v in u]; lo, hi = np.array([c[1] for c in cut]), np.array([c[3] for c in cut])
    q = np.stack([np.stack([u, lo + (hi - lo) * k / rows], 1) for k in range(rows + 1)]); V, F = grid(np.dstack([q, np.zeros(q.shape[:2])])); return V[:, :2], F, np.tile(np.arange(n + 1) % 2, rows + 1)
def clear_cover(name, V, N, F, k=.055):
    """Clear plastic over a lamp. Its normals look inward on purpose: the shader then sees it edge-on, drops the milky diffuse light of the cover and keeps a thin even mirror image of the sky (strength by k)."""
    car.add(name, "lamp-cover", V, F, -N, mirror=True, ao=np.full(len(V), k))

# ───────────────────────── head lamps ─────────────────────────
def resample(P, n): Q = np.vstack([P, P[:1]]); return match(Q, n + 1)[:-1]
ring = resample(L.HEAD, 38); nr = S.normal(ring); mid = ring.mean(0); inward = np.array([-.42, -.05, -.90]); inward /= np.linalg.norm(inward)
out = np.cross(np.roll(ring, -1, 0) - np.roll(ring, 1, 0), nr); out /= np.linalg.norm(out, axis=1, keepdims=True); out *= np.sign((out * (ring - mid)).sum(1).mean()); rf = ring - nr * .012 + out * .008; r0 = ring - nr * .010 - out * .002; r1 = r0 + inward * .030 + (mid - r0) * .03; r2 = r0 + inward * .080 + (mid - r0) * .16; r2[:, 0] = np.minimum(r2[:, 0], .775)
V, F = grid([rf, r0, r2], True); car.add("lamp housing", "lamp-dark", *toward((V, F), {"to": mid + inward * .03}), mirror=True, angle=50); car.add("lamp housing", "lamp-dark", *toward(fan(r2, r2.mean(0)), -inward), mirror=True)
glassp = Polygon(NOSE.to2d(L.HEAD_GLASS)).buffer(-.0035); V, N, F = lift(glassp, NOSE, .016, sink=.0008); V, N, F = reduce(V, N, F, .0012, .07, .0010); clear_cover("lamp cover", V, N, F)
face = np.array([.36, .02, .93]); face /= np.linalg.norm(face)
def bowl(px, py, r, clear, segs):
    """One reflector: bright bezel, faceted bowl, bulb with its cap. The bulb lights the bowl (COLOR_0), so the inside stays readable when the lamp is on."""
    c = photo.on_body("T", L.LAMP_CROP([(px, py)]))[0]; nn = S.normal(c[None])[0]; c = c - nn * clear; bulb = c - face * r * .06
    V, F = revolve([(r * 1.10, -.046), (r * 1.09, .005), (r * 1.045, .0095), (r * .985, .0075), (r * .960, -.003)], c, face, segs); car.add("bowl", "chrome", V, F, mirror=True, angle=32)
    for prof, material, bulbs, low in (([(r * .960, -.003), (r * .78, -.021)], "lamp-bowl", [(bulb, .35, r * .8)], .42), ([(r * .78, -.021), (r * .52, -.035), (r * .24, -.042)], "lamp-lit", [(bulb, 1.0, r * .55)], .12)):
        V, N, F = carkit.corner_normals(*toward(revolve(prof, c, face, segs, turn=np.pi / segs), face), 7); car.add("bowl", material, V, F, N, mirror=True, ao=lit(V, N, bulbs, low))
    V, F = revolve([(r * .27, -.042), (r * .27, -.016), (r * .20, -.012), (r * .17, -.016)], c, face, max(12, segs // 2)); car.add("bowl", "chrome", V, F, mirror=True, angle=40)
    q = c - face * .016; V, N, F = carkit.corner_normals(*toward(revolve([(r * .185, 0), (r * .13, .005), (0, .008)], q, face, max(10, segs // 2), cap=True), face), 60); car.add("led", "lamp-led", V, F, N, mirror=True, ao=np.where(np.linalg.norm(np.cross(V - q, face), axis=1) > r * .16, .55, 1.0)); return c
import photo
head_c = bowl(560, 508, .0800, .050, 28); bowl(828, 580, .0360, .030, 16); head_g = S.cast((head_c + face * .3)[None], -face[None], .02, .32)[0]          # the point of the lens in front of the main bulb
def patch(px, sink, material, h=.016):
    """A region drawn in the lamp crop of photo T, laid parallel to the lamp glass at a depth."""
    q = NOSE.to2d(L.seen("T", L.LAMP_CROP(px), True)); pane(NOSE, shapely.make_valid(Polygon(q)), material, sink, h, .0014, .10)
def patch_ribs(px, sink, step, high, material, light): g = shapely.make_valid(Polygon(NOSE.to2d(L.seen("T", L.LAMP_CROP(px), True)))); q, F, up_ = ribs(g, step); optic("lamp field", material, NOSE, (q, F), lambda q: sink + high * up_, light)
side_light = lambda V, N: lit(V, N, [(head_c + face * .02, .55, .09)], .30)
patch_ribs([(140, 232, "c"), (250, 264, "c"), (292, 542, "c"), (258, 520), (205, 385)], .013, .0082, .0014, "amber", lambda V, N: lit(V, N, [(photo.on_body("T", L.LAMP_CROP([(230, 330)]))[0], .60, .035)], .14))          # indicator at the outer edge, seen from the side
patch_ribs([(258, 267, "c"), (378, 306, "c"), (330, 385), (306, 470), (306, 545, "c"), (298, 540, "c")], .015, .0090, .0020, "lamp-bowl", side_light)
patch_ribs([(640, 336, "c"), (742, 352), (838, 424), (902, 494, "c"), (898, 512, "c"), (826, 496), (764, 508), (728, 440), (690, 384)], .015, .0090, .0020, "lamp-bowl", side_light)          # ribbed silver between the reflectors and the bonnet
patch([(350, 612, "c"), (432, 690), (524, 722), (626, 720), (718, 668), (782, 652), (850, 690, "c"), (800, 727), (699, 752), (570, 752), (460, 716), (380, 664)], .010, "lamp-bowl")
patch([(108, 138, "c"), (300, 200), (500, 259), (640, 299), (742, 318, "c"), (690, 332), (640, 324), (500, 288), (300, 232), (126, 190, "c")], .009, "lamp-bowl")
patch([(925, 500, "c"), (985, 588), (1088, 706, "c"), (985, 694), (885, 672, "c"), (925, 600)], .016, "lamp-bowl")
def ribbon(px, k, sink, wide, material):
    P = photo.on_body("T", L.LAMP_CROP(px)); n0 = S.normal(P); up = np.array([0, 1, 0.]) - n0 * n0[:, 1:2]; up /= np.linalg.norm(up, axis=1, keepdims=True); P = P - n0 * sink; car.add("lamp trim", material, *toward(grid([P + up * wide, P + n0 * wide * .8, P - up * wide]), n0.mean(0)), mirror=True, angle=25)
low_g, low_o = np.array([(318, 612), (380, 655), (450, 698), (530, 730), (640, 752), (750, 742), (860, 703), (985, 712), (1080, 722)], float), np.array([(330, 648), (400, 694), (480, 738), (580, 770), (690, 788), (800, 802), (900, 814), (985, 819), (1068, 824)], float)
for k in (.28, .52, .76): ribbon(low_g * (1 - k) + low_o * k, k, .0035, .0022, "gloss-black")
ribbon(low_g[:-1] + [0, 1], 0, .0030, .0030, "chrome")
for px in ((158, 196), (196, 208), (234, 220)): P = photo.on_body("T", L.LAMP_CROP([px]))[0]; nn = S.normal(P[None])[0]; e = np.cross([0, 1, 0], nn); up = np.cross(nn, e / np.linalg.norm(e)); car.add("lamp trim", "chrome", *tube([P - nn * .006 + up * .009, P - nn * .006 - up * .009], [.0026, .0026], 5), mirror=True)
say("head lamps", car.triangles())

# ───────────────────────── tail lamps ─────────────────────────
# From outside in: clear cover flush with the body · dark red bevel along the edge · seven fields with real relief, read from photo W (chart TAIL: angle, height).
def rings(poly, c, w, segs, sx=1.0):
    """Stepped rings round c, cut ring by ring, so that every step is one clean line. Returns flat points, triangles."""
    t = np.linspace(0, 2 * np.pi, segs, endpoint=False); disc = lambda k: Polygon(np.stack([c[0] + sx * k * w * np.cos(t), c[1] + k * w * np.sin(t)], 1)); Q, o, k = [], disc(1), 1; T = [t_ for p in polys(o.intersection(poly)) for t_ in shapely.constrained_delaunay_triangles(p).geoms]
    while not disc(k).covers(poly):
        T += [t_ for p in polys(disc(k + 1).difference(disc(k)).intersection(poly)) if p.area > 2e-7 for t_ in shapely.constrained_delaunay_triangles(p).geoms]; k += 1
    q = np.array([x.exterior.coords[:3] for x in T]).reshape(-1, 2); return q, np.arange(len(q)).reshape(-1, 3)
ring = resample(L.TAIL_L, 48); nr = S.normal(ring); mid = ring.mean(0); out = np.cross(np.roll(ring, -1, 0) - np.roll(ring, 1, 0), nr); out /= np.linalg.norm(out, axis=1, keepdims=True); out *= np.sign((out * (ring - mid)).sum(1).mean()); back_ = np.array([-.25, 0, .97]); rf = ring - nr * .013 + out * .008; r0 = ring - nr * .0024 - out * .0028          # the seam floor climbs to the edge of the lens, nothing can be looked into
car.add("tail housing", "gap", *toward(grid([rf, r0], True), nr.mean(0)), mirror=True, angle=50); r1 = ring[::3] - nr[::3] * .034; car.add("tail housing", "gap", *toward(fan(r1, r1.mean(0)), -back_), mirror=True)
# the lower wall lies in the shade of the lens: its normals are turned down, away from the sky
bevel = [ring - out * .0030 - nr * .0012, ring - out * .0120 - nr * .0170]; V, N, F = carkit.corner_normals(*toward(grid(bevel, True), {"from": mid + back_ * .30}), 40); N[:, 1] = -np.abs(N[:, 1]); car.add("tail edge", "tail-dark", V, F, N, mirror=True, ao=np.where(cKDTree(bevel[1]).query(V)[0] < 1e-6, .05, .36))
tp = Polygon(TAIL.to2d(L.TAIL_L)); field, under_edge = tp.buffer(-.0105), tp.buffer(-.0078); aa = np.linspace(.54, .96, 43); wave = lambda pts: PchipInterpolator(*np.array(pts).T)(aa)
T1 = wave([(.54, .930), (.634, .940), (.678, .950), (.733, .960), (.77, .971), (.822, .978), (.876, .985), (.96, .992)]); B1 = wave([(.54, .904), (.629, .908), (.70, .911), (.782, .920), (.831, .937), (.871, .964), (.96, .988)])
T2 = wave([(.54, .826), (.623, .833), (.672, .839), (.743, .851), (.795, .857), (.836, .840), (.96, .80)]); B2 = wave([(.54, .798), (.623, .801), (.681, .806), (.745, .808), (.785, .799), (.815, .788), (.96, .75)])
strip = lambda lo, hi: Polygon(np.vstack([np.stack([aa, lo], 1), np.stack([aa, hi], 1)[::-1]])).buffer(0); part = lambda lo, hi, x0=.5, x1=1.0, gap=.0008, field=field: max(polys(shapely.simplify(field.intersection(strip(lo, hi)).intersection(box(x0, 0, x1, 2)).buffer(-gap), .0004)), key=lambda p: p.area)
c1, c2, c3, c4 = (.846, 1.012), (.822, .893), (.690, .765), (.706, .880)                                   # bulbs: upper outer red, dark red eye, lower red, clear reflector
at = lambda c, sink: (lambda P: P - S.normal(P) * sink)(TAIL.to3d([c]))[0]; bulbs = [(at(c1, .006), 1.10, .024), (at(c3, .006), 1.20, .034)]
for lo_, hi_, x0, x1, c, material, w, segs, sx, far, low in ((T1, aa * 0 + 1.2, .795, 1.0, c1, "tail-red", .0080, 18, 1.0, .050, .10), (B2 * 0, B2, .5, 1.0, c3, "tail-red", .0085, 22, 1.6, .055, .08), (T2, B1, .787, 1.0, c2, "tail-dark", .0110, 14, 1.0, .055, .42), (T2, B1, .5, .785, c4, "lamp-bowl", .0095, 20, 1.40, .055, .10)):
    rad = lambda q: np.hypot((q[:, 0] - c[0]) / sx, q[:, 1] - c[1]); zig = lambda q: np.abs((rad(q) / w) % 2 - 1); optic("tail", material, TAIL, rings(part(lo_, hi_, x0, x1, field=under_edge), c, w, segs, sx), lambda q: .024 - .011 * np.clip(rad(q) / far, 0, 1) ** 1.7 + (.0015 if material == "lamp-bowl" else .0022) * zig(q), lambda V, N: lit(V, N, bulbs if material.startswith("tail") else [(at(c4, -.05), .34, .08)], low))
M1 = wave([(.54, .996), (.666, .999), (.708, .996), (.738, .987), (.772, .981), (.80, .979), (.96, .979)])                                      # lower edge of the amber field, a dark red wedge lies under it
q, F, up_ = ribs(part(M1, aa * 0 + 1.2, .5, .7935, field=under_edge), .0105); optic("tail", "amber", TAIL, (q, F), lambda q: .0150 + .0018 * up_, lambda V, N: lit(V, N, [(at((.745, 1.008), -.01), .50, .030)], .12))
q, F, up_ = ribs(part(T1, M1, .5, .7935, field=under_edge), .0140); optic("tail", "tail-dark", TAIL, (q, F), lambda q: .0190 + .0020 * up_, lambda V, N: lit(V, N, bulbs, .30))
for lo_, hi_ in ((B1, T1), (B2, T2)):
    q, F, up_ = ribs(part(lo_, hi_), .0098); optic("tail", "lamp-bowl", TAIL, (q, F), lambda q: .0075 + .0017 * up_, lambda V, N: lit(V, N, [(at((.74, .90), -.12), .38, .12)], .10))
    n = len(q) // 2; P = TAIL.to3d(q[n:]); n0 = S.normal(P); car.add("tail", "tail-dark", *toward(grid([P - n0 * (.0075 + .0017 * up_[n:, None]), P - n0 * .021]), [0, 1, 0]), mirror=True, ao=None)
for c, r in ((c1, .0052), (c3, .0062)): q = at(c, .021); n0 = S.normal(TAIL.to3d([c]))[0]; V, N, F = carkit.corner_normals(*toward(revolve([(r, 0), (r * .70, r * .70), (0, r)], q, n0, 10, cap=True), n0), 70); car.add("tail led", "tail-led", V, F, N, mirror=True, ao=np.clip(.95 - .45 * (np.linalg.norm(np.cross(V - q, n0), axis=1) / r) ** 2, .2, 1))
V, N, F = lift(tp.buffer(-.0032), TAIL, .016, sink=.0006); V, N, F = reduce(V, N, F, .0014, .09, .0012); clear_cover("tail cover", V, N, F)
tail_c = L.on(TAIL, [(.745, .885), (.746, .885)])[0]; say("tail lamps", car.triangles())

# ───────────────────────── fog lamps ─────────────────────────
ring = resample(FOG, 34); c = NOSE.to3d([(.734, .4195)])[0]; nn = S.normal(c[None])[0]; ax = np.array([.42, 0, .907]); u, v, _ = frame(ax); c = c - nn * .020; t = np.arctan2((ring - c) @ v, (ring - c) @ u); FR = .054
col = c + FR * (u * np.cos(t)[:, None] + v * np.sin(t)[:, None]); n0 = S.normal(ring); r0 = ring - n0 * .0075; q2 = NOSE.to2d(ring); deep = np.clip((.965 - q2[:, 0]) / .20, 0, 1)[:, None]; k = lambda w, d: (lambda P: P - S.normal(P) * (d * deep + .0075 * (1 - deep)))(NOSE.to3d(q2 * (1 - w) + NOSE.to2d(col) * w))
car.add("fog pocket", "paint", *toward(grid([r0, k(.22, .020), k(.60, .030), col - ax * .012], True), nn), mirror=True, angle=60)
V, F = revolve([(FR + .0005, -.014), (FR - .0005, .004), (FR - .0060, .003), (FR - .0095, -.020)], c, ax, 20); car.add("fog collar", "paint", *toward((V, F), ax), mirror=True, angle=50)
V, F = revolve([(FR - .0095, -.018), (.0415, -.014), (.0395, -.018), (.032, -.030), (.014, -.040), (0, -.040)], c, ax, 20, cap=True); car.add("fog", "lamp-bowl", *toward((V, F), ax), mirror=True, angle=40); V, F = revolve([(.041, -.0150), (.030, -.0085), (0, -.0050)], c, ax, 16, cap=True); car.add("fog", "lamp-cover", V, F, mirror=True); V, F = revolve([(.0120, -.034), (.0085, -.024), (0, -.022)], c, ax, 10, cap=True); car.add("fog", "lamp-led", V, F, mirror=True)
fin = NOSE.to3d(np.stack([np.linspace(.935, .800, 6), np.linspace(.4245, .4215, 6)], 1)); nf = S.normal(fin); w = np.array([.0030, .0062, .0074, .0078, .0080, .0080])[:, None]; up = np.array([0, 1, 0]); lift_ = np.array([.000, .0040, .0052, .0046, .0020, -.004])[:, None]
car.add("fog fin", "paint", *toward(grid([fin + up * w - nf * .022, fin + up * w * .8 + nf * lift_, fin - up * w * .8 + nf * lift_, fin - up * w - nf * .022]), nf.mean(0)), mirror=True, angle=50)
# ───────────────────────── small parts ─────────────────────────
def on_plane_half(fn): k = len(car.parts); fn(); clip_half(k)
py, pz = .478, 2.2315; tilt = np.array([[1, 0, 0], [0, .9982, -.060], [0, .060, .9982]])
frame_n = lambda V, F, m: (V, F, np.tile(m[:, 2], (len(V), 1))); car.add("plate frame", "trim", *frame_n(*block((0, py, pz), (.536, .128, .012), .008, tilt), tilt));      # shaded like the plate: its thin top edge would else glint in the low sun
car.add("plate", "plate", *block((0, py, pz + .0065), (.520, .112, .004), .006, tilt), angle=12)
zc = photo.pixel  # keep the name
ry = .490; rz = -2.2290; tr = np.array([[-1, 0, 0], [0, 1, 0], [0, 0, -1.]]); car.add("plate frame", "trim", *frame_n(*block((0, ry, rz), (.536, .128, .012), .008, tr), tr)); car.add("plate", "plate", *block((0, ry, rz - .0065), (.520, .112, .004), .006, tr), angle=12)
P = STERN.to3d(smooth([(0, .604), (.25, .604), (.475, .606)], .05)); P = np.vstack([P, P[-1:] + [.004, 0, .0015]]); e_ = np.array([1.] * (len(P) - 1) + [0])[:, None]; V, F = toward(grid([P + e_ * [0, a, b] for a, b in ((.0100, .004), (.0060, -.0050), (-.0045, -.0060), (-.0085, .004))]), (0, 0, -1)); car.add("rear bar", "gloss-black", V, F, mirror=True, angle=70)          # dark strip over the plate, as in photo W
def handle(h, n=10):
    """The door handle unit: scooped hollow below, painted paddle above it that stands 9 mm proud, both in one seam. Rows run along the car; (share of the way up, height over the skin)."""
    u = -np.cos(np.linspace(.055, .945, n + 1) * np.pi) * .0945; box_ = Polygon(L.GRIP); cut = [box_.intersection(LineString([(v, -1), (v, 1)])).bounds for v in u]; lo, hi = np.array([c[1] for c in cut]), np.array([c[3] for c in cut]); edge = np.clip(-.0045 - .003 * (1 - (u / .0945) ** 2), lo + .0015, hi - .0015); w = np.sqrt(np.clip(1 - np.abs(u / .097) ** 5, 0, 1))
    def row(v, up): q = L.grip(h, np.stack([u, v], 1)); P = SIDE.to3d(q); up = np.broadcast_to(up, len(u)).copy(); up[[0, -1]] = -.0040; return P + S.normal(P) * up[:, None]          # both ends dive into the seam
    scoop = [row(lo + (edge + .006 - lo) * k, d * w + e) for k, d, e in ((0, 0, -.0040), (.07, 0, -.0002), (.34, -.0085, 0), (.66, -.0180, 0), (1, -.0225, 0))]; paddle = [row(edge + (hi - edge) * k + s_, d * w + e) for k, s_, d, e in ((0, .006, -.0225, 0), (0, .0006, .0030, 0), (.07, 0, .0072, 0), (.42, 0, .0092, 0), (.80, 0, .0062, 0), (.96, 0, .0012, 0), (1, 0, 0, -.0040))]
    nn = S.normal(SIDE.to3d([h[:2]]))[0]; V, F = toward(grid(scoop), nn); k = np.repeat([0, .10, .45, .85, 1.0], n + 1); N = nn * (1 - .9 * k ** 2)[:, None] - np.array([0, 1.4, 0]) * (k ** 2)[:, None]      # the hollow lies in the shade of the paddle: its light comes from below and outside
    car.add("handle", "paint", V, F, N, mirror=True, ao=np.interp(k, [0, .10, .45, .85, 1], [.70, .85, .66, .34, .12])); car.add("handle", "paint", *toward(grid(paddle), nn), mirror=True, angle=50)
    P = SIDE.to3d(L.grip(h, resample(np.array(box_.buffer(.0058).exterior.coords)[:-1], 18))); q = SIDE.to3d(L.grip(h, resample(np.array(box_.buffer(-.0010).exterior.coords)[:-1], 18))); car.add("handle seam", "gap", *toward(grid([P - S.normal(P) * .0062, q - S.normal(q) * .0062], True), nn), mirror=True)
for h in L.HANDLES: handle(h)
m = np.array([.905, 1.035, .835]); ax3 = np.array([[1, 0, -.12], [0, 1, 0], [.12, 0, 1.]]); ax3 /= np.linalg.norm(ax3, axis=1, keepdims=True)
ax4 = np.array([ax3[2], ax3[0], ax3[1]]); s_ = lambda v, q: np.sign(v) * np.abs(v) ** q; t = np.linspace(0, 2 * np.pi, 18, endpoint=False); rows = []
for h_, k_ in ((-.050, .52), (-.047, .80), (-.030, .955), (-.018, .985), (-.018, 1.0), (.010, 1.0), (.036, .945), (.054, .80), (.063, .52)): rows.append(m + (s_(np.cos(t), .60) * .058 * k_)[:, None] * ax4[0] + (s_(np.sin(t), .60) * .098 * (k_ ** .8))[:, None] * ax4[1] + np.array([0, h_, 0]) + (s_(np.sin(t), .6) * -.010)[:, None] * ax4[2])
car.add("mirror", "trim", *toward(join(grid(rows[:4], True), fan(rows[0], rows[0].mean(0), True)), {"from": m}), mirror=True, angle=50); car.add("mirror", "paint", *toward(join(grid(rows[4:], True), fan(rows[-1], rows[-1].mean(0) + [0, .003, 0])), {"from": m}), mirror=True, angle=50)
car.add("mirror arm", "trim", *tube([(.870, .990, .835), (.835, .985, .845), (.800, .990, .855)], [.018, .020, .026], 8), mirror=True)
base = TOP.to3d([(.330, 0)])[0]; car.add("aerial", "trim", *ellipsoid(base + [0, .004, 0], (.020, .016, .045), 10, 4)); car.add("aerial", "trim", *tube([base + [0, .010, 0], base + [0, .115, -.125]], [.0040, .0022], 6))
P = SIDE.to3d([(1.036, .856)])[0]; nn = S.normal(P[None])[0]; car.add("repeater", "tail-clear", *block(P + nn * .002, (.034, .022, .008), .005, [[0, 0, 1], [0, 1, 0], nn], 1), mirror=True)
for x0, x1, z0 in ((.10, .60, 1.330), (-.52, .02, 1.345)):
    q = TOP.to3d([(z0 - .26 * x * x - .034, abs(x)) for x in np.linspace(x0, x1, 7)]) * np.stack([np.sign(np.linspace(x0, x1, 7) + 1e-9), np.ones(7), np.ones(7)], 1); q += S.normal(q) * .010; car.add("wiper", "trim", *tube(q, .0050, 4))
    a = TOP.to3d([(1.352 - .26 * x1 * x1, abs(x1 + .02))])[0] * [np.sign(x1), 1, 1]; car.add("wiper", "trim", *tube([a - [0, .004, 0], a * .55 + q[4] * .45 + [0, .017, 0], q[3] + [0, .008, .004]], [.0085, .0062, .0045], 5))
say("small parts", car.triangles())

# ───────────────────────── cabin ─────────────────────────
def lining(chart, poly, panes, deep, h=.05, tol=.008, ang=.7, bulge=0.):
    """Inner face of the body, seen from the cabin, with a wall round every pane that joins it to the glass."""
    pn = shapely.unary_union(panes).buffer(.0045)
    for q in polys(poly.difference(pn)):
        if q.area > 1e-3: V, N, F = lift(q, chart, h, sink=lambda p, q=q: deep + np.minimum(shapely.distance(q.boundary, shapely.points(p)) * .2, bulge)); V, N, F = reduce(V, N, F, tol, ang, .0012); car.add("lining", "interior", V, F[:, ::-1], -N, mirror=True)
    for clear in panes:
        g = clear if chart.kind == "side" else clear.intersection(half[chart.kind]); q = np.array(shapely.simplify(g, .0015).exterior.coords)[:-1]
        if chart.kind != "side": m = q[:, 1] < 2e-3; q[m, 1] = 0; q = np.roll(q, -int(np.nonzero(m & np.roll(m, -1))[0][0]) - 1, 0)
        else: q = np.vstack([q, q[:1]])
        P = chart.to3d(q); N = S.normal(P); t = np.gradient(P, axis=0); s = np.cross(N, t); s /= np.linalg.norm(s, axis=1, keepdims=True); mid = P.mean(0); s *= np.sign((s * (P - mid)).sum(1).mean()); car.add("collar", "interior", *toward(grid([P - N * .0046, P + s * .005 - N * (deep - .0007)]), {"to": mid - N.mean(0) * .02}), mirror=True)
house = shapely.make_valid(Polygon(np.concatenate([SIDE.to2d(c) for c in (L.SCREEN_SIDE[10:], L.GUTTER, L.REAR_SIDE)] + [[(-1.66, .76), (-1.02, .72), (-.86, .58), (-.80, .30), (.965, .30), (.985, .90), (1.10, .98)]]))); lining(SIDE, house, [clear_f, clear_r], .022, bulge=.012)      # not quite parallel to the skin: on the rear pillar it was seen exactly edge-on and shone through as dots
roof_in = shapely.unary_union([SCREEN, REAR, mirrored(TOP, L.SCREEN_TOP[::-1], L.GUTTER, L.REAR_TOP).buffer(.030)]); lining(TOP, roof_in.intersection(half["top"]), [screen_clear, rear_clear], .020)
def slab(rows, d): car.add("cabin", "interior", *toward(grid(rows), d), mirror=True)
def under_glass(z0, bow, xs_): q = np.array([(z0 + bow * x * x, x) for x in xs_]); P = TOP.to3d(q); return P - S.normal(P) * .0075
slab([[(0, .33, .98), (0, .33, -.86)], [(.830, .33, .98), (.830, .33, -.86)]], (0, 1, 0))
X4 = np.array([0, .27, .50, .665]); f_ = under_glass(1.330, -.27, X4); row = lambda k, y, z, X, bow=0: np.stack([X * k, np.full(4, y), z + bow * X * X], 1)          # hidden faces stay clear of the skin and are bowed: a flat one seen edge-on, or one that ends right behind the paint, shines through it as a dotted line
slab([f_, row(1.20, 1.012, 1.00, X4, -.15), row(1.22, .975, .945, X4, -.15), row(1.24, .70, .915, X4, -.15), row(1.23, .33, .930, X4, -.15)], (0, .7, -1))
X4 = np.array([0, .24, .44, .60]); f_ = under_glass(-1.758, .27, X4); slab([row(1.36, .33, -.40, X4, -.25), row(1.36, .53, -.42, X4, -.25), row(1.34, .57, -.80, X4, .20), row(1.32, .80, -1.10, X4, .20), row(1.27, 1.09, -1.28, X4, .20) - np.outer(X4 * X4, [0, .06, 0]), f_], (0, 1, 1))
for x in (.37,): car.add("seat", "interior", *block((x, .60, .18), (.50, .16, .50), .05, steps=1), mirror=True, angle=60); q = np.array([[1, 0, 0], [0, .966, -.259], [0, .259, .966]]) @ np.array([[.990, 0, .139], [0, 1, 0], [-.139, 0, .990]]); car.add("seat", "interior", *block((x, .88, -.13), (.50, .62, .13), .09, q, 1), mirror=True, angle=60); car.add("seat", "interior", *block((x, 1.24, -.235), (.26, .16, .10), .06, q, 2), mirror=True, angle=60)
sw = np.array([0, .42, -.90]); u, v, a = frame(-sw); t = np.linspace(0, 2 * np.pi, 15); car.add("wheel rim", "interior", *tube(np.array([.37, .97, .70]) + .185 * (u * np.cos(t)[:, None] + v * np.sin(t)[:, None]), .014, 4, False))
say("cabin", car.triangles())
