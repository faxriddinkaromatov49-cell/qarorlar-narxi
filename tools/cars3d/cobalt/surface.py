"""The uncut body of the car as one smooth function F(x, y, z): negative inside, zero on the skin (left half, x >= 0; metres; nose +Z).
F = smooth maximum of five simple surfaces: side  x = W(y, z) · top  y = T(x, z) · nose  z = N(x, y) · tail  z = R(x, y) · underside.
The smooth maximum is C2, so reflections run on without a kink where two of them meet. ALL SHAPE NUMBERS OF THE BODY ARE HERE."""
import numpy as np
from scipy.interpolate import CubicSpline, PchipInterpolator
from scipy.ndimage import gaussian_filter1d, gaussian_filter, spline_filter, map_coordinates

LENGTH, WIDTH, HEIGHT, AXLE_F, AXLE_R = 4.479, 1.735, 1.514, 1.365, -1.255
TRACK_F, TRACK_R, TYRE = 1.504, 1.509, 0.317
ARCH_Y, ARCH_R = 0.330, 0.364                       # wheel-arch opening
E = LENGTH / 2

# ── top on the centre line (z, y): bonnet, then windscreen + roof + rear glass + boot
BONNET = [(2.32, .790), (2.20, .838), (2.10, .878), (1.98, .915), (1.80, .955), (1.60, .994), (1.29, 1.045), (1.00, 1.080), (.70, 1.100)]
SCREEN = [(1.70, .880), (1.50, .962), (1.34, 1.047), (1.00, 1.215), (.70, 1.345), (.46, 1.427), (.25, 1.476), (.02, 1.500), (-.25, 1.511), (-.55, 1.506),
          (-.80, 1.488), (-1.00, 1.459), (-1.18, 1.412), (-1.40, 1.327), (-1.62, 1.231), (-1.80, 1.158), (-1.95, 1.104), (-2.10, 1.055), (-2.40, .960)]
BOOT = [(-1.20, 1.180), (-1.60, 1.156), (-1.80, 1.146), (-2.00, 1.138), (-2.12, 1.131), (-2.40, 1.105)]
# ── nose and tail on the centre line (y, z)
NOSE = [(.10, 2.135), (.17, 2.165), (.22, 2.196), (.30, 2.222), (.36, 2.2275), (.42, 2.2255), (.50, 2.2225), (.56, 2.2185), (.65, 2.2040), (.735, 2.182), (.80, 2.154), (.86, 2.112), (.95, 2.030), (1.10, 1.880)]
TAIL = [(.10, -2.060), (.20, -2.120), (.30, -2.178), (.40, -2.214), (.50, -2.2330), (.60, -2.2330), (.655, -2.2200), (.695, -2.186), (.735, -2.162), (.84, -2.150), (.95, -2.147), (1.05, -2.150), (1.10, -2.157), (1.20, -2.160)]
# ── half widths: z, belt height, [sill .17, lower door .32, widest .62, shoulder belt-.13, belt, y 1.45]
SECTION = [(-2.24, 1.110, .550, .606, .632, .620, .560, .490), (-2.05, 1.110, .628, .682, .706, .697, .632, .505), (-1.80, 1.105, .714, .764, .789, .781, .716, .534), (-1.65, 1.102, .761, .811, .829, .822, .752, .550),
           (-1.50, 1.098, .784, .836, .850, .845, .782, .560), (-1.20, 1.087, .796, .844, .8565, .855, .796, .572), (-.80, 1.066, .796, .846, .8645, .858, .802, .582),
           (-.40, 1.050, .796, .846, .8665, .859, .804, .588), (.00, 1.036, .796, .846, .8675, .859, .804, .588), (.40, 1.022, .796, .846, .8665, .858, .802, .584),
           (.80, 1.006, .796, .846, .8630, .855, .797, .576), (1.15, .990, .796, .843, .8560, .849, .788, .566), (1.50, .972, .792, .840, .8515, .842, .774, .556),
           (1.80, .950, .776, .830, .8430, .824, .752, .540), (2.05, .925, .735, .788, .8020, .782, .712, .520), (2.24, .905, .655, .722, .7400, .716, .655, .500)]
