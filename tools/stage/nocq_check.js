#!/usr/bin/env node
/*
 * Qarorlar narxi · tools/stage/nocq_check.js · does a browser without container queries draw the share chart like the others?
 *   python3 -m http.server 8306 &   then   node tools/stage/nocq_check.js [--port 8306]
 * Safari 15 knows neither container queries nor their units, so it gets the page without 3D (index.html decides that), and in
 * css/sections.css the block "@supports not (container-type:inline-size)" sizes the chart's texts by the width of the window instead
 * of the width of the chart. Those window widths are the ones at which the chart's box is 519 and 299 px wide, so they move whenever the
 * page's edges or its two-column break move. No such browser is at hand: here the container rules are deleted from the style sheets and
 * the rules of that block are put in force. At 23 window widths, among them every width where a rule begins or ends, each text of the
 * chart must then have the same size and the same shift as in the untouched page.
 * Not covered: a classic scrollbar (desktop Safari 15). There the window rules are off by the bar's width, the labels of a chart
 * 505 to 519 px wide stay at 16 px, and nothing overlaps.
 */
const { chromium } = require("playwright");
const arg = (n, d) => { const i = process.argv.indexOf("--" + n); return i > 0 ? process.argv[i + 1] : d; };
const base = `http://localhost:${arg("port", "8306")}/index.html`;
const WIDTHS = [300, 320, 360, 369, 370, 371, 375, 390, 414, 480, 600, 614, 615, 640, 768, 860, 861, 900, 1024, 1154, 1155, 1280, 1440];
let bad = 0;
const ok = (name, pass, info = "") => { if (!pass) bad++; console.log(`${pass ? "PASS" : "FAIL"}  ${name}${info ? "  " + info : ""}`); };

const read = () => [...document.querySelectorAll("#chart-share text")].map((t) => { const cs = getComputedStyle(t); return `${t.textContent.slice(0, 14)} ${cs.fontSize} ${cs.transform}`; });
const dropContainerRules = () => {
  let n = 0;
  for (const s of document.styleSheets) for (let i = s.cssRules.length - 1; i >= 0; i--) if (s.cssRules[i] instanceof CSSContainerRule) { s.deleteRule(i); n++; }
  return n;
};
const putBlockInForce = () => {
  let n = 0;
  for (const s of document.styleSheets) for (const r of [...s.cssRules]) if (r instanceof CSSSupportsRule && /not\s*\(\s*container-type/.test(r.conditionText)) {
    const at = [...s.cssRules].indexOf(r);      // right after the block, where a browser without container queries has them: later rules still win
    [...r.cssRules].forEach((inner, k) => { s.insertRule(inner.cssText, at + 1 + k); n++; });
  }
  return n;
};

(async () => {
  const browser = await chromium.launch();
  let needed = 0;
  for (const w of WIDTHS) {
    const page = await browser.newPage({ viewport: { width: w, height: 800 } });
    const logs = [];
    page.on("pageerror", (e) => logs.push("pageerror: " + e.message));
    await page.goto(base + "?3d=off&lang=uz", { waitUntil: "load" });
    await page.waitForSelector("#chart-share text");
    const withCq = await page.evaluate(read);
    const removed = await page.evaluate(dropContainerRules);
    const bare = await page.evaluate(read);
    const inForce = await page.evaluate(putBlockInForce);
    const without = await page.evaluate(read);
    if (w === WIDTHS[0]) ok("the style sheets hold container rules and a block for browsers without them", removed >= 2 && inForce >= 2, `${removed} container rules, ${inForce} rules in the block`);
    const diff = withCq.map((t, i) => (t === without[i] ? null : `"${t}" but "${without[i]}"`)).filter(Boolean);
    ok(`window ${w}: the chart's ${withCq.length} texts are the same with and without container queries`, withCq.length > 0 && withCq.length === without.length && diff.length === 0, diff.slice(0, 2).join(" ; "));
    if (bare.join() !== withCq.join()) needed++;
    if (logs.length) ok(`window ${w}: no error`, false, logs[0]);
    await page.close();
  }
  /* the comparison must be able to fail: with the container rules gone and the block not yet in force, the texts differ at most of these widths */
  ok("without the block the chart's texts would differ", needed >= 10, `at ${needed} of ${WIDTHS.length} widths`);
  await browser.close();
  console.log(bad ? `\n${bad} check(s) failed` : "\nall checks passed");
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
