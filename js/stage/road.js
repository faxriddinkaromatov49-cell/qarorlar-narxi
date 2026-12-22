/*
 * Qarorlar narxi · js/stage/road.js · the time road: "years on the road".
 * The road of the first screen, seen from its side: years run from left to right, one slab is one year. For the chosen
 * decision the slabs from E (the first public report of its cost) to the end (repeal, or now) light up behind the Cobalt,
 * which drives past every one of those years. A round sign stands at E, a square one at the repeal: the same two marks as
 * in the cards and the timeline below. Every year, name and label comes from window.QN; the stage types none of its own.
 *
 * What the module adds to the page (all of it is removed by destroy()): the canvas in #stage-road, two words beside the
 * signs, and inside .road-ui the caption (name, number plate, link to the card) and the row of buttons.
 *
 * Layout contract with css/road.css: --poster (l | p) names the camera, --poster-x / --poster-y the crop. The picture is
 * always the reference frame of that camera, cropped like CSS `background: cover`, so the first live frame equals the poster.
 */
import {
  THREE, createStage, createDuskWorld, createSlabLane, createGroundLabels, fontsReady,
  lookPose, applyPose, ease, clamp, lerp, smooth, token
} from "./core.js";
import { loadCar } from "./cars.js";

/* Metres. x: + is the viewer's side of the road. z: the first year begins at 0, later years lie toward -Z (screen right). */
const PITCH = 0.70, GAP = 0.15;                    // one slab = one year (the module of the first screen)
const SLAB = { x: 1.32, w: 2.8 };                  // the lane of the years
const CAR_X = -2.35;                               // the lane of the car, behind the years
const SIGN = { x: 3.05, y: 2.75, r: 0.66, post: 0.045 };
const LABEL = { x: 4.12, w: 1.62, l: 1.75 };       // stencils on the near edge of the asphalt
const ROAD = { half: 5.75, edgeX: 5.35, edgeW: 0.16, shoulder: 6.7, dash: { len: 3, gap: 4.5, w: 0.13, x: -0.28 } };

/* The two cameras. Frames in px, metres relative to the middle of the years. */
export const POSTER = {
  l: { w: 1920, h: 1180, fov: 38, eye: [28.4, 5.9, 3.4], look: [0, 2.3, -2.7] },
  p: { w: 900, h: 1200, fov: 36, eye: [24.5, 9.5, 14], look: [0, 0.6, -1.5] }
};

/* Seen from the side the glow at the far end of the road lies outside the frame. Here the same glow is wider, so that its
   shoulder reaches the right edge of the picture. Only this stage's own materials are changed. */
function widenGlow(material) {
  material.fragmentShader = material.fragmentShader.replace("az * az / 760.0", "az * az / 2600.0").replace("az * az / 3200.0", "az * az / 5600.0")
    .replace("boll * 0.55", "0.0");              // from the side the cotton bolls of the shared field turn into grey blocks
  material.needsUpdate = true;
}

