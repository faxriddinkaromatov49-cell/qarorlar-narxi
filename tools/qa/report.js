"use strict";
/* Turns the collected results into report.md (for people), report.json (for programs) and the summary on the screen. */
const fs = require("fs"),
  path = require("path"),
  { spawnSync } = require("child_process");

const GATES = {
  G1: "Facts and existing texts unchanged",
  G2: "Anonymity",
  G3: "No console errors, no failed requests",
  G4: "No broken words, no empty plate",
  G5: "Layout at 320, 390, 768, 1280, 1920 px",
  G6: "Text and chart contrast",
  G7: "Keyboard",
  G8: "Calculator and 3D agree",
  G9: "3D cost and loading",
  G10: "Reduced motion and 3D off",
  E1: "Extra: Study 2 years match the code table"
};
const CHECKS = {
  ran: "check ran",
  "with-3d": "pages with 3D",
  G1: { facts: "check_facts.js", served: "the server sends the checked file", baseline: "baseline" },
  G2: {
    files: "files of the site",
    served: "files from the server",
    rendered: "rendered text",
    patterns: "pattern list",
    coverage: "what the list covers"
  },
  G3: {
    start: "hero stage starts",
    stage: "time-road stage starts",
    road: "time-road stage",
    console: "console errors",
    requests: "failed requests",
    pictures: "pictures",
    network: "outside network",
    warnings: "console warnings"
  },
  G4: {
    words: "undefined, NaN, null in texts",
    plates: "number plates",
    painted: "words inside the 3D scene",
    "painted-source": "source of 3D words"
  },
  G5: {
    scroll: "no sideways scroll",
    outside: "text inside the screen",
    cut: "no cut text",
    overlap: "no text on text",
    covered: "no text under other things",
    shortened: "shortened on purpose"
  },
  G6: { coverage: "all texts measured", text: "text on plain ground", image: "text over 3D or pictures", marks: "chart marks" },
  G7: {
    reach: "every control reachable",
    ring: "yellow focus ring visible",
    language: "language buttons",
    calculator: "calculator",
    details: "fold-outs"
  },
  G8: {
    plate: "plate text",
    bridge: "QN.state()",
    squares: "month squares",
    stage: "stage state()",
    rest: "comes to rest",
    picture: "the picture follows",
    distance: "distance grows with months",
    mouse: "chip clickable"
  },
  G9: {
    rest: "intro ends",
    idle: "no rendering at rest",
    calls: "draw calls",
    triangles: "triangles",
    honest: "info() is true",
    late: "3D files only after load",
    paint: "first paint does not wait for 3D",
    poster: "poster",
    plates: "plates at first paint",
    live: "is-live",
    shift: "no jump when 3D appears",
    "shift-total": "total layout shift",
    offscreen: "no rendering out of sight",
    catchup: "up to date after scrolling back",
    dpr: "canvas sharpness cap"
  },
  G10: { mode: "static mode", still: "no frames after settling", cut: "changes are cuts", off: "?3d=off loads no 3D file" },
  E1: { delay: "check_delay.js" }
};
const uniqBy = (a, f) => [...new Map(a.map((x) => [f(x), x])).values()];
const cell = (t) => String(t).replace(/\|/g, "\\|").replace(/\n/g, " ");
const place = (f) => (f.where ? `[${f.where}] ` : "") + f.note;

