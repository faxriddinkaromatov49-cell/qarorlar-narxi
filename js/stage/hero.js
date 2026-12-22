/*
 * Qarorlar narxi · js/stage/hero.js · the hero stage: "36 slabs to the car".
 * Two lanes start at a white start line where the viewer stands. Left (x = -1.75): one luminous slab per
 * month of income, leading to the 3D Cobalt. Right (x = +1.75): the Malaysian months, leading to a backlit
 * board with the owner's Saga illustration. Every number and text comes from window.QN; the stage draws
 * none of its own. The page loads this module after `load` and calls mount({ el, QN, mode }).
 *
 * Layout contract with css/hero.css: `el` (.stage) is the picture box; its sibling `.safe` is the free area
 * in which the start line, both lanes, the car and the board must stay; CSS variables on the stage give the
 * horizon (--horizon, a share of the safe height), the lens (--fov-wide, --fov-tall) and the poster crop
 * (--poster l | p, --poster-x, --poster-y), so that the first live frame equals the poster.
 */
import {
  THREE, createStage, createDuskWorld, createSlabLane, createGroundLabels, createLightbox,
  fitPose, lookPose, aimPose, applyPose, ease, clamp, lerp, smooth, token
} from "./core.js";
import { loadCar } from "./cars.js";

const LANE_X = 1.75;        // lane centres (contract 3.1)
const PITCH = 0.70;         // one slab + one gap, metres
const GAP = 0.16;
const SLAB_W = 1.5;
const Z0 = 0.35;            // the lanes begin this far behind the start line
const CAR_GAP = 0.55;       // free asphalt between the last slab and the bumper
const BOARD_GAP = 0.80;
const HAZE_M = 300;         // "more than the lane shows": the car is parked this many months out, inside the haze
const HALF = 3.5;           // the rest view frames the road from -HALF to +HALF at the start line: lanes sit at 25% and 75%
const LABEL = { w: 1.45, l: 3.9, gap: 0.2 };

/* The beauty shot is also the poster. Reference frames (px) and cameras, relative to the parked car. */
export const POSTER = {
  l: { w: 1920, h: 860, fov: 27, eye: [3.6, 1.0, 8.6], look: [-3.2, 0.42, -2.6] },
  p: { w: 900, h: 1500, fov: 38, eye: [5.4, 1.3, 9.4], look: [0.0, 1.55, 0.0] }
};

