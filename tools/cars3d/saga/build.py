"""Builds 3d/saga.glb: python build.py [--fast]    (see README.md)"""
import os, sys, time
import numpy as np, shapely, shapely.affinity
from shapely.geometry import Polygon, LineString, Point, box
from shapely.ops import unary_union
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, HERE + "/../lib"]
import carkit, shape
from scipy.spatial import cKDTree
from shape import ZF, ZR, YW, RT, HALF
from curves import C
from mesh import *

carkit.COLOURS.setdefault("tail-dark", (.20, .02, .03)); carkit.COLOURS.setdefault("lamp-lit", (.75, .78, .82))      # known to js/stage/cars.js, not yet to the shared library
T0 = time.time(); car = carkit.Car("saga"); GAP = .0025       # half width of a shut line
skins = []                                                     # (skin, lip arguments or None)
def skin(chart, poly, material, name, lipped=dict(), **k):
    for i, p in enumerate(polys(poly)): skins.append((Skin(chart, p, material, f"{name}{i or ''}", **k), lipped))
def fl(chart, *names): return [chart.flat(C[n]) if isinstance(n, str) else chart.flat(n) for n in names]
def rev(a): return a[::-1]

# ───────── lines on the body that several parts share (3D points) ─────────
def arch(zc, r=.350, a0=-25, a1=205, n=60): t = np.radians(np.linspace(a0, a1, n)); return np.stack([np.full(n, .84), YW + r * np.sin(t), zc + r * np.cos(t)], 1)
ws_low = lambda x: 1.052 - .30 * x * x; ws_top = lambda x: .425 - .36 * x * x; rw_low = lambda x: -1.712 + .125 * x * x; rw_top = lambda x: -1.118 + .30 * x * x; hood_back = lambda x: ws_low(x) + .030
xs = np.linspace(0, 1, 24)
def curve_top(f, x1): x = xs * x1; return np.stack([x, 0 * x + 1, f(x)], 1)
gutter = smooth(np.array([[.523, 0, .334], [.546, 0, .20], [.560, 0, 0], [.566, 0, -.25], [.562, 0, -.55], [.546, 0, -.85], [.520, 0, -1.042]]), .002)
hood_side = np.concatenate([C["hoodSide"][:-2], [[.606, .93, hood_back(.606)]]])
ws_side = np.array([[.646, 0, ws_low(.646)], [.612, 0, .735], [.566, 0, .52], [.523, 0, .334]])
rw_side = np.array([[.572, 0, rw_low(.572)], [.558, 0, -1.45], [.540, 0, -1.25], [.520, 0, -1.042]])
S3 = lambda P: SIDE.flat(TOP.lift(P[:, [0, 2]]))              # a line drawn in the top view, seen in the side chart

# ───────── side of the car ─────────
zz = np.linspace(-2.05, 2.05, 80); low = SIDE.flat(np.stack([0 * zz + .77, shape.floor(zz) + .004, zz], 1))
side = Polygon(np.concatenate([low, [[2.2, low[-1, 1]], [2.2, 1.2], [-2.3, 1.2], [-2.3, low[0, 1]]]]))
# lines between two charts are smoothed once, in space, so that both panels follow the same curve and the gap stays even
FB, BQ, BS = smooth(C["fbLine"]), smooth(C["bqLine"]), smooth(C["bootSide"], .0015); T2S = lambda P: SIDE.flat(TOP.lift(smooth(P[:, [0, 2]])))
front_cut = np.concatenate([SIDE.flat(FB), smooth(fl(SIDE, rev(C["lampRear"][:4]))[0]), T2S(hood_side), T2S(ws_side), S3(gutter), rev(T2S(rw_side))])
back_cut = np.concatenate([SIDE.flat(BS[BS[:, 1] > .9645]), smooth(fl(SIDE, C["tailTop"][4:])[0]), smooth(fl(SIDE, "tailOut")[0])[:14], SIDE.flat(BQ)])
A1, A2 = SIDE.flat(arch(ZF)), SIDE.flat(arch(ZR)); hole = unary_union([Polygon(A1), Polygon(A2), Polygon(np.concatenate([SIDE.flat(arch(ZF, .350, 0, 180)), [[ZF - .350, -.9], [ZF + .350, -.9]]])), Polygon(np.concatenate([SIDE.flat(arch(ZR, .350, 0, 180)), [[ZR - .350, -.9], [ZR + .350, -.9]]]))])
ring = np.concatenate([[[1.30, -.9]], [[1.50, front_cut[0, 1] - .05]], front_cut, back_cut, [[-1.30, back_cut[-1, 1] - .03], [-1.30, -.9]]])
region = max(polys(Polygon(ring).buffer(0).intersection(side).difference(hole)), key=lambda g: g.area)
dlo = outline(*fl(SIDE, C["dlo"], C["dloLow"]), r=.012, s=.0015)
doors = [smooth(np.concatenate([fl(SIDE, C["doorF"][1:])[0]]), .0012), smooth(fl(SIDE, C["doorB"])[0], .0012), smooth(fl(SIDE, C["doorRm"])[0], .0015)]
doors[1] = np.concatenate([doors[1], [doors[1][-1] + [0, -.012]]])
low_door = smooth(np.concatenate([[doors[2][-1]], SIDE.flat(np.array([[.805, .352, -.5], [.805, .349, 0], [.803, .345, .4]])), [doors[0][-1]]]), .001)
flap = rounded(Polygon(SIDE.flat(C["flap"])), .018)
lines = [LineString(d) for d in doors] + [LineString(low_door), flap.exterior]
def cup(z, y): c = SIDE.flat(np.array([[.80, y, z], [.80, y, z + .05]])); d = c[1] - c[0]; return shapely.affinity.rotate(shapely.affinity.scale(Point(c[0] + d * -.1).buffer(1, quad_segs=8), .070, .027), np.degrees(np.arctan2(d[1], d[0])))
cups = [cup(-.005, .832), cup(-1.066, .897)]
panel = region.buffer(-GAP).difference(unary_union([l.buffer(GAP) for l in lines])).difference(dlo.buffer(.001)).difference(unary_union(cups))
panel = [p for p in polys(panel) if p.area > 3e-4]
_zz = np.linspace(-2.3, 2.3, 231); _w = lambda y: SIDE.flat(np.stack([shape.width(y, _zz), y, _zz], 1))[:, 1]
_g = [shape.Curve(np.stack([_zz, _w(y)], 1)[::3].tolist(), .03) for y in (shape.floor(_zz), .395 + .012 * _zz, shape.crease_y(_zz), shape.belt_y(_zz))]
def rows(u, base=False):                                       # rows of vertices follow the sill, the two creases and the belt
    s, a, c, t = [g(u)[:, None] for g in _g]; n = lambda k: np.linspace(0, 1, k)[None, :]
    if base: return c[:, 0]
    fa, fc = np.array([[-.02, -.011, -.006, -.002, .002, .006, .011, .02]]), np.array([[-.032, -.021, -.0135, -.008, -.0045, -.0015, .0015, .0045, .008, .0135, .021, .032]])
    return np.concatenate([s + [[.002, .006, .011, .017, .024]], s + .034 + (a - .034 - s - .034) * n(6), a + fa, a + .034 + (c - .046 - a - .034) * n(22), c + fc, c + .046 + (t - .013 - c - .046) * n(15), t + [[-.008, -.004, 0, .004, .008, .013, .019]], t + .028 + .70 * n(80)], 1)
for p in panel:                                                
    skin(SIDE, p, "paint", "side", grid=(.014, .006), err=.0009, ang=.030, rows=rows, edge=.005, lipped=dict(one=True, tol=.0014, depth=lambda P: np.where(P[:, 1] > 1.0, .0248, np.where((P[:, 1] < .66) & (np.minimum(np.hypot(P[:, 1] - YW, P[:, 2] - ZF), np.hypot(P[:, 1] - YW, P[:, 2] - ZR)) < .36), .014, .010))))
