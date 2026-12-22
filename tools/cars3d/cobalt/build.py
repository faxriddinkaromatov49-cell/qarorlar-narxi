"""Chevrolet Cobalt (second generation), left half built and mirrored. One command: python build.py   (writes ../../../3d/cobalt.glb)
surface.py = the smooth body and its numbers · lines.py = shut lines and openings · panels.py = trimmed panels with rolled edges · here = every part."""
import os, sys, time, numpy as np, shapely
from shapely.geometry import Polygon, LineString, box
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, HERE + "/../lib"]
import carkit, surface as S, lines as L
from panels import *
from solids import *
from reduce import reduce
T0 = time.time(); say = lambda *a: print("%5.1f s" % (time.time() - T0), *a, flush=True)
car = carkit.Car("cobalt"); GAP, LIP = .0021, .0030; CUT = GAP + LIP
WHEEL_F, WHEEL_R = (S.TRACK_F / 2, S.TYRE, S.AXLE_F), (S.TRACK_R / 2, S.TYRE, S.AXLE_R)
under = lambda z: np.interp(z, S.zs, S._under)

# ───────────────────────── painted skin ─────────────────────────
class Edges:
    """What kind of edge a border point has: the nearest marked curve decides. radius, depth and dark floor of the rolled edge."""
    KIND = dict(shut=(LIP, .013, GAP + .0016, 0), window=(.0030, .010, 0, 1), arch=(.0060, .034, 0, 0), low=(.0080, .060, 0, 1), lamp=(LIP, .020, 0, 1), hole=(.0035, .030, 0, 1), pocket=(.0045, .008, 0, 0), recess=(.0040, .018, 0, 0))
    def __init__(self): self.P, self.K = [], []
    def mark(self, kind, P): self.P.append(np.asarray(P)); self.K += [kind] * len(P); return P
    def __call__(self, p):
        d, i = cKDTree(np.concatenate(self.P)).query(p); k = [self.K[j] if e < .02 else "shut" for e, j in zip(d, i)]; return np.array([self.KIND[q] for q in k]).T
EDGE = Edges(); face3 = lambda pts, step=.008: FACE.to3d(smooth(pts, step) * [1, 1])
holes3 = {}
for name in ("GRILLE_UP", "GRILLE_LOW", "INTAKE"): holes3[name] = EDGE.mark("hole", face3(getattr(L, name)))
EDGE.mark("lamp", L.HEAD); EDGE.mark("lamp", L.TAIL_L); arches = {c: EDGE.mark("arch", SIDE.to3d(L.arch(c)[1:-1][8:-8])) for c in (S.AXLE_F, S.AXLE_R)}
for c in (L.SCREEN_SIDE, L.SCREEN_TOP, L.REAR_TOP, L.REAR_SIDE, L.REAR_LOW[8:], SIDE.to3d(L.WINDOWS)): EDGE.mark("window", c)
z = np.arange(-2.2, 2.2, .01); low = np.stack([np.full(len(z), .80), under(z) + .010, z], 1); EDGE.mark("low", low)
for zz in (2.0, 2.1, 2.2, -2.0, -2.1, -2.2): EDGE.mark("low", np.stack([np.linspace(0, .8, 60), np.full(60, under(zz) + .010), np.full(60, zz)], 1))

def ring2(chart, *curves): return shapely.make_valid(Polygon(np.concatenate([chart.to2d(c) for c in curves])))
def wide(p): """Lets a half outline run over the centre line, so that shrinking does not move that edge."""; return p
def skin(chart, region, cuts=(), extra=None, h=.014, fine=1.0, keep=.0004):
    """region minus cuts -> dense meshes, one per separate panel."""
    g = region
    for c in cuts: g = g.difference(c)
    out = []
    for p in polys(g):
        if p.area < keep: continue
        e = None if extra is None else extra[shapely.contains_xy(p, extra)]; V, N, F = lift(p, chart, h, e); out.append((V, N, F, fine))
    return out
line = lambda q, r=CUT: LineString(q).buffer(r, cap_style="flat", join_style="mitre")
grow = lambda q, r: Polygon(q).buffer(r, join_style="mitre")
half = {"nose": box(0, -1, 3, 3), "tail": box(0, -1, 3, 3), "front": box(-3, 0, 3, 3), "back": box(-3, 0, 3, 3), "top": box(-3, 0, 3, 3)}
def mirror_closed(chart, *curves):
    """Closed region whose first and last points lie on x = 0: mirrored over the centre line, shrunk by CUT, then cut to the left half."""
    q = np.concatenate([chart.to2d(c) for c in curves]); k = 0 if chart.kind in ("nose", "tail") else 1; m = q.copy(); m[:, k] *= -1; g = shapely.make_valid(Polygon(np.vstack([q, m[::-1]]))).buffer(-CUT, join_style="mitre"); return g.intersection(half[chart.kind])

