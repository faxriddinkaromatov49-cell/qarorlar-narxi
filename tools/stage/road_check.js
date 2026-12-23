#!/usr/bin/env node
/*
 * Qarorlar narxi · tools/stage/road_check.js · does the time road show what the page says?
 *   python3 -m http.server 8304 &   then   node tools/stage/road_check.js [--port 8304] [--only 1,1b,2,3,4] [--size 390x844,1440x900]
 * For every decision, in both languages: state() equals QN.delay(), the number of lit slabs equals the years the card counts,
 * the caption equals the card. At fourteen sizes: every year is equally long in the picture (laptops within 2 %, phones within 3 %), the bumper stands at the line of the end year,
 * no sign or post covers the car, no sign or word covers another, on phones no sign, post or word touches a slab, the yellow line, the car or the name below, both arms of every arrow are equally
 * long and thick, the words of the yellow line and of the open decisions are there, every year is in the picture (on phones also: the painted first and last year and a decade between them, the
 * yellow line, the signs or arrows and the whole car, at rest and at the start of its drive, none cut by an edge or by the caption; the car at least 60 px long at 390 px width and at most 1.5
 * times longer at the last year than at the first), scene, caption and buttons fit one screen, the stage reaches over the edges of the window. Then: keyboard, the link to the card, first drive, slabs behind the nose, wheels that roll,
 * reduced motion, 3D off, a stage that fails, mount → destroy → mount, graphics contexts, idle frames, budget.
 */
const { chromium } = require("playwright");
const arg = (n, d) => { const i = process.argv.indexOf("--" + n); return i > 0 ? process.argv[i + 1] : d; };
const base = `http://localhost:${arg("port", "8304")}/index.html`;
const GL = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"];
const only = arg("only", ""), part = (k) => !only || only.split(",").includes(k);
let bad = 0;
const ok = (name, pass, info = "") => { if (!pass) bad++; console.log(`${pass ? "PASS" : "FAIL"}  ${name}${info ? "  " + info : ""}`); };

async function open(browser, query, w = 1280, h = 800, extra = {}) {
  const page = await browser.newPage(Object.assign({ viewport: { width: w, height: h } }, extra));
  page.setDefaultTimeout(240000);      // software rendering on a busy machine
  page.logs = [];
  page.on("pageerror", (e) => page.logs.push("pageerror: " + e.message));
  page.on("console", (m) => { if (m.type() === "error") page.logs.push(m.text()); });
  page.on("response", (r) => { if (r.status() >= 400) page.logs.push(r.status() + " " + r.url()); });
  await page.goto(base + query, { waitUntil: "load" });
  return page;
}
const toRoad = async (page) => {
  await page.evaluate(() => document.querySelector("#stage-road").scrollIntoView({ block: "center", behavior: "instant" }));
  await page.waitForFunction(() => window.__qnStage && window.__qnStage.road, null, { timeout: 60000 });
  await page.evaluate(() => window.__qnStage.road.ready);
  await page.evaluate(() => document.querySelector("#stage-road").scrollIntoView({ block: "center", behavior: "instant" }));
  await page.waitForTimeout(300);
};

