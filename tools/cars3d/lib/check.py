"""Checks one finished car file against tools/cars3d/SPEC.md: python check.py ../../3d/saga.glb
Prints PASS or FAIL per line; exit code 1 when something fails. Also usable from code: load("file.glb") gives a carkit.Car back."""
import json, os, re, struct, subprocess, sys, tempfile
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import carkit

SPEC = {  # length, width without mirrors, height without aerial (mm); wheelbase, track front, track rear, tyre radius (mm)
    "cobalt": dict(size=(4479, 1735, 1514), base=2620, track=(1504, 1509), tyre=317),
    "saga": dict(size=(4335, 1690, 1515), base=2465, track=(1462, 1461), tyre=292)}
TRIS, BYTES = (24000, 32000), 260 * 1024


def read(path):
    """Plain .glb to (list of dict(node, material, V, N, F, ao, wheel), extras of `car`)."""
    b = open(path, "rb").read(); n = struct.unpack("<I", b[12:16])[0]; g = json.loads(b[20:20 + n]); B = b[28 + n:]
    size = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}; typ = {5120: "i1", 5121: "u1", 5122: "<i2", 5123: "<u2", 5125: "<u4", 5126: "<f4"}
    def acc(i):
        a = g["accessors"][i]; v = g["bufferViews"][a["bufferView"]]; k, dt = size[a["type"]], np.dtype(typ[a["componentType"]]); o = v.get("byteOffset", 0) + a.get("byteOffset", 0); st = v.get("byteStride") or k * dt.itemsize
        x = np.stack([np.ndarray((a["count"],), dt, B, o + j * dt.itemsize, (st,)) for j in range(k)], 1); x = x.astype(float)
        if a.get("normalized"): x /= np.iinfo(dt).max
        return x
    def local(d):
        if "matrix" in d: return np.array(d["matrix"], float).reshape(4, 4).T
        T = np.eye(4); q = d.get("rotation", [0, 0, 0, 1]); x, y, z, w = q; R = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
        T[:3, :3] = R * np.array(d.get("scale", [1, 1, 1])); T[:3, 3] = d.get("translation", [0, 0, 0]); return T
    parts, extras = [], {}
    def walk(i, M, wheel):
        d = g["nodes"][i]; T = M @ local(d); wheel = wheel or bool(re.match(r"wheel($|-)", d.get("name", "")))
        if d.get("name") == "car" and "extras" in d: extras.update(d["extras"])
        if "mesh" in d:
            for p in g["meshes"][d["mesh"]]["primitives"]:
                at = p["attributes"]; V = acc(at["POSITION"]) @ T[:3, :3].T + T[:3, 3]; N = acc(at["NORMAL"]) @ np.linalg.inv(T[:3, :3]); N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-20
                parts.append(dict(name=d.get("name", "?"), material=g["materials"][p["material"]].get("name", "?"), V=V, N=N, F=acc(p["indices"]).astype(int).reshape(-1, 3), ao=acc(at["COLOR_0"])[:, 0] if "COLOR_0" in at else None, wheel=wheel))
        for c in d.get("children", []): walk(c, T, wheel)
    for i in g["scenes"][g.get("scene", 0)]["nodes"]: walk(i, np.eye(4), False)
    return parts, extras


def unpack(path):
    out = tempfile.mktemp(suffix=".glb"); r = subprocess.run(["node", HERE + "/unpack.mjs", path, out], capture_output=True, text=True)
    if r.returncode: raise RuntimeError(r.stderr[-800:])
    return out, json.loads(r.stdout.strip().splitlines()[-1])


def load(path):
    plain, _ = unpack(path); parts, extras = read(plain); os.unlink(plain)
    car = carkit.Car(os.path.basename(path).split(".")[0]); car.parts = [dict(p, material=p["material"] if p["material"] in carkit.COLOURS else "trim") for p in parts]; car.extras = extras
    return car


