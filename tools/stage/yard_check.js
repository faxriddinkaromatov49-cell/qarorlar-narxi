#!/usr/bin/env node
/*
 * Qarorlar narxi · tools/stage/yard_check.js · checks of the export scene ("100 cars").
 *
 *   python3 -m http.server 8305 &                      (in the repo root)
 *   node tools/stage/yard_check.js                     (options: --port 8305  --only counts,plates,fold,paper,street,start,widths,drive,poster,mount,lost,still,off,idle  --w 641,1366x650)
 *
 * counts  the scene's state and the cars in the picture against QN.exports(), in both languages. The cars are counted
 *         from the pixels: every car is drawn once in its own flat colour, then the colours beyond the line are counted.
 * plates  the number plates are empty while everybody is at home, a plate gets its text only when the last car of its country has left the line
 *         behind it, there is never any other text on it, "play again" empties all three
 * fold    3D on: the bars are in a closed table under the scene, a source line stands open above it, the key opens it (the bars have their own source line, which also explains their midpoint), the page keeps its height
 *         when the scene takes over; a scene that fails gives the bars back, open
 * paper   in print the bars are open and the scene is gone; for screen readers the three numbers are there from the start
 * street  only the picture that is shown is loaded: the queue with 3D on, the owner's illustration without
 * start   the cars set off when about 80 percent of the picture is on the screen, not before; a window too low for that starts it too
 * widths  320 to 1920 px: every one of the 300 cars is visible, the cars beyond the line cover the share of the paint that they are of the hundred
 *         (within 3 points: 64 cars must look like 64 percent, not like one half), no label covers a car, no label leaves the picture or
 *         touches another one or comes nearer than 12 px to its edge, the side words stand inside the page margin wherever the first lot leaves
 *         room for them, label text has a contrast of at least 4.5 : 1 against the pixels behind it
 * drive   no car touches the one in front of it at any time, nobody moves sideways, everybody arrives in his own bay
 * poster  the poster file and the first live frame are the same picture
 * mount   mount, destroy, mount again (six times): nothing is left behind
 * lost    the graphics context is taken away and given back: poster meanwhile, the same picture afterwards
 * still   reduced motion: the final state is the first frame, and nothing moves
 * off     3D off: the scene is absent, its files are not requested, the bars are there
 * idle    after the movement no frame is drawn; the budget (40 draw calls) is kept
 */
const arg = (name, d) => { const i = process.argv.indexOf("--" + name); return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : d; };
const base = `http://localhost:${arg("port", "8305")}/index.html`, only = arg("only", "").split(",").filter(Boolean);
const LAUNCH = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"];
let bad = 0;
const say = (ok, name, detail) => { if (!ok) bad++; console.log((ok ? "PASS  " : "FAIL  ") + name + (detail ? "  " + detail : "")); };

