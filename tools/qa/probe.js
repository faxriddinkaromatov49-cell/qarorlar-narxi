"use strict";
/* Runs INSIDE the page, before any site script (Playwright addInitScript). It changes nothing the reader sees.
   Part 1 counts what the page really does: WebGL draw calls and frames, animation-frame callbacks, layout shifts,
   words painted into canvases. The gates compare these counts with what the stage says about itself.
   Part 2 holds the measuring functions the gates call: visible text lines, clipping, overlaps, controls. */
module.exports = function probe() {
  if (window.top !== window || window.__qa) return;
  const qa = { gl: [], raf: { ran: 0 }, painted: [], shifts: [], liveAt: {}, ready: {}, atLoad: null };
  Object.defineProperty(window, "__qa", { value: qa });

  /* ---------- Part 1: counters ---------- */
  const byCtx = new WeakMap();
  const note = (gl, mode, n, copies, calls) => {
    let r = byCtx.get(gl);
    if (!r) {
      r = { canvas: gl.canvas, draws: 0, frames: 0, open: false, now: null, last: null };
      byCtx.set(gl, r);
      qa.gl.push(r);
    }
    // One "frame" = all draw calls made in one uninterrupted piece of script.
    if (!r.open) {
      r.open = true;
      r.frames++;
      r.now = { draws: 0, tris: 0 };
      queueMicrotask(() => {
        r.open = false;
        r.last = r.now;
      });
    }
    r.draws += calls;
    r.now.draws += calls;
    r.now.tris += copies * (mode === 4 ? n / 3 : mode === 5 || mode === 6 ? Math.max(0, n - 2) : 0);
  };
  const sum = (list, off, k) => {
    let s = 0;
    for (let i = 0; i < k; i++) s += list[off + i];
    return s;
  };
  for (const P of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) {
    if (!P) continue;
    const wrap = (o, name, read) => {
      const f = o[name];
      if (f)
        o[name] = function (...a) {
          note(this instanceof P ? this : o.__gl, ...read(a));
          return f.apply(this, a);
        };
    };
    wrap(P.prototype, "drawArrays", (a) => [a[0], a[2], 1, 1]);
    wrap(P.prototype, "drawElements", (a) => [a[0], a[1], 1, 1]);
    wrap(P.prototype, "drawRangeElements", (a) => [a[0], a[3], 1, 1]);
    wrap(P.prototype, "drawArraysInstanced", (a) => [a[0], a[2], a[3], 1]);
    wrap(P.prototype, "drawElementsInstanced", (a) => [a[0], a[1], a[4], 1]);
    const ext = P.prototype.getExtension;
    P.prototype.getExtension = function (name) {
      const x = ext.call(this, name);
      if (x && name === "WEBGL_multi_draw" && !x.__gl) {
        // three.js BatchedMesh
        x.__gl = this;
        wrap(x, "multiDrawArraysWEBGL", (a) => [a[0], sum(a[3], a[4], a[5]), 1, 1]);
        wrap(x, "multiDrawElementsWEBGL", (a) => [a[0], sum(a[1], a[2], a[6]), 1, 1]);
      }
      return x;
    };
  }
  const raf = window.requestAnimationFrame.bind(window),
    caf = window.cancelAnimationFrame.bind(window),
    waiting = new Set();
  window.requestAnimationFrame = (cb) => {
    const id = raf((t) => {
      waiting.delete(id);
      qa.raf.ran++;
      cb(t);
    });
    waiting.add(id);
    return id;
  };
  window.cancelAnimationFrame = (id) => {
    waiting.delete(id);
    caf(id);
  };
  for (const C of [window.CanvasRenderingContext2D, window.OffscreenCanvasRenderingContext2D]) {
    if (C)
      for (const m of ["fillText", "strokeText"]) {
        const f = C.prototype[m];
        C.prototype[m] = function (s, ...a) {
          if (!qa.painted.includes(String(s))) qa.painted.push(String(s));
          return f.call(this, s, ...a);
        };
      }
  }
  try {
    new PerformanceObserver((l) =>
      l.getEntries().forEach((e) =>
        qa.shifts.push({
          t: e.startTime,
          v: e.value,
          input: e.hadRecentInput,
          who: (e.sources || [])
            .map((s) => s.node && qa.path(s.node.nodeType === 1 ? s.node : s.node.parentElement))
            .filter(Boolean)
            .slice(0, 3)
        })
      )
    ).observe({ type: "layout-shift", buffered: true });
  } catch (e) {
    qa.noShift = true;
  }
  new MutationObserver((l) =>
    l.forEach((m) => {
      const el = m.target;
      if (el.id && el.id.startsWith("stage-") && el.classList.contains("is-live") && !qa.liveAt[el.id])
        qa.liveAt[el.id] = performance.now();
    })
  ).observe(document, { subtree: true, attributes: true, attributeFilter: ["class"] });
  addEventListener("load", () => {
    qa.atLoad = { t: performance.now(), plates: qa.plates(), poster: qa.poster() };
  });

  /* The hero canvas alone (the time-road stage has its own). */
  qa.drawn = (id) => {
    const l = qa.gl.filter((r) => r.canvas && r.canvas.closest && r.canvas.closest("#stage-" + id));
    return {
      draws: l.reduce((s, r) => s + r.draws, 0),
      frames: l.reduce((s, r) => s + r.frames, 0),
      last: l.length ? l[l.length - 1].last : null
    };
  };
  qa.counts = () => ({
    hero: qa.drawn("hero"),
    road: qa.drawn("road"),
    rafRan: qa.raf.ran,
    rafWaiting: waiting.size,
    said: window.__qnStage && window.__qnStage.hero && window.__qnStage.hero.info ? window.__qnStage.hero.info().frames : null
  });
  /* Something to look at in the hero box before 3D is there: a picture inside or behind it. */
  qa.poster = () => {
    const el = document.querySelector("#stage-hero");
    if (!el) return null;
    const pic = (e) =>
      e.localName === "img" ||
      /url\(/.test(getComputedStyle(e).backgroundImage) ||
      /url\(/.test(getComputedStyle(e, "::before").backgroundImage) ||
      /url\(/.test(getComputedStyle(e, "::after").backgroundImage);
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return "the stage box has no size";
    return [el, ...el.querySelectorAll("*")].some(pic) ||
      (el.parentElement &&
        [...el.parentElement.children].some(
          (e) => e !== el && /poster/.test(e.className + e.id) && [e, ...e.querySelectorAll("*")].some(pic)
        ))
      ? "yes"
      : "none";
  };

  /* ---------- Part 2: measuring ---------- */
  qa.path = (el) => {
    if (!el) return "";
    const one = (e) =>
      e.id
        ? "#" + e.id
        : e.localName +
          (typeof e.className === "string" && e.className.trim()
            ? "." + e.className.trim().split(/\s+/).slice(0, 2).join(".")
            : "");
    const out = [one(el)];
    let p = el.parentElement;
    while (p && p !== document.body && !out[0].startsWith("#") && out.length < 3) {
      out.unshift(one(p));
      p = p.parentElement;
    }
    return out.join(" > ");
  };
  const colours = new Map(),
    cc = () => (qa._cc = qa._cc || document.createElement("canvas").getContext("2d", { willReadFrequently: true }));
  qa.rgba = (css) => {
    if (colours.has(css)) return colours.get(css);
    const m = /^rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)$/.exec(css);
    let v;
    if (m) v = [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]];
    else {
      const g = cc();
      g.canvas.width = g.canvas.height = 1;
      g.clearRect(0, 0, 1, 1);
      g.fillStyle = "rgba(0,0,0,0)";
      g.fillStyle = css;
      g.fillRect(0, 0, 1, 1);
      const d = g.getImageData(0, 0, 1, 1).data;
      v = [d[0], d[1], d[2], d[3] / 255];
    }
    colours.set(css, v);
    return v;
  };
  const look = () => {
    // computed style plus what an element inherits visually; cached for one pass
    const seen = new Map();
    const f = (el) => {
      let v = seen.get(el);
      if (v) return v;
      const up = el.parentElement ? f(el.parentElement) : null,
        cs = getComputedStyle(el);
      const tiny = cs.overflowX !== "visible" && el.offsetWidth <= 1 && el.offsetHeight <= 1;
      const sr =
        tiny ||
        (cs.position === "absolute" &&
          (cs.clipPath === "inset(50%)" || /^rect\(0(px)?,? 0(px)?,? 0(px)?,? 0(px)?\)$/.test(cs.clip)));
      v = {
        cs,
        op: (up ? up.op : 1) * Number(cs.opacity),
        sr: !!(up && up.sr) || sr,
        stuck: (up && up.stuck) || cs.position === "fixed" || cs.position === "sticky",
        off: !!(up && up.off) || el.matches("[disabled],[aria-disabled='true']")
      };
      seen.set(el, v);
      return v;
    };
    return f;
  };
  const SKIP = new Set(["script", "style", "noscript", "template", "title", "desc", "metadata", "option", "textarea"]);
  const inks = new Map();
  const ink = (cs, text) => {
    // how far the letters really reach above and below the baseline, relative to the font box
    const s = (cs.textTransform === "uppercase" ? text.toUpperCase() : text).slice(0, 300),
      key = cs.fontStyle + cs.fontWeight + cs.fontSize + cs.fontFamily + "|" + s;
    if (inks.has(key)) return inks.get(key);
    const g = (qa._mc = qa._mc || document.createElement("canvas").getContext("2d"));
    g.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    const m = g.measureText(s),
      H = m.fontBoundingBoxAscent + m.fontBoundingBoxDescent || 1;
    const v = {
      top: (m.fontBoundingBoxAscent - m.actualBoundingBoxAscent) / H,
      bottom: (m.fontBoundingBoxAscent + m.actualBoundingBoxDescent) / H,
      w: m.width
    };
    inks.set(key, v);
    return v;
  };
  const ids = new WeakMap();
  let next = 1;
  const idOf = (n) => {
    if (!ids.has(n)) ids.set(n, next++);
    return ids.get(n);
  };

  /* Every visible line of text (HTML, SVG, form fields), in viewport coordinates. y0/y1 = top and bottom of the letters. */
  qa.lines = () => {
    const f = look(),
      out = [],
      range = document.createRange(),
      walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n;
    const add = (node, el, v, r, text, extra) => {
      const k = ink(v.cs, text),
        svg = el instanceof SVGElement;
      out.push({
        node,
        el,
        v,
        svg,
        text: text.trim().replace(/\s+/g, " "),
        x: r.left,
        y: r.top,
        w: r.width,
        h: r.height,
        y0: r.top + k.top * r.height,
        y1: r.top + Math.min(1.15, k.bottom) * r.height,
        ...extra
      });
    };
    while ((n = walk.nextNode())) {
      const el = n.parentElement;
      if (!/\S/.test(n.data) || !el || SKIP.has(el.localName) || !el.checkVisibility()) continue;
      const v = f(el);
      if (v.sr || v.cs.visibility !== "visible") continue;
      range.selectNodeContents(n);
      const rows = [];
      for (const r of range.getClientRects()) {
        if (r.width < 1 || r.height < 1) continue;
        const q = rows.find((o) => Math.abs(o.top - r.top) < 2 && Math.abs(o.bottom - r.bottom) < 2);
        if (q) {
          q.left = Math.min(q.left, r.left);
          q.right = Math.max(q.right, r.right);
          q.width = q.right - q.left;
        } else rows.push({ left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height });
      }
      rows.forEach((r, i) => add(n, el, v, r, n.data, { row: i, rows: rows.length }));
    }
    document.querySelectorAll("input:not([type=hidden]),textarea,select").forEach((el) => {
      const text = el.value || el.placeholder;
      if (!text || !el.checkVisibility()) return;
      const v = f(el),
        b = el.getBoundingClientRect(),
        p = (k) => parseFloat(v.cs[k]) || 0;
      if (v.sr) return;
      const left = b.left + p("borderLeftWidth") + p("paddingLeft"),
        room = b.width - p("borderLeftWidth") - p("borderRightWidth") - p("paddingLeft") - p("paddingRight");
      const h = Math.min(b.height, 1.25 * p("fontSize")),
        top = b.top + (b.height - h) / 2;
      add(el, el, v, { left, right: left + room, top, width: Math.min(room, ink(v.cs, text).w), height: h }, text, {
        row: 0,
        rows: 1,
        field: true
      });
    });
    qa.last = out;
    return out;
  };
  const hidden = (l) => l.v.op < 0.05 || qa.rgba(l.svg ? l.v.cs.fill : l.v.cs.webkitTextFillColor)[3] < 0.05;
  const gone = (l) => l.y + l.h + scrollY <= 0 || l.x + l.w + scrollX <= 0; // parked above or left of the page (skip link)

  /* What lies under a point of the text: "image" when a canvas, picture or video shows through, else "flat" or "gradient". */
  const under = (el, x, y) => {
    const st = document.elementsFromPoint(x, y);
    let i = st.indexOf(el);
    if (i < 0) i = st.findIndex((e) => e.contains(el));
    if (i < 0) return "flat";
    let grad = false;
    for (const e of st.slice(i)) {
      if (/^(img|canvas|video|picture|iframe)$/.test(e.localName)) return "image";
      const cs = getComputedStyle(e);
      if (
        /url\(/.test(
          cs.backgroundImage + getComputedStyle(e, "::before").backgroundImage + getComputedStyle(e, "::after").backgroundImage
        )
      )
        return "image";
      if (qa.rgba(cs.backgroundColor)[3] >= 0.99) return grad ? "gradient" : "flat";
      if (/gradient/.test(cs.backgroundImage)) grad = true;
    }
    return grad ? "gradient" : "flat";
  };
  /* Bottom edge of the bars that stick to the top of the screen (header, reading progress). What is under them cannot be measured
     at this scroll position. Tall sticky boxes, like a 3D scene behind the text, are not bars. `bars`: the bars themselves; only their
     own texts are in view above the edge. A cell that sticks to the left of a wide table is sticky too, but it passes under the bars
     like any other text, and measured there its ground would be the yellow progress line. */
  const stuckBars = () => {
    const line = document.querySelector(".progress"); // it grows from the left, so a hit test in the middle can miss it
    let edge = line ? Math.max(0, line.getBoundingClientRect().bottom) : 0;
    const bars = new Set();
    for (const x of [1, innerWidth / 2, innerWidth - 2])
      for (const hit of document.elementsFromPoint(x, 1))
        for (let e = hit; e && e !== document.body; e = e.parentElement) {
          if (!/^(sticky|fixed)$/.test(getComputedStyle(e).position)) continue;
          const bar = e.getBoundingClientRect();
          if (bar.height < innerHeight * 0.4) {
            edge = Math.max(edge, bar.bottom, hit.getBoundingClientRect().bottom); // the progress line hangs below the header
            bars.add(e);
          }
        }
    return { edge, bars: [...bars] };
  };
  const stuckEdge = () => stuckBars().edge;
  /* Lines in view, ready for pixel sampling. `hit` is false when another element lies on top of the line, `cut` when a box cuts it off. */
  qa.inView = ({ within, light } = {}) => {
    const vw = document.documentElement.clientWidth,
      vh = innerHeight,
      f = look(),
      { edge, bars } = stuckBars(),
      box = within ? [...document.querySelectorAll(within)] : null;
    const inside = (l) =>
      !hidden(l) &&
      l.y0 >= (l.v.stuck && bars.some((b) => b.contains(l.el)) ? 0 : edge) &&
      l.y1 <= vh &&
      l.x + l.w > 0 &&
      l.x < vw &&
      (!box || box.some((b) => b.contains(l.el)));
    return qa
      .lines()
      .map((l, i) => ({ l, i }))
      .filter(({ l }) => inside(l))
      .map(({ l, i }) => {
        const mid = Math.min(vw - 1, Math.max(0, l.x + l.w / 2)),
          cy = (l.y0 + l.y1) / 2,
          spots = [mid, Math.min(vw - 1, Math.max(0, l.x + 3)), Math.min(vw - 1, Math.max(0, l.x + l.w - 3))];
        const tops = spots.map((x) => document.elementFromPoint(x, cy)),
          mine = (t) => t && (t === l.el || l.el.contains(t) || t.contains(l.el)),
          hit = tops.some(mine),
          other = tops.find((t) => !mine(t));
        const fill = qa.rgba(l.svg ? l.v.cs.fill : l.v.cs.webkitTextFillColor),
          kinds = light ? [] : spots.map((x) => under(l.el, x, cy)),
          x = Math.max(0, l.x);
        return {
          i,
          key: idOf(l.node) + ":" + l.row,
          text: l.text.slice(0, 60),
          sel: qa.path(l.el),
          x,
          y: l.y0,
          w: Math.min(vw, l.x + l.w) - x,
          h: l.y1 - l.y0,
          top: l.y0 + scrollY,
          rgb: fill.slice(0, 3),
          a: fill[3] * l.v.op,
          size: parseFloat(l.v.cs.fontSize) * (l.svg ? scaleOf(l.el) : 1),
          weight: +l.v.cs.fontWeight,
          on: kinds.includes("image") ? "image" : kinds.includes("gradient") ? "gradient" : "flat",
          hit,
          by: other ? qa.path(other) : "",
          cut: !l.field && !!cutBy(l, f).over,
          stuck: l.v.stuck,
          disabled: l.v.off
        };
      });
  };
  const scaleOf = (el) => {
    const m = el.getScreenCTM && el.getScreenCTM();
    return m ? Math.abs(m.a) || 1 : 1;
  };

  /* Which ancestor cuts a line off (overflow hidden or clip). Scroll boxes are fine: the reader can scroll them. */
  const cutBy = (l, f) => {
    let x0 = l.x,
      x1 = l.x + l.w,
      y0 = l.y0,
      y1 = l.y1,
      jump = null,
      scroller = false;
    const mode = (cs) => (cs.position === "absolute" ? "abs" : cs.position === "fixed" ? "fix" : null);
    if (l.field) return { over: l.el.scrollWidth > l.el.clientWidth + 1 ? l.el : null, scroller };
    for (let a = l.el; a && a !== document.body && a !== document.documentElement; a = a.parentElement) {
      const { cs } = f(a);
      const frame =
        cs.transform !== "none" ||
        cs.translate !== "none" ||
        cs.scale !== "none" ||
        cs.rotate !== "none" ||
        cs.filter !== "none" ||
        cs.perspective !== "none" ||
        /paint|layout|strict|content/.test(cs.contain) ||
        !/^(normal)?$/.test(cs.containerType || "");
      if (a !== l.el && jump === "fix" && !frame) continue;
      if (a !== l.el && jump === "abs" && !frame && cs.position === "static") continue;
      if (cs.display !== "inline" && !(a instanceof SVGElement)) {
        const b = a.getBoundingClientRect(),
          L = b.left + a.clientLeft,
          R = L + a.clientWidth,
          T = b.top + a.clientTop,
          B = T + a.clientHeight;
        const roll = (o) => o === "auto" || o === "scroll",
          cut = (o) => o === "hidden" || o === "clip";
        const dots = cs.textOverflow === "ellipsis" || (cs.webkitLineClamp && cs.webkitLineClamp !== "none");
        if ((cut(cs.overflowX) && (x1 > R + 2 || x0 < L - 2)) || (cut(cs.overflowY) && (y1 > B + 2 || y0 < T - 2)))
          return { over: a, dots, scroller };
        if (dots && a.scrollWidth > a.clientWidth + 1) return { over: a, dots, scroller };
        // A line that is still waiting outside a scroll box counts as standing at the edge of the box: what lies further out must not count it as cut.
        if (roll(cs.overflowX)) {
          scroller = true;
          x0 = Math.min(Math.max(x0, L), R);
          x1 = Math.max(x0, Math.min(x1, R));
        }
        if (roll(cs.overflowY)) {
          y0 = Math.min(Math.max(y0, T), B);
          y1 = Math.max(y0, Math.min(y1, B));
        }
      }
      jump = mode(cs);
    }
    return { over: null, scroller };
  };
  /* Page layout: sideways scroll, text outside the screen, cut text, text on top of other text. Call at scroll position 0. */
  qa.layout = () => {
    const f = look(),
      vw = document.documentElement.clientWidth,
      root = document.scrollingElement,
      all = qa.lines(),
      T = (l) => `"${l.text.slice(0, 40)}" (${qa.path(l.el)})`;
    const was = root.scrollLeft;
    root.scrollLeft = 9999;
    const slid = root.scrollLeft;
    root.scrollLeft = was;
    const res = { vw, lines: all.length, slid, wide: [], outside: [], cut: [], dots: [], pairs: [], field: [] };
    if (slid > 0) {
      const inBox = (e) => {
        for (let p = e.parentElement; p && p !== document.body; p = p.parentElement)
          if (getComputedStyle(p).overflowX !== "visible") return true;
        return false;
      };
      res.wide = [...document.body.querySelectorAll("*")]
        .map((e) => [e, e.getBoundingClientRect()])
        .filter(([e, r]) => r.width && r.right > vw + 1 && !inBox(e))
        .sort((a, b) => b[1].right - a[1].right)
        .slice(0, 3)
        .map(([e, r]) => `${qa.path(e)} reaches ${Math.round(r.right)} px`);
    }
    const seen = [];
    all.forEach((l, i) => {
      if (hidden(l) || gone(l)) return;
      const c = cutBy(l, f);
      if (l.field) {
        if (c.over) res.field.push(T(l));
        seen.push({ l, i });
        return;
      }
      if (c.over && c.dots) {
        const named = l.el.closest("[title],[aria-label]") || c.over.querySelector("[title],[aria-label]");
        (named ? res.dots : res.cut).push(`${T(l)} shortened by ${qa.path(c.over)}`);
        return;
      }
      if (c.over) {
        res.cut.push(`${T(l)} by ${qa.path(c.over)}`);
        return;
      }
      if (!c.scroller && (l.x + l.w > vw + 1 || l.x < -1))
        res.outside.push(`${T(l)} spans ${Math.round(l.x)}..${Math.round(l.x + l.w)} of ${vw} px`);
      if (!c.scroller) seen.push({ l, i });
    });
    seen.sort((a, b) => a.l.y0 - b.l.y0);
    for (let a = 0; a < seen.length; a++)
      for (let b = a + 1; b < seen.length && seen[b].l.y0 < seen[a].l.y1 - 3; b++) {
        const p = seen[a].l,
          q = seen[b].l;
        if (p.node === q.node) continue;
        const x = Math.max(p.x, q.x),
          w = Math.min(p.x + p.w, q.x + q.w) - x,
          y = Math.max(p.y0, q.y0),
          h = Math.min(p.y1, q.y1) - y;
        if (w > 3 && h > 3)
          res.pairs.push({
            a: seen[a].i,
            b: seen[b].i,
            x,
            y: y + scrollY,
            w,
            h,
            say: `${T(p)} and ${T(q)} share ${Math.round(w)}x${Math.round(h)} px`
          });
      }
    return res;
  };

  /* Hide single text runs (by index in the last qa.lines() list) without touching the layout. */
  const css = (id, text) => {
    let s = document.getElementById(id);
    if (text === null) {
      if (s) s.remove();
      return;
    }
    if (!s) {
      s = document.createElement("style");
      s.id = id;
      document.head.append(s);
    }
    s.textContent = text;
  };
  qa.hide = (list) => {
    css(
      "qa-hl",
      "::highlight(qa-hide){color:transparent;-webkit-text-fill-color:transparent;fill:transparent;text-decoration-color:transparent;text-shadow:none}"
    );
    qa._undo = [];
    const html = list
      .map((i) => qa.last[i])
      .filter((l) => {
        if (!l.svg && !l.field) return true;
        const e = l.el,
          old = e.getAttribute("style");
        qa._undo.push(() => (old === null ? e.removeAttribute("style") : e.setAttribute("style", old)));
        e.style.setProperty(l.svg ? "fill" : "-webkit-text-fill-color", "transparent", "important");
        return false;
      });
    CSS.highlights.set(
      "qa-hide",
      new Highlight(
        ...html.map((l) => {
          const r = new Range();
          r.selectNodeContents(l.node);
          return r;
        })
      )
    );
  };
  qa.unhide = () => {
    CSS.highlights.delete("qa-hide");
    (qa._undo || []).forEach((u) => u());
    qa._undo = [];
  };
  /* Hide every letter, underline and caret, keep everything behind them (backgrounds, pictures, 3D, shadows). */
  qa.hideLetters = (on) =>
    css(
      "qa-letters",
      !on
        ? null
        : "*,*::before,*::after,::placeholder{-webkit-text-fill-color:transparent!important;text-decoration-color:transparent!important;caret-color:transparent!important;transition:none!important}svg text,svg tspan{fill:transparent!important;stroke:transparent!important}"
    );
  /* While measuring, every element answers hit tests, also those with pointer-events:none (a canvas over the text), and nothing
     fades: a colour that is read in the middle of a transition is not the colour the reader sees. */
  qa.measuring = (on) =>
    css("qa-measuring", on ? "*,*::before,*::after{pointer-events:auto!important;transition:none!important}" : null);

  /* Broken words in anything the reader sees or a screen reader reads. */
  const BAD = /\b(undefined|NaN|null|Infinity)\b|\[object \w+\]/;
  qa.badWords = () => {
    const out = [],
      walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n,
      count = 0;
    while ((n = walk.nextNode())) {
      const el = n.parentElement;
      if (!el || !/\S/.test(n.data) || SKIP.has(el.localName) || !el.checkVisibility()) continue;
      count++;
      if (BAD.test(n.data)) out.push(`"${n.data.trim().slice(0, 60)}" in ${qa.path(el)}`);
    }
    document.querySelectorAll("[alt],[title],[aria-label],[placeholder],[aria-description],input,textarea").forEach((el) => {
      if (!el.checkVisibility()) return;
      for (const a of ["alt", "title", "aria-label", "placeholder", "aria-description"])
        if (el.hasAttribute(a) && BAD.test(el.getAttribute(a)))
          out.push(`${a}="${el.getAttribute(a).slice(0, 60)}" on ${qa.path(el)}`);
      if ("value" in el && BAD.test(String(el.value))) out.push(`value "${el.value}" in ${qa.path(el)}`);
    });
    if (BAD.test(document.title)) out.push(`page title "${document.title}"`);
    return { out, count };
  };
  qa.badWord = (s) => BAD.test(s);
  /* The two number plates: the value without the country code. */
  qa.plates = () =>
    ["#res-uz", "#res-my"].map((id) => {
      const el = document.querySelector(id);
      if (!el) return { id, missing: true };
      const pv = el.querySelector(".pv"),
        code = el.querySelector(".pc"),
        r = (pv || el).getBoundingClientRect();
      let op = 1;
      for (let e = pv || el; e; e = e.parentElement) op *= Number(getComputedStyle(e).opacity);
      const text = pv ? pv.textContent : el.textContent.replace(code ? code.textContent : "", "");
      return {
        id,
        text: text.replace(/\s+/g, " ").trim(),
        shown: r.width > 4 && r.height > 4 && op > 0.9 && (pv || el).checkVisibility({ visibilityProperty: true }),
        op: Math.round(op * 100) / 100
      };
    });

  /* Controls a keyboard user must be able to reach. */
  qa.controls = () => {
    const f = look();
    return (qa._controls = [
      ...document.querySelectorAll("a[href],button,input:not([type=hidden]),select,textarea,summary,[tabindex],[contenteditable]")
    ].filter((el) => {
      if (el.disabled || el.closest("[inert]") || (el.localName === "summary" && el.parentElement.localName !== "details"))
        return false;
      const native = /^(a|button|input|select|textarea|summary)$/.test(el.localName);
      if (el.tabIndex < 0 && (!native || el.closest("[aria-hidden='true']"))) return false;
      return el.getClientRects().length > 0 && el.checkVisibility({ visibilityProperty: true }) && f(el).op > 0.05;
    })).map((el) => ({
      sel: qa.path(el),
      text: (el.getAttribute("aria-label") || el.textContent || el.value || "").trim().replace(/\s+/g, " ").slice(0, 40),
      tab: el.tabIndex
    }));
  };
  qa.focused = () => {
    const el = document.activeElement;
    if (!el || el === document.body || el === document.documentElement) return { none: true };
    el.getAnimations().forEach((a) => {
      try {
        a.finish();
      } catch (e) {}
    }); // a style read in the middle of a transition is not the final one
    const b = el.getBoundingClientRect(),
      cs = getComputedStyle(el),
      vw = document.documentElement.clientWidth,
      vh = innerHeight;
    const part = (a, z, max) => Math.max(0, Math.min(z, max) - Math.max(a, 0)),
      inside = (v, max) => v >= 0 && v <= max;
    const edge =
      (inside(b.top, vh) + inside(b.bottom, vh)) * part(b.left, b.right, vw) +
      (inside(b.left, vw) + inside(b.right, vw)) * part(b.top, b.bottom, vh);
    return {
      i: (qa._controls || []).indexOf(el),
      sel: qa.path(el),
      text: (el.getAttribute("aria-label") || el.textContent || el.value || "").trim().replace(/\s+/g, " ").slice(0, 40),
      x: b.left,
      y: b.top,
      w: b.width,
      h: b.height,
      edge,
      ring: qa.rgba(cs.getPropertyValue("--chiziq").trim() || "#f4c20d").slice(0, 3),
      outline: { style: cs.outlineStyle, width: parseFloat(cs.outlineWidth) || 0, rgb: qa.rgba(cs.outlineColor).slice(0, 3) }
    };
  };

  /* Coloured marks of the charts and grids: colour from the style, surroundings from the pixels `gap` px around the mark. */
  qa.marks = () => {
    const f = look(),
      out = [],
      edge = stuckEdge() + 8,
      vh = innerHeight - 8;
    const add = (sel, gap, colour) =>
      document.querySelectorAll(sel).forEach((el) => {
        if (!el.checkVisibility()) return;
        const r = el.getBoundingClientRect(),
          v = f(el);
        if (r.width < 2 || r.height < 2 || r.top < edge || r.bottom > vh || v.op < 0.05) return;
        const c = qa.rgba(colour(el, v.cs));
        if (c[3] < 0.05) return;
        const round =
          el.localName === "circle" ||
          /^(4[5-9]|[5-9]\d|100)(\.\d+)?%/.test(v.cs.borderTopLeftRadius) ||
          parseFloat(v.cs.borderTopLeftRadius) >= 0.45 * Math.min(r.width, r.height);
        out.push({ sel, gap, round, x: r.left, y: r.top, w: r.width, h: r.height, rgb: c.slice(0, 3), a: c[3] * v.op });
      });
    const back = (e, cs) => cs.backgroundColor;
    add("#chart-export .bar-fill", 3, back);
    add("#chart-share polyline", 4, (e, cs) => cs.stroke);
    add("#chart-share circle:not(.hit)", 3, (e, cs) => (e.getAttribute("fill") === "var(--paint)" ? cs.stroke : cs.fill)); // hollow dots: the ring is the mark
    add(".grid .cell.on > i", 1, back); // neighbours are only a few pixels away
    add(".dc-rail .mk.e, .dc-rail .mk.r:not(.soft), .tl-track .mk.e, .tl-track .mk.r:not(.soft)", 3, back);
    add(".dc-rail .seg:not(.soft), .tl-track .bar:not(.soft)", 3, (e, cs) => {
      const m = /(rgba?|color|oklch|oklab)\([^)]+\)/.exec(cs.backgroundImage);
      return m ? m[0] : cs.backgroundColor;
    });
    return out;
  };
};