# shut lines: the painted skin runs on SINK under the panels, and the gap itself is a line (carkit.Car.line). Cut into the metal it is thinner than a pixel and breaks into dots
SINK = .0010; shut = dict(lipped=None, off=-SINK, err=.0010, nw=.004, grid=(.016, .005), edge=.008)
SHUT = []
def line(chart, q, cut=None, rim=False, **k):
    """Draws a curve (points in the chart, or a shapely line), without the part inside `cut`."""
    g = (q if hasattr(q, "geom_type") else LineString(q)).segmentize(.01); g = g if cut is None else g.difference(cut)
    for part in shapely.get_parts(shapely.line_merge(g) if g.geom_type.startswith("Multi") else g):
        if part.length > .012: P = chart.lift(np.array(part.coords)); car.line(P, shape.normal(P), rim=rim, tol=.0015, **k); rim or SHUT.append(P)
glassy = dlo.buffer(.002); skin(SIDE, unary_union([l.buffer(.006) for l in lines] + [LineString(q).buffer(.006) for q in (SIDE.flat(FB), T2S(hood_side), S3(gutter), SIDE.flat(BS[BS[:, 1] > .9645]), SIDE.flat(BQ))]).difference(glassy).difference(hole.buffer(GAP)).intersection(region.buffer(.0045)).simplify(.0015), "paint", "gapside", **{**shut, "off": lambda q, d: -np.where(q[:, 1] < low_door[:, 1].max() + .01, .0003, SINK)})      # the sill turns under: seen from above one looks along it, a deeper strip would leave a slit there
for l in (*lines[:4], SIDE.flat(FB), S3(gutter), SIDE.flat(BS[BS[:, 1] > .9645]), SIDE.flat(BQ)): line(SIDE, l, glassy.union(hole))
line(SIDE, flap.exterior, mirror=False); car.parts[-1]["V"][:, 0] *= -1; car.parts[-1]["N"][:, 0] *= -1; car.parts[-1]["F"] = car.parts[-1]["F"][:, ::-1]      # the fuel flap is on the right side only

for c in cups: skin(SIDE, c.buffer(.0035), "paint", "cup", lipped=None, off=lambda q, d: -.0025 - .013 * shape.step(d / .020), err=.0018, nw=.003, grid=(.009, .008))
# side windows: black frame, B-pillar, divider, mirror patch, then the panes
bp = Polygon(np.concatenate([fl(SIDE, C["bpR"])[0] + [[0, .05], [0, -.05]], rev(fl(SIDE, C["bpF"])[0] + [[0, .05], [0, -.05]])]))
qd = fl(SIDE, C["qdiv"])[0]; qd = LineString([qd[0] + (qd[0] - qd[1]) * .3, qd[1] + (qd[1] - qd[0]) * .3]).buffer(.0055)
sail = Polygon(SIDE.flat(np.array([[.68, 1.07, .60], [.70, .85, .62], [.74, .80, .95], [.68, 1.2, .95]])))
panes = unary_union([rounded(g, .006) for g in polys(dlo.buffer(-.013).difference(unary_union([bp, qd, sail])))])
skin(SIDE, dlo.buffer(-.001).difference(panes.buffer(.0005)), "rubber", "frame", lipped=dict(r=.0012, depth=.0245, one=True, tol=.0014), off=-.0025, err=.0010, nw=.004)
skin(SIDE, panes.buffer(.001), "glass", "sideglass", lipped=None, off=-.0060, err=.0008, nw=.02, f=shape.side_glass)

inz = np.linspace(-1.62, 1.12, 40); inner = Polygon(np.concatenate([SIDE.flat(np.stack([0 * inz + .78, 0 * inz + .70, inz], 1)), [[1.2, 1.3], [-1.7, 1.3]]]))
skin(SIDE, inner.intersection(region.union(dlo).buffer(-.0040)).difference(panes.buffer(.0020)).simplify(.0016), "interior", "lining", lipped=None, off=-.0268, err=.0017, nw=.001, flip=True, grid=(.02, .02), edge=.02)

# ───────── bonnet, windscreen, roof, rear window (top view) ─────────
half = box(0, -3, 1, 3)
def topline(P): return P[:, [0, 2]]
hood = Polygon(np.concatenate([smooth(topline(C["grilleTop"])[::-1]), smooth(topline(C["lampTop"])), smooth(topline(hood_side)), rev(topline(curve_top(hood_back, .606)))])).buffer(0)
def inset(p, g=GAP):                                       # shrink, but not along the middle line
    m = shapely.affinity.scale(p, -1, 1, origin=(0, 0)); return unary_union([p.buffer(1e-4), m.buffer(1e-4)]).buffer(-g - 1e-4).intersection(half)
skin(TOP, inset(hood), "paint", "hood", err=.0008, ang=.024, lipped=dict(one=True))
screen = Polygon(np.concatenate([topline(curve_top(ws_low, .646)), smooth(topline(ws_side)), rev(topline(curve_top(ws_top, .523)))])).buffer(0)
back = Polygon(np.concatenate([topline(curve_top(rw_low, .572)), smooth(topline(rw_side)), rev(topline(curve_top(rw_top, .520)))])).buffer(0)
for p, n, w in ((screen, "screen", (.030, .022)), (back, "rear", (.034, .030))):
    pane = inset(p, w[0]); pane = inset(rounded(unary_union([pane, shapely.affinity.scale(pane, -1, 1, origin=(0, 0))]).buffer(.0005), .035).intersection(half), 0)
    skin(TOP, inset(p, .003).difference(pane.buffer(.0004)), "gloss-black", n + "edge", lipped=dict(r=.0008, depth=.0095, one=True, tol=.0012), off=-.0028, err=.0008, nw=.01, f=shape.screen_glass); skin(TOP, pane, "glass", n, lipped=None, off=-.0030, err=.0008, nw=.02, f=shape.screen_glass)
roof = Polygon(np.concatenate([topline(curve_top(ws_top, .523)), topline(gutter), rev(topline(curve_top(rw_top, .520)))])).buffer(0); skin(TOP, inset(roof), "paint", "roof", err=.0012, ang=.040, lipped=dict(one=True, depth=.027, tol=.001))
skin(TOP, roof.buffer(.001).intersection(half), "interior", "headliner", lipped=None, off=-.026, err=.004, nw=.001, flip=True, grid=(.03, .03), edge=.02)
skin(TOP, unary_union([LineString(topline(P)).buffer(.009) for P in (C["lampTop"], C["grilleTop"], smooth(ws_side), smooth(rw_side), curve_top(ws_top, .523), curve_top(rw_top, .52), curve_top(rw_low, .572))]).difference(LineString(topline(hood_side)).buffer(.004)).difference(LineString(topline(gutter)).buffer(.004)).intersection(half), "seam", "gaptop", lipped=None, off=-.0088, err=.002)
skin(TOP, LineString(topline(hood_side)).buffer(.0045).union(LineString(topline(gutter)).buffer(.0045)).difference(unary_union([screen, back])).intersection(half), "paint", "gaproof", **shut)
line(TOP, topline(hood_side)); line(TOP, topline(C["lampTop"]), rim=True); line(TOP, topline(C["grilleTop"]), rim=True)
cowl = Polygon(np.concatenate([topline(curve_top(lambda x: ws_low(x) - .001, .646)), rev(topline(curve_top(lambda x: hood_back(x) + .012, .640)))])); skin(TOP, cowl, "rubber", "cowl", lipped=None, off=-.010, err=.001, nw=.008)

