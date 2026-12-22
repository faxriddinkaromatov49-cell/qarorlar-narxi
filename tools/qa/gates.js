"use strict";
/* The checks behind gates G1..G10 (contract, section 4) and the extra check E1.
   Every check writes what it found with run.put(gate, check, status, page, note). Status: PASS, FAIL, SKIP or WARN.
   WARN never changes the result of a gate: it is something a person should look at. */
const fs = require("fs"),
  path = require("path"),
  { spawnSync } = require("child_process");
const {
  get,
  waitStage,
  settle,
  typeIncome,
  inPageMs,
  png,
  sample,
  around,
  contrast,
  changed,
  hex,
  sleep,
  FONTS,
  ONLY_3D
} = require("./lib.js");

const INCOMES = ["4 021 309", "5 357 000", "10 000 000", "1 000 000", "abc"]; // named in gate G8
/* Triangles: the three hundred small cars of the export scene are about 130 000, drawn as instances in a few calls and only while they
   move; the other scenes stay below 80 000. Sharpness on phones: up to 2, the scene steps down by itself when frames are slow (core.js). */
const LIMIT = { calls: 60, triangles: 140000, dprDesk: 2, dprPhone: 2, text: 4.5, large: 3, mark: 3, jump: 0.002 };
const FACTS_OK = "DATA va barcha eski matnlar o'zgarmagan (ikkala tilda)";
const CODE_TABLE = "/mnt/project-files/holatlar/kod_jadvali.csv";
const TEXT_FILE = /\.(html?|m?js|cjs|css|md|txt|json|csv|svg|xml|py|rs|toml|sh|ya?ml|lock)$/i;

const list = (a, n = 4) => a.slice(0, n).join("; ") + (a.length > n ? `; and ${a.length - n} more` : "");
const uniq = (a) => [...new Set(a)];
const inPage = (s, f, a) => s.page.evaluate(f, a);
/* Scrolls and gives the page two frames to react (on phones the header slides away). */
const goTo = (s, y) =>
  inPage(
    s,
    (y) => {
      scrollTo({ top: y, left: 0, behavior: "instant" });
      return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
    },
    y
  );
/* Opens or closes everything that folds, and waits until that is on the screen: a fold-out may open with a transition. */
const foldOuts = (s, open) =>
  inPage(
    s,
    async (open) => {
      document.querySelectorAll("details").forEach((d) => {
        d.open = open;
      });
      document.querySelectorAll(`.tl-btn[aria-expanded='${!open}']`).forEach((b) => b.click());
      const frame = () => new Promise((r) => requestAnimationFrame(() => r()));
      await frame();
      await frame();
      document.getAnimations().forEach((a) => {
        if (a.effect && Number.isFinite(a.effect.getComputedTiming().endTime)) a.finish();
      });
      await frame();
      await frame();
    },
    open
  );
/* put(check, isBad, whatIsWrong, proofWhenGood) */
const teller = (run, gate, page) => (check, bad, note, good) =>
  run.put(gate, check, bad ? "FAIL" : "PASS", page, bad ? note : good);

/* ================= G1 and E1: facts ================= */
async function facts(run) {
  const put = (check, status, note) => run.put("G1", check, status, "", note);
  if (!fs.existsSync(path.join(run.root, "tools/check_facts.js")))
    return put("facts", "SKIP", `tools/check_facts.js is not in ${run.root}`);

  const web = await get(run.base + "app.js"),
    mine = fs.readFileSync(path.join(run.root, "app.js"));
  if (web.status === 200 && web.buf.equals(mine)) put("served", "PASS", "the served app.js is the checked file");
  else
    put(
      "served",
      "FAIL",
      `${run.base} serves another app.js than ${run.root} (${web.buf.length} and ${mine.length} bytes): the checked file is not the file readers get`
    );

  const r = spawnSync(process.execPath, ["tools/check_facts.js", run.ref], { cwd: run.root, encoding: "utf8" });
  if (r.status !== 0 && /invalid object name|not a git repository|unknown revision|bad revision|does not exist/.test(r.stderr))
    return put(
      "facts",
      "SKIP",
      `git does not know "${run.ref}" here, so there is nothing to compare with (fetch it, or pass --ref COMMIT)`
    );
  const lines = r.stdout.trim().split("\n"),
    good = r.status === 0 && r.stdout.includes(FACTS_OK);
  if (good) put("facts", "PASS", `"${lines.at(-1)}" ${lines.at(-2) || ""}`);
  else
    put(
      "facts",
      "FAIL",
      list(
        lines.filter((l) => /FAIL/.test(l)),
        5
      ) ||
        (r.stderr || r.stdout).trim().split("\n").at(-1) ||
        `exit code ${r.status}`
    );

  const old = spawnSync("git", ["show", `${run.ref}:app.js`], { cwd: run.root, maxBuffer: 1 << 26 });
  if (old.status === 0 && old.stdout.equals(mine))
    put(
      "baseline",
      "WARN",
      `${run.ref} already holds this exact app.js, so the comparison proves nothing: pass --ref with a commit from before the redesign`
    );
}
function delay(run) {
  const put = (status, note) => run.put("E1", "delay", status, "", note);
  if (!fs.existsSync(path.join(run.root, "tools/check_delay.js")))
    return put("SKIP", `tools/check_delay.js is not in ${run.root}`);
  if (!fs.existsSync(CODE_TABLE)) return put("SKIP", `the code table is not on this machine (${CODE_TABLE})`);
  const r = spawnSync(process.execPath, ["tools/check_delay.js", CODE_TABLE], { cwd: run.root, encoding: "utf8" }),
    lines = (r.stdout || "").trim().split("\n");
  put(
    r.status === 0 ? "PASS" : "FAIL",
    r.status === 0 ? lines.at(-1) : list(lines.filter((l) => /^FAIL/.test(l))) || (r.stderr || "").trim().split("\n").at(-1)
  );
}

