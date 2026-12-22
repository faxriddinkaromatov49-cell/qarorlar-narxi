"""Measures the real car: two photos seen as a stereo pair. Photo T shows the car's right side and nose, photo W its left side and tail;
because the car is symmetric, a feature on the right side in T and the same one on the left side in W are one point (|x|, y, z).
Solves both cameras (photo T was cropped, so its middle is free) and every point at once from the known wheel positions. Writes cams.json, prints the points in metres."""
import json, sys, numpy as np
from scipy.optimize import least_squares
from scipy.spatial.transform import Rotation
SIZE = dict(T=(1280, 989), W=(1280, 960))
# name: list of (photo, side of the car: +1 left, -1 right, 0 middle, px, py)
OBS = {
 "wheelF": [("T", -1, 535.7, 737.5), ("W", 1, 244, 711)], "wheelR": [("T", -1, 139, 577), ("W", 1, 717, 768)],
 "tyreF": [("T", -1, 556, 866)], "tyreR": [("T", -1, 147, 664)],
 "belt_B": [("T", -1, 280, 391), ("W", 1, 478, 596)], "dlo_rear": [("T", -1, 161, 359), ("W", 1, 671, 598)], "repeater": [("T", -1, 456, 497), ("W", 1, 273, 614)],
 "handleF": [("T", -1, 288, 452), ("W", 1, 443, 628)], "handleR": [("T", -1, 156, 414), ("W", 1, 637, 641)],  "archF_top": [("T", -1, 502, 577), ("W", 1, 209, 641)], "archR_top": [("T", -1, 119, 476), ("W", 1, 685, 698)],
 "ws_top": [("T", -1, 419.6, 273.8), ("T", 1, 752, 260), ("W", 1, 392, 489)], "ws_low": [("T", -1, 545, 431), ("T", 1, 957, 402), ("W", 1, 249, 561)],
 "rw_top": [("W", 1, 672, 513), ("W", -1, 812, 399)], "rw_low": [("W", 1, 779, 583), ("W", -1, 933, 457)],
 "lamp_rear": [("T", -1, 611, 504), ("W", 1, 181, 588)], "aerial": [("T", 0, 580, 243), ("W", 0, 477, 417)],
 "plateF_t": [("T", -1, 972.5, 683.8), ("T", 1, 1138, 653.8)], "plateF_b": [("T", -1, 978, 742.5), ("T", 1, 1140, 703.8)],
 "grU_end": [("T", -1, 859.5, 574.5), ("T", 1, 1133, 532.5)], "grL_top": [("T", -1, 865, 597), ("T", 1, 1140, 552.5)], "intake_top": [("T", -1, 910.8, 725), ("T", 1, 1156, 675.5)],
 "strip_end": [("W", 1, 918, 693), ("W", -1, 1034, 597)], "plateR_t": [("W", 1, 943, 683), ("W", -1, 1012, 625)], "plateR_b": [("W", 1, 953, 707), ("W", -1, 1017, 650)],
}
KNOWN = {"wheelF": (.80, .317, 1.365), "wheelR": (.80, .317, -1.255), }
X = {"plateF_t": .267, "plateF_b": .267, "plateR_t": .260, "plateR_b": .260, "aerial": 0.}   # known half widths
GUESS = {"tyreF": (.830, 0, 1.365), "tyreR": (.830, 0, -1.255), "belt_B": (.81, 1.0, -.05), "dlo_rear": (.74, 1.08, -1.1), "repeater": (.85, .83, 1.1), "handleF": (.86, .88, .1), "handleR": (.85, .92, -.85), "door_rear": (.77, 1.05, -1.15),
 "archF_top": (.86, .69, 1.365), "archR_top": (.86, .69, -1.255), "ws_top": (.55, 1.42, .4), "ws_low": (.68, 1.0, 1.2), "rw_top": (.5, 1.42, -.95), "rw_low": (.6, 1.13, -1.6), "lamp_rear": (.80, .89, 1.66),
 "aerial": (0, 1.49, .25), "plateF_t": (.26, .45, 2.23), "plateF_b": (.26, .33, 2.23), "grU_end": (.45, .75, 2.1), "grL_top": (.45, .70, 2.12), "intake_top": (.40, .37, 2.15),
 "strip_end": (.43, .60, -2.15), "plateR_t": (.26, .55, -2.23), "plateR_b": (.26, .44, -2.22)}
