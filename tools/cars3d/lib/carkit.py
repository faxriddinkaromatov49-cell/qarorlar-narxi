"""The shared workshop for both cars: parts in, a packed .glb out, and fast pictures to look at on the way.

    car = Car("saga")
    car.add("hood", "paint", V, F, mirror=True)          # metres, nose +Z, ground y = 0, triangles counter-clockwise from outside
    car.add("spokes", "rim", V, F, wheel=True)           # one wheel: axle along X, outer face +X, centre at the origin
    car.bake()                                           # ambient occlusion into COLOR_0
    car.write("raw.glb", extras={...}); pack("raw.glb", "../../3d/saga.glb")

    cam = solve_camera(points_on_the_car, points_in_the_photo, (w, h))   # which camera took this photo?
    picture(car, cam, "out.png", mode="clay" | "zebra" | "id", photo="photo.jpg")  # ray-cast preview, about a second

Needs numpy, scipy, pillow, trimesh, embreex. Packing needs gltfpack (npm), see pack().
"""
import json, os, struct, subprocess
import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

SEE_THROUGH = {"glass", "lamp-cover", "line"}
LINE = .01                             # half width of the strip that carries a line (see Car.line), metres
# plain colours for other viewers and for the preview; the site uses MATERIALS in js/stage/cars.js
COLOURS = {"paint": (.80, .81, .80), "gloss-black": (.03, .03, .035), "trim": (.05, .055, .065), "gap": (.01, .01, .012), "seam": (.01, .01, .012), "interior": (.06, .065, .08),
           "rubber": (.04, .04, .045), "rim": (.62, .64, .67), "disc": (.35, .36, .38), "chrome": (.80, .82, .85), "lamp-bowl": (.65, .70, .77),
           "lamp-dark": (.05, .06, .07), "lamp-led": (1, .95, .85), "amber": (.80, .38, .05), "tail-red": (.40, .02, .03), "tail-led": (1, .2, .17),
           "tail-clear": (.72, .74, .77), "plate": (.95, .95, .94), "glass": (.05, .08, .12), "lamp-cover": (.05, .06, .08),
           "lamp-lit": (.76, .79, .84), "tail-dark": (.23, .02, .03), "line": (.01, .01, .012)}


def corner_normals(V, F, angle=38.0):
    """Smooth normals, split where two faces meet at more than `angle` degrees. Returns V, N, F with split vertices."""
    V = np.asarray(V, float); F = np.asarray(F, int)
    key = np.round(V * 1e5).astype(np.int64)                                   # weld first: a seam in the input is not an edge
    _, first, weld = np.unique(key, axis=0, return_index=True, return_inverse=True); weld = weld.ravel()
    F = weld[F]; F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]; P = V[first]
    a, b, c = P[F[:, 0]], P[F[:, 1]], P[F[:, 2]]
    fn = np.cross(b - a, c - a); area = np.linalg.norm(fn, axis=1, keepdims=True); keep = area[:, 0] > 1e-14
    F, fn = F[keep], fn[keep] / area[keep]; m = len(F)
    def ang(p, q, r):
        u, v = q - p, r - p
        return np.arccos(np.clip((u * v).sum(1) / (np.linalg.norm(u, axis=1) * np.linalg.norm(v, axis=1) + 1e-20), -1, 1))
    A, B, C = P[F[:, 0]], P[F[:, 1]], P[F[:, 2]]
    w = np.stack([ang(A, B, C), ang(B, C, A), ang(C, A, B)], 1)
    # corners (face, k) that sit on the same vertex and are joined by a soft edge share a normal
    e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); face = np.tile(np.arange(m), 3); k0 = np.repeat([0, 1, 2], m); k1 = (k0 + 1) % 3
    lo, hi = e.min(1), e.max(1); order = np.lexsort((hi, lo)); lo, hi, face, k0, k1, e = lo[order], hi[order], face[order], k0[order], k1[order], e[order]
    same = np.nonzero((lo[1:] == lo[:-1]) & (hi[1:] == hi[:-1]))[0]
    soft = (fn[face[same]] * fn[face[same + 1]]).sum(1) > np.cos(np.radians(angle)); i, j = same[soft], same[soft] + 1
    def corner(idx, vertex): return face[idx] * 3 + np.where(e[idx, 0] == vertex, k0[idx], k1[idx])
    r = np.concatenate([corner(i, lo[i]), corner(i, hi[i])]); s = np.concatenate([corner(j, lo[i]), corner(j, hi[i])])
    n, lab = connected_components(coo_matrix((np.ones(len(r)), (r, s)), shape=(3 * m, 3 * m)), directed=False)
    N = np.zeros((n, 3)); np.add.at(N, lab, (fn[:, None, :] * w[:, :, None]).reshape(-1, 3)); N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-20
    out = np.zeros((n, 3)); out[lab] = P[F.ravel()]
    return out, N, lab.reshape(-1, 3)