/* ================= G2: anonymity ================= */
function readPatterns(run) {
  const out = [];
  for (const file of run.patternFiles)
    fs.readFileSync(file, "utf8")
      .split("\n")
      .forEach((line, i) => {
        line = line.trim();
        if (!line || line.startsWith("#")) return;
        const name = `${path.basename(file)} line ${i + 1}`;
        try {
          out.push({ name, re: new RegExp(line, "i") });
        } catch (e) {
          run.put("G2", "patterns", "FAIL", "", `${name} is not a valid regular expression`);
        }
      });
  return out;
}
function publishedFiles(root) {
  // GitHub Pages publishes every tracked file; new files that git does not ignore come next
  const g = spawnSync("git", ["ls-files", "-co", "--exclude-standard", "-z"], {
    cwd: root,
    encoding: "utf8",
    maxBuffer: 1 << 26
  });
  if (g.status === 0 && g.stdout)
    return uniq(g.stdout.split("\0").filter(Boolean)).filter((f) => fs.existsSync(path.join(root, f)));
  const out = [],
    walk = (dir) =>
      fs.readdirSync(path.join(root, dir), { withFileTypes: true }).forEach((e) => {
        if (/^(\.git|node_modules|target)$/.test(e.name)) return;
        const p = path.join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else if (e.isFile()) out.push(p);
      });
  walk("");
  return out;
}
async function anonymity(run) {
  const patterns = readPatterns(run);
  if (!patterns.length) return run.put("G2", "patterns", "FAIL", "", "the pattern list is empty, so nothing was checked");
  // The found words are not printed: the report may travel further than the site.
  const search = (check, text, where, withLine) =>
    patterns
      .filter((p) => p.re.test(text))
      .map((p) => {
        const row = withLine ? text.split("\n").findIndex((l) => p.re.test(l)) + 1 : 0;
        run.put("G2", check, "FAIL", "", `${where}${row ? ` line ${row}` : ""} matches ${p.name}`);
      }).length;

  let hits = 0;
  const files = publishedFiles(run.root);
  for (const f of files) {
    const isText = TEXT_FILE.test(f) || !path.extname(f);
    hits +=
      search("files", f, `the file name ${f}`) +
      search("files", fs.readFileSync(path.join(run.root, f)).toString(isText ? "utf8" : "latin1"), f, isText);
  }
  if (!hits) run.put("G2", "files", "PASS", "", `${files.length} published files, with their names and picture metadata`);

  const origin = new URL(run.base).origin,
    urls = new Set(["index.html", "app.js", "LICENSE.md"].map((f) => run.base + f));
  let read = 0;
  hits = 0;
  for (const s of run.lab.sessions)
    for (const u of s.urls) if (u.startsWith(origin) && /\.(html?|m?js|css|md)(\?|$)/i.test(u)) urls.add(u.split("?")[0]);
  for (const u of urls) {
    const r = await get(u);
    if (r.status === 200) {
      read++;
      hits += search("served", r.buf.toString("utf8"), "served " + u.slice(run.base.length), true);
    }
  }
  if (!hits) run.put("G2", "served", "PASS", "", `${read} files as the server sends them`);

  hits = 0;
  for (const [where, text] of run.rendered) hits += search("rendered", text, `the finished page (${where})`);
  if (run.rendered.length && !hits)
    run.put("G2", "rendered", "PASS", "", `the finished page: ${uniq(run.rendered.map((r) => r[0])).join(", ")}`);
  if (patterns.length < 2)
    run.put(
      "G2",
      "coverage",
      "WARN",
      "",
      "the list knows only the OSF id. Author, paper title and journal are NOT checked until you pass them with --patterns PRIVATE_FILE (never write them into the repo)"
    );
}

/* ================= G3 and G4: a reader's walk through the whole page ================= */
const DASHES = /^[\u2014\u2013\-\s\u2009]+$/; // what a plate shows when the income is not a number
async function words(s, run, state) {
  if (!run.on("G4")) return;
  const put = teller(run, "G4", s.id),
    r = await inPage(s, () => ({ bad: __qa.badWords(), plates: __qa.plates() }));
  put("words", r.bad.out.length, `${state}: ${list(uniq(r.bad.out))}`);
  for (const p of r.plates) {
    const why = p.missing ? "is missing" : !p.text ? "is empty" : !p.shown ? `cannot be seen (opacity ${p.op})` : "";
    put("plates", why, `${state}: plate ${p.id} ${why}`);
  }
}
async function walk(s, run) {
  const { spec } = s,
    on3d = spec.three === "force";
  if (!on3d) await s.page.waitForFunction(() => __qa.plates().every((p) => p.shown), null, { timeout: 12000 }).catch(() => {}); // the plates drop in during the first seconds
  await words(s, run, "as loaded");
  const height = await inPage(s, () => document.documentElement.scrollHeight);
  for (let y = 0; y < height; y += Math.round(spec.h * 0.8)) {
    await goTo(s, y);
    await sleep(45);
  }

  if (on3d && run.stage.road && run.on("G3")) {
    const r = await toRoad(s);
    teller(run, "G3", s.id)("stage", r !== "ok", r);
  }
  await foldOuts(s, true);
  await inPage(s, () => {
    document.querySelectorAll("#chart-share .hit").forEach((c) => c.focus());
    if (document.activeElement) document.activeElement.blur();
  });
  const terms = await inPage(s, () => document.querySelectorAll("button.gl").length);
  for (let i = 0; i < terms; i++) {
    const bad = await inPage(
      s,
      (i) => {
        document.querySelectorAll("button.gl")[i].click();
        return __qa.badWords().out;
      },
      i
    );
    if (bad.length) run.put("G4", "words", "FAIL", s.id, `explanation ${i + 1} open: ${list(bad)}`);
  }
  await words(s, run, "everything open");
  const say = async (code) => {
    await inPage(
      s,
      (c) => {
        const b = document.querySelector(`.lang button[data-lang='${c}']`);
        if (b) b.click();
      },
      code
    );
    await sleep(200);
    if (on3d && spec.manual) await inPage(s, () => __qnStage.hero.tick(16));
  };
  await say(spec.lang === "uz" ? "en" : "uz");
  await words(s, run, "after switching the language");
  await say(spec.lang);
  await goTo(s, 0);
  for (const v of ["abc", "1000000", "7000000"]) {
    await typeIncome(s, v);
    await words(s, run, `income "${v}"`);
  }
  if (on3d) {
    await settle(s);
    if (run.on("G4")) await paintedWords(s, run);
  }

  if (run.on("G3")) {
    const lost = await inPage(s, async () => {
      const seen = () => [...document.images].filter((i) => i.checkVisibility()),
        end = performance.now() + 9000;
      while (performance.now() < end && seen().some((i) => !i.complete)) await new Promise((r) => setTimeout(r, 100));
      return seen()
        .filter((i) => !i.complete || !i.naturalWidth)
        .map((i) => i.currentSrc || i.src);
    });
    teller(run, "G3", s.id)(
      "pictures",
      lost.length,
      `pictures that did not load: ${list(lost.map((u) => u.replace(run.base, "")))}`
    );
  }
}
/* Words the stage painted into its textures. They are not in the DOM, so the harness listens to fillText(). */
async function paintedWords(s, run) {
  const p = await inPage(s, () => {
    const known = [],
      texts = typeof T === "object" ? T : {};
    for (const l of ["uz", "en"]) {
      for (const v of Object.values(texts[l] || {})) known.push(typeof v === "string" ? v : JSON.stringify(v) || "");
      for (let n = 1; n <= 40; n++) known.push(typeof dur === "function" ? dur(n, 0, l) : QN.yearLabel(n));
    }
    QN.delay().forEach((d) => known.push(d.name, d.label, String(d.end)));
    for (let y = QN.tl.from; y <= QN.tl.to; y++) known.push(String(y));
    const all = known.join("\n").toLowerCase(),
      said = __qa.painted.map((t) => t.trim()).filter(Boolean);
    return { said, bad: said.filter((t) => __qa.badWord(t)), strange: said.filter((t) => !all.includes(t.toLowerCase())) };
  });
  const q = (a) =>
    list(
      a.map((t) => `"${t}"`),
      6
    );
  teller(run, "G4", s.id)(
    "painted",
    p.bad.length,
    `painted into the 3D scene: ${q(p.bad)}`,
    p.said.length ? `the 3D scene paints ${q(p.said)}` : "the 3D scene paints no words"
  );
  if (p.strange.length)
    run.put(
      "G4",
      "painted-source",
      "WARN",
      s.id,
      `painted into the 3D scene, but not a text of the page (hard rule 2): ${q(p.strange)}`
    );
}
/* Reads the logs of every page opened in this run, also of pages opened for other gates. */
function logs(run) {
  const origin = new URL(run.base).origin,
    outside = (u) => /^https?:/.test(u) && !u.startsWith(origin),
    short = (u) => u.replace(run.base, "").slice(0, 110);
  const online = run.lab.fonts.size > 0;
  run.fontsOk = online;
  for (const s of run.lab.sessions) {
    const put = teller(run, "G3", s.id),
      roadGap = (t) => !run.stage.road && /\/js\/stage\/road\.js|3D off: road/.test(t);
    const noNet = (x) => !online && outside(x.url) && !/^HTTP/.test(x.why); // no way out of this machine at all: not the site's fault
    const failed = [...s.failed, ...s.bad].filter((x) => !roadGap(x.url)),
      lost = failed.filter(noNet),
      real = failed.filter((x) => !noNet(x));
    const said = s.console
      .filter((m) => m.type === "error" && !roadGap(m.url) && !(lost.length && outside(m.url)))
      .map((m) => m.text.slice(0, 160) + (m.url ? ` (${short(m.url)})` : ""));
    const all = uniq([...s.errors.map((e) => "uncaught: " + e.slice(0, 160)), ...said]);
    put("console", all.length, list(all));
    run.count("requests", s.ok);
    put("requests", real.length, list(uniq(real.map((x) => `${short(x.url)}: ${x.why}`))));
    const hosts = uniq([...lost.map((x) => x.url), ...[...s.waiting].filter((u) => FONTS.test(u))].map((u) => new URL(u).host));
    if (hosts.length)
      run.put("G3", "network", "WARN", s.id, `no answer from ${hosts.join(", ")}, so this page was measured with fallback fonts`);
    if ([...s.bad, ...s.failed].some((x) => roadGap(x.url)))
      run.put(
        "G3",
        "road",
        "SKIP",
        s.id,
        "js/stage/road.js does not exist yet (HTTP 404), so the time-road half of the 3D pages could not be checked"
      );
    const warned = uniq(
      s.console
        .filter((m) => m.type === "warning" && !/GL Driver Message|GPU stall|\.WebGL-/.test(m.text) && !roadGap(m.text))
        .map((m) => m.text.slice(0, 160))
    );
    if (warned.length) run.put("G3", "warnings", "WARN", s.id, list(warned));
  }
}

