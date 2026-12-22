#!/usr/bin/env node
"use strict";
/* Runs the quality gates G1..G10 of the 3D redesign and writes report.md, report.json and screenshots.
   How to run it and how to read the report: tools/qa/README.md */
const fs = require("fs"),
  os = require("os"),
  path = require("path");
const { parseArgs, serve, normBase, viaProxy, get, Lab, waitStage, settle, sleep } = require("./lib.js");
const check = require("./gates.js"),
  { GATES, writeReport } = require("./report.js");

const USAGE = `node tools/qa/run.js [options]
  --base URL       test a server that is already running (default: starts its own on a free port)
  --root DIR       the folder of the site (default: the repo this file is in)
  --out DIR        where the report goes (default: /tmp/qa-out)
  --only G3,G8     run only these gates (G1..G10, E1)
  --shots          also save sharp first screens and whole pages for people (slower)
  --strict         a skipped gate also gives exit code 1 (use before publishing)
  --ref COMMIT     what G1 compares the facts with (default: origin/main)
  --patterns FILE  more anonymity patterns, from a private file outside the repo`;
const KINDS = {
  base: "text",
  root: "text",
  out: "text",
  only: "text",
  shots: "flag",
  strict: "flag",
  ref: "text",
  patterns: "text",
  help: "flag"
};
const DESK = [1280, 800],
  PHONE = [390, 844],
  WIDTHS = [[320, 640], PHONE, [768, 1024], DESK, [1920, 1080]];
const PAGE_LIMIT = 240; // seconds for one page

/* Every page that is opened, with the gates it serves. A page answers for several gates at once, because opening it is the slow part. */
function plan(run, opt) {
  const jobs = [];
  const add = (gates, [w, h], lang, three, extra, work) => {
    const on = gates.filter((g) => run.on(g)),
      id = `${w}x${h} ${lang} 3D ${three === "off" ? "off" : "on"}${extra.tag ? " " + extra.tag : ""}`;
    if (on.length || extra.photo) jobs.push({ gates: on, spec: { id, w, h, lang, three, ...extra }, work });
  };
  const tidy = (s) =>
    s.page.evaluate(() => {
      document.querySelectorAll("details").forEach((d) => {
        d.open = false;
      });
      scrollTo({ top: 0, behavior: "instant" });
    });

  // Without 3D: plain and quick, four pages at a time.
  for (const size of [DESK, PHONE])
    for (const lang of ["uz", "en"])
      add(["G3", "G4", "G8", "G10", "G2"], size, lang, "off", {}, async (s, run) => {
        if (run.on("G2") && size === DESK)
          run.rendered.push([lang, await s.page.evaluate(() => document.documentElement.outerHTML)]);
        if (run.on("G3", "G4")) await check.walk(s, run);
        if (run.on("G8")) await check.calculator(s, run);
        await tidy(s);
        await run.save(s, s.id);
      });
  for (const lang of ["uz", "en"])
    for (const size of WIDTHS)
      add(size === DESK || size === PHONE ? ["G5", "G6"] : ["G5"], size, lang, "off", { still: true }, async (s, run) => {
        if (run.on("G5")) await check.layout(s, run, s.id);
        if (run.on("G6") && (size === DESK || size === PHONE)) await check.contrastPage(s, run, s.id);
      });
  add(["G7"], DESK, "uz", "off", { still: true, tag: "keys" }, check.keyboard);
  add(["G7"], PHONE, "en", "off", { still: true, tag: "keys" }, check.keyboard);

  // With 3D: one after the other, because each page keeps every processor core busy.
  const main = (gates, size, lang, extra) =>
    add(["G3", "G4", "G6", ...gates], size, lang, "force", extra, async (s, run) => {
      if (gates.includes("G9") && run.on("G9")) {
        // first: it needs an untouched page and the real clock. The rest is quicker with the test clock.
        await check.speed(s, run);
        await s.page.evaluate(() => __qnStage.hero.manual(true));
        s.spec = { ...s.spec, manual: true };
      }
      if (run.on("G6")) await check.contrastStage(s, run);
      if (run.on("G3", "G4")) await check.walk(s, run);
      if (gates.includes("G8") && run.on("G8")) await check.calculator(s, run);
      if (gates.includes("G7") && run.on("G7")) await check.keyboard(s, run);
      if (!run.on("G6")) {
        await tidy(s);
        await run.save(s, s.id);
      }
      if (run.on("G2")) run.rendered.push([`3D scene ${lang}`, await s.page.evaluate(() => __qa.painted.join("\n"))]);
      if (gates.includes("G5") && run.on("G5"))
        for (const [w, h] of WIDTHS) {
          await s.page.setViewportSize({ width: w, height: h });
          await sleep(250);
          await check.layout(s, run, `${w}x${h} ${lang} 3D on`);
        }
    });
  main(["G9", "G8"], DESK, "uz", { hold: true, manual: !run.on("G9") });
  main(["G8"], PHONE, "en", { manual: true });
  main(["G7", "G5"], DESK, "en", { manual: true });
  main(["G5"], PHONE, "uz", { manual: true });
  for (const size of [DESK, PHONE])
    add(["G6"], size, "uz", "force", { hold: "for good", tag: "while loading" }, check.contrastPoster);
  add(["G9"], DESK, "uz", "force", { manual: true, dsf: 3, tag: "3x screen" }, check.sharpness);
  add(
    ["G9", "G10"],
    PHONE,
    "uz",
    "force",
    { motionOff: true, dsf: 3, touch: true, tag: "motion=off, 3x screen" },
    async (s, run) => {
      if (run.on("G9")) await check.sharpness(s, run);
      if (run.on("G10")) await check.stillness(s, run, true);
    }
  );
  add(["G10"], DESK, "uz", "force", { still: true, tag: "reduced motion" }, (s, run) => check.stillness(s, run));

  if (opt.shots)
    for (const size of [DESK, PHONE])
      for (const lang of ["uz", "en"])
        for (const three of ["off", "force"])
          add([], size, lang, three, { manual: three === "force", dsf: 2, photo: true, tag: "photo" }, async (s, run) => {
            if (three === "force") await settle(s);
            else await sleep(3000);
            await run.save(s, `${s.id} first screen`, { quality: 88 });
            for (let y = 0, end = await s.page.evaluate(() => document.documentElement.scrollHeight); y < end; y += size[1] / 2) {
              await s.page.evaluate((y) => scrollTo({ top: y, behavior: "instant" }), y);
              await sleep(120);
            }
            await tidy(s);
            await sleep(600);
            await run.save(s, `${s.id} whole page`, { fullPage: true, scale: "css" });
          });
  return jobs;
}

