#!/usr/bin/env node
"use strict";
/* Runs the quality gates G1..G10 of the 3D redesign and writes report.md, report.json and screenshots.
   How to run and how to read the report: tools/qa/README.md */
const fs = require("fs"), os = require("os"), path = require("path"), { spawnSync } = require("child_process");
const { parseArgs, serve, normBase, get, Lab, waitStage, sleep } = require("./lib.js");
const gate = require("./gates.js");

const USAGE = `node tools/qa/run.js [options]
  --base URL       test a server that is already running (default: starts its own on a free port)
  --root DIR       the folder of the site (default: the repo this file is in)
  --out DIR        where the report goes (default: /tmp/qa-out)
  --only G3,G8     run only these gates (G1..G10, E1)
  --shots          also save full-page screenshots for people (slower)
  --strict         a skipped gate also gives exit code 1 (use before publishing)
  --ref COMMIT     what G1 compares the facts with (default: origin/main)
  --patterns FILE  more anonymity patterns, from a private file outside the repo`;
const GATES = {
  G1: "Facts and existing texts unchanged", G2: "Anonymity", G3: "No console errors, no failed requests", G4: "No broken words, no empty plate",
  G5: "Layout at 320, 390, 768, 1280, 1920 px", G6: "Text and chart contrast", G7: "Keyboard", G8: "Calculator and 3D agree",
  G9: "3D cost and loading", G10: "Reduced motion and 3D off", E1: "Extra: Study 2 years match the code table"
};
const CHECKS = {
  "G1.facts": "check_facts.js", "G1.served": "the server sends the checked file", "G1.baseline": "baseline", "E1.delay": "check_delay.js",
  "G2.files": "files of the site", "G2.served": "files from the server", "G2.rendered": "rendered text", "G2.patterns": "pattern list", "G2.coverage": "what the list covers",
  "G3.console": "console errors", "G3.requests": "failed requests", "G3.pictures": "pictures", "G3.stage": "time-road stage starts", "G3.start": "hero stage starts", "G3.road": "time-road stage", "G3.network": "outside network", "G3.warnings": "console warnings",
  "G4.words": "undefined, NaN, null in texts", "G4.plates": "number plates", "G4.painted": "words inside the 3D scene", "G4.painted-source": "source of 3D words",
  "G5.scroll": "no sideways scroll", "G5.outside": "text inside the screen", "G5.cut": "no cut text", "G5.overlap": "no text on text", "G5.covered": "no text under other things", "G5.shortened": "shortened on purpose",
  "G6.text": "text on plain ground", "G6.image": "text over 3D or pictures", "G6.marks": "chart marks",
  "G7.reach": "every control reachable", "G7.ring": "yellow focus ring visible", "G7.language": "language buttons", "G7.calculator": "calculator", "G7.details": "fold-outs",
  "G8.plate": "plate text", "G8.bridge": "QN.state()", "G8.squares": "month squares", "G8.stage": "stage state()", "G8.rest": "comes to rest", "G8.picture": "the picture follows", "G8.distance": "distance grows with months", "G8.mouse": "chip clickable",
  "G9.rest": "intro ends", "G9.idle": "no rendering at rest", "G9.calls": "draw calls", "G9.triangles": "triangles", "G9.honest": "info() is true", "G9.late": "3D files only after load", "G9.paint": "first paint before 3D", "G9.poster": "poster", "G9.plates": "plates at first paint",
  "G9.live": "is-live", "G9.shift": "no jump when 3D appears", "G9.shift-total": "total layout shift", "G9.offscreen": "no rendering out of sight", "G9.catchup": "up to date after scrolling back", "G9.dpr": "canvas sharpness cap",
  "G10.mode": "static mode", "G10.still": "no frames after settling", "G10.cut": "changes are cuts", "G10.off": "?3d=off loads no 3D file"
};
const WIDTHS = [[320, 640], [390, 844], [768, 1024], [1280, 800], [1920, 1080]];

