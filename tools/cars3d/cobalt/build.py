"""Chevrolet Cobalt (second generation), left half built and mirrored. One command: python build.py   (writes ../../../3d/cobalt.glb)
surface.py = the smooth body and its numbers · lines.py = shut lines and openings · panels.py = trimmed panels with rolled edges · here = every part."""
import os, sys, time, numpy as np, shapely
from shapely.geometry import Polygon, LineString, box
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, HERE + "/../lib"]
import carkit, surface as S, lines as L
from panels import *
from solids import *
from reduce import reduce
from scipy.interpolate import PchipInterpolator
carkit.COLOURS.update({"lamp-lit": (.76, .79, .84), "tail-dark": (.23, .02, .03)})          # two lamp materials of js/stage/cars.js that the shared kit does not list yet
T0 = time.time(); say = lambda *a: print("%5.1f s" % (time.time() - T0), *a, flush=True)
car = carkit.Car("cobalt"); GAP, LIP = .0021, .0030; CUT = GAP + LIP
WHEEL_F, WHEEL_R = (S.TRACK_F / 2, S.TYRE, S.AXLE_F), (S.TRACK_R / 2, S.TYRE, S.AXLE_R)
under = lambda z: np.interp(z, S.zs, S._under)

# ───────────────────────── painted skin ─────────────────────────
class Edges:
    """What kind of edge a border point has: the nearest marked curve decides. radius, depth and dark floor of the rolled edge."""
    KIND = dict(shut=(LIP, .013, GAP + .0016, 1), window=(.0030, .010, 0, 1), arch=(.0060, .034, 0, 0), low=(.0080, .060, 0, 1), lamp=(LIP, .020, 0, 1), hole=(.0035, .030, 0, 1), mouth=(.0035, .0075, 0, 1), pocket=(.0045, .008, 0, 0), recess=(.0040, .018, 0, 0), flap=(LIP, .009, GAP + .0016, 1), grip=(.0024, .0075, 0, 1))
    def __init__(self): self.P, self.K = [], []
    def mark(self, kind, P): self.P.append(np.asarray(P)); self.K += [kind] * len(P); return P
    def __call__(self, p):
        d, i = cKDTree(np.concatenate(self.P)).query(p); k = [self.K[j] if e < (.0088 if self.K[j] == "arch" else .02) else "shut" for e, j in zip(d, i)]; return np.array([self.KIND[q] for q in k]).T
EDGE = Edges(); face3 = lambda pts, step=.008: FACE.to3d(smooth(pts, step) * [1, 1])
holes3 = {}
for name in ("GRILLE_UP", "GRILLE_LOW", "INTAKE"): holes3[name] = EDGE.mark("mouth" if name == "INTAKE" else "hole", face3(getattr(L, name)))
EDGE.mark("lamp", L.HEAD); EDGE.mark("lamp", L.TAIL_L); arches = {c: EDGE.mark("arch", SIDE.to3d(np.vstack([[[c + S.ARCH_R, y] for y in (.285, .300, .315)], L.arch(c)[1:-1], [[c - S.ARCH_R, y] for y in (.315, .300, .285)]]))) for c in (S.AXLE_F, S.AXLE_R)}
for c in arches: EDGE.mark("arch", SIDE.to3d(np.array(shapely.segmentize(shapely.LineString(np.maximum(L.arch(c)[1:-1], [-9, .285])), .003).coords)))          # close together: only what lies on the arch gets its edge, a seam that runs into it stays a seam
for c in (L.SCREEN_SIDE, L.SCREEN_TOP, L.REAR_TOP, L.REAR_SIDE, L.REAR_LOW[8:], SIDE.to3d(L.WINDOWS)): EDGE.mark("window", c)
EDGE.mark("lamp", L.BONNET_REAR)          # beside the screen it is an open edge, not a shut line
z = np.arange(-2.2, 2.2, .01); low = np.stack([np.full(len(z), .80), under(z) + .010, z], 1); EDGE.mark("low", low)
for zz in (2.0, 2.1, 2.2, -2.0, -2.1, -2.2): EDGE.mark("low", np.stack([np.linspace(0, .8, 60), np.full(60, under(zz) + .010), np.full(60, zz)], 1))

