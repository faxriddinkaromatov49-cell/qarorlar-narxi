"""Builds 3d/saga.glb: python build.py [--fast]    (see README.md)"""
import os, sys, time
import numpy as np, shapely
from shapely.geometry import Polygon, LineString, Point, box
from shapely.ops import unary_union
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, HERE + "/../lib"]
import carkit, shape
from shape import ZF, ZR, YW, RT, HALF
from curves import C
from mesh import *

T0 = time.time(); car = carkit.Car("saga"); GAP = .0025       # half width of a shut line
skins = []                                                     # (skin, lip arguments or None)
def skin(chart, poly, material, name, lipped=dict(), **k):
    for i, p in enumerate(polys(poly)): skins.append((Skin(chart, p, material, f"{name}{i or ''}", **k), lipped))
def fl(chart, *names): return [chart.flat(C[n]) if isinstance(n, str) else chart.flat(n) for n in names]
def rev(a): return a[::-1]
def axis(P): P = np.array(P, float); P[:, 0] = 0; return P     # the same point on the middle line

# ───────── lines on the body that several parts share (3D points) ─────────
def arch(zc, r=.350, a0=-25, a1=205, n=60): t = np.radians(np.linspace(a0, a1, n)); return np.stack([np.full(n, .84), YW + r * np.sin(t), zc + r * np.cos(t)], 1)
ws_low = lambda x: 1.052 - .30 * x * x; ws_top = lambda x: .425 - .36 * x * x; rw_low = lambda x: -1.712 + .125 * x * x; rw_top = lambda x: -1.118 + .30 * x * x; hood_back = lambda x: ws_low(x) + .030
xs = np.linspace(0, 1, 24)
def curve_top(f, x1): x = xs * x1; return np.stack([x, 0 * x + 1, f(x)], 1)
gutter = smooth(np.array([[.523, 0, .334], [.546, 0, .20], [.560, 0, 0], [.566, 0, -.25], [.562, 0, -.55], [.546, 0, -.85], [.520, 0, -1.042]]), .002)
hood_side = np.concatenate([C["hoodSide"][:-1], [[.640, .93, hood_back(.640)]]])
ws_side = np.array([[.646, 0, ws_low(.646)], [.612, 0, .735], [.566, 0, .52], [.523, 0, .334]])
rw_side = np.array([[.572, 0, rw_low(.572)], [.558, 0, -1.45], [.540, 0, -1.25], [.520, 0, -1.042]])
S3 = lambda P: SIDE.flat(TOP.lift(P[:, [0, 2]]))              # a line drawn in the top view, seen in the side chart

# ───────── side of the car ─────────
zz = np.linspace(-2.05, 2.05, 80); low = SIDE.flat(np.stack([0 * zz + .77, shape.floor(zz) + .004, zz], 1))
side = Polygon(np.concatenate([low, [[2.2, low[-1, 1]], [2.2, 1.2], [-2.3, 1.2], [-2.3, low[0, 1]]]]))
front_cut = np.concatenate([smooth(fl(SIDE, "fbLine")[0]), smooth(fl(SIDE, rev(C["lampRear"][:4]))[0]), smooth(S3(hood_side)), smooth(S3(ws_side)), S3(gutter), rev(smooth(S3(rw_side)))])
back_cut = np.concatenate([smooth(fl(SIDE, C["bootSide"][:5])[0]), smooth(fl(SIDE, C["tailTop"][4:])[0]), smooth(fl(SIDE, "tailOut")[0])[:14], smooth(fl(SIDE, "bqLine")[0])])
A1, A2 = SIDE.flat(arch(ZF)), SIDE.flat(arch(ZR)); hole = unary_union([Polygon(A1), Polygon(A2), Polygon(np.concatenate([SIDE.flat(arch(ZF, .350, 0, 180)), [[ZF - .350, -.9], [ZF + .350, -.9]]])), Polygon(np.concatenate([SIDE.flat(arch(ZR, .350, 0, 180)), [[ZR - .350, -.9], [ZR + .350, -.9]]]))])
ring = np.concatenate([[[1.30, -.9]], [[1.50, front_cut[0, 1] - .05]], front_cut, back_cut, [[-1.30, back_cut[-1, 1] - .03], [-1.30, -.9]]])
region = max(polys(Polygon(ring).buffer(0).intersection(side).difference(hole)), key=lambda g: g.area)
dlo = outline(*fl(SIDE, C["dlo"], C["dloLow"]), r=.012, s=.0015)
doors = [smooth(np.concatenate([fl(SIDE, C["doorF"][1:])[0]]), .0012), smooth(fl(SIDE, C["doorB"])[0], .0012), smooth(fl(SIDE, C["doorRm"])[0], .0015)]
doors[1] = np.concatenate([doors[1], [doors[1][-1] + [0, -.012]]])
low_door = smooth(np.concatenate([[doors[2][-1]], SIDE.flat(np.array([[.805, .352, -.5], [.805, .349, 0], [.803, .345, .4]])), [doors[0][-1]]]), .001)
flap = rounded(Polygon(SIDE.flat(C["flap"])), .018)
lines = [LineString(d) for d in doors] + [LineString(low_door), flap.exterior]
panel = region.buffer(-GAP).difference(unary_union([l.buffer(GAP) for l in lines])).difference(dlo.buffer(.001))
panel = [p for p in polys(panel) if p.area > 3e-4]
skin(SIDE, shapely.MultiPolygon(panel), "paint", "side", grid=(.014, .006), err=.0006)
skin(SIDE, unary_union([l.buffer(.008) for l in lines]).union(LineString(front_cut).buffer(.009)).union(LineString(back_cut).buffer(.009)).difference(dlo.buffer(.002)).difference(hole), "gap", "gapside", lipped=None, off=-.0088, err=.002)

