#!/usr/bin/env node
/*
 * Qarorlar narxi · tools/stage/yard_posters.js
 * Renders the first frame of the export scene (all three hundred cars at home, before anyone has crossed the line) into
 * img/poster/yard-l.webp (ten cars per row) and img/poster/yard-p.webp (phones, five per row). The page shows these files
 * until the live canvas has drawn its own first frame, which is the same picture.
 *
 * The frame is drawn by the page's own stage code (window.__qnStage.yard.poster in js/stage/yard.js): after any change to
 * the look, run this again and commit the two files.
 *
 *   python3 -m http.server 8305 &                      (in the repo root)
 *   node tools/stage/yard_posters.js                   (options: --port 8305  --out img/poster  --quality 0.46)
 */
const fs = require("fs");
const path = require("path");
const arg = (name, d) => { const i = process.argv.indexOf("--" + name); return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : d; };
const port = arg("port", "8305"), out = path.resolve(arg("out", path.join(__dirname, "..", "..", "img", "poster"))), quality = parseFloat(arg("quality", "0.46"));

(async () => {
  let chromium;
  try { ({ chromium } = require("playwright")); } catch (e) { console.error("Playwright is not installed (npm i -g playwright)."); process.exit(2); }
  const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
  try {
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 })).newPage();
    page.on("pageerror", (e) => console.error("page error:", String(e)));
    await page.goto(`http://localhost:${port}/index.html?3d=force&clock=manual`, { waitUntil: "load" });
    await page.evaluate(() => document.querySelector(".yard").scrollIntoView({ block: "start", behavior: "instant" }));
    await page.waitForFunction(() => window.__qnStage && window.__qnStage.yard && window.__qnStage.yard.poster, null, { timeout: 90000 });
    await page.evaluate(() => window.__qnStage.yard.ready);
    fs.mkdirSync(out, { recursive: true });
    for (const kind of ["l", "p"]) {
      const url = await page.evaluate(([k, q]) => window.__qnStage.yard.poster(k, "image/webp", q), [kind, quality]);
      if (!/^data:image\/webp;base64,/.test(url)) throw new Error("the browser did not return a WebP frame");
      const file = path.join(out, `yard-${kind}.webp`);
      fs.writeFileSync(file, Buffer.from(url.split(",")[1], "base64"));
      console.log(file, fs.statSync(file).size, "bytes");
    }
  } finally { await browser.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