def _scene(V, F):
    import trimesh
    from trimesh.ray.ray_pyembree import RayMeshIntersector
    return RayMeshIntersector(trimesh.Trimesh(V, F, process=False))


def _first_hit(scene, O, D, reach=None):
    """Distance to the first hit (inf when none) and its triangle (-1 when none)."""
    t = np.full(len(O), np.inf); tri = np.full(len(O), -1)
    for s in range(0, len(O), 400_000):
        o, d = O[s:s + 400_000], D[s:s + 400_000]
        ti, ri, loc = scene.intersects_id(o, d, multiple_hits=False, return_locations=True)
        if len(ri): t[s + ri] = np.linalg.norm(loc - o[ri], axis=1); tri[s + ri] = ti
    if reach is not None: tri[t > reach] = -1; t[t > reach] = np.inf
    return t, tri


class Car:
    def __init__(self, name): self.name, self.parts = name, []

    def add(self, name, material, V, F, N=None, mirror=False, wheel=False, angle=38.0, ao=None):
        """N: own normals (for example from a formula); otherwise they are made here and split at edges sharper than `angle`."""
        assert material in COLOURS, material
        V, F = np.asarray(V, float).reshape(-1, 3), np.asarray(F, int).reshape(-1, 3)
        if N is None: V, N, F = corner_normals(V, F, angle)
        else: N = np.asarray(N, float); N = N / (np.linalg.norm(N, axis=1, keepdims=True) + 1e-20)
        self.parts.append(dict(name=name, material=material, V=V, N=N, F=F, wheel=wheel, ao=ao))
        if mirror:
            s = np.array([-1, 1, 1]); self.parts.append(dict(name=name + "-r", material=material, V=V * s, N=N * s, F=F[:, ::-1], wheel=wheel, ao=ao))
        return self

    def line(self, P, N, rim=False, mirror=True, tol=.0011, far=.10):
        """A dark line along the points P of the body, N = the normals there: a shut line, or the rim of an opening. The file holds it as a strip LINE to both sides with the
        two sides told apart by COLOR_0; js/stage/cars.js draws it with an even width in pixels, so it never breaks into dots. Points that a straight step passes within tol are left out."""
        P, N = np.asarray(P, float), np.asarray(N, float); d = np.diff(P, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True) + 1e-12; turn = np.nonzero((d[:-1] * d[1:]).sum(1) < .85)[0]
        if len(turn):                                    # a corner: two lines that meet there
            for a, b in zip([0, *(turn + 1)], [*(turn + 1), len(P) - 1]): self.line(P[a:b + 1], N[a:b + 1], rim, mirror, tol, far)
            return self
        P = P.copy(); P[0] -= d[0] * .004 * (abs(P[0, 0]) > .001); P[-1] += d[-1] * .004 * (abs(P[-1, 0]) > .001); keep = [0]; n = len(P)      # a little past its ends, so that lines that meet touch; not over the middle of the car, where its mirror image goes on
        while keep[-1] < n - 1:
            a = b = keep[-1]
            while b + 1 < n:
                c = P[b + 1] - P[a]; l = np.linalg.norm(c); q = P[a + 1:b + 1] - P[a]
                if b > a and (l > far or np.linalg.norm(q - np.outer(q @ c / max(l, 1e-9) ** 2, c), axis=1).max() > tol): break
                b += 1
            keep.append(b)
        P, N = P[keep], N[keep]; t = np.gradient(P, axis=0)
        s = np.cross(N, t); s /= np.linalg.norm(s, axis=1, keepdims=True) + 1e-12; P = P + N * .0003; m = len(P); i = np.arange(m - 1); k = (.75, .25) if rim else (1., 0.)
        return self.add("line", "line", np.vstack([P + s * LINE, P - s * LINE]), np.concatenate([np.stack([i, m + i, i + 1], 1), np.stack([i + 1, m + i, m + i + 1], 1)]), np.vstack([N, N]), mirror=mirror, ao=np.repeat(k, m))

    def triangles(self): return sum(len(p["F"]) * (4 if p["wheel"] else 1) for p in self.parts)

    def soup(self, wheels=None, see_through=True):
        """All parts as one mesh in place: V, N, F, and per triangle the index of its part. wheels = the four centres."""
        Vs, Ns, Fs, I, o = [], [], [], [], 0
        for i, p in enumerate(self.parts):
            if not see_through and p["material"] in SEE_THROUGH: continue
            for c in ((wheels or []) if p["wheel"] else [None]):
                V, N, F = p["V"], p["N"], p["F"]
                if c is not None:
                    if c[0] < 0: V, N = V * [-1, 1, -1], N * [-1, 1, -1]         # half a turn, not a mirror: same as cars.js
                    V = V + np.asarray(c)
                Vs.append(V); Ns.append(N); Fs.append(F + o); I.append(np.full(len(F), i)); o += len(V)
        return np.concatenate(Vs), np.concatenate(Ns), np.concatenate(Fs), np.concatenate(I)

    def bake(self, rays=96, reach=0.55, floor=0.10, seed=1):
        """Ambient occlusion per vertex, cosine weighted, fading with distance. The ground counts as a surface."""
        rng = np.random.default_rng(seed); u, v = rng.random(rays), rng.random(rays); r, a = np.sqrt(u), 2 * np.pi * v
        local = np.stack([r * np.cos(a), r * np.sin(a), np.sqrt(1 - u)], 1)
        for group in (False, True):
            ps = [p for p in self.parts if p["wheel"] == group]; solid = [p for p in ps if p["material"] not in SEE_THROUGH]
            if not solid: continue
            Vs, Fs, o = [], [], 0
            for p in solid: Vs.append(p["V"]); Fs.append(p["F"]); o += len(p["V"])
            off = np.cumsum([0] + [len(x) for x in Vs[:-1]]); V = np.concatenate(Vs); F = np.concatenate([f + k for f, k in zip(Fs, off)])
            if not group: g = np.array([[-9, 0, -9], [-9, 0, 9], [9, 0, 9], [9, 0, -9]], float); F = np.concatenate([F, np.array([[0, 1, 2], [0, 2, 3]]) + len(V)]); V = np.concatenate([V, g])
            scene = _scene(V, F)
            for p in ps:
                if p["ao"] is not None: continue
                N = p["N"]; t = np.where(np.abs(N[:, [1]]) < .9, [[0, 1, 0]], [[1, 0, 0]]); x = np.cross(t, N); x /= np.linalg.norm(x, axis=1, keepdims=True) + 1e-20; y = np.cross(N, x)
                D = (x[:, None] * local[None, :, :1] + y[:, None] * local[None, :, 1:2] + N[:, None] * local[None, :, 2:]).reshape(-1, 3)
                O = np.repeat(p["V"] + N * 0.0015, rays, 0); d, _ = _first_hit(scene, O, D, reach)
                block = np.where(np.isfinite(d), 1 - np.clip(d / reach, 0, 1) ** 0.6, 0).reshape(-1, rays).mean(1)
                p["ao"] = np.clip(1 - block * 1.15, floor, 1)
        return self

    def write(self, path, extras):
        """Raw .glb: one mesh per material under the node `car` (body) and under the node `wheel`. extras go on `car`."""
        buf, views, accs, meshes, nodes, mats = bytearray(), [], [], [], [], []
        def acc(a, kind, target, comp):
            while len(buf) % 4: buf.append(0)
            views.append(dict(buffer=0, byteOffset=len(buf), byteLength=a.nbytes, target=target)); buf.extend(a.tobytes())
            d = dict(bufferView=len(views) - 1, componentType=comp, count=len(a) if kind != "SCALAR" else a.size, type=kind)
            if kind == "VEC3" and target == 34962: d["min"], d["max"] = a.min(0).tolist(), a.max(0).tolist()
            accs.append(d); return len(accs) - 1
        for group in ("car", "wheel"):
            kids = []
            for m in COLOURS:
                ps = [p for p in self.parts if p["material"] == m and p["wheel"] == (group == "wheel")]
                if not ps: continue
                off = np.cumsum([0] + [len(p["V"]) for p in ps[:-1]])
                V = np.concatenate([p["V"] for p in ps]).astype("<f4"); N = np.concatenate([p["N"] for p in ps]).astype("<f4")
                A = np.concatenate([p["ao"] if p["ao"] is not None else np.ones(len(p["V"])) for p in ps]).astype("<f4"); F = np.concatenate([p["F"] + k for p, k in zip(ps, off)]).astype("<u4")
                if m not in mats: mats.append(m)
                prim = dict(attributes=dict(POSITION=acc(V, "VEC3", 34962, 5126), NORMAL=acc(N, "VEC3", 34962, 5126), COLOR_0=acc(np.repeat(A[:, None], 3, 1), "VEC3", 34962, 5126)),
                            indices=acc(F.reshape(-1), "SCALAR", 34963, 5125), material=mats.index(m))
                meshes.append(dict(name=m + "-" + group, primitives=[prim])); nodes.append(dict(name=m + "-" + group, mesh=len(meshes) - 1))      # not "wheel-…": cars.js takes such names for wheel places
                kids.append(len(nodes) - 1)
            nodes.append(dict(name=group, children=kids, **({"extras": extras} if group == "car" else {})))
        tops = [i for i, n in enumerate(nodes) if n["name"] in ("car", "wheel")]
        doc = dict(asset=dict(version="2.0", generator="qarorlar-narxi tools/cars3d"), scene=0, scenes=[dict(name=self.name, nodes=tops)], nodes=nodes, meshes=meshes, accessors=accs, bufferViews=views,
                   materials=[dict(name=m, pbrMetallicRoughness=dict(baseColorFactor=[*COLOURS[m], .4 if m in SEE_THROUGH else 1], metallicFactor=.9 if m in ("chrome", "rim", "disc", "lamp-bowl") else 0, roughnessFactor=.35),
                                   **({"alphaMode": "BLEND"} if m in SEE_THROUGH else {})) for m in mats], buffers=[dict(byteLength=len(buf))])
        j = json.dumps(doc, separators=(",", ":")).encode(); j += b" " * (-len(j) % 4); buf.extend(b"\0" * (-len(buf) % 4))
        with open(path, "wb") as f: f.write(struct.pack("<III", 0x46546C67, 2, 28 + len(j) + len(buf)) + struct.pack("<II", len(j), 0x4E4F534A) + j + struct.pack("<II", len(buf), 0x004E4942) + bytes(buf))
        return self


