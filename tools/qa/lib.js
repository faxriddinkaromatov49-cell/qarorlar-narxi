"use strict";
/* Shared parts of the QA harness: arguments, static server, browser sessions, waiting for a stage, reading pixels. */
const fs = require("fs"),
  http = require("http"),
  path = require("path"),
  zlib = require("zlib"),
  { spawnSync } = require("child_process");
const probe = require("./probe.js");
/* Playwright waits for document.fonts.ready before every screenshot. One font file that hangs on the network would then
   stop the whole run, so the harness waits for the fonts itself, once per page and with a limit (Lab.open). */
process.env.PW_TEST_SCREENSHOT_NO_FONTS_READY = "1";

function playwright() {
  try {
    return require("playwright");
  } catch (e) {
    console.error(
      "Playwright was not found. It must be installed globally (npm i -g playwright) with NODE_PATH pointing to the global folder."
    );
    process.exit(2);
  }
}
/* WebGL without a graphics card needs these (contract, section 7). */
const GL_ARGS = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* --key value and --flag. kinds: { base: "text", width: "number", shots: "flag" } */
function parseArgs(argv, kinds, usage) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i].replace(/^--/, "");
    if (!argv[i].startsWith("--") || !(k in kinds)) {
      console.error(`Unknown option: ${argv[i]}\n\n${usage}`);
      process.exit(2);
    }
    if (kinds[k] === "flag") {
      out[k] = true;
      continue;
    }
    const v = argv[++i];
    if (v === undefined || v.startsWith("--") || (kinds[k] === "number" && !(Number(v) > 0))) {
      console.error(`--${k} needs a ${kinds[k] === "number" ? "positive number" : "value"}\n\n${usage}`);
      process.exit(2);
    }
    out[k] = kinds[k] === "number" ? Number(v) : v;
  }
  return out;
}

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".json": "application/json",
  ".csv": "text/csv; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".avif": "image/avif",
  ".ico": "image/x-icon",
  ".glb": "model/gltf-binary",
  ".gltf": "model/gltf+json",
  ".bin": "application/octet-stream",
  ".woff2": "font/woff2",
  ".wasm": "application/wasm",
  ".mp4": "video/mp4"
};
/* A plain static server for a folder, on a free port. */
function serve(root) {
  const top = fs.realpathSync(root);
  const srv = http.createServer((req, res) => {
    let p;
    try {
      p = decodeURIComponent(new URL(req.url, "http://x").pathname);
    } catch (e) {
      res.writeHead(400);
      return res.end();
    }
    let f = path.join(top, path.normalize(p));
    if (p.endsWith("/")) f = path.join(f, "index.html");
    if (!f.startsWith(top + path.sep) || /(^|\/)\.git(\/|$)/.test(p)) {
      res.writeHead(403);
      return res.end();
    }
    fs.readFile(f, (err, buf) => {
      if (err) {
        res.writeHead(404, { "content-type": "text/plain" });
        return res.end("not found");
      }
      res.writeHead(200, {
        "content-type": MIME[path.extname(f).toLowerCase()] || "application/octet-stream",
        "cache-control": "no-store"
      });
      res.end(buf);
    });
  });
  return new Promise((ok, no) => {
    srv.on("error", no);
    srv.listen(0, "127.0.0.1", () =>
      ok({
        base: `http://127.0.0.1:${srv.address().port}/`,
        close: () => {
          srv.closeAllConnections();
          srv.close();
        }
      })
    );
  });
}
/* Node ignores HTTPS_PROXY unless it is told at start-up. Only needed for a base like https://... on a machine behind a proxy. */
function viaProxy(base) {
  const env = process.env;
  if (!/^https:/.test(base || "") || !(env.HTTPS_PROXY || env.https_proxy) || env.NODE_USE_ENV_PROXY) return;
  process.exit(
    spawnSync(process.execPath, process.argv.slice(1), { stdio: "inherit", env: { ...env, NODE_USE_ENV_PROXY: "1" } }).status ?? 2
  );
}
/* "http://host:1234", ".../folder" and ".../index.html" all mean the folder that holds index.html. */
const normBase = (b) => {
  const u = new URL(b);
  u.search = u.hash = "";
  u.pathname = u.pathname.replace(/[^/]*\.html$/, "").replace(/\/*$/, "/");
  return u.href;
};
async function get(url) {
  const r = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(30000) });
  return { status: r.status, buf: Buffer.from(await r.arrayBuffer()) };
}

const FONTS = /^https:\/\/fonts\.(googleapis|gstatic)\.com\//;
const ONLY_3D = /three[^/]*\.js|\/js\/stage\/|\/vendor\/|\.(glb|gltf|wasm)(\?|$)/i; // files that only 3D needs
/* Opens pages. Google Fonts files are downloaded once per run and replayed, so 20 pages do not mean 20 downloads. */
class Lab {
  constructor(base) {
    this.base = base;
    this.fonts = new Map();
    this.sessions = [];
    this.browsers = {};
  }
  async browser(gl) {
    const k = gl ? "gl" : "plain";
    if (!this.browsers[k]) this.browsers[k] = playwright().chromium.launch({ args: gl ? GL_ARGS : [] });
    return this.browsers[k];
  }
  /* spec: { id, w, h, lang, three: "off"|"force", manual, still, motionOff, dsf, touch, hold, clock }
     hold = keep the 3D files back until the page has painted and its fonts are in (at most 8 s). So "the first paint does not
     wait for 3D" is tested as cause and effect, and late fonts cannot be mistaken for a jump caused by 3D.
     hold: "for good" = never let them through: the page stays as it is while 3D is loading, with the poster.
     clock = Playwright's replacement clock, so that film.js can stop and move the page's timers. */
  async open(spec) {
    const b = await this.browser(spec.three === "force");
    const ctx = await b.newContext({
      viewport: { width: spec.w, height: spec.h },
      deviceScaleFactor: spec.dsf || 1,
      reducedMotion: spec.still ? "reduce" : "no-preference",
      isMobile: !!spec.touch,
      hasTouch: !!spec.touch
    });
    ctx.setDefaultTimeout(60000);
    await ctx.addInitScript(probe);
    await ctx.addInitScript((lang) => {
      try {
        localStorage.setItem("qn-lang", lang);
      } catch (e) {}
    }, spec.lang || "uz");
    await ctx.route(FONTS, (route) => {
      const hit = this.fonts.get(route.request().url());
      return hit ? route.fulfill(hit) : route.continue();
    });
    const page = await ctx.newPage(),
      s = {
        spec,
        id: spec.id,
        ctx,
        page,
        closing: false,
        console: [],
        errors: [],
        failed: [],
        bad: [],
        cancelled: [],
        urls: [],
        waiting: new Set(),
        ok: 0
      };
    const release = async () => {
      for (const end = Date.now() + 8000; Date.now() < end; await sleep(50)) {
        const [paint, fonts] = await page
          .evaluate(() => [performance.getEntriesByName("first-contentful-paint").length > 0, document.fonts.status === "loaded"])
          .catch(() => [false, false]);
        s.painted = paint;
        if (paint && fonts) break;
      }
      s.released = await page.evaluate(() => performance.now()).catch(() => 0);
    };
    let held;
    if (spec.hold)
      await ctx.route(ONLY_3D, async (route) => {
        if (spec.hold === "for good") return;
        await (held = held || release());
        await route.continue().catch(() => {});
      });
    page.on("console", (m) => s.console.push({ type: m.type(), text: m.text(), url: m.location().url || "" }));
    page.on("pageerror", (e) => s.errors.push(String((e && e.message) || e)));
    page.on("crash", () => s.errors.push("the page crashed"));
    page.on("request", (r) => {
      s.urls.push(r.url());
      s.waiting.add(r.url());
    });
    page.on("requestfinished", (r) => s.waiting.delete(r.url()));
    page.on("response", async (r) => {
      if (r.status() >= 400) s.bad.push({ url: r.url(), why: "HTTP " + r.status() });
      else s.ok++;
      if (FONTS.test(r.url()) && r.status() === 200 && !this.fonts.has(r.url())) {
        try {
          const h = r.headers();
          this.fonts.set(r.url(), {
            status: 200,
            body: await r.body(),
            headers: { "content-type": h["content-type"], "access-control-allow-origin": "*", "timing-allow-origin": "*" }
          });
        } catch (e) {}
      }
    });
    page.on("requestfailed", (r) => {
      if (s.closing) return;
      s.waiting.delete(r.url());
      const why = (r.failure() || {}).errorText || "failed";
      if (why === "net::ERR_ABORTED") s.cancelled.push(r.url());
      else s.failed.push({ url: r.url(), why });
    });
    this.sessions.push(s);
    if (spec.clock) await page.clock.install();
    const q = ["3d=" + spec.three];
    if (spec.manual) q.push("clock=manual");
    if (spec.motionOff) q.push("motion=off");
    try {
      await page.goto(this.base + "index.html?" + q.join("&"), { waitUntil: "load", timeout: 90000 });
      await page.evaluate(() => Promise.race([document.fonts.ready.then(() => 1), new Promise((r) => setTimeout(r, 8000))]));
    } catch (e) {
      await this.close(s);
      throw e;
    }
    return s;
  }
  async close(s) {
    s.closing = true;
    await s.ctx.close().catch(() => {});
  }
  async end() {
    for (const b of Object.values(this.browsers)) await (await b).close().catch(() => {});
  }
}

/* Waits for a stage. Answers "ok", or a sentence that says what went wrong. */
async function waitStage(s, name = "hero", ms = 90000) {
  const end = Date.now() + ms;
  let last = "";
  while (Date.now() < end) {
    last = await s.page.evaluate((n) => {
      const h = (window.__qnStage || {})[n],
        c = document.documentElement.classList,
        M = window.QN3D || {},
        R = window.__qa.ready;
      if (M.mode === "off") return "nogl";
      if (c.contains(n === "hero" ? "no3d" : "no3d-" + n)) return "down";
      if (!h) return "";
      if (!R[n]) {
        R[n] = "wait";
        Promise.resolve(h.ready).then(
          () => {
            R[n] = "ok";
          },
          (e) => {
            R[n] = "ready was rejected: " + ((e && e.message) || e);
          }
        );
      }
      return R[n] === "wait" ? "" : R[n];
    }, name);
    if (last) break;
    await sleep(100);
  }
  if (last === "ok") return "ok";
  const said = s.console.filter((m) => m.type === "warning" && /3D off/.test(m.text)).map((m) => m.text)[0];
  if (last === "nogl") return "this browser has no WebGL2, so 3D cannot start";
  if (last === "down") return `the ${name} stage failed and the page fell back to 2D` + (said ? ` (${said.slice(0, 200)})` : "");
  return (
    last ||
    `the ${name} stage was not ready after ${Math.round(ms / 1000)} s (window.__qnStage.${name} ${await s.page.evaluate((n) => ((window.__qnStage || {})[n] ? "exists, but its ready promise never resolved" : "was never set"), name)})`
  );
}
/* Brings the hero to rest. Manual clock: advance it with tick(). Live clock: wait. Answers the final state(), with `stuck` when it never rests. */
async function settle(s, first = 4000) {
  if (s.spec.manual) {
    let st;
    for (let i = 0; i < 8; i++) {
      st = await s.page.evaluate(
        (ms) => {
          const h = window.__qnStage.hero;
          h.tick(ms);
          return h.state();
        },
        i ? 2000 : first
      );
      if (!st.moving && st.view === "rest") return st;
    }
    return { ...st, stuck: "still moving after tick() advanced the clock by 18 s" };
  }
  const end = Date.now() + 90000;
  let st,
    still = 0;
  while (Date.now() < end) {
    st = await s.page.evaluate(() => window.__qnStage.hero.state());
    still = !st.moving && st.view === "rest" ? still + 1 : 0;
    if (still >= 2) return st;
    await sleep(120);
  }
  return { ...st, stuck: "still moving 90 s after the last input" };
}
/* Types into the income field like a person: select all, then key by key. */
async function typeIncome(s, text) {
  await s.page.evaluate(() => {
    const i = document.querySelector("#pay");
    i.focus({ preventScroll: true });
    i.select();
  });
  await s.page.keyboard.type(text);
  await inPageMs(s, 220); // the page recalculates 150 ms after the last key
}
/* Waits on the page's own clock: timers that the page started earlier with a shorter delay have run by then, however busy the machine is. */
const inPageMs = (s, ms) => s.page.evaluate((ms) => new Promise((r) => setTimeout(r, ms)), ms);

/* 8-bit PNG without interlacing, which is what Chromium writes. */
function png(buf) {
  let p = 8,
    w = 0,
    h = 0,
    bpp = 0;
  const parts = [];
  while (p < buf.length) {
    const len = buf.readUInt32BE(p),
      type = buf.toString("latin1", p + 4, p + 8),
      d = p + 8;
    if (type === "IHDR") {
      w = buf.readUInt32BE(d);
      h = buf.readUInt32BE(d + 4);
      if (buf[d + 8] !== 8 || buf[d + 12] || ![2, 6].includes(buf[d + 9])) throw new Error("unexpected PNG format");
      bpp = buf[d + 9] === 6 ? 4 : 3;
    } else if (type === "IDAT") parts.push(buf.subarray(d, d + len));
    else if (type === "IEND") break;
    p = d + len + 4;
  }
  const raw = zlib.inflateSync(Buffer.concat(parts)),
    row = w * bpp,
    px = Buffer.allocUnsafe(row * h);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (row + 1)],
      src = y * (row + 1) + 1,
      dst = y * row,
      up = dst - row;
    for (let i = 0; i < row; i++) {
      const a = i >= bpp ? px[dst + i - bpp] : 0,
        b = y ? px[up + i] : 0;
      let v = raw[src + i];
      if (f === 1) v += a;
      else if (f === 2) v += b;
      else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) {
        const c = y && i >= bpp ? px[up + i - bpp] : 0,
          q = a + b - c,
          pa = Math.abs(q - a),
          pb = Math.abs(q - b),
          pc = Math.abs(q - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      px[dst + i] = v;
    }
  }
  return { w, h, bpp, px };
}
const LIN = Array.from({ length: 256 }, (_, i) => {
  const c = i / 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
});
const lum = ([r, g, b]) => 0.2126 * LIN[Math.round(r)] + 0.7152 * LIN[Math.round(g)] + 0.0722 * LIN[Math.round(b)];
const contrast = (a, b) => {
  const x = lum(a),
    y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};
/* Contrast of one text colour against the pixels under its box. The box is cut into 4x4 px cells and each cell is averaged.
   `worst` = the worst cell, `common` = the 15th percentile (ignores a thin line that crosses a label). */
function sample(img, box, rgb, a) {
  const x0 = Math.max(0, Math.round(box.x)),
    y0 = Math.max(0, Math.round(box.y)),
    x1 = Math.min(img.w, Math.round(box.x + box.w)),
    y1 = Math.min(img.h, Math.round(box.y + box.h)),
    cells = [];
  for (let y = y0; y < y1; y += 4)
    for (let x = x0; x < x1; x += 4) {
      let r = 0,
        g = 0,
        b = 0,
        n = 0;
      for (let j = y; j < Math.min(y + 4, y1); j++)
        for (let i = x; i < Math.min(x + 4, x1); i++) {
          const o = (j * img.w + i) * img.bpp;
          r += img.px[o];
          g += img.px[o + 1];
          b += img.px[o + 2];
          n++;
        }
      if (n < 4) continue;
      const bg = [r / n, g / n, b / n],
        fg = rgb.map((c, k) => c * a + bg[k] * (1 - a));
      cells.push({ c: contrast(fg, bg), bg, fg });
    }
  if (!cells.length) return null;
  cells.sort((p, q) => p.c - q.c);
  return { worst: cells[0], common: cells[Math.floor(cells.length * 0.15)], middle: cells[cells.length >> 1] };
}
/* The most common colour `d` px outside a box, or outside a circle when the box is `round`: the surroundings of a chart mark. */
function around(img, box, d = 4) {
  const n = new Map(),
    put = (x, y) => {
      if (x < 0 || y < 0 || x >= img.w || y >= img.h) return;
      const o = (y * img.w + x) * img.bpp,
        k = [img.px[o], img.px[o + 1], img.px[o + 2]].join();
      n.set(k, (n.get(k) || 0) + 1);
    };
  const x0 = Math.floor(box.x) - d,
    y0 = Math.floor(box.y) - d,
    x1 = Math.ceil(box.x + box.w) + d,
    y1 = Math.ceil(box.y + box.h) + d;
  if (box.round)
    for (let i = 0; i < 48; i++)
      put(
        Math.floor(box.x + box.w / 2 + (box.w / 2 + d) * Math.cos((i * Math.PI) / 24)),
        Math.floor(box.y + box.h / 2 + (box.h / 2 + d) * Math.sin((i * Math.PI) / 24))
      );
  else {
    for (let x = x0; x <= x1; x++) {
      put(x, y0);
      put(x, y1);
    }
    for (let y = y0; y <= y1; y++) {
      put(x0, y);
      put(x1, y);
    }
  }
  if (!n.size) return null;
  return [...n]
    .sort((a, b) => b[1] - a[1])[0][0]
    .split(",")
    .map(Number);
}
/* Share of pixels that differ clearly between two screenshots of the same size. */
function changed(a, b, tol = 24) {
  if (a.w !== b.w || a.h !== b.h) return 1;
  let n = 0;
  for (let i = 0, k = a.w * a.h; i < k; i++) {
    const p = i * a.bpp,
      q = i * b.bpp;
    if (Math.abs(a.px[p] - b.px[q]) + Math.abs(a.px[p + 1] - b.px[q + 1]) + Math.abs(a.px[p + 2] - b.px[q + 2]) > tol) n++;
  }
  return n / (a.w * a.h);
}
const hex = (c) => "#" + c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");

module.exports = {
  parseArgs,
  serve,
  normBase,
  viaProxy,
  get,
  Lab,
  inPageMs,
  ONLY_3D,
  waitStage,
  settle,
  typeIncome,
  png,
  contrast,
  sample,
  around,
  changed,
  hex,
  sleep,
  playwright,
  GL_ARGS,
  FONTS
};
