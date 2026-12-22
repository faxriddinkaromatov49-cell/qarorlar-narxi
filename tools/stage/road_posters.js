#!/usr/bin/env node
/*
 * Qarorlar narxi · tools/stage/road_posters.js
 * Renders the first live frame of the time road into img/poster/road-l.webp (wide) and img/poster/road-p.webp (phones):
 * the car at the first sign of the default decision, before its first drive. The stage crops the same reference frame as
 * CSS `background: cover`, so nothing jumps when the canvas takes over. After any change to the look: run it again.
 *
 *   python3 -m http.server 8304 &            (in the repo root)
 *   node tools/stage/road_posters.js         (options: --port 8304  --out img/poster  --kb 60)
 *
 * The quality is lowered in small steps until a file is no larger than --kb.
 */
const fs = require("fs"), path = require("path");
const arg = (name, d) => { const i = process.argv.indexOf("--" + name); return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : d; };
const port = arg("port", "8304"), out = path.resolve(arg("out", path.join(__dirname, "..", "..", "img", "poster"))), limit = parseFloat(arg("kb", "60")) * 1000;
const SCALE = { l: 0.8, p: 0.9 };         // of the reference frame: the picture is only a stand-in until the first live frame
(async () => {
  const { chromium } = require("playwright");
  const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
  const page = await browser.newPage({ viewport: { width: 1000, height: 600 } });
  page.on("pageerror", (e) => console.error("page error:", String(e)));
  await page.goto(`http://localhost:${port}/tools/stage/road_lab.html`, { waitUntil: "load" });
  await page.evaluate(() => window.lab({ kind: "l" }));
  for (const kind of ["l", "p"]) {
    let q = 0.82, bytes;
    do {
      const url = await page.evaluate(([k, q, s]) => window.__qnStage.road.poster(k, "image/webp", q, s), [kind, q, SCALE[kind]]);
      bytes = Buffer.from(url.split(",")[1], "base64"); q -= 0.04;
    } while (bytes.length > limit && q > 0.3);
    const file = path.join(out, `road-${kind}.webp`); fs.writeFileSync(file, bytes);
    console.log(file, bytes.length, "bytes, quality", (q + 0.04).toFixed(2)); if (bytes.length > limit) process.exitCode = 1;
  }
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
