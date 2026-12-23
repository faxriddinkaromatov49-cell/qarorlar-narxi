#!/usr/bin/env node
"use strict";
/* Does the harness notice? Copies the site, breaks one thing at a time and runs run.js on the copy.
   Round 1: one break per gate, the whole harness: exactly that gate must turn red.
   Round 2: several breaks inside one gate: every single check must report its own break.
   The site itself is never touched. How to use it: tools/qa/README.md */
const fs = require("fs"),
  path = require("path"),
  { spawnSync } = require("child_process");
const { parseArgs } = require("./lib.js");

const USAGE = `node tools/qa/selftest.js [options]
  --site DIR      the site to copy (default: the repo this file is in). It must have no FAIL of its own
  --out DIR       work folder and results (default: /tmp/qa-selftest)
  --only G5,G9b   run only these breaks (names as in the result table)
  --round 1|2     only one of the two rounds`;
const OSF = ["mpj", "c9"].join(""); // never written in one piece, so that no file of the repo holds it

/* ---------- a copy of the site that can be broken and repaired ---------- */
class Copy {
  constructor(site, dir) {
    this.site = site;
    this.dir = dir;
    this.changed = new Set();
    fs.rmSync(dir, { recursive: true, force: true });
    fs.cpSync(site, dir, { recursive: true, filter: (f) => !/^\/(\.git|node_modules|target)(\/|$)/.test(f.slice(site.length)) });
    const git = (...a) => spawnSync("git", a, { cwd: dir });
    git("init", "-q"); // G1 compares with origin/main, so the copy needs that one commit
    git("fetch", "-q", "--update-shallow", site, "refs/remotes/origin/main:refs/remotes/origin/main");
  }
  read(f) {
    return fs.readFileSync(path.join(this.dir, f), "utf8");
  }
  write(f, content) {
    this.changed.add(f);
    fs.writeFileSync(path.join(this.dir, f), content);
  }
  remove(f) {
    if (!this.has(f)) throw new Error(`${f} is missing`);
    this.changed.add(f);
    fs.rmSync(path.join(this.dir, f));
  }
  has(f) {
    return fs.existsSync(path.join(this.dir, f));
  }
  swap(f, from, to) {
    const s = this.read(f),
      t = s.replace(from, to);
    if (s === t) throw new Error(`${f} does not contain ${from}`);
    this.write(f, t);
  }
  repair() {
    for (const f of this.changed) {
      const a = path.join(this.site, f),
        b = path.join(this.dir, f);
      if (fs.existsSync(a)) fs.copyFileSync(a, b);
      else fs.rmSync(b, { force: true });
    }
    this.changed.clear();
  }
  head(html) {
    this.swap("index.html", "</head>", html + "\n</head>");
  }
  main(html) {
    this.swap("index.html", "</main>", html + "\n</main>");
  }
  script(js) {
    this.swap("index.html", "</body>", `<script>${js}</script>\n</body>`);
  } // runs after app.js
  css(text) {
    this.head(`<style>${text}</style>`);
  }
  /* Wraps a stage module: `before` runs before its mount(o), `after` when it is up (hero = its hooks, gl = its context). */
  stage(name, { before = "", after = "", options = "o" }) {
    const f = `js/stage/${name}.js`;
    if (!this.has(f)) throw new Error(`${f} is missing`);
    this.write(`js/stage/${name}.real.js`, this.read(f));
    this.write(
      f,
      `import { mount as real } from "./${name}.real.js";\nexport async function mount(o) {\n  ${before}\n  const r = await real(${options});\n  const hero = window.__qnStage.${name}, gl = o.el.querySelector("canvas").getContext("webgl2"), state = hero.state, info = hero.info;\n  ${after}\n  return r;\n}\n`
    );
  }
}
const LOOP = "(function loop() { gl.drawArrays(0, 0, 0); requestAnimationFrame(loop); })();"; // draws nothing, for ever