# ───────── front (front chart) ─────────
fhalf = box(0, -2, 3, 2)
def finset(p, g=GAP): m = shapely.affinity.scale(p, -1, 1, origin=(0, 0)); return unary_union([p.buffer(1e-4), m.buffer(1e-4)]).buffer(-g - 1e-4).intersection(fhalf)
lamp = outline(*fl(FRONT, C["lampTop"], C["lampRear"], C["lampLow"], C["lampIn"]), r=.006, s=.001)
strip_y = np.array([[0, .5525], [.025, .5532], [.045, .5560], [.065, .5588], [.09, .5602], [.14, .5617], [.20, .5650], [.281, .571], [.348, .5785], [.418, .588], [.484, .5945], [.545, .6005]])
tip = np.interp(strip_y[:, 0], [.36, .47, .545], [1, .62, .10])      # strip and gap run out into a fine tip under the lamp
strip3 = lambda dy: smooth(FRONT.flat(FRONT.lift(FRONT.flat(np.stack([strip_y[:, 0], strip_y[:, 1] + dy * tip, 2.148 - .42 * strip_y[:, 0] ** 2], 1)))), .0004)
chrome_low, chrome_top = strip3(-.007), strip3(.008)
under = smooth(FRONT.flat(np.concatenate([C["under"], [[-.09, .54, 2.151]]])), .001); under = under[under[:, 0] > .002]; under = np.concatenate([under, [[0, under[-1, 1]]]])
def floor_front(dy): P = np.stack([np.r_[0, .2, .4, .55, .65, .72, .77, .80], np.full(8, .0), np.r_[2.14, 2.12, 2.06, 1.97, 1.86, 1.75, 1.62, 1.45]], 1); P[:, 1] = shape.floor(P[:, 2]) + dy; return smooth(FRONT.flat(P), .001)
bot = floor_front(.004); lo_lamp = np.concatenate([smooth(fl(FRONT, C["lampLow"])[0], .001)])
bump = np.concatenate([bot, [[1.6, bot[-1, 1]], [1.6, .10]], FRONT.flat(FB), smooth(fl(FRONT, C["lampRear"][4:])[0]), lo_lamp[lo_lamp[:, 0] > chrome_low[-1, 0]], rev(chrome_low[chrome_low[:, 0] > under[0, 0]]), under])
bump = Polygon(bump).buffer(0).difference(Polygon(FRONT.flat(arch(ZF))).buffer(0)).intersection(fhalf); bump = max(polys(bump), key=lambda g: g.area)
intake = outline(*fl(FRONT, C["intakeTop"], [[.267, .426, 2.159], [0, .427, 2.166]], [[0, .427, 2.166], [0, .297, 2.16]], rev(C["intakeLow"])), s=.0008)
lipU = np.array([[0, .310, 2.16], [.185, .310, 2.155], [.30, .309, 2.14], [.399, .307, 2.112], [.476, .302, 2.077], [.545, .286, 2.03], [.60, .284, 1.99], [.645, .304, 1.94], [.690, .345, 1.90], [.722, .40, 1.885], [.742, .455, 1.86]])
lipL = np.array([[.752, .440, 1.85], [.738, .385, 1.86], [.712, .325, 1.88], [.68, .278, 1.90], [.62, .245, 1.94], [.548, .235, 1.99], [.45, .238, 2.06], [.332, .245, 2.12], [.187, .250, 2.147], [0, .252, 2.153]])
black = outline(*fl(FRONT, lipU, lipL), s=.0008)
pocket = outline(*fl(FRONT, [[.487, .440, 2.095], [.53, .452, 2.075], [.60, .463, 2.03], [.67, .467, 1.967], [.742, .457, 1.865]], [[.742, .457, 1.865], [.738, .437, 1.868]], [[.738, .437, 1.868], [.690, .412, 1.93], [.640, .392, 1.98], [.600, .378, 2.01]], [[.600, .378, 2.01], [.578, .405, 2.03], [.560, .428, 2.05]], [[.560, .428, 2.05], [.53, .436, 2.07], [.487, .440, 2.095]]), r=.003, s=.0008)
slot = outline(*fl(FRONT, [[.592, .327, 2.01], [.630, .334, 1.98], [.672, .358, 1.94], [.712, .392, 1.90], [.735, .418, 1.87]], [[.735, .418, 1.87], [.722, .380, 1.885], [.700, .345, 1.90], [.672, .314, 1.925], [.645, .300, 1.95]], [[.645, .300, 1.95], [.618, .310, 1.98], [.592, .327, 2.01]]), r=.004, s=.0008)
grille_open = Polygon(np.concatenate([smooth(np.concatenate([FRONT.flat(C["grilleTop"])[::-1]])), [FRONT.flat(C["lampIn"])[3]], rev(chrome_top[chrome_top[:, 0] < .40]), [[0, chrome_top[0, 1]]]])).buffer(0).difference(lamp.buffer(.0016)); grille_open = max(polys(grille_open), key=lambda g: g.area)
skin(FRONT, finset(bump.difference(unary_union([intake, black, pocket, slot]).buffer(.0005))), "paint", "bumper", err=.0008, ang=.028, lipped=dict(r=.003, depth=.014, tol=.0017, one=True))
black = black.difference(intake.buffer(.0005))
skin(FRONT, finset(black, .001), "trim", "blacklip", off=.0015, err=.0008, nw=.006, lipped=dict(r=.003, depth=.02, one=True, tol=.0016))