/* rows -> one entry per gate, one entry per check inside it. Any FAIL makes the gate FAIL, else any SKIP makes it SKIP. */
function summarize(rows, only, counts, plates) {
  return Object.keys(GATES)
    .filter((g) => only.includes(g))
    .map((g) => {
      const mine = rows.filter((r) => r.gate === g);
      const checks = [...new Set(mine.map((r) => r.check))].map((c) => {
        const all = mine.filter((r) => r.check === c),
          status = ["FAIL", "SKIP", "WARN"].find((s) => all.some((r) => r.status === s)) || "PASS";
        const findings = uniqBy(
          all.filter((r) => r.status === status && r.note),
          (r) => r.note
        ).map((r) => ({ where: r.where, note: r.note }));
        return {
          check: c,
          title: CHECKS[g][c] || CHECKS[c] || c,
          status,
          pages: new Set(all.map((r) => r.where)).size,
          findings
        };
      });
      const has = (s) => checks.some((c) => c.status === s),
        status = has("FAIL") ? "FAIL" : has("SKIP") || !has("PASS") ? "SKIP" : "PASS";
      return { gate: g, title: GATES[g], status, evidence: evidence(g, status, checks, counts, plates), checks };
    });
}
/* The proof in one table cell. */
function evidence(g, status, checks, counts, plates) {
  const of = (s) => checks.filter((c) => c.status === s),
    said = (c, otherwise) => c.findings.slice(0, 2).map(place).join("; ") || otherwise;
  if (status === "FAIL")
    return of("FAIL")
      .map((c) => `${c.title}: ${said(c, "failed")}`)
      .join(". ");
  const good = of("PASS")
    .map((c) => c.title + (c.findings.length === 1 ? `: ${c.findings[0].note}` : c.pages > 1 ? ` (${c.pages} pages)` : ""))
    .join("; ");
  if (status === "SKIP")
    return (
      (of("SKIP")
        .map((c) => said(c, "not run"))
        .join("; ") || "nothing ran") + (good ? `. Checked and fine: ${good}` : "")
    );
  if (g === "G3") return `${good}; ${counts.requests || 0} requests answered`;
  if (g === "G6") return `${good}; ${counts.over3d || 0} readings over the 3D picture`;
  if (g === "G8")
    return `${good}; plates in uz: ${[...plates]
      .filter((p) => p.startsWith("uz"))
      .map((p) => p.slice(3))
      .join(", ")}`;
  return good;
}

