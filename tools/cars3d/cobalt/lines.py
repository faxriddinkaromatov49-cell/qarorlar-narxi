"""Where the body is cut: shut lines, windows, lamps, grille, arches. Metres, left half. Read from the two photos with photo.on_body and evened out.
Points in the chart named in the comment; a trailing "c" marks a corner."""
import numpy as np
import photo, surface as S
from panels import SIDE, TOP, NOSE, TAIL, FRONT, BACK, smooth

def crop(o, k, pts): return [[o[0] + p[0] / k, o[1] + p[1] / k, *p[2:]] for p in pts]
def seen(ph, pts, closed=False):
    """Pixels of a photo -> a smooth curve on the body."""
    q = smooth(pts, 2.0, closed); return photo.on_body(ph, q)
def on(chart, pts, closed=False, step=.008): return chart.to3d(smooth(pts, step, closed))

LAMP_CROP = lambda pts: crop((590, 480), 4.6, pts)
# ── head lamp, clockwise in photo T from the rear upper corner; the last part is the ribbed dark strip under the glass
HEAD = seen("T", LAMP_CROP([(103, 128, "c"), (300, 190), (500, 250), (640, 290), (750, 312), (870, 385), (930, 460), (1000, 560), (1060, 640), (1112, 722, "c"), (1072, 825, "c"), (900, 815), (700, 790), (520, 755), (420, 705), (350, 660), (265, 590), (215, 480), (160, 330), (120, 220)]), True)
HEAD_GLASS = seen("T", LAMP_CROP([(103, 128, "c"), (300, 190), (500, 250), (640, 290), (750, 312), (870, 385), (930, 460), (1000, 560), (1060, 640), (1112, 722, "c"), (985, 712), (860, 706), (750, 748), (640, 757), (520, 732), (420, 680), (345, 625), (270, 592, "c"), (215, 480), (160, 330), (120, 220)]), True)
i_front = int(np.argmin(np.linalg.norm(HEAD - photo.on_body("T", [(754.5, 546)])[0], axis=1))); i_wing = int(np.argmin(np.linalg.norm(HEAD - photo.on_body("T", [(648, 611)])[0], axis=1)))   # where bonnet line and wing line start
HEAD_TOP, HEAD_IN, HEAD_OUT = HEAD[:i_front + 1], HEAD[i_front:i_wing + 1], np.vstack([HEAD[i_wing:], HEAD[:1]])
# ── tail lamp, from the upper inner corner outward and down (photo W)
TAIL_L = seen("W", [(853, 611, "c"), (828, 616), (809, 624.5), (802.5, 634), (803.5, 643), (815, 659), (832, 678), (848, 686), (866, 680), (885, 669, "c"), (878, 645), (867, 625)], True)
j_low = int(np.argmin(np.linalg.norm(TAIL_L - photo.on_body("W", [(838, 682)])[0], axis=1))); j_in = int(np.argmin(np.linalg.norm(TAIL_L - photo.on_body("W", [(885, 669)])[0], axis=1)))
TAIL_OUT, TAIL_LOW, TAIL_IN = TAIL_L[:j_low + 1], TAIL_L[j_low:j_in + 1], np.vstack([TAIL_L[j_in:], TAIL_L[:1]])
# ── seen from above (z, x)
SCREEN_SIDE = on(TOP, [(1.254, .688), (1.164, .696), (1.028, .690), (.83, .661), (.62, .622), (.418, .580)])
SCREEN_TOP = on(TOP, [(.418, .580), (.446, .40), (.463, .20), (.468, .0)])
GUTTER = on(TOP, [(.418, .580), (.353, .568), (.074, .553), (-.302, .538), (-.622, .532), (-.94, .535), (-1.104, .543)])
REAR_TOP = on(TOP, [(-1.104, .543), (-1.128, .36), (-1.142, .18), (-1.146, .0)])
REAR_SIDE = on(TOP, [(-1.104, .543), (-1.364, .586), (-1.560, .612), (-1.668, .619)])
REAR_LOW = on(TOP, [(-1.668, .619), (-1.722, .46), (-1.762, .24), (-1.774, .0)])
def bridge(chart, a, b, n=9): return chart.to3d(np.linspace(*chart.to2d(np.array([a, b])), n + 2)[1:-1])          # points on the body between two points
_boot = on(TOP, [(-1.668, .619), (-1.72, .640), (-1.84, .646), (-1.93, .641), (-1.985, .634)]); BOOT_SIDE = np.vstack([_boot, bridge(BACK, _boot[-1], TAIL_L[0]), TAIL_L[:1]])          # the boot line ends at the upper inner corner of the lamp
BONNET_SIDE = np.vstack([HEAD[:1], seen("T", [(601, 500.5), (585, 492.5), (570, 485.5), (556, 478.5), (546.5, 471), (541.5, 462), (541, 452), (543.5, 443)]), on(TOP, [(1.254, .688)])])
BONNET_REAR = on(TOP, [(1.254, .688), (1.283, .62), (1.315, .52), (1.360, .30), (1.378, .15), (1.384, .0)])
BONNET_FRONT = np.vstack([HEAD[i_front:i_front + 1], on(TOP, [(1.985, .518), (2.034, .362), (2.072, .161), (2.080, .0)])])
# ── seen from the side (z, y)
WING_BUMPER = np.vstack([HEAD[i_wing:i_wing + 1], on(SIDE, [(1.800, .674), (1.740, .650), (1.690, .628), (1.60, .60)])])
TAIL_BUMPER = np.vstack([TAIL_L[j_low:j_low + 1], on(SIDE, [(-1.985, .695), (-1.950, .640), (-1.880, .622), (-1.780, .612), (-1.660, .604), (-1.50, .60)])])
BOOT_LOW = np.vstack([TAIL_L[j_in:j_in + 1], on(TAIL, [(.560, .712), (.535, .698), (.46, .694), (.25, .692), (.0, .692)])])
DOORS = smooth([(.953, .335, "c"), (.960, .60), (.960, .85), (.945, .95), (.892, 1.050), (.80, 1.130), (.66, 1.216), (.46, 1.315), (.25, 1.384), (.04, 1.414), (-.20, 1.424), (-.48, 1.420), (-.75, 1.388), (-.97, 1.320), (-1.14, 1.224), (-1.245, 1.125), (-1.272, 1.045),
                (-1.235, .945), (-1.150, .845), (-1.01, .700), (-.90, .565), (-.83, .450), (-.788, .372), (-.755, .335, "c"), (0, .333)], .008, True)