def pack(raw, out, npm=os.environ.get("CARS3D_NPM", "/tmp/L/v")):
    """Compressed file for the site. npm = a folder where `npm i gltfpack` was run."""
    r = subprocess.run([npm + "/node_modules/.bin/gltfpack", "-i", raw, "-o", out, "-cc", "-kn", "-km", "-ke", "-vp", "14", "-vn", "10", "-vc", "8"], capture_output=True, text=True)
    if r.returncode: raise RuntimeError(r.stdout + r.stderr)
    return os.path.getsize(out)


# ───────────────────────── pictures ─────────────────────────
def look(eye, target, fov, size):
    """A camera from an eye point, a target and a vertical field of view in degrees."""
    eye, target = np.asarray(eye, float), np.asarray(target, float); z = eye - target; z /= np.linalg.norm(z); x = np.cross([0, 1, 0], z); x /= np.linalg.norm(x)
    return dict(eye=eye, R=np.stack([x, np.cross(z, x), z]), f=size[1] / 2 / np.tan(np.radians(fov) / 2), size=tuple(size))


def project(cam, P):
    q = (np.asarray(P, float) - cam["eye"]) @ cam["R"].T; w, h = cam["size"]
    return np.stack([w / 2 - cam["f"] * q[:, 0] / q[:, 2], h / 2 + cam["f"] * q[:, 1] / q[:, 2]], 1)


