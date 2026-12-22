#!/usr/bin/env node
/*
 * Qarorlar narxi · tools/stage/road_posters.js
 * Renders the first live frame of the time road into img/poster/road-l.webp (wide) and img/poster/road-p.webp (phones):
 * the car at the first sign of the default decision, before its first drive. The stage crops the same reference frame as
 * CSS `background: cover`, so nothing jumps when the canvas takes over. After any change to the look: run it again.
 *
 *   python3 -m http.server 8304 &            (in the repo root)
 *   node tools/stage/road_posters.js         (options: --port 8304  --out img/poster  --quality 0.8)
 */
const fs = require("fs"), path = require("path");
const arg = (name, d) => { const i = process.argv.indexOf("--" + name); return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : d; };
const port = arg("port", "8304"), out = path.resolve(arg("out", path.join(__dirname, "..", "..", "img", "poster"))), quality = parseFloat(arg("quality", "0.8"));
(async () => {
  const { chromium } = require("playwright");
  const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
  const page = await browser.newPage({ viewport: { width: 1000, height: 600 } });
  page.on("pageerror", (e) => console.error("page error:", String(e)));
  await page.goto(`http://localhost:${port}/tools/stage/road_lab.html`, { waitUntil: "load" });
  await page.evaluate(() => window.lab({ kind: "l" }));
  for (const kind of ["l", "p"]) {
    const url = await page.evaluate(([k, q]) => window.__qnStage.road.poster(k, "image/webp", q), [kind, quality]);
    const file = path.join(out, `road-${kind}.webp`); fs.writeFileSync(file, Buffer.from(url.split(",")[1], "base64"));
    console.log(file, fs.statSync(file).size, "bytes");
  }
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
