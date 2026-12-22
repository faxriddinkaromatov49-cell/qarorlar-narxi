"""The outer surface of the Saga: one smooth function f(x, y, z), negative inside, zero on the skin. Metres, nose +Z, ground y = 0.

Everything the car's silhouette depends on is a number in this file. The numbers come from the four photos: their cameras were
solved together with 45 feature points (left and right mirrored, wheels known), see README.md.
The body has no openings here; windows, lamps, grille and shut lines are cut later on this surface (build.py)."""
import numpy as np
from scipy.interpolate import PchipInterpolator, RectBivariateSpline
from scipy.ndimage import gaussian_filter1d, gaussian_filter

ZF, ZR, YW, RT = 1.2665, -1.1985, 0.292, 0.2915          # axles, wheel centre height, tyre radius
HALF = 2.1675                                             # half of the length


class Curve:
    """Smooth curve through (t, value) pairs: monotone cubic, then a Gaussian of width s, so it never has a kink."""
    def __init__(self, pts, s=.05, step=.002):
        t, v = np.array(sorted(pts), float).T; self.lo = t[0] - 5 * s - 1.6; self.st = step
        g = np.arange(self.lo, t[-1] + 5 * s + 1.6, step); p = PchipInterpolator(t, v); d0, d1 = p(t[0], 1), p(t[-1], 1)
        y = np.where(g < t[0], v[0] + d0 * (g - t[0]), np.where(g > t[-1], v[-1] + d1 * (g - t[-1]), p(np.clip(g, t[0], t[-1]))))
        self.y = gaussian_filter1d(y, s / step, mode="nearest"); self.n = len(g)
    def __call__(self, q):
        u = (np.asarray(q, float) - self.lo) / self.st; i = np.clip(u.astype(int), 1, self.n - 3); f = np.clip(u - i, -1, 2); y = self.y
        a, b, c, d = y[i - 1], y[i], y[i + 1], y[i + 2]
        return b + .5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)))


def smax(a, b, k):                                        # rounded corner between two surfaces, curvature continuous
    h = np.maximum(k - np.abs(a - b), 0) / k; return np.maximum(a, b) + h * h * h * k / 6
def smin(a, b, k): return -smax(-a, -b, k)
def step(t): t = np.clip(t, 0, 1); return t * t * t * (t * (6 * t - 15) + 10)

# ── side of the lower body: half width x at height y (rows) and station z (columns) ──
_Y = [.10, .18, .25, .33, .42, .52, .64, .76, .86, .96, 1.06, 1.15]
_Z = [-2.3, -1.8, -1.4, -1.05, -.5, 0, .5, .8, 1.15, 1.5, 2.3]
_X = np.array([
    [.770, .770, .765, .745, .745, .745, .745, .745, .750, .750, .750],
    [.790, .790, .785, .766, .768, .768, .768, .766, .770, .770, .770],
    [.808, .808, .803, .785, .786, .786, .786, .784, .790, .790, .790],
    [.824, .824, .820, .801, .801, .801, .801, .799, .806, .806, .806],
    [.834, .834, .830, .811, .811, .811, .811, .809, .818, .820, .820],
    [.838, .838, .833, .815, .815, .815, .815, .813, .822, .826, .826],
    [.834, .834, .829, .815, .816, .817, .817, .815, .818, .820, .820],
    [.812, .810, .808, .804, .810, .812, .811, .807, .800, .798, .798],
    [.782, .784, .787, .789, .796, .797, .790, .775, .750, .740, .740],
    [.742, .748, .753, .757, .757, .747, .722, .694, .660, .640, .640],
    [.690, .696, .700, .702, .694, .674, .640, .604, .560, .540, .540],
    [.640, .645, .645, .640, .625, .600, .560, .520, .480, .460, .460]])