/* runs in the page: draws every car once in a flat colour of its own and returns, per car, its pixels */
function census() {
  const y = window.__qnStage.yard, d = y.dev, b = d.built, T = d.THREE, r = d.stage.renderer;
  const { w, h } = d.stage.size, k = Math.max(1, Math.round(1200 / w)), W = w * k, H = h * k;
  const rt = new T.WebGLRenderTarget(W, H, { samples: 0 }), old = b.cars.material;
  const id = new T.ShaderMaterial({ uniforms: b.cars.userData.clock, vertexShader: `${window.__drive}\nflat varying float vId;\nvoid main() { vec3 p = position; p.z += qnDrive().x; vId = float( gl_InstanceID ) + 1.0; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4( p, 1.0 ); }`,
    fragmentShader: "flat varying float vId; void main() { gl_FragColor = vec4( mod( vId, 256.0 ) / 255.0, floor( vId / 256.0 ) / 255.0, 0.0, 1.0 ); }" });
  const hidden = []; b.group.traverse((n) => { if (n.isMesh && n !== b.cars) { hidden.push([n, n.visible]); n.visible = false; } });
  b.cars.material = id; r.setRenderTarget(rt); r.setClearColor(0, 1); r.clear(); r.render(d.stage.scene, d.camera);
  const px = new Uint8Array(W * H * 4); r.readRenderTargetPixels(rt, 0, 0, W, H, px); r.setRenderTarget(null);
  b.cars.material = old; hidden.forEach(([n, v]) => { n.visible = v; }); rt.dispose(); id.dispose();
  const line = d.project(0, 0, 0)[1] * h, seen = new Map(), at = new Int16Array(W * H);
  for (let i = 0; i < W * H; i++) { const c = px[i * 4] + px[i * 4 + 1] * 256; if (!c) continue; const yy = h - (Math.floor(i / W) + 0.5) / k, s = seen.get(c) || { n: 0, sum: 0 }; s.n++; s.sum += yy; seen.set(c, s); at[(H - 1 - Math.floor(i / W)) * W + i % W] = c; }
  const lots = window.QN.exports().map((e, li) => { let beyond = 0, home = 0, least = Infinity, over = 0, all = 0; for (let i = li * 100; i < li * 100 + 100; i++) { const s = seen.get(i + 1); if (!s) { least = 0; continue; } least = Math.min(least, s.n / k / k); all += s.n; if (s.sum / s.n < line) { beyond++; over += s.n; } else home++; } return { id: e.id, beyond, home, least: +least.toFixed(1), share: +(100 * over / all).toFixed(1) }; });
  const box = d.stage.el.getBoundingClientRect(), labels = [];
  d.stage.el.querySelectorAll(".yard-side, .yard-who, .yard-plate").forEach((n) => {
    const q = n.getBoundingClientRect(), ring = n.className === "yard-plate" ? 2 : 0, x0 = q.left - box.left - ring, y0 = q.top - box.top - ring, x1 = q.right - box.left + ring, y1 = q.bottom - box.top + ring;
    let cover = 0; for (let yy = Math.max(0, Math.floor(y0 * k)); yy < Math.min(H, y1 * k); yy++) for (let xx = Math.max(0, Math.floor(x0 * k)); xx < Math.min(W, x1 * k); xx++) if (at[yy * W + xx]) cover++;
    labels.push({ cls: n.className, text: n.textContent, x0, y0, x1, y1, cover: Math.round(cover / k / k), size: parseFloat(getComputedStyle(n).fontSize), small: Math.min(...[n, ...n.querySelectorAll("*")].filter((m) => [...m.childNodes].some((t) => t.nodeType === 3 && t.data.trim())).map((m) => parseFloat(getComputedStyle(m).fontSize)).filter((v) => v > 0)) });
  });
  y.tick(0);
  return { lots, labels, w, h };
}
/* runs in the page: worst and average contrast of the label texts against the picture right behind them */
function contrast() {
  const y = window.__qnStage.yard, d = y.dev, cv = document.createElement("canvas"), c = d.stage.canvas; cv.width = c.width; cv.height = c.height;
  y.tick(0); const g = cv.getContext("2d", { willReadFrequently: true }); g.drawImage(c, 0, 0);
  const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }, lum = (a) => 0.2126 * lin(a[0]) + 0.7152 * lin(a[1]) + 0.0722 * lin(a[2]);
  const box = d.stage.el.getBoundingClientRect(), k = c.width / box.width, out = [];
  d.stage.el.querySelectorAll(".yard-side, .yard-who, .yard-who small").forEach((n) => {
    const q = n.getBoundingClientRect(), t = lum(getComputedStyle(n).color.match(/\d+/g).map(Number)), im = g.getImageData(Math.max(0, (q.left - box.left) * k), Math.max(0, (q.top - box.top) * k), Math.max(1, q.width * k), Math.max(1, q.height * k)).data, L = [];
    for (let i = 0; i < im.length; i += 4) L.push(lum([im[i], im[i + 1], im[i + 2]]));
    L.sort((a, b) => a - b); const at = (p) => L[Math.min(L.length - 1, Math.floor(L.length * p))];
    out.push({ text: n.textContent, p95: +((t + 0.05) / (at(0.95) + 0.05)).toFixed(2), worst: +((t + 0.05) / (at(1) + 0.05)).toFixed(2) });
  });
  return out;
}

