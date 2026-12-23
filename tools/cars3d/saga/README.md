# Proton Saga (P2-13A, MC2 facelift, 1.3 Standard)

Builds `3d/saga.glb`. One command from the root of the repo, about half a minute:

    python tools/cars3d/saga/build.py

`--fast` bakes the shade with fewer rays, for looking at a change. `--dump FILE` also saves the parts for `carkit.picture`.
Then check and look:

    python tools/cars3d/lib/check.py 3d/saga.glb
    python tools/cars3d/saga/outline.py FOLDER_WITH_THE_PHOTOS          # distance to the outline in the photos, in mm
    python3 -m http.server 8301   and   node tools/cars3d/look.cjs http://localhost:8301 saga /tmp/saga

## Where the numbers are

| file | what is in it |
|---|---|
| `shape.py` | the outer surface as one smooth function: nose, tail, bonnet, roof, belt, creases, arches, all as control points in metres |
| `curves.py` | outlines of lamps, grille, doors, windows, read from the photos and shot onto that surface, in millimetres; `tl...` are the lines inside the tail lamp |
| `cameras.json` | the cameras of the four photos, solved together with 45 feature points of the body (mean error 1.8 to 2.8 px) |
| `build.py` | which panel is cut from which outline, how deep, in which material; bars, lamps, wheels, inside |
| `mesh.py` | charts, panels, rolled edges, bars along a line |
| `tight.py` | mesh reduction for the paint: limits on the normal and on how far a reflection may move, then the normals are fitted to every point a triangle replaced |
| `reduce.mjs` | meshoptimizer for everything that is not paint |

Axes: nose +Z, ground y = 0, x > 0 is the car's left. Everything is modelled on the left and mirrored, except the fuel flap
(right side only) and the steering wheel (right-hand drive).

To change the silhouette edit the control points in `shape.py`; the panels follow by themselves.

## Shut lines

They are not cut into the metal: `line()` in `build.py` lays a strip over the closed skin (`gapside`, `gaproof`, `gaprear`, `SINK` under the panels) and the site
draws it at least 1.5 pixels wide (SPEC, section 3). Real gaps with a dark floor (`seam`) are left only round the lamps and the windows.

## Light and shade in the lamps

`LIT` in `build.py` names for every part of a lamp how much light each place gives off. The page multiplies the glow of a material with `COLOR_0`,
so the number goes in there instead of the baked shade: near the bulb and along the light guide it is high, toward the edges it falls off.
The part keeps its own vertices (`keep=True`) where the light changes inside it, because the reducer only looks at the shape.
The window frame and the pillar (`frame...`) have normals that point straight down: with their real normals they mirror the low sun toward the camera and look brown.

## Tools

Python 3.13 with numpy 2.5, scipy 1.18, shapely 2.2, trimesh 5.2, embreex 4.4, scikit-image 0.26, numba 0.68, pillow 13.
Node 22 with meshoptimizer 1.3.0, gltfpack 1.3.0, gltf-validator 2.0 in the folder named by `CARS3D_NPM` (default `/tmp/L/v`).
No downloads, no random numbers: the same input gives the same file.

## Photos

Five pictures from Wikimedia Commons, only used for measuring, none is in the file: the names are in `cameras.json`.
The real roof is about 1.48 to 1.49 m high in the photos; the model has 1.50 m, because the specification asks for 1515 ± 12 mm.