# side windows: black frame, B-pillar, divider, mirror patch, then the panes
bp = Polygon(np.concatenate([fl(SIDE, C["bpR"])[0] + [[0, .05], [0, -.05]], rev(fl(SIDE, C["bpF"])[0] + [[0, .05], [0, -.05]])]))
qd = fl(SIDE, C["qdiv"])[0]; qd = LineString([qd[0] + (qd[0] - qd[1]) * .3, qd[1] + (qd[1] - qd[0]) * .3]).buffer(.0055)
sail = Polygon(SIDE.flat(np.array([[.68, 1.07, .60], [.70, .85, .62], [.74, .80, .95], [.68, 1.2, .95]])))
panes = rounded(dlo.buffer(-.013).difference(unary_union([bp, qd, sail])), .006)
skin(SIDE, dlo.buffer(-.001).difference(panes.buffer(.0005)), "gloss-black", "frame", lipped=dict(r=.0012, depth=.009), off=-.0025, err=.0006)
skin(SIDE, panes.buffer(.001), "glass", "sideglass", lipped=None, off=-.0060, err=.0008)

# ───────── bonnet, windscreen, roof, rear window (top view) ─────────
half = box(0, -3, 1, 3)
def topline(P): return P[:, [0, 2]]
hood = Polygon(np.concatenate([smooth(topline(C["grilleTop"])[::-1]), smooth(topline(C["lampTop"])), smooth(topline(hood_side)), rev(topline(curve_top(hood_back, .640)))])).buffer(0)
ax = lambda p: p.buffer(-GAP).union(p.intersection(box(0, -3, .03, 3)).buffer(-GAP).union(box(0, 0, 0, 0))).intersection(half)
def inset(p, g=GAP):                                       # shrink, but not along the middle line
    m = shapely.affinity.scale(p, -1, 1, origin=(0, 0)); return unary_union([p, m, p.intersection(box(-.01, -3, .01, 3)).buffer(.002)]).buffer(-g).intersection(half)
import shapely.affinity
skin(TOP, inset(hood), "paint", "hood", err=.0005)
screen = Polygon(np.concatenate([topline(curve_top(ws_low, .646)), smooth(topline(ws_side)), rev(topline(curve_top(ws_top, .523)))])).buffer(0)
back = Polygon(np.concatenate([topline(curve_top(rw_low, .572)), smooth(topline(rw_side)), rev(topline(curve_top(rw_top, .520)))])).buffer(0)
for p, n, w in ((screen, "screen", (.030, .022)), (back, "rear", (.034, .030))):
    pane = rounded(inset(p, w[0]), .02) if False else inset(p, w[0]); pane = inset(rounded(unary_union([pane, shapely.affinity.scale(pane, -1, 1, origin=(0, 0))]).buffer(.0005), .035).intersection(half), 0)
    skin(TOP, inset(p, .003).difference(pane.buffer(.0004)), "gloss-black", n + "edge", lipped=None, off=-.0022, err=.0007); skin(TOP, pane, "glass", n, lipped=None, off=-.0024, err=.0008)