B_LINE = smooth([(-.165, 1.45), (-.140, 1.045), (-.110, .950), (-.085, .80), (-.070, .57), (-.055, .30)])
PILLAR_LINE = np.array([(.915, .968), (1.00, 1.005), (1.06, 1.030), (1.150, 1.070), (1.18, 1.085)])          # wing against windscreen pillar
WINDOWS = smooth([(.868, .982, "c"), (.850, 1.030), (.745, 1.112), (.58, 1.212), (.418, 1.291), (.255, 1.342), (.09, 1.367), (-.10, 1.379), (-.30, 1.387), (-.45, 1.387), (-.60, 1.375), (-.78, 1.342), (-.95, 1.270), (-1.10, 1.176), (-1.192, 1.110, "c"), (-1.0, 1.089), (-.488, 1.066), (-.05, 1.044), (.30, 1.029), (.68, 1.006)], .008, True)
FUEL_FLAP = smooth([(-1.545, .945), (-1.655, .945), (-1.684, .916), (-1.684, .824), (-1.655, .795), (-1.545, .795), (-1.516, .824), (-1.516, .916)], .008, True)      # right side only: photo W shows none on the left
# ── door handle unit seen from the side (along the car, up), around its middle: painted paddle above, scooped hollow below, one seam round both. Read from both photos.
GRIP = smooth([(-.084, -.030), (-.0945, .009), (-.091, .036), (-.078, .046), (-.043, .049), (.024, .043), (.072, .032), (.091, .014), (.095, -.008), (.091, -.031), (.072, -.042), (.004, -.047), (-.054, -.047)], .006, True)
HANDLES = [(.085, .878, 1.0), (-.955, .912, 2.5)]          # middle (z, y) and tilt in degrees; photos T and W differ by 10 to 17 cm along the car, this is between them
def grip(h, q=GRIP): t = np.radians(h[2]); q = np.asarray(q, float); return np.stack([h[0] + q[:, 0] * np.cos(t) + q[:, 1] * np.sin(t), h[1] - q[:, 0] * np.sin(t) + q[:, 1] * np.cos(t)], 1)
def arch(c, k=0.0):
    """Outline of a wheel-arch opening in the side view, k metres larger."""
    t = np.radians(np.arange(0, 181, 4)); R = S.ARCH_R + k; top = np.stack([c + R * np.cos(t), S.ARCH_Y + R * np.sin(t)], 1); lo = 0.05; dx = lambda y: np.sqrt(np.maximum(R * R - ((y - S.ARCH_Y) * .25) ** 2, 0)); return np.vstack([[c + dx(lo), lo], top, [c - dx(lo), lo]])
# ── seen from the front (x, y): closed outlines of the left half, from the centre line and back to it. Chrome runs from the outer outline to the inner one.
GRILLE_UP = [(-.03, .833), (.148, .831), (.281, .828), (.392, .822), (.430, .812), (.446, .794, "c"), (.443, .776, "c"), (.314, .7775), (.187, .776), (-.03, .775)]
GRILLE_UP_IN = [(-.03, .820), (.148, .818), (.260, .815), (.352, .811), (.384, .806), (.392, .800, "c"), (.384, .7915, "c"), (.290, .7895), (.187, .7885), (-.03, .7875)]
GRILLE_LOW = [(-.03, .727), (.10, .7285), (.25, .7325), (.36, .735), (.449, .736, "c"), (.436, .695), (.418, .655), (.396, .626), (.366, .607), (.325, .597), (.235, .590), (.10, .583), (-.03, .581)]
GRILLE_LOW_IN = [(-.03, .7195), (.10, .721), (.25, .7245), (.34, .7265), (.411, .728, "c"), (.397, .694), (.378, .664), (.357, .641), (.334, .628), (.300, .620), (.220, .613), (.10, .606), (-.03, .604)]
INTAKE = [(-.03, .462), (.22, .461), (.33, .459), (.385, .456, "c"), (.374, .425), (.357, .385), (.343, .356), (.322, .343), (.27, .338), (.12, .335), (-.03, .334)]
def front_curve(pts, step=.008): q = smooth(pts, step); return q