function markdown(o, gates, line, clock) {
  const { rows, only, opt, root, base, stage, times, counts, kept, worst } = o,
    md = [],
    n = (s) => gates.filter((g) => g.status === s).length;
  const git = (...a) => (spawnSync("git", a, { cwd: root, encoding: "utf8" }).stdout || "").trim();
  const head = git("rev-parse", "--verify", "--quiet", "--short", "HEAD");
  md.push(
    "# QA report: Qarorlar narxi",
    "",
    `**${line}.** ${n("FAIL") ? "Do not publish: see the FAIL rows." : n("SKIP") ? "Nothing failed, but the SKIP rows were not (fully) checked, so this is not a clean pass." : "Every gate passed."}`,
    "",
    `- Site: ${opt.base ? `${base} (files from ${root})` : root}, ${head ? `commit ${head}${git("status", "--porcelain") ? " plus uncommitted changes" : ""}` : "not a commit"}`,
    `- 3D stage files: hero ${stage.hero ? "present" : "MISSING"}, time road ${stage.road ? "present" : "MISSING"}. Browser: Chromium ${o.browser}. Fonts: ${o.fontsOk === undefined ? "not checked in this run" : o.fontsOk ? "loaded from Google Fonts" : "NOT loaded, fallback fonts were measured"}`,
    `- Finished ${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC, run time ${clock} on ${o.machine}${only.length < Object.keys(GATES).length ? `, only ${only.join(", ")}` : ""}`,
    "",
    "| Gate | What it checks | Result | Evidence |",
    "|---|---|---|---|",
    ...gates.map((g) => `| ${g.gate} | ${g.title} | **${g.status}** | ${cell(g.evidence)} |`)
  );

  const warns = uniqBy(
    rows.filter((r) => r.status === "WARN"),
    (r) => r.gate + r.check
  );
  if (warns.length)
    md.push(
      "",
      "## Worth a look (does not change the result)",
      "",
      ...warns.map((r) => {
        const more =
          new Set(rows.filter((q) => q.status === "WARN" && q.gate === r.gate && q.check === r.check).map((q) => q.where)).size -
          1;
        return `- ${r.gate} ${CHECKS[r.gate][r.check] || r.check}: ${place(r)}${more > 0 ? ` (and on ${more} more pages)` : ""}`;
      })
    );

  md.push("", "## Details");
  for (const g of gates) {
    md.push("", `### ${g.gate} ${g.title}: ${g.status}`, "");
    for (const c of g.checks) {
      const f = c.findings,
        short = c.status === "PASS" && f.length < 2;
      md.push(`- ${c.status} ${c.title}${c.pages > 1 ? ` (${c.pages} pages)` : ""}${short && f.length ? ": " + f[0].note : ""}`);
      if (!short) md.push(...f.slice(0, 8).map((x) => `  - ${place(x)}`));
      if (f.length > 8) md.push(`  - and ${f.length - 8} more in report.json`);
    }
    if (!g.checks.length) md.push("- nothing ran");
  }
  if (worst.length)
    md.push(
      "",
      "## The 10 weakest contrasts",
      "",
      "Ratio = text (or chart mark) against the pixels behind it: over a picture the worst spot, else the usual ground. Typical = the middle value under the same text.",
      "Needed: 4.5, or 3 for large type (24 px, or 18.66 px bold) and chart marks.",
      "",
      "| # | Ratio | Needed | Typical | Text | Element | Colours | Ground | Page |",
      "|---|---|---|---|---|---|---|---|---|",
      ...worst
        .slice(0, 10)
        .map(
          (p, i) =>
            `| ${i + 1} | ${p.c.toFixed(2)} | ${p.need} | ${p.typical.toFixed(2)} | ${cell(p.text.slice(0, 40))} | ${cell(p.sel)} | ${p.fg} on ${p.bg} | ${p.on} | ${p.where} |`
        )
    );

  const slow = [...times].sort((a, b) => b.seconds - a.seconds).slice(0, 6),
    again = times.filter((t) => t.stopped);
  md.push(
    "",
    "## Time",
    "",
    `Total ${clock}, ${counts.frames || 0} frames of the hero scene rendered. Slowest pages: ${slow.map((t) => `${t.page} ${t.seconds} s`).join("; ") || "none"}.`
  );
  if (again.length) md.push("", `Stopped and tried again: ${again.map((t) => `${t.page} (${t.stopped})`).join("; ")}.`);
  md.push("", `Screenshots: ${kept.length ? kept.join(", ") : "none"}`, "");
  return md.join("\n");
}

/* Writes both files, prints the summary, answers the exit code. */
function writeReport(o) {
  const gates = summarize(o.rows, o.only, o.counts, o.plates),
    n = (s) => gates.filter((g) => g.status === s).length,
    sec = Math.round(o.seconds);
  const line = `${n("PASS")} PASS, ${n("FAIL")} FAIL, ${n("SKIP")} SKIP`,
    clock = `${Math.floor(sec / 60)} min ${sec % 60} s`,
    file = path.join(o.out, "report.md");
  fs.writeFileSync(file, markdown(o, gates, line, clock));
  fs.writeFileSync(
    path.join(o.out, "report.json"),
    JSON.stringify(
      {
        result: line,
        site: o.opt.base ? o.base : o.root,
        stage: o.stage,
        seconds: sec,
        gates,
        counts: o.counts,
        worstContrast: o.worst.slice(0, 25),
        times: o.times,
        shots: o.kept
      },
      null,
      2
    )
  );
  console.log(
    `\n${gates.map((g) => `${g.gate.padEnd(4)}${g.status.padEnd(5)} ${g.title}${g.status === "PASS" ? "" : ": " + g.evidence.slice(0, 300)}`).join("\n")}\n\n${line}. Run time ${clock}.\n${file}`
  );
  return n("FAIL") || (o.opt.strict && n("SKIP")) ? 1 : 0;
}

module.exports = { GATES, writeReport };
