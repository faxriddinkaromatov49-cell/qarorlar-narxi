#!/usr/bin/env node
/*
 * Qarorlar narxi · tools/stage/pace_check.js · does the 3D picture keep its sharpness on a screen that is slow for a harmless reason?
 *   python3 -m http.server 8306 &   then   node tools/stage/pace_check.js [--port 8306] [--only 60,cap,hitch,stall,start,near,slow,24,mixed,laptop] [--budget 200]
 * The stage lowers its pixel ratio when a move runs slowly (js/stage/core.js, "strikes"). Things that look slow and are not:
 * a screen held at 30 frames a second (iPhone Low Power Mode, Chrome Energy Saver), a few long frames while shaders compile,
 * a slow start while the page still loads. No such screen is at hand, so the page gets a frame clock of its own: every frame callback
 * arrives exactly as many ms after the last one as the case says, however long the software renderer of this machine really takes.
 * The case's times begin with the first frame in which the first screen moves. Then, on the first screen:
 *   60     16.7 ms a frame                              the pixel ratio stays where it started
 *   cap    33.4 ms a frame                              stays
 *   hitch  16.7 ms, every tenth frame 400 ms longer     stays
 *   stall  16.7 ms, one frame of 250 ms in fourteen     stays
 *   start  ten frames of 80 ms, then 16.7 ms            stays
 *   near   33.4, 33.4, 50 ms repeating                  stays (the limit is "half of the frames over 40 ms", not "any" and not the mean)
 *   slow   50 ms a frame                                goes down, never below 1, and the canvas follows it
 *   24     41.7 ms a frame                              goes down (the limit lies below 41.7 ms)
 *   mixed  33.4 and 50 ms in turn                       goes down (half of the frames are enough)
 *   laptop 1440x900 at 2x, 33.4 ms a frame              stays
 * A device that only reaches 30 frames a second cannot be told from a screen that is held there: it keeps the sharp picture too.
 */
const { chromium } = require("playwright");
const arg = (n, d) => { const i = process.argv.indexOf("--" + n); return i > 0 ? process.argv[i + 1] : d; };
const base = `http://localhost:${arg("port", "8306")}/index.html`;
const GL = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"];
const only = arg("only", ""), part = (k) => !only || only.split(",").includes(k);
const BUDGET = Number(arg("budget", "200")) * 1000;      // real time for one case; software rendering on a busy machine may need more
let bad = 0;
const ok = (name, pass, info = "") => { if (!pass) bad++; console.log(`${pass ? "PASS" : "FAIL"}  ${name}${info ? "  " + info : ""}`); };

/* the page's own requestAnimationFrame, replaced before any script runs: one "screen refresh" per timer turn, all callbacks of a refresh get the same time.
   Until the first screen moves a refresh is 16.7 ms; from then on the times come from `first` (once), then from `pattern` (again and again). */
const clock = ({ first, pattern }) => {
  let now = 1000, id = 0, timer = 0, n = -1; const q = new Map();
  const moving = () => { try { return window.__qnStage.hero.state().moving; } catch (e) { return false; } };
  const run = () => {
    timer = 0;
    if (n < 0 && moving()) n = 0;
    now += n < 0 ? 16.7 : n < first.length ? first[n] : pattern[(n - first.length) % pattern.length];
    if (n >= 0) n++;
    const cbs = [...q.values()]; q.clear(); for (const f of cbs) f(now);
  };
  window.requestAnimationFrame = (cb) => { const i = ++id; q.set(i, cb); if (!timer) timer = setTimeout(run, 0); return i; };
  window.cancelAnimationFrame = (i) => { q.delete(i); };
};

