#!/usr/bin/env node
/*
 * Qarorlar narxi · tools/stage/make_posters.js
 * Renders the hero's first frame (the beauty shot of the Cobalt, no slabs in it) into img/poster/hero-l.webp
 * (landscape) and img/poster/hero-p.webp (portrait). The page shows these files until the live canvas has drawn
 * its own first frame, which is the same picture, so nothing jumps when the canvas takes over.
 *
 * The frame is drawn by the page's own stage code (window.__qnStage.hero.poster in js/stage/hero.js), so the
 * poster can never drift from the scene: after any change to the look, run this again and commit the two files.
 *
 *   python3 -m http.server 8201 &                      (in the repo root)
 *   node tools/stage/make_posters.js                   (options: --port 8201  --out img/poster  --png <dir>  --quality 0.84)
 *
 * Needs Playwright (global install is enough). Works without a GPU: Chromium draws WebGL with SwiftShader.
 */
const fs = require("fs");
const path = require("path");
const arg = (name, d) => { const i = process.argv.indexOf("--" + name); return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : d; };
const port = arg("port", "8201"), out = path.resolve(arg("out", path.join(__dirname, "..", "..", "img", "poster")));
const png = arg("png", ""), quality = parseFloat(arg("quality", "0.84"));

(async () => {
  let chromium;
  try { ({ chromium } = require("playwright")); } catch (e) { console.error("Playwright is not installed (npm i -g playwright)."); process.exit(2); }
  const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 })).newPage();
  page.on("pageerror", (e) => console.error("page error:", String(e)));
  await page.goto(`http://localhost:${port}/index.html?3d=force&clock=manual`, { waitUntil: "load" });
  await page.waitForFunction(() => window.__qnStage && window.__qnStage.hero && window.__qnStage.hero.poster, null, { timeout: 90000 });
  await page.evaluate(() => window.__qnStage.hero.ready);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(400);
  fs.mkdirSync(out, { recursive: true });
  for (const kind of ["l", "p"]) {
    const url = await page.evaluate(([k, q]) => window.__qnStage.hero.poster(k, "image/webp", q), [kind, quality]);
    if (!/^data:image\/webp;base64,/.test(url)) throw new Error("the browser did not return a WebP frame");
    const file = path.join(out, `hero-${kind}.webp`);
    fs.writeFileSync(file, Buffer.from(url.split(",")[1], "base64"));
    console.log(file, fs.statSync(file).size, "bytes");
    if (png) {
      const u2 = await page.evaluate((k) => window.__qnStage.hero.poster(k, "image/png"), kind);
      fs.mkdirSync(png, { recursive: true });
      fs.writeFileSync(path.join(png, `hero-${kind}.png`), Buffer.from(u2.split(",")[1], "base64"));
    }
  }
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