async function main() {
  const t0 = Date.now(), opt = parseArgs(process.argv.slice(2), { base: "text", root: "text", out: "text", only: "text", shots: "flag", strict: "flag", ref: "text", patterns: "text", help: "flag" }, USAGE);
  if (opt.help) return console.log(USAGE);
  const root = path.resolve(opt.root || path.join(__dirname, "..", "..")), out = path.resolve(opt.out || "/tmp/qa-out"), only = opt.only ? opt.only.toUpperCase().split(/[,\s]+/).filter(Boolean) : Object.keys(GATES);
  const strange = only.filter((g) => !GATES[g]); if (strange.length) { console.error(`Unknown gate: ${strange.join(", ")}\n\n${USAGE}`); process.exit(2); }
  if (!fs.existsSync(path.join(root, "index.html"))) { console.error(`There is no index.html in ${root}`); process.exit(2); }
  fs.rmSync(path.join(out, "shots"), { recursive: true, force: true }); fs.mkdirSync(path.join(out, "shots"), { recursive: true });
  for (const f of ["report.md", "report.json"]) fs.rmSync(path.join(out, f), { force: true });   // an old report must never pass for a new one

  const server = opt.base ? null : await serve(root), base = opt.base ? normBase(opt.base) : server.base;
  const has = async (f) => { const r = await get(base + f).catch((e) => ({ status: 0, why: e.message })); return r.status === 200 ? true : r.status || r.why; };
  const page = await has("index.html"); if (page !== true) { console.error(`${base}index.html does not answer (${page})`); process.exit(2); }
  const stage = { hero: await has("js/stage/hero.js"), road: await has("js/stage/road.js") }, missing = stage.hero !== true; stage.road = stage.road === true;
  const lab = new Lab({ base }), rows = [], times = [], counts = {}, kept = [];
  const run = {
    root, base, lab, stage, ref: opt.ref || "origin/main", patternFiles: [path.join(__dirname, "anon-patterns.txt"), ...(opt.patterns ? [path.resolve(opt.patterns)] : [])],
    pairs: [], worst: [], plates: new Set(), rendered: [], on: (...g) => g.some((x) => only.includes(x)), count: (k, n) => { counts[k] = (counts[k] || 0) + n; },
    put: (g, check, status, where, note) => { if (only.includes(g)) rows.push({ gate: g, check, status, where: where || "", note: note || "" }); },
    save: async (s, name, o = {}) => { const f = `shots/${name.replace(/[^\w]+/g, "_")}.jpg`; await s.page.screenshot({ path: path.join(out, f), type: "jpeg", quality: 82, ...o }); kept.push(f); return f; },
    keep: async (s, name, clip) => { if (kept.filter((f) => f.startsWith("shots/FAIL")).length < 12) await run.save(s, `FAIL ${name} ${kept.length}`, { clip }).catch(() => {}); }
  };

  const jobs = [], spec = (w, h, lang, three, extra) => ({ id: `${w}x${h} ${lang} 3D ${three === "off" ? "off" : "on"}${extra && extra.tag ? " " + extra.tag : ""}`, w, h, lang, three, ...extra });
  const job = (gates, sp, work) => { if (run.on(...gates)) jobs.push({ gates: gates.filter((g) => run.on(g)), spec: sp, work }); };
  const desk = [1280, 800], phone = [390, 844];
  for (const [w, h] of [desk, phone]) for (const lang of ["uz", "en"]) job(["G3", "G4", "G8", "G10", "G2"], spec(w, h, lang, "off"), async (s) => {
    if (run.on("G2") && w === 1280) run.rendered.push([lang, await s.page.evaluate(() => document.documentElement.outerHTML)]);
    if (run.on("G3", "G4")) { await sleep(300); await gate.walk(s, run); } if (run.on("G8")) await gate.calculator(s, run);
    await s.page.evaluate(() => { document.querySelectorAll("details").forEach((d) => { d.open = false; }); scrollTo({ top: 0, behavior: "instant" }); }); await run.save(s, s.id); if (opt.shots) await people(run, s);
  });
  for (const lang of ["uz", "en"]) for (const [w, h] of WIDTHS) { const both = w === 1280 || w === 390; job(both ? ["G5", "G6"] : ["G5"], spec(w, h, lang, "off", { still: true }), async (s) => { if (run.on("G5")) await gate.layout(s, run, s.id); if (both && run.on("G6")) await gate.contrastPage(s, run, s.id); }); }
  job(["G7"], spec(...desk, "uz", "off", { still: true, tag: "keys" }), (s) => gate.keyboard(s, run)); job(["G7"], spec(...phone, "en", "off", { still: true, tag: "keys" }), (s) => gate.keyboard(s, run));
  // 3D pages: one after the other, because each one keeps every processor core busy.
  const full = [[desk, "uz", false], [phone, "en", true], [desk, "en", true], [phone, "uz", true]];
  full.forEach(([[w, h], lang, manual], i) => job(["G3", "G4", "G6", ...(i < 2 ? ["G8"] : ["G5"]), ...(i === 0 ? ["G9"] : []), ...(i === 2 ? ["G7"] : [])], spec(w, h, lang, "force", { manual }), async (s) => {
    if (i === 0 && run.on("G9")) await gate.speed(s, run);
    if (run.on("G6")) await gate.contrastStage(s, run); if (run.on("G3", "G4")) await gate.walk(s, run); if (i < 2 && run.on("G8")) await gate.calculator(s, run);
    if (i === 2 && run.on("G7")) await gate.keyboard(s, run); await s.page.evaluate(() => { document.querySelectorAll("details").forEach((d) => { d.open = false; }); scrollTo({ top: 0, behavior: "instant" }); }); if (!run.on("G6")) await run.save(s, s.id); if (opt.shots) await people(run, s);
    if (run.on("G2")) run.rendered.push([`3D scene ${lang}`, await s.page.evaluate(() => __qa.painted.join("\n"))]);
    if (i > 1 && run.on("G5")) for (const [vw, vh] of WIDTHS) { await s.page.setViewportSize({ width: vw, height: vh }); await sleep(250); await gate.layout(s, run, `${vw}x${vh} ${lang} 3D on`); }
  }));
  job(["G9"], spec(...desk, "uz", "force", { manual: true, dsf: 3, tag: "3x screen" }), (s) => gate.sharpness(s, run));
  job(["G9", "G10"], spec(...phone, "uz", "force", { motionOff: true, dsf: 3, touch: true, tag: "motion=off, 3x screen" }), async (s) => { if (run.on("G9")) await gate.sharpness(s, run); if (run.on("G10")) await gate.stillness(s, run, true); });
  job(["G10"], spec(...desk, "uz", "force", { still: true, tag: "reduced motion" }), (s) => gate.stillness(s, run));

  const work = async (j) => {
    const t = Date.now(); let s, timer;
    const stop = new Promise((_, no) => { timer = setTimeout(() => no(new Error("took longer than 150 s and was stopped")), 150000); });
    try {
      await Promise.race([stop, (async () => {
        s = await lab.open(j.spec);
        if (j.spec.three === "force") { const r = await waitStage(s); if (r !== "ok") { const nogl = /no WebGL2/.test(r); for (const g of j.gates) run.put(g, g === "G3" ? "start" : "with-3d", nogl ? "SKIP" : "FAIL", s.id, r); return; } if (run.on("G3") && j.gates.includes("G3")) run.put("G3", "start", "PASS", s.id, ""); }
        await j.work(s);
      })()]);
    } catch (e) { for (const g of j.gates) run.put(g, "ran", "FAIL", j.spec.id, `the check stopped: ${String((e && e.message) || e).split("\n")[0].slice(0, 220)}`); }
    clearTimeout(timer); if (s) await lab.close(s); times.push([j.spec.id, j.gates.join(" "), Date.now() - t]); console.log(`  ${((Date.now() - t0) / 1000).toFixed(0).padStart(4)} s  ${j.spec.id} (${j.gates.join(", ")}) ${((Date.now() - t) / 1000).toFixed(1)} s`);
  };
  console.log(`Site ${opt.base ? base : root}\nReport ${out}`);
  if (run.on("G1")) await gate.facts(run); if (run.on("E1")) gate.delay(run);
  const flat = jobs.filter((j) => j.spec.three === "off"), deep = jobs.filter((j) => j.spec.three === "force"), queue = [...flat];
  await Promise.all(Array.from({ length: Math.min(4, Math.max(1, os.cpus().length)) }, async () => { while (queue.length) await work(queue.shift()); }));
  if (missing) { const why = `3D pages not run: js/stage/hero.js is missing (${typeof stage.hero === "number" ? "HTTP " + stage.hero : stage.hero})`; for (const g of new Set(deep.flatMap((j) => j.gates))) run.put(g, "with-3d", "SKIP", "", why); }
  else for (const j of deep) await work(j);
  if (run.on("G3")) gate.logs(run); if (run.on("G10")) gate.offNoThree(run); if (run.on("G6")) gate.contrastVerdict(run); if (run.on("G2")) await gate.anonymity(run);
  const ver = Object.keys(lab.browsers).length ? (await Object.values(lab.browsers)[0]).version() : "not used"; await lab.end(); if (server) server.close();
  process.exitCode = report({ rows, only, out, opt, root, base, stage, missing, times, counts, kept, run, ver, seconds: (Date.now() - t0) / 1000 });
}
/* Pictures for people: the whole page, sharp. */
async function people(run, s) { await run.save(s, `${s.id} whole page`, { fullPage: true, quality: 75 }); }