async function main() {
  const t0 = Date.now(),
    opt = parseArgs(process.argv.slice(2), KINDS, USAGE);
  if (opt.help) return console.log(USAGE);
  viaProxy(opt.base);
  const stop = (why) => {
      console.error(why);
      process.exit(2);
    },
    only = opt.only
      ? opt.only
          .toUpperCase()
          .split(/[,\s]+/)
          .filter(Boolean)
      : Object.keys(GATES);
  const root = path.resolve(opt.root || path.join(__dirname, "..", "..")),
    out = path.resolve(opt.out || "/tmp/qa-out"),
    strange = only.filter((g) => !GATES[g]);
  if (strange.length) stop(`Unknown gate: ${strange.join(", ")}\n\n${USAGE}`);
  if (!fs.existsSync(path.join(root, "index.html"))) stop(`There is no index.html in ${root}`);
  if (opt.patterns && !fs.existsSync(opt.patterns)) stop(`There is no pattern file ${opt.patterns}`);
  fs.rmSync(path.join(out, "shots"), { recursive: true, force: true });
  fs.mkdirSync(path.join(out, "shots"), { recursive: true });
  for (const f of ["report.md", "report.json"]) fs.rmSync(path.join(out, f), { force: true }); // an old report must never pass for a new one

  const server = opt.base ? null : await serve(root),
    base = opt.base ? normBase(opt.base) : server.base,
    lab = new Lab(base),
    times = [],
    kept = [];
  const status = async (f) => (await get(base + f).catch((e) => ({ status: e.message }))).status,
    page = await status("index.html");
  if (page !== 200) stop(`${base}index.html does not answer (${page})`);
  const heroStatus = await status("js/stage/hero.js"),
    stage = { hero: heroStatus === 200, road: (await status("js/stage/road.js")) === 200 };
  const run = {
    root,
    base,
    lab,
    stage,
    ref: opt.ref || "origin/main",
    patternFiles: [path.join(__dirname, "anon-patterns.txt"), ...(opt.patterns ? [path.resolve(opt.patterns)] : [])],
    rows: [],
    pairs: [],
    worst: [],
    plates: new Set(),
    rendered: [],
    counts: {},
    on: (...g) => g.some((x) => only.includes(x)),
    count(k, n) {
      this.counts[k] = (this.counts[k] || 0) + n;
    },
    put(gate, name, result, where, note) {
      if (this.on(gate)) this.rows.push({ gate, check: name, status: result, where: where || "", note: note || "" });
    },
    async save(s, name, o = {}) {
      const f = `shots/${name.replace(/[^\w]+/g, "_")}.jpg`;
      await s.page.screenshot({ path: path.join(out, f), type: "jpeg", quality: 82, ...o });
      if (!kept.includes(f)) kept.push(f);
    },
    async keep(s, name, clip) {
      if (kept.filter((f) => f.startsWith("shots/FAIL")).length < 12)
        await run.save(s, `FAIL ${name} ${kept.length}`, { clip }).catch(() => {});
    }
  };

  const started = async (s, job, mine) => {
    // with 3D: is the stage up?
    if (job.spec.three !== "force" || job.spec.hold === "for good") return true;
    const r = await waitStage(s);
    if (r === "ok") {
      if (job.gates.includes("G3")) mine.put("G3", "start", "PASS", s.id);
      return true;
    }
    for (const g of job.gates) mine.put(g, g === "G3" ? "start" : "with-3d", /no WebGL2/.test(r) ? "SKIP" : "FAIL", s.id, r);
    return false;
  };
  const attempt = async (job) => {
    const mine = Object.assign(Object.create(run), { rows: [] }),
      t = Date.now();
    let s,
      timer,
      stopped = "";
    const limit = new Promise((_, no) => {
      timer = setTimeout(() => no(new Error(`not finished after ${PAGE_LIMIT} s`)), PAGE_LIMIT * 1000);
    });
    try {
      await Promise.race([
        limit,
        (async () => {
          s = await lab.open(job.spec);
          if (!(await started(s, job, mine))) return;
          await job.work(s, mine);
          if (job.spec.three === "force") run.count("frames", await s.page.evaluate(() => __qa.counts().hero.frames));
        })()
      ]);
    } catch (e) {
      stopped = String((e && e.message) || e)
        .split("\n")[0]
        .slice(0, 220);
    }
    clearTimeout(timer);
    if (s) await lab.close(s);
    const seconds = Math.round((Date.now() - t) / 100) / 10;
    times.push({ page: job.spec.id, gates: job.gates.join(" "), seconds, ...(stopped && { stopped }) });
    console.log(
      `  ${String(Math.round((Date.now() - t0) / 1000)).padStart(4)} s  ${job.spec.id}${job.gates.length ? ` (${job.gates.join(", ")})` : ""} ${seconds} s${stopped ? "  STOPPED: " + stopped : ""}`
    );
    return { rows: mine.rows, stopped };
  };
  // A page that stops (a timeout on a busy machine, a crash) is tried once more, alone. Only a second stop is a failure.
  const finish = (job, r) => {
    run.rows.push(...r.rows);
    if (r.stopped) for (const g of job.gates) run.put(g, "ran", "FAIL", job.spec.id, `the check stopped twice: ${r.stopped}`);
  };

  const cores = os.cpus().length,
    machine = `${cores} cores with load ${os.loadavg()[0].toFixed(1)} at the start`;
  console.log(`Site ${opt.base ? base : root}\nReport ${out}`);
  if (run.on("G1")) await check.facts(run);
  if (run.on("E1")) check.delay(run);
  const jobs = plan(run, opt),
    queue = jobs.filter((j) => j.spec.three === "off"),
    deep = jobs.filter((j) => j.spec.three === "force"),
    again = [];
  await Promise.all(
    Array.from({ length: Math.min(4, cores) }, async () => {
      while (queue.length) {
        const job = queue.shift(),
          r = await attempt(job);
        if (r.stopped) again.push(job);
        else finish(job, r);
      }
    })
  );
  for (const job of again) finish(job, await attempt(job));
  if (!stage.hero)
    for (const g of new Set(deep.flatMap((j) => j.gates)))
      run.put(
        g,
        "with-3d",
        "SKIP",
        "",
        `3D pages not run: js/stage/hero.js is missing (${heroStatus === 404 ? "HTTP 404" : heroStatus})`
      );
  else
    for (const job of deep) {
      let r = await attempt(job);
      if (r.stopped) r = await attempt(job);
      finish(job, r);
    }

  // These read what all the pages above have logged.
  if (run.on("G3")) check.logs(run);
  if (run.on("G10")) check.offNoThree(run);
  if (run.on("G6")) check.contrastVerdict(run);
  if (run.on("G2")) await check.anonymity(run);
  const started1 = Object.values(lab.browsers)[0],
    browser = started1 ? (await started1).version() : "not used";
  await lab.end();
  if (server) server.close();
  process.exitCode = writeReport({
    rows: run.rows,
    worst: run.worst,
    plates: run.plates,
    counts: run.counts,
    fontsOk: run.fontsOk,
    only,
    opt,
    out,
    root,
    base,
    stage,
    times,
    kept,
    browser,
    machine,
    seconds: (Date.now() - t0) / 1000
  });
}
main().catch((e) => {
  console.error("The harness stopped:", (e && e.stack) || e);
  process.exit(2);
});