/* ================= G5: layout ================= */
/* Does hiding these lines of text change the picture inside the box? If not, they are not painted there. */
async function paints(s, box, lines) {
  const clip = { x: Math.max(0, box.x), y: Math.max(0, box.y), width: Math.max(1, box.w), height: Math.max(1, box.h) };
  const a = png(await s.page.screenshot({ clip }));
  await inPage(s, (l) => __qa.hide(l), lines);
  const b = png(await s.page.screenshot({ clip }));
  await inPage(s, () => __qa.unhide());
  return changed(a, b) > 0.01;
}
async function layout(s, run, id) {
  const { width: vw, height: vh } = s.page.viewportSize(),
    on3d = s.spec.three === "force",
    put = teller(run, "G5", id);
  const crop = (name, x, y, w, h) => {
    x = Math.max(0, x);
    y = Math.max(0, y);
    return run.keep(s, `${name} ${id}`, { x, y, width: Math.min(w, vw - x), height: Math.min(h, vh - y) });
  };
  const pay = (v) => inPage(s, (v) => QN.setPay(v === undefined ? DATA.gdpPcMonthlyUZS : v), v);
  const states = [
    [
      "",
      async () => {
        await foldOuts(s, false);
        await pay();
      }
    ],
    ["income 1 000 000: ", () => pay(1000000)],
    ["income empty: ", () => pay("")],
    [
      "everything open: ",
      async () => {
        await pay();
        await foldOuts(s, true);
      }
    ]
  ];
  for (const [state, enter] of states) {
    await enter();
    await goTo(s, 0);
    await sleep(60);
    const r = await inPage(s, () => __qa.layout());
    put("scroll", r.slid > 0, `${state}the page slides ${r.slid} px sideways (${list(uniq(r.wide), 3)})`);
    put("outside", r.outside.length, state + list(r.outside));
    put("cut", r.cut.length || r.field.length, state + list([...r.cut, ...r.field.map((t) => t + " does not fit its field")]));
    if (r.dots.length)
      run.put(
        "G5",
        "shortened",
        "WARN",
        id,
        `${r.dots.length} lines end in "…"; the full text is in a title: ${list(r.dots, 2)}`
      );

    const both = []; // two texts share space: a defect only when both are really painted there
    for (const p of r.pairs.slice(0, 10)) {
      await goTo(s, Math.max(0, p.y - vh / 2));
      const y = p.y - (await inPage(s, () => scrollY)),
        box = { x: p.x, y, w: p.w, h: p.h };
      if ((await paints(s, box, [p.a])) && (await paints(s, box, [p.b]))) {
        both.push(p.say);
        await crop("overlap", p.x - 60, y - 40, p.w + 120, p.h + 80);
      }
    }
    put("overlap", both.length, state + list(both));
    if (!state) await covered(s, put, crop, state, vh, true);
    else if (state.startsWith("everything")) await covered(s, put, crop, state, vh, on3d);
  }
}
/* Text that lies under something else at every scroll position. nearStage = only the screens around the two 3D boxes: elsewhere the
   page with 3D is the same as the page without it, which has its own pass. */