export async function mount({ el, QN, mode, first = true }) {
  const cfg = window.QN3D || {};
  const hooks = (window.__qnStage = window.__qnStage || {});
  let dead = false, built = false;
  const stage = createStage(el, { mode, manualClock: !!cfg.manualClock, name: "road", onGiveUp: (e) => { destroy(); QN.fail("road", e); } });
  const { scene, camera } = stage;

  /* what the page says, and what is on screen right now */
  let rows = QN.delay(), tl = QN.tl;
  const longest = () => rows.filter((r) => !r.open && !r.noAct).reduce((a, b) => (b.end - b.E > a.end - a.E ? b : a));
  let sel = longest().id;
  const row = () => rows.find((r) => r.id === sel) || rows[0];
  let waiting = first && !stage.still;        // before the first drive the car stands at the start of the stretch
  let carYear = waiting ? row().E : row().end; // the year at the car's nose: slabs behind it are lit
  const n = (y) => y - tl.from, zOf = (y) => -n(y) * PITCH, total = tl.to - tl.from, midZ = zOf((tl.from + tl.to) / 2);

  const hook = hooks.road = {
    ready: stage.ready, info: stage.info,
    state: () => { const r = row(); return { id: r.id, E: r.E, end: r.end, R: r.R, open: r.open, noAct: r.noAct, lit: [r.E, clamp(carYear, r.E, r.end)], carYear, moving: stage.moving(), lang: QN.state().lang }; },
    manual: (on) => stage.manual(on), tick: (ms) => stage.tick(ms)
  };

  let make;
  try { make = await loadCar("cobalt"); } catch (e) { stage.destroy(); if (hooks.road === hook) delete hooks.road; throw e; }
  if (dead) return { destroy };

  /* ── scene ── */
  const UZ = token("--uz", "#4d97ee"), WHITE = token("--belgi", "#f4f5f3"), YELLOW = token("--chiziq", "#f4c20d"), INK = token("--asfalt", "#12151d");
  const world = createDuskWorld(stage, { fogNear: 34, fogFar: 330, road: ROAD });
  [world.dome, world.ground].forEach((m) => widenGlow(m.material));

  const car = make(); car.group.rotation.y = Math.PI; scene.add(car.group);
  const half = car.size.length / 2;

  const lane = (o) => { const s = createSlabLane(Object.assign({ x: SLAB.x, z0: 0, pitch: PITCH, gap: GAP, width: SLAB.w, max: total, color: UZ }, o)); widenGlow(s.mesh.material); scene.add(s.mesh); return s; };
  const years = lane({ offColor: "#46527f", off: 0.62 });                           // every year of the timeline; lit ones glow
  const ahead = lane({ offColor: UZ, off: 0.30, y: 0.009 });                        // the years the car has yet to pass
  const holes = lane({ offColor: "#10141f", off: 0.94, y: 0.010, width: SLAB.w - 0.34, gap: GAP + 0.30 });   // no formal act: outlines only
  ahead.mesh.renderOrder = 1.1; holes.mesh.renderOrder = 1.2;

  /* flat road paint: one mesh, colour and strength per corner. quads: [x0, x1, z0, z1, colour, alpha] or [[x, z] × 4, colour, alpha] */
  function paintMesh(order, y) {
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
    mesh.renderOrder = order; mesh.frustumCulled = false; scene.add(mesh);
    const c = new THREE.Color();
    return { mesh, set(quads) {
      const pos = [], col = [], idx = [];
      quads.forEach((q, i) => {
        const pts = Array.isArray(q[0]) ? q.slice(0, 4) : [[q[0], q[2]], [q[1], q[2]], [q[0], q[3]], [q[1], q[3]]], k = Array.isArray(q[0]) ? 4 : 4;
        c.set(q[k]).convertLinearToSRGB();                                      // display values: this paint is not tone mapped
        pts.forEach((p) => { pos.push(p[0], y, p[1]); col.push(c.r, c.g, c.b, q[k + 1]); });
        idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3);
      });
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 4)); g.setIndex(idx);
      mesh.geometry.dispose(); mesh.geometry = g;
    } };
  }
  const marks = paintMesh(1.6, 0.013), arrows = paintMesh(1.4, 0.012);

  /* stencils: decades and the last year in worn white, the marked year in yellow. The label mesh is written for a reader who
     looks along the road; turned by a quarter it reads from the side. */
  const decades = createGroundLabels(stage, { max: 6, color: "#c9cfdd" }), guide = createGroundLabels(stage, { max: 1, color: YELLOW });
  [decades, guide].forEach((l) => { l.mesh.rotation.y = Math.PI / 2; scene.add(l.mesh); });
  /* Letters on a road are drawn for the place they are read from: here every stencil leans so that it stands upright in the picture. */
  function upright(mesh, kind) {
    const pose = refPose(kind), F = new THREE.Vector3(0, 0, -1).applyQuaternion(pose.q), R = new THREE.Vector3(1, 0, 0).applyQuaternion(pose.q), p = mesh.geometry.attributes.position, d = new THREE.Vector3();
    for (let i = 0; i + 3 < p.count; i += 4) {
      const c = -(p.getX(i) + p.getX(i + 1)) / 2;                                   // world z of the middle; local x = - world z, local z = world x
      d.set(LABEL.x, 0, c).sub(pose.p); const s = d.dot(R) / d.dot(F), k = (s * F.x - R.x) / (R.z - s * F.z);
      for (let j = 0; j < 4; j++) p.setX(i + j, p.getX(i + j) - k * (p.getZ(i + j) - LABEL.x));
    }
    p.needsUpdate = true;
  }
  function buildLabels() {
    const at = (y) => ({ text: String(y), x: -zOf(y), z: LABEL.x, w: LABEL.w, l: LABEL.l });
    const list = []; for (let y = Math.ceil(tl.from / 10) * 10; y <= tl.to; y += 10) list.push(y);
    if (tl.to - list[list.length - 1] >= 4) list.push(tl.to);
    decades.set(list.map(at)); guide.set([at(tl.guide)]);
    [decades, guide].forEach((l) => upright(l.mesh, kindNow()));
    list.forEach((_, i) => decades.setAlpha(i, 0.78)); guide.setAlpha(0, 0.95);
    const s0 = SLAB.x + SLAB.w / 2, q = [];
    list.forEach((y) => q.push([s0 + 0.12, s0 + 0.55, zOf(y) - 0.05, zOf(y) + 0.05, "#c9cfdd", 0.7]));
    q.push([-ROAD.edgeX + 0.25, s0 + 0.55, zOf(tl.guide) - 0.065, zOf(tl.guide) + 0.065, YELLOW, 0.95]);
    marks.set(q);
  }

  /* ── signs ── */
  const SIGN_FONT = "800 100px 'Sofia Sans Extra Condensed', 'Arial Narrow', sans-serif";
  function makeSign(round) {
    const c = document.createElement("canvas"); c.width = c.height = 256;
    const g = c.getContext("2d"), tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const R = SIGN.r, group = new THREE.Group();
    const face = round ? new THREE.CircleGeometry(R, 64) : new THREE.PlaneGeometry(2 * R, 2 * R);
    const back = round ? new THREE.CylinderGeometry(R + 0.02, R + 0.02, 0.05, 64).rotateX(Math.PI / 2) : new THREE.BoxGeometry(2 * R + 0.04, 2 * R + 0.04, 0.05);
    const dark = new THREE.MeshStandardMaterial({ color: 0x59617a, roughness: 0.5, metalness: 0.6 });
    const plate = new THREE.Group(); plate.position.y = SIGN.y;
    const m = new THREE.Mesh(face, new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })); m.position.z = 0.03; plate.add(m, new THREE.Mesh(back, dark));
    const post = new THREE.Mesh(new THREE.CylinderGeometry(SIGN.post, SIGN.post, SIGN.y, 12).translate(0, SIGN.y / 2, -0.06), dark);
    group.add(plate, post); group.rotation.y = Math.PI / 2; group.position.x = SIGN.x; scene.add(group);
    let shown = null;
    function paint(text, hollow) {
      const ink = hollow ? WHITE : INK, bg = hollow ? INK : WHITE;
      g.fillStyle = bg; g.fillRect(0, 0, 256, 256);
      g.strokeStyle = ink; g.lineWidth = hollow ? 12 : 6; g.beginPath();
      if (round) g.arc(128, 128, 112, 0, 7); else g.roundRect(14, 14, 228, 228, 10);
      g.stroke();
      g.fillStyle = ink; g.font = SIGN_FONT; g.textAlign = "center"; g.textBaseline = "alphabetic";
      const t = g.measureText(text), fit = 186 / t.width; g.save(); g.translate(128, 128); g.scale(fit, fit); g.fillText(text, 0, 37); g.restore();
      tex.needsUpdate = true;
    }
    return { group, plate, material: m.material, set(year, hollow = false) {
      const key = year + "|" + hollow; if (key === shown) return; shown = key; paint(String(year), hollow); group.position.z = zOf(year);
      fontsReady([SIGN_FONT]).then(() => { if (!dead && key === shown) { paint(String(year), hollow); stage.invalidate(); } });
    } };
  }
  const signE = makeSign(true), signR = makeSign(false);

  /* ── the chosen decision ── */
  function dress() {
    const r = row(), z = zOf(r.E);
    ahead.mesh.position.z = holes.mesh.position.z = z;
    ahead.set({ count: r.end - r.E, from: 0, to: 0, tail: 0 });
    holes.set({ count: r.noAct ? r.end - r.E : 0, from: 0, to: 0, tail: 0 });
    signE.set(r.E); signR.group.visible = !r.open; if (!r.open) signR.set(r.end, r.noAct);
    arrows.mesh.visible = r.open;
  }
  function buildArrows() {          // the light goes on: chevrons after the last year, each fainter than the one before
    const q = [], h = SLAB.w / 2, t = 0.34, d = 0.62, z0 = zOf(tl.to) - 0.35;
    [0.9, 0.55, 0.3, 0.14].forEach((a, i) => {
      const z = z0 - i * 0.92;
      q.push([[SLAB.x - h, z], [SLAB.x - h, z - t], [SLAB.x, z - d], [SLAB.x, z - d - t], UZ, a], [[SLAB.x + h, z], [SLAB.x + h, z - t], [SLAB.x, z - d], [SLAB.x, z - d - t], UZ, a]);
    });
    arrows.set(q);
  }

  /* ── camera: the reference frame, cropped like CSS cover ── */
  const css = () => getComputedStyle(el), kindNow = () => (css().getPropertyValue("--poster").trim() === "p" ? "p" : "l");
  const refPose = (kind) => { const P = POSTER[kind], v = (a) => new THREE.Vector3(a[0], a[1], midZ + a[2]); return lookPose(v(P.eye), v(P.look), P.fov, P.w / P.h); };
  function restPose() {
    const { w, h } = stage.size, s = css(), kind = kindNow(), P = POSTER[kind], pose = refPose(kind);
    const num = (name, d) => { const v = parseFloat(s.getPropertyValue(name)); return isFinite(v) ? v : d; };
    const sA = w / h, rA = P.w / P.h, fx = sA > rA ? 1 : sA / rA, fy = sA > rA ? rA / sA : 1;
    const ox = (1 - fx) * num("--poster-x", 50) / 100, oy = (1 - fy) * num("--poster-y", 50) / 100;
    const [l, r, t, b] = pose.f, nl = l + (r - l) * ox, nt = t - (t - b) * oy;
    pose.f = [nl, nl + (r - l) * fx, nt, nt - (t - b) * fy];
    return pose;
  }

  /* ── one place that puts everything where the state says ── */
  let lastZ = null;
  function sync() {
    if (stage.size.w < 2 || stage.size.h < 2) return;
    const r = row(), z = zOf(carYear) + half;
    if (lastZ !== null && z !== lastZ) car.roll(lastZ - z);
    lastZ = z;
    car.group.position.set(CAR_X, 0, z);
    years.set({ count: total, from: n(r.E), to: n(clamp(carYear, r.E, r.end)), tail: 0 });
    arrows.mesh.material.opacity = smooth(r.end - 1.5, r.end, carYear);
    applyPose(camera, restPose());
    if (built) placeWords();
  }
  stage.onUpdate(sync);

  /* ── moves ── */
  function drive() {
    const r = row(), from = r.E, to = r.end;
    carYear = from; lastZ = null;
    stage.tween({ key: "drive", dur: clamp(900 + (to - from) * 62, 1200, 2400), ease: ease.inOutSine, update: (k) => { carYear = lerp(from, to, k); } });
  }

  /* ── words beside the signs: they say in letters what the round and the square mark mean ── */
  const road = el.closest(".road") || el.parentElement, ui = road.querySelector(".road-ui");
  const make$ = (tag, cls, parent) => { const e = document.createElement(tag); if (cls) e.className = cls; if (parent) parent.append(e); return e; };
  const words = make$("div", "tr-words"); words.setAttribute("aria-hidden", "true"); el.after(words);
  const wordE = make$("span", "tr-w", words), wordR = make$("span", "tr-w", words);
  const v = new THREE.Vector3();
  function placeWord(node, y, side) {          // side: +1 right of the sign, -1 left of it; null hides it
    const { w, h } = stage.size;
    v.set(SIGN.x, SIGN.y, zOf(y) - side * (SIGN.r + 0.28)).project(camera);
    const px = (v.x + 1) / 2 * w, py = (1 - v.y) / 2 * h;
    node.classList.toggle("left", side < 0);
    node.style.transform = `translate(${px.toFixed(1)}px, ${py.toFixed(1)}px) translate(${side < 0 ? "-100%" : "0"}, -50%)`;
  }
  function placeWords() {
    const r = row();
    placeWord(wordE, r.E, n(r.E) > total * 0.6 ? -1 : 1);
    placeWord(wordR, r.end, r.open ? 1 : 1);
  }

  /* ── the choice: caption and ten buttons ── */
  const cap = make$("div", "tr-cap", ui), live = make$("div", "tr-live", cap);
  live.setAttribute("aria-live", "polite"); live.setAttribute("aria-atomic", "true");
  const nameEl = make$("p", "tr-name", live), plateEl = make$("p", "tr-n", live), more = make$("a", "tr-more", cap), pick = make$("div", "tr-pick", ui);
  pick.setAttribute("role", "group");
  const cardOf = (id) => document.querySelector(`#dc-list .dc[data-id="${id}"]`);
  more.addEventListener("click", (e) => {
    const card = cardOf(sel); if (!card) return;
    e.preventDefault();
    card.scrollIntoView({ behavior: stage.still ? "auto" : "smooth", block: "start" });
    const h = card.querySelector("h4"); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
  });
  const buttons = new Map();
  rows.forEach((r) => {
    const b = make$("button", "", pick); b.type = "button"; b.dataset.id = r.id;
    const img = make$("img", "", b); img.alt = ""; img.width = 480; img.height = 320; img.decoding = "async"; img.src = `img/qarorlar/${r.id}-480.webp`;
    make$("span", "", b); b.addEventListener("click", () => choose(r.id)); buttons.set(r.id, b);
  });
  function caption() {
    const r = row();
    nameEl.textContent = r.name;
    plateEl.textContent = ""; plateEl.classList.toggle("soft", r.noAct);
    r.label.split(/(\d+)/).forEach((t) => { if (/^\d+$/.test(t)) make$("b", "", plateEl).textContent = t; else if (t) plateEl.append(t); });
    more.textContent = QN.t("dc_more"); more.href = "#dc-h-" + r.id;
    buttons.forEach((b, id) => b.setAttribute("aria-pressed", String(id === r.id)));
    const k = QN.t("tl");
    wordE.textContent = k.keyE; wordR.textContent = r.open ? k.keyOpen : r.noAct ? k.keyNoAct : k.keyR;
  }
  function texts() {
    pick.setAttribute("aria-label", QN.t("road_pick"));
    rows.forEach((r) => { const b = buttons.get(r.id); if (b) b.lastChild.textContent = r.name; });
    caption();
  }
  function choose(id) {
    if (!rows.some((r) => r.id === id)) return;
    sel = id; waiting = false; caption(); dress(); drive();
    const b = buttons.get(id), box = pick.getBoundingClientRect(), a = b.getBoundingClientRect();
    if (a.left < box.left + 16 || a.right > box.right - 16) pick.scrollBy({ left: a.left - box.left - (box.width - a.width) / 2, behavior: stage.still ? "auto" : "smooth" });
  }
  const onLang = () => { rows = QN.delay(); tl = QN.tl; texts(); stage.invalidate(); };
  document.addEventListener("qn:lang", onLang);

  buildLabels(); buildArrows(); dress(); texts(); built = true;
  stage.drawNow();

  /* the first time the picture is on the screen, the car drives the first stretch once */
  let io = null;
  if (waiting) {
    io = new IntersectionObserver((es) => { if (!es.some((e) => e.isIntersecting)) return; io.disconnect(); io = null; if (waiting) { waiting = false; drive(); } }, { threshold: 0.55 });
    io.observe(el);
  }

  hook.dev = { stage, world, car, years, ahead, holes, POSTER, THREE, select(id) { sel = id; waiting = false; dress(); if (built) caption(); carYear = row().end; lastZ = null; stage.invalidate(); }, drive };

  function destroy() {
    if (dead) return; dead = true;
    if (built) {
      world.dispose(); if (io) io.disconnect();
      document.removeEventListener("qn:lang", onLang);
      words.remove(); cap.remove(); pick.remove();
    }
    const r = stage.renderer; stage.destroy(); r.forceContextLoss();
  }
  return { destroy };
}