_g = RectBivariateSpline(_Y, _Z, _X, kx=3, ky=3); _yy, _zz = np.arange(.0, 1.301, .01), np.arange(-2.4, 2.401, .02)
_t = gaussian_filter(_g(np.clip(_yy, .10, 1.15), np.clip(_zz, -2.3, 2.3)), (1.2, 4), mode="nearest"); _W = RectBivariateSpline(_yy, _zz, _t, kx=3, ky=3)
crease_y = Curve([(-2.2, .935), (-1.71, .925), (-1.07, .893), (0, .831), (.8, .781), (1.6, .73)], .12)   # through the door handles into the tail lamp
crease_a = Curve([(-2.2, .0015), (-1.7, .0035), (-1.2, .0045), (-.2, .0048), (.3, .0040), (.8, .0022), (1.25, .0004), (1.5, 0), (2.3, 0)], .10)    # it fades out over the front wheel
crease_w = Curve([(-2.2, .0065), (-.2, .0065), (.3, .009), (.8, .020), (1.25, .034), (2.3, .040)], .10)       # and gets wider there

def width(y, z):
    w = _W.ev(np.clip(y, .0, 1.3), np.clip(z, -2.4, 2.4))
    h = y - crease_y(z); w = w + crease_a(z) * np.tanh(h / crease_w(z)) * np.exp(-np.abs(h) / np.where(h > 0, .055, .075))
    lo = y - (.395 + .012 * z); w = w + .0030 * np.tanh(lo / .012) * np.exp(-np.abs(lo) / .055) * step((z + .80) / .35) * step((1.0 - z) / .55)   # lower door crease
    for zc, a, wide in ((ZF, .0190, .205), (ZR, .0125, .145)):               # wheel arches stand out
        r = np.hypot(z - zc, (y - YW) * .98); w = w + a * step((.345 + wide - r) / wide) * step((y - .10) / .15) * (1 - .7 * step((z - zc + .02) / .36) * (zc > 0))   # less in front of the front wheel, the bumper curves away there
    return w

# ── ends ──
nose = Curve([(.0, 2.05), (.12, 2.10), (.20, 2.130), (.26, 2.146), (.36, 2.156), (.44, 2.158), (.50, 2.153), (.56, 2.137), (.62, 2.114), (.68, 2.084), (.71, 2.062), (.75, 2.02), (.80, 1.95), (.9, 1.75)], .014)
_tail = [(.0, -2.05), (.24, -2.08), (.34, -2.115), (.42, -2.150), (.50, -2.1690), (.58, -2.160), (.66, -2.137), (.72, -2.126), (.80, -2.120), (.88, -2.106), (.94, -2.090), (.985, -2.074), (1.018, -2.074), (1.036, -2.090), (1.060, -2.104), (1.09, -2.110), (1.2, -2.110)]
_soft, _lip = Curve(_tail, .018), Curve(_tail, .007)            # soft folds on the bumper, a crisp lip on the boot
def tail(y): k = step((y - .925) / .06); return _soft(y) * (1 - k) + _lip(y) * k
PF = Curve([(.1, 2.9), (.45, 2.9), (.62, 2.8), (.8, 2.55), (1.1, 2.5)], .05); PR = Curve([(.1, 3.2), (.45, 3.6), (.8, 4.0), (1.1, 3.8)], .05); CF, CR = 1.12, -1.22

# ── top of the lower body: bonnet, belt, boot ──
deck = Curve([(-2.4, 1.05), (-2.12, 1.064), (-2.07, 1.066), (-2.0, 1.066), (-1.9, 1.073), (-1.8, 1.087), (-1.65, 1.100), (-1.3, 1.075), (-1.0, 1.05), (-.5, 1.01), (0, .975), (.5, .945), (.8, .935), (1.0, .938), (1.2, .920), (1.4, .895), (1.6, .862), (1.8, .820), (1.95, .776), (2.05, .735), (2.15, .685), (2.3, .59)], .03)
crown = Curve([(-2.2, .055), (-1.7, .05), (0, .02), (.9, .055), (1.3, .085), (1.7, .105), (2.0, .10), (2.3, .10)], .1)
round_top = Curve([(-2.2, .016), (-2.06, .018), (-1.99, .05), (-1.85, .10), (-1.4, .12), (-.9, .05), (.6, .05), (1.0, .11), (1.6, .13), (1.9, .09), (2.05, .05), (2.2, .045)], .06)
floor = Curve([(-2.3, .365), (-2.0, .355), (-1.75, .315), (-1.5, .27), (-1.0, .250), (0, .243), (.9, .232), (1.6, .215), (1.95, .208), (2.2, .210)], .06)