say("lines ready"); dense = []
arch_f = np.concatenate([L.arch(S.AXLE_F, .006)]); arch_r = L.arch(S.AXLE_R, .006)
def offsets(c, ks): return np.concatenate([L.arch(c, k)[6:-6] for k in ks])
zc = np.arange(-.92, 1.03, .016); crease = np.concatenate([np.stack([zc, f(zc) + d], 1) for f in (S.DOOR_CREASE, S.SILL_LEDGE) for d in (-.045, -.026, -.013, -.0045, .0005)])
feature = np.concatenate([offsets(S.AXLE_F, (.018, .030, .045, .062)), offsets(S.AXLE_R, (.018, .030, .045, .062)), crease])
# side: wing, doors, pillars with roof rail, quarter, sill
zz = np.linspace(-1.56, 1.62, 60); lowline = np.stack([zz, under(zz) + .010], 1)
side = shapely.make_valid(Polygon(np.concatenate([SIDE.to2d(c) for c in (L.SCREEN_SIDE, L.GUTTER, L.REAR_SIDE, L.BOOT_SIDE, L.TAIL_TIP, L.TAIL_OUT, L.TAIL_BUMPER)] + [lowline] + [SIDE.to2d(c) for c in (L.WING_BUMPER[::-1], L.HEAD_OUT, L.BONNET_SIDE)]))).buffer(-CUT, join_style="mitre")
win = Polygon(L.WINDOWS); bline = line(L.B_LINE).difference(win)
dense += skin(SIDE, side, [grow(L.WINDOWS, .0032), Polygon(L.DOORS).exterior.buffer(CUT, join_style="mitre"), bline.intersection(Polygon(L.DOORS)), Polygon(arch_f), Polygon(arch_r), line(L.PILLAR_LINE).difference(Polygon(L.DOORS))], feature)
say("side", len(dense))
# roof, bonnet, boot lid
dense += skin(TOP, mirror_closed(TOP, L.SCREEN_TOP[::-1], L.GUTTER, L.REAR_TOP), h=.022, fine=1.25)
dense += skin(FRONT, mirror_closed(FRONT, L.BONNET_FRONT[::-1], L.HEAD_TOP[::-1], L.BONNET_SIDE, L.BONNET_REAR), h=.016)
dense += skin(BACK, mirror_closed(BACK, L.REAR_LOW[::-1], L.BOOT_SIDE, L.TAIL_IN[::-1], L.BOOT_LOW), h=.013)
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
PLATE = smooth([(-.30, .589), (.462, .589, "c"), (.448, .560), (.395, .452), (.372, .424), (.330, .412), (.20, .408), (-.30, .408)], .01); recess = EDGE.mark("recess", STERN.to3d(PLATE))
dense += skin(TAIL, bump_r, [arch_in(TAIL, S.AXLE_R), Polygon(TAIL.to2d(recess)).buffer(.004)], TAIL.to2d(SIDE.to3d(offsets(S.AXLE_R, (.018, .030, .045, .062)))), h=.012, fine=1.2)
say("rear bumper", sum(len(d[2]) for d in dense), "dense triangles")
TOL, ANG, EDG = .0012, .056, .0014                                                   # limits of the reduction: metres, radians, metres
panels = [reduce(V, N, F, TOL * f, ANG * f, EDG * f) for V, N, F, f in dense]; say("reduced to", sum(len(p[2]) for p in panels), [len(p[2]) for p in panels])
def paint_panels(ps, material="paint", kind=EDGE):
    n = 0
    for V, N, F in ps:
        lip, floor = rolled(V, N, F, kind); q = [(V, N, F)] + ([lip] if lip else []); o = np.cumsum([0] + [len(x[0]) for x in q[:-1]])
        car.add("panel", material, np.concatenate([x[0] for x in q]), np.concatenate([x[2] + k for x, k in zip(q, o)]), np.concatenate([x[1] for x in q]), mirror=True); n += sum(len(x[2]) for x in q)
        if floor: car.add("floor", "gap", floor[0], floor[2], floor[1], mirror=True); n += len(floor[2])
    return n
say("skin triangles (half)", paint_panels(panels))
exec(open(HERE + "/parts.py").read())
# ───────────────────────── finish ─────────────────────────
extras = dict(lampHead=[round(float(v), 4) for v in head_c], lampTail=[round(float(v), 4) for v in tail_c], wheelRadius=S.TYRE, wheels=[[s * w[0], w[1], w[2]] for w in (WHEEL_F, WHEEL_R) for s in (1, -1)])
if __name__ == "__main__":
    out = sys.argv[1] if len(sys.argv) > 1 else HERE + "/../../../3d/cobalt.glb"; car.wheel_places = extras["wheels"]
    if "--quick" not in sys.argv: car.bake(); say("baked")
    table = {}
    for q in car.parts: table[q["name"]] = table.get(q["name"], 0) + len(q["F"]) * (4 if q["wheel"] else 1)
    print(", ".join(f"{k.replace('-r', '')} {v}" for k, v in sorted(table.items(), key=lambda t: -t[1]) if v > 150))
    raw = "/tmp/cobalt_raw.glb"; car.write(raw, extras); print("triangles", car.triangles(), "bytes", carkit.pack(raw, out)); say("written", out)
