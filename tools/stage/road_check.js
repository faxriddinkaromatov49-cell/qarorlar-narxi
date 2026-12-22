#!/usr/bin/env node
/*
 * Qarorlar narxi · tools/stage/road_check.js · does the time road show what the page says?
 *   python3 -m http.server 8304 &   then   node tools/stage/road_check.js [--port 8304]
 * For every decision, in both languages: state() equals QN.delay(), the number of lit slabs equals the years the card counts,
 * the caption equals the card. Then: keyboard, the link to the card, first drive, slabs behind the nose, wheels that roll,
 * reduced motion, 3D off, a stage that fails, mount → destroy → mount, graphics contexts, idle frames, budget.
 */
const { chromium } = require("playwright");
const arg = (n, d) => { const i = process.argv.indexOf("--" + n); return i > 0 ? process.argv[i + 1] : d; };
const base = `http://localhost:${arg("port", "8304")}/index.html`;
const GL = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"];
let bad = 0;
const ok = (name, pass, info = "") => { if (!pass) bad++; console.log(`${pass ? "PASS" : "FAIL"}  ${name}${info ? "  " + info : ""}`); };

async function open(browser, query, w = 1280, h = 800, extra = {}) {
  const page = await browser.newPage(Object.assign({ viewport: { width: w, height: h } }, extra));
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
  for (const [w, h] of [[1280, 800], [390, 844]]) {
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

  /* 2. first choice, first drive, slabs behind the nose, wheels */
  {
    const page = await open(browser, "?3d=force&clock=manual"); await toRoad(page);
    const first = await page.evaluate(() => { const s = window.__qnStage.road.state(), closed = QN.delay().filter((r) => !r.open && !r.noAct); return { s, best: Math.max(...closed.map((r) => r.end - r.E)) }; });
    ok("first choice is the longest closed decision", first.s.end - first.s.E === first.best, `${first.s.id}, ${first.best} years`);
    ok("the first drive starts when the picture is on the screen", first.s.moving && first.s.carYear === first.s.E);
    const run = await page.evaluate(() => {
      const S = window.__qnStage.road, car = S.dev.car, out = []; const m = new S.dev.THREE.Matrix4();
      let z = car.group.position.z, turned = 0, last = null, slip = 0;
      const angle = () => { car.wheels.getMatrixAt(0, m); return Math.atan2(m.elements[6], m.elements[5]); };      // where the wheel's own "up" points now
      last = angle();
      for (let i = 0; i < 900 && S.state().moving; i++) {
        S.tick(20); S.dev.stage.renderer.getContext().finish(); /* the software renderer must not pile up frames */ const a = angle(); let d = a - last; d = Math.atan2(Math.sin(d), Math.cos(d)); last = a;
        const dz = Math.abs(car.group.position.z - z); z = car.group.position.z; turned += Math.abs(d);
        const nose = (z - car.size.length / 2) / -0.7 + QN.tl.from, s = S.state();
        slip = Math.max(slip, Math.abs(Math.abs(d) - dz / 0.316)); out.push(Math.abs(nose - s.lit[1]));
      }
      return { gap: Math.max(...out), steps: out.length, slip, turned };
    });
    ok("slabs light up exactly to the nose of the car", run.gap < 0.02, `largest gap ${run.gap.toFixed(4)} years in ${run.steps} steps`);
    ok("wheels roll as far as the car moves", run.slip < 0.03, `largest slip ${run.slip.toFixed(4)} rad per step, ${run.turned.toFixed(1)} rad in all`);

    /* keyboard */
    await page.focus('.tr-pick button'); await page.keyboard.press("Tab"); await page.keyboard.press("Enter"); await page.evaluate(() => window.__qnStage.road.tick(5000));
    const kb = await page.evaluate(() => ({ sel: window.__qnStage.road.state().id, second: document.querySelectorAll(".tr-pick button")[1].dataset.id, ring: getComputedStyle(document.activeElement).outlineStyle + " " + getComputedStyle(document.activeElement).outlineColor }));
    ok("Tab and Enter choose a decision, the focus ring shows", kb.sel === kb.second && /^solid/.test(kb.ring), kb.ring);
    await page.keyboard.press("Tab");
    /* the link leads to the card and opens nothing */
    const before = await page.evaluate(() => document.querySelectorAll("details[open], .tl-card:not([hidden])").length);
    await page.click(".tr-more"); await page.waitForTimeout(1200);
    const card = await page.evaluate(() => { const id = window.__qnStage.road.state().id, r = document.querySelector(`#dc-list .dc[data-id="${id}"]`).getBoundingClientRect(); return { top: r.top, h: innerHeight, open: document.querySelectorAll("details[open], .tl-card:not([hidden])").length, focus: document.activeElement.id }; });
    ok("the link shows the card and opens nothing", card.top >= 0 && card.top < card.h / 2 && card.open === before, `card at ${Math.round(card.top)} px, focus on ${card.focus}`);
    await page.close();
  }

  /* 3. mount → destroy → mount, contexts */
  {
    const page = await open(browser, "?3d=force&clock=manual"); await toRoad(page);
    const res = await page.evaluate(async () => {
      const m = await import("./js/stage/road.js"), el = document.querySelector("#stage-road"), html = document.querySelector(".road").outerHTML.length;
      window.__qnStage.road.dev.stage.destroy; // the page's own stage stays; a second road element is used for the cycle
      const box = document.createElement("div"); box.className = "road"; box.style.cssText = "position:relative;width:900px;height:500px"; box.innerHTML = '<div class="stage" style="height:500px"></div><div class="road-ui"></div>'; document.body.prepend(box);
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
  await browser.close();
  console.log(bad ? `\n${bad} check(s) failed` : "\nall checks passed"); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