roof = Polygon(np.concatenate([topline(curve_top(ws_top, .523)), topline(gutter), rev(topline(curve_top(rw_top, .520)))])).buffer(0); skin(TOP, inset(roof), "paint", "roof", err=.0005)
skin(TOP, unary_union([LineString(topline(P)).buffer(.009) for P in (hood_side, C["lampTop"], C["grilleTop"], smooth(ws_side), gutter, smooth(rw_side), curve_top(ws_top, .523), curve_top(rw_top, .52), curve_top(rw_low, .572))]).intersection(half), "gap", "gaptop", lipped=None, off=-.0088, err=.002)
cowl = Polygon(np.concatenate([topline(curve_top(lambda x: ws_low(x) - .01, .646)), rev(topline(curve_top(lambda x: hood_back(x) + .012, .640)))])); skin(TOP, cowl, "trim", "cowl", lipped=None, off=-.010, err=.001)

# ───────── front (front chart) ─────────
fhalf = box(0, -2, 3, 2)
def finset(p, g=GAP): m = shapely.affinity.scale(p, -1, 1, origin=(0, 0)); return unary_union([p, m, p.intersection(box(-.01, -3, .01, 3)).buffer(.002)]).buffer(-g).intersection(fhalf)
lamp = outline(*fl(FRONT, C["lampTop"], C["lampRear"], C["lampLow"], C["lampIn"]), r=.006, s=.001)
strip_y = np.array([[0, .5535], [.030, .5535], [.052, .5595], [.12, .5605], [.20, .565], [.281, .571], [.348, .5785], [.418, .588], [.484, .5945], [.545, .6005]])
strip3 = lambda dy: smooth(FRONT.flat(FRONT.lift(FRONT.flat(np.stack([strip_y[:, 0], strip_y[:, 1] + dy, 2.148 - .42 * strip_y[:, 0] ** 2], 1)))), .0004)
chrome_low, chrome_top = strip3(-.007), strip3(.008)
under = smooth(FRONT.flat(np.concatenate([C["under"], [[-.09, .54, 2.151]]])), .001); under = under[under[:, 0] >= 0]
fzz = np.linspace(0, 1.45, 60); fbot = np.stack([fzz, np.full(60, -.33)], 1)
def floor_front(dy): P = np.stack([np.r_[0, .2, .4, .55, .65, .72, .77, .80], np.full(8, .0), np.r_[2.14, 2.12, 2.06, 1.97, 1.86, 1.75, 1.62, 1.45]], 1); P[:, 1] = shape.floor(P[:, 2]) + dy; return smooth(FRONT.flat(P), .001)
bot = floor_front(.004); lo_lamp = np.concatenate([smooth(fl(FRONT, C["lampLow"])[0], .001)])
bump = np.concatenate([bot, [[1.6, bot[-1, 1]], [1.6, .10]], smooth(fl(FRONT, C["fbLine"])[0]), smooth(fl(FRONT, C["lampRear"][4:])[0]), lo_lamp[lo_lamp[:, 0] > chrome_low[-1, 0]], rev(chrome_low[chrome_low[:, 0] > under[0, 0]]), under])
bump = Polygon(bump).buffer(0).difference(Polygon(FRONT.flat(arch(ZF))).buffer(0)).intersection(fhalf); bump = max(polys(bump), key=lambda g: g.area)
intake = outline(*fl(FRONT, C["intakeTop"], [[.267, .426, 2.159], [0, .427, 2.166]], [[0, .427, 2.166], [0, .297, 2.16]], rev(C["intakeLow"])), s=.0008)
lipU = np.array([[0, .297, 2.16], [.185, .296, 2.155], [.30, .294, 2.14], [.399, .290, 2.112], [.476, .284, 2.077], [.545, .278, 2.03], [.60, .284, 1.99], [.645, .304, 1.94], [.690, .345, 1.90], [.722, .40, 1.885], [.742, .455, 1.86]])
lipL = np.array([[.752, .440, 1.85], [.738, .385, 1.86], [.712, .325, 1.88], [.68, .278, 1.90], [.62, .245, 1.94], [.548, .235, 1.99], [.45, .238, 2.06], [.332, .245, 2.12], [.187, .250, 2.147], [0, .252, 2.153]])
black = outline(*fl(FRONT, lipU, lipL), s=.0008)
pocket = outline(*fl(FRONT, [[.487, .440, 2.095], [.53, .452, 2.075], [.60, .463, 2.03], [.67, .467, 1.967], [.742, .457, 1.865]], [[.742, .457, 1.865], [.728, .405, 1.885], [.695, .350, 1.90], [.652, .310, 1.935], [.625, .300, 1.97]], [[.625, .300, 1.97], [.596, .328, 2.0], [.572, .345, 2.03], [.566, .372, 2.04], [.556, .405, 2.05], [.53, .428, 2.07], [.487, .440, 2.095]]), r=.003, s=.001)
grille_open = Polygon(np.concatenate([smooth(np.concatenate([FRONT.flat(C["grilleTop"])[::-1]])), [FRONT.flat(C["lampIn"])[3]], rev(chrome_top[chrome_top[:, 0] < .40]), [[0, chrome_top[0, 1]]]])).buffer(0)
skin(FRONT, finset(bump.difference(unary_union([intake, black, pocket]).buffer(.0005))), "paint", "bumper", err=.0005)
skin(FRONT, finset(black, .001), "trim", "blacklip", off=.0015, err=.0006, lipped=dict(r=.003, depth=.02))