for c in (L.WING_BUMPER, L.TAIL_BUMPER, L.GUTTER, L.BONNET_SIDE, L.BONNET_FRONT, L.BOOT_SIDE, L.BOOT_LOW, SIDE.to3d(np.maximum(L.B_LINE, [-9, .31])), SIDE.to3d(L.PILLAR_LINE)):      # they run into lamps and windows and stay shut lines there: marked every 2 mm, else the dense marks of a lamp win between two points
    at = np.r_[0, np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))]; EDGE.mark("shut", np.stack([np.interp(np.arange(0, at[-1], .002), at, q) for q in c.T], 1))

def ring2(chart, *curves): return shapely.make_valid(Polygon(np.concatenate([chart.to2d(c) for c in curves])))
def seams(chart, *curves): return shapely.unary_union([ribbon(chart, c, CUT) for c in curves])
def skin(chart, region, cuts=(), extra=None, h=.014, fine=1.0, keep=.0004):
    """region minus cuts -> dense meshes, one per separate panel."""
    g = region
    for c in cuts: g = g.difference(c)
    out = []
    for p in polys(g):
        if p.area < keep: continue
        e = None if extra is None else extra[shapely.contains_xy(p, extra)]; V, N, F = lift(p, chart, h, e); out.append((V, N, F, fine))
    return out
grow = lambda q, r: Polygon(q).buffer(r, join_style="mitre")
half = {"nose": box(0, -1, 3, 3), "tail": box(0, -1, 3, 3), "front": box(-3, 0, 3, 3), "back": box(-3, 0, 3, 3), "top": box(-3, 0, 3, 3)}
def mirror_closed(chart, *curves):
    """Left half of a region: the curves run from the centre line and back to it; along each of them half a gap is taken away."""
    return ring2(chart, *curves).difference(seams(chart, *curves)).intersection(half[chart.kind])

say("lines ready"); dense = []
arch_f = np.concatenate([L.arch(S.AXLE_F, .006)]); arch_r = L.arch(S.AXLE_R, .006)
def offsets(c, ks): return np.concatenate([L.arch(c, k)[6:-6] for k in ks])
zc = np.arange(-.92, 1.03, .009); crease = np.concatenate([np.stack([zc, f(zc) + d], 1) for f in (S.DOOR_CREASE, S.SILL_LEDGE) for d in (-.045, -.026, -.013, -.0045, .0005)])
feature = np.concatenate([offsets(S.AXLE_F, (.018, .030, .045, .062)), offsets(S.AXLE_R, (.018, .030, .045, .062)), crease])
# side: wing, doors, pillars with roof rail, quarter, sill
zz = np.linspace(-1.56, 1.62, 60); lowline = np.stack([zz, under(zz) + .010], 1)
back_, front_ = (L.SCREEN_SIDE, L.GUTTER, L.REAR_SIDE, L.BOOT_SIDE, L.TAIL_OUT, L.TAIL_BUMPER), (L.WING_BUMPER[::-1], L.HEAD_OUT, L.BONNET_SIDE)
side = shapely.make_valid(Polygon(np.concatenate([SIDE.to2d(c) for c in back_] + [lowline] + [SIDE.to2d(c) for c in front_]))).difference(seams(SIDE, *back_, *front_))
win = Polygon(L.WINDOWS); on_side = lambda q: SIDE.to3d(np.maximum(q, [-9, .31])); doors = seams(SIDE, on_side(np.vstack([L.DOORS, L.DOORS[:1]]))); bline = seams(SIDE, on_side(L.B_LINE)).difference(win)
flap3 = EDGE.mark("flap", on_side(np.vstack([L.FUEL_FLAP, L.FUEL_FLAP[:1]])))
GRIP_HOLES = [shapely.simplify(Polygon(L.grip(h)).buffer(.0024), .0006) for h in L.HANDLES]
for g_ in GRIP_HOLES: EDGE.mark("grip", SIDE.to3d(np.array(shapely.segmentize(g_, .004).exterior.coords)))
FINE_WING = .85                                                                 # the wing and quarter panel show long reflections: tighter limits there
SIDE_CUTS = [grow(L.WINDOWS, .0032), doors, bline.intersection(Polygon(L.DOORS)), Polygon(arch_f), Polygon(arch_r), seams(SIDE, on_side(L.PILLAR_LINE)).difference(Polygon(L.DOORS)), *GRIP_HOLES]
quarter = skin(SIDE, side, SIDE_CUTS, feature); big = max(range(len(quarter)), key=lambda i: len(quarter[i][2])); dense += [q for i, q in enumerate(quarter) if i != big]
main, flap = (*quarter[big][:3], FINE_WING), skin(SIDE, Polygon(L.FUEL_FLAP).difference(seams(SIDE, flap3)))
say("side", len(dense))
# roof, bonnet, boot lid
dense += skin(TOP, mirror_closed(TOP, L.SCREEN_TOP[::-1], L.GUTTER, L.REAR_TOP), h=.022, fine=1.25)
dense += skin(FRONT, mirror_closed(FRONT, L.BONNET_FRONT[::-1], L.HEAD_TOP[::-1], L.BONNET_SIDE, L.BONNET_REAR), h=.016)
def fold_rows(chart, xs_, a0, a1, levels):
    """Rows of points that follow a fold across the car: on each row the metal looks in the same direction (degrees from straight up). The reduction keeps the rows, so the fold stays one clean line."""
    a = np.arange(a0, a1, .0008); q = np.stack([np.tile(a, len(xs_)), np.repeat(xs_, len(a))], 1); n = S.normal(chart.to3d(q)); t = np.maximum.accumulate(np.degrees(np.arctan2(-n[:, 2], n[:, 1])).reshape(len(xs_), -1), 1) + a * 1e-3
    return [np.stack([S.gaussian_filter1d([np.interp(v, r, a) for r in t], 2, mode="nearest"), xs_], 1) for v in levels]