async function covered(s, put, crop, state, vh, nearStage) {
  const seen = new Map(),
    look = () => inPage(s, () => __qa.inView({ light: true }));
  const parts = await inPage(
    s,
    (near) => {
      __qa.measuring(true);
      const at = (q, up) => {
        const e = document.querySelector(q),
          r = e && e.getBoundingClientRect();
        return r && r.height ? [[Math.max(0, r.top + scrollY - up), r.bottom + scrollY + innerHeight / 2]] : [];
      };
      const road = document.querySelector("#stage-road");
      return near
        ? [...at(".hero", 1e6), ...(road && road.offsetHeight ? at("#stage-road", innerHeight / 2) : [])]
        : [[0, document.documentElement.scrollHeight]];
    },
    nearStage
  );
  for (const [from, to] of parts)
    for (let y = from; y < to; y += Math.round(vh * 0.55)) {
      await goTo(s, y);
      for (const l of await look()) if (!l.cut && (!seen.has(l.key) || (l.hit && !seen.get(l.key).hit))) seen.set(l.key, l);
    }
  const lost = [];
  for (const l of [...seen.values()].filter((l) => !l.hit).slice(0, 8)) {
    await goTo(s, Math.max(0, l.top - vh / 2));
    const now = (await look()).find((q) => q.key === l.key);
    if (now && !now.hit && !(await paints(s, now, [now.i]))) {
      lost.push(`"${l.text.slice(0, 40)}" (${l.sel}) under ${now.by}`);
      await crop("covered", now.x - 40, now.y - 40, now.w + 80, now.h + 80);
    }
  }
  await inPage(s, () => __qa.measuring(false));
  put("covered", lost.length, state + list(lost));
}

/* ================= G6: contrast ================= */
/* The colour of a text comes from its style; the ground comes from the rendered pixels with every letter hidden. So plain
   colours, gradients, photos, see-through panels and the 3D picture are all measured the same way. */
async function screenOf(s, within) {
  const see = () => inPage(s, (within) => ({ lines: __qa.inView({ within }), marks: within ? [] : __qa.marks() }), within);
  const spot = (q) => [q.key || q.sel, ...[q.x, q.y, q.w, q.h].map(Math.round)].join();
  let best = null;
  for (let attempt = 0; attempt < 4; attempt++) {
    if (attempt) await inPageMs(s, 300);
    const before = await see();
    const hidden = await inPage(s, () => {
      __qa.hideLetters(true);
      return __qa.rgba(getComputedStyle(document.querySelector("h1") || document.body).webkitTextFillColor)[3] === 0;
    });
    if (!hidden) throw new Error("the letters could not be hidden, so contrast cannot be measured");
    const img = png(await s.page.screenshot());
    await inPage(s, () => __qa.hideLetters(false));
    const after = await see();
    // Judge only what stood at the same place before and after the picture was taken. If something moved, take another picture.
    const stayed = (k) => {
      const at = new Set(after[k].map(spot));
      return before[k].filter((q) => at.has(spot(q)));
    };
    const shot = { img, lines: stayed("lines"), marks: stayed("marks"), all: before.lines };
    if (!best || shot.lines.length > best.lines.length) best = shot;
    if (shot.lines.length === before.lines.length) break;
  }
  return best;
}
const isLarge = (l) => l.size >= 24 || (l.size >= 18.66 && l.weight >= 700);
function judge(run, id, img, lines, done) {
  for (const l of lines) {
    if (!l.hit || l.cut || l.disabled || (done.has(l.key) && !l.stuck)) continue;
    const m = sample(img, l, l.rgb, l.a);
    if (!m) continue;
    done.add(l.key);
    const p = l.on === "image" ? m.worst : m.common; // over a picture the worst spot counts
    run.pairs.push({
      c: p.c,
      typical: m.middle.c,
      need: isLarge(l) ? LIMIT.large : LIMIT.text,
      text: l.text,
      sel: l.sel,
      fg: hex(p.fg),
      bg: hex(p.bg),
      on: l.on,
      where: id,
      box: [l.x, l.y, l.w, l.h].map(Math.round)
    });
  }
}
async function contrastPage(s, run, id) {
  // the whole page, one screen at a time
  const done = new Set(),
    seen = new Set(),
    vh = s.page.viewportSize().height;
  await foldOuts(s, true);
  const height = await inPage(s, () => {
    __qa.measuring(true);
    return document.documentElement.scrollHeight;
  });
  for (let y = 0; y < height; y += Math.round(vh * 0.75)) {
    await goTo(s, y);
    await inPage(s, () => {
      // pictures on this screen must be there before pixels are read
      const near = [...document.images].filter((i) => {
        const r = i.getBoundingClientRect();
        return r.width && r.bottom > 0 && r.top < innerHeight;
      });
      return Promise.race([
        Promise.all(near.map((i) => i.decode().catch(() => {}))),
        new Promise((r) => setTimeout(r, 4000))
      ]).then(() => 1);
    });
    const { img, lines, marks, all } = await screenOf(s);
    judge(run, id, img, lines, done);
    all.filter((l) => l.hit && !l.cut && !l.disabled).forEach((l) => seen.add(l.key));
    for (const m of marks) {
      // the ground right around the mark; a ring of 1 to 3 px that sets the mark off counts as ground
      let best = null;
      for (let gap = 1; gap <= m.gap; gap++) {
        const bg = around(img, m, gap),
          fg = bg && m.rgb.map((c, k) => c * m.a + bg[k] * (1 - m.a));
        if (bg && (!best || contrast(fg, bg) > best.c)) best = { c: contrast(fg, bg), fg, bg };
      }
      if (!best) continue;
      const { c, fg, bg } = best;
      run.pairs.push({
        c,
        typical: c,
        need: LIMIT.mark,
        text: "(chart mark)",
        sel: m.sel,
        fg: hex(fg),
        bg: hex(bg),
        on: "mark",
        where: id
      });
    }
  }
  await inPage(s, () => __qa.measuring(false));
  // A page that keeps moving could leave texts unmeasured. That must not look like a pass.
  run.put(
    "G6",
    "coverage",
    seen.size && done.size >= 0.97 * seen.size ? "PASS" : "SKIP",
    id,
    `${done.size} of ${seen.size} visible lines of text measured`
  );
}
const HERO = ".hero, #stage-hero";
async function contrastNow(s, run, state, within) {
  // one screen, as it is
  await inPage(s, () => __qa.measuring(true));
  const { img, lines } = await screenOf(s, within);
  await inPage(s, () => __qa.measuring(false));
  judge(run, state ? `${s.id}, ${state}` : s.id, img, lines, new Set());
  run.count("over3d", lines.filter((l) => l.on === "image").length);
}
const contrastPoster = (s, run) => contrastNow(s, run, "", HERO); // what a reader sees while 3D is still loading
async function contrastStage(s, run) {
  // the first screen with 3D behind it, in several states of the scene, and the time road
  const one = (state) => contrastNow(s, run, state, HERO);
  await goTo(s, 0);
  if ((await inPage(s, () => __qnStage.hero.state().view)) === "intro") await one("first 3D frame");
  await settle(s);
  await one("at rest");
  await run.save(s, `${s.id} at rest`);
  if (s.spec.w < 700) {
    await goTo(s, Math.round(s.spec.h * 0.7));
    await sleep(80);
    await one("scrolled down");
    await goTo(s, 0);
  }
  await inPage(s, () => QN.setPay(1000000));
  await settle(s);
  await one("income 1 000 000");
  await inPage(s, () => QN.setPay(DATA.gdpPcMonthlyUZS));
  await settle(s);
  if (run.stage.road && (await toRoad(s)) === "ok") await contrastNow(s, run, "time road");
  await goTo(s, 0);
}
/* Scrolls to the time road and waits until its scene is up. */
async function toRoad(s) {
  const y = await inPage(s, () => {
    const e = document.querySelector("#stage-road");
    return e ? e.getBoundingClientRect().top + scrollY : -1;
  });
  if (y < 0) return "there is no #stage-road on the page";
  await goTo(s, Math.max(0, y - 80));
  const r = await waitStage(s, "road");
  if (r === "ok" && s.spec.manual) await inPage(s, () => __qnStage.road.tick(4000));
  return r;
}
function contrastVerdict(run) {
  const weak = (p) => p.c < p.need - 0.005,
    best = new Map();
  for (const p of run.pairs) {
    const k = [p.sel, p.fg, p.on].join(),
      q = best.get(k);
    if (!q || p.c / p.need < q.c / q.need) best.set(k, p);
  }
  run.worst = [...best.values()].sort((a, b) => a.c / a.need - b.c / b.need);
  for (const [check, on] of [
    ["text", ["flat", "gradient"]],
    ["image", ["image"]],
    ["marks", ["mark"]]
  ]) {
    const all = run.pairs.filter((p) => on.includes(p.on)),
      sorted = run.worst.filter((p) => on.includes(p.on)),
      bad = sorted.filter(weak);
    if (!all.length) continue;
    const say = (p) => `${p.c.toFixed(2)}:1 (needs ${p.need}) "${p.text.slice(0, 30)}" ${p.sel} ${p.fg} on ${p.bg}, ${p.where}`,
      low = sorted[0];
    teller(run, "G6", "")(
      check,
      bad.length,
      list(bad.map(say), 3),
      `${all.length} measured, lowest ${low.c.toFixed(2)}:1 where ${low.need}:1 is needed (${low.sel})`
    );
  }
}