# head lamp: clear cover, silver frame, dark mask, two bowls
skin(FRONT, lamp.buffer(-.0015), "lamp-cover", "lampcover", lipped=None, off=-.0006, err=.0008)
topl, lowl = smooth(fl(FRONT, C["lampTop"])[0], .001), smooth(fl(FRONT, C["lampLow"])[0], .001)
rimw = lambda q: q
inner = lamp.buffer(-.010); band = LineString(topl).buffer(.034).union(Point(topl[-1]).buffer(.05)); frame_zone = lamp.buffer(-.002)
well = rounded(inner.difference(band), .010)
skin(FRONT, frame_zone.difference(well), "chrome", "lamprim", lipped=dict(r=.003, depth=.030), off=-.007, err=.0006)
wx0, wy0, wx1, wy1 = well.bounds; xm = wx0 + (wx1 - wx0) * .47; divider = LineString([(xm + .018, wy1 + .02), (xm - .012, wy0 - .02)]).buffer(.006)
bowls = [rounded(g.buffer(-.004), .008) for g in polys(well.difference(divider))]
skin(FRONT, well.buffer(.004).difference(unary_union(bowls)), "lamp-dark", "lampmask", lipped=dict(r=.002, depth=.012), off=-.022, err=.0008)
for i, b in enumerate(bowls):
    c = b.centroid; R = np.sqrt(b.area / np.pi); skin(FRONT, b.buffer(.001), "lamp-bowl", "bowl", lipped=None, off=lambda q, d, c=c, R=R: -.024 - .045 * np.clip(1 - ((q[:, 0] - c.x) ** 2 + (q[:, 1] - c.y) ** 2) / (1.7 * R) ** 2, 0, 1), err=.0007)

# grille: satin frame, dark back, two rows of S links
wv = outline(*fl(FRONT, [[0, .683, 2.083], *rev(C["weave"])[1:]], C["weaveSide"], [*C["weaveLow"], [0, .587, 2.133]], [[0, .587, 2.133], [0, .683, 2.083]]), s=.0006)
wv = finset(rounded(unary_union([wv, shapely.affinity.scale(wv, -1, 1, origin=(0, 0))]).buffer(.001), .012).intersection(fhalf), 0)
skin(FRONT, finset(grille_open, .002).difference(wv), "trim", "grilleframe", off=lambda q, d: -.004 + .004 * np.exp(-(shapely.distance(wv, shapely.points(q)) / .008) ** 2), err=.0006, lipped=dict(r=.004, depth=.030))
skin(FRONT, wv.buffer(.01).intersection(fhalf), "gap", "grilleback", lipped=None, off=-.034, err=.003)
skin(FRONT, Polygon(np.concatenate([under, rev(chrome_top[chrome_top[:, 0] < under[0, 0] + .02])])).buffer(.012).intersection(fhalf), "gap", "underback", lipped=None, off=-.020, err=.003)
skin(FRONT, intake.buffer(.02).intersection(fhalf), "gap", "intakeback", lipped=None, off=-.055, err=.004)
skin(FRONT, pocket.buffer(.012), "gap", "pocketback", lipped=None, off=-.030, err=.003)
skin(FRONT, unary_union([LineString(smooth(fl(FRONT, C["fbLine"])[0])).buffer(.009), lamp.buffer(.012).difference(lamp.buffer(-.001)), LineString(chrome_low).buffer(.01)]).intersection(fhalf), "gap", "gapfront", lipped=None, off=-.0088, err=.002)

