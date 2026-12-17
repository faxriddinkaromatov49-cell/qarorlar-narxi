// node render.mjs [glb] [output folder] : side, front three-quarter, rear three-quarter and top views.
import path from "node:path";
import { open } from "./browser.mjs";
const out = path.join(import.meta.dirname, "../out");
const glb = process.argv[2] ?? path.join(out, "cobalt.glb"), dir = process.argv[3] ?? out;
const w = 1280, h = 720;
const views = {
  side: { w, h: 560, ortho: 5.0, from: [12, 0.78, 0], at: [0, 0.78, 0] },
  "front-three-quarter": { w, h, fov: 20, from: [4.4, 1.95, 7.1], at: [0.0, 0.66, 0.1] },
  "rear-three-quarter": { w, h, fov: 20, from: [4.4, 2.1, -7.1], at: [0.0, 0.68, -0.1] },
  top: { w, h: 560, ortho: 5.0, from: [0, 12, 0], at: [0, 0, 0], up: [1, 0, 0] },
};
const b = await open(glb);
for (const [name, v] of Object.entries(views)) await b.shot(v, path.join(dir, `${name}.png`));
await b.close();