def main(path):
    name = os.path.basename(path).split(".")[0]; want = SPEC[name]; bad = 0
    def line(ok, what, detail): nonlocal bad; bad += not ok; print(("PASS " if ok else "FAIL ") + what + ": " + detail)
    plain, rep = unpack(path); parts, ex = read(plain); os.unlink(plain)
    body, wheel = [p for p in parts if not p["wheel"]], [p for p in parts if p["wheel"]]
    line(rep["errors"] == 0, "valid glTF", f"{rep['errors']} errors {rep['messages'] or ''}")
    b = os.path.getsize(path); line(b <= BYTES, "file size", f"{b / 1024:.0f} KB (at most {BYTES // 1024})")
    t = sum(len(p["F"]) for p in body) + 4 * sum(len(p["F"]) for p in wheel); line(TRIS[0] <= t <= TRIS[1], "triangles", f"{t} with four wheels ({TRIS[0]} to {TRIS[1]})")
    known = set(re.findall(r'^\s{2}"?([a-z][a-z-]*)"?:\s*\{ color', open(HERE + "/../../../js/stage/cars.js").read(), re.M)); names = {p["material"] for p in parts}
    line(names <= known, "material names", ", ".join(sorted(names)) + (" · unknown: " + ", ".join(names - known) if names - known else ""))
    ao = [p["ao"] for p in parts if p["material"] == "paint" and p["ao"] is not None]      # gltfpack drops a colour that is white everywhere
    line(bool(ao) and min(a.min() for a in ao) < .75, "COLOR_0 (baked shade)", f"darkest paint {min(a.min() for a in ao):.2f}" if ao else "missing on the paint")
    W = ex.get("wheels"); line(bool(W and ex.get("lampHead") and ex.get("lampTail") and ex.get("wheelRadius")), "extras", ", ".join(ex) or "none")
    skin = np.concatenate([p["V"] for p in body if p["material"] in ("paint", "chrome", "trim", "lamp-cover", "tail-red", "plate", "gloss-black")]); lo, hi = skin.min(0), skin.max(0)
    paint = np.concatenate([p["V"] for p in body if p["material"] == "paint"]); wide = 2000 * np.abs(paint[paint[:, 1] < .85, 0]).max();                 # below the window line: body-colour mirrors do not count
    high = 1000 * paint[:, 1].max(); long = 1000 * (hi[2] - lo[2])
    for k, got, w, tol in (("length", long, want["size"][0], 5), ("width (paint)", wide, want["size"][1], 8), ("height (paint)", high, want["size"][2], 12)): line(abs(got - w) <= tol, k, f"{got:.0f} mm, wanted {w}")
    line(abs(hi[2] + lo[2]) < .01, "origin", f"middle of the length at z = {(hi[2] + lo[2]) * 500:.1f} mm")
    if W:
        W = np.array(W, float); f, r = W[W[:, 2] > 0], W[W[:, 2] < 0]; r0 = max(np.hypot(p["V"][:, 1], p["V"][:, 2]).max() for p in wheel)
        line(abs((f[:, 2].mean() - r[:, 2].mean()) * 1000 - want["base"]) <= 3, "wheelbase", f"{(f[:, 2].mean() - r[:, 2].mean()) * 1000:.0f} mm, wanted {want['base']}")
        line(all(abs(np.ptp(q[:, 0]) * 1000 - k) <= 6 for q, k in ((f, want["track"][0]), (r, want["track"][1]))), "track", f"{np.ptp(f[:, 0]) * 1000:.0f} / {np.ptp(r[:, 0]) * 1000:.0f} mm, wanted {want['track']}")
        line(abs(r0 * 1000 - want["tyre"]) <= 4 and np.abs(W[:, 1] - r0).max() < .003, "tyres on the ground", f"radius {r0 * 1000:.0f} mm, lowest point {(W[:, 1] - r0).min() * 1000:.1f} mm")
    # left and right: every painted, chrome or glass point needs a partner on the other side
    from scipy.spatial import cKDTree
    miss = {}
    for m in ("paint", "glass", "chrome", "lamp-cover", "tail-red"):
        q = [p["V"] for p in body if p["material"] == m]
        if q: q = np.concatenate(q); d, _ = cKDTree(q).query(q * [-1, 1, 1]); miss[m] = (d > .004).mean()
    line(all(v <= .04 for v in miss.values()), "left = right", ", ".join(f"{k} {100 * v:.1f}% without a partner" for k, v in miss.items()))
    # seen from outside, no opaque surface may show its back, and no ray may cross the car through the body
    car = carkit.Car(name); car.parts = parts; V, N, F, I = car.soup(W.tolist() if W is not None else None, see_through=False); scene = carkit._scene(V, F); fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); worst, total, back = [], 0, 0
    for az in range(0, 360, 20):
        for el in (2, 14, 35, 70):
            e = np.radians(el); a = np.radians(az); c = carkit.look(np.array([np.sin(a) * np.cos(e), np.sin(e), np.cos(a) * np.cos(e)]) * 9 + [0, .6, 0], [0, .6, 0], 36, (360, 240)); x, y = np.meshgrid(np.arange(360) + .5, np.arange(240) + .5)
            D = np.stack([(x - 180) / c["f"], (120 - y) / c["f"], -np.ones_like(x)], -1).reshape(-1, 3) @ c["R"]; D /= np.linalg.norm(D, axis=1, keepdims=True); _, tri = carkit._first_hit(scene, np.repeat(c["eye"][None], len(D), 0), D); h = tri >= 0
            bk = (fn[tri[h]] * D[h]).sum(1) > 0; total += h.sum(); back += bk.sum()
            if bk.sum() > 12: u, k = np.unique(I[tri[h]][bk], return_counts=True); worst.append((int(bk.sum()), az, el, parts[u[k.argmax()]]["name"]))
    line(back / total < .0015, "no holes", f"{100 * back / total:.3f}% of the visible pixels show the back of a surface" + ("; worst: " + "; ".join(f"{n} px at az {a} el {e} ({p})" for n, a, e, p in sorted(worst, reverse=True)[:4]) if worst else ""))
    print("ALL PASS" if not bad else f"{bad} FAILED"); return 1 if bad else 0


if __name__ == "__main__": sys.exit(main(sys.argv[1]))
