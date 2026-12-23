"""How far is the outline of the finished file from the outline of the real car in the photos?
    python outline.py PHOTO_FOLDER [front34,rear34,side] [band in pixels, default 34] [folder for overlay pictures]
The cameras of the photos (cameras.json) were solved together with 45 feature points of the body. The outline in the photo is found by a
watershed on the colour gradient inside a band around the model's outline, so no hand-drawn line is involved; shadows under the tyres and
other cars behind the roof can pull it away, look at the overlay (cyan = photo, yellow = model)."""
import json, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation
from skimage import color, filters, measure, segmentation
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, HERE + "/../lib"]
import carkit, check

folder, views, band = sys.argv[1], (sys.argv[2] if len(sys.argv) > 2 else "front34,rear34,side").split(","), float(sys.argv[3]) if len(sys.argv) > 3 else 34
car = check.load(HERE + "/../../../3d/saga.glb")
for p in car.parts:
    if p["material"] == "trim" and not p["wheel"]: p["F"] = p["F"][p["V"][p["F"]][:, :, 1].max(1) < 1.51]                      # without the aerial
V, N, F, I = car.soup(car.extras["wheels"]); scene = carkit._scene(V, F)
for k in views:
    c = json.load(open(HERE + "/cameras.json"))[k]; im = np.asarray(Image.open(os.path.join(folder, c["photo"])).convert("RGB")) / 255.; h, w = im.shape[:2]; R = Rotation.from_rotvec(c["turn"]).as_matrix()
    x, y = np.meshgrid(np.arange(w) + .5, np.arange(h) + .5); D = np.stack([(x - w / 2 - c["centre"][0]) / c["f"], (h / 2 + c["centre"][1] - y) / c["f"], -np.ones_like(x)], -1).reshape(-1, 3) @ R; D /= np.linalg.norm(D, axis=1, keepdims=True)
    t, tri = carkit._first_hit(scene, np.repeat(np.array(c["eye"], float)[None], len(D), 0), D); model = nd.binary_fill_holes((tri >= 0).reshape(h, w)); depth = nd.maximum_filter(np.where(tri >= 0, t, 0).reshape(h, w), 5)
    lab = color.rgb2lab(im); g = sum(filters.sobel(nd.gaussian_filter(lab[..., i], 1.)) ** 2 for i in range(3)) ** .5; mark = np.zeros((h, w), int); mark[nd.distance_transform_edt(model) > band] = 1; mark[nd.distance_transform_edt(~model) > band] = 2
    seg = nd.binary_opening(segmentation.watershed(g, mark) == 1, iterations=2); real, ours = [max(measure.find_contours(m.astype(float), .5), key=len) for m in (seg, model)]
    d, j = cKDTree(ours).query(real); q = np.clip(ours[j].round().astype(int), 0, [h - 1, w - 1]); mm = d * depth[q[:, 0], q[:, 1]] / c["f"] * 1000
    print(f"{k}: mean {d.mean():.1f} px = {mm.mean():.0f} mm = {mm.mean() / 43.35:.2f} % of the length, median {np.median(mm):.0f} mm, 90 % of the outline under {np.percentile(mm, 90):.0f} mm ({c['photo']}, band {band:.0f} px)")
    if len(sys.argv) > 4:
        o = im.copy()
        for line, col in ((ours, (1, .85, 0)), (real, (0, 1, 1))):
            for a, b in line.round().astype(int): o[max(a - 1, 0):a + 1, max(b - 1, 0):b + 1] = col
        Image.fromarray((o * 255).astype(np.uint8)).save(os.path.join(sys.argv[4], f"outline_{k}.jpg"), quality=90)