/* ================= G7: keyboard ================= */
/* Presses Tab from the top of the page to the end. The ring is looked for on the screen itself for the first `pixels` controls;
   for the others a yellow outline in the styles is enough, and only when there is none (a chart point may show a stroke) the screen decides. */
async function tabThrough(s, pixels, stop) {
  const { page } = s,
    { width: vw, height: vh } = page.viewportSize(),
    seen = new Map(),
    noRing = [];
  let away = 0,
    extra = 0;
  const want = await inPage(s, () => {
    // start before the first control: a focused element that disappears leaves its place behind
    document.documentElement.style.scrollBehavior = "auto";
    scrollTo({ top: 0, behavior: "instant" });
    const a = document.createElement("span");
    a.tabIndex = -1;
    document.body.prepend(a);
    a.focus({ preventScroll: true });
    a.remove();
    return __qa.controls();
  });
  const ringDots = async (clip, ring) => {
    const img = png(await page.screenshot({ clip })),
      at = new Uint8Array(img.w * img.h);
    for (let i = 0; i < at.length; i++) {
      const o = i * img.bpp;
      at[i] = Math.abs(img.px[o] - ring[0]) + Math.abs(img.px[o + 1] - ring[1]) + Math.abs(img.px[o + 2] - ring[2]) < 60 ? 1 : 0;
    }
    return at;
  };
  for (let n = 0; n < want.length + 60; n++) {
    await page.keyboard.press("Tab");
    const f = await inPage(s, () => __qa.focused());
    if (f.none) {
      if (++away > 1) break;
      continue;
    }
    away = 0;
    if (f.i < 0) {
      if (++extra > 40) break;
      continue;
    } // a scroll box or something else that may take focus
    if (seen.has(f.i)) break;
    seen.set(f.i, f);
    let ring = f.outline.style !== "none" && f.outline.width >= 2 && f.outline.rgb.every((c, k) => Math.abs(c - f.ring[k]) < 12);
    if (seen.size <= pixels || !ring) {
      // yellow dots that are there with focus and gone without it
      const x = Math.max(0, f.x - 10),
        y = Math.max(0, f.y - 10),
        clip = { x, y, width: Math.min(vw, f.x + f.w + 10) - x, height: Math.min(vh, f.y + f.h + 10) - y };
      ring = false;
      if (clip.width > 2 && clip.height > 2) {
        const a = await ringDots(clip, f.ring);
        await inPage(s, () => {
          __qa.back = document.activeElement;
          __qa.back.blur();
        });
        const b = await ringDots(clip, f.ring);
        await inPage(s, () => __qa.back.focus({ preventScroll: true }));
        let fresh = 0;
        for (let i = 0; i < a.length; i++) if (a[i] && !b[i]) fresh++;
        ring = fresh >= Math.max(24, 0.4 * f.edge);
      }
    }
    if (!ring) noRing.push(`"${f.text}" (${f.sel})`);
    if (stop && (await inPage(s, (q) => document.activeElement.matches(q), stop))) break;
  }
  return { want, seen, noRing };
}
async function keyboard(s, run) {
  const { page, spec } = s,
    put = teller(run, "G7", s.id),
    name = (c) => `"${c.text}" (${c.sel})`;
  if (spec.three === "force") {
    // only the first screen: below it the page is the same as without 3D
    const r = await tabThrough(s, 99, "#chips button:last-of-type"),
      need = await inPage(s, () => __qa._controls.map((e) => !!e.closest("header, #calc"))),
      miss = r.want.filter((c, i) => need[i] && !r.seen.has(i));
    put("reach", miss.length, `not reachable with Tab: ${list(miss.map(name))}`, `${r.seen.size} controls up to the calculator`);
    return put("ring", r.noRing.length, `no yellow focus ring on the screen: ${list(r.noRing)}`);
  }
  const reach = (r, when) => {
    const miss = r.want.filter((c, i) => !r.seen.has(i));
    put("reach", miss.length, `${when}not reachable with Tab: ${list(miss.map(name))}`, `${r.seen.size} controls`);
  };
  const first = await tabThrough(s, spec.w > 700 ? 999 : 20);
  reach(first, "");
  put(
    "ring",
    first.noRing.length,
    `${first.noRing.length} controls without a yellow focus ring on the screen: ${list(first.noRing)}`
  );

  const press = async (sel, key) => {
    await page.focus(sel);
    await page.keyboard.press(key);
    await sleep(150);
  };
  const lang = () =>
    inPage(s, () => ({
      html: document.documentElement.lang,
      qn: QN.state().lang,
      title:
        document.querySelector("#h1").textContent.trim() ===
        QN.t("hero_h1")
          .replace(/<[^>]+>/g, "")
          .trim()
    }));
  const mine = spec.lang,
    other = mine === "uz" ? "en" : "uz",
    right = (l, code) => l.html === code && l.qn === code && l.title;
  await press(`.lang button[data-lang='${other}']`, "Enter");
  const there = await lang();
  await press(`.lang button[data-lang='${mine}']`, "Space");
  const back = await lang();
  put(
    "language",
    !right(there, other) || !right(back, mine),
    `the language buttons do not work with the keyboard: Enter gives "${there.html}", Space gives "${back.html}"`,
    "Enter and Space switch the language"
  );

  const now = () => inPage(s, () => ({ months: QN.state().months, plate: __qa.plates()[0].text })); // does it react? Whether the plate is right is for G8.
  await typeIncome(s, "10000000");
  const typed = await now(),
    want1 = await expected(s, "10000000");
  await press("#chips button:first-of-type", "Enter");
  const chip = await now(),
    want2 = await expected(s, null);
  put(
    "calculator",
    !same(typed.months, want1.months) || !same(chip.months, want2.months) || typed.plate === chip.plate,
    `the calculator does not follow the keyboard: typing 10 000 000 shows "${typed.plate}", then Enter on the first chip shows "${chip.plate}"`,
    `typing gives "${typed.plate}", Enter on a chip gives "${chip.plate}"`
  );
  if (
    await inPage(s, () => {
      const d = document.querySelector(".hero details");
      if (d) d.open = false;
      return !!d;
    })
  ) {
    await press(".hero details summary", "Enter");
    put(
      "details",
      !(await inPage(s, () => document.querySelector(".hero details").open)),
      "Enter does not open the first fold-out",
      "Enter opens a fold-out"
    );
  }
  await foldOuts(s, true); // now also the links inside the fold-outs
  const all = await tabThrough(s, 0);
  reach(all, "with every fold-out open, ");
  put(
    "ring",
    all.noRing.length,
    `with every fold-out open, ${all.noRing.length} controls without a yellow focus ring: ${list(all.noRing)}`
  );
}