(async () => {
  let chromium;
  try { ({ chromium } = require("playwright")); } catch (e) { console.error("Playwright is not installed (npm i -g playwright)."); process.exit(2); }
  const browser = await chromium.launch({ args: LAUNCH });
  const want = (n) => !only.length || only.includes(n);
  async function open(query, w = 1280, h = 800, dpr = 1, mount = true) {
    const page = await (await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr })).newPage();
    page.logs = []; page.asked = [];
    page.on("pageerror", (e) => page.logs.push("pageerror " + e.message));
    page.on("console", (m) => { if (m.type() === "error" || (m.type() === "warning" && !/GPU stall|GL Driver|preloaded using link preload/.test(m.text()))) page.logs.push(m.type() + " " + m.text().slice(0, 300)); });
    page.on("request", (r) => page.asked.push(new URL(r.url()).pathname));
    await page.goto(base + query, { waitUntil: "load", timeout: 120000 });
    if (mount) {
      await page.evaluate(() => document.querySelector(".yard").scrollIntoView({ block: "start", behavior: "instant" }));
      await page.waitForFunction(() => window.__qnStage && window.__qnStage.yard && window.__qnStage.yard.show, null, { timeout: 90000 });
      await page.evaluate(async () => { await window.__qnStage.yard.ready; await document.fonts.ready; window.__drive = (await import("./js/stage/yard.js")).DRIVE; });
    }
    return page;
  }
  const shut = (page) => page.context().close();
  try {
    if (want("counts")) for (const lang of ["uz", "en"]) {
      const page = await open("?3d=force&clock=manual");
      await page.click(`.lang button[data-lang="${lang}"]`);
      const r = await page.evaluate(`(() => { const y = window.__qnStage.yard; y.show("rest"); const s = y.state(), c = (${census})(); return { s, c, e: window.QN.exports(), bars: [...document.querySelectorAll("#chart-export .bar-row")].map((n) => ({ name: n.querySelector("div").firstChild.textContent, year: n.querySelector("small").textContent, label: n.querySelector(".bar-val").textContent })), plates: [...document.querySelectorAll(".yard-tag")].map((n) => ({ name: n.querySelector(".yard-who").firstChild.textContent, year: n.querySelector("small").textContent, label: n.querySelector(".yv").textContent })), sides: [...document.querySelectorAll(".yard-side")].map((n) => n.textContent), t: [window.QN.t("yard_abroad"), window.QN.t("yard_home")] }; })()`);
      r.e.forEach((e, i) => {
        const lo = e.range ? e.range[0] : Math.round(e.pct), hi = e.range ? e.range[1] : lo, st = r.s.lots[i], c = r.c.lots[i];      /* an exact share is shown in whole cars */
        const exp = { id: e.id, abroad: Math.floor(lo + 1e-9), uncertain: Math.ceil(hi - 1e-9) - Math.floor(lo + 1e-9), home: 100 - Math.ceil(hi - 1e-9) };
        say(JSON.stringify(exp) === JSON.stringify(st), `${lang} ${e.id} state`, `label ${e.label} -> ${JSON.stringify(st)}`);
        say(c.beyond === Math.ceil(hi - 1e-9) && c.beyond + c.home === 100, `${lang} ${e.id} picture`, `${c.beyond} cars beyond the line, ${c.home} at home, counted from the pixels`);
      });
      say(JSON.stringify(r.bars) === JSON.stringify(r.plates), `${lang} plates say what the bars say`, JSON.stringify(r.plates.map((p) => `${p.name} ${p.year} ${p.label}`)));
      say(JSON.stringify(r.sides) === JSON.stringify(r.t), `${lang} side labels`, JSON.stringify(r.sides));
      say(r.s.lang === lang && !page.logs.length, `${lang} language and console`, page.logs.join(" | ")); await shut(page);
    }

    if (want("plates")) for (const lang of ["uz", "en"]) {
      const page = await open("?3d=force&clock=manual"); await page.click(`.lang button[data-lang="${lang}"]`);
      const r = await page.evaluate(() => {
        const y = window.__qnStage.yard, d = y.dev, E = window.QN.exports(), M = new d.THREE.Matrix4(), mv = d.built.cars.geometry.attributes.aMove, half = d.built.length / 2;
        const read = () => [...document.querySelectorAll(".yard-tag")].map((n) => ({ on: n.classList.contains("is-on"), text: n.querySelector(".yv").textContent, box: n.querySelector(".yard-plate").getBoundingClientRect().width.toFixed(1) }));
        /* metres between the line and the tail of the last car of lot i, at t seconds: below 0 = all of them are over */
        const last = (i, t) => { let far = -Infinity; for (let k = 0; k < d.built.N; k++) if (mv.getX(k) > 0 && mv.getW(k) === i) { d.built.cars.getMatrixAt(k, M); const q = Math.min(1, Math.max(0, (t - mv.getY(k)) / mv.getZ(k))); far = Math.max(far, M.elements[14] - mv.getX(k) * q * q * q * (q * (6 * q - 15) + 10) + half); } return far; };
        y.show("home"); const home = read(), early = [], late = [], at = [null, null, null], words = new Set(); y.play();
        for (let t = 0.05; t < 5.2; t += 0.05) { y.tick(50); read().forEach((p, i) => { words.add(p.text); const over = last(i, t); if (p.on && over > 0.05) early.push(`${E[i].id} ${t.toFixed(2)} s`); if (!p.on && over < 0 && last(i, t - 0.3) < 0) late.push(`${E[i].id} ${t.toFixed(2)} s`); if (p.on && at[i] == null) at[i] = +t.toFixed(2); }); }
        const rest = read(); document.querySelector(".yard-again").click(); y.tick(50); const again = read().map((p) => p.on); y.show("rest");
        return { home, rest, early, late, at, words: [...words], labels: E.map((e) => e.label), again, same: home.every((p, i) => p.box === rest[i].box) };
      });
      say(r.home.every((p) => !p.on) && r.rest.every((p) => p.on) && !r.early.length && !r.late.length && r.words.every((w) => r.labels.includes(w)) && r.same, `${lang} plates are earned`, `empty at the start, filled after ${r.at.join(", ")} s, only ever ${r.words.join(" ")}, same size` + (r.early.length ? " · too early: " + r.early.slice(0, 3) : "") + (r.late.length ? " · too late: " + r.late.slice(0, 3) : ""));
      say(r.again.every((v) => !v) && !page.logs.length, `${lang} "play again" empties them`, page.logs.join(" | ")); await shut(page);
    }

    if (want("fold")) for (const [w, h] of [[1280, 800], [390, 844]]) {
      const page = await open("?3d=force&clock=manual", w, h, 1, false); await page.evaluate(() => document.fonts.ready);
      const look = () => page.evaluate(() => { const vis = (n) => !!n && n.checkVisibility({ contentVisibilityAuto: true, visibilityProperty: true }), d = document.querySelector(".yard-table"), src = [...document.querySelectorAll('#yard-src, [data-i18n="c1_src"]')].filter(vis), stage = document.querySelector("#stage-yard").getBoundingClientRect();
        return { open: d.open, bars: document.querySelector("#chart-export .bar-fill").checkVisibility ? document.querySelector("#chart-export .bar-fill").checkVisibility({ contentVisibilityAuto: true }) : vis(document.querySelector("#chart-export .bar-fill")), src: src.length, gap: src[0] ? Math.round(src[0].getBoundingClientRect().top - stage.bottom) : null, inside: src[0] ? !!src[0].closest("details") : null, label: d.querySelector("summary").textContent, height: document.querySelector(".export").offsetHeight }; });
      const before = await look(); await page.evaluate(() => document.querySelector(".yard").scrollIntoView({ block: "start", behavior: "instant" })); await page.waitForFunction(() => window.__qnStage && window.__qnStage.yard && window.__qnStage.yard.show, null, { timeout: 90000 }); await page.evaluate(() => window.__qnStage.yard.ready);
      const live = await look(); await page.focus(".yard-table > summary"); await page.keyboard.press("Enter"); await page.waitForTimeout(400); const opened = await look();
      await page.click('.lang button[data-lang="en"]'); const kept = (await look()).open; await page.evaluate(() => window.QN.fail("yard", new Error("test"))); await page.waitForTimeout(300); const failed = await look();
      say(!before.open && !live.open && before.src === 1 && !before.inside && before.gap >= 0 && before.gap < 260 && opened.open && opened.bars && opened.src === 2 && kept, `fold ${w} px`, `closed "${before.label}", source line ${before.gap} px under the scene, opens with the Enter key, stays open when the language changes`);
      say(Math.abs(live.height - before.height) <= 1, `fold ${w} px: no jump`, `height of the finding before and after the scene takes over: ${before.height} and ${live.height} px`);
      say(failed.open && failed.bars && failed.src === 1 && failed.inside, `fold ${w} px: scene fails`, "bars stand open, with their source line"); await shut(page);
    }

    if (want("paper")) {
      const page = await open("?3d=force&clock=manual", 1000, 900, 1, false); const sr = await page.evaluate(() => { const l = document.querySelector("#export-list"); return { items: [...l.children].map((n) => n.textContent), hidden: !!l.closest("[aria-hidden]"), labels: window.QN.exports().map((e) => `${e.name}, ${e.year}: ${e.label}`) }; });
      say(!sr.hidden && JSON.stringify(sr.items) === JSON.stringify(sr.labels), "screen readers", sr.items.join(" · "));
      await page.emulateMedia({ media: "print" }); await page.waitForTimeout(400);
      const p = await page.evaluate(() => ({ scene: getComputedStyle(document.querySelector(".yard")).display, open: document.querySelector(".yard-table").open, bar: document.querySelector("#chart-export .bar-fill").getBoundingClientRect().width, src: [...document.querySelectorAll('[data-i18n="c1_src"]')].filter((n) => n.getClientRects().length).length, button: getComputedStyle(document.querySelector(".yard-table > summary")).display }));
      await page.emulateMedia({ media: "screen" }); await page.waitForTimeout(300); const back = await page.evaluate(() => document.querySelector(".yard-table").open);
      say(p.scene === "none" && p.open && p.bar > 20 && p.src === 1 && p.button === "none" && !back, "print", `scene ${p.scene}, bars open, one source line, folded again afterwards`); await shut(page);
    }

    if (want("street")) for (const [q, w, h, file] of [["?3d=force&clock=manual", 1280, 800, "navbat-1600.webp"], ["?3d=force&clock=manual", 390, 844, "navbat-p-900.webp"], ["?3d=off", 1280, 800, "kocha-1600.webp"], ["?3d=off", 390, 844, "kocha-480.webp"]]) {
      const page = await open(q, w, h, 1, false); await page.evaluate(() => document.querySelector(".street").scrollIntoView({ block: "center", behavior: "instant" })); await page.waitForTimeout(900);
      const got = page.asked.filter((u) => /navbat|kocha/.test(u)).map((u) => u.split("/").pop()), t = await page.evaluate(() => { const im = [...document.querySelectorAll(".street img")].filter((n) => n.getClientRects().length), c = [...document.querySelectorAll(".street .credit")].filter((n) => n.getClientRects().length); return { n: im.length, ok: im[0].complete && im[0].naturalWidth > 0, alt: im[0].alt, want: window.QN.t(im[0].dataset.alt), credit: c.map((n) => n.textContent).join(" | ") }; });
      say(got.length === 1 && got[0] === file && t.n === 1 && t.ok && t.alt === t.want && t.alt && t.credit && !page.logs.length, `street picture ${q.slice(4, 9)} ${w} px`, `asked for ${got.join(", ")} only, credit "${t.credit.slice(0, 60)}"`); await shut(page);
    }

    if (want("start")) for (const [w, h] of [[1280, 800], [390, 844], [844, 390], [1280, 300]]) {
      /* mounted with a fifth of the picture on the screen: too little for the cars to set off */
      const page = await open("?3d=force&clock=manual", w, h, 1, false); await page.evaluate(() => { document.fonts.ready.then(() => { const q = document.querySelector("#stage-yard").getBoundingClientRect(); window.scrollTo({ top: q.top + scrollY + 0.2 * q.height - innerHeight, behavior: "instant" }); }); });
      await page.waitForFunction(() => window.__qnStage && window.__qnStage.yard && window.__qnStage.yard.show, null, { timeout: 90000 }); await page.evaluate(() => window.__qnStage.yard.ready); await page.waitForTimeout(150);
      const r = await page.evaluate(async () => {
        const el = document.querySelector("#stage-yard"), y = window.__qnStage.yard, top = el.getBoundingClientRect().top + scrollY, H = el.offsetHeight, bar = () => Math.max(0, document.querySelector("header.top").getBoundingClientRect().bottom), wait = (ms) => new Promise((f) => setTimeout(f, ms));
        const begun = y.state().view !== "home"; let at = null, low = false;
        for (let share = 0.25; share <= 1.001 && at == null; share += 0.05) { window.scrollTo({ top: top + H * share - innerHeight, behavior: "instant" }); await wait(120); const q = el.getBoundingClientRect(), seen = (Math.min(q.bottom, innerHeight) - Math.max(q.top, bar())) / H; low = 0.8 * H > innerHeight - bar(); if (y.state().view !== "home") at = +seen.toFixed(2); }
        return { begun, at, low };
      });
      say(!r.begun && r.at != null && (r.low ? r.at >= 0.3 && r.at < 0.8 : r.at >= 0.79 && r.at <= 0.86), `start ${w}x${h}`, `the cars set off with ${Math.round(r.at * 100)} % of the picture on the screen` + (r.low ? " (window too low for 80 %)" : "")); await shut(page);
    }

    if (want("widths")) for (const [w, h] of arg("w", "") ? arg("w", "").split(",").map((v) => { const [w, h] = v.split("x"); return [+w, +(h || 900)]; }) : [[320, 640], [360, 740], [390, 844], [430, 932], [560, 800], [640, 900], [641, 900], [768, 1024], [1024, 768], [1280, 800], [1366, 650], [844, 390], [1440, 900], [1920, 1080]]) {
      const page = await open("?3d=force&clock=manual", w, h);
      const r = await page.evaluate(`(() => { const y = window.__qnStage.yard; y.show("rest"); const rest = (${census})(), con = (${contrast})(); y.show("home"); const home = (${census})(); y.show("rest"); return { rest, home, con, margin: document.querySelector(".yard-note").getBoundingClientRect().left - document.querySelector("#stage-yard").getBoundingClientRect().left, lot: y.dev.project(y.dev.built.cx[0] - y.dev.built.lotW / 2, 0, 0)[0] * y.dev.stage.size.w, over: document.documentElement.scrollWidth - innerWidth }; })()`);
      const least = Math.min(...r.rest.lots.map((l) => l.least)), L = r.rest.labels, hits = [];
      L.forEach((a, i) => L.slice(i + 1).forEach((b) => { if (a.x0 < b.x1 - 0.5 && b.x0 < a.x1 - 0.5 && a.y0 < b.y1 - 0.5 && b.y0 < a.y1 - 0.5) hits.push(a.text + " x " + b.text); }));
      const cover = L.filter((l) => l.cover > 0).map((l) => `${l.text}: ${l.cover} px`), atHome = r.home.labels.filter((l) => l.cover > 0).map((l) => `${l.text}: ${l.cover} px`);
      const outside = L.filter((l) => l.x0 < 12 || l.y0 < 12 || l.x1 > r.rest.w - 12 || l.y1 > r.rest.h - 12).map((l) => `${l.text} ${l.x0.toFixed(1)}..${l.x1.toFixed(1)} x ${l.y0.toFixed(1)}..${l.y1.toFixed(1)}`).concat(L.filter((l) => /yard-side/.test(l.cls) && r.lot - r.margin > 100 && l.x0 < r.margin - 1).map((l) => `${l.text} ${(r.margin - l.x0).toFixed(0)} px outside the margin`)), tiny = L.filter((l) => l.small < 13).map((l) => `${l.text} ${l.size}/${l.small}`), low = r.con.filter((c) => c.p95 < 4.5), wrong = r.rest.lots.filter((l) => Math.abs(l.share - l.beyond) > 3).map((l) => `${l.beyond} cars cover ${l.share} %`);
      say(least >= 20 && !cover.length && !atHome.length && !hits.length && !outside.length && !tiny.length && !low.length && !wrong.length && r.over <= 0 && !page.logs.length, `${w} px`,
        `${r.rest.lots[0].beyond} cars cover ${r.rest.lots[0].share} % of the paint, smallest visible car ${least} px², lowest contrast ${Math.min(...r.con.map((c) => c.p95))}, smallest text ${Math.min(...L.map((l) => l.small)).toFixed(1)} px, side words from ${Math.min(...L.filter((l) => /yard-side/.test(l.cls)).map((l) => l.x0)).toFixed(0)} px (margin ${r.margin.toFixed(0)})` + [["covers cars", cover], ["covers cars before the drive", atHome], ["overlap", hits], ["outside", outside], ["under 13 px", tiny], ["low contrast", low.map((c) => c.text + " " + c.p95)], ["wrong share", wrong], ["log", page.logs]].filter((x) => x[1].length).map((x) => ` · ${x[0]}: ${x[1].join("; ")}`).join("") + (r.over > 0 ? ` · page ${r.over} px too wide` : ""));
      await shut(page);
    }

    if (want("drive")) for (const [w, h] of [[1280, 800], [390, 844]]) {
      const page = await open("?3d=force&clock=manual", w, h);
      const r = await page.evaluate(() => {
        const d = window.__qnStage.yard.dev, b = d.built, M = new d.THREE.Matrix4(), mv = b.cars.geometry.attributes.aMove, cars = [], len = b.length;
        for (let i = 0; i < b.N; i++) { b.cars.getMatrixAt(i, M); cars.push({ i, x: M.elements[12], z: M.elements[14], m: mv.getX(i), t0: mv.getY(i), T: mv.getZ(i), lot: mv.getW(i) }); }
        const pos = (c, t) => { const k = Math.min(1, Math.max(0, (t - c.t0) / c.T)); return c.z - c.m * k * k * k * (k * (6 * k - 15) + 10); };
        const cols = new Map(); cars.forEach((c) => { const k = Math.floor(c.i / 100) + ":" + (c.i % b.S.cols); (cols.get(k) || cols.set(k, []).get(k)).push(c); });
        let gap = Infinity, rest = Infinity, end = 0; cars.forEach((c) => { if (c.m > 0) end = Math.max(end, c.t0 + c.T); });
        for (let t = 0; t <= end + 0.1; t += 0.02) cols.forEach((list) => { const z = list.map((c) => pos(c, t)).sort((a, b2) => a - b2); for (let j = 1; j < z.length; j++) gap = Math.min(gap, z[j] - z[j - 1] - len); if (t === 0) rest = gap; });
        let side = 0; cols.forEach((list) => list.forEach((c) => { side = Math.max(side, Math.abs(c.x - (b.cx[Math.floor(c.i / 100)] + (c.i % b.S.cols + 0.5 - b.S.cols / 2) * 2.5))); }));
        const seats = new Set(cars.filter((c) => c.m > 0).map((c) => { const u = c.x - b.cx[Math.floor(c.i / 100)]; return Math.floor(c.i / 100) + ":" + Math.round(u / 2.5 + b.S.cols / 2 - 0.5) + ":" + Math.round((-pos(c, 99) - b.S.strip[0]) / b.S.bay.a - 0.5); }));
        return { gap, rest, end, side, movers: cars.filter((c) => c.m > 0).length, seats: seats.size };
      });
      say(r.gap > 0.1, `drive ${w} px: no contact`, `smallest gap between two bumpers at any time ${r.gap.toFixed(2)} m (parked at home: ${r.rest.toFixed(2)} m)`);
      say(r.end >= 2.5 && r.end <= 4.05, `drive ${w} px: length`, `last car parks after ${r.end.toFixed(2)} s`);
      say(r.side < 0.2 && r.seats === r.movers, `drive ${w} px: straight lanes, own bay`, `largest offset from the lane ${r.side.toFixed(2)} m, ${r.movers} cars in ${r.seats} bays`);
      await shut(page);
    }

    if (want("poster")) for (const [w, h] of [[1440, 900], [900, 900], [390, 844], [560, 900]]) {
      const page = await open("?3d=force&clock=manual", w, h);
      await page.evaluate(() => { const y = window.__qnStage.yard; y.show("home"); document.querySelector(".yard-labels").style.display = "none"; document.querySelector("#stage-yard").scrollIntoView({ block: "end", behavior: "instant" }); const st = document.createElement("style"); st.textContent = ".top{display:none!important} .yard .stage canvas,.yard .stage::before{transition:none!important}"; document.head.append(st); });
      await page.waitForTimeout(700); const el = await page.$("#stage-yard"), live = await el.screenshot();
      await page.evaluate(() => { document.querySelector("#stage-yard").classList.remove("is-live"); }); await page.waitForTimeout(300); const poster = await el.screenshot();
      const diff = await page.evaluate(async ([a, b]) => { const im = async (s) => { const i = new Image(); i.src = "data:image/png;base64," + s; await i.decode(); const c = document.createElement("canvas"); c.width = i.width; c.height = i.height; const g = c.getContext("2d"); g.drawImage(i, 0, 0); return g.getImageData(0, 0, c.width, c.height); }; const p = await im(a), q = await im(b); let s = 0; const B = 24, cols = Math.ceil(p.width / B), acc = new Float64Array(cols * Math.ceil(p.height / B) * 2); for (let i = 0; i < p.data.length; i += 4) { const e = (Math.abs(p.data[i] - q.data[i]) + Math.abs(p.data[i + 1] - q.data[i + 1]) + Math.abs(p.data[i + 2] - q.data[i + 2])) / 3; s += e; const n = i / 4, k = (Math.floor(Math.floor(n / p.width) / B) * cols + Math.floor((n % p.width) / B)) * 2; acc[k] += (p.data[i] + p.data[i + 1] + p.data[i + 2] - q.data[i] - q.data[i + 1] - q.data[i + 2]) / 3; acc[k + 1]++; } let block = 0; for (let k = 0; k < acc.length; k += 2) if (acc[k + 1]) block = Math.max(block, Math.abs(acc[k] / acc[k + 1])); return { mean: s / (p.data.length / 4), block }; }, [live.toString("base64"), poster.toString("base64")]);
      say(diff.mean < 6 && diff.block < 12, `poster ${w} px`, `mean difference ${diff.mean.toFixed(2)} of 255, largest 24 px block ${diff.block.toFixed(1)}`); await shut(page);
    }

    if (want("mount")) {
      const page = await open("?3d=force&clock=manual", 900, 700, 1, false);
      const r = await page.evaluate(async () => {
        const el = document.querySelector("#stage-yard"), m = await import("./js/stage/yard.js"), out = [];
        for (let i = 0; i < 6; i++) {
          const s = await m.mount({ el, QN: window.QN, mode: "live", first: i % 2 === 0 }); const hook = window.__qnStage.yard; await hook.ready; const gl = hook.dev.stage.renderer.getContext(), view = hook.state().view;
          const one = { canvas: el.querySelectorAll("canvas").length, labels: el.querySelectorAll(".yard-labels").length, live: el.classList.contains("is-live"), view };
          s.destroy(); s.destroy(); one.after = el.children.length + (el.classList.contains("is-live") ? 1 : 0); one.freed = gl.isContextLost(); out.push(one);
        }
        return out;
      });
      say(r.every((o, i) => o.canvas === 1 && o.labels === 1 && o.live && o.after === 0 && o.freed && o.view === (i % 2 ? "rest" : "home")) && !page.logs.length, "mount, destroy, mount (six times)", JSON.stringify(r[5]) + " " + page.logs.join(" | ")); await shut(page);
    }

    if (want("lost")) {
      const page = await open("?3d=force&clock=manual", 900, 700);
      const r = await page.evaluate(async () => {
        const y = window.__qnStage.yard, el = document.querySelector("#stage-yard"), c = y.dev.stage.canvas, ext = y.dev.stage.renderer.getContext().getExtension("WEBGL_lose_context"), wait = (ms) => new Promise((f) => setTimeout(f, ms));
        const look = () => { y.tick(0); const d = document.createElement("canvas"); d.width = 300; d.height = 158; const x = d.getContext("2d", { willReadFrequently: true }); x.drawImage(c, 0, 0, 300, 158); return x.getImageData(0, 0, 300, 158).data; };
        y.show("rest"); const a = look(); ext.loseContext(); await wait(400);
        const gone = { live: el.classList.contains("is-live"), poster: +getComputedStyle(el, "::before").opacity };
        ext.restoreContext(); await wait(2500); const b = look(); let most = 0, sum = 0; for (let i = 0; i < a.length; i++) { const d = Math.abs(a[i] - b[i]); most = Math.max(most, d); sum += d; }
        return { gone, back: el.classList.contains("is-live"), view: y.state().view, most, mean: +(sum / a.length).toFixed(3) };
      });
      say(!r.gone.live && r.gone.poster === 1 && r.back && r.view === "rest" && r.most <= 4, "graphics context lost and given back", JSON.stringify(r)); await shut(page);
    }

    if (want("still")) {
      const page = await open("?3d=force&motion=off", 900, 700); await page.waitForTimeout(2500);
      const r = await page.evaluate(() => { const y = window.__qnStage.yard; return { s: y.state(), i: y.info(), bg: getComputedStyle(document.querySelector("#stage-yard"), "::before").backgroundImage }; }); await page.waitForTimeout(2500);
      const f = await page.evaluate(() => window.__qnStage.yard.info().frames);
      say(r.s.view === "rest" && !r.s.moving && f === r.i.frames && r.bg === "none" && r.s.plates.every(Boolean), "reduced motion", `view ${r.s.view}, ${f} frames, poster ${r.bg}, all plates filled`); await shut(page);
    }

    if (want("off")) {
      const page = await open("?3d=off", 1280, 800, 1, false); await page.evaluate(() => document.querySelector("#chart-export").scrollIntoView({ block: "center", behavior: "instant" })); await page.waitForTimeout(1500);
      const r = await page.evaluate(() => ({ shown: getComputedStyle(document.querySelector(".yard")).display, bars: [...document.querySelectorAll("#chart-export .bar-val")].map((n) => n.textContent), stage: !!(window.__qnStage && window.__qnStage.yard), open: document.querySelector(".yard-table").open, button: getComputedStyle(document.querySelector(".yard-table > summary")).display })), files = page.asked.filter((u) => /yard-|yard\.js|three|lite\.glb|core\.js/.test(u));
      say(r.shown === "none" && r.bars.length === 3 && r.open && r.button === "none" && !r.stage && !files.length && !page.logs.length, "3D off", `scene ${r.shown}, bars ${r.bars.join(" ")}, files of the scene requested: ${files.length}`); await shut(page);
    }

    if (want("idle")) {
      const page = await open("?3d=force", 700, 700); const seen = [];
      await page.evaluate(() => document.querySelector("#stage-yard").scrollIntoView({ block: "center", behavior: "instant" }));
      for (let i = 0; i < 40; i++) { const s = await page.evaluate(() => window.__qnStage.yard.state()); if (seen[seen.length - 1] !== s.view) seen.push(s.view); if (s.view === "rest") break; await page.waitForTimeout(500); }
      await page.waitForTimeout(1200); const a = await page.evaluate(() => window.__qnStage.yard.info()); await page.waitForTimeout(3000); const b = await page.evaluate(() => window.__qnStage.yard.info());
      say(seen[seen.length - 1] === "rest" && a.frames === b.frames, "plays once when it comes into view, then draws nothing", `${seen.join(" -> ")}, ${a.frames} frames, ${b.frames - a.frames} in the 3 s after`);
      say(b.calls <= 40, "budget", JSON.stringify(b)); await shut(page);
    }
  } finally { await browser.close(); }
  console.log(bad ? `\n${bad} check(s) failed` : "\nall checks passed"); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