BOW_TOP = [(-2.30, -.25), (-1.75, -.20), (-1.10, -.13), (-.25, .0), (.45, .13), (1.10, .24), (1.80, .30), (2.30, .34)]   # plan curve: z moves by k x^2
CROWN = [(-2.30, .085), (-1.60, .080), (-.90, .075), (0, .070), (.60, .070), (1.30, .062), (1.80, .072), (2.30, .090)]     # the top falls by k x^2
UNDER = [(-2.30, .290), (-1.95, .300), (-1.60, .280), (-1.20, .262), (-.80, .258), (0, .248), (.90, .244), (1.40, .248), (1.80, .250), (2.05, .256), (2.30, .268)]     # lower edge of the body (z, y)
BOW_NOSE, BOW_TAIL = .415, .335
BLEND = [(-2.30, .13), (-1.90, .15), (-1.50, .16), (-1.05, .16), (-.60, .17), (0, .17), (.40, .14), (.75, .11), (1.10, .12), (1.40, .15), (1.80, .17), (2.30, .20)]   # side to top


_ease = lambda v: (lambda u: u * u * (3 - 2 * u))(np.clip(v, 0, 1))
_ease5 = lambda v: (lambda u: u * u * u * (u * (6 * u - 15) + 10))(np.clip(v, 0, 1))


def sm(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0) / k; return np.maximum(a, b) + h * h * h * k / 6


def _curve(pts, x, smooth=0.0):
    p = np.array(sorted(pts), float); y = PchipInterpolator(p[:, 0], p[:, 1], extrapolate=True)(np.clip(x, p[0, 0], p[-1, 0]))
    return gaussian_filter1d(y, smooth / (x[1] - x[0]), mode="nearest") if smooth else y


class Grid:
    """A smooth function of two variables on a regular grid, read with cubic splines."""
    def __init__(self, a0, b0, h, val):
        ga, gb = np.gradient(val, h); self.o = (a0, b0); self.h = h; self.c = spline_filter(val, 3, mode="nearest"); self.n = 1 / np.sqrt(1 + ga ** 2 + gb ** 2)
    def __call__(self, a, b):
        q = np.stack([(a - self.o[0]) / self.h, (b - self.o[1]) / self.h]); return map_coordinates(self.c, q, order=3, prefilter=False, mode="nearest"), map_coordinates(self.n, q, order=1, prefilter=False, mode="nearest")


H = .004
zs = np.arange(-2.40, 2.4001, H); ys = np.arange(0, 1.6401, H); xs = np.arange(-.06, .9601, H)


def arch_distance(y, z):
    """Signed distance to the nearer wheel-arch opening (metres, negative inside the opening). The opening is a circle that runs straight down at its sides."""
    d = np.inf
    for c in (AXLE_F, AXLE_R): d = np.minimum(d, np.hypot(z - c, np.maximum(y - ARCH_Y, (y - ARCH_Y) * .25)) - ARCH_R)
    return d


def _side():
    S = np.array(sorted(SECTION)); Z = S[:, 0]
    belt = CubicSpline(Z, S[:, 1])(zs); half = [gaussian_filter1d(PchipInterpolator(Z, S[:, 2 + i])(np.clip(zs, Z[0], Z[-1])), 12, mode="nearest") for i in range(6)]
    # beyond the last stations the width keeps falling, the nose and tail surfaces cut it off anyway
    W = np.empty((len(ys), len(zs)))
    for j in range(len(zs)):
        yy = np.array([.0, .17, .32, .62, belt[j] - .13, belt[j], 1.45, 1.64]); xx = np.array([half[0][j] - .05, *[h[j] for h in half], half[5][j] - .150])
        W[:, j] = PchipInterpolator(yy, xx)(ys)
    W = gaussian_filter(W, (.022 / H, .03 / H), mode="nearest")
    return W


DOOR_CREASE = lambda z: .567 - .022 * z            # height of the fold low on the doors
SILL_LEDGE = lambda z: .409 - .018 * z             # height of the ledge above the sill


