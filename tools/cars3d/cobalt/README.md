# Chevrolet Cobalt (second generation): generator

One command, from any folder, about 10 seconds:

    python tools/cars3d/cobalt/build.py

It writes `3d/cobalt.glb` (31 954 triangles with four wheels, 244 KB, meshopt). `build.py OUT.glb --quick` writes somewhere else and skips the baked shade.
Needs Python 3 with numpy, scipy, shapely 2.1 or newer, numba, trimesh, embreex and Pillow, and a folder with `npm i gltfpack` in it, named by the variable `CARS3D_NPM` (default `/tmp/L/v`).
The photos are not needed: what was read from them is stored in `cams.json` and `lines.py`.

Check and look:

    python tools/cars3d/lib/check.py 3d/cobalt.glb
    python3 -m http.server 8302 &
    node tools/cars3d/look.cjs http://127.0.0.1:8302 cobalt OUTDIR/pic front34,rear34,side,lamp 1200x760
    python tools/cars3d/cobalt/photo.py 3d/cobalt.glb OUTDIR      (needs the two reference photos: outline over photo, distance in % of the length)

Where to change what:

| File | Holds |
|---|---|
| `surface.py` | the body as one smooth function F(x, y, z) and **all numbers of its shape**: curves on the centre line, widths, folds, arch lips |
| `lines.py` | shut lines, windows, lamps, grille, arches, fuel flap: points in metres or photo pixels laid on the body |
| `parts.py` | glass, wheels, grille, lamps, mirrors, handles, plates, wipers, cabin |
| `panels.py` | a region of the body becomes a trimmed panel with a rolled edge; under a shut line the painted skin runs on and meets its neighbour |
| `reduce.py` | reduction with a hard limit on distance and on the direction of the metal, tighter where the metal is flat |
| `measure.py` | solves the two photo cameras from paired points (left and right side of the car), writes `cams.json` |
| `photo.py` | pixel to point on the body and back, outline overlay |

Tricks in `parts.py` and `build.py` that look like mistakes but are not:

* `COLOR_0` is not only baked shade: `lit()` writes into it how much of the bulb's light a facet of a lamp gets. The site multiplies ambient light, reflections and glow with it, direct light not.
* `clear_cover()`: the normals of the clear lamp covers look into the lamp. Otherwise the site's near-white cover material turns milky in direct light. A tool that marks reversed normals shows the lamps in its warning colour.
* `pane(..., dead=True)`: window rubber and the pillar between the side windows have normals that look down and no light at all, so they stay black from every side.
* `ribs()` and `rings()` cut a flat lamp field into regular flutes and stepped rings, `optic()` sinks it into the lamp. Do not let `reduce()` near them: random triangles look like crumpled foil.
* `ROWS`, `LEDGE`, `rows_of` (`build.py`): rows of points along a fold. The reduction merges points only along their row, so a fold stays one clean line. Used for the upper fold of the boot lid and the ledge of the rear bumper.
* The hidden faces of the cabin (`slab`, seats) are bowed or turned and stay clear of the doors. A flat hidden face that a camera sees exactly edge-on shines through the paint as a dotted line. `lining(bulge=)` is there for the same reason.

Door handles: place and tilt in `HANDLES`, outline in `grip()` (`lines.py`), body in `handle()` (`parts.py`), seam in `GRIP_HOLES` (`build.py`).
Rear flank and bumper corner: the last rows of `SECTION` (`surface.py`), ledge in `relief_tail`.

Rules of thumb: metres, nose towards +Z, left side of the car +X, only the left half is described; the fuel flap is the one part that sits on the right side only.
Edges: `GAP`, `LIP`, `Edges.KIND` in `build.py`. Shut lines are not cut: `line()` in `build.py` lays a strip over the closed skin and the site draws it at least 1.5 pixels wide (SPEC, section 3). Triangles: `TOL, ANG, EDG, FLAT, FOLD` in `build.py`.
