# tools/stage

Helpers for the three 3D scenes. The site itself never loads anything from this folder. All of them need Playwright (`npm i -g playwright`) and work without a graphics card (Chromium draws WebGL with SwiftShader).

| File | What it does | Needs |
|---|---|---|
| `make_posters.js` | first frame of the first screen → `img/poster/hero-l.webp` (wide), `hero-p.webp` (phones) | nothing: it serves the repo by itself |
| `road_posters.js` | first frame of the time road → `road-l.webp`, `road-p.webp` | `python3 -m http.server 8304` in the repo root |
| `yard_posters.js` | first frame of the export scene → `yard-l.webp`, `yard-p.webp` | `python3 -m http.server 8305` in the repo root |
| `road_check.js` | the time road shows what the page says, every year is equally long in the picture, phones hold the whole 1990 to 2026 axis, keyboard, reduced motion, 3D off, budget | server on 8304 |
| `yard_check.js` | the export scene shows what the page says, 320 to 1920 px, reduced motion, 3D off, budget | server on 8305 |
| `pace_check.js` | the first screen keeps its sharp picture on a screen held at 30 frames a second (iPhone Low Power Mode, Chrome Energy Saver), after a few long frames and after a slow start, and still draws coarser when a move runs below 25 frames a second. A device that only reaches 30 frames a second keeps the sharp picture too and moves at 30 | server on 8306 |
| `nocq_check.js` | a browser without container queries (Safari 15, which gets the page without 3D) sizes the share chart's texts as the others do. Run it after any change to the page's edges or to the width at which the page goes to two columns: the window widths in `css/sections.css` follow from them | server on 8306 |
| `road_lab.html` | the time road alone in a full window; `road_posters.js` draws from it | opened through a server |

The first screen's layout and numbers have no check file here: gates G5 (layout at five widths) and G8 (calculator and 3D agree) of `tools/qa/run.js` cover them. Its frame pace is checked by `pace_check.js`; the rule it checks is shared by all three scenes.

**Before publishing** a change to a scene, to `js/stage/core.js` or to the page's layout, run the four checks of this table besides `tools/check_facts.js` and `tools/qa/run.js`.

**When to draw the posters again.** A poster stands in for a scene until the live canvas has drawn its first frame, and both must be the same picture. After any change to the light, the landscape, the cars or the first camera position of a scene, run its poster tool and commit the two files. The number plates stay blank on the posters of the first screen: the page writes its result on them only in the live scene.

**Looking at a scene by hand.** Open `index.html?3d=force&clock=manual`: nothing moves by itself, and in the console `__qnStage.hero.tick(500)` moves the first screen on by half a second. `__qnStage.hero.show("beauty" | "rest" | "cobalt" | "saga")` jumps to a view, `__qnStage.hero.state()` tells what is shown, `__qnStage.hero.info()` gives draw calls and triangles. Three more addresses are useful: `?3d=off` (the page without 3D), `?motion=off` (reduced motion), `?lang=uz` or `?lang=en` (the language of a first visit).
