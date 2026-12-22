#!/usr/bin/env node
"use strict";
/* Films the real page (HTML over the 3D scene) frame by frame. Software WebGL is slow, so nothing is recorded live: the page's
   timers, its CSS animations and the scene are moved forward together by one step, then one picture is taken.
   The film therefore plays at the right speed even when one picture takes seconds. How to use it: tools/qa/README.md */
const fs = require("fs"),
  path = require("path"),
  { spawn, spawnSync } = require("child_process");
const { parseArgs, serve, normBase, viaProxy, Lab, waitStage } = require("./lib.js");

const USAGE = `node tools/qa/film.js [options]
  --base URL       film a server that is already running (default: starts its own on a free port)
  --root DIR       the folder of the site (default: the repo this file is in)
  --out FILE.mp4   default: /tmp/qa-out/film-SCENARIO-WIDTHxHEIGHT.mp4
  --width N        default 1280
  --height N       default 800
  --phone          the same as --width 390 --height 844
  --scenario LIST  parts of the film, joined with commas:
                   intro   the opening camera move
                   calc    10 000 000, then 1 500 000, then the first chip
                   export  scrolls to the export scene, the cars cross the line
                   road    scrolls to the road of years, the car drives, then the reader chooses another decision
                   board   scrolls to the table of the ten decisions and opens one row
                   both    intro,calc (default)          tour   all five
  --lang uz|en     default uz
  --step MS        film time between two pictures, default 33.3. 66 or 100 is 2 or 3 times quicker to make, but less smooth
  --scale N        2 = twice as many pixels (default 1)`;
const FPS = 30,
  WAIT = { key: 130, hold: 1100, most: 9000 }; // film milliseconds

/* Runs in the page: takes over every CSS animation and transition, so that they move only when the film moves. */
function takeOver() {
  const held = new Map(),
    end = (a) => (a.effect ? a.effect.getComputedTiming().endTime : 0);
  const grab = () =>
    document.getAnimations().forEach((a) => {
      if (held.has(a) || a.playState === "finished") return;
      a.pause();
      a.currentTime = 0;
      held.set(a, 0);
    });
  for (const type of ["transitionrun", "animationstart"]) document.addEventListener(type, grab, true);
  window.__film = (ms, wake) => {
    grab();
    for (const [a, t] of held) {
      if (a.playState === "idle") held.delete(a);
      else if (t + ms >= end(a)) {
        held.delete(a);
        a.finish();
      } else {
        a.currentTime = t + ms;
        held.set(a, t + ms);
      }
    }
    let moving = false;
    for (const name of ["hero", "yard", "road"]) {
      const h = window.__qnStage[name];
      if (!h || !h.state || !h.tick) continue;
      if (wake === name || h.state().moving) h.tick(ms); // a scene at rest is not drawn again: that is the slow part
      moving = moving || !!h.state().moving;
    }
    return { moving, dead: /(^|\s)no3d/.test(document.documentElement.className) };
  };
  grab();
}
/* Runs in the page: the scroll position that shows the income field, the first chip and as much of the scene as possible. */
function bestView() {
  const at = (q) => {
    const r = document.querySelector(q).getBoundingClientRect();
    return [r.top + scrollY, r.bottom + scrollY];
  };
  const pay = at("#pay"),
    chip = at("#chips button"),
    stage = at("#stage-hero"),
    top = Math.min(pay[0], chip[0]) - 70,
    bottom = Math.max(pay[1], chip[1]) + 24,
    H = innerHeight;
  let best = { y: 0, seen: -1 };
  for (let y = 0; y <= document.documentElement.scrollHeight - H; y += 4) {
    if ((y > top && y > 0) || y + H < bottom) continue;
    const seen = Math.min(stage[1], y + H) - Math.max(stage[0], y);
    if (seen > best.seen + 1) best = { y, seen };
  }
  return best.seen < 0 ? Math.max(0, top) : best.y;
}