# ───────── rear (rear chart) ─────────
Rf = lambda *n: fl(REAR, *n)
tail = outline(*Rf(C["tailTop"], C["tailOut"], C["tailLow"], C["tailIn"]), r=.006, s=.001)
boot_side, boot_low = smooth(Rf(C["bootSide"])[0], .0015), smooth(Rf(np.concatenate([C["bootSide"][-1:], [[.30, .678, -2.128], [.15, .677, -2.133], [0, .677, -2.134]]]))[0], .001)
rwl = REAR.flat(TOP.lift(topline(curve_top(rw_low, .572)))); boot = Polygon(np.concatenate([rwl, boot_side, boot_low])).buffer(0)
rbot = smooth(REAR.flat(np.array([[0, .362, -2.12], [.3, .362, -2.11], [.5, .362, -2.07], [.62, .362, -2.02], [.70, .352, -1.94], [.76, .338, -1.82], [.79, .32, -1.70], [.80, .30, -1.50]])), .001)
rbump = np.concatenate([rbot, [[1.7, rbot[-1, 1]]], rev(smooth(Rf(C["bqLine"])[0])), smooth(Rf(C["tailOut"][1:])[0]), smooth(Rf(C["tailLow"])[0]), boot_side[boot_side[:, 1] < REAR.flat(C["tailLow"][-1:])[0, 1]], boot_low])
rbump = Polygon(rbump).buffer(0).difference(Polygon(REAR.flat(arch(ZR))).buffer(0)).intersection(fhalf); rbump = max(polys(rbump), key=lambda g: g.area)
bl = np.array([[0, .453, -2.16], [.24, .453, -2.157], [.333, .4545, -2.15], [.362, .462, -2.149], [.395, .469, -2.146], [.477, .471, -2.128], [.562, .462, -2.093], [.602, .441, -2.064], [.638, .400, -2.021], [.668, .350, -1.95], [.68, .33, -1.93]])
blackr = Polygon(np.concatenate([smooth(REAR.flat(bl), .0012), [[.70, -.6], [0, -.6]]])).intersection(rbump.buffer(.001))
skin(REAR, finset(boot.difference(tail.buffer(.0005))), "paint", "boot", err=.0005)
skin(REAR, finset(rbump.difference(blackr)), "paint", "rearbumper", err=.0005); skin(REAR, finset(blackr, .0005), "trim", "rearblack", off=.001, err=.0006, lipped=dict(r=.004, depth=.02))
split = LineString(smooth(Rf(C["bootSide"][4:7])[0])).buffer(.003)
clear_ = rounded(tail.buffer(-.012).intersection(Polygon(REAR.flat(np.array([[.385, .934, -2.08], [.60, .948, -2.05], [.585, .885, -2.05], [.41, .905, -2.08]])))), .004)
lens = tail.buffer(-.002).difference(split)
skin(REAR, lens.difference(clear_.buffer(.0008)), "tail-red", "tail", lipped=dict(r=.004, depth=.012), off=.0015, err=.0006)
skin(REAR, clear_.difference(split), "tail-clear", "tailclear", lipped=None, off=.0008, err=.0008)
skin(REAR, tail.buffer(.012), "gap", "tailback", lipped=None, off=-.009, err=.002)
skin(REAR, unary_union([LineString(boot_side).buffer(.009), LineString(boot_low).buffer(.009), LineString(smooth(Rf(C["bqLine"])[0])).buffer(.009)]).intersection(fhalf), "gap", "gaprear", lipped=None, off=-.0088, err=.002)

# ───────── reduce, then roll the edges ─────────
print("sampled", round(time.time() - T0, 1), "s", len(skins), "panels"); reduce_all()
for s, l in skins:
    car.add(s.name, s.material, s.V, s.F, N=s.N, mirror=True)
    if l is not None:
        for V, N, F in lip(s, **l): car.add(s.name + "-lip", s.material, V, F, N=N, mirror=True)
print("panels", car.triangles())

# ───────── bars, strips, plates ─────────
def on(chart, q, off): P = chart.lift(q); N = shape.normal(P); return P + N * np.asarray(off, float).reshape(-1, 1), N
rr = lambda w, h, r, n=3: np.concatenate([[(sx * (w - r) + r * np.cos(a), sy * (h - r) + r * np.sin(a)) for a in np.linspace(a0, a0 + np.pi / 2, n)] for sx, sy, a0 in ((1, 1, 0), (-1, 1, np.pi / 2), (-1, -1, np.pi), (1, -1, 1.5 * np.pi))])
def bar(name, mat, chart, q, off, w, h, r, mirror=True, step_=.02, nr=2, scale=None, caps=True):
    """w = half height on the surface, h = half depth"""
    P, N = on(chart, q, off); V, F = sweep(P, N, rr(w, h, r, nr), scale=scale, caps=caps); car.add(name, mat, V, F, mirror=mirror, angle=50)