function report({ rows, only, out, opt, root, base, stage, missing, times, counts, kept, run, ver, seconds }) {
  const git = (...a) => (spawnSync("git", a, { cwd: root, encoding: "utf8" }).stdout || "").trim(), gates = only.map((g) => {
    const mine = rows.filter((r) => r.gate === g), names = [...new Set(mine.map((r) => r.check))], checks = names.map((c) => {
      const all = mine.filter((r) => r.check === c), bad = all.filter((r) => r.status === "FAIL"), skip = all.filter((r) => r.status === "SKIP"), warn = all.filter((r) => r.status === "WARN"), status = bad.length ? "FAIL" : skip.length ? "SKIP" : warn.length ? "WARN" : "PASS";
      const pick = status === "PASS" ? all : status === "FAIL" ? bad : status === "SKIP" ? skip : warn, notes = [...new Map(pick.filter((r) => r.note).map((r) => [r.note, r])).values()];
      return { check: c, title: CHECKS[`${g}.${c}`] || (c === "with-3d" ? "pages with 3D" : c === "ran" ? "check ran" : c), status, places: new Set(all.map((r) => r.where)).size, findings: notes.map((r) => ({ where: r.where, note: r.note })) };
    });
    const has = (s) => checks.some((c) => c.status === s), status = has("FAIL") ? "FAIL" : has("SKIP") || !has("PASS") ? "SKIP" : "PASS"; return { gate: g, title: GATES[g], status, evidence: evidence(g, status, checks, counts, run), checks };
  });
  const n = (s) => gates.filter((g) => g.status === s).length, mmss = `${Math.floor(seconds / 60)} min ${Math.round(seconds % 60)} s`, md = [], cell = (t) => String(t).replace(/\|/g, "\\|").replace(/\n/g, " ");
  const line = `${n("PASS")} PASS, ${n("FAIL")} FAIL, ${n("SKIP")} SKIP`;
  md.push("# QA report: Qarorlar narxi", "", `**${line}.** ${n("FAIL") ? "Do not publish: see the FAIL rows." : n("SKIP") ? "Nothing failed, but the SKIP rows were not (fully) checked, so this is not a clean pass." : "Every gate passed."}`, "", `- Site: ${opt.base ? `${base} (files from ${root})` : root}, commit ${git("rev-parse", "--short", "HEAD") || "unknown"}${git("status", "--porcelain") ? " plus uncommitted changes" : ""}`,
    `- 3D stage files: hero ${missing ? "MISSING" : "present"}, time road ${stage.road ? "present" : "MISSING"}. Browser: Chromium ${ver}. Fonts: ${run.fontsOk === undefined ? "not checked in this run" : run.fontsOk ? "loaded from Google Fonts" : "NOT loaded, fallback fonts were measured"}`, `- Finished ${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC, run time ${mmss}${only.length < Object.keys(GATES).length ? `, only ${only.join(", ")}` : ""}`, "",
    "| Gate | What it checks | Result | Evidence |", "|---|---|---|---|", ...gates.map((g) => `| ${g.gate} | ${g.title} | **${g.status}** | ${cell(g.evidence)} |`));
  const warns = gates.flatMap((g) => g.checks.filter((c) => c.findings.length && (c.status === "WARN" || rows.some((r) => r.gate === g.gate && r.check === c.check && r.status === "WARN"))).map((c) => `- ${g.gate} ${c.title}: ${c.findings.map((f) => (f.where ? `[${f.where}] ` : "") + f.note)[0]}`));
  if (warns.length) md.push("", "## Worth a look (does not change the result)", "", ...warns); md.push("", "## Details");
  for (const g of gates) { md.push("", `### ${g.gate} ${g.title}: ${g.status}`, ""); for (const c of g.checks) { const f = c.findings, one = c.status === "PASS" && f.length < 2; md.push(`- ${c.status} ${c.title}${c.places > 1 ? ` (${c.places} pages)` : ""}${one && f.length ? ": " + f[0].note : ""}`); if (!one) f.slice(0, 8).forEach((x) => md.push(`  - ${x.where ? `[${x.where}] ` : ""}${x.note}`)); if (f.length > 8) md.push(`  - and ${f.length - 8} more in report.json`); } if (!g.checks.length) md.push("- nothing ran"); }
  if (run.worst.length) md.push("", "## The 10 weakest contrasts", "", "Ratio = text (or mark) against the pixels behind it. Needed: 4.5, or 3 for large type (24 px, or 18.66 px bold) and chart marks.", "", "| # | Ratio | Needed | Text | Element | Colours | Ground | Page |", "|---|---|---|---|---|---|---|---|", ...run.worst.slice(0, 10).map((p, i) => `| ${i + 1} | ${p.c.toFixed(2)} | ${p.need} | ${cell(p.text.slice(0, 40))} | ${cell(p.sel)} | ${p.fg} on ${p.bg} | ${p.on} | ${p.where} |`));
  md.push("", "## Time", "", `Total ${mmss}. Slowest pages: ${[...times].sort((a, b) => b[2] - a[2]).slice(0, 6).map((t) => `${t[0]} ${(t[2] / 1000).toFixed(1)} s`).join("; ")}.`, "", `Screenshots: ${kept.length ? kept.join(", ") : "none"}`, "");
  fs.writeFileSync(path.join(out, "report.md"), md.join("\n"));
  fs.writeFileSync(path.join(out, "report.json"), JSON.stringify({ result: line, site: opt.base ? base : root, root, commit: git("rev-parse", "HEAD"), stage: { hero: !missing, road: stage.road }, seconds: Math.round(seconds * 10) / 10, gates, counts, worstContrast: run.worst.slice(0, 25), times: times.map(([page, g, ms]) => ({ page, gates: g, seconds: Math.round(ms / 100) / 10 })), shots: kept }, null, 2));
  console.log("\n" + gates.map((g) => `${g.gate.padEnd(4)}${g.status.padEnd(5)} ${g.title}${g.status === "PASS" ? "" : ": " + g.evidence.slice(0, 300)}`).join("\n") + `\n\n${line}. Run time ${mmss}.\n${path.join(out, "report.md")}`);
  return n("FAIL") || (opt.strict && n("SKIP")) ? 1 : 0;
}
/* One sentence of proof per gate. */
function evidence(g, status, checks, counts, run) {
  const f = (c, s) => c.findings.slice(0, 2).map((x) => (x.where ? `[${x.where}] ` : "") + x.note).join("; ") || s, of = (s) => checks.filter((c) => c.status === s);
  if (status === "FAIL") return of("FAIL").map((c) => `${c.title}: ${f(c, "failed")}`).join(". ");
  const good = of("PASS").map((c) => c.title + (c.findings.length === 1 ? `: ${c.findings[0].note}` : c.places > 1 ? ` (${c.places} pages)` : "")).join("; ");
  if (status === "SKIP") return `${of("SKIP").map((c) => f(c, "not run")).join("; ") || "nothing ran"}${good ? `. Checked and fine: ${good}` : ""}`;
  return good + (g === "G3" ? `; ${counts.requests || 0} requests answered` : g === "G6" ? `; ${counts.over3d || 0} readings over the 3D picture` : g === "G8" ? `; plates in uz: ${[...run.plates].filter((p) => p.startsWith("uz")).map((p) => p.slice(3)).join(", ")}` : "");
}
main().catch((e) => { console.error("The harness stopped:", e && e.stack || e); process.exit(2); });