free = [k for k in OBS if k not in KNOWN]
def look_rv(eye, target):
    z = np.subtract(eye, target); z = z / np.linalg.norm(z); x = np.cross([0, 1, 0], z); x /= np.linalg.norm(x); return Rotation.from_matrix(np.stack([x, np.cross(z, x), z])).as_rotvec()
eT, eW = (-3.6, 1.65, 5.2), (6.5, 5.0, -6.5)
p0 = np.concatenate([[0, 0], eT, look_rv(eT, (0, .7, .6)), [np.log(1500)], eW, look_rv(eW, (0, .6, 0)), [np.log(2600)], np.concatenate([GUESS[k] for k in free])])
def points(p): P = {k: np.array(v) for k, v in KNOWN.items()}; P.update({k: p[16 + 3 * i: 19 + 3 * i] for i, k in enumerate(free)}); return P
def cam(p, k): o = 2 if k == "T" else 9; return p[o:o + 3], Rotation.from_rotvec(p[o + 3:o + 6]).as_matrix(), np.exp(p[o + 6])
def res(p, full=False):
    P = points(p); C = {k: cam(p, k) for k in "TW"}; r = []; names = []
    for k, obs in OBS.items():
        for ph, s, u, v in obs:
            q = P[k] * [s if s else 0, 1, 1]; e, R, f = C[ph]; c = R @ (q - e); z = min(c[2], -.2); w, h = SIZE[ph]; w, h = (w + 2 * p[0] * 10, h + 2 * p[1] * 10) if ph == "T" else (w, h); r += [w / 2 - f * c[0] / z - u, h / 2 + f * c[1] / z - v]; names.append((k, ph, s))
    if full: return np.array(r).reshape(-1, 2), names
    prior = [p[:2], np.atleast_1d((p[15] - np.log(7000)) * 6)] + [(P[k][1:2] - GUESS[k][1]) * 1500 for k in ("tyreF", "tyreR")] + [(P[k] - np.array(GUESS[k]))[[0, 2]] * 60 for k in ("tyreF", "tyreR")] + [np.atleast_1d((P[k][0] - X[k]) * 800) for k in X] + [(P[k] - np.array(GUESS[k])) * 6 for k in free]
    return np.concatenate([r, np.hstack(prior)])
s = least_squares(res, p0, loss="soft_l1", f_scale=3, max_nfev=400); r, names = res(s.x, True)
e = np.linalg.norm(r, axis=1); print("mean error %.2f px" % e.mean(), "  worst:", [(n, round(float(x), 1)) for x, n in sorted(zip(e, names), key=lambda t: -t[0])[:8]])
for k, v in points(s.x).items(): print("%-11s x %.3f  y %.3f  z %6.3f" % (k, *v), "" if k in KNOWN else "   (guess %.3f %.3f %.3f)" % GUESS[k])
out = {}
for k in "TW":
    eye, R, f = cam(s.x, k); out[k] = dict(eye=eye.tolist(), R=R.tolist(), f=float(f), size=SIZE[k], shift=[float(v) * 10 for v in s.x[:2]] if k == "T" else [0, 0]); print(k, "eye", np.round(eye, 2), "fov %.1f" % np.degrees(2 * np.arctan(SIZE[k][1] / 2 / f)))
json.dump(out, open(__file__.replace("measure.py", "cams.json"), "w"), indent=0)