def solve_camera(P3, P2, size, fov_guess=(20, 35, 50), weights=None):
    """The camera of a photo from 6 or more matching points (metres on the car; pixels in the photo, y down).
    Good points: the four wheel centres, tyre contact points, lamp corners, mirror tips, roof aerial, plate corners. cam["error"] = mean distance in pixels.
    look.html takes the same camera: look.cam(cam.eye, cam.target, cam.fov)."""
    from scipy.optimize import least_squares
    from scipy.spatial.transform import Rotation
    P3, P2 = np.asarray(P3, float), np.asarray(P2, float); w = np.ones(len(P3)) if weights is None else np.asarray(weights, float); mid = P3.mean(0); best = None
    def cam_of(p): return dict(eye=p[:3], R=Rotation.from_rotvec(p[3:6]).as_matrix(), f=np.exp(p[6]), size=tuple(size))
    def res(p):
        c = cam_of(p); q = (P3 - c["eye"]) @ c["R"].T; bad = np.maximum(0, q[:, 2] + 0.2)
        q[:, 2] = np.minimum(q[:, 2], -0.2); uv = np.stack([size[0] / 2 - c["f"] * q[:, 0] / q[:, 2], size[1] / 2 + c["f"] * q[:, 1] / q[:, 2]], 1)
        return np.concatenate([((uv - P2) * w[:, None]).ravel(), bad * 1e3])
    for fov in fov_guess:
        for az in np.arange(0, 360, 30):
            for el in (4, 18):
                d = 7.0 * 30 / fov; e = mid + d * np.array([np.sin(np.radians(az)) * np.cos(np.radians(el)), np.sin(np.radians(el)), np.cos(np.radians(az)) * np.cos(np.radians(el))]); c = look(e, mid, fov, size)
                p0 = np.concatenate([e, Rotation.from_matrix(c["R"]).as_rotvec(), [np.log(c["f"])]])
                if best is not None and np.sqrt((res(p0) ** 2).mean()) > 60 * np.sqrt(2 * best.cost / len(P3)) + 900: continue
                r = least_squares(res, p0, method="trf", loss="soft_l1", f_scale=6, max_nfev=80)
                if best is None or r.cost < best.cost: best = r
    c = cam_of(best.x); c["error"] = float(np.linalg.norm(project(c, P3) - P2, axis=1).mean()); c["fov"] = float(np.degrees(2 * np.arctan(size[1] / 2 / c["f"]))); c["target"] = c["eye"] - c["R"][2] * np.linalg.norm(c["eye"] - mid)
    return c