mid = (chrome_low + chrome_top) / 2 if len(chrome_low) == len(chrome_top) else strip3(.0005); mid = mid[np.unique(np.r_[0:12:2, 12:len(mid):5, len(mid) - 1])]; mid[0, 0] = 0
bar("strip", "chrome", FRONT, mid, np.full(len(mid), .001), .0078, .006, .004, nr=3)
def link(xc, yl, yh, a, b):                                # one S: low run, rise, high run
    x = np.r_[xc - a, xc - .6 * a, xc - .024, xc - .014, xc - .005, xc + .005, xc + .014, xc + .024, xc + .55 * b, xc + b]; k = np.r_[0, 0, 0, .10, .32, .68, .90, 1, 1, 1]; return np.stack([x, yl + (yh - yl) * k, 0 * x + 2.1], 1)
for yl, yh, x0 in ((.6385, .6660, .096), (.5985, .6235, .078)):
    for i in range(4):
        P = link(x0 + .066 * i, yl, yh, .046, .064); q = FRONT.flat(FRONT.lift(FRONT.flat(P))); ok = shapely.contains_xy(wv.buffer(.004), q[:, 0], q[:, 1])
        if ok.sum() > 3: q = q[ok]; bar(f"link{i}", "trim", FRONT, q, np.full(len(q), -.012), .0046, .009, .003)
for i, y in enumerate((.398, .371, .345, .320)):
    x = np.r_[0, .1, .2, .3, .38, .45, .52]; q = FRONT.flat(np.stack([x, 0 * x + y, 2.166 - .40 * x * x], 1)); ok = shapely.contains_xy(intake.buffer(.012), q[:, 0], q[:, 1]); q = q[ok]; bar(f"slat{i}", "trim", FRONT, q, np.full(len(q), -.022), .0060, .016, .003)
q = FRONT.flat(np.array([[.545, .366, 2.05], [.60, .362, 2.02], [.66, .374, 1.95], [.705, .402, 1.90], [.735, .432, 1.87]])); bar("fin", "paint", FRONT, smooth(q, .001, .025), -.006, .0135, .012, .006, nr=3)
for k in range(5): q = FRONT.flat(np.array([[.55 + .02 * k, .452 - .010 * k, 2.03], [.735, .447 - .012 * k, 1.87]])); q = q[0] + (q[1] - q[0]) * np.linspace(0, 1, 5)[:, None]; bar(f"mesh{k}", "trim", FRONT, q, -.016, .0016, .004, .001)
# plates
def plate(name, c, tilt, w=.26, h=.056):
    ct, st = np.cos(tilt), np.sin(tilt); R = np.array([[1, 0, 0], [0, ct, -st], [0, st, ct]])
    for n, mat, dx, dy, d, z in (("frame", "trim", w + .009, h + .009, .006, 0), ("face", "plate", w, h, .004, .0045)): V, F = rbox([0, 0, 0], [dx, dy, d], .004, 2); V = V + [0, 0, z]; V = V if c[2] > 0 else V * [-1, 1, -1]; car.add(name + n, mat, V @ R.T + c, F)
plate("platef", [0, .4555, 2.172], -.02); plate("plater", [0, .818, -2.128], -.05, .25, .055)

# ───────── wheel ─────────
W = .0875; prof = [(-.060, .180), (-W + .004, .187), (-W, .215), (-W + .002, .245), (-W + .010, .268), (-W + .022, .283), (-.050, .2905)]
for g in (-.034, 0, .034): prof += [(g - .004, .2915), (g - .003, .2855), (g + .003, .2855), (g + .004, .2915)]
prof += [(.050, .2905), (W - .022, .283), (W - .010, .268), (W - .0025, .252), (W - .004, .249), (W + .000, .236), (W, .215), (W - .004, .193), (W - .012, .186), (.060, .182)]
V, F = lathe(prof, 44); car.add("tyre", "rubber", V, F, wheel=True, angle=40)
V, F = lathe([(-.05, .182), (.02, .168), (.052, .170), (.066, .176), (W - .012, .1875), (W - .006, .1880), (W - .005, .1845), (W - .013, .1795), (.058, .1735), (.030, .1700)], 44); car.add("rimring", "rim", V, F, wheel=True, angle=40)
V, F = lathe([(.012, .0), (.012, .118), (.024, .118), (.024, .040), (.030, .040), (.030, .0)], 32); car.add("disc", "disc", V, F, wheel=True); V, F = lathe([(-.02, .0), (-.02, .176)], 32); car.add("wheelback", "gap", V, F, wheel=True)
def spoke(a, twist):
    r = np.r_[.030, .055, .085, .115, .145, .172, .184]; ang = a + twist * np.r_[0, .01, .05, .10, .13, .145, .15]; x = np.r_[.060, .064, .066, .065, .063, .064, .070]; wd = np.r_[.0125, .0105, .0090, .0098, .0118, .0150, .0175]
    return np.stack([x, r * np.cos(ang), r * np.sin(ang)], 1), wd
