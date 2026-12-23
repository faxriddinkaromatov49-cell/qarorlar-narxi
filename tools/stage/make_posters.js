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
 *   node tools/stage/make_posters.js
 *
 * That is all: it serves the repo it lies in on a free local port by itself and stops when it is done. Options:
 *   --max 90          size limit of one file, KB: the WebP quality goes down until the file fits (a warning if it cannot)
 *   --quality 0.84    the quality to start from          --out img/poster    where the two files go
 *   --png <dir>       also write lossless PNG copies     --port 8201         use a server that already runs there
 *
 * Needs Playwright (global install is enough). Works without a GPU: Chromium draws WebGL with SwiftShader.
 */
const fs = require("fs");
const http = require("http");
const path = require("path");
const arg = (name, d) => { const i = process.argv.indexOf("--" + name); return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : d; };
const root = path.resolve(__dirname, "..", ".."), out = path.resolve(arg("out", path.join(root, "img", "poster")));
const png = arg("png", ""), quality = parseFloat(arg("quality", "0.84")), max = parseFloat(arg("max", "90")) * 1000;

/* Playwright: next to the repo, or the global install */
function playwright() {
  try { return require("playwright"); } catch (e) { /* look in the global folder */ }
  try { return require(path.join(require("child_process").execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright")); }
  catch (e) { console.error("Playwright is not installed (npm i -g playwright)."); process.exit(2); }
}

/* a plain file server for this repo, local only */
function serve() {
  const type = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".webp": "image/webp", ".jpg": "image/jpeg", ".png": "image/png", ".glb": "model/gltf-binary", ".wasm": "application/wasm", ".woff2": "font/woff2" };
  const server = http.createServer((req, res) => {
    const file = path.join(root, decodeURIComponent(req.url.split("?")[0]));
    if (!file.startsWith(root + path.sep)) { res.writeHead(403); res.end(); return; }
    fs.readFile(file, (err, data) => { res.writeHead(err ? 404 : 200, { "content-type": type[path.extname(file)] || "application/octet-stream" }); res.end(err ? "" : data); });
  });
  return new Promise((ok) => server.listen(0, "127.0.0.1", () => ok(server)));
}

(async () => {
  const { chromium } = playwright(), server = arg("port", "") ? null : await serve(), port = server ? server.address().port : arg("port", "");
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
    let data, q = quality;
    for (;; q -= 0.04) {
      const url = await page.evaluate(([k, v]) => window.__qnStage.hero.poster(k, "image/webp", v), [kind, q]);
      if (!/^data:image\/webp;base64,/.test(url)) throw new Error("the browser did not return a WebP frame");
      data = Buffer.from(url.split(",")[1], "base64");
      if (data.length <= max || q - 0.04 < 0.5) break;
    }
    const file = path.join(out, `hero-${kind}.webp`);
    fs.writeFileSync(file, data);
    console.log(path.relative(root, file), data.length, "bytes, quality", q.toFixed(2), data.length > max ? "TOO LARGE" : "");
    if (png) {
      const u2 = await page.evaluate((k) => window.__qnStage.hero.poster(k, "image/png"), kind);
      fs.mkdirSync(png, { recursive: true });
      fs.writeFileSync(path.join(png, `hero-${kind}.png`), Buffer.from(u2.split(",")[1], "base64"));
    }
  }
  await browser.close();
  if (server) { server.closeAllConnections && server.closeAllConnections(); server.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