def picture(car, cam, out, mode="clay", photo=None, wheels=None, tint=None):
    """Ray-cast preview. clay = grey with soft light · id = material colours · zebra = stripes that must run smoothly over a good surface.
    photo = lay the outline and the part borders over that photo (same size as cam) instead of a plain background."""
    from PIL import Image
    w, h = cam["size"]; V, N, F, I = car.soup(wheels); scene = _scene(V, F)
    x, y = np.meshgrid(np.arange(w) + .5, np.arange(h) + .5); D = np.stack([(x - w / 2) / cam["f"], (h / 2 - y) / cam["f"], -np.ones_like(x)], -1).reshape(-1, 3) @ cam["R"]; D /= np.linalg.norm(D, axis=1, keepdims=True)
    t, tri = _first_hit(scene, np.repeat(cam["eye"][None], len(D), 0), D); hit = tri >= 0; f = F[tri[hit]]; p = cam["eye"] + D[hit] * t[hit][:, None]
    a, b, c = V[f[:, 0]], V[f[:, 1]], V[f[:, 2]]; v0, v1, v2 = b - a, c - a, p - a; d00, d01, d11, d20, d21 = [(m * n).sum(1) for m, n in ((v0, v0), (v0, v1), (v1, v1), (v2, v0), (v2, v1))]
    k = d00 * d11 - d01 * d01 + 1e-20; s, q = (d11 * d20 - d01 * d21) / k, (d00 * d21 - d01 * d20) / k; n = N[f[:, 0]] * (1 - s - q)[:, None] + N[f[:, 1]] * s[:, None] + N[f[:, 2]] * q[:, None]; n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-20
    part = np.full(w * h, -1); part[hit] = I[tri[hit]]; r = D[hit] - 2 * (D[hit] * n).sum(1)[:, None] * n
    base = np.array([COLOURS[q["material"]] for q in car.parts])[part[hit]]
    if tint is not None: base = np.where((np.array([q["material"] for q in car.parts])[part[hit]] == "paint")[:, None], np.asarray(tint, float), base)
    if mode == "zebra": col = np.where((np.floor(np.degrees(np.arctan2(r[:, 1], np.abs(r[:, 0]) + 1e-9)) / 7) % 2 == 0)[:, None], .92, .10) * np.ones(3); back = (n * D[hit]).sum(1) > 0; col[back] = [1, 0, 1]
    else:
        light = .30 + .45 * np.clip(n[:, 1] * .5 + .5, 0, 1) + .40 * np.clip(n @ (np.array([.45, .75, .5]) / .99), 0, 1); shine = np.clip(r[:, 1], 0, 1) ** 6 * .25
        col = (base if mode == "id" else np.full((hit.sum(), 3), .62)) * light[:, None] + shine[:, None]; col = np.clip(col, 0, 1) ** (1 / 1.6)
    img = np.full((w * h, 3), .93); img[hit] = col; img = img.reshape(h, w, 3); pm = part.reshape(h, w)
    if photo is not None:
        ph = np.asarray(Image.open(photo).convert("RGB").resize((w, h))) / 255.; e = np.zeros((h, w), bool); e[:, 1:] |= pm[:, 1:] != pm[:, :-1]; e[1:] |= pm[1:] != pm[:-1]
        o = np.zeros((h, w), bool); s_ = pm >= 0; o[:, 1:] |= s_[:, 1:] != s_[:, :-1]; o[1:] |= s_[1:] != s_[:-1]; o |= np.roll(o, 1, 0) | np.roll(o, 1, 1); img = ph.copy(); img[e] = [0, 1, 1]; img[o] = [1, .9, 0]
    Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8)).save(out); return part.reshape(h, w)