ROWS = fold_rows(BACK, np.arange(0, .70, .0125), .34, .66, (5, 9, 15, 23, 33, 45, 57, 68, 78, 87)); FOLD3 = np.concatenate([BACK.to3d(r) for r in ROWS]); fold_id = np.repeat(np.arange(len(ROWS)), [len(r) for r in ROWS]); fold_tree = cKDTree(np.nan_to_num(FOLD3, nan=9))
dense += skin(BACK, mirror_closed(BACK, L.REAR_LOW[::-1], L.BOOT_SIDE, L.TAIL_IN[::-1], L.BOOT_LOW), extra=np.concatenate(ROWS), h=.011, fine=.72)
say("roof, bonnet, boot")
# bumpers
t = np.linspace(2.3, 1.45, 60); edge = NOSE.to3d(np.stack([np.linspace(1.15, 0, 60), np.interp(np.linspace(1.15, 0, 60), [0, .8, 1.15], [under(2.2) + .012, under(1.9) + .012, under(1.6) + .012])], 1)); EDGE.mark("low", edge)
def arch_in(chart, c):
    """The arch opening in another chart, run straight down past the lower edge."""
    q = L.arch(c, .006); q = chart.to2d(SIDE.to3d(q[q[:, 1] > .30])); return Polygon(np.vstack([[[q[0, 0], 0]], q, [[q[-1, 0], 0]]]))
bump = mirror_closed(NOSE, L.BONNET_FRONT[::-1], L.HEAD_IN, L.WING_BUMPER, edge)
FOG = L.on(NOSE, [(.990, .418, "c"), (.915, .470), (.846, .4865), (.724, .475), (.647, .459), (.604, .433), (.574, .388), (.570, .354), (.597, .3355), (.693, .3345), (.795, .3445), (.905, .3625), (.955, .385)], True)
fog = NOSE.to2d(EDGE.mark("pocket", FOG)); cut3 = [Polygon(NOSE.to2d(holes3[k])).buffer(.0035 if k != "INTAKE" else .0035) for k in holes3]
uu = np.arange(0, 1.0, .011); folds = np.concatenate([np.stack([uu, S.shoulder(uu) + d], 1) for d in (-.022, -.008, -.002, .004, .011, .022, .036)] + [np.stack([uu, S.lower(uu) + d], 1) for d in (-.018, -.006, .000, .006, .016)])
yy = np.arange(.585, .86, .009); folds = np.concatenate([folds] + [NOSE.to2d(FACE.to3d(np.stack([S.shield(yy) + d, yy], 1))) for d in (-.010, -.003, .003, .012, .026, .042)])
dense += skin(NOSE, bump, [arch_in(NOSE, S.AXLE_F), *cut3, Polygon(fog).buffer(.0065)], np.concatenate([NOSE.to2d(SIDE.to3d(offsets(S.AXLE_F, (.018, .030, .045, .062)))), folds]), h=.012)
say("front bumper")
edge_r = TAIL.to3d(np.stack([np.linspace(1.15, 0, 60), np.interp(np.linspace(1.15, 0, 60), [0, .8, 1.15], [under(-2.2) + .012, under(-1.95) + .012, under(-1.6) + .012])], 1)); EDGE.mark("low", edge_r)
bump_r = mirror_closed(TAIL, L.BOOT_LOW[::-1], L.TAIL_LOW[::-1], L.TAIL_BUMPER, edge_r)
LEDGE, ut = (-.0070, -.0025, .0025, .0070), np.arange(.46, 1.16, .011)
PLATE = smooth([(-.30, .589), (.462, .589, "c"), (.448, .560), (.395, .452), (.372, .424), (.330, .412), (.20, .408), (-.30, .408)], .01); recess = EDGE.mark("recess", STERN.to3d(PLATE))
dense += skin(TAIL, bump_r, [arch_in(TAIL, S.AXLE_R), Polygon(TAIL.to2d(recess)).buffer(.004)], np.concatenate([TAIL.to2d(SIDE.to3d(offsets(S.AXLE_R, (.018, .030, .045, .062))))] + [np.stack([ut, S.tail_fold(ut) + d], 1) for d in LEDGE]), h=.012, fine=1.2)
say("rear bumper", sum(len(d[2]) for d in dense), "dense triangles")
TOL, ANG, EDG, FLAT, FOLD = .0009, .027, .0014, .42, 2.2                                                   # limits of the reduction: metres, radians, metres

