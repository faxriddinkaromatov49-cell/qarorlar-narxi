"""Photo helpers: rays from a pixel of photo T (front three-quarter) or W (rear, from above) onto the body, and overlays with the outline distance.
python photo.py ../../../3d/cobalt.glb OUTDIR     lays the finished file over both photos (photos are looked at only, they are not in the repo)"""
import json, os, sys, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, HERE + "/../lib"]
import carkit
PHOTO = dict(T="/tmp/ref/cobalt/Chevrolet_Cobalt._Chilonzor-5_avenue,_Tashkent,_Uzbekistan.jpg", W="/tmp/ref/cobalt/Cobalt_avtomobili.jpg")
CAM = json.load(open(HERE + "/cams.json"))


def rays(ph, px):
    q = CAM[ph]; px = np.asarray(px, float).reshape(-1, 2); w, h = q["size"][0] + 2 * q["shift"][0], q["size"][1] + 2 * q["shift"][1]
    D = np.stack([(px[:, 0] - w / 2) / q["f"], (h / 2 - px[:, 1]) / q["f"], -np.ones(len(px))], 1) @ np.array(q["R"]); return np.array(q["eye"]), D / np.linalg.norm(D, axis=1, keepdims=True)


def on_plane(ph, px, axis, value):
    e, D = rays(ph, px); t = (value - e[axis]) / D[:, axis]; return e + D * t[:, None]


def on_body(ph, px):
    """Pixels to points on the uncut body, returned on the left side (x >= 0)."""
    import surface as S
    e, D = rays(ph, px); dist = np.linalg.norm(e - [0, .7, 0]); P = S.cast(np.repeat(e[None], len(D), 0), D, dist - 3.2, dist + 3.0, 240); P[:, 0] = np.abs(P[:, 0]); return P


def pixel(ph, P):
    q = CAM[ph]; c = (np.asarray(P, float) - q["eye"]) @ np.array(q["R"]).T; w, h = q["size"][0] + 2 * q["shift"][0], q["size"][1] + 2 * q["shift"][1]
    return np.stack([w / 2 - q["f"] * c[:, 0] / c[:, 2], h / 2 + q["f"] * c[:, 1] / c[:, 2]], 1)


# outline of the car in the photos (pixels), read by hand: body with wheels, without mirrors, aerial and plate
OUTLINE = dict(T=[(93, 516), (86, 491), (81, 476), (81, 453), (81, 431), (81, 409), (82, 387), (84, 368), (92, 362), (107, 346), (129, 337), (133, 333), (160, 304), (190, 278), (222, 256), (262, 242), (320, 235), (400, 231), (480, 230), (560, 231), (640, 236), (700, 245), (747, 259), (800, 291), (860, 332), (915, 372), (957, 401),
                  (1010, 414), (1060, 431), (1100, 451), (1125, 473), (1146, 500), (1160, 540), (1169, 572), (1181, 600), (1183, 640), (1178, 690), (1168, 722)],
               W=[(136, 640), (135, 620), (143, 588), (160, 548), (200, 507), (260, 470), (330, 440), (380, 432), (432, 427), (480, 401), (520, 380), (560, 368), (620, 366), (700, 373), (760, 384), (812, 398), (870, 425), (932, 455), (985, 466),
                  (1010, 480), (1030, 525), (1045, 560), (1050, 600), (1043, 640), (1020, 675), (980, 710), (935, 742), (885, 768)])


def overlay(car, ph, out, wheels=None):
    from PIL import Image
    q = CAM[ph]; w, h = q["size"]; sx, sy = [int(round(v)) for v in q["shift"]]; im = Image.open(PHOTO[ph]).convert("RGB"); W, Hh = w + 2 * sx, h + 2 * sy; pad = Image.new("RGB", (W, Hh)); pad.paste(im, (0, 0)); pad.save(out + ".pad.png")
    cam = dict(eye=np.array(q["eye"]), R=np.array(q["R"]), f=q["f"], size=(W, Hh)); part = carkit.picture(car, cam, out, photo=out + ".pad.png", wheels=wheels); os.unlink(out + ".pad.png"); Image.open(out).crop((0, 0, w, h)).save(out)
    m = part >= 0; e = m & ~(np.roll(m, 1, 0) & np.roll(m, -1, 0) & np.roll(m, 1, 1) & np.roll(m, -1, 1)); y, x = np.nonzero(e)
    from scipy.spatial import cKDTree
    o = np.array(OUTLINE[ph], float); o = np.concatenate([np.linspace(a, b, 12, endpoint=False) for a, b in zip(o[:-1], o[1:])]); d = cKDTree(np.stack([x, y], 1)).query(o)[0]
    ends = pixel(ph, [[-.8 if ph == "T" else .8, .5, 2.2], [-.8 if ph == "T" else .8, .5, -2.2]]); scale = np.linalg.norm(np.array(q["eye"]) - [0, .7, 0]) / q["f"]
    print(f"{ph}: outline mean {d.mean():.1f} px, worst {d.max():.1f} px at {o[d.argmax()].round()}; about {100 * d.mean() * scale / 4.479:.2f} % of the car's length"); return d, o


if __name__ == "__main__":
    import check
    car = check.load(sys.argv[1]); car.parts = [p for p in car.parts if p["material"] != "x"]; wh = car.extras["wheels"]
    for ph in "TW": overlay(car, ph, f"{sys.argv[2]}/photo_{ph}.png", wh)