async function main() {
  const opt = parseArgs(
    process.argv.slice(2),
    {
      base: "text",
      root: "text",
      out: "text",
      width: "number",
      height: "number",
      phone: "flag",
      scenario: "text",
      lang: "text",
      step: "number",
      scale: "number",
      help: "flag"
    },
    USAGE
  );
  if (opt.help) return console.log(USAGE);
  const stop = (why, code = 2) => {
      console.error(why);
      process.exit(code);
    },
    scenario = opt.scenario || "both",
    lang = opt.lang || "uz";
  const parts = { both: ["intro", "calc"], tour: ["intro", "calc", "export", "road", "board"] }[scenario] || scenario.split(","),
    odd = parts.find((p) => !["intro", "calc", "export", "road", "board"].includes(p));
  if (odd !== undefined) stop(`Unknown scenario: ${odd}\n\n${USAGE}`);
  if (!["uz", "en"].includes(lang)) stop(`Unknown language: ${lang}\n\n${USAGE}`);
  if (spawnSync("ffmpeg", ["-version"]).error) stop("ffmpeg was not found, so no film can be made");
  viaProxy(opt.base);
  const w = Math.round(opt.width || (opt.phone ? 390 : 1280)),
    h = Math.round(opt.height || (opt.phone ? 844 : 800)),
    copies = Math.max(1, Math.round(((opt.step || 0) * FPS) / 1000)),
    step = (copies * 1000) / FPS;
  const root = path.resolve(opt.root || path.join(__dirname, "..", "..")),
    out = path.resolve(opt.out || `/tmp/qa-out/film-${scenario.replace(/,/g, "-")}-${w}x${h}.mp4`);
  if (!opt.base && !fs.existsSync(path.join(root, "index.html"))) stop(`There is no index.html in ${root}`);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.rmSync(out, { force: true });

  const server = opt.base ? null : await serve(root),
    lab = new Lab(opt.base ? normBase(opt.base) : server.base),
    close = async () => {
      await lab.end();
      if (server) server.close();
    };
  const s = await lab.open({
      id: "film",
      w,
      h,
      lang,
      three: "force",
      manual: true,
      dsf: opt.scale || 1,
      touch: w < 700,
      clock: true
    }),
    { page } = s;
  const up = await waitStage(s);
  if (up !== "ok") {
    await close();
    stop(
      `No film: ${up}${
        s.bad.length
          ? ` (${s.bad
              .map((b) => `${b.why} ${b.url}`)
              .slice(0, 2)
              .join(", ")})`
          : ""
      }`,
      1
    );
  }
  /* a film that begins further down the page: the first screen comes to rest, and the scene of the first part is loaded just below the window */
  const SCENE = { export: "yard", road: "road" },
    below = (q) =>
      page.evaluate((q) => {
        const r = document.querySelector(q).getBoundingClientRect();
        scrollTo({ top: r.top + scrollY - innerHeight * 1.02, behavior: "instant" });
      }, q),
    load = async (name) => {
      await below("#stage-" + name);
      const up = await waitStage(s, name);
      if (up !== "ok") throw new Error(up);
      await below("#stage-" + name); // the page may have grown while the scene was loading
    };
  if (parts[0] !== "intro") for (let i = 0; i < 8 && (await page.evaluate(() => (__qnStage.hero.tick(4000), __qnStage.hero.state().moving))); i++);
  if (SCENE[parts[0]]) await load(SCENE[parts[0]]);
  if (parts[0] === "board") await below("#dc-list");
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 40));
  await page.evaluate(takeOver);

  const ff = spawn(
    "ffmpeg",
    [
      "-y",
      "-loglevel",
      "error",
      "-f",
      "image2pipe",
      "-framerate",
      String(FPS),
      "-c:v",
      "mjpeg",
      "-i",
      "-",
      "-vf",
      "crop=trunc(iw/2)*2:trunc(ih/2)*2,scale=in_color_matrix=bt601:in_range=full:out_color_matrix=bt709:out_range=tv,format=yuv420p",
      "-c:v",
      "libx264",
      "-preset",
      "slow",
      "-crf",
      "17",
      "-r",
      String(FPS),
      "-colorspace",
      "bt709",
      "-color_primaries",
      "bt709",
      "-color_trc",
      "bt709",
      "-movflags",
      "+faststart",
      out
    ],
    { stdio: ["pipe", "inherit", "inherit"] }
  );
  const encoded = new Promise((ok) => ff.on("close", ok));
  ff.stdin.on("error", () => {});

  const t0 = Date.now();
  let t = 0,
    count = 0,
    moving = true,
    touched = -1e9,
    live = "hero"; // the scene that answers the last touch
  const frame = async () => {
    // one step of film time, one picture
    const ms = Math.round(t + step) - Math.round(t);
    t += step;
    await page.clock.runFor(ms);
    const r = await page.evaluate(([ms, wake]) => window.__film(ms, wake), [step, t - touched < 400 ? live : ""]);
    moving = r.moving;
    if (r.dead) throw new Error("the 3D scene stopped working during the film");
    const jpg = await page.screenshot({ type: "jpeg", quality: 92 });
    for (let i = 0; i < copies; i++) if (!ff.stdin.write(jpg)) await new Promise((ok) => ff.stdin.once("drain", ok));
    if (++count % 30 === 0) console.log(`  ${(t / 1000).toFixed(1)} s of film after ${Math.round((Date.now() - t0) / 1000)} s`);
  };
  const play = async (ms) => {
    for (const end = t + ms - 1; t < end; ) await frame();
  };
  const toRest = async () => {
    const from = t;
    do await frame();
    while (moving && t - from < WAIT.most);
    if (moving) console.warn(`  the scene was still moving after ${WAIT.most / 1000} s`);
    await play(WAIT.hold);
  };
  const type = async (text) => {
    await page.evaluate(() => {
      const i = document.querySelector("#pay");
      i.focus({ preventScroll: true });
      i.select();
    });
    await play(250);
    for (const key of text) {
      await page.keyboard.type(key);
      touched = t;
      await play(WAIT.key);
    }
    await play(200);
    await toRest(); // the page recalculates 150 ms after the last key
  };
  const glide = async (to, ms = 700) => {
      const from = await page.evaluate(() => scrollY);
      for (let k = 0; Math.abs(to - from) > 2 && k < 1; ) {
        k = Math.min(1, k + step / ms);
        await page.evaluate((y) => scrollTo({ top: y, behavior: "instant" }), from + (to - from) * k * k * (3 - 2 * k));
        await frame();
      }
    },
    /* the scroll position that shows everything from one element to another: in the middle when it fits, else from its top edge */
    placeOf = (first, last = first) =>
      page.evaluate(
        ([first, last]) => {
          const top = document.querySelector(first).getBoundingClientRect().top + scrollY,
            tall = document.querySelector(last).getBoundingClientRect().bottom + scrollY - top,
            bar = document.querySelector("header.top").getBoundingClientRect().height;
          return Math.max(0, top - bar - Math.max(0, (innerHeight - bar - tall) / 2));
        },
        [first, last]
      ),
    press = async (q) => {
      let b = await page.locator(q).first().boundingBox();
      if (b.y + b.height > h - 12) {
        await glide((await page.evaluate(() => scrollY)) + b.y + b.height - h + 48, 500);
        b = await page.locator(q).first().boundingBox();
      }
      await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
      await play(200);
      await page.mouse.down();
      await play(100);
      await page.mouse.up();
      touched = t;
    };
  const film = {
    intro: toRest,
    async calc() {
      live = "hero";
      await glide(await page.evaluate(bestView));
      await type("10000000");
      await type("1500000");
      await press("#chips button");
      await toRest();
    },
    async export() {
      live = "yard";
      await glide(await placeOf("#stage-yard"), 1100);
      await toRest(); // the cars set off by themselves when the picture is on the screen
    },
    async road() {
      live = "road";
      await glide(await placeOf("#stage-road", ".tr-pick"), 1100);
      await toRest(); // the first drive begins by itself
      await press(`.tr-pick button[data-id="${w < 700 ? "P5" : "H1"}"]`); // on a phone the neighbour, which is in sight
      await toRest();
    },
    async board() {
      await glide(await placeOf("#dc-list"), 900);
      await play(500);
      await press('#dc-list .dc[data-id="P4"] button');
      await play(600);
      await glide(await page.evaluate(() => document.querySelector('#dc-list .dc[data-id="P4"]').getBoundingClientRect().top + scrollY - 108), 900); // below the header and the years
      await play(WAIT.hold);
    }
  };
  let failed = "";
  try {
    for (const [i, part] of parts.entries()) {
      if (i && SCENE[part]) await load(SCENE[part]);
      await film[part]();
    }
  } catch (e) {
    failed = String((e && e.message) || e).split("\n")[0];
  }
  ff.stdin.end();
  const code = await encoded;
  await close();
  if (failed || code) stop(`No usable film: ${failed || "ffmpeg ended with code " + code}`, 1);
  const p = spawnSync(
    "ffprobe",
    [
      "-v",
      "error",
      "-select_streams",
      "v:0",
      "-show_entries",
      "stream=codec_name,pix_fmt,width,height,r_frame_rate,nb_frames,duration",
      "-of",
      "default=noprint_wrappers=1:nokey=0",
      out
    ],
    { encoding: "utf8" }
  );
  console.log(
    `${out}\n  ${(p.stdout || "").trim().replace(/\n/g, ", ")}\n  ${count} pictures in ${Math.round((Date.now() - t0) / 1000)} s`
  );
}
main().catch((e) => {
  console.error("The film stopped:", (e && e.stack) || e);
  process.exit(2);
});