for i in range(10):
    a = 2 * np.pi * (i // 2) / 5 + (.20 if i % 2 else -.20); P, wd = spoke(a, .55 if i % 2 else -.55); V, F = sweep(P, [1, 0, 0], np.array([(1, -1), (1, .2), (.55, 1), (-.55, 1), (-1, .2), (-1, -1)]), scale=np.stack([wd, np.full(len(wd), .008)], 1)); car.add("spoke", "rim", V, F, wheel=True, angle=35)
V, F = lathe([(.05, .050), (.069, .048), (.074, .040), (.074, .031), (.071, .029), (.071, .0)], 24); car.add("hub", "rim", V, F, wheel=True)
for i in range(4): a = np.pi / 4 + i * np.pi / 2; V, F = lathe([(.066, .0068), (.076, .0062), (.076, 0)], 6); car.add("nut", "disc", V + [0, .0365 * np.cos(a), .0365 * np.sin(a)], F, wheel=True)

# ───────── wheel wells, floor, dark inside ─────────
for zc in (ZF, ZR):
    t = np.radians(np.linspace(-38, 218, 26)); ring = lambda x, r: np.stack([np.full(26, x), YW + r * np.sin(t), zc + r * np.cos(t)], 1)
    V = np.concatenate([ring(.838, .3475), ring(.60, .352), ring(.50, .352)]); V[:26, 0] = np.minimum(SIDE.lift(SIDE.flat(ring(.838, .3475)))[:, 0] - .006, .838); i = np.arange(25); F = np.concatenate([np.stack([i + k * 26, i + k * 26 + 1, i + (k + 1) * 26 + 1], 1) for k in (0, 1)] + [np.stack([i + k * 26, i + (k + 1) * 26 + 1, i + (k + 1) * 26], 1) for k in (0, 1)]); F = np.concatenate([F, np.stack([np.full(24, 52), 52 + i[1:] + 1, 52 + i[1:]], 1)[:24]])
    fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); inw = (V[F].mean(1) - [.7, YW, zc]); inw[:, 0] *= .2; F = np.where(((fn * inw).sum(1) > 0)[:, None], F[:, ::-1], F); car.add("well", "gap", V, F, mirror=True)
import trimesh
from skimage.measure import marching_cubes
h = .045; gx, gy, gz = np.arange(-.02, .90, h), np.arange(.14, 1.12, h), np.arange(-2.25, 2.25, h); G = np.stack(np.meshgrid(gx, gy, gz, indexing="ij"), -1); Q = G.reshape(-1, 3)
f = shape.body(Q) + .075; f = np.maximum(f, Q[:, 1] - np.minimum(shape.belt_y(Q[:, 2]) - .10, .86)); f = np.maximum(f, .20 - Q[:, 1])
for zc in (ZF, ZR): f = np.maximum(f, np.minimum(.385 - np.hypot(Q[:, 1] - YW, Q[:, 2] - zc), Q[:, 0] - .48))
V, F, _, _ = marching_cubes(f.reshape(G.shape[:3]), 0, spacing=(h, h, h)); V += [gx[0], gy[0], gz[0]]; V[:, 0] = np.maximum(V[:, 0], 0); F = F if trimesh.Trimesh(V, F).volume > 0 else F[:, ::-1]; m = Loose(V, F, .012); reduce_all()
car.add("shell", "gap", m.V, m.F, mirror=True, angle=60)

# ───────── mirrors, handles, wipers, aerial, inside ─────────
def blob(c, h, e=2.6, n=14, m=9, bend=None):
    u, v = np.meshgrid(np.linspace(0, 2 * np.pi, n, endpoint=False), np.linspace(-np.pi / 2, np.pi / 2, m), indexing="ij"); s = lambda t: np.sign(t) * np.abs(t) ** (2 / e)
    P = np.stack([s(np.cos(v)) * s(np.cos(u)), s(np.sin(v)), s(np.cos(v)) * s(np.sin(u))], -1); V = P.reshape(-1, 3) * h
    if bend: V = bend(V)
    i, j = np.meshgrid(np.arange(n), np.arange(m - 1), indexing="ij"); a, b = (i * m + j).ravel(), (((i + 1) % n) * m + j).ravel(); return V + c, np.concatenate([np.stack([a, a + 1, b + 1], 1), np.stack([a, b + 1, b], 1)])