(async () => {
  const browser = await chromium.launch({ args: GL });

  /* 1. ten decisions, two languages, two sizes */
  if (part("1")) for (const [w, h] of [[1280, 800], [390, 844]]) {
    const page = await open(browser, "?3d=force&clock=manual", w, h); await toRoad(page);
    for (const lang of ["uz", "en"]) {
      await page.click(`.lang button[data-lang="${lang}"]`); await page.waitForTimeout(150); await toRoad(page);
      const wrong = await page.evaluate(() => {
        const S = window.__qnStage.road, out = [], Q = window.QN, tl = Q.tl;
        Q.delay().forEach((r) => {
          const b = document.querySelector(`.tr-pick button[data-id="${r.id}"]`); b.click(); S.tick(5000);
          const s = S.state(), card = document.querySelector(`#dc-list .dc[data-id="${r.id}"]`), txt = (e) => e.textContent.replace(/\s+/g, " ").trim();
          const want = { id: r.id, E: r.E, end: r.end, R: r.R, open: r.open, noAct: r.noAct };
          Object.keys(want).forEach((k) => { if (s[k] !== want[k]) out.push(`${r.id}.${k}: ${s[k]} instead of ${want[k]}`); });
          if (s.lit[0] !== r.E || s.lit[1] !== r.end || s.carYear !== r.end || s.moving) out.push(`${r.id}: lit ${s.lit}, car ${s.carYear}`);
          const v = S.dev.years.values, lit = v.to - v.from, num = (r.label.match(/\d+/) || [])[0];
          if (lit !== r.end - r.E) out.push(`${r.id}: ${lit} lit slabs, ${r.end - r.E} years`);
          if (num && +num !== lit) out.push(`${r.id}: ${lit} lit slabs, label says ${num}`);
          if (v.count !== tl.to - tl.from) out.push(`${r.id}: ${v.count} slabs in all`);
          if (txt(document.querySelector(".tr-n")) !== txt(card.querySelector(".dc-n"))) out.push(`${r.id}: caption "${txt(document.querySelector(".tr-n"))}", card "${txt(card.querySelector(".dc-n"))}"`);
          if (txt(document.querySelector(".tr-name")) !== txt(card.querySelector("h4"))) out.push(`${r.id}: name differs from the card`);
          if (txt(b) !== r.name) out.push(`${r.id}: button text`);
          if (document.querySelectorAll('.tr-pick [aria-pressed="true"]').length !== 1 || b.getAttribute("aria-pressed") !== "true") out.push(`${r.id}: pressed state`);
        });
        return { out, n: Q.delay().length, group: document.querySelector(".tr-pick").getAttribute("aria-label") === Q.t("road_pick") };
      });
      ok(`${w}px ${lang}: ${wrong.n} of ${wrong.n} decisions agree with QN.delay() and the cards`, !wrong.out.length && wrong.group, wrong.out.join("; "));
    }
    ok(`${w}px: no errors`, !page.logs.length, page.logs.join(" | "));
    const info = await page.evaluate(() => window.__qnStage.road.info());
    ok(`${w}px: budget`, info.calls <= 40 && info.triangles <= 60000, `${info.calls} draw calls, ${info.triangles} triangles`);
    if (w < 700) { const small = await page.evaluate(() => [...document.querySelectorAll(".tr-pick button, .tr-more")].filter((e) => { const r = e.getBoundingClientRect(); return r.width < 44 || r.height < 44; }).length); ok("touch targets are at least 44 px", !small, small + " too small"); }
    await page.close();
  }

  /* 1b. what the picture shows, measured in px: ten decisions, two languages, fourteen sizes (three of them low laptop windows, one of these at 125 %; two phones with the browser's bars open) */
  const sizes = [[1440, 900], [1440, 820], [1280, 800], [1920, 1080], [1536, 730, 1.25], [1366, 768], [1280, 720], [1024, 768], [768, 1024], [390, 844], [390, 664], [412, 785], [360, 640], [844, 390]].filter(([w, h]) => !arg("size", "") || arg("size", "").split(",").includes(w + "x" + h));
  if (part("1b")) for (const [w, h, dpr = 1] of sizes) {
    const page = await open(browser, "?3d=force&clock=manual", w, h, Object.assign({ deviceScaleFactor: dpr }, w < 700 || h < 500 ? { isMobile: true, hasTouch: true } : {})); await toRoad(page);
    for (const lang of ["uz", "en"]) {
      await page.click(`.lang button[data-lang="${lang}"]`); await page.waitForTimeout(150); await toRoad(page);
      const m = await page.evaluate(() => {
        const S = window.__qnStage.road, out = [], k = QN.t("tl"), worst = { stop: 0, guide: 0, cover: 0, arms: 0 };
        const hit = (a, b) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0)), area = (a) => (a.x1 - a.x0) * (a.y1 - a.y0);
        const near = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy))); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); };
        const inside = (poly, x, y) => poly.every((a, i) => { const b = poly[(i + 1) % poly.length]; return (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]) >= 0; });
        const share = (box, poly) => { let n = 0; for (let i = 0; i <= 20; i++) for (let j = 0; j <= 20; j++) if (inside(poly, box.x0 + (box.x1 - box.x0) * i / 20, box.y0 + (box.y1 - box.y0) * j / 20)) n++; return n / 441; };
        const along = ([a, b]) => Array.from({ length: 301 }, (_, i) => [a[0] + (b[0] - a[0]) * i / 300, a[1] + (b[1] - a[1]) * i / 300]), within = (t, p) => p[0] > t.x0 && p[0] < t.x1 && p[1] > t.y0 && p[1] < t.y1;      // the points of a line; is one in a box?
        QN.delay().forEach((r) => {
          document.querySelector(`.tr-pick button[data-id="${r.id}"]`).click(); S.tick(3000); S.tick(4000);
          const L = S.look(), no = (t) => out.push(r.id + ": " + t), wide = L.kind === "l", signs = [L.signE, L.signR].filter(Boolean), words = Object.values(L.words);
          /* the bumper and the line of the end year: every point of the car's front edge against the line, and the outermost point of the car against the line at its height */
          const stop = Math.min(...L.bumper.map((p) => Math.min(near(p, L.lineEnd[0], L.lineEnd[1]), near(p, L.lineEnd[1], L.lineEnd[2])))); worst.stop = Math.max(worst.stop, stop);
          if (stop > 12) no(`bumper ${stop.toFixed(1)} px from the line of ${r.end}`);
          if (wide) { const tip = L.car.reduce((a, b) => (b[0] > a[0] ? b : a)), gap = Math.abs(tip[0] - L.lineEnd[1][0]); worst.tip = Math.max(worst.tip || 0, gap); if (gap > 12) no(`the car's tip is ${gap.toFixed(1)} px beside the line`); }
          /* signs: a post or a face in front of the car would cover it */
          signs.forEach((s) => { const front = s.depth < L.carDepth, post = { x0: s.foot[0] - 2, x1: s.foot[0] + 2, y0: s.box.y1, y1: s.foot[1] };
            const c = front ? share(s.box, L.car) * area(s.box) : 0; worst.cover = Math.max(worst.cover, c); if (c > 0) no("a sign covers the car"); if (front && post.y1 > post.y0 && share(post, L.car) > 0) no("a post crosses the car");
            if (wide && front) no("a sign stands in front of the car"); if (s.turned > 0.01) no("a sign is turned away at rest"); if (s.box.x0 < 0 || s.box.x1 > L.w || s.box.y0 < 0) no("a sign is cut by the edge"); });
          if (signs.length === 2 && hit(signs[0].box, signs[1].box) > 0) no("a sign covers a sign");
          /* words: visible, in the picture, on nothing */
          words.forEach((a, i) => { if (a.on < 0.99) no(`"${a.text}" is not visible`); if (a.x0 < 0 || a.x1 > L.w || a.y0 < 0 || a.y1 > L.h) no(`"${a.text}" leaves the picture`); if (share(a, L.car) > 0) no(`"${a.text}" lies on the car`);
            signs.forEach((s) => { if (hit(a, s.box) > 0) no(`"${a.text}" lies on a sign`); }); words.forEach((b, j) => { if (j > i && hit(a, b) > 0) no(`"${a.text}" lies on "${b.text}"`); }); L.stencils.forEach((s) => { if (s.shown && hit(a, s.box) > 0) no(`"${a.text}" lies on ${s.y}`); }); });
          /* the words of the two signs look alike: one under the other with less than two lines between them, the lower one reads as the second sentence of the upper sign */
          { const a = L.words.E, b = L.words.R, lh = getComputedStyle(document.querySelector(".tr-w")), apart = 2 * (parseFloat(lh.lineHeight) || 1.2 * parseFloat(lh.fontSize));
            if (Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 8 && Math.max(b.y0 - a.y1, a.y0 - b.y1) < apart) no(`"${b.text}" stands under "${a.text}" like its second sentence`); }
          /* phones: the picture is small, so nothing may stand on the data */
          if (!wide) {
            [["the first sign", L.signE.box], ...(L.signR ? [["the last sign", L.signR.box]] : []), ...words.map((a) => [`"${a.text}"`, a])].forEach(([n, t]) => { if (share(t, L.strip) > 0) no(n + " lies on the slabs"); if (share(t, L.car) > 0) no(n + " lies on the car"); if (along(L.guide).some((p) => within(t, p))) no(n + " lies on the yellow line"); });
            const name = document.querySelector(".tr-name"), top = document.querySelector(".tr-words").getBoundingClientRect().top, g = document.createRange(); g.selectNodeContents(name);
            const line = g.getClientRects()[0]; words.forEach((a) => { const free = line.top - top - a.y1; if (a.x0 < line.right) { worst.name = Math.min(worst.name ?? 1e9, free); if (free < 4) no(`"${a.text}" stands on the name of the decision (${free.toFixed(1)} px)`); } });
            L.posts.forEach((q) => { if (along(q).some((p) => inside(L.strip, ...p) || inside(L.car, ...p))) no("a post stands on the slabs or the car"); });
          }
          /* both arms of an arrow: length along the outer edge, thickness square to it */
          for (let i = 0; i < L.chevrons.length; i += 2) { const [m, n] = [0, 1].map((j) => { const [a, b, , d] = L.chevrons[i + j], l = Math.hypot(d[0] - b[0], d[1] - b[1]); return [l, Math.abs((d[0] - b[0]) * (a[1] - b[1]) - (d[1] - b[1]) * (a[0] - b[0])) / l]; });
            const off = Math.max(...[0, 1].map((j) => Math.abs(m[j] / n[j] - 1))); worst.arms = Math.max(worst.arms, off); if (off > 0.15) no("the arms of an arrow differ by " + Math.round(off * 100) + " %"); }
          if (r.open && L.chevrons.length !== 6) no("three arrows are missing");
          if (L.words.G.text !== k.guide || L.words.E.text !== k.keyE || L.words.R.text !== (r.open ? k.keyOpen : r.noAct ? k.keyNoAct : k.keyR)) no("a word is not the word of the page");
          const g = L.words.G, d = Math.min(...along(L.guide).map((p) => Math.hypot(Math.max(g.x0 - p[0], 0, p[0] - g.x1), Math.max(g.y0 - p[1], 0, p[1] - g.y1)))); worst.guide = Math.max(worst.guide, d); if (d > 14) no(`the words of ${QN.tl.guide} hang ${d.toFixed(0)} px from the yellow line`);
          if (r.open) { const o = L.words.R, e = Math.min(...L.arrows.map((p) => Math.hypot(Math.max(o.x0 - p[0], 0, p[0] - o.x1), Math.max(o.y0 - p[1], 0, p[1] - o.y1)))); worst.open = Math.max(worst.open || 0, e); if (e > 90) no(`"${o.text}" stands ${e.toFixed(0)} px from the arrows`);
            if (wide && L.car.reduce((a, b) => Math.max(a, b[0]), 0) < L.lineE[1][0]) no("the car stands before the first report"); }
          if (wide) { L.years.flat().concat(L.stencils.flatMap((s) => [[s.box.x0], [s.box.x1]])).forEach((p) => { if (p[0] < 0 || p[0] > L.w) no("a year lies outside the picture"); }); if (L.stencils.some((s) => !s.shown)) no("a painted year is hidden"); }
          /* the road is a ruler: the lines of two neighbouring years are equally far apart everywhere, measured along the middle of the slabs; on laptops the painted decades too */
          const even = (pts) => { const d = pts.slice(1).map((q, i) => Math.hypot(q[0] - pts[i][0], q[1] - pts[i][1])), mean = d.reduce((a, b) => a + b) / d.length; return Math.max(...d.map((v) => Math.abs(v / mean - 1))); };
          const off = even(L.ruler); worst.even = Math.max(worst.even || 0, off); if (off > (wide ? 0.02 : 0.03)) no(`the years differ by ${(off * 100).toFixed(1)} % in length`);
          if (wide) { const ten = even(L.stencils.filter((s) => s.y % 10 === 0).map((s) => [(s.box.x0 + s.box.x1) / 2, 0])); worst.ten = Math.max(worst.ten || 0, ten); if (ten > 0.02) no(`the painted decades are ${(ten * 100).toFixed(1)} % from even`); }
          /* phones: the whole axis and everything of the chosen decision in one still picture, above the caption (L.low); under the upper 24 px the picture is still faint */
          if (!wide) {
            const seen = (pts) => pts.every((p) => p[0] >= 0 && p[0] <= L.w && p[1] >= 24 && p[1] <= L.low), box = (t) => [[t.x0, t.y0], [t.x1, t.y1]], painted = (s) => s && s.shown && seen(box(s.box));
            if (!seen(L.years.flat())) no("an end of the years is cut");
            [QN.tl.from, QN.tl.to].forEach((y) => { if (!painted(L.stencils.find((s) => s.y === y))) no(`the painted ${y} is not in the picture`); });
            if (!L.stencils.some((s) => s.y > QN.tl.from && s.y < QN.tl.to && painted(s))) no("no painted decade is in the picture");
            if (!seen(L.guide)) no("the yellow line is cut"); if (signs.some((s) => !seen(box(s.box)))) no("a sign is cut by an edge or by the caption");
            if (r.open && !seen(L.chevrons.flat())) no("an arrow is cut"); if (!seen(L.car)) no("the car is cut");
            S.dev.atStart(r.id); S.tick(0); if (!seen(S.look().car)) no("the car is cut at the start of its drive"); S.dev.select(r.id); S.tick(0);
            const [a, b] = L.carAt.map(([p, q]) => Math.hypot(p[0] - q[0], p[1] - q[1]) * 390 / L.w); worst.car = Math.min(worst.car ?? 1e9, a, b); worst.grow = Math.max(worst.grow || 0, b / a, a / b);
            if (Math.min(a, b) < 60) no(`the car is ${Math.min(a, b).toFixed(0)} px long`); if (Math.max(b / a, a / b) > 1.5) no(`the car is ${(b / a).toFixed(2)} times longer at the last year than at the first`);
          }
        });
        const sec = document.querySelector("#qarorlar").getBoundingClientRect().top, top = document.querySelector("header.top").offsetHeight, end = document.querySelector(".tr-pick").getBoundingClientRect().bottom - sec, cap = document.querySelector(".tr-cap").getBoundingClientRect().bottom - sec, st = document.querySelector("#stage-road").getBoundingClientRect().top - sec;
        const box = document.querySelector("#stage-road").getBoundingClientRect(), wider = box.left <= -1 && box.right >= document.documentElement.clientWidth + 1 && document.documentElement.scrollWidth <= document.documentElement.clientWidth;
        return { out: [...new Set(out)], worst, wider, end: Math.round(end), cap: Math.round(cap - st), top, line: document.querySelector(".road-ui .road-2016").textContent === QN.t("tl_2016") && document.querySelector(".road-ui .road-key").textContent === QN.t("troad_key") };
      });
      const n = (v) => (v || 0).toFixed(1);
      ok(`${w}x${h} ${lang}: stop, signs, words, years`, !m.out.length, m.out.length ? m.out.slice(0, 12).join("; ") : `bumper to line at most ${n(m.worst.stop)} px${m.worst.tip != null ? ", tip " + n(m.worst.tip) : ""}, words of the yellow line at most ${n(m.worst.guide)} px from it, "${lang === "uz" ? "hali bekor qilinmagan" : "not yet repealed"}" at most ${n(m.worst.open)} px from the arrows, arms of the arrows differ by at most ${n(m.worst.arms * 100)} %, years uneven by at most ${(m.worst.even * 100).toFixed(2)} %${m.worst.ten != null ? `, painted decades by ${(m.worst.ten * 100).toFixed(2)} %` : ""}${m.worst.car != null ? `, car at least ${n(m.worst.car)} px long at 390 px width, x${m.worst.grow.toFixed(2)} from the first year to the last` : ""}${m.worst.name != null ? `, words at least ${n(m.worst.name)} px above the name` : ""}`);
      const room = w < 700 ? h : h - m.top;      // on phones the page's header hides while one scrolls down
      if (h > 500 && w >= 1000 || w < 700 && h >= 800) ok(`${w}x${h} ${lang}: scene, caption and buttons on one screen`, m.end <= room, `${m.end} of ${room} px`);      // a phone window with the browser's bars open never held all three
      if (h < 500 || w < 700) ok(`${w}x${h} ${lang}: scene and caption on one screen`, m.cap <= h, `${m.cap} of ${h} px`);
      ok(`${w}x${h} ${lang}: the stage reaches over both edges of the window, the page does not move sideways`, m.wider);
      ok(`${w}x${h} ${lang}: the reading key and the sentence of the yellow line stand under the scene`, m.line);
    }
    ok(`${w}x${h}: no errors`, !page.logs.length, page.logs.join(" | "));
    await page.close();
  }

  /* 2. first choice, first drive, slabs behind the nose, wheels */
  if (part("2")) {
    const page = await open(browser, "?3d=force&clock=manual"); await toRoad(page);
    const first = await page.evaluate(() => { const s = window.__qnStage.road.state(), closed = QN.delay().filter((r) => !r.open && !r.noAct); return { s, best: Math.max(...closed.map((r) => r.end - r.E)) }; });
    ok("first choice is the longest closed decision", first.s.end - first.s.E === first.best, `${first.s.id}, ${first.best} years`);
    ok("the first drive starts when the picture is on the screen", first.s.moving && first.s.carYear === first.s.E);
    const run = await page.evaluate(async () => {
      const S = window.__qnStage.road, car = S.dev.car, out = []; const m = new S.dev.THREE.Matrix4();
      let z = car.group.position.z, turned = 0, last = null, slip = 0;
      const angle = () => { car.wheels.getMatrixAt(0, m); return Math.atan2(m.elements[6], m.elements[5]); };      // where the wheel's own "up" points now
      last = angle();
      for (let i = 0; i < 900 && S.state().moving; i++) {
        S.tick(20); S.dev.stage.renderer.getContext().finish(); if (i % 8 === 7) await new Promise((r) => setTimeout(r, 0)); /* the software renderer must not pile up frames, nor hold the page for seconds */ const a = angle(); let d = a - last; d = Math.atan2(Math.sin(d), Math.cos(d)); last = a;
        const dz = Math.abs(car.group.position.z - z); z = car.group.position.z; turned += Math.abs(d);
        const s = S.state(), want = S.dev.at(s.lit[1], car.group.position.x) + 0.12;      // the bumper stands 12 cm before the line of the year up to which the slabs are lit
        slip = Math.max(slip, Math.abs(Math.abs(d) - dz / 0.316)); out.push(Math.abs(z - car.size.length / 2 - want) / 0.7);
      }
      return { gap: Math.max(...out), steps: out.length, slip, turned, alive: !S.dev.stage.renderer.getContext().isContextLost() };
    });
    ok("the picture survives the drive", run.alive);
    ok("slabs light up exactly to the nose of the car", run.gap < 0.02, `largest gap ${run.gap.toFixed(4)} years in ${run.steps} steps`);
    ok("wheels roll as far as the car moves", run.slip < 0.03, `largest slip ${run.slip.toFixed(4)} rad per step, ${run.turned.toFixed(1)} rad in all`);

    /* keyboard */
    await page.focus('.tr-pick button'); await page.keyboard.press("Tab"); await page.keyboard.press("Enter"); await page.evaluate(() => window.__qnStage.road.tick(5000));
    const kb = await page.evaluate(() => ({ sel: window.__qnStage.road.state().id, second: document.querySelectorAll(".tr-pick button")[1].dataset.id, ring: getComputedStyle(document.activeElement).outlineStyle + " " + getComputedStyle(document.activeElement).outlineColor }));
    ok("Tab and Enter choose a decision, the focus ring shows", kb.sel === kb.second && /^solid/.test(kb.ring), kb.ring);
    await page.keyboard.press("Tab");
    /* the link opens the row of this decision in the table and brings it under the header, the focus goes with it */
    await page.click(".tr-more"); await page.waitForTimeout(1200);
    const card = await page.evaluate(() => { const id = window.__qnStage.road.state().id, li = document.querySelector(`#dc-list .dc[data-id="${id}"]`), r = li.getBoundingClientRect(); return { id, top: r.top, h: innerHeight, open: [...document.querySelectorAll(".tl-card:not([hidden])")].map((e) => e.id).join(), focus: li.contains(document.activeElement) }; });
    ok("the link opens the row of the decision and nothing else", card.top >= 0 && card.top < card.h / 2 && card.open === "tl-card-" + card.id && card.focus, `row at ${Math.round(card.top)} px, open: ${card.open}`);
    /* where the page can open the row of a decision, the link asks it to do so */
    const row = await page.evaluate(() => { const had = QN.openRow; let got = null; QN.openRow = (id) => { got = id; }; const y = scrollY; document.querySelector(".tr-more").click(); if (had) QN.openRow = had; else delete QN.openRow; return { got, id: window.__qnStage.road.state().id, still: scrollY === y }; });
    ok("the link calls QN.openRow when the page has it", row.got === row.id && row.still, `asked for ${row.got}`);
    /* a new choice: the car goes back within 0.4 s, the last sign turns only when the car arrives, then everything rests */
    const turn = await page.evaluate(async () => {
      const S = window.__qnStage.road, seen = []; document.querySelector('.tr-pick button[data-id="P4"]').click(); S.tick(6000); document.querySelector('.tr-pick button[data-id="P5"]').click();
      const E = QN.delay().find((r) => r.id === "P5").E; let t = 0, back = null, first = null;
      for (let i = 0; i < 400 && S.state().moving; i++) { S.tick(20); t += 20; const s = S.state(), L = S.look(); if (back == null && Math.abs(s.carYear - E) < 0.01) back = t; if (first == null && L.signR.turned < 1.4) first = [t, (s.carYear - s.E) / (s.end - s.E)]; if (i % 8 === 7) await new Promise((r) => setTimeout(r, 0)); }
      const L = S.look(); return { back, first, turned: L.signR.turned, t, moving: S.state().moving, calls: S.info().calls };
    });
    ok("a new choice: back at the first year within 0.4 s, the last sign turns when the car arrives, then rest", turn.back != null && turn.back <= 420 && turn.first && turn.first[1] > 0.85 && turn.turned < 0.01 && !turn.moving, `back after ${turn.back} ms, the sign begins to turn at ${turn.first ? Math.round(turn.first[1] * 100) : "?"} % of the way, rest after ${turn.t} ms`);
    await page.close();
  }

  /* 3. mount → destroy → mount, contexts */
  if (part("3")) {
    const page = await open(browser, "?3d=force&clock=manual"); await toRoad(page);
    const res = await page.evaluate(async () => {
      const m = await import("./js/stage/road.js"), el = document.querySelector("#stage-road"), html = document.querySelector(".road").outerHTML.length;
      window.__qnStage.road.dev.stage.destroy; // the page's own stage stays; a second road element is used for the cycle
      const box = document.createElement("div"); box.className = "road"; box.style.cssText = "position:relative;width:900px;height:500px"; box.innerHTML = '<div class="stage" style="height: 500px;"></div><div class="road-ui"></div>'; document.body.prepend(box);
      const keep = window.__qnStage.road, clean = box.innerHTML, lost = []; let calls = 0;
      for (let i = 0; i < 20; i++) {
        const st = box.querySelector(".stage"), s = await m.mount({ el: st, QN, mode: "static", first: false });
        await window.__qnStage.road.ready; calls = window.__qnStage.road.info().calls;
        const gl = st.querySelector("canvas").getContext("webgl2"); s.destroy(); await new Promise((r) => setTimeout(r, 10)); lost.push(gl.isContextLost());
      }
      const after = box.innerHTML.replace(' class="stage"', "").replace("stage is-live", "stage"); box.remove(); const alive = keep.dev.stage.renderer.getContext().isContextLost(); window.__qnStage.road = keep; keep.tick(0);
      return { calls, allLost: lost.every(Boolean), n: lost.length, clean: after === clean.replace(' class="stage"', ""), first: !alive, html, left: clean, now: after };
    });
    ok("20 times mount → destroy: every context is freed, the first stage keeps its own", res.allLost && res.first && res.calls > 10, `${res.n} contexts, ${res.calls} draw calls each time`);
    ok("destroy() leaves the page as it was", res.clean, res.clean ? "" : res.now.slice(0, 300));
    ok("no errors", !page.logs.length, page.logs.join(" | "));
    await page.close();
  }

  /* 4. real clock: rests without frames; reduced motion; 3D off; failure */
  if (part("4")) {
  {
    const page = await open(browser, "?3d=force", 900, 600); await toRoad(page);
    await page.waitForFunction(() => !window.__qnStage.road.state().moving, null, { timeout: 90000 }); await page.waitForTimeout(500);
    const a = await page.evaluate(() => window.__qnStage.road.info().frames); await page.waitForTimeout(1500); const b = await page.evaluate(() => window.__qnStage.road.info().frames);
    ok("no frame is drawn at rest", a === b, `${a} frames in all`);
    await page.close();
  }
  {
    const page = await open(browser, "?3d=force&motion=off"); await toRoad(page);
    const s0 = await page.evaluate(() => window.__qnStage.road.state()), f0 = await page.evaluate(() => window.__qnStage.road.info().frames);
    await page.click(".tr-pick button:last-child"); await page.waitForTimeout(700);
    const s1 = await page.evaluate(() => window.__qnStage.road.state()), f1 = await page.evaluate(() => window.__qnStage.road.info().frames);
    ok("reduced motion: the final picture at once, a choice is a cut", s0.lit[1] === s0.end && !s0.moving && s1.id !== s0.id && s1.lit[1] === s1.end && f1 - f0 <= 3, `${f1 - f0} frames for a choice`);
    ok("no errors", !page.logs.length, page.logs.join(" | "));
    await page.close();
  }
  {
    const page = await open(browser, "?3d=off"); const asked = []; page.on("request", (r) => asked.push(r.url()));
    await page.evaluate(() => document.querySelector("#qarorlar").scrollIntoView({ behavior: "instant" })); await page.waitForTimeout(700);
    const r = await page.evaluate(() => { const vis = (s) => { const e = document.querySelector(s); return !!e && e.getClientRects().length > 0; }; return { pic: vis(".road > picture img"), credit: vis(".road-credit"), ui: vis(".road-ui"), stage: vis("#stage-road"), h: vis("#delay-h"), pos: getComputedStyle(document.querySelector("#delay-h")).position }; });
    ok("3D off: the illustration and its credit, nothing of the road stage", r.pic && r.credit && !r.ui && !r.stage && r.h && r.pos !== "absolute" && !asked.some((u) => /three|stage\//.test(u)), JSON.stringify(r));
    await page.close();
  }
  {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } }); await page.route(/js\/stage\/road\.js/, (r) => r.abort());
    await page.goto(base + "?3d=force", { waitUntil: "load" }); await page.evaluate(() => document.querySelector("#qarorlar").scrollIntoView({ behavior: "instant" }));
    await page.waitForFunction(() => document.documentElement.classList.contains("no3d-road"), null, { timeout: 30000 });
    const r = await page.evaluate(() => { const vis = (s) => { const e = document.querySelector(s); return !!e && e.getClientRects().length > 0; }; return vis(".road > picture img") && vis("#delay-h") && !vis("#stage-road") && !vis(".road-ui"); });
    ok("a stage that cannot load: the illustration comes back", r);
    await page.close();
  }
  }
  await browser.close();
  console.log(bad ? `\n${bad} check(s) failed` : "\nall checks passed"); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