async function run(browser, { w, h, scale, pattern, first = [], frames = 100 }) {
  const page = await browser.newPage(Object.assign({ viewport: { width: w, height: h }, deviceScaleFactor: scale }, w < 700 ? { isMobile: true, hasTouch: true } : {}));
  page.setDefaultTimeout(60000);
  const logs = [];
  page.on("pageerror", (e) => logs.push("pageerror: " + e.message));
  page.on("console", (m) => { if (m.type() === "error") logs.push(m.text()); });
  await page.addInitScript(clock, { first, pattern });
  await page.goto(base + "?3d=force&lang=uz", { waitUntil: "load" });
  await page.waitForFunction(() => window.__qnStage && window.__qnStage.hero, null, { timeout: 60000 });
  await page.evaluate(() => Promise.race([window.__qnStage.hero.ready, new Promise((_, no) => setTimeout(() => no(new Error("no first frame in 120 s")), 120000))]));
  const field = await page.locator("#pay").count();
  const read = () => page.evaluate(() => { const s = window.__qnStage.hero, c = document.querySelector("#stage-hero canvas"); return { dpr: s.info().dpr, frames: s.info().frames, moving: s.state().moving, ratio: c.width / c.clientWidth }; });
  const first0 = await read(), seen = [first0.dpr], pays = ["6000000", "2500000", "12000000", "4000000"];
  let now = first0, typed = 0, idle = 0, reads = 0, inMove = 0;
  const t0 = Date.now();
  while (now.frames - first0.frames < frames && Date.now() - t0 < BUDGET) {
    await page.waitForTimeout(120);
    const before = now.frames;
    now = await read();
    if (now.frames > before) { reads++; if (now.moving) inMove++; }
    if (now.dpr !== seen[seen.length - 1]) seen.push(now.dpr);
    idle = now.moving ? 0 : idle + 1;
    if (idle >= 4 && field) { await page.fill("#pay", pays[typed++ % pays.length]); idle = 0; }      // the opening is over: every new income is one more move
  }
  await page.close();
  return { first: first0, now, seen, drawn: now.frames - first0.frames, frames, field, reads, inMove, logs };
}

(async () => {
  const browser = await chromium.launch({ args: GL });
  const phone = { w: 390, h: 844, scale: 3 }, show = (r) => `pixel ratio ${r.seen.map((d) => +d.toFixed(2)).join(" → ")} over ${r.drawn} frames`;
  /* what every case must have before its verdict means anything */
  const sound = (name, r) => {
    ok(`${name}: the income field is there`, r.field === 1, `${r.field}`);
    ok(`${name}: ${r.frames} frames were drawn`, r.drawn >= r.frames, `${r.drawn} (raise --budget on a slower machine)`);
    ok(`${name}: most of the frames belonged to a move`, r.reads > 0 && r.inMove / r.reads >= 0.7, `${r.inMove} of ${r.reads} looks`);
    ok(`${name}: no error`, r.logs.length === 0, r.logs.slice(0, 2).join(" | "));
  };
  const stays = async (key, name, o) => {
    if (!part(key)) return;
    const r = await run(browser, o);
    sound(name, r);
    ok(`${name}: the pixel ratio stays at ${r.first.dpr}`, r.seen.length === 1 && r.first.dpr === 2, show(r));
  };
  const drops = async (key, name, o) => {
    if (!part(key)) return;
    const r = await run(browser, o);
    sound(name, r);
    ok(`${name}: the pixel ratio goes down`, r.now.dpr < r.first.dpr, show(r));
    ok(`${name}: never below 1`, r.seen.every((d) => d >= 1), show(r));
    ok(`${name}: the canvas follows it`, Math.abs(r.now.ratio - r.now.dpr) < 0.02, `canvas ${r.now.ratio.toFixed(3)} per CSS px at pixel ratio ${r.now.dpr}`);
  };
  const nine = Array(9).fill(16.7), thirteen = Array(13).fill(16.7);
  await stays("60", "390x844 at 3x, 16.7 ms a frame", { ...phone, pattern: [16.7] });
  await stays("cap", "390x844 at 3x, held at 30 frames a second (33.4 ms)", { ...phone, pattern: [33.4] });
  await stays("hitch", "390x844 at 3x, 16.7 ms with every tenth frame 400 ms longer", { ...phone, pattern: [...nine, 416.7] });
  await stays("stall", "390x844 at 3x, 16.7 ms with one frame of 250 ms in fourteen", { ...phone, pattern: [...thirteen, 250] });
  await stays("start", "390x844 at 3x, ten frames of 80 ms, then 16.7 ms", { ...phone, first: Array(10).fill(80), pattern: [16.7] });
  await stays("near", "390x844 at 3x, 33.4, 33.4, 50 ms repeating", { ...phone, pattern: [33.4, 33.4, 50] });
  await drops("slow", "390x844 at 3x, 50 ms a frame", { ...phone, pattern: [50] });
  await drops("24", "390x844 at 3x, 41.7 ms a frame", { ...phone, pattern: [41.7] });
  await drops("mixed", "390x844 at 3x, 33.4 and 50 ms in turn", { ...phone, pattern: [33.4, 50] });
  await stays("laptop", "1440x900 at 2x, held at 30 frames a second (33.4 ms)", { w: 1440, h: 900, scale: 2, pattern: [33.4], frames: 60 });
  await browser.close();
  console.log(bad ? `\n${bad} check(s) failed` : "\nall checks passed");
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