def taper(V): V = V.copy(); k = V[:, 0] / .105; V[:, 1] *= 1 - .16 * k; V[:, 2] -= .030 * (k + 1) + .02 * k * k; return V
V, F = blob([.875, .985, .735], [.108, .070, .048], 3.2, 20, 11, taper); car.add("mirror", "trim", V, F, mirror=True, angle=60)
V, F = rbox([.775, .930, .755], [.05, .016, .026], .012); car.add("mirrorfoot", "trim", V, F, mirror=True)
for n, z, y in (("handf", -.005, .832), ("handr", -1.066, .897)):
    q = SIDE.flat(np.array([[.80, y, z + d] for d in (.092, .070, .035, 0, -.035, -.070, -.092)])); P, N = on(SIDE, q, [.004, .016, .024, .026, .024, .016, .004]); V, F = sweep(P, N, rr(.0125, .0075, .006, 3)); car.add(n, "trim", V, F, mirror=True, angle=50)
q = np.array([[-.02, 1.052], [-.20, 1.005], [-.40, .925]]); 
def wiper(name, base, tip, arm):
    P = TOP.lift(np.linspace(arm, tip, 7)); V, F = sweep(P + shape.normal(P) * .012, shape.normal(P), rr(.006, .008, .003, 2)); car.add(name + "blade", "trim", V, F)
    P = TOP.lift(np.linspace(base, (np.array(arm) + tip) / 2, 5)); V, F = sweep(P + shape.normal(P) * .020, shape.normal(P), rr(.006, .005, .002, 2)); car.add(name + "arm", "trim", V, F)
wiper("wiper1", [.44, 1.02], [-.12, .985], [.40, .965]); wiper("wiper2", [-.10, 1.055], [-.56, .905], [-.14, 1.0])
V, F = blob([0, 1.443, -.985], [.022, .016, .04], 2.4, 10, 6); car.add("aerialfoot", "trim", V, F); V, F = sweep(np.array([[0, 1.45, -.99], [0, 1.52, -1.045], [0, 1.60, -1.11]]), [1, 0, 0], rr(.0035, .0035, .0015, 2)); car.add("aerial", "trim", V, F)
for sx in (1, -1):
    for (c, h, r) in (([.36 * sx, .72, .02], [.23, .05, .24], .04), ([.36 * sx, .93, -.24], [.22, .25, .055], .05), ([.36 * sx, 1.235, -.285], [.125, .075, .045], .04)): V, F = rbox(c, h, r); car.add("seat", "interior", V, F)
V, F = rbox([0, .94, -.98], [.60, .20, .06], .05); car.add("bench", "interior", V, F); V, F = rbox([0, .72, -.75], [.60, .06, .25], .04); car.add("bench2", "interior", V, F)
for x in (-.36, .36): V, F = rbox([x, 1.17, -1.02], [.12, .06, .04], .035); car.add("rest", "interior", V, F)
V, F = rbox([0, .89, .82], [.66, .07, .22], .05); car.add("dash", "interior", V, F); V, F = rbox([-.36, .955, .72], [.18, .03, .10], .03); car.add("binnacle", "interior", V, F)
t = np.linspace(0, 2 * np.pi, 20, endpoint=False); V, F = sweep(np.stack([-.36 + .18 * np.cos(t), .95 + .165 * np.sin(t), .50 + .075 * np.sin(t)], 1), [0, -.4, -.9], rr(.012, .012, .008, 2), closed=True); car.add("steering", "interior", V, F)
V, F = rbox([0, .905, -1.40], [.62, .02, .28], .01); car.add("shelf", "interior", V, F)

# ───────── write ─────────
WH = [[s * t / 2, YW, z] for z, t in ((ZF, 1.462), (ZR, 1.461)) for s in (1, -1)]
print("all", car.triangles(), round(time.time() - T0, 1), "s")
if __name__ == "__main__":
    import pickle; car.bake(rays=32 if "--fast" in sys.argv else 96)
    out = os.path.join(HERE, "../../../3d/saga.glb"); raw = os.path.join(tempfile.mkdtemp(), "raw.glb")
    car.write(raw, dict(lampHead=[.545, .690, 1.99], lampTail=[.60, .87, -2.05], wheelRadius=RT, wheels=[[round(c, 4) for c in w] for w in WH]))
    print("size", carkit.pack(raw, out) / 1024, "KB", round(time.time() - T0, 1), "s"); pickle.dump((car.parts, WH), open("/tmp/K1/car.pkl", "wb")) if os.path.isdir("/tmp/K1") else None
    from collections import Counter; c = Counter()
    for p in car.parts: c[p["name"].rstrip("0123456789").replace("-r", "")] += len(p["F"]) * (4 if p["wheel"] else 1)
    print(", ".join(f"{k} {v}" for k, v in c.most_common(60)))