def relief(y, z):
    """Fine relief of the side, by formula so that it stays crisp: wheel-arch lips, the fold low on the doors, the ledge under it."""
    d = arch_distance(y, z); lip = np.where(d < .012, 1, np.exp(-(np.maximum(d - .012, 0) / .026) ** 2)) * .0085 * _ease((y - .15) / .20) * _ease((1.00 - y) / .22)
    along = _ease((z + .93) / .16) * _ease((1.03 - z) / .10)
    t = y - DOOR_CREASE(z); fold = np.where(t < 0, (1 - np.exp(np.minimum(t, 0) / .0055)) * np.exp(-(t / .105) ** 2), 0) * .0068
    t = y - SILL_LEDGE(z); ledge = np.where(t < 0, (1 - np.exp(np.minimum(t, 0) / .0060)) * np.exp(-(t / .075) ** 2), 0) * .0062
    return lip + along * (ledge - fold)


_sp = lambda t, e: .5 * (t + np.sqrt(t * t + e * e))                       # positive part with a rounded corner of size e
# folds of the front bumper: (angle round the nose, y), (y, x)
SHOULDER = [(-.10, .558), (.0, .558), (.273, .560), (.36, .562), (.449, .5635), (.534, .570), (.642, .579), (.745, .5895), (.832, .601), (.886, .624), (.9215, .658), (.944, .693), (1.05, .80)]
SHIELD = [(.50, .425), (.578, .4534), (.62, .479), (.663, .4988), (.7266, .5246), (.7676, .544), (.797, .5604), (.8216, .5775), (.90, .625)]
LOWER = [(-.10, .303), (.48, .3035), (.62, .305), (.72, .307), (.85, .3055), (.983, .2826), (1.2, .262)]
_uu = np.linspace(-.1, 1.2, 1301); _yy = np.linspace(.5, .9, 801); _sh, _lo, _ed = _curve(SHOULDER, _uu, .012), _curve(LOWER, _uu, .03), _curve(SHIELD, _yy, .01)
shoulder = lambda u: np.interp(u, _uu, _sh)
lower = lambda u: np.interp(u, _uu, _lo)
shield = lambda y: np.interp(y, _yy, _ed)


TAIL_FOLD = [(0, .455), (.50, .452), (.643, .441), (.699, .431), (.782, .425), (.908, .427), (1.07, .426), (1.30, .424)]          # ledge of the rear bumper: (angle round the tail, y), photo W
_uv = np.linspace(0, 1.3, 1301); _tf = _curve(TAIL_FOLD, _uv, .04); tail_fold = lambda u: np.interp(u, _uv, _tf)


def relief_tail(x, y, z):
    """Ledge of the rear bumper: from the wheel arch to the plate the lower part stands 8 mm out and its upper edge catches the sky; it fades beside the plate."""
    u = np.arctan2(x, np.maximum(-1.25 - z, 1e-3)); t = y - tail_fold(u); return .0080 * _ease5((.0075 - t) / .0150) * np.exp(-(np.minimum(t, 0) / .095) ** 2) * _ease((u - .44) / .20) * _ease((-1.62 - z) / .10)


def relief_nose(x, y, z):
    """Folds of the front bumper: the shoulder that runs under the lamps and the grille, the raised shield round the grille, the lower lip."""
    u = np.arctan2(x, np.maximum(z - 1.25, 1e-3)); m = _ease((z - 1.55) / .20)
    t = y - shoulder(u); a = np.clip(1 - _sp(t, .004) / .036, 0, 1) ** 1.7 * np.exp(-(np.minimum(t, 0) / .20) ** 2) * .0100 * _ease((.955 - u) / .09)
    s = (shield(y) - x) * .93; b = np.clip(1 - _sp(-s, .004) / .040, 0, 1) ** 1.7 * .0050 * _ease((t - .002) / .020) * _ease((.93 - y) / .06)
    c = -.40 * _sp(lower(u) - y, .004) * _ease((1.02 - u) / .12)
    return m * (a + b + c)


def _top():
    X, Zg = np.meshgrid(xs, zs, indexing="ij"); bow = _curve(BOW_TOP, zs, .25)[None]; crown = _curve(CROWN, zs, .2)[None]; q = Zg + bow * X * X; zz = np.linspace(-2.4, 2.4, 4801); out = []
    for pts, s in ((BONNET, .05), (SCREEN, .035), (BOOT, .06)): out.append(np.interp(q, zz, _curve(pts, zz, s)) - crown * X * X)
    bonnet, screen, boot = out; fold = .0045 * np.exp(-((X - (.40 + .10 * (1.3 - Zg))) / .030) ** 2) * np.clip((Zg - .95) / .3, 0, 1) * np.clip((2.12 - Zg) / .35, 0, 1)
    return bonnet + fold, screen, boot