export async function mount({ el, QN, mode }) {
  const cfg = window.QN3D || {};
  const hooks = (window.__qnStage = window.__qnStage || {});
  let dead = false, built = false;
  const stage = createStage(el, { mode, manualClock: !!cfg.manualClock, name: "hero", onGiveUp: (e) => { destroy(); QN.fail("hero", e); } });
  const { scene, camera } = stage;

  /* state: S is what the page says, the rest is what is on screen right now */
  let S = QN.state();
  let view = "rest";
  let carM = 0;             // where the car stands, in months of slabs
  let litU = 0, litM = 0;   // lit slabs in each lane
  let camK = 1;             // 0 = beauty shot, 1 = rest view
  let lastZ = null, labelItems = [], carHalf = 2.24;
  const cap = S.cap || 120;
  const targetM = (s) => (s.bad ? 0 : s.over ? HAZE_M : s.months);
  const carZ = (m) => -(Z0 + m * PITCH + CAR_GAP + carHalf);
  const laneEnd = (m) => -(Z0 + m * PITCH);

  /* test hooks (contract section 6); they exist from the start, the scene fills them in */
  const hook = hooks.hero = {
    ready: stage.ready,
    info: stage.info,
    state: () => ({ view, months: S.months, monthsMY: S.monthsMY, carZ: built ? car.group.position.z : carZ(targetM(S)), over: S.over, bad: S.bad, moving: stage.moving(), lit: litU, litMY: litM, lang: S.lang }),
    manual: (on) => stage.manual(on),
    tick: (ms) => stage.tick(ms)
  };

  let make;
  try { make = await loadCar("cobalt"); } catch (e) { stage.destroy(); if (hooks.hero === hook) delete hooks.hero; throw e; }
  if (dead) return { destroy };

  /* ── scene ── */
  const world = createDuskWorld(stage, { fogNear: 16, fogFar: 230, road: { start: { z: 0, w: 0.30, half: 4.3 }, dash: { len: 3, gap: 4.5, w: 0.12, x: 0, to: -1.4 } } });
  const car = make(); scene.add(car.group); carHalf = car.size.length / 2;
  const laneOpts = { z0: -Z0, pitch: PITCH, gap: GAP, width: SLAB_W, max: cap, yearEvery: 12 };
  const uz = createSlabLane(Object.assign({ x: -LANE_X, color: token("--uz", "#4d97ee"), markLeft: LABEL.w + LABEL.gap + 0.12, markRight: 0.12 }, laneOpts));
  const my = createSlabLane(Object.assign({ x: LANE_X, color: token("--my", "#aab4c8"), markLeft: 0.12, markRight: LABEL.w + LABEL.gap + 0.12 }, laneOpts));
  scene.add(uz.mesh, my.mesh);
  const labels = createGroundLabels(stage, { max: 12 });
  scene.add(labels.mesh);
  const board = createLightbox(stage, { width: 2.6, height: 1.3, legs: 0.5, image: "img/saga-960.webp" });
  scene.add(board.group);

  function placeBoard() { board.group.position.set(LANE_X, 0, laneEnd(S.monthsMY) - BOARD_GAP); }
  function buildLabels() {
    labelItems = [];
    const add = (sign, lit, n) => {
      for (let k = 1; k * 12 <= n + 1e-9 && labelItems.length < 12; k++) labelItems.push({
        text: QN.yearLabel(k), k, lit, w: LABEL.w, l: LABEL.l,
        x: sign * (LANE_X + SLAB_W / 2 + LABEL.gap + LABEL.w / 2), z: laneEnd(k * 12) + 0.2 + LABEL.l / 2
      });
    };
    add(-1, "u", cap); add(1, "m", Math.min(S.monthsMY, cap));
    labels.set(labelItems);
  }

  /* ── cameras ── */
  const safeEl = el.parentElement ? el.parentElement.querySelector(".safe") : null;
  const css = () => getComputedStyle(el);
  const num = (name, d) => { const v = parseFloat(css().getPropertyValue(name)); return isFinite(v) ? v : d; };
  function safeRect() {            // in stage pixels
    const { w, h } = stage.size;
    if (safeEl) {
      const a = el.getBoundingClientRect(), b = safeEl.getBoundingClientRect();
      if (b.width > 40 && b.height > 40) return { l: clamp(b.left - a.left, 0, w), t: clamp(b.top - a.top, 0, h), r: clamp(b.right - a.left, 0, w), b: clamp(b.bottom - a.top, 0, h) };
    }
    return { l: w * 0.05, t: h * 0.1, r: w * 0.95, b: h * 0.82 };
  }
  const safeKey = () => { const s = safeRect(); return [s.l, s.t, s.r, s.b, stage.size.w, stage.size.h].map(Math.round).join(","); };
  let drawnKey = "";
  function boxPoints(out, cx, cz, hw, hl, top) {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) out.push(new THREE.Vector3(cx + sx * hw, 0, cz + sz * hl), new THREE.Vector3(cx + sx * hw, top, cz + sz * hl));
  }
  function restPose(m) {
    const { w, h } = stage.size, aspect = w / h, s = safeRect();
    const safe = { x0: s.l / w * 2 - 1, x1: s.r / w * 2 - 1, y1: 1 - s.t / h * 2, y0: 1 - s.b / h * 2 };
    const mm = Math.min(m, cap);
    const wide = smooth(0.8, 1.6, (s.r - s.l) / Math.max(1, s.b - s.t));
    const fov = lerp(num("--fov-tall", 33), num("--fov-wide", 25), wide) * lerp(1, 0.8, smooth(40, 118, mm));   // a longer lens for a longer road
    const tv = Math.tan(fov * Math.PI / 360);
    const hy = 1 - 2 * (s.t + num("--horizon", 0.2) * (s.b - s.t)) / h;                       // the horizon, in NDC
    const pitch = Math.atan(hy * tv);
    const yaw = Math.atan((safe.x0 + safe.x1) / 2 * tv * aspect * Math.cos(pitch));          // the road's vanishing point over the middle of the safe area
    const pts = [new THREE.Vector3(-HALF, 0, 0.42), new THREE.Vector3(HALF, 0, 0.42)];         // the start line with both lane feet
    boxPoints(pts, LANE_X, board.group.position.z, board.size.width / 2 + 0.1, 0.2, board.size.height + 0.15);
    boxPoints(pts, -LANE_X, carZ(mm), car.size.width / 2 + 0.1, carHalf + 0.1, car.size.height + 0.2);
    return fitPose({ points: pts, yaw: yaw * 180 / Math.PI, pitch: pitch * 180 / Math.PI, fov, aspect, safe });
  }
  const tmpV = new THREE.Vector3();
  function refPose(kind) {
    const P = POSTER[kind], c = tmpV.set(-LANE_X, 0, carZ(carM));
    const eye = new THREE.Vector3(c.x + P.eye[0], P.eye[1], c.z + P.eye[2]), look = new THREE.Vector3(c.x + P.look[0], P.look[1], c.z + P.look[2]);
    const ref = lookPose(eye, look, P.fov, P.w / P.h);
    ref.aim = eye.distanceTo(look);
    return ref;
  }
  function beautyPose() {
    const { w, h } = stage.size, kind = css().getPropertyValue("--poster").trim() === "l" ? "l" : "p", P = POSTER[kind];
    const ref = refPose(kind);
    /* the same crop as CSS `background: cover` at `background-position: --poster-x --poster-y` */
    const sA = w / h, rA = P.w / P.h, fx = sA > rA ? 1 : sA / rA, fy = sA > rA ? rA / sA : 1;
    const ox = (1 - fx) * num("--poster-x", 50) / 100, oy = (1 - fy) * num("--poster-y", 50) / 100;
    const [l, r, t, b] = ref.f, nl = l + (r - l) * ox, nt = t - (t - b) * oy;
    ref.f = [nl, nl + (r - l) * fx, nt, nt - (t - b) * fy];
    return ref;
  }
  const pose = { p: new THREE.Vector3(), q: new THREE.Quaternion(), f: [0, 0, 0, 0] };

  /* ── one place that puts everything where the state says ── */
  function sync() {
    if (stage.size.w < 2 || stage.size.h < 2) return;
    drawnKey = safeKey();
    if (view !== "intro") { litU = Math.min(carM, cap); litM = Math.min(S.monthsMY, cap); }
    const z = carZ(carM);
    if (lastZ !== null && z !== lastZ) car.roll(z - lastZ);
    lastZ = z;
    car.group.position.set(-LANE_X, 0, z);
    uz.set({ count: litU, from: 0, to: litU, tail: smooth(cap + 1, cap + 16, carM) });
    my.set({ count: litM, from: 0, to: litM, tail: 0 });
    labelItems.forEach((it, i) => labels.setAlpha(i, clamp(((it.lit === "u" ? litU : litM) - (it.k * 12 - 1.2)) / 1.2) * 0.92));
    const rest = restPose(carM);
    if (camK >= 1) applyPose(camera, rest);
    else {
      /* the pull-back keeps aiming at the car's depth, so the car never leaves the frame, and rises over the board instead of brushing it */
      const b = beautyPose(), fz = tmpV.set(0, 0, -1).applyQuaternion(rest.q).z;
      aimPose(pose, b, rest, camK, b.aim, (z - rest.p.z) / Math.min(fz, -0.2), Math.sin(Math.PI * camK) * 1.6);
      applyPose(camera, pose);
    }
  }
  stage.onUpdate(sync);
  let ro = null;
  if (safeEl && window.ResizeObserver) { ro = new ResizeObserver(() => { if (safeKey() !== drawnKey) stage.invalidate(); }); ro.observe(safeEl); }   // the free area moved: re-frame

  /* ── moves ── */
  function drive() {
    const from = carM, to = targetM(S);
    if (from === to) { stage.invalidate(); return; }
    const span = Math.abs(Math.min(to, cap + 30) - Math.min(from, cap + 30)) * PITCH;
    stage.tween({ key: "drive", dur: clamp(520 + span * 34, 700, 2300), ease: ease.inOut, update: (k) => { carM = lerp(from, to, k); } });
  }
  function toRest() {            // a cut: everything in its final place
    stage.finishTweens(); view = "rest"; camK = 1; carM = targetM(S); stage.invalidate();
  }
  function intro() {
    view = "intro"; camK = 0; litU = 0; litM = 0; carM = targetM(S);
    const tu = Math.min(carM, cap), tm = Math.min(S.monthsMY, cap), run = 2050;
    stage.tween({ key: "cam", delay: 380, dur: 2500, ease: ease.inOut, update: (k) => { camK = k; }, done: () => { view = "rest"; } });
    stage.tween({ key: "litU", delay: 820, dur: run, ease: ease.inOutSine, update: (k) => { litU = tu * k; } });
    stage.tween({ key: "litM", delay: 820, dur: Math.max(500, run * Math.min(1, tm / Math.max(tu, 1))), ease: ease.inOutSine, update: (k) => { litM = tm * k; } });
  }
  const introKeys = ["pointerdown", "keydown", "wheel", "touchstart", "input", "scroll"];
  const skipIntro = () => { if (view === "intro") toRest(); };
  introKeys.forEach((t) => window.addEventListener(t, skipIntro, { passive: true, capture: true }));
  const onCalc = (e) => { S = e.detail || QN.state(); if (view === "intro") toRest(); else drive(); };
  const onLang = () => { S = QN.state(); buildLabels(); if (view === "intro") toRest(); else stage.invalidate(); };
  document.addEventListener("qn:calc", onCalc);
  document.addEventListener("qn:lang", onLang);

  /* ── first frame: the beauty shot (equal to the poster), then the one orchestrated move ── */
  S = QN.state();
  placeBoard(); buildLabels();
  carM = targetM(S); built = true;
  const playIntro = !stage.still && !S.bad && !S.over;
  if (playIntro) { view = "intro"; camK = 0; litU = 0; litM = 0; }
  stage.drawNow();
  if (playIntro) intro();

  /* two tool hooks: show("beauty" | "rest") cuts to a view; poster(kind) returns the beauty frame at poster size */
  hook.show = (v) => {
    stage.finishTweens();
    if (v === "beauty") { view = "intro"; camK = 0; litU = 0; litM = 0; } else { view = "rest"; camK = 1; }
    carM = targetM(S); stage.tick(0);
  };
  hook.poster = (kind, type = "image/webp", quality = 0.84) => {
    const P = POSTER[kind], r = stage.renderer, keep = { view, camK, litU, litM };
    stage.finishTweens(); view = "intro"; camK = 0; litU = 0; litM = 0; carM = targetM(S); sync();
    applyPose(camera, refPose(kind));
    r.setPixelRatio(1); r.setSize(P.w, P.h, false); r.render(scene, camera);
    const url = stage.canvas.toDataURL(type, quality);
    r.setPixelRatio(stage.size.dpr); r.setSize(stage.size.w, stage.size.h, false);
    ({ view, camK, litU, litM } = keep); stage.tick(0);
    return url;
  };
  hook.dev = { stage, world, car, uz, my, labels, board, sync, THREE };

  function destroy() {
    if (dead) return; dead = true;
    introKeys.forEach((t) => window.removeEventListener(t, skipIntro, { capture: true }));
    document.removeEventListener("qn:calc", onCalc); document.removeEventListener("qn:lang", onLang);
    if (ro) ro.disconnect();
    if (built) world.dispose();
    stage.destroy();                 // the hooks stay: state() keeps answering from the page after a fallback
  }
  return { destroy };
}