LIT = {}                                                       # name of a lamp part -> how much light each place gives off (COLOR_0), see below
# head lamp: clear cover, silver frame, dark mask, two bowls
skin(FRONT, lamp.buffer(-.0015), "lamp-cover", "lampcover", lipped=None, off=-.0006, err=.0010, ang=.080)
topl = smooth(np.concatenate([fl(FRONT, C["lampTop"])[0], fl(FRONT, C["lampRear"][1:4])[0]]), .001); t = np.gradient(topl, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True); nn = np.stack([t[:, 1], -t[:, 0]], 1); k = np.linspace(0, 1, len(topl)); wd = np.interp(k, [0, .25, .62, .80, 1], [.0060, .017, .034, .030, .0060])
if not lamp.contains(Point(topl[len(topl) // 2] + nn[len(topl) // 2] * .01)): nn = -nn
band = Polygon(np.concatenate([topl - nn * .01, rev(topl + nn * wd[:, None])])).buffer(0); frame_zone = lamp.buffer(-.002); well = rounded(lamp.buffer(-.0062).difference(band), .006)
skin(FRONT, frame_zone.difference(well), "chrome", "lamprim", lipped=dict(r=.003, depth=.052, mat="lamp-dark", tol=.0015, one=True), off=lambda q, d: -.006 - .006 * np.exp(-(shapely.distance(well, shapely.points(q)) / .012) ** 2), err=.0006, ang=.07, edge=.005)
wx0, wy0, wx1, wy1 = well.bounds; xm = wx0 + (wx1 - wx0) * .44; bowls = [rounded(g, .010) for g in polys(well.buffer(-.0080).difference(LineString([(xm + .022, wy1 + .02), (xm - .016, wy0 - .02)]).buffer(.0085))) if g.area > 4e-4]
skin(FRONT, well.buffer(.004).difference(unary_union(bowls)), "gap", "lampmask", lipped=None, off=-.034, err=.0022, nw=.001)
for i, g in enumerate(bowls):
    core = rounded(g.buffer(-.0100), .012).simplify(.0007); dish = lambda q, d=0, g=g: -.030 - .050 * (1 - np.exp(-(shapely.distance(g.exterior, shapely.points(q)) / .024) ** 1.3))
    skin(FRONT, g.buffer(.001).difference(core), "gap", "bowlrim", lipped=None, off=dish, err=.0018, nw=.002)
    if g.centroid.x > xm: skin(FRONT, core, "lamp-lit", "bowl1", lipped=None, off=dish, keep=True, grid=(.0180, .0160), edge=.0120)      # the outer one is lit by the main bulb
    else: skin(FRONT, core, "lamp-bowl", "bowl0", lipped=None, off=dish, err=.0014, nw=.003)                                             # the inner one is plain silver

# grille: satin frame, dark back, two rows of S links
wv = outline(*fl(FRONT, [[0, .683, 2.083], *rev(C["weave"])[1:]], C["weaveSide"], [*C["weaveLow"], [0, .587, 2.133]], [[0, .587, 2.133], [0, .683, 2.083]]), s=.0006)
wv = finset(rounded(unary_union([wv, shapely.affinity.scale(wv, -1, 1, origin=(0, 0))]).buffer(.001), .012).intersection(fhalf), 0)
skin(FRONT, finset(grille_open, .002).difference(wv), "trim", "grilleframe", off=lambda q, d: -.004 + .004 * np.exp(-(shapely.distance(wv, shapely.points(q)) / .008) ** 2), err=.0008, lipped=dict(r=.004, depth=.030, tol=.0012, one=True))
skin(FRONT, wv.buffer(.01).intersection(fhalf), "gap", "grilleback", lipped=None, off=-.034, err=.003)
skin(FRONT, Polygon(np.concatenate([under, rev(chrome_top[chrome_top[:, 0] < under[0, 0] + .02])])).buffer(.012).intersection(fhalf), "gap", "underback", lipped=None, off=-.020, err=.003)
skin(FRONT, intake.buffer(.02).intersection(fhalf), "gap", "intakeback", lipped=None, off=-.055, err=.004)
skin(FRONT, pocket.buffer(.012), "gap", "pocketback", lipped=None, off=-.030, err=.003)
skin(FRONT, unary_union([lamp.buffer(.012).difference(lamp.buffer(-.001)), LineString(chrome_low).buffer(.01)]).intersection(fhalf), "seam", "gapfront", lipped=None, off=-.0088, err=.002)
plate = Polygon(FRONT.flat(np.array([[-.30, .565, 2.16], [.275, .565, 2.16], [.275, .415, 2.16], [-.30, .415, 2.16]])))      # the number plate hangs in front of the intake
for q in (intake.intersection(fhalf).exterior, black.exterior, pocket.exterior, slot.exterior): line(FRONT, q, LineString([(0, -2), (0, 2)]).buffer(1e-4).union(plate), rim=True)

# ───────── rear (rear chart) ─────────
Rf = lambda *n: fl(REAR, *n)
tail = outline(*Rf(C["tailTop"], C["tailOut"], C["tailLow"], C["tailIn"]), r=.006, s=.001)
boot_side, boot_low = REAR.flat(BS), smooth(Rf(np.concatenate([C["bootSide"][-1:], [[.30, .678, -2.128], [.15, .677, -2.133], [0, .677, -2.134]]]))[0], .001)
rwl = REAR.flat(TOP.lift(topline(curve_top(rw_low, .572)))); boot = Polygon(np.concatenate([rwl, boot_side, boot_low])).buffer(0)
rbot = smooth(REAR.flat(np.array([[0, .362, -2.12], [.3, .362, -2.11], [.5, .362, -2.07], [.62, .362, -2.02], [.70, .352, -1.94], [.76, .338, -1.82], [.79, .32, -1.70], [.80, .30, -1.50]])), .001)
rbump = np.concatenate([rbot, [[1.7, rbot[-1, 1]]], rev(REAR.flat(BQ)), smooth(Rf(C["tailOut"][1:])[0]), smooth(Rf(C["tailLow"])[0]), boot_side[boot_side[:, 1] < REAR.flat(C["tailLow"][-1:])[0, 1]], boot_low])
rbump = Polygon(rbump).buffer(0).difference(Polygon(REAR.flat(arch(ZR))).buffer(0)).intersection(fhalf); rbump = max(polys(rbump), key=lambda g: g.area)
bl = np.array([[0, .453, -2.16], [.24, .453, -2.157], [.333, .4545, -2.15], [.362, .462, -2.149], [.395, .469, -2.146], [.477, .471, -2.128], [.562, .462, -2.093], [.602, .441, -2.064], [.638, .400, -2.021], [.668, .350, -1.95], [.68, .33, -1.93]])
blackr = Polygon(np.concatenate([smooth(REAR.flat(bl), .0012), [[.70, -.6], [0, -.6]]])).intersection(rbump.buffer(.001))
recess = rounded(Polygon(REAR.flat(np.array([[-.296, .885, -2.10], [.296, .885, -2.10], [.284, .742, -2.12], [-.284, .742, -2.12]]))), .016)
boot_rows = levels(REAR, np.r_[np.arange(.660, .900, .014), np.arange(.905, 1.040, .0055)], np.r_[np.arange(.004, .070, .0036), np.arange(.075, .28, .009)])
bumper_rows = levels(REAR, np.r_[np.arange(.30, .42, .016), np.arange(.424, .60, .008), np.arange(.612, .90, .018)])
skin(REAR, finset(boot.difference(tail.buffer(.0005)).difference(recess)), "paint", "boot", err=.0008, ang=lambda P: np.where(P[:, 1] < .83, .014, .028), grid=(.018, .006), rows=boot_rows, lipped=dict(one=True))
skin(REAR, recess.buffer(.003).intersection(fhalf), "paint", "recess", lipped=None, off=-.0095, err=.0008, nw=.01)
slit = outline(*Rf([[.713, .592, -1.985], [.732, .555, -1.960], [.746, .510, -1.935], [.752, .455, -1.905], [.750, .408, -1.890]], [[.750, .408, -1.890], [.740, .405, -1.905]], [[.740, .405, -1.905], [.739, .455, -1.922], [.732, .510, -1.950], [.713, .592, -1.985]]), s=.0008)
skin(REAR, slit.buffer(.012), "gap", "slitback", lipped=None, off=-.013, err=.002)
skin(REAR, finset(rbump.difference(blackr).difference(slit)), "paint", "rearbumper", err=.0008, ang=lambda P: np.where(P[:, 1] > .575, .012, .028), grid=(.018, .006), rows=bumper_rows, lipped=dict(one=True, tol=.0012)); vents = outline(*Rf([[.405, .455, -2.145], [.480, .457, -2.128], [.560, .448, -2.095], [.600, .425, -2.066], [.628, .392, -2.030]], [[.628, .392, -2.030], [.520, .392, -2.09], [.420, .392, -2.13], [.385, .398, -2.14]], [[.385, .398, -2.14], [.390, .440, -2.145], [.405, .455, -2.145]]), r=.006, s=.001)
skin(REAR, vents.buffer(.004), "gap", "ventback", lipped=None, off=-.018, err=.003)
skin(REAR, finset(blackr.difference(vents), .0005), "trim", "rearblack", off=.001, err=.0010, nw=.004, lipped=dict(r=.004, depth=.02, one=True, tol=.0015))
# tail lamp, traced in the photo (curves.py, tl...): a dark frame flush with the body, 30 mm behind it a floor, on it a smooth red panel round the indicator window,
# two cells with a light guide round them, the folded tip, a red reflector and the clear reversing window. LIT (COLOR_0) says how much light each place gives off.
split = LineString(smooth(Rf(C["bootSide"][4:7])[0])); lens = tail.buffer(-.0020).difference(split.buffer(.0028)); tl = lambda n: Rf(C[n])[0]
halves = sorted(polys(lens), key=lambda g: g.centroid.x); wells = [rounded(g.buffer(-.0075), .005) for g in halves]
def spot(*pts, base=.1):                                       # light that falls off round one or more bulbs: (place, strength, radius)
    c = [(REAR.flat(np.array(P))[0], k, r) for P, k, r in pts]; return lambda V: base + sum(k * np.exp(-(np.linalg.norm(REAR.flat(np.abs(V) * [1, 1, -1]) - q, axis=1) / r) ** 2) for q, k, r in c)
def tskin(poly, mat, name, off, deep=None, light=None, **k):
    if light is not None: LIT[name] = light
    skin(REAR, poly, mat, name, off=off, lipped=dict(r=.0024, depth=deep, tol=.0012, one=True) if deep else None, **{**dict(err=.0008, nw=.004), **k})
revw, indw = rounded(Polygon(tl("tlRev")), .003), rounded(Polygon(tl("tlInd")), .003); A_, Al_, B_, S_, F_, P_ = [tl(n) for n in ("tlGuideA", "tlGuideAl", "tlGuideB", "tlSide", "tlFold", "tlPanel")]; far = 2.
for i, (g, w) in enumerate(zip(halves, wells)):
    tskin(g.difference(w), "tail-dark", f"tlframe{i}", .0008, .034, .45); tskin(w.buffer(.003), "tail-dark", f"tlfloor{i}", -.031, None, .35, err=.0040)
vr = tl("tlRev")[2:, 1].min() - .0030; tskin(wells[0].buffer(-.0010).intersection(box(-far, vr, far, far)).difference(revw.buffer(.0030)), "tail-red", "tlinner", -.0085, .024, spot(([.47, .84, -2.08], .30, .06), base=.20))
fold = Polygon(np.concatenate([F_, [[far, F_[2, 1]], [far, far], [F_[0, 0], far]]])).intersection(wells[1].buffer(-.0010)); ridge = LineString(tl("tlFoldm"))
panel_ = Polygon(P_).buffer(.004).intersection(wells[1].buffer(-.0010)).difference(fold.buffer(.0012)); tskin(rounded(panel_.difference(indw.buffer(.0030)), .0015), "tail-red", "tlpanel", -.0085, .024, spot(([.560, .850, -2.050], .55, .045), ([.640, .870, -1.985], .28, .05), base=.20))
tskin(fold, "tail-red", "tlfold", lambda q, d: -.0170 + .0125 * np.minimum(shapely.distance(ridge, shapely.points(q)) / .017, 1), .016, spot(([.67, .94, -1.90], .22, .06), base=.13), err=.0007)
low_ = Polygon(np.concatenate([[[-far, A_[0, 1] - .0065]], A_[:3] - [0, .0065], B_[1:3] - [0, .0065], [[S_[0, 0] - .002, B_[2, 1] - .0065], [S_[0, 0] - .002, -far], [-far, -far]]])).intersection(wells[1].buffer(-.0010)); tskin(low_, "tail-dark", "tllow", -.0095, .022, 1.)
side_ = Polygon(np.concatenate([S_, F_[1:] - [0, .0015], [[far, F_[2, 1]], [far, -far], [S_[0, 0], -far]]])).intersection(wells[1].buffer(-.0010)); tskin(side_, "tail-dark", "tlside", -.0080, .024, spot(([.68, .85, -1.94], .9, .05), base=.35))
cellA = Polygon(np.concatenate([A_, rev(Al_)])).buffer(-.0010); cellB = Polygon(np.concatenate([B_[:6], P_[2:5], A_[-1:]])).buffer(-.0010).difference(panel_.buffer(.001)).difference(fold); cellB = max(polys(cellB), key=lambda g: g.area)
bowl_ = lambda q, d: -.0290 + .0130 * np.exp(-(d / .010) ** 1.5)
tskin(cellA, "tail-red", "tlcellA", bowl_, None, spot(([.556, .846, -2.05], .80, .024), base=.09), keep=True, grid=(.0125, .0105), edge=.014); tskin(cellB, "tail-red", "tlcellB", bowl_, None, spot(([.642, .846, -1.99], .55, .024), base=.07), keep=True, grid=(.0135, .0125), edge=.015)
dish_ = lambda q, d: -.0100 - .0160 * (1 - np.exp(-(d / .009) ** 1.4))
tskin(revw.buffer(.0015), "lamp-bowl", "tlrev", dish_, err=.0009); tskin(indw.buffer(.0015), "lamp-bowl", "tlind", dish_, err=.0009)
skin(REAR, unary_union([tail.buffer(.012).difference(tail.buffer(-.005)), split.buffer(.0075).intersection(tail)]), "gap", "tailback", lipped=None, off=-.009, err=.002)
skin(REAR, unary_union([LineString(q).buffer(.006) for q in (boot_side, boot_low, REAR.flat(BQ))]).difference(tail.buffer(.003)).intersection(fhalf), "paint", "gaprear", **shut)
for q in (boot_side, boot_low): line(REAR, q, tail.buffer(.003).union(box(-3, REAR.flat(np.array([[.5, .9645, -1.95]]))[0, 1], 3, 3)))

# ───────── reduce, then roll the edges ─────────
print("sampled", round(time.time() - T0, 1), "s", len(skins), "panels"); reduce_all(); import tight; e = np.concatenate(tight.REPORT); print("drawn normals against the surface: half under %.2f, 95 %% under %.2f, 99 %% under %.2f, largest %.2f degrees" % tuple(np.percentile(e, [50, 95, 99, 100])))
for s, l in skins:
    car.add(s.name, s.material, s.V, s.F, N=s.N, mirror=True, ao=np.full(len(s.V), .36 if s.material == "lamp-cover" else 1.) if s.material in carkit.SEE_THROUGH else None)      # the clear lamp cover is baked darker, else its sky reflection hides the reflectors
    if s.name in ("screenedge", "rearedge"): car.add(s.name + "in", "interior", s.V - s.N * .0006, s.F[:, ::-1], N=-s.N, mirror=True)      # the black band seen from inside
    if l is not None:
        l = dict(l); m = l.pop("mat", s.material); paint = s.material == "paint"
        for V, N, F in lip(s, **l, flat=paint or s.name == "blacklip", shut=cKDTree(np.concatenate(SHUT)) if paint else None): car.add(s.name + "-lip", m, V, F, N=N, mirror=True)
# the fuel flap is on the car's right side (three photos show it): on the left its shut line is closed flush
near = cKDTree(SIDE.lift(np.array(flap.exterior.segmentize(.004).coords))); a, b = [(s.V[L], s.N[L]) for s, _ in skins if s.name.startswith("side") and s.material == "paint" for L in s.loops() if near.query(s.V[L])[0].max() < .007]
V, N, F = zipper(a, b); car.add("flapline", "paint", V, F, N=N)
print("panels", car.triangles())

# ───────── bars, strips, plates ─────────
def on(chart, q, off): P = chart.lift(q); N = shape.normal(P); return P + N * np.asarray(off, float).reshape(-1, 1), N
rr = lambda w, h, r, n=3: np.concatenate([[(sx * (w - r) + r * np.cos(a), sy * (h - r) + r * np.sin(a)) for a in np.linspace(a0, a0 + np.pi / 2, n)] for sx, sy, a0 in ((1, 1, 0), (-1, 1, np.pi / 2), (-1, -1, np.pi), (1, -1, 1.5 * np.pi))])
def bar(name, mat, chart, q, off, w, h, r, mirror=True, nr=2, scale=None, caps=True, prof=None, face=False):
    """w = half height on the surface, h = half depth; face: shaded like the body around it. The top of a slat deep in an opening would else mirror the sunset behind the car, as broken golden lines"""
    P, N = on(chart, q, off); V, F = sweep(P, N, rr(w, h, r, nr) if prof is None else np.array(prof) * [w, h], scale=scale, caps=caps, open_=prof is not None); car.add(name, mat, V, F, N=np.repeat(N, len(V) // len(N), 0) if face else None, mirror=mirror, angle=40)
mid = (chrome_low + chrome_top) / 2 if len(chrome_low) == len(chrome_top) else strip3(.0005); mid = mid[np.unique(np.r_[0:14:2, 14:len(mid):6, len(mid) - 1])]; mid[0, 0] = 0; sc = np.interp(mid[:, 0] / mid[-1, 0], np.r_[.36, .47, .545] / .545, [1, .66, .16])
bar("strip", "chrome", FRONT, mid, .0035 * sc - .0025, .0080, .007, 0, prof=[(1, -1), (1, .1), (.55, .85), (-.35, 1), (-1, .3), (-1, -1)], scale=np.stack([sc, sc], 1))
def link(xc, yl, yh, a, b):                                # one S: low run, rise, high run
    x = np.r_[xc - a, xc - a + .007, xc - .024, xc - .013, xc - .005, xc + .005, xc + .013, xc + .024, xc + b - .007, xc + b]; k = np.r_[0, 0, 0, .11, .32, .68, .89, 1, 1, 1]; return np.stack([x, yl + (yh - yl) * k, 0 * x + 2.1], 1)
for yl, yh, x0 in ((.6385, .6660, .096), (.5985, .6235, .078)):
    for i in range(4):
        P = link(x0 + .066 * i, yl, yh, .046, .064); q = FRONT.flat(FRONT.lift(FRONT.flat(P))); ok = shapely.contains_xy(wv.buffer(-.003), q[:, 0], q[:, 1])
        if ok.sum() > 3: q = q[ok]; e = np.r_[.30, np.ones(len(q) - 2), .30]; bar(f"link{i}", "gloss-black", FRONT, q, np.full(len(q), -.0085) - .006 * (1 - e), .0066, .010, 0, scale=np.stack([e, e], 1), prof=[(1, -1), (1, .0), (.30, 1), (-.75, 1), (-1, -1)])
for y in np.arange(.597, .684, .0150):                        # fine slats behind the links
    x = np.array([.055, .12, .19, .26, .335]); q = FRONT.flat(FRONT.lift(FRONT.flat(np.stack([x, 0 * x + y, 2.10 - .3 * x * x], 1)))); ok = shapely.contains_xy(wv.buffer(.012), q[:, 0], q[:, 1])
    if ok.sum() > 1: bar("fin", "trim", FRONT, q[ok], -.026, .0019, .005, 0, prof=[(1, -1), (.35, 1), (-1, -1)], caps=False)
for i, y in enumerate((.398, .371, .345, .320)):
    x = np.r_[0, .1, .2, .3, .38, .45, .52]; q = FRONT.flat(np.stack([x, 0 * x + y, 2.166 - .40 * x * x], 1)); ok = shapely.contains_xy(intake.buffer(.012), q[:, 0], q[:, 1]); q = q[ok]; bar(f"slat{i}", "trim", FRONT, q, np.full(len(q), -.022), .0066, .016, 0, prof=[(1, -1), (.75, 1), (-.75, 1), (-1, -1)], caps=False, face=True)
for k in range(4): q = FRONT.flat(np.array([[.565 + .012 * k, .444 - .014 * k, 2.03], [.738, .452 - .006 * k, 1.87]])); q = q[0] + (q[1] - q[0]) * np.linspace(0, 1, 4)[:, None]; bar(f"mesh{k}", "trim", FRONT, q, -.014, .0016, .004, 0, prof=[(1, -1), (0, 1), (-1, -1)], face=True)
for k in range(5): q = FRONT.flat(np.array([[.600 + .028 * k, .462, 2.0], [.585 + .028 * k, .380 + .010 * k, 2.0]])); q = q[0] + (q[1] - q[0]) * np.linspace(0, 1, 3)[:, None]; bar(f"mesh{k}", "trim", FRONT, q, -.015, .0014, .004, 0, prof=[(1, -1), (0, 1), (-1, -1)], face=True)
# plain shield where the emblem sits on the real car, with an empty dark disc
sh = rounded(Polygon(FRONT.flat(np.array([[-.050, .690, 2.09], [.050, .690, 2.09], [.052, .655, 2.10], [.036, .600, 2.12], [.010, .572, 2.135], [-.010, .572, 2.135], [-.036, .600, 2.12], [-.052, .655, 2.10]]))), .010)
q = np.array(sh.simplify(.0012).exterior.coords)[:-1]; q = q[::-1] if Polygon(q).exterior.is_ccw is False else q; P0, N0 = on(FRONT, q, -.030); P1, N1 = on(FRONT, q, .004); c = q.mean(0); P2, _ = on(FRONT, c + (q - c) * .88, .010); P3, _ = on(FRONT, c + (q - c) * .60, .0085); V, N, F = strip([(P0, N0), (P1, N1), (P2, N1), (P3, N1)]); F = F[:, ::-1]; n = len(q); V = np.concatenate([V, P3.mean(0)[None]]); F = np.concatenate([F, np.stack([3 * n + np.arange(n), 3 * n + (np.arange(n) + 1) % n, np.full(n, 4 * n)], 1)]); side_ = F.max(1) < 2 * n; car.add("shieldside", "gap", V, F[side_], angle=28); car.add("shield", "trim", V, F[~side_], angle=28)
# bulbs
import trimesh
def ball(name, mat, c, r, sub=1): m = trimesh.creation.icosphere(sub, r); f = m.faces[m.vertices[m.faces][:, :, 2].mean(1) * np.sign(c[2]) > -.35 * r]; car.add(name, mat, m.vertices + c, f, mirror=True, angle=80)      # without the back that nobody sees
def inlamp(u, v, off): return on(FRONT, np.array([[wx0 + (wx1 - wx0) * u, wy0 + (wy1 - wy0) * v]]), off)[0][0]
B1, B2 = inlamp(.68, .46, -.044), inlamp(.24, .42, -.046); ball("bulb", "lamp-led", B1, .0125, 1); ball("bulb", "lamp-led", B2, .009, 1)
LIT["bowl1"] = lambda V: .16 + .95 * np.exp(-(np.linalg.norm((np.abs(V) - B1) * [1, 1, .4], axis=1) / .040) ** 2)
ball("bulb", "amber", inlamp(.30, .62, -.040), .010, 0)
q = np.array([[xm + .017, wy1 - .012], [xm + .003, (wy0 + wy1) / 2], [xm - .011, wy0 + .008]]); bar("lampdivider", "chrome", FRONT, q, -.022, .0032, .010, 0, prof=[(1, -1), (.5, 1), (-.5, 1), (-1, -1)])
q = REAR.flat(np.array([[x, .908 + .010 * (x / .36) ** 2, -2.10] for x in (0, .10, .20, .29, .345, .362)])); q[0, 0] = 0; sc = np.array([1, 1, 1, 1, .85, .45]); bar("garnish", "paint", REAR, q, .0005, .0215, .0085, 0, prof=[(1, -1), (1, -.1), (.86, .62), (-.70, 1), (-.95, .82), (-1, .4), (-1, -1)], scale=np.stack([sc, sc], 1))
for k in range(4): q = REAR.flat(np.array([[.385 + .005 * k, .404 + .013 * k, -2.14], [.50, .404 + .0135 * k, -2.11], [.625 - .012 * k, .404 + .012 * k, -2.04]])); bar(f"vent{k}", "trim", REAR, q, -.008, .0022, .006, 0, prof=[(1, -1), (0, 1), (-1, -1)], caps=False)
# tail lamp: light guides, ribs, slats, frames of the windows, bulbs, the red reflector
def rbar(name, mat, q, off, w, h, light=None, prof=[(1, -1), (.6, 1), (-.6, 1), (-1, -1)], **k):
    if light is not None: LIT[name] = light
    bar(name, mat, REAR, q, off, w, h, 0, prof=prof, **k)
def loop(name, mat, poly, off, w, h, prof=[(1, -1), (.7, 1), (-.7, 1), (-1, -1)]):      # a frame round a window
    q = np.array(poly.simplify(.0012).exterior.coords)[:-1]; P, N = on(REAR, q, off); V, F = sweep(P, N, np.array(prof) * [w, h], closed=True, open_=True); m = V[F]; n = np.cross(m[:, 1] - m[:, 0], m[:, 2] - m[:, 0]); c = P.mean(0); car.add(name, mat, V, F, mirror=True, angle=40)
ga = smooth(np.concatenate([A_[:2], [A_[2] + (A_[1] - A_[2]) * .22], [A_[2] + (A_[3] - A_[2]) * .35], A_[3:]]), .0006, .012); gb = smooth(B_[:6], .0008, .016)
rbar("tlguideA", "tail-led", ga, -.0080, .0024, .0055, .46); rbar("tlguideAl", "tail-led", Al_, -.0100, .0011, .0035, .20); rbar("tlguideB", "tail-led", gb, -.0085, .0022, .0050, .38)
rbar("tlline", "tail-red", smooth(tl("tlLine"), .0008, .03), -.0085, .0013, .0030, .40, prof=[(1, -1), (0, 1), (-1, -1)])
def across(zone, k, n=3):                                      # a level line through a zone at the share k of its height
    u0, v0, u1, v1 = zone.bounds; v = v0 + (v1 - v0) * k; g = LineString([(u0 - .01, v), (u1 + .01, v)]).intersection(zone); g = max(g.geoms, key=lambda a: a.length) if hasattr(g, "geoms") else g; return np.array([g.interpolate(x, normalized=True).coords[0] for x in np.linspace(0, 1, n)])
for k in (.30, .52, .74): rbar("tlribA", "tail-red", across(cellA.buffer(-.002), k, 4), -.0140, .0012, .0045, .34, prof=[(1, -1), (0, 1), (-1, -1)], caps=False)
for k in (.14, .27, .40, .53): rbar("tlribB", "tail-red", across(cellB.buffer(-.002), k, 4), -.0140, .0012, .0045, .22, prof=[(1, -1), (0, 1), (-1, -1)], caps=False)
for k in (.18, .36, .54, .72, .88): rbar("tlslat", "trim", across(indw, k), -.0090, .0014, .0040, prof=[(1, -1), (0, 1), (-1, -1)], caps=False)
loop("tlrevrim", "chrome", revw, -.0040, .0021, .0045); loop("tlindrim", "chrome", indw, -.0045, .0017, .0045)
q = on(REAR, np.array([[revw.centroid.x, revw.centroid.y]]), -.0190)[0][0]; ball("tlbulb", "tail-clear", q, .0055, 0)
tri = np.array(rounded(Polygon(tl("tlTri")).buffer(-.0010), .0020).segmentize(.014).simplify(.0004).exterior.coords)[:-1]; c = np.array(Polygon(tri).centroid.coords[0]); R3 = [on(REAR, c + (tri - c) * k, o)[0] for k, o in ((1, -.0290), (1, -.0060), (.86, -.0060), (.45, -.0130))] + [np.repeat(on(REAR, c[None], -.0175)[0], len(tri), 0)]      # wall, edge, three slopes toward the middle
V, _, F = strip([(r, r) for r in R3]); m = V[F]; n = np.cross(m[:, 1] - m[:, 0], m[:, 2] - m[:, 0]); F = F[np.linalg.norm(n, axis=1) > 1e-9]; top_ = F.min(1) >= len(tri); m = V[F]; n = np.cross(m[:, 1] - m[:, 0], m[:, 2] - m[:, 0]); flip = (n[top_] * shape.normal(m[top_].mean(1))).sum() < 0
car.add("tltri", "tail-red", V, F[:, ::-1] if flip else F, mirror=True, angle=24); LIT["tltri"] = spot(([.472, .866, -2.075], .62, .028), base=.24)
# plates
def plate(name, c, tilt, w=.26, h=.056):
    ct, st = np.cos(tilt), np.sin(tilt); R = np.array([[1, 0, 0], [0, ct, -st], [0, st, ct]])
    for n, mat, dx, dy, d, z in (("frame", "trim", w + .009, h + .009, .006, 0), ("face", "plate", w, h, .004, .0045)): V, F = rbox([0, 0, 0], [dx, dy, d], .003, 1); V = V + [0, 0, z]; V = V if c[2] > 0 else V * [-1, 1, -1]; car.add(name + n, mat, V @ R.T + c, F, N=np.tile(R[:, 2] * np.sign(c[2]), (len(V), 1)) if n == "frame" else None)      # the thin frame is shaded like the plate, its top edge would else glint in the low sun
plate("platef", [0, .4555, 2.1590], .0); plate("plater", [0, .814, -2.1190], -.075, .25, .055)

# ───────── wheel ─────────
SEG = 32; W = .0875; prof = [(-W + .004, .184), (-W + .016, .2790), (-.050, .2905)]
for g in (.022,): prof += [(g - .005, .2915), (g, .2840), (g + .005, .2915)]
prof += [(.050, .2905), (W - .018, .2790), (W - .003, .2500), (W - .0045, .2465), (W, .230), (W - .001, .203), (W - .010, .1865)]
V, F = lathe(prof, SEG); car.add("tyre", "rubber", V, F, wheel=True, angle=32)
V, F = lathe([(W - .020, .1862), (W - .007, .1885), (W - .006, .1845), (W - .017, .1785), (-.005, .168)], SEG); car.add("rimring", "rim", V, F, wheel=True, angle=40)
V, F = lathe([(.008, .120), (.022, .118), (.022, .0)], 18); car.add("disc", "disc", V, F, wheel=True); V, F = lathe([(-.006, .178), (-.006, .0)], 18); car.add("wheelback", "gap", V, F, wheel=True); V, F = lathe([(-W + .008, .0), (-W + .008, .186)], 18); car.add("wheelinner", "gap", V, F, wheel=True)
def spoke(a, twist):
    r = np.r_[.034, .070, .110, .148, .183]; ang = a + twist * np.r_[0, .04, .16, .27, .30]; x = np.r_[.060, .067, .066, .064, .070]; wd = np.r_[.0105, .0090, .0115, .0165, .0225]
    return np.stack([x, r * np.cos(ang), r * np.sin(ang)], 1), wd
for i in range(10):
    a = 2 * np.pi * (i // 2) / 5 + (.20 if i % 2 else -.20); P, wd = spoke(a, .55 if i % 2 else -.55); V, F = sweep(P, [1, 0, 0], np.array([(1, -1), (.62, 1), (-.62, 1), (-1, -1)]), scale=np.stack([wd, np.full(len(wd), .009)], 1), caps=False, open_=True); car.add("spoke", "rim", V, F, wheel=True, angle=35)
V, F = lathe([(.055, .052), (.070, .049), (.076, .036), (.072, .0)], 16); car.add("hub", "rim", V, F, wheel=True)
for i in range(4): a = np.pi / 4 + i * np.pi / 2; V, F = lathe([(.066, .0068), (.077, .0060), (.077, 0)], 5); car.add("nut", "disc", V + [0, .0400 * np.cos(a), .0400 * np.sin(a)], F, wheel=True)

# ───────── wheel wells, floor, dark inside ─────────
for zc in (ZF, ZR):
    t = np.radians(np.linspace(-11, 189, 15) if zc > 0 else np.linspace(-7, 171, 15)); ring = lambda x, r: np.stack([np.full(15, x), YW + r * np.sin(t), zc + r * np.cos(t)], 1)
    V = np.concatenate([ring(.838, .3512), ring(.60, .354), ring(.50, .354)]); V[:15, 0] = np.minimum(SIDE.lift(SIDE.flat(ring(.838, .3512)))[:, 0] - .0085, .838); i = np.arange(14); F = np.concatenate([np.stack([i + k * 15, i + k * 15 + 1, i + (k + 1) * 15 + 1], 1) for k in (0, 1)] + [np.stack([i + k * 15, i + (k + 1) * 15 + 1, i + (k + 1) * 15], 1) for k in (0, 1)]); F = np.concatenate([F, np.stack([np.full(13, 30), 30 + i[1:] + 1, 30 + i[1:]], 1)])
    fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); inw = (V[F].mean(1) - [.7, YW, zc]); inw[:, 0] *= .2; F = np.where(((fn * inw).sum(1) > 0)[:, None], F[:, ::-1], F); car.add("well", "gap", V, F, mirror=True); K = F[(V[F].mean(1)[:, 1] < .46)]; car.add("wellback", "gap", (V - [0, YW, zc]) * [1, 1.012, 1.012] + [-.004, YW, zc], K[:, ::-1], mirror=True)
import trimesh
from skimage.measure import marching_cubes
h = .045; gx, gy, gz = np.arange(-.02, .90, h), np.arange(.14, 1.12, h), np.arange(-2.25, 2.25, h); G = np.stack(np.meshgrid(gx, gy, gz, indexing="ij"), -1); Q = G.reshape(-1, 3)
f = shape.body(Q) + .075; f = np.maximum(f, Q[:, 1] - np.where(Q[:, 2] < -1.42, shape.deck(Q[:, 2]) - .085, np.minimum(shape.belt_y(Q[:, 2]) - .10, .86))); f = np.maximum(f, .20 - Q[:, 1])
for zc in (ZF, ZR): f = np.maximum(f, np.minimum(.385 - np.hypot(Q[:, 1] - YW, Q[:, 2] - zc), Q[:, 0] - .48))
V, F, _, _ = marching_cubes(f.reshape(G.shape[:3]), 0, spacing=(h, h, h)); V += [gx[0], gy[0], gz[0]]; V[:, 0] = np.maximum(V[:, 0], 0); F = F if trimesh.Trimesh(V, F).volume > 0 else F[:, ::-1]; m = Loose(V, F, .055); reduce_all()
car.add("shell", "gap", m.V, m.F, mirror=True, angle=60)

# ───────── mirrors, handles, wipers, aerial, inside ─────────
def blob(c, h, e=2.6, n=14, m=9, bend=None):
    u, v = np.meshgrid(np.linspace(0, 2 * np.pi, n, endpoint=False), np.linspace(-np.pi / 2, np.pi / 2, m), indexing="ij"); s = lambda t: np.sign(t) * np.abs(t) ** (2 / e)
    P = np.stack([s(np.cos(v)) * s(np.cos(u)), s(np.sin(v)), s(np.cos(v)) * s(np.sin(u))], -1); V = P.reshape(-1, 3) * h
    if bend: V = bend(V)
    i, j = np.meshgrid(np.arange(n), np.arange(m - 1), indexing="ij"); a, b = (i * m + j).ravel(), (((i + 1) % n) * m + j).ravel(); return V + c, np.concatenate([np.stack([a, a + 1, b + 1], 1), np.stack([a, b + 1, b], 1)])
def taper(V): V = V.copy(); k = V[:, 0] / .085; up = V[:, 1] > 0; V[:, 1] *= np.where(up, 1 - .16 * k - .08 * k * k, .84 - .05 * k); V[:, 2] += np.where(V[:, 2] > 0, .010 * (1 - (V[:, 1] / .06) ** 2), 0) - .022 * (k + 1) - .012 * k * k; V[:, 1] += .007 * k; return V
V, F = blob([.806, .990, .712], [.090, .060, .050], 3.6, 16, 8, taper); car.add("mirror", "trim", V, F, mirror=True, angle=60)
t = np.arange(16) * np.pi / 8; r_ = lambda a: np.sign(a) * np.abs(a) ** (2 / 4.2); q = np.concatenate([np.stack([.068 * r_(np.cos(t)), .044 * r_(np.sin(t))], 1), [[0, 0]]]); z_ = -.0034 - .050 * (1 - np.abs(q[:, 0] / .090) ** 3.6 - np.abs(q[:, 1] / .060) ** 3.6) ** (1 / 3.6)      # snug on the rear face of the housing
V = taper(np.concatenate([q, z_[:, None]], 1)) + [.806, .990, .712]; k = np.arange(16); F = np.stack([k, 0 * k + 16, (k + 1) % 16], 1); n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])[:, 2].sum(); car.add("mirrorglass", "chrome", V, F if n < 0 else F[:, ::-1], mirror=True, angle=60)
V, F = sweep(np.array([[.690, .925, .745], [.735, .930, .730], [.775, .950, .715]]), [0, 0, 1], rr(.016, .030, .008, 2)); car.add("mirrorfoot", "trim", V, F, mirror=True, angle=50)
for n, z, y in (("handf", -.005, .832), ("handr", -1.066, .897)):
    q = SIDE.flat(np.array([[.80, y, z + d] for d in (.092, .070, .035, 0, -.035, -.070, -.092)])); P, N = on(SIDE, q, [.006, .0135, .0175, .0185, .0175, .0135, .006]); V, F = sweep(P, N, rr(.0125, .0070, .006, 2), scale=np.array([.75, .95, 1, 1, 1, .95, .75])); car.add(n, "trim", V, F, mirror=True, angle=50)
q = np.array([[-.02, 1.052], [-.20, 1.005], [-.40, .925]]); 
def wiper(name, base, tip, arm):
    P = TOP.lift(np.linspace(arm, tip, 7)); V, F = sweep(P + shape.normal(P) * .012, shape.normal(P), rr(.0055, .008, .003, 2), scale=np.stack([[.35, .85, 1, 1, 1, .85, .35], [.45, .9, 1, 1.1, 1, .9, .45]], 1)); car.add(name + "blade", "trim", V, F)
    P = TOP.lift(np.linspace(base, (np.array(arm) + tip) / 2, 5)); V, F = sweep(P + shape.normal(P) * np.array([[.012], [.021], [.024], [.0235], [.0205]]), shape.normal(P), rr(.0062, .005, .002, 2), scale=np.array([1.55, 1.3, 1.05, .85, .6])); car.add(name + "arm", "trim", V, F)
wiper("wiper1", [.44, 1.02], [-.12, .985], [.40, .965]); wiper("wiper2", [-.10, 1.055], [-.56, .905], [-.14, 1.0])
V, F = blob([0, 1.443, -.985], [.022, .016, .04], 2.4, 10, 6); car.add("aerialfoot", "trim", V, F); V, F = sweep(np.array([[0, 1.45, -.99], [0, 1.52, -1.045], [0, 1.60, -1.11]]), [1, 0, 0], rr(.0035, .0035, .0015, 2)); car.add("aerial", "trim", V, F)
for sx in (1, -1):
    for (c, h, r) in (([.36 * sx, .72, .02], [.23, .05, .24], .04), ([.36 * sx, .93, -.24], [.22, .25, .055], .05), ([.36 * sx, 1.235, -.285], [.125, .075, .045], .04)): V, F = rbox(c, h, r); car.add("seat", "interior", V, F)
V, F = rbox([0, .94, -.98], [.60, .20, .06], .05); car.add("bench", "interior", V, F); V, F = rbox([0, .72, -.75], [.60, .06, .25], .04); car.add("bench2", "interior", V, F)
for x in (-.36, .36): V, F = rbox([x, 1.17, -1.02], [.12, .06, .04], .035); car.add("rest", "interior", V, F)
V, F = rbox([0, .875, .70], [.62, .07, .22], .05); car.add("dash", "interior", V, F); 
def ledge(name, a, b):                                          # a horizontal strip between two rows of points, seen from above
    n = len(a); i = np.arange(n - 1); V, F = np.concatenate([a, b]), np.concatenate([np.stack([i, i + 1, i + n], 1), np.stack([i + 1, i + n + 1, i + n], 1)]); up = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])[:, 1].sum() > 0; car.add(name, "interior", V, F if up else F[:, ::-1], mirror=True)
x = np.linspace(0, .66, 9); ledge("dashtop", TOP.lift(np.stack([x, ws_low(x) + .004], 1)) - [0, .0115, 0], np.stack([x, 0 * x + .940, 0 * x + .80], 1))
x = np.linspace(0, .58, 8); ledge("shelf", TOP.lift(np.stack([x, rw_low(x) - .003], 1)) - [0, .0100, 0], np.stack([x, 0 * x + .95, 0 * x - 1.12], 1))
z = np.linspace(-1.60, 1.10, 14); ledge("doorfoot", np.stack([shape.width(.712, z) - .024, 0 * z + .712, z], 1), np.stack([0 * z + .45, 0 * z + .712, z], 1))
V, F = rbox([-.36, .950, .64], [.18, .03, .10], .03); car.add("binnacle", "interior", V, F)
t = np.linspace(0, 2 * np.pi, 16, endpoint=False); V, F = sweep(np.stack([-.36 + .18 * np.cos(t), .95 + .165 * np.sin(t), .50 + .075 * np.sin(t)], 1), [0, -.4, -.9], np.array([(.012, 0), (0, .012), (-.012, 0), (0, -.012)]), closed=True); car.add("steering", "interior", V, F)

# ───────── write ─────────
WH = [[s * t / 2, YW, z] for z, t in ((ZF, 1.462), (ZR, 1.461)) for s in (1, -1)]
print("all", car.triangles(), round(time.time() - T0, 1), "s")
if __name__ == "__main__":
    car.bake(rays=32 if "--fast" in sys.argv else 192)
    for q in car.parts:                                         # window frame and pillar: a matte black that must stay black. The low sun is mirrored almost exactly toward a viewer in front, which made it brown; so the drawn normals look down
        if q["name"].startswith("frame"): q["N"] = np.tile([0., -1, 0], (len(q["V"]), 1))
    for q in car.parts:                                         # the lamps: how much light each place gives off, instead of the baked shade
        n = max((k for k in LIT if q["name"].startswith(k)), key=len, default=None)
        if n: a = LIT[n](q["V"]) if callable(LIT[n]) else np.full(len(q["V"]), float(LIT[n])); q["ao"] = np.clip(a * (np.where(np.arange(len(a)) < len(a) / 2, 1, .35) if "-lip" in q["name"] else 1), .03, 1)
    out = next((a for a in sys.argv[1:] if a.endswith(".glb")), os.path.join(HERE, "../../../3d/saga.glb")); raw = os.path.join(tempfile.mkdtemp(), "raw.glb")
    car.write(raw, dict(lampHead=np.round(B1 + np.array([.27, .04, 1.]) * next(t for t in np.arange(0, .2, .001) if shape.body((B1 + np.array([.27, .04, 1.]) * t)[None])[0] > 0), 3).tolist(), lampTail=np.round(REAR.lift(np.array([halves[1].centroid.coords[0]]))[0], 3).tolist(), wheelRadius=RT, wheels=[[round(c, 4) for c in w] for w in WH]))
    print("size", carkit.pack(raw, out) / 1024, "KB", round(time.time() - T0, 1), "s")
    if "--dump" in sys.argv: import pickle; pickle.dump((car.parts, WH), open(sys.argv[sys.argv.index("--dump") + 1], "wb"))      # for previews without a browser
    from collections import Counter; c = Counter()
    for p in car.parts: c[p["name"].rstrip("0123456789").replace("-r", "")] += len(p["F"]) * (4 if p["wheel"] else 1)
    print(", ".join(f"{k} {v}" for k, v in c.most_common(60)))