def rows_of(V):
    """Numbers the points that lie on the edges of the folds (door crease, sill ledge, bumper shoulder, grille shield)."""
    x, y, z = np.abs(V[:, 0]), V[:, 1], V[:, 2]; u = np.arctan2(x, np.maximum(z - 1.25, 1e-3)); r = np.zeros(len(V), int); k = 0
    for t, on in ((y - S.DOOR_CREASE(z), np.abs(z) < 1.05), (y - S.SILL_LEDGE(z), np.abs(z) < 1.05)):
        for d in (-.0045, .0005): k += 1; r[on & (np.abs(t - d) < 2e-5)] = k
    for d in (-.002, .004): k += 1; r[(z > 1.55) & (u < 1.0) & (np.abs(y - S.shoulder(u) - d) < 2e-5)] = k
    ub = np.arctan2(x, np.maximum(-1.25 - z, 1e-3))
    for d in LEDGE: k += 1; r[(z < -1.6) & (np.abs(y - S.tail_fold(ub) - d) < 2e-5)] = k
    d, i = fold_tree.query(V); r = np.where(d < 1e-6, k + 1 + fold_id[i], r)                       # rows along the upper fold of the boot lid
    return r
thin = lambda ds: [reduce(V, N, F, TOL * f, ANG * f, EDG * max(f, 1), flat=FLAT, fold=FOLD, row=rows_of(V)) for V, N, F, f in ds]; panels = thin(dense); say("reduced to", sum(len(p[2]) for p in panels), [len(p[2]) for p in panels])
def with_flap(V, N, F):
    """The finished left side panel with the opening for the fuel flap cut in: only the triangles that the flap touches are replaced, so both sides of the car stay equal elsewhere."""
    q = SIDE.to2d(V); hole = Polygon(L.FUEL_FLAP).union(seams(SIDE, flap3)); hole = shapely.simplify(shapely.make_valid(Polygon(hole.exterior)), .0005); tri = shapely.polygons(q[F]); hit = shapely.intersects(tri, hole.buffer(.006)) & (N[F].mean(1)[:, 0] > .3)
    ring = shapely.union_all(tri[hit], grid_size=0).difference(hole); T = np.array([t.exterior.coords[:3] for t in shapely.constrained_delaunay_triangles(ring).geoms]); new = np.array(hole.exterior.coords)[:-1]; P = SIDE.to3d(new); allq = np.vstack([q, new]); keep = np.unique(F[hit]); pool = np.concatenate([keep, len(q) + np.arange(len(new))])
    G = pool[cKDTree(allq[pool]).query(T.reshape(-1, 2))[1]].reshape(-1, 3); V, N = np.vstack([V, P]), np.vstack([N, S.normal(P)]); G = G[(G[:, 0] != G[:, 1]) & (G[:, 1] != G[:, 2]) & (G[:, 0] != G[:, 2])]; fn = np.cross(V[G[:, 1]] - V[G[:, 0]], V[G[:, 2]] - V[G[:, 0]]); G = np.where(((fn * N[G[:, 0]]).sum(1) < 0)[:, None], G[:, ::-1], G)
    F = np.vstack([F[~hit], G]); use = np.unique(F); idx = np.zeros(len(V), int); idx[use] = np.arange(len(use)); return V[use], N[use], idx[F]