/* ================= G8: calculator ================= */
/* What the plates must show: computed here from DATA and the page's own texts, never read from the plate, never hard-coded. */
const expected = (s, typed) =>
  inPage(
    s,
    (typed) => {
      const raw = typed === null ? document.querySelector("#pay").value : typed,
        pay = parseInt(raw.replace(/\D/g, ""), 10),
        cap = QN.state().cap;
      const strip = (h) => {
        const d = document.createElement("div");
        d.innerHTML = h;
        d.querySelectorAll("small").forEach((x) => x.remove());
        return d.textContent.replace(/\s+/g, " ").trim();
      };
      const bad = !pay || pay < 1000,
        months = bad ? null : DATA.cobaltPriceUZS / pay,
        over = !bad && months > cap,
        whole = bad ? 0 : Math.max(1, Math.round(months));
      return {
        bad,
        over,
        months,
        monthsMY: DATA.sagaYearsMY * 12,
        squares: bad ? 0 : Math.min(Math.ceil(months), cap),
        my: strip(QN.t("res_my")),
        msg: bad ? strip(QN.t("res_bad")) : "",
        plate: bad ? null : strip(over ? QN.t("res_over") : QN.t("res_uz")(Math.floor(whole / 12), whole % 12))
      };
    },
    typed
  );
const same = (a, b) => (a == null || b == null ? a == b : Math.abs(a - b) < 0.01);
const few = (o) =>
  JSON.stringify({
    months: Number.isFinite(o.months) ? +o.months.toFixed(2) : o.months,
    monthsMY: o.monthsMY,
    over: o.over,
    bad: o.bad
  });
async function calculator(s, run) {
  const { page, spec } = s,
    on3d = spec.three === "force",
    put = teller(run, "G8", s.id),
    far = [];
  let before = null;
  await goTo(s, 0);
  for (const text of INCOMES) {
    await typeIncome(s, text);
    const e = await expected(s, text),
      say = `income "${text}": `;
    const r = await inPage(s, () => {
      const m = document.querySelector("#pay-msg"),
        n = (q) => document.querySelectorAll(q).length;
      return {
        st: QN.state(),
        plates: __qa.plates(),
        msg: m && m.checkVisibility() ? m.textContent.trim() : "",
        cells: n("#grid-uz .cell"),
        lit: n("#grid-uz .cell.on")
      };
    });
    const [uz, my] = r.plates,
      wrong = e.bad ? !DASHES.test(uz.text || "") || r.msg !== e.msg : uz.text !== e.plate;
    run.plates.add(`${spec.lang} ${text}: ${e.bad ? "dashes" : e.plate}`);
    put(
      "plate",
      wrong,
      `${say}the plate shows "${uz.text}"${e.bad ? ` with the message "${r.msg}"` : ""}, the data gives "${e.bad ? "dashes with " + e.msg : e.plate}"`
    );
    put("plate", my.text !== e.my, `${say}the Malaysia plate shows "${my.text}", the text is "${e.my}"`);
    put(
      "bridge",
      r.st.bad !== e.bad || r.st.over !== e.over || !same(r.st.months, e.months) || !same(r.st.monthsMY, e.monthsMY),
      `${say}QN.state() is ${few(r.st)}, DATA gives ${few(e)}`
    );
    if (r.cells && !on3d) put("squares", r.lit !== e.squares, `${say}${r.lit} month squares are lit, ${e.squares} expected`);
    if (!on3d) continue;

    const st = await settle(s);
    put("rest", st.stuck || st.view !== "rest", say + (st.stuck || "the camera is not in the rest view"));
    put(
      "stage",
      !!st.bad !== e.bad || !!st.over !== e.over || (!e.bad && !same(st.months, e.months)) || !same(st.monthsMY, e.monthsMY),
      `${say}the stage is at ${few(st)}, the page at ${few(e)}`
    );
    if (Number.isFinite(st.carZ)) far.push({ m: e.bad ? 0 : e.over ? 999 : e.months, z: Math.abs(st.carZ), text }); // a stage may give no place for a car lost in the haze
    if (text !== INCOMES[0] && text !== INCOMES[2]) continue;
    const box = await stageBox(s),
      img = box && png(await page.screenshot({ clip: box }));
    if (text === INCOMES[0]) {
      before = img;
      continue;
    }
    if (before && img) {
      const c = changed(before, img);
      put(
        "picture",
        c < 0.002,
        `the 3D picture stays the same between ${INCOMES[0]} and ${INCOMES[2]}, although the car must move`,
        `${(c * 100).toFixed(1)}% of the picture changes with the income`
      );
    }
  }
  if (on3d) {
    far.sort((a, b) => a.m - b.m);
    const wrong = far.length < 3 || far.some((f, i) => i && f.z <= far[i - 1].z);
    put(
      "distance",
      wrong,
      `the car is not farther for more months: ${far.map((f) => `${f.text} at ${f.z.toFixed(1)} m`).join(", ")}`,
      `car at ${far.map((f) => f.z.toFixed(1)).join(" < ")} m`
    );
  }
  const why = await page.click("#chips button >> nth=0", { timeout: 6000 }).then(
    () => "",
    (e) =>
      (
        String(e.message)
          .split("\n")
          .find((l) => /intercepts pointer events|outside of the viewport|not visible/.test(l)) || "no answer in 6 s"
      ).trim()
  );
  put("mouse", why, `the first chip cannot be clicked: ${why.slice(0, 160)}`);
  await sleep(200);
  if (!why) {
    const e = await expected(s, null),
      g = (await inPage(s, () => __qa.plates()))[0].text;
    put("plate", g !== e.plate, `after a click on the first chip the plate shows "${g}", not "${e.plate}"`);
  }
  if (on3d) await settle(s);
}
async function stageBox(s) {
  // the part of the 3D box that is on the screen
  const v = s.page.viewportSize(),
    r = await inPage(s, () => {
      const b = document.querySelector("#stage-hero").getBoundingClientRect();
      return [b.left, b.top, b.right, b.bottom];
    });
  const x = Math.max(0, r[0]),
    y = Math.max(0, r[1]),
    w = Math.min(v.width, r[2]) - x,
    h = Math.min(v.height, r[3]) - y;
  return w > 10 && h > 10 ? { x, y, width: w, height: h } : null;
}