# ── glasshouse ──
roof = Curve([(-2.2, .86), (-1.9, 1.02), (-1.716, 1.112), (-1.55, 1.192), (-1.35, 1.286), (-1.1425, 1.376), (-1.0, 1.420), (-.8, 1.464), (-.6, 1.491), (-.4, 1.504), (-.2, 1.500), (0, 1.481), (.2, 1.441), (.406, 1.362), (.6, 1.254), (.8, 1.136), (1.026, .997), (1.15, .92), (1.4, .75)], .035)
roof_bow = Curve([(-2.2, -.25), (-1.2, -.22), (-.6, -.08), (-.1, .08), (.4, .28), (1.0, .32), (1.4, .32)], .12)
roof_crown = Curve([(-2.2, .05), (-1.7, .06), (-1.1, .12), (-.4, .15), (.4, .12), (1.0, .07), (1.4, .06)], .12)
belt_y = Curve([(-2.2, 1.09), (-1.31, 1.053), (-.23, .980), (.79, .896), (1.3, .85)], .12)
belt_x = Curve([(-2.3, .56), (-2.0, .60), (-1.7, .652), (-1.31, .698), (-.8, .724), (-.23, .738), (.3, .744), (.8, .732), (1.1, .705), (1.4, .66)], .10)
rail = Curve([(-2.2, .10), (-1.6, .10), (-1.0, .085), (0, .075), (.4, .06), (1.2, .05)], .1)
blend = Curve([(-2.2, .08), (-1.8, .13), (-1.45, .11), (-1.2, .03), (-.9, .012), (.6, .012), (.95, .02), (1.3, .03)], .06)


def body(P):
    """f at points P (n, 3)."""
    x, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]
    w = width(y, z); zn, zt = nose(y), tail(y)
    u = np.maximum(x / w, 1e-6); a = np.maximum((z - CF) / (zn - CF), 0); b = np.maximum((z - CR) / (zt - CR), 0)
    pf, pr = PF(y), PR(y); p = np.where(z > 0, pf, pr); e = np.where(z > 0, a, b)
    s = ((u ** p + np.maximum(e, 1e-9) ** p) ** (1 / p) - 1) * w
    s = s - .034 * np.exp(-((z - 1.88) / .20) ** 2 - ((y - .44) / .19) ** 2)      # the front bumper swells at its corners
    fold = .007 * step((z - .95) / .25) * (1 - step((z - 1.97) / .10)) * (1 - step((x - (.330 + (2.0 - z) * .235)) / .075))       # the two soft folds of the bonnet
    dk = deck(z) + fold - crown(z) * x * x; t = (y - dk) * .97
    low = smax(s, t, round_top(z)); low = smax(low, floor(z) - y, .03)
    zz = z + roof_bow(z) * x * x; r = roof(zz); sl = (roof(zz + .004) - roof(zz - .004)) / .008
    top = (y - r + roof_crown(z) * x * x) / np.sqrt(1 + sl * sl)
    dy = np.maximum(y - belt_y(z), -.3); side = (x - belt_x(z) + .235 * dy + .29 * dy * np.abs(dy)) * .95
    green = smax(top, side, rail(z)); green = smax(green, deck(z) - .06 - y, .02)
    return smin(low, green, blend(z))


def side_glass(P):
    """The side windows alone, without the belt and the roof rail."""
    x, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]; dy = y - belt_y(z); return x - belt_x(z) + .235 * dy + .29 * dy * np.abs(dy)

def screen_glass(P):
    """Roof line with the windscreen and the rear window, without anything it meets."""
    x, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]; return y - roof(z + roof_bow(z) * x * x) + roof_crown(z) * x * x

def normal(P, h=.0012, f=body):
    g = np.empty_like(P)
    for k in range(3): d = np.zeros(3); d[k] = h; g[:, k] = f(P + d) - f(P - d)
    return g / (np.linalg.norm(g, axis=1, keepdims=True) + 1e-20)
