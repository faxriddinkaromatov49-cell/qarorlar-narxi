# The two cars: one shared specification

Both cars stand side by side on the first screen of the site. A visitor must feel that one workshop made both.
So the budget, the list of parts, the depth of detail, the material names and the checks below are the same for both.
The look of every material (paint, glass, lamps, metal) lives in one place, `MATERIALS` in `js/stage/cars.js`,
and is applied to both files when they load: the files carry shape, not looks.

## 1. Which cars

| | Chevrolet Cobalt (second generation, sold in Uzbekistan) | Proton Saga (third generation, code P2-13A, MC2 facelift) |
|---|---|---|
| why this one | the car in the site's Uzbek price | the site's Malaysian price is the 1.3 Standard MT of the MC2 facelift (May 2022 to 2025) |
| length x width x height | 4479 x 1735 x 1514 mm | 4335 x 1690 x 1515 mm |
| wheelbase | 2620 mm | 2465 mm |
| track front / rear | 1504 / 1509 mm | 1462 / 1461 mm |
| overhang front / rear | from the first model (`tools/cobalt3d/src/shape.rs`) | 901 / 969 mm |
| ground clearance | 160 mm (first model) | 149 mm |
| tyre, radius | 195/65 R15, 317 mm | 175/65 R14, 292 mm |
| wheel | alloy, 12 slim spokes in pairs of light and shade, as in the Tashkent photo | 14-inch steel wheel with a silver full-size cover (the red car in the Malaysia photo), or the 10-spoke alloy of the Standard AT (the grey car): choose the one that reads better, say which |
| paint | white `#f1f2f0` | Rosewood Maroon, a deep wine red (the site owner's illustration is dark red too) |
| face | two-part grille with a bright surround, split by a body-colour bar; large lamps that climb the wing; round fog lamps in the bumper | black grille with the woven pattern (two rows of S-shaped links), a silver strip that runs lamp to lamp under it with a small dip in the middle; clear reflector lamps with a silver upper rim; wide lower intake with 4 slats and a black lip; black mesh pockets with a body-colour fin; no fog lamps, no daytime light strip |
| other | body-colour mirrors and handles | mirrors and door handles in unpainted black plastic; tail lamps wrap round the corner; small lip on the boot lid; body-colour bar between the lamps; black lower rear bumper |

Sources: Wikipedia "Proton Saga (third generation)"; paultan.org launch report of 12 May 2022 (Standard trim: 14-inch steel
wheels with caps, black unpainted mirror caps and handles, silver strip, no LED); auto-data.net (dimensions, tracks, overhangs);
auto.ru catalogue (Cobalt). Photos used only for looking, none of them ships: Wikimedia Commons, listed in section 7.

**No badges and no letters** on either car (trademarks): the Cobalt's cross and the Saga's round emblem and script are left out.
Where the real grille has a socket for the badge, a plain dark disc is allowed. Number plates are blank.

## 2. File contract (what `js/stage/cars.js` expects)

- `3d/cobalt.glb`, `3d/saga.glb`. Real metres, nose toward +Z, ground at y = 0, origin on the ground under the middle of
  the car's length. Left and right halves mirror each other.
- Every mesh has a material **named** after a key of `MATERIALS`: `paint, gloss-black, trim, gap, seam, interior, rubber, rim,
  disc, chrome, lamp-bowl, lamp-dark, lamp-led, amber, tail-red, tail-led, tail-clear, plate, glass, lamp-cover, line`.
  `glass`, `lamp-cover` and `line` are see-through. Need another kind? Ask the lead in your report and use the nearest name.
- `COLOR_0`: baked ambient occlusion, 0..1, the same value in r, g and b. On a `line` it says which side of the line a point
  is on: 1 and 0 for a shut line, 0.75 and 0.25 for the rim of an opening (`Car.line` in `lib/carkit.py` writes it).
- Body meshes hang under a node named `car`; its `extras`: `{ "lampHead": [x,y,z], "lampTail": [x,y,z], "wheelRadius": m,
  "wheels": [[x,y,z], ...4] }` (lamp centres on the +X side).
- One wheel mesh node (or a few, one per material) under a node named `wheel`: axle along X, outer face toward +X, centre at
  the origin. `cars.js` instances it four times and turns it.
- Smooth normals on smooth surfaces, split normals at real edges. No textures.
- Budget per car: **24 000 to 32 000 triangles**, file **at most 260 KB** after packing. `tools/cars3d/lib/carkit.py`
  writes, shades (`bake`) and packs the file (`pack`, gltfpack with meshopt compression; the site's loader can read it).
- What a model file cannot say stands in `CARS` in `js/stage/cars.js`, one line per car: `paint`, `shine`, `flake` (the
  paint in the scene's dusk light), and three values that only a dark car needs. `lift`: the road in front of the car is
  lit by its own lamps and gives that light back to what is low and faces it (bumper lip, bumper insert, front of the
  tyres); tyre shoulders get a thin dim edge. `nose`: how many metres the lamps' pool of light reaches back under the
  nose; the ground shadow is held back as far, so the front tyres stand on a pale patch of road. `look`: this car's own
  values for some materials. The Saga has `lift: 1, nose: 1.5` and its own `trim` and `rubber`; the Cobalt has
  `lift: 0` and draws exactly as before. Why: on white paint the black parts read by themselves, under dark red the
  insert, the tyres and the shadow ran together into one black mass. The lifted parts stay darker than the paint beside
  them: nothing but a lamp may glow.

## 3. Parts list (both cars have every line)

1. **Body**: the real side silhouette, tumblehome (glasshouse narrower than the shoulder), wheel-arch lips that stand out and
   turn inward, a shoulder line and a lower door crease that catch light, a crowned bonnet with its two soft folds, front and
   rear bumpers as separate volumes, sills. Surfaces are smooth: no visible facets or dents in the reflections.
2. **Shut lines** for bonnet, four doors, boot lid, bumpers, fuel flap: 4 to 6 mm wide. That is less than a pixel on every
   screen of the site: a real groove breaks into dots there. So the painted skin is closed under the gap and the gap is a `line`:
   a strip that `cars.js` draws at its true width, but never under 1.5 pixels, and paler instead when the true gap is thinner.
   Edges beside glass, lamps and openings are real, with rounded lips.
3. **Glass**: windscreen, rear window, four side windows, small rear quarter if the car has one. Set 3 to 6 mm below the
   body with a black border (`trim` or `gloss-black`), B-pillar black. A simple dark interior is visible through it: two front
   seats with head rests, rear bench, dashboard, steering wheel (left-hand drive in the Cobalt, **right-hand** in the Saga).
4. **Head lamps**: an opening in the body, a `lamp-dark` mask, one or two `lamp-bowl` reflectors with a lit `lamp-led` source
   inside, an `amber` indicator, and a clear `lamp-cover` flush with the body. Depth must be visible from the side.
5. **Tail lamps**: housing, `tail-red` lens with ribs or steps, a `tail-led` or lit part, `tail-clear` for reversing light.
6. **Grille and intakes**: real openings with slats or weave standing in front of a dark back (`gap`), and their bright frames
   (`chrome`). Nothing flat.
7. **Wheels**: tyre with a rounded shoulder and side-wall step, a few tread grooves, rim lip, spokes with thickness, hub, five
   nuts or a cap, a brake disc behind the spokes.
8. **Small parts**: mirrors on stalks, four handles in shallow recesses, wipers, blank plates in their recess with a thin frame,
   short roof aerial, a gutter line on the roof, under-body and dark wheel wells (nothing may be seen through).

## 4. Look checks (do them in this order, with your own eyes)

`tools/cars3d/lib/carkit.py` has a ray-cast preview, a camera solver for photos and reflection stripes. `tools/cars3d/look.html?car=saga` (or `cobalt`, `both`) shows the cars in the site's own light from fixed cameras.
`node tools/cars3d/look.cjs <base url> <car> <out prefix> [views] [WxH]` writes the pictures; views: `front34, front34l, side,
rear34, front, rear, top, high, lamp, grille, wheel, tail, glass, beauty`.

1. Silhouette: put your render next to a photo from the same direction (solve the camera from the wheel centres, tyre contact
   points and lamp corners) and lay the outlines over each other. Mean distance of the outlines at most 1.5 % of the car length.
2. Recognition: show only the front view, then only the rear view, in a neutral grey. Would someone who drives that car name it?
3. Close-ups `lamp, grille, wheel, tail`: every line of section 3 is there and has depth.
4. Reflections: turn the camera slowly past the side; the highlight must run without wobbles.
5. Side by side (`car=both`): neither car looks simpler than the other.

## 5. Automatic checks

`python tools/cars3d/lib/check.py 3d/<car>.glb` must end with ALL PASS: valid glTF, dimensions, wheelbase and track, triangle and byte
budget, known material names, baked shade on the paint, no holes when seen from outside, left equals right, tyres on the ground,
extras present. Width and height are measured on the paint (mirrors and aerial do not count).

## 6. Reproducible

The generator and its numbers stay in the repo (`tools/cars3d/<car>/`), with a short README: how to run it, where the numbers
are, versions of the tools. The site itself needs none of it: it only loads the two files.

## 7. Photos to look at (`/tmp/ref/`, not in the repo)

`saga/2019_Proton_Saga_Standard_AT_(1).jpg` front, **exactly our trim** except the badge and the dip in the strip;
`saga/2019_Proton_Saga_Standard_AT_(2).jpg` grille weave close up; `saga/Proton_Saga_2019.jpg` front three-quarter (Premium: ignore
its light strips and wheels); `saga/Proton_Saga_2019_White.jpg` rear three-quarter; `saga/Proton_Saga_Standard_MT_(MC1)_and_
Standard_AT_(MC2)_in_Malaysia_(2).jpg` side and rear of both Standard cars, with the wheel cover (red) and the alloy (grey);
`cobalt/Chevrolet_Cobalt._Chilonzor-5_avenue,_Tashkent,_Uzbekistan.jpg` front three-quarter; `cobalt/Cobalt_avtomobili.jpg` side, roof
and rear from above. `/tmp/ref/wrong_generation/` holds older Sagas: do not use them.