/* ================= G9: cost and loading of the hero ================= */
/* What was rendered between two counts. The harness counts WebGL calls itself; info().frames is only a second witness. */
function drawn(a, b) {
  const more = (k) => b.hero[k] - a.hero[k] + b.road[k] - a.road[k],
    frames = Math.max(more("frames"), (b.said || 0) - (a.said || 0)),
    draws = more("draws");
  return [frames && `${frames} frames`, draws && `${draws} draw calls`].filter(Boolean);
}
/* What the page does while nobody touches it. A last frame that comes late on a busy machine is not a loop, so noise counts
   only when it is still there in a second look. */
async function quiet(s, ms) {
  let noise = [];
  for (let look = 0; look < 2; look++) {
    const a = await inPage(s, () => __qa.counts());
    await inPageMs(s, ms);
    const b = await inPage(s, () => __qa.counts());
    noise = [
      ...drawn(a, b),
      b.rafRan > a.rafRan && `${b.rafRan - a.rafRan} animation callbacks`,
      b.rafWaiting && "an animation loop that keeps running"
    ].filter(Boolean);
    if (!noise.length) break;
  }
  return noise;
}
async function speed(s, run) {
  const put = teller(run, "G9", s.id),
    rest = await settle(s);
  put("rest", rest.stuck, rest.stuck);
  const noise = await quiet(s, 2600);
  put(
    "idle",
    noise.length,
    `at rest and untouched for 2.6 s the page still makes ${noise.join(", ")}`,
    "0 frames in 2.6 s at rest"
  );

  // Loading. Read now, before the harness changes the income: from the arrival of the 3D files until the scene rests nothing may move on the page.
  const t = await inPage(s, () => {
    const nav = performance.getEntriesByType("navigation")[0],
      paint = performance.getEntriesByName("first-contentful-paint")[0];
    return {
      load: nav.loadEventStart,
      paint: paint ? paint.startTime : null,
      live: __qa.liveAt["stage-hero"] || null,
      at: __qa.atLoad || { plates: [] },
      shifts: __qa.shifts,
      noShift: __qa.noShift,
      files: performance.getEntriesByType("resource").map((e) => [e.name, e.startTime])
    };
  });
  const big = t.files.filter((f) => ONLY_3D.test(f[0])).sort((a, b) => a[1] - b[1]),
    early = big.filter((f) => f[1] < t.load),
    three = big.find((f) => /three[^/]*\.js/i.test(f[0])) || big[0],
    file = (f) => f[0].split("/").pop().split("?")[0],
    ms = Math.round;
  put(
    "late",
    early.length || !big.length,
    big.length
      ? `asked for before the page had loaded: ${list(early.map((f) => `${file(f)} ${ms(t.load - f[1])} ms early`))}`
      : "no 3D file was requested at all",
    three && `${file(three)} asked for ${ms(three[1] - t.load)} ms after load`
  );
  if (big.length)
    put(
      "paint",
      !s.painted,
      "with the 3D files held back for 8 s the page stayed blank, so the first paint waits for 3D",
      `painted at ${ms(t.paint)} ms while the 3D files were held back`
    );
  put(
    "poster",
    t.at.poster !== "yes",
    `when the page has loaded there is no picture in the hero box yet (${t.at.poster})`,
    "poster in place at load"
  );
  const dim = t.at.plates.filter((p) => !p.shown || !p.text);
  put(
    "plates",
    dim.length || !t.at.plates.length,
    `when the page has loaded the number plates cannot be seen yet: ${dim.map((p) => `${p.id} opacity ${p.op}`).join(", ")}`,
    "plates visible at load"
  );
  put("live", !t.live, "the stage never set the class is-live on #stage-hero");
  if (t.noShift) run.put("G9", "shift", "SKIP", s.id, "this browser does not report layout shifts");
  else if (t.live && big[0]) {
    const own = t.shifts.filter((e) => !e.input),
      swap = own.filter((e) => e.t >= s.released),
      total = (l) => l.reduce((a, e) => a + e.v, 0),
      who = (l) => list(uniq(l.flatMap((e) => e.who)), 3);
    put(
      "shift",
      total(swap) >= LIMIT.jump,
      `the page jumps by ${total(swap).toFixed(3)} when 3D replaces the poster (${who(swap)})`,
      `no jump at the swap (${total(own).toFixed(3)} in total)`
    );
    if (total(own) > 0.1)
      run.put(
        "G9",
        "shift-total",
        "WARN",
        s.id,
        `total layout shift ${total(own).toFixed(3)}, 0.1 is the usual limit: ${who(own.sort((a, b) => b.v - a.v))}`
      );
  }

  // Cost of one frame at rest, with a near and a far car.
  const frame = () =>
    inPage(s, async () => {
      const h = __qnStage.hero,
        live = !QN3D.manualClock;
      if (live) h.manual(true);
      h.tick(0);
      await 0;
      const out = { info: h.info(), seen: __qa.drawn("hero").last };
      if (live) h.manual(false);
      return out;
    });
  const views = [["", await frame()]];
  await inPage(s, () => QN.setPay(1000000));
  await settle(s);
  views.push([" at 1 000 000", await frame()]);
  await inPage(s, () => QN.setPay(DATA.gdpPcMonthlyUZS));
  await settle(s);
  const most = (said, seen) =>
      views
        .map(([n, f]) => ({ n, v: Math.max(Number(f.info[said]) || 0, f.seen ? Math.round(f.seen[seen]) : 0) }))
        .sort((a, b) => b.v - a.v)[0],
    calls = most("calls", "draws"),
    tris = most("triangles", "tris"),
    one = views[0][1];
  put(
    "calls",
    !calls.v || calls.v > LIMIT.calls,
    `${calls.v} draw calls${calls.n}, ${LIMIT.calls} allowed`,
    `${calls.v} draw calls (limit ${LIMIT.calls})`
  );
  put(
    "triangles",
    !tris.v || tris.v > LIMIT.triangles,
    `${tris.v} triangles${tris.n}, ${LIMIT.triangles} allowed`,
    `${tris.v} triangles (limit ${LIMIT.triangles})`
  );
  if (one.seen && Math.abs(one.seen.draws - one.info.calls) > Math.max(3, 0.1 * one.info.calls))
    run.put(
      "G9",
      "honest",
      "WARN",
      s.id,
      `info() reports ${one.info.calls} draw calls, the harness counted ${one.seen.draws} in the same frame`
    );

  // Out of sight: no frames, even when the income changes. Back in sight: up to date.
  await goTo(s, 1e7);
  await inPageMs(s, 700);
  let off = [];
  for (const pay of [1500000, 10000000]) {
    // twice, for the same reason as in quiet()
    const a = await inPage(
      s,
      (pay) => {
        const c = __qa.counts();
        QN.setPay(pay);
        return c;
      },
      pay
    );
    await inPageMs(s, 2400);
    off = drawn(a, await inPage(s, () => __qa.counts()));
    if (!off.length) break;
  }
  put(
    "offscreen",
    off.length,
    `out of sight the stage still renders ${off.join(", ")} when the income changes`,
    "0 frames while out of sight"
  );
  await goTo(s, 0);
  await sleep(150);
  const back = await settle(s),
    want = await expected(s, null);
  put(
    "catchup",
    back.stuck || !same(back.months, want.months),
    `back in sight the stage is at ${back.months} months, the page at ${want.months}${back.stuck ? "; " + back.stuck : ""}`
  );
  await inPage(s, () => QN.setPay(DATA.gdpPcMonthlyUZS));
  await settle(s);
  if (run.stage.road && (await toRoad(s)) === "ok") {
    await inPageMs(s, 2500);
    await roadQuiet(s, put, "idle");
  }
  await goTo(s, 0);
}
/* The time road at rest: nobody touches it, so nothing may be drawn. */
async function roadQuiet(s, put, name) {
  const noise = await quiet(s, 2000);
  put(name, noise.length, `the time road at rest still makes ${noise.join(", ")}`, "the time road is quiet too");
}
async function sharpness(s, run) {
  // a screen with many pixels must not cost more than the cap
  const cap = s.spec.w < 700 ? LIMIT.dprPhone : LIMIT.dprDesk;
  const r = await inPage(s, () => {
      const c = document.querySelector("#stage-hero canvas");
      return [__qnStage.hero.info().dpr, c ? c.width / c.getBoundingClientRect().width : 0];
    }),
    v = Math.max(...r.map((x) => Number(x) || 0));
  teller(run, "G9", s.id)(
    "dpr",
    !v || v > cap + 0.02,
    `the canvas has ${v.toFixed(2)} pixels per point on a ${s.spec.dsf}x screen, ${cap} allowed`,
    `canvas at ${v.toFixed(2)}x on a ${s.spec.dsf}x screen (limit ${cap})`
  );
}

