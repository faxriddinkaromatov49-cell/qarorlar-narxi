#!/usr/bin/env node
/*
 * Qarorlar narxi · tools/stage/pace_check.js · does the 3D picture keep its sharpness on a screen that is slow for a harmless reason?
 *   python3 -m http.server 8306 &   then   node tools/stage/pace_check.js [--port 8306] [--only 60,cap,hitch,slow,laptop]
 * The stage lowers its pixel ratio when a move runs slowly (js/stage/core.js). Two things look slow and are not:
 * a screen held at 30 frames a second (iPhone Low Power Mode, Chrome Energy Saver) and one long frame while shaders compile.
 * No such screen is at hand, so the page gets a frame clock of its own: every frame callback arrives exactly `step` ms after the last one,
 * however long the software renderer of this machine really takes. Then, on the first screen:
 *   60     16.7 ms a frame                         the pixel ratio stays where it started
 *   cap    33.4 ms a frame                         stays
 *   hitch  16.7 ms, every tenth frame 400 ms more  stays
 *   slow   50 ms a frame                           goes down, never below 1, and the canvas follows it
 *   laptop 1440x900 at 2x, 33.4 ms a frame         stays
 */
const { chromium } = require("playwright");
const arg = (n, d) => { const i = process.argv.indexOf("--" + n); return i > 0 ? process.argv[i + 1] : d; };
const base = `http://localhost:${arg("port", "8306")}/index.html`;
const GL = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"];
const only = arg("only", ""), part = (k) => !only || only.split(",").includes(k);
const FRAMES = 100;      // seven windows of fourteen frames: the old rule had reached pixel ratio 1 after about sixty
let bad = 0;
const ok = (name, pass, info = "") => { if (!pass) bad++; console.log(`${pass ? "PASS" : "FAIL"}  ${name}${info ? "  " + info : ""}`); };

/* the page's own requestAnimationFrame, replaced before any script runs: one "screen refresh" per timer turn, all callbacks of a refresh get the same time */
const clock = ({ step, every, extra }) => {
  let now = 1000, id = 0, timer = 0, n = 0; const q = new Map();
  const run = () => { timer = 0; n++; now += step + (every && n % every === 0 ? extra : 0); const cbs = [...q.values()]; q.clear(); for (const f of cbs) f(now); };
  window.requestAnimationFrame = (cb) => { const i = ++id; q.set(i, cb); if (!timer) timer = setTimeout(run, 0); return i; };
  window.cancelAnimationFrame = (i) => { q.delete(i); };
};

async function run(browser, { w, h, scale, step, every = 0, extra = 0 }) {
  const page = await browser.newPage(Object.assign({ viewport: { width: w, height: h }, deviceScaleFactor: scale }, w < 700 ? { isMobile: true, hasTouch: true } : {}));
  page.setDefaultTimeout(240000);      // software rendering on a busy machine
  const logs = [];
  page.on("pageerror", (e) => logs.push("pageerror: " + e.message));
  page.on("console", (m) => { if (m.type() === "error") logs.push(m.text()); });
  await page.addInitScript(clock, { step, every, extra });
  await page.goto(base + "?3d=force&lang=uz", { waitUntil: "load" });
  await page.waitForFunction(() => window.__qnStage && window.__qnStage.hero, null, { timeout: 60000 });
  await page.evaluate(() => window.__qnStage.hero.ready);
  const read = () => page.evaluate(() => { const s = window.__qnStage.hero, c = document.querySelector("#stage-hero canvas"); return { dpr: s.info().dpr, frames: s.info().frames, moving: s.state().moving, ratio: c.width / c.clientWidth }; });
  const first = await read(), seen = [first.dpr], pays = ["6000000", "2500000", "12000000", "4000000"];
  let now = first, typed = 0, idle = 0;
  const t0 = Date.now();
  while (now.frames - first.frames < FRAMES && Date.now() - t0 < 200000) {
    await page.waitForTimeout(120);
    now = await read();
    if (now.dpr !== seen[seen.length - 1]) seen.push(now.dpr);
    idle = now.moving ? 0 : idle + 1;
    if (idle >= 4) { await page.fill("#pay", pays[typed++ % pays.length]); idle = 0; }      // the opening is over: every new income is one more move
  }
  await page.close();
  return { first, now, seen, drawn: now.frames - first.frames, logs };
}

(async () => {
  const browser = await chromium.launch({ args: GL });
  const phone = { w: 390, h: 844, scale: 3 }, show = (r) => `pixel ratio ${r.seen.map((d) => +d.toFixed(2)).join(" → ")} over ${r.drawn} frames`;
  const stays = async (key, name, o) => {
    if (!part(key)) return;
    const r = await run(browser, o);
    ok(`${name}: ${FRAMES} frames were drawn`, r.drawn >= FRAMES, `${r.drawn}`);
    ok(`${name}: the pixel ratio stays at ${r.first.dpr}`, r.seen.length === 1 && r.first.dpr === 2, show(r));
    ok(`${name}: no error`, r.logs.length === 0, r.logs.slice(0, 2).join(" | "));
  };
  await stays("60", "390x844 at 3x, 16.7 ms a frame", { ...phone, step: 16.7 });
  await stays("cap", "390x844 at 3x, held at 30 frames a second (33.4 ms)", { ...phone, step: 33.4 });
  await stays("hitch", "390x844 at 3x, 16.7 ms with a 400 ms frame every tenth", { ...phone, step: 16.7, every: 10, extra: 400 });
  if (part("slow")) {
    const r = await run(browser, { ...phone, step: 50 }), name = "390x844 at 3x, 50 ms a frame";
    ok(`${name}: the pixel ratio goes down`, r.now.dpr < r.first.dpr, show(r));
    ok(`${name}: never below 1`, r.seen.every((d) => d >= 1), show(r));
    ok(`${name}: the canvas follows it`, Math.abs(r.now.ratio - r.now.dpr) < 0.02, `canvas ${r.now.ratio.toFixed(3)} per CSS px at pixel ratio ${r.now.dpr}`);
    ok(`${name}: no error`, r.logs.length === 0, r.logs.slice(0, 2).join(" | "));
  }
  await stays("laptop", "1440x900 at 2x, held at 30 frames a second (33.4 ms)", { w: 1440, h: 900, scale: 2, step: 33.4 });
  await browser.close();
  console.log(bad ? `\n${bad} check(s) failed` : "\nall checks passed");
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