def _end(pts, bow, s):
    X, Y = np.meshgrid(xs, ys, indexing="ij"); yy = np.linspace(0, 1.7, 1701); c = _curve(pts, yy, s); return np.interp(Y, yy, c) - bow * X * X * np.sign(c.mean())


Wg = Grid(0, zs[0], H, _side()); _t = _top(); Tb, Ts, Tt = [Grid(xs[0], zs[0], H, t) for t in _t]
Ng = Grid(xs[0], 0, H, _end(NOSE, BOW_NOSE, .018)); Rg = Grid(xs[0], 0, H, _end(TAIL, BOW_TAIL, .010))
_blend = _curve(BLEND, zs, .12); _under = _curve(UNDER, zs, .10)


def F(P):
    x, y, z = np.abs(P[..., 0]), P[..., 1], P[..., 2]
    w, n = Wg(y, z); side = (x - w - relief(y, z)) * n
    v, n = Ts(x, z); top = (y - v) * n
    v, n = Tb(x, z); cap = (y - v) * n                                        # bonnet
    v, n = Tt(x, z); boot = (y - v) * n
    front = z > .2; wing = _ease((x - .52) / .20); k = .004 + .085 * wing      # screen over bonnet: a crease under the glass that softens into the wing
    top = np.where(front, -sm(-top, -cap, k), -sm(-top, -boot, .05))   # screen over bonnet: a crease; rear glass into boot: soft
    k = np.interp(z, zs, _blend); f = sm(side, top, k)
    v, n = Ng(x, y); f = sm(f, (z - v) * n, .20)
    v, n = Rg(x, y); f = sm(f, (v - z) * n, .07 + .11 * _ease5((.84 - y) / .29))      # the rounding of the rear corner grows downward; without a kink, or the reflections step beside the lamp
    if np.any(z > 1.5): f = f - np.where(z > 1.5, relief_nose(x, y, z), 0)
    if np.any(z < -1.6): f = f - np.where(z < -1.6, relief_tail(x, y, z), 0)
    return sm(f, (np.interp(z, zs, _under) - y) * .98, .045)


def normal(P, e=6e-4):
    g = np.stack([F(P + d) - F(P - d) for d in np.eye(3) * e], -1); return g / (np.linalg.norm(g, axis=-1, keepdims=True) + 1e-20)


def cast(O, D, t0, t1, steps=48):
    """First point where the ray O + t D enters the body, t in [t0, t1]; nan when it misses."""
    n = len(O); a = np.full(n, float(t0)) if np.isscalar(t0) else t0.copy(); b = np.full(n, np.nan); dt = (t1 - t0) / steps; prev = a.copy(); todo = np.ones(n, bool)
    for i in range(1, steps + 1):
        t = t0 + i * dt; t = np.full(n, t) if np.isscalar(t) else t; idx = np.nonzero(todo)[0]
        if not len(idx): break
        inside = F(O[idx] + D[idx] * t[idx, None]) < 0; hit = idx[inside]; b[hit] = t[hit]; todo[hit] = False; prev[idx[~inside]] = t[idx[~inside]]
    ok = ~np.isnan(b); lo, hi = prev[ok], b[ok]; o, d = O[ok], D[ok]
    for _ in range(9): m = (lo + hi) / 2; s = F(o + d * m[:, None]) < 0; hi = np.where(s, m, hi); lo = np.where(s, lo, m)
    fl, fh = F(o + d * lo[:, None]), F(o + d * hi[:, None])
    for _ in range(2): m = lo - fl * (hi - lo) / (fh - fl + 1e-15); fm = F(o + d * m[:, None]); s = fm < 0; hi, fh = np.where(s, m, hi), np.where(s, fm, fh); lo, fl = np.where(s, lo, m), np.where(s, fl, fm)
    b[ok] = lo - fl * (hi - lo) / (fh - fl + 1e-15); return O + D * b[:, None]