/* ================= G10: less motion, and 3D off ================= */
async function stillness(s, run, short) {
  const put = teller(run, "G10", s.id),
    mode = await inPage(s, () => QN3D.mode);
  put("mode", mode !== "static", `QN3D.mode is "${mode}", not "static"`);
  const st = await settle(s);
  await sleep(600);
  const noise = await quiet(s, 2600);
  const css = await inPage(s, () =>
    document
      .getAnimations()
      .filter((a) => a.playState === "running" && a.effect && a.effect.getComputedTiming().duration > 50)
      .map((a) => `a CSS animation on ${__qa.path(a.effect.target)}`)
  );
  put(
    "still",
    st.stuck || noise.length || css.length,
    `with reduced motion the settled page still makes ${[...noise, ...css].join(", ") || st.stuck}`,
    "0 frames in 2.6 s after settling"
  );
  if (short) return;

  const z0 = st.carZ,
    a = await inPage(s, () => {
      const zs = (__qa.zs = []);
      __qa.zt = setInterval(() => {
        const z = __qnStage.hero.state().carZ;
        if (zs.at(-1) !== z) zs.push(z);
      }, 8);
      return __qa.counts();
    });
  await inPage(s, () => QN.setPay(10000000));
  await settle(s);
  await inPageMs(s, 1500); // setPay: exactly one change, typing on a slow machine would make several
  const zs = await inPage(s, () => {
      clearInterval(__qa.zt);
      return __qa.zs;
    }),
    b = await inPage(s, () => __qa.counts());
  const n = b.hero.frames - a.hero.frames,
    between = zs.filter((z) => Math.abs(z - z0) > 1e-3 && Math.abs(z - zs.at(-1)) > 1e-3).length;
  put(
    "cut",
    n < 1 || n > 3 || between,
    n < 1
      ? "the picture does not follow the income"
      : `a new income plays ${n} frames${between ? ` and moves the car through ${between} places on the way` : ""} instead of one cut`,
    `a new income is one cut (${n} frame${n > 1 ? "s" : ""})`
  );
  const after = await quiet(s, 1500);
  put("still", after.length, `after a new income with reduced motion: ${after.join(", ")}`);
  if (run.stage.road && (await toRoad(s)) === "ok") {
    await inPageMs(s, 600);
    await roadQuiet(s, put, "still");
  }
}
function offNoThree(run) {
  for (const s of run.lab.sessions.filter((s) => s.spec.three === "off")) {
    const u = uniq(s.urls.filter((u) => ONLY_3D.test(u)));
    teller(run, "G10", s.id)(
      "off",
      u.length,
      `with ?3d=off the page still asks for ${list(u.map((x) => x.replace(run.base, "")))}`
    );
  }
}

module.exports = {
  facts,
  delay,
  anonymity,
  walk,
  logs,
  layout,
  contrastPage,
  contrastPoster,
  contrastStage,
  contrastVerdict,
  keyboard,
  calculator,
  speed,
  sharpness,
  stillness,
  offNoThree
};