/* ---------- round 1: gate, what is broken, how ---------- */
const ONE = {
  G1: [
    "the car price in DATA is changed from 146 500 000 to 146 600 000",
    (c) => c.swap("app.js", "cobaltPriceUZS: 146500000", "cobaltPriceUZS: 146600000")
  ],
  G2: ["the forbidden OSF id stands in a comment of index.html", (c) => c.head(`<!-- osf.io/${OSF} -->`)],
  G3: ["the page writes one console error", (c) => c.script('console.error("selftest")')],
  G4: [
    'a paragraph asks for a text that does not exist, so it shows "undefined"',
    (c) => c.main('<p data-i18n="no_such_key"></p>')
  ],
  G5: ["an element 2000 px wide", (c) => c.main('<div style="width:2000px;height:2px"></div>')],
  G6: ["the first paragraph is grey on dark blue", (c) => c.css(".lede{color:#5a6380!important}")],
  G7: ["the focus ring is switched off", (c) => c.css(":focus-visible{outline:none!important}")],
  G8: [
    "the plate rounds months up instead of to the nearest",
    (c) => c.swap("app.js", "Math.max(1, Math.round(months))", "Math.max(1, Math.ceil(months))")
  ],
  G9: [
    "the hero scene keeps drawing when nothing moves",
    (c) => c.stage("hero", { after: `if (o.mode === "live" && !QN3D.manualClock) ${LOOP}` })
  ],
  G10: [
    "the scene keeps drawing although the reader asked for less motion",
    (c) => c.stage("hero", { after: `if (o.mode === "static") ${LOOP}` })
  ]
};
/* ---------- round 2: name, gates to run, what is broken, how, what must be reported ([check, text of the finding, result]) ---------- */
const box = "position:relative;height:60px;margin:20px";
const MANY = {
  G1b: [
    "G1",
    "one word of an old text is changed",
    (c) => c.swap("app.js", 'res_bad: "Type your income', 'res_bad: "Write your income'),
    [["facts", /res_bad/]]
  ],
  E1b: [
    "E1",
    "one year of Study 2 is changed (1996 to 1995)",
    (c) => c.swap("app.js", /(id: "P4",[^\n]*?E: )1996/, "$11995"),
    [["delay", /P4/]]
  ],
  G2b: [
    "G2",
    "the id in a file name, inside a picture file, and put together by a script",
    (c) => {
      c.write(`img/${OSF}-draft.txt`, "x");
      const jpg = fs.readdirSync(path.join(c.dir, "img")).find((f) => f.endsWith(".jpg"));
      c.write(`img/${jpg}`, Buffer.concat([fs.readFileSync(path.join(c.dir, "img", jpg)), Buffer.from(OSF)]));
      c.script(
        `document.querySelector("main").insertAdjacentHTML("beforeend", "<p>" + ["${OSF.slice(0, 3)}", "${OSF.slice(3)}"].join("") + "</p>")`
      );
    },
    [
      ["files", /file name .*draft\.txt/],
      ["files", /^img\/.*\.jpg matches/],
      ["rendered", /finished page/]
    ]
  ],
  G3b: [
    "G3",
    "a missing picture, a damaged picture, an uncaught error",
    (c) => {
      c.write("img/damaged.jpg", "not a picture");
      c.main('<img src="img/missing.jpg" alt=""><img src="img/damaged.jpg" alt="">');
      c.script('setTimeout(() => { throw new Error("selftest"); }, 300)');
    },
    [
      ["requests", /missing\.jpg: HTTP 404/],
      ["pictures", /damaged\.jpg/],
      ["console", /uncaught: selftest/]
    ]
  ],
  G3c: [
    "G3,G9",
    "the hero stage throws while it starts",
    (c) => c.stage("hero", { before: 'throw new Error("selftest");' }),
    [
      ["start", /fell back to 2D.*selftest/],
      ["with-3d", /fell back to 2D/]
    ]
  ],
  G3d: [
    "G3",
    "the time-road stage throws while it starts",
    (c) => c.stage("road", { before: 'throw new Error("selftest");' }),
    [["stage", /fell back to 2D.*selftest/]]
  ],
  G3e: [
    "G3,G8,G9,G10",
    "js/stage/hero.js does not exist: this must be SKIP, not PASS and not a crash",
    (c) => c.remove("js/stage/hero.js"),
    [["with-3d", /missing \(HTTP 404\)/, "SKIP"]]
  ],
  G3f: [
    "G3,G8",
    "js/stage/road.js does not exist yet: SKIP for the time road, the hero is still checked",
    (c) => c.remove("js/stage/road.js"),
    [["road", /HTTP 404/, "SKIP"]]
  ],
  G4b: [
    "G4",
    'alt text "null", one plate empty, one plate invisible, "NaN" painted on the road',
    (c) => {
      c.main('<img src="img/saga-480.webp" alt="null" width="40" height="40">');
      c.css("#res-uz .pv{opacity:0!important}");
      c.script(
        'const e = () => { document.querySelector("#res-my .pv").textContent = ""; }; e(); document.addEventListener("qn:calc", e); document.addEventListener("qn:lang", e);'
      );
      c.stage("hero", {
        before: 'const word = window.QN.yearLabel; window.QN.yearLabel = () => "NaN yil";',
        after: "window.QN.yearLabel = word;"
      });
    },
    [
      ["words", /alt="null"/],
      ["plates", /#res-my is empty/],
      ["plates", /#res-uz cannot be seen/],
      ["painted", /NaN yil/]
    ]
  ],
  G5b: [
    "G5",
    "too wide only on a 320 px phone; text off the screen, cut, on top of another text, under a box; a number too long for its field",
    (c) => {
      c.main(
        `<div style="width:330px;height:2px"></div><p style="position:relative;left:-90px;white-space:nowrap">selftest outside</p><p style="height:9px;overflow:hidden;font-size:22px;line-height:1.3">selftest cut</p>` +
          `<div style="${box}"><p style="position:absolute;margin:0;left:0;top:0">selftest first</p><p style="position:absolute;margin:0;left:6px;top:7px">selftest second</p></div>` +
          `<div style="${box}"><p style="margin:0">selftest covered</p><div style="position:absolute;inset:0;background:#123;pointer-events:none"></div></div>`
      );
      c.css("#pay{width:70px!important;min-width:0!important}");
    },
    [
      ["scroll", /320x640.*330 px/],
      ["outside", /selftest outside/],
      ["cut", /selftest cut/],
      ["cut", /does not fit its field/],
      ["overlap", /selftest first.*selftest second|selftest second.*selftest first/],
      ["covered", /selftest covered/]
    ]
  ],
  G6b: [
    "G6",
    "the headline is dark over the 3D picture; the bars of a chart are nearly invisible",
    (c) => c.css("#h1,#h1 *{color:#2b3350!important}#chart-export .bar-fill{background:#2a3358!important}"),
    [
      ["image", /#h1/],
      ["marks", /bar-fill/]
    ]
  ],
  G6c: [
    "G6",
    "dark headline only while 3D is loading (over the poster); dark words over the time road",
    (c) => {
      c.css(".try3d:not(.up) #h1{color:#2b3350!important}");
      c.stage("hero", { after: 'document.documentElement.classList.add("up");' });
      c.stage("road", {
        after:
          'o.el.insertAdjacentHTML("afterend", \'<p style="position:absolute;z-index:9;left:24px;top:24px;margin:0;color:#20263c">selftest road</p>\');'
      });
    },
    [
      ["image", /#h1.*while loading/],
      ["image", /selftest road.*time road/]
    ]
  ],
  G7b: [
    "G7",
    "a button left out of the Tab order; language buttons, income field and fold-outs deaf to the keyboard",
    (c) =>
      c.script(`document.querySelector("#chips button").tabIndex = -1;
    addEventListener("keydown", (e) => { if (e.target.closest(".lang button, summary") && /^(Enter| )$/.test(e.key)) e.preventDefault(); }, true); addEventListener("input", (e) => e.stopImmediatePropagation(), true);`),
    [
      ["reach", /#chips/],
      ["language", /do not work/],
      ["calculator", /does not follow/],
      ["details", /does not open/]
    ]
  ],
  G8b: [
    "G8",
    "the scene is one month off, its car never gets farther, a box hides the picture and another one the buttons; one month square is dark",
    (c) => {
      c.stage("hero", {
        after:
          'hero.state = () => ({ ...state(), months: (state().months || 0) + 1, carZ: -5 }); o.el.insertAdjacentHTML("beforeend", \'<div style="position:absolute;inset:0;background:#123;z-index:9"></div>\');'
      });
      c.script(
        'const dark = () => { const e = document.querySelector("#grid-uz .cell.on"); if (e) e.classList.remove("on"); }; document.addEventListener("qn:calc", dark); const q = document.querySelector("#calc"); q.style.position = "relative"; q.insertAdjacentHTML("beforeend", \'<div style="position:absolute;inset:0;z-index:99"></div>\');'
      );
    },
    [
      ["stage", /the stage is at/],
      ["distance", /not farther/],
      ["picture", /stays the same/],
      ["mouse", /intercepts pointer events/],
      ["squares", /squares are lit/]
    ]
  ],
  G8c: [
    "G8",
    'QN.state() forgets "more than 10 years", and the scene never comes to rest',
    (c) => {
      c.script("const was = QN.state; QN.state = () => ({ ...was(), over: false });");
      c.stage("hero", { after: "hero.state = () => ({ ...state(), moving: true });" });
    },
    [
      ["bridge", /QN\.state\(\) is/],
      ["rest", /still moving/]
    ]
  ],
  G9b: [
    "G9",
    "page hidden until 3D is up, 3D asked for too early, no poster, page jumps at the swap, four times the drawing, no sharpness cap, drawing out of sight, deaf out of sight",
    (c) => {
      c.head('<link rel="modulepreload" href="js/stage/hero.js">');
      c.css(
        ".try3d:not(.up) body{visibility:hidden}#stage-hero,#stage-hero *{background-image:none!important}#stage-hero img{display:none}"
      );
      c.script(
        'document.querySelectorAll("#stage-hero img,#stage-hero picture").forEach((e) => e.remove()); addEventListener("qn:calc", (e) => { if (scrollY > 1500) e.stopImmediatePropagation(); }, true);'
      );
      c.stage("hero", {
        before:
          "const P = WebGL2RenderingContext.prototype; for (const m of ['drawElements', 'drawArrays']) { const f = P[m]; P[m] = function (...a) { for (let i = 0; i < 3; i++) f.apply(this, a); return f.apply(this, a); }; }",
        after:
          'document.documentElement.classList.add("up"); setTimeout(() => { document.body.style.paddingTop = "90px"; }, 300); hero.info = () => ({ ...info(), dpr: 3, triangles: 90000 }); const set = QN.setPay; QN.setPay = (v) => { set(v); gl.drawArrays(0, 0, 0); };'
      });
    },
    [
      ["paint", /stayed blank/],
      ["late", /asked for before/],
      ["poster", /no picture/],
      ["plates", /cannot be seen/],
      ["shift", /jumps by/],
      ["calls", /allowed/],
      ["triangles", /90000/],
      ["honest", /reports/, "WARN"],
      ["dpr", /3\.00 pixels/],
      ["offscreen", /still renders/],
      ["catchup", /back in sight/]
    ]
  ],
  G9c: [
    "G9",
    "the stage never says that it is live",
    (c) => c.stage("hero", { before: "o.el.classList.add = () => {};" }),
    [["live", /never set/]]
  ],
  G9d: [
    "G9,G10",
    "the time road keeps drawing at rest",
    (c) => c.stage("road", { after: LOOP }),
    [
      ["idle", /time road at rest/],
      ["still", /time road at rest/]
    ]
  ],
  G10b: [
    "G10",
    "the wish for less motion is ignored; 3D files are loaded with ?3d=off",
    (c) => {
      c.swap("index.html", 'still ? "static" : "live"', '"live"');
      c.head('<link rel="modulepreload" href="js/stage/hero.js">');
    },
    [
      ["mode", /not "static"/],
      ["cut", /instead of one cut/],
      ["off", /js\/stage\/hero\.js/]
    ]
  ]
};

const gatesWith = (report, status) => report.gates.filter((g) => g.status === status).map((g) => g.gate);
/* Round 1: is exactly this gate red? */
function onlyThis(gate, report) {
  const red = gatesWith(report, "FAIL"),
    { evidence } = report.gates.find((g) => g.gate === gate);
  return {
    ok: red.join() === gate && report.code === 1,
    seen: `red: ${red.join(", ") || "none"}. ${red.includes(gate) ? evidence.slice(0, 260) : ""}`
  };
}
/* Round 2: did every break reach the check that is there for it? */
function everyBreak(finds, report) {
  const checks = report.gates.flatMap((g) => g.checks);
  const reported = ([check, text, status = "FAIL"]) =>
    checks.some(
      (c) =>
        c.check === check && c.status === status && c.findings.some((f) => text.test(`${f.where} ${f.note}`) || text.test(f.note))
    );
  const lost = finds.filter((f) => !reported(f)).map((f) => f[0]),
    names = [...new Set(finds.map((f) => f[0]))].join(", ");
  // When every break may only lead to SKIP, nothing may be red. Otherwise the exit code must say FAIL.
  const code = finds.every((f) => f[2] === "SKIP") ? report.code === 0 : report.code === 1;
  return {
    ok: !lost.length && code,
    seen: `${finds.length - lost.length} of ${finds.length} breaks reported by the right check (${names})${lost.length ? `; NOT reported: ${lost.join(", ")}` : ""}`
  };
}

function main() {
  const opt = parseArgs(process.argv.slice(2), { site: "text", out: "text", only: "text", round: "text", help: "flag" }, USAGE);
  if (opt.help) return console.log(USAGE);
  const site = fs.realpathSync(opt.site || path.join(__dirname, "..", "..")),
    out = path.resolve(opt.out || "/tmp/qa-selftest");
  const only = opt.only ? opt.only.split(/[,\s]+/) : null,
    copy = new Copy(site, path.join(out, "site")),
    rows = [];

  const harness = (name, gates) => {
    const dir = path.join(out, name),
      t = Date.now(),
      args = [path.join(__dirname, "run.js"), "--root", copy.dir, "--out", dir, ...(gates ? ["--only", gates] : [])];
    const r = spawnSync(process.execPath, args, { encoding: "utf8", maxBuffer: 1 << 26 });
    if (![0, 1].includes(r.status))
      throw new Error("run.js itself stopped: " + (r.stderr || r.stdout).trim().split("\n").slice(-3).join(" "));
    return {
      code: r.status,
      seconds: Math.round((Date.now() - t) / 1000),
      ...JSON.parse(fs.readFileSync(path.join(dir, "report.json"), "utf8"))
    };
  };
  const attempt = (name, what, apply, gates, judge) => {
    let r;
    try {
      apply(copy);
      r = judge(harness(name, gates));
    } catch (e) {
      r = / is missing$/.test(e.message) ? { ok: null, seen: `not run: ${e.message}` } : { ok: false, seen: e.message };
    }
    copy.repair();
    const word = r.ok === null ? "not run" : r.ok ? "ok" : "WRONG";
    rows.push({ name, what, seen: r.seen, word });
    console.log(`${word.padEnd(8)}${name.padEnd(6)}${what}\n              ${r.seen}`);
    return r.ok;
  };

  if (
    !only &&
    !attempt(
      "clean",
      "nothing is broken",
      () => {},
      null,
      (r) => ({ ok: r.code === 0, seen: `${r.result}, ${r.seconds} s` })
    )
  ) {
    console.error("The untouched copy already fails, so breaking it proves nothing. Fix the site first (see clean/report.md).");
    process.exit(1);
  }
  const wanted = (o) => Object.entries(o).filter(([name]) => !only || only.includes(name));
  if (opt.round !== "2")
    for (const [gate, [what, apply]] of wanted(ONE)) attempt(gate, what, apply, null, (r) => onlyThis(gate, r));
  if (opt.round !== "1")
    for (const [name, [gates, what, apply, finds]] of wanted(MANY))
      attempt(name, what, apply, gates, (r) => everyBreak(finds, r));

  const n = (word) => rows.filter((r) => r.word === word).length,
    cell = (t) => String(t).replace(/\|/g, "\\|").replace(/\n/g, " ");
  const table = rows.map(
    (r) =>
      `| ${r.name} | ${cell(r.what)} | ${cell(r.seen)} | ${r.word === "WRONG" ? "**NO**" : r.word === "ok" ? "yes" : "not run"} |`
  );
  fs.writeFileSync(
    path.join(out, "selftest.md"),
    ["| Break | What was broken in the copy | What the harness said | As expected |", "|---|---|---|---|", ...table, ""].join(
      "\n"
    )
  );
  console.log(
    `\n${n("ok")} of ${rows.length} as expected${n("not run") ? `, ${n("not run")} not run` : ""}. Table: ${path.join(out, "selftest.md")}`
  );
  process.exitCode = n("WRONG") ? 1 : 0;
}
if (require.main === module) main();
else module.exports = { Copy, ONE, MANY };
