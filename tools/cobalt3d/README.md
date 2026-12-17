# cobalt3d

Generates a low-poly Chevrolet Cobalt sedan (second generation, sold in Uzbekistan from 2013) as one GLB file.
No logo or badge. Everything is computed from the numbers in `src/shape.rs`.

## Run

```sh
cargo run --release                        # writes out/cobalt.glb
cargo run --release -- --paint "#6e1f2a"   # another paint colour
cargo run --release -- --metres            # real metres instead of the viewer's scale
cargo run --release -- --out other.glb
```

If `cargo` is not found, run `. "$HOME/.cargo/env"` first.
The program stops with an error if the body has a hole or the file is over budget (15,000 triangles, 300 KB).

## Where the numbers are

All in `src/shape.rs`, in metres (+Z nose, +Y up, ground at y = 0):

| What | Name |
| --- | --- |
| Overall size, wheelbase, wheels, arches | constants at the top |
| Side silhouette | `PROFILE` |
| 15 cross-sections along the length | `SECTIONS` |
| Curve of nose, windscreen and tail seen from above | `BOW`, `CROWN` |
| Windows, lamps, grille, shut lines | `regions()` |
| Colours | `MATERIALS` (the `paint` line is the body colour) |

Mirrors, handles, plates, aerial and wheels are in `src/parts.rs`.

## Output

- Nodes: `cobalt` > `body`, `trim`, `glass`, `grille`, `headlights`, `taillights`, `mirrors`, `plates`,
  `wheel-front-left`, `wheel-front-right`, `wheel-back-left`, `wheel-back-right` (each with a `tire-…` and a `rim-…`).
- The geometry is in metres. The `cobalt` node is scaled so the car is 2.55 units long, like `3d/sedan.glb`.
- Wheel nodes sit on their axles, so `car3d.js` can keep turning them with `rotation.x`.
- The site uses a copy: after a rebuild, run `cp out/cobalt.glb ../../3d/cobalt.glb`. `car3d.js` sets the colour of the
  material named `paint` itself (`PAINT.cobalt`), so change the colour there too.

## Pictures and checks

```sh
cd render && npm install
npm run render   # side, front three-quarter, rear three-quarter, top -> out/*.png
npm run check    # glTF validator, symmetry, ground contact, face direction
```

The scripts use the Chromium that Playwright keeps in its cache; set `CHROME=/path/to/chrome` to use another.

Dimensions: 4479 x 1735 x 1514 mm, wheelbase 2620 mm, track 1504 / 1509 mm (auto.ru catalogue, Cobalt II 1.5 MT).