def paint_panels(ps, only=0, material="paint", kind=EDGE):
    """Panels with their rolled edges and groove floors; only = 0 both sides of the car, 1 left, -1 right."""
    n = 0; put = lambda name, m, V, F, N: car.add(name, m, V * [only or 1, 1, 1], F if only >= 0 else F[:, ::-1], N * [only or 1, 1, 1], mirror=not only)
    for V, N, F in ps:
        lip, floor = rolled(V, N, F, kind); q = [(V, N, F)] + ([lip] if lip else []); o = np.cumsum([0] + [len(x[0]) for x in q[:-1]])
        put("panel", material, np.concatenate([x[0] for x in q]), np.concatenate([x[2] + k for x, k in zip(q, o)]), np.concatenate([x[1] for x in q])); n += sum(len(x[2]) for x in q)
        if floor: put("floor", material, floor[0], floor[2], floor[1]); n += len(floor[2])
    return n
# the lines between the panels, and the rims of the openings in the nose
def line(chart, c, cut=None, **k):
    """Draws a curve (3D points on the body), without the part inside `cut` (an outline in the chart)."""
    q = chart.to2d(c); g = LineString(q[np.concatenate([[True], np.linalg.norm(np.diff(q, axis=0), axis=1) > 1e-5])]).segmentize(.01); g = g if cut is None else g.difference(cut)
    for part in shapely.get_parts(shapely.line_merge(g) if g.geom_type.startswith("Multi") else g):
        if part.length > .012: P = chart.to3d(np.array(part.coords)); car.line(P, S.normal(P), **k)
DOOR, WIN = Polygon(L.DOORS), grow(L.WINDOWS, .0032)
line(SIDE, on_side(np.vstack([L.DOORS, L.DOORS[:1]])), unary_union([Polygon(arch_f), Polygon(arch_r)])); line(SIDE, on_side(L.B_LINE), WIN.union(box(-3, 0, 3, .336)).union(box(-3, 1.2, 3, 3))); line(SIDE, on_side(L.PILLAR_LINE), DOOR)
for chart, c in ((SIDE, L.WING_BUMPER), (SIDE, L.TAIL_BUMPER), (TOP, L.GUTTER), (FRONT, L.BONNET_SIDE), (FRONT, L.BONNET_FRONT), (BACK, L.BOOT_SIDE), (TAIL, L.BOOT_LOW)): line(chart, c, Polygon(arch_f).union(Polygon(arch_r)) if chart is SIDE else None)
line(SIDE, flap3 * [1, 1, 1], mirror=False); car.parts[-1]["V"][:, 0] *= -1; car.parts[-1]["N"][:, 0] *= -1; car.parts[-1]["F"] = car.parts[-1]["F"][:, ::-1]      # the fuel flap is on the right side only
line(NOSE, np.vstack([FOG, FOG[:1]]), rim=True); line(NOSE, holes3["INTAKE"], box(-1, .40, .30, 1), rim=True)      # the rest hides behind the number plate
for g_ in GRIP_HOLES: line(SIDE, SIDE.to3d(np.array(g_.exterior.coords)), rim=True)
say("skin triangles (half)", paint_panels(panels), "left side", paint_panels(thin([main]), 1), "right side with flap", paint_panels([with_flap(*thin([main])[0])] + thin(flap), -1))
exec(open(HERE + "/parts.py").read())
# ───────────────────────── finish ─────────────────────────
place = lambda c: [round(float(v), 4) for v in c]                                # the glare stands in the middle of the lens surface
extras = dict(lampHead=place(head_g), lampTail=place(tail_c), wheelRadius=S.TYRE, wheels=[[s * w[0], w[1], w[2]] for w in (WHEEL_F, WHEEL_R) for s in (1, -1)])
if __name__ == "__main__":
    out = sys.argv[1] if len(sys.argv) > 1 else HERE + "/../../../3d/cobalt.glb"; car.wheel_places = extras["wheels"]
    if "--quick" not in sys.argv: car.bake(); say("baked")
    table = {}
    for q in car.parts: table[q["name"]] = table.get(q["name"], 0) + len(q["F"]) * (4 if q["wheel"] else 1)
    print(", ".join(f"{k.replace('-r', '')} {v}" for k, v in sorted(table.items(), key=lambda t: -t[1]) if v > 150))
    raw = "/tmp/cobalt_raw.glb"; car.write(raw, extras); print("triangles", car.triangles(), "bytes", carkit.pack(raw, out)); say("written", out)
