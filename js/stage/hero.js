/*
 * Qarorlar narxi · js/stage/hero.js · the hero stage: "36 slabs to the car".
 * Two lanes start at a white start line where the viewer stands. Left (x = -1.6): one luminous slab per month of
 * income, leading to the 3D Chevrolet Cobalt. Right (x = +1.6): the Malaysian months, leading to the 3D Proton Saga.
 * The scale is true on the screen: at rest every month is equally high in both strips (scaleFor), so their lengths compare as on a ruler.
 * Every number and text comes from window.QN; the stage draws none of its own.
 * The page loads this module after `load` and calls mount({ el, QN, mode }).
 *
 * Layout contract with css/hero.css: `el` (.stage) is the picture box, it reaches up to the top edge of the page; its
 * sibling `.safe` is the free area in which the start line, both lanes and both cars must stay. CSS variables on the
 * stage give the horizon (--horizon, a share of the safe height), the camera's distance to the start line in metres
 * (--dolly-wide, --dolly-tall: farther = a longer lens = the far car looks bigger, the road flatter), the place of the
 * vanishing point (--vanish, a share of the safe width) and the poster crop (--poster l | p, --poster-x, --poster-y),
 * so that the first live frame equals the poster.
 *
 * The camera: "rest" frames a list of points by itself (restPose). The intro is one spline through a few keys (filmPose, FILM):
 * the Cobalt's beauty shot = the poster, held for 1.3 s in a very slow glide, then back along the road while the Saga comes up from behind and
 * takes its place (COME), rest. Any input ends it, except the two language buttons. A click on a car, or on the round button beside it, goes to
 * its close view and back (goTo, visitWay).
 *
 * On the road, from the page's own words: the number plates of both cars show the text of #res-uz and #res-my (carPlate); when another income
 * than the sample is typed, a thin line with its words (.fair) stays beside the strip at the sample's months, QN.sample().
 *
 * What this module writes to the page (nothing else): the place, label and state of the two round buttons and of the line in .road-tools,
 * and whether .hero-again (the opening once more) is shown. On narrow touch screens it scrolls once when the income field gets the focus.
 *
 * When the look changes, or a car file: node tools/stage/make_posters.js (the poster is the first live frame).
 */
import {
  THREE, createStage, createDuskWorld, createSlabLane, createGroundLabels,
  fitPose, lookPose, applyPose, ease, clamp, lerp, smooth, token, fontsReady
} from "./core.js";
import { loadCar, MATERIALS } from "./cars.js";
import { loadLand, treeLine, fieldGround, groupsOf, hedgeOf, cotton } from "./land.js";

const LANE_X = 1.6;         // lane centres
const PITCH = 0.58;         // one slab + one gap, metres
const GAP = 0.13;
const SLAB_W = 1.5;
const Z0 = 0.35;            // the lanes begin this far behind the start line
const CAR_GAP = 0.55;       // free asphalt between the last slab and the bumper
const HAZE_M = 560;         // "more than the lane shows": the car is parked this many months out, inside the haze
/* the rest view frames this much of the start line, metres to the left and to the right of the middle (wide and tall frame): in the tall frame
   the year stencils need more room on the left */
const HALF = { l: [2.8, 2.7], p: [3.12, 2.6] };
const LABEL = { l: { w: 1.45, gap: 0.2, mw: 1.05, mgap: 0.25 }, p: { w: 1.08, gap: 0.12, mw: 0.9, mgap: 0.32 } };      // the year stencils, metres across the road (mw, mgap: the Malaysian duration, see buildLabels); along it each fills the same share of its year:
const STENCIL = { foot: 0.8, top: 0.6, low: 1.35, most: 0.1 };      // months left free under it and up to its yellow line; where a month is lower than `low` px, every second year is painted, twice as tall; most: the Malaysian duration is never higher than this share of the free area
const LINE_PX = 1.5;        // the yellow line after each full year: px at rest, up close 10 cm like the others on the road
const CUT = 0.09;           // in a close view a strip fades out over this share of the free area's height, above its lower edge
const DASH_Z = -8.9;        // the centre line of the road begins here: its first dash (z -1.4 to -4.4) would lie where the Malaysian duration is painted

/* The Cobalt's beauty shot is also the poster. Reference frames (px) and cameras, relative to the parked car. */
export const POSTER = {
  l: { w: 1920, h: 1010, fov: 30, eye: [3.6, 1.0, 8.6], look: [-3.2, 0.62, -2.6] },
  p: { w: 900, h: 1700, fov: 44, eye: [3.54, 1.1, 8.74], look: [-0.3, 1.37, 0.0] }      // lower and closer than the wide shot: on a phone the car fills the window under the words, and its wheels stay inside it on short screens too
};
/* The Saga's own beauty shot (on a click), same frames. */
const SAGA_SHOT = {
  l: { fov: 30, eye: [-3.3, 1.0, 9.6], look: [-2.88, 0.70, 0.6] },      // the Cobalt stands between the headline and the Saga
  p: { fov: 44, eye: [-3.54, 1.1, 8.74], look: [0.5, 1.37, 0.0] }
};
/* The intro between the two ends. t: share of the move. First beat (glide): for 1.3 s the camera draws back a little from the Cobalt, which
   stays large. Then the journey: eye and aim in metres, x on the road, z from the Saga's middle; fov: of the visible picture height; pace: how
   much speed is kept while passing this key. Two keys: fast past the place where the Saga will stand, then the slow moment in which it arrives
   in front of the camera (see COME). */
const FILM = {
  hold: 0.05, dur: 4.45,     // seconds
  l: { glide: { t: 0.29, eye: [0.20, 0.02, 0.62], look: [0.05, 0, 0], pace: 0.07 }, keys: [
    { t: 0.49, eye: [-0.55, 1.05, 0.2], aim: [0.35, 0.78, -13], fov: 41, pace: 1 },
    { t: 0.625, eye: [-0.95, 1.18, 8.4], aim: [1.75, 0.80, -4], fov: 33.5, pace: 0.5 }
  ] },
  p: { glide: { t: 0.29, eye: [0.22, 0.03, 0.75], look: [0.02, 0, 0], pace: 0.07 }, keys: [
    { t: 0.475, eye: [0.60, 2.05, -0.6], aim: [-0.10, 1.25, -13], fov: 54, pace: 1 },
    { t: 0.625, eye: [0.45, 2.65, 8.2], aim: [0.62, 1.30, -3.6], fov: 52, pace: 0.6 }
  ] }
};
const LIT = { from: 0.585, to: 0.975 };      // the slabs light up during this share of the move
/* In the intro the Saga comes from far behind the Cobalt, passes it and stops at the end of its slabs while the camera moves back: so it is
   whole in the picture from the first moment (it is not drawn while the frame edge would cut it, see sync).
   way: how far behind its place it starts, metres; till: when it stands, a share of the move; brake: how much it slows down. */
const COME = { way: 260, till: 0.71, brake: 1.9 };
const VISIT_S = 1.25;

/* ───────── the page's result on a car's number plate ─────────
   Finds the front plate among the car's vertices by its material and lays a thin picture on it: the country strip and the letters of the page's own
   plate (el), nothing computed here. The plate itself stays the car's; draw() is called after every recalculation and language change. */
function carPlate(car, el, color, maxAniso) {
  const g = car.group.children.find((o) => o.isMesh && o.geometry.attributes.aBase).geometry, P = g.attributes.position, N = g.attributes.normal, B = g.attributes.aBase, S = g.attributes.aSurf;
  const ref = new THREE.Color(MATERIALS.plate.color), v = [];
  for (let i = 0; i < P.count; i++) if (P.getZ(i) > 0 && N.getZ(i) > 0.9 && Math.abs(B.getX(i) - ref.r) + Math.abs(B.getY(i) - ref.g) + Math.abs(B.getZ(i) - ref.b) < 0.01 && Math.abs(S.getX(i) - MATERIALS.plate.rough) < 0.01) v.push([P.getX(i), P.getY(i), P.getZ(i)]);
  if (v.length < 3 || !el) return null;
  const lo = [0, 1].map((k) => Math.min(...v.map((q) => q[k]))), hi = [0, 1].map((k) => Math.max(...v.map((q) => q[k]))), mid = (lo[1] + hi[1]) / 2;
  const zOf = (up) => { const a = v.filter((q) => (q[1] > mid) === up).map((q) => q[2]); return a.length ? Math.max(...a) : Math.max(...v.map((q) => q[2])); };
  const zt = zOf(true), zb = zOf(false), w = hi[0] - lo[0], h = hi[1] - lo[1], W = 768, H = Math.round(W * h / w);
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const c = cv.getContext("2d"), tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = Math.min(8, maxAniso);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, color: 0xd9dbe0, transparent: true, opacity: 0, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 }));
  mesh.position.set((lo[0] + hi[0]) / 2, mid, (zt + zb) / 2 + 0.003); mesh.rotation.x = Math.atan2(zt - zb, h); mesh.renderOrder = 5; mesh.visible = false; mesh.name = car.name + "-plate";
  car.group.add(mesh);
  function draw() {
    const pv = el.querySelector(".pv"), pc = el.querySelector(".pc"), ink = token("--asfalt", "#12151d"), css = getComputedStyle(pv);
    const text = pv.textContent.trim().toUpperCase(), code = pc ? pc.textContent.trim() : "", bad = el.classList.contains("bad"), strip = H * 0.56, m = H * 0.07;
    c.clearRect(0, 0, W, H);
    c.fillStyle = color; c.beginPath(); c.moveTo(m * 1.8, m); c.lineTo(strip, m); c.lineTo(strip, H - m); c.lineTo(m * 1.8, H - m); c.quadraticCurveTo(m, H - m, m, H - m * 1.8); c.lineTo(m, m * 1.8); c.quadraticCurveTo(m, m, m * 1.8, m); c.fill();
    c.fillStyle = ink; c.fillRect(strip, m, H * 0.025, H - 2 * m);
    c.textAlign = "center"; c.textBaseline = "alphabetic";
    c.font = `800 ${H * 0.25}px ${getComputedStyle(pc || pv).fontFamily}`; c.fillText(code, (m + strip) / 2, H * 0.76);
    c.lineWidth = H * 0.045; c.strokeStyle = ink; c.beginPath(); c.arc((m + strip) / 2, H * 0.32, H * 0.085, 0, 7); c.stroke();
    if ("letterSpacing" in c) c.letterSpacing = "2px";
    c.font = `800 100px ${css.fontFamily}`;
    const cap = c.measureText("H").actualBoundingBoxAscent || 66, len = c.measureText(text).width, room = W - strip - H * 0.36, k = Math.min(H * 0.68 / cap, room / len * 1.18), sx = Math.min(1, room / (len * k));      // a long result is set a little narrower, then smaller
    c.save(); c.translate(strip + (W - strip - m) / 2, H / 2 + cap * k / 2); c.scale(k * sx, k); c.fillStyle = bad ? token("--tuman", "#5a6398") : ink; c.fillText(text, 0, 0); c.restore();
    if ("letterSpacing" in c) c.letterSpacing = "0px";
    tex.needsUpdate = true; mesh.userData.text = text;
    return css.fontFamily;
  }
  return { mesh, draw, show(k) { mesh.material.opacity = k; mesh.visible = k > 0.004; } };
}

/* ───────── the roadside, after the owner's road illustration: white marker posts with a black band, cotton rows ─────────
   Small deterministic random: the poster must equal the first live frame. */
function rng(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/* Posts on both shoulders, one every `step` metres (far away, where they melt into the light, every second one): they give the eye a
   measure of the distance. The first stands where no post touches the outline of the Cobalt in the poster; in the wide frame the first
   two on the left would stand behind the words, there they are left out. One draw call. */
function markerPosts({ x = 5.5, from = -20, to = -720, step = 11 } = {}) {
  const parts = [[0, 0.3, "#e9ecf2"], [0.3, 0.66, "#e9ecf2"], [0.66, 0.84, "#0d1017"], [0.84, 1.02, "#e9ecf2"]], w = 0.075, d = 0.055, pos = [], nor = [], col = [], c = new THREE.Color();
  const quad = (a, b, e, f, n, k) => { [a, b, e, a, e, f].forEach((v) => { const foot = 0.42 + 0.58 * smooth(-0.05, 0.42, v[1]); pos.push(...v); nor.push(...n); col.push(k.r * foot, k.g * foot, k.b * foot); }); };
  parts.forEach(([y0, y1, css], i) => {
    const k = c.set(css), t = i === 3 ? 0.05 : 0;       // the top is cut at a slant, like the real ones
    quad([-w, y0, d], [w, y0, d], [w, y1 - t, d], [-w, y1 - t, d], [0, 0, 1], k); quad([w, y0, -d], [-w, y0, -d], [-w, y1, -d], [w, y1, -d], [0, 0, -1], k);
    quad([w, y0, d], [w, y0, -d], [w, y1, -d], [w, y1 - t, d], [1, 0, 0], k); quad([-w, y0, -d], [-w, y0, d], [-w, y1 - t, d], [-w, y1, -d], [-1, 0, 0], k);
    if (i === 3) quad([-w, y1 - t, d], [w, y1 - t, d], [w, y1, -d], [-w, y1, -d], [0, 0.9, 0.42], k);
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  const zs = [], r = rng(41), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1);
  for (let z = from; z >= to; z -= z > -340 ? step : 2 * step) zs.push(z);
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0, envMapIntensity: 1.5 }), zs.length * 2);
  for (let i = 0; i < zs.length * 2; i++) {
    const side = i % 2 ? 1 : -1;
    mesh.setMatrixAt(i, M.compose(new THREE.Vector3(side * x, -0.02, zs[i >> 1]), Q.setFromEuler(E.set((r() - 0.5) * 0.05, side * -0.12, (r() - 0.5) * 0.05)), one));
  }
  mesh.frustumCulled = false; mesh.name = "posts";
  const near = [0, 2].map((i) => { const m = new THREE.Matrix4(); mesh.getMatrixAt(i, m); return m; }), none = new THREE.Matrix4().makeScale(0, 0, 0);
  return { mesh, tall(on) { near.forEach((m, k) => mesh.setMatrixAt(2 * k, on ? m : none)); mesh.instanceMatrix.needsUpdate = true; } };
}

/* The country beside the road (js/stage/land.js), as it looks along the road through a long lens: whole trees on the horizon, small and far.
   Toward the end of the road they stand farther away and lower than at the sides, so they are small both in the rest view (a lens of 16 degrees)
   and in the close views of the cars (54 degrees). Under them the field runs on in rows to their feet. */
function farBand(stage, soil) {
  const far = (az) => lerp(900, 620, smooth(9, 17, Math.abs(az))), high = (az) => lerp(9.6, 21, smooth(7, 20, Math.abs(az)));      // metres
  const arc = (side, k = 1, open = 1.15) => (t) => { const az = open + t / 900 * 57.3, a = az * Math.PI / 180, d = far(az) * k; return az > 76 ? null : { x: side * d * Math.sin(a), z: -d * Math.cos(a), tall: high(az) }; };
  const country = treeLine(soil, { seed: 2026, air: LAND_AIR, place(add, r) {
    for (const side of [-1, 1]) {
      const end = 1180, lit = () => -side;                                                             // the glow stands at the end of the road
      groupsOf(add, r, { from: 0, to: end, line: arc(side, 1.24, 1.0), gap: [5, 30], far: 0.46, lit, houses: 0, poles: 0, size: [0.62, 0.95] });      // pale trees far behind
      hedgeOf(add, r, { from: -2, to: end, line: arc(side, 1.16, 0.2), high: (p) => p.tall * 0.50, far: 0.34 });
      groupsOf(add, r, { from: 3, to: end, line: arc(side), gap: [9, 46], lit, houses: 5, poles: 0.10 });
      hedgeOf(add, r, { from: -4, to: end, line: arc(side, 0.985, 0.2), high: (p) => p.tall * 0.27, behind: -6 });
    }
    for (let y = 138; y > 20.4; y -= Math.min(3.9, y * 0.09)) {                                         // rows of cotton, evenly spaced in the picture, closer together far away
      const d = 19357 / y - 43, reach = d * Math.sin((d < 260 ? 62 : 24) / 57.3);
      for (const side of [-1, 1]) for (let s = 7.0 + r() * 0.4; s < reach;) {
        const h = 1.15 * (0.9 + r() * 0.25), w = h * 26.9 / 4, k = Math.floor(r() * 4), x = s + w / 2, q = d * (1 + (r() - 0.5) * 0.02);      // the first card ends exactly at the edge of the field
        add("row", side * x, -Math.sqrt(q * q - x * x), h, { part: [k / 4, (k + 1) / 4], tone: 0.62 + r() * 0.16 });
        s += w * 0.96;
      }
    }
  } });
  stage.scene.add(fieldGround([[-6.9, -1100, -20, -1048], [6.9, 1100, -20, -1048], [-7.3, 7.3, -60, -905]], { air: LAND_AIR, row: ROW, dusk: [110, 420, 0.24, 900] }), country.mesh);
  /* the wide lens of the close views makes everything far away small: there the trees are a little taller than in the rest view */
  return { tall(on) { country.set({ grow: (lens) => (on ? 2.0 * lerp(1.0, 1.05, smooth(2.5, 6, lens)) : lerp(1.62, 1.12, smooth(4, 12, lens))) }); } };
}
const LAND_AIR = { near: 40, far: 520, most: 0.74, tall: 9, open: [240, 860, 5, 27] }, ROW = 1.8;

/* Cotton: plants in rows along the road, near enough to be seen one by one. One draw call. */
function cottonField(stage, soil, { x0 = 7.2, rows = 23, row = ROW, from = 14, to = -165 } = {}) {
  const r = rng(7), plants = [];
  for (let i = 0; i < rows; i++) for (const side of [-1, 1]) for (let z = from - r(); z > to;) {
    const x = x0 + i * row, d = Math.hypot(x, z - 10), thin = smooth(24, 150, d);
    const ripe = 0.42 + 0.30 * Math.sin(z * 0.11 + x * 0.5) * Math.sin(z * 0.031 + x * 0.17 + 2), k = r();                          // some patches are open, some not yet
    plants.push([side * (x + (r() - 0.5) * 0.16), z, (0.78 + r() * 0.30) * (1 + 0.16 * thin), k < ripe * 0.55 ? 0 : k < ripe ? 2 : 1, (i % 2 ? 0.74 : 0.92) + r() * 0.22, 0]);
    z -= (0.50 + r() * 0.30) * (1 + 2.4 * thin);      // farther away one plant stands for a few
  }
  plants.sort((a, b) => a[1] - b[1]);
  const c = cotton(soil, plants, { air: LAND_AIR, near: 0.80, far: 0.54, quiet: [12, 62] });
  return { points: c.points, setHeight: c.setHeight, fit: c.fit, tall() {} };
}

export async function mount({ el, QN, mode }) {
  const cfg = window.QN3D || {};
  const hooks = (window.__qnStage = window.__qnStage || {});
  let dead = false, built = false;
  const stage = createStage(el, { mode, manualClock: !!cfg.manualClock, name: "hero", onGiveUp: (e) => { QN.fail("hero", e); try { destroy(); } catch (x) { stage.destroy(); } } });      // (the context can go while the cars are still loading: then there is less to clear away)
  const { scene, camera } = stage;

  /* state: S is what the page says, the rest is what is on screen right now */
  let S = QN.state();
  let view = "rest";
  let carM = 0;             // where the Cobalt stands, in months of slabs
  let litU = 0, litM = 0;   // lit slabs in each lane
  let film = 1;             // the intro: 0 = beauty shot, 1 = rest view
  let visit = null, visitK = 0;   // the car being looked at closely, and how far the camera is on its way there
  let lastZ = null, lastS = null, labelItems = [], cobHalf = 2.24, sagaHalf = 2.17;
  let sampleM = 0, sampleK = 0;               // the line at the sample income: its months, how strong it is now
  let monthPx = 0, every = 1, lastYear = 0, yearKey = "";      // the height of one month at rest; which years are painted (chooseYears)
  const cap = S.cap || 120;
  const targetM = (s) => (s.bad ? 0 : s.over ? HAZE_M : s.months);
  const carZ = (m) => -(Z0 + m * PITCH) - CAR_GAP - cobHalf;      // the Cobalt's own months are even steps in the world; everything else follows the scale of the lanes (scaleFor)
  const sagaZ = () => my.zAt(S.monthsMY) - CAR_GAP - sagaHalf;

  /* test hooks (contract section 6); they exist from the start, the scene fills them in */
  const hook = hooks.hero = {
    ready: stage.ready,
    info: stage.info,
    state: () => ({ view, visit, months: S.months, monthsMY: S.monthsMY, carZ: built ? cobalt.group.position.z : carZ(targetM(S)), over: S.over, bad: S.bad, moving: stage.moving(), lit: litU, litMY: litM, lang: S.lang, sample: sampleK, monthPx, painted: labelItems.filter((it) => it.k && it.on > 0.5).map((it) => it.k), plates: plates.map((p) => p && p.mesh.userData.text) }),
    manual: (on) => stage.manual(on),
    tick: (ms) => stage.tick(ms)
  };

  let plates = [], makeCobalt, makeSaga;
  try { [makeCobalt, makeSaga] = await Promise.all([loadCar("cobalt"), loadCar("saga")]); }
  catch (e) { stage.destroy(); if (hooks.hero === hook) delete hooks.hero; throw e; }
  if (dead) return { destroy };
  const soil = await loadLand(stage); if (dead) return { destroy };

  /* ── scene ── */
  const world = createDuskWorld(stage, { fogNear: 18, fogFar: 400, road: { start: { z: 0, w: 0.30, half: 4.3 }, dash: { len: 3, gap: 4.5, w: 0.12, x: 0, to: DASH_Z } } });
  const cobalt = makeCobalt(), saga = makeSaga();
  [cobalt, saga].forEach((c) => c.group.children.forEach((o) => { if (o.isSprite && o.position.z < 0) o.visible = false; }));      // the cars are seen from the front only: the glare of the tail lamps is not needed here
  const band = farBand(stage, soil), cotton = cottonField(stage, soil), posts = markerPosts(), land = (kind) => [band, cotton, posts].forEach((o) => o.tall(kind === "p"));
  scene.add(cobalt.group, saga.group, posts.mesh, cotton.points); cobHalf = cobalt.size.length / 2; sagaHalf = saga.size.length / 2;
  const laneOpts = { z0: -Z0, pitch: PITCH, gap: GAP, width: SLAB_W, max: cap, yearEvery: 12 };
  const uz = createSlabLane(Object.assign({ x: -LANE_X, color: token("--uz", "#4d97ee"), markLeft: LABEL.l.w + LABEL.l.gap + 0.12, markRight: 0.12 }, laneOpts));
  const my = createSlabLane(Object.assign({ x: LANE_X, color: token("--my", "#aab4c8"), markLeft: 0.12, markRight: LABEL.l.w + LABEL.l.gap + 0.12 }, laneOpts));
  scene.add(uz.mesh, my.mesh);
  /* a strip of plain dark road under the lit slabs: the headlamps shine on the asphalt around them, the gaps stay dark and the slabs can be counted */
  const bedGeo = new THREE.PlaneGeometry(SLAB_W, 1); bedGeo.rotateX(-Math.PI / 2); bedGeo.translate(0, 0, -0.5);
  const beds = [uz, my].map((lane) => {
    const m = new THREE.Mesh(bedGeo, new THREE.MeshBasicMaterial({ color: 0x131722, transparent: true, opacity: 0.94, depthWrite: false, toneMapped: false }));
    m.position.set(lane.mesh.position.x, 0.0065, -Z0); m.renderOrder = 0.8; m.frustumCulled = false; m.name = "bed"; scene.add(m);
    m.material.onBeforeCompile = (sh) => {      // it ends where its lane ends (lane.cut)
      sh.uniforms.uCut = lane.mesh.material.uniforms.uCut;
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform vec3 uCut;").replace("#include <dithering_fragment>", "#include <dithering_fragment>\ngl_FragColor.a *= mix( 1.0, smoothstep( uCut.x, uCut.x + uCut.y, gl_FragCoord.y ), uCut.z );");
    };
    return (n) => { m.visible = n > 0.02; m.scale.z = Math.max(0.01, -Z0 - lane.endZ(n)); };
  });
  const aniso = stage.renderer.capabilities.getMaxAnisotropy();
  plates = [[cobalt, "#res-uz", "--uz", "#4d97ee"], [saga, "#res-my", "--my", "#aab4c8"]].map(([car, sel, name, css]) => carPlate(car, document.querySelector(sel), token(name, css), aniso));
  let plateK = 0;                       // 0 = blank plates (the first frame equals the poster), 1 = the page's result on them
  const writePlates = () => { plates.forEach((p) => p && p.draw()); stage.invalidate(); };
  const labels = createGroundLabels(stage, { max: 12 });
  scene.add(labels.mesh);

  let labelKind = "";
  function buildLabels() {
    const L = LABEL[labelKind = kindOf()];
    labelItems = [];
    const add = (sign, lit, n) => {
      for (let k = 1; k * 12 <= n + 1e-9 && labelItems.length < 12; k++) labelItems.push({
        text: QN.yearLabel(k), k, lit, w: L.w,
        x: sign * (LANE_X + SLAB_W / 2 + L.gap + L.w / 2), z: 0, l: 1      // place and length: placeLabels
      });
    };
    add(-1, "u", cap); add(1, "m", Math.min(S.monthsMY, cap));
    /* the Malaysian lane says how long it is, in the words of its number plate and in its own colour: left of its strip, where the left lane has its first
       year, and as high. (The road between the strips is free there: the centre line begins behind it, DASH_Z.) */
    labelItems.push({ text: QN.monthLabel(S.monthsMY), lit: "m", w: L.mw, x: LANE_X - SLAB_W / 2 - L.mgap - L.mw / 2, z: 0, l: 1, color: token("--my", "#aab4c8"), own: true });      // (mgap: clear of the red car's wheel, yet nearer to its own strip than to the other)
    labels.set(labelItems);
  }
  /* all years, or every second one counted back from the last: decided once for the income on the page, not on the way there */
  function chooseYears() {
    const goal = Math.min(targetM(S), cap), key = [goal, drawnKey, labelKind].join(); if (key === yearKey) return;
    yearKey = key; restPose(goal); every = monthPx < STENCIL.low ? 2 : 1; lastYear = Math.floor(goal / 12 + 1e-6);
  }
  function placeLabels() {
    const L = LABEL[labelKind], u = uz.mesh.material.uniforms.uMark.value, m = my.mesh.material.uniforms.uMark.value;
    u.y = m.y = 0.5 * lerp(0.1, PITCH * clamp(LINE_PX / monthPx, 0.17, 1), film * (1 - visitK));
    u.z = m.w = every > 1 ? 0.12 : L.w + L.gap + 0.12;      // the line runs on under the letters only where they stand between two lines
    /* the Malaysian duration: as high as a painted year. A long road is seen through a long lens, the start line and the centre line come near: it keeps clear of both */
    const s = safeRect(), tall = Math.min(every * 12 - STENCIL.foot - STENCIL.top, STENCIL.most * (s.b - s.t) / monthPx), foot = every > 1 ? Math.max(2 * STENCIL.foot, 3.5 / monthPx) : STENCIL.foot;
    labelItems.forEach((it, i) => {
      const lane = it.lit === "u" ? uz : my, near = lane.zAt(it.k ? (it.k - every) * 12 + STENCIL.foot : foot), far = it.k ? lane.zAt(it.k * 12 - STENCIL.top) : Math.max(lane.zAt(foot + tall), DASH_Z + 2.4);
      it.z = (near + far) / 2; it.l = near - far;
      it.on = !it.k ? clamp((litM - (S.monthsMY - 1.2)) / 1.2) : every > 1 && (it.k < 2 || (lastYear - it.k) % 2) ? 0 : clamp(((it.lit === "u" ? litU : litM) - (it.k * 12 - 1.2)) / 1.2);
      labels.setAlpha(i, it.on * 0.92 * (1 - smooth(0, 0.5, visitK)));      // up close the letters nearest the camera would be smeared: they fade on the way to a car (as fast as the strips end at the edge of the free area, see sync)
    });
    labels.place();
  }

  /* ── the rest view ── */
  const safeEl = el.parentElement ? el.parentElement.querySelector(".safe") : null;
  const css = () => getComputedStyle(el);
  const num = (name, d) => { const v = parseFloat(css().getPropertyValue(name)); return isFinite(v) ? v : d; };
  const kindOf = () => (css().getPropertyValue("--poster").trim() === "l" ? "l" : "p");
  land(kindOf()); stage.onResize(() => land(kindOf()));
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
  function boxPoints(out, car, z) {
    const hw = car.size.width / 2 + 0.12, hl = car.size.length / 2 + 0.1, x = car === saga ? LANE_X : -LANE_X;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const y of [0, car.size.height + 0.12]) out.push(new THREE.Vector3(x + sx * hw, y, z + sz * hl));
  }
  function restPose(m) {
    const { w, h } = stage.size, aspect = w / h, s = safeRect(), sw = s.r - s.l, sh = s.b - s.t;
    const safe = { x0: s.l / w * 2 - 1, x1: s.r / w * 2 - 1, y1: 1 - s.t / h * 2, y0: 1 - s.b / h * 2 };
    const mm = Math.min(m, cap), wide = smooth(0.8, 1.6, sw / Math.max(1, sh));
    const dolly = lerp(num("--dolly-tall", 30), num("--dolly-wide", 20), wide) * (1 + 0.55 * smooth(40, 118, mm));   // a longer lens for a longer road
    const [hl, hr] = HALF[kindOf()], tv = h / (2 * (sw / (hl + hr)) * dolly);                  // the start line fills the safe width from that distance
    const hy = 1 - 2 * (s.t + num("--horizon", 0.2) * sh) / h;                               // the horizon, in NDC
    const pitch = Math.atan(hy * tv);
    const vx = lerp(safe.x0, safe.x1, num("--vanish", 0.5));                                 // the road's vanishing point
    const yaw = Math.atan(vx * tv * aspect * Math.cos(pitch));
    const fit = () => {
      const pts = [new THREE.Vector3(-hl, 0, 0.42), new THREE.Vector3(hr, 0, 0.42)];           // the start line with both lane feet
      boxPoints(pts, saga, sagaZ());
      boxPoints(pts, cobalt, carZ(mm));
      return fitPose({ points: pts, yaw: yaw * 180 / Math.PI, pitch: pitch * 180 / Math.PI, fov: 2 * Math.atan(tv) * 180 / Math.PI, aspect, safe });
    };
    my.bend(1, 0); scaleFor(fit(), mm);      // the Saga stands where its months end, that depends on the scale, the scale on the view: once more is enough
    const pose = fit(); scaleFor(pose, mm);
    return pose;
  }
  /* The scale of both strips for a view with m months in the left lane. A line on the road is seen at the height A v / (1 + B v) above its start,
     v metres from there: far metres look shorter. Each lane is bent by the inverse map, so in this view every month is equally high, near or far,
     left or right. The Cobalt keeps its place in the world (m even steps), which sets the height of a month. */
  function scaleFor(pose, m) {
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(pose.q), back = new THREE.Vector3(0, 0, 1).applyQuaternion(pose.q);
    const [U, M] = [-LANE_X, LANE_X].map((x) => { const r = new THREE.Vector3(x, 0, -Z0).sub(pose.p), d = -back.dot(r); return { A: -(up.z * d + up.dot(r) * back.z) / (d * d), B: back.z / d }; });
    const a = 1 + U.B * m * PITCH;
    uz.bend(a, U.B); my.bend(a * M.A / U.A, M.B);
    monthPx = U.A * PITCH / a * stage.size.h / (pose.f[2] - pose.f[3]);
  }

  /* ── close views ──
     A shot is given for a reference frame (the poster) and cropped like CSS `background: cover` at `--poster-x --poster-y`. */
  const tmpV = new THREE.Vector3();
  function refPose(kind, spec, x, z) {
    const eye = new THREE.Vector3(x + spec.eye[0], spec.eye[1], z + spec.eye[2]), look = new THREE.Vector3(x + spec.look[0], spec.look[1], z + spec.look[2]);
    const ref = lookPose(eye, look, spec.fov, POSTER[kind].w / POSTER[kind].h);
    ref.aim = eye.distanceTo(look);
    return ref;
  }
  function crop(ref, kind) {
    const { w, h } = stage.size, sA = w / h, rA = POSTER[kind].w / POSTER[kind].h, fx = sA > rA ? 1 : sA / rA, fy = sA > rA ? rA / sA : 1;
    const ox = (1 - fx) * num("--poster-x", 50) / 100, oy = (1 - fy) * num("--poster-y", 50) / 100;
    const [l, r, t, b] = ref.f, nl = l + (r - l) * ox, nt = t - (t - b) * oy;
    ref.f = [nl, nl + (r - l) * fx, nt, nt - (t - b) * fy];
    return ref;
  }
  const beautyPose = (by) => {         // by: the same shot a little farther back (the end of the intro's first beat)
    const k = kindOf(), P = POSTER[k], add = (a, b) => a.map((v, i) => v + b[i]);
    return crop(refPose(k, by ? { fov: P.fov, eye: add(P.eye, by.eye), look: add(P.look, by.look) } : P, -LANE_X, carZ(carM)), k);
  };
  /* can the camera see the Cobalt from there, or does the Saga stand in between? */
  function blocked(pose, z) {
    const box = new THREE.Box3(new THREE.Vector3(LANE_X - saga.size.width / 2 - 0.5, 0, sagaZ() - sagaHalf - 0.7), new THREE.Vector3(LANE_X + saga.size.width / 2 + 0.5, 1.9, sagaZ() + sagaHalf + 0.7));
    if (box.containsPoint(pose.p)) return true;
    const ray = new THREE.Ray(), hit = new THREE.Vector3();
    return [[-0.9, 2.2], [0.9, 2.2], [0.9, -2.2]].some(([dx, dz]) => {
      const to = new THREE.Vector3(-LANE_X + dx, 0.7, z + dz), d = to.distanceTo(pose.p);
      ray.origin.copy(pose.p); ray.direction.copy(to).sub(pose.p).normalize();
      return !!ray.intersectBox(box, hit) && hit.distanceTo(pose.p) < d;
    });
  }
  function visitPose(name) {
    const k = kindOf();
    if (name === "saga") return crop(refPose(k, SAGA_SHOT[k], LANE_X, sagaZ()), k);
    const z = carZ(Math.min(carM, cap)), P = POSTER[k], a = refPose(k, P, -LANE_X, z);
    if (!blocked(a, z)) return crop(a, k);
    const S2 = SAGA_SHOT[k];                                   // from the other side
    return crop(refPose(k, { fov: P.fov, eye: S2.eye, look: S2.look }, -LANE_X, z), k);
  }

  /* ── camera moves: cubic Hermite splines in time through keys { t, v: 10 numbers (eye, aim, frustum), pace } ── */
  const pose = { p: new THREE.Vector3(), q: new THREE.Quaternion(), f: [0, 0, 0, 0] };
  const aimV = new THREE.Vector3(), upV = new THREE.Vector3(0, 1, 0), lookM = new THREE.Matrix4();
  function keyOf(t, p, aim) {      // from a finished pose: the aim point lies `aim` metres along the view axis
    const a = tmpV.set(0, 0, -1).applyQuaternion(p.q).multiplyScalar(aim).add(p.p);
    return { t, v: [p.p.x, p.p.y, p.p.z, a.x, a.y, a.z, ...p.f], pace: 0 };
  }
  function keyAt(k, z, f) { return { t: k.t, v: [k.eye[0], k.eye[1], z + k.eye[2], k.aim[0], k.aim[1], z + k.aim[2], ...f], pace: k.pace }; }
  function along(keys, t, out) {
    const n = keys.length;
    keys.forEach((k, i) => {
      if (!k.pace || !i || i === n - 1) { k.m = k.v.map(() => 0); return; }
      const a = keys[i - 1], b = keys[i + 1], h0 = k.t - a.t, h1 = b.t - k.t;
      k.m = k.v.map((v, j) => k.pace * ((v - a.v[j]) / h0 * h1 + (b.v[j] - v) / h1 * h0) / (h0 + h1));
    });
    let i = 0; while (i < n - 2 && t > keys[i + 1].t) i++;
    const a = keys[i], b = keys[i + 1], h = b.t - a.t, u = clamp((t - a.t) / h), u2 = u * u, u3 = u2 * u;
    const A = 2 * u3 - 3 * u2 + 1, B = (u3 - 2 * u2 + u) * h, C = 3 * u2 - 2 * u3, D = (u3 - u2) * h;
    const v = a.v.map((x, j) => A * x + B * a.m[j] + C * b.v[j] + D * b.m[j]);
    out.p.set(v[0], v[1], v[2]);
    out.q.setFromRotationMatrix(lookM.lookAt(out.p, aimV.set(v[3], v[4], v[5]), upV));
    for (let j = 0; j < 4; j++) out.f[j] = v[6 + j];
    return out;
  }
  /* a plain centred frustum with the given vertical field of view, shifted so that the road sits in the free area */
  function frame(fov) {
    const { w, h } = stage.size, s = safeRect(), t = Math.tan(fov * Math.PI / 360), a = w / h, cx = ((s.l + s.r) / w - 1) * t * a;
    return [-t * a - cx, t * a - cx, t, -t];
  }
  const aimDepth = (p, z) => (z - p.p.z) / Math.min(tmpV.set(0, 0, -1).applyQuaternion(p.q).z, -0.2);
  function filmPose(t, rest) {
    const F = FILM[kindOf()], b = beautyPose(), g = beautyPose(F.glide), zs = sagaZ(), slow = keyOf(F.glide.t, g, g.aim);
    slow.pace = F.glide.pace;
    return along([keyOf(0, b, b.aim), slow, ...F.keys.map((k) => keyAt(k, zs, frame(k.fov))), keyOf(1, rest, aimDepth(rest, zs - 6))], t, pose);
  }
  function visitWay(name, t, rest) {
    const to = visitPose(name), zs = sagaZ(), keys = [keyOf(0, rest, aimDepth(rest, zs - 6))];
    if (to.p.z < zs + 1) {          // the way there leads past the Saga: go between the lanes
      const f = rest.f.map((x, j) => (x + to.f[j]) / 2);
      keys.push({ t: 0.6, v: [-0.45, 1.5, zs + 1.5, -1.4, 0.8, lerp(zs, carZ(Math.min(carM, cap)), 0.9), ...f], pace: 1 });
    }
    keys.push(keyOf(1, to, to.aim));
    return along(keys, t, pose);
  }

  /* ── one place that puts everything where the state says ── */
  function sync() {
    if (stage.size.w < 2 || stage.size.h < 2) return;
    drawnKey = safeKey();
    if (view !== "intro") { litU = Math.min(carM, cap); litM = Math.min(S.monthsMY, cap); }
    chooseYears();
    const rest = restPose(carM), z = carZ(carM);      // first: it sets the scale of both strips
    if (lastZ !== null && z !== lastZ) cobalt.roll(z - lastZ);
    lastZ = z;
    cobalt.group.position.set(-LANE_X, 0, z);
    const zs = sagaZ() - (film < 1 ? COME.way * Math.pow(1 - clamp(film / COME.till), COME.brake) : 0);      // in the film the Saga is still on its way
    if (lastS !== null && zs !== lastS) saga.roll(zs - lastS);
    lastS = zs; saga.group.position.set(LANE_X, 0, zs);
    beds[0](litU); beds[1](litM); plates.forEach((p) => p && p.show(plateK));
    /* a close view looks along the road from low down: the near end of a strip would run on under the page below the picture. There it ends at the lower edge of the free area */
    const free = safeRect(), shut = visit ? smooth(0, 0.5, visitK) : 0;
    [uz, my].forEach((lane) => lane.cut.set((stage.size.h - free.b) * stage.size.dpr, CUT * (free.b - free.t) * stage.size.dpr, shut));
    uz.set({ count: litU, from: 0, to: litU, tail: smooth(cap + 1, cap + 16, carM) });
    my.set({ count: litM, from: 0, to: litM, tail: 0 });
    placeLabels();
    applyPose(camera, film < 1 ? filmPose(film, rest) : visit && visitK > 0 ? visitWay(visit, visitK, rest) : rest);
    const b = film < FILM[kindOf()].keys[0].t ? onScreen(saga) : null, { w, h } = stage.size;      // on its way in, the Saga is drawn only once it is whole in the picture
    saga.group.visible = film >= FILM[kindOf()].keys[0].t || !!b && b.l > 1 && b.r < w - 1 && b.t > 1 && b.b < h - 1;
    placeTools();
  }

  /* ── on top of the picture: the line at the sample income, the round buttons beside the cars ── */
  const boxV = new THREE.Vector3(), inPicture = (x, y, z) => { boxV.set(x, y, z).applyMatrix4(camera.matrixWorldInverse); if (boxV.z > -0.3) return null; boxV.applyMatrix4(camera.projectionMatrix); return [(boxV.x + 1) / 2 * stage.size.w, (1 - boxV.y) / 2 * stage.size.h]; };
  function onScreen(car, p = car.group.position, size = car.size, foot = 0) {       // the box of a car in the picture, px of the stage; null when it is not all in front of the camera
    const o = { l: Infinity, r: -Infinity, t: Infinity, b: -Infinity };
    for (const x of [-0.5, 0.5]) for (const y of [0, 1]) for (const z of [-0.5, 0.5]) {
      const q = inPicture(p.x + x * size.width, y ? size.height : foot, p.z + z * size.length); if (!q) return null;
      o.l = Math.min(o.l, q[0]); o.r = Math.max(o.r, q[0]); o.t = Math.min(o.t, q[1]); o.b = Math.max(o.b, q[1]);
    }
    return o;
  }
  const tools = el.parentElement ? el.parentElement.querySelector(".road-tools") : null, again = stage.still ? null : document.querySelector(".hero-again");
  const btn = {}, tag = tools && tools.querySelector(".fair");
  if (tools) tools.querySelectorAll(".car-btn").forEach((b) => { btn[b.dataset.car] = b; });
  const put = (node, x, y) => { node.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; };
  /* The line at the sample income starts beside the strip (or the car that hides the place); its words stand right of it between the two cars.
     Where that is too narrow (phones) they hang under the line when the strip runs past it, else they stand on it, over the roof of the red car. */
  let wordSize = null;
  function placeWords(p, ox, oy) {
    const { w } = stage.size, floor = inPicture(0, 0, 0)[1] - 3, past = carM > sampleM;
    const body = (car) => { const s = car.size, at = car.group.position; return [onScreen(car, at, { width: s.width, height: 0.72 * s.height, length: s.length }), onScreen(car, at, { width: 0.72 * s.width, height: s.height, length: 0.5 * s.length }, 0.7 * s.height)].filter(Boolean); };
    const left = body(cobalt), right = body(saga), level = (b) => p[1] > b.t - 3 && p[1] < b.b + 3;
    const x = Math.max(p[0] + 3, ...left.filter(level).map((b) => b.r + 5)), end = Math.min(w - 8, ...right.filter(level).map((b) => b.l - 5));
    const lean = past ? (inPicture(-LANE_X + SLAB_W / 2, 0, uz.zAt(sampleM + 1))[0] - p[0]) / monthPx : 0;      // the strip leans towards the words: so much for each px up
    const set = ({ name, line = 0, up = 0, inset = 0 }) => { tag.className = "fair " + name; [["--line", line], ["--up", up], ["--in", inset]].forEach(([k, v]) => tag.style.setProperty(k, v.toFixed(1) + "px")); };
    if (!wordSize) wordSize = ["", "under", "over"].map((name) => { set({ name }); return [tag.offsetWidth, tag.offsetHeight]; });
    const [beside, under, over] = wordSize; let spot = null;
    const test = (name, [tw, th], t, line, up = 0) => {
      const inset = line ? 0 : Math.max(0, p[1] - t) * lean, l = x + line + inset;
      if (spot || l + tw > w - 6 || t + th > floor || [...left, ...right].some((b) => l < b.r + 4 && l + tw > b.l - 4 && t < b.b && t + th > b.t)) return;
      spot = { name, y: t, line: line || Math.min(tw + inset, end - x), up, inset };
    };
    for (let n = 44; n >= 16; n -= 4) test("", beside, p[1] - beside[1] / 2, n);
    if (past) test("under", under, p[1], 0);
    for (let up = 0; up <= 60; up += 3) { test("over", over, p[1] - up - over[1], 0, up); test("over slim", under, p[1] - up - under[1], 0, up); }
    if (!spot) spot = { name: "over", y: p[1] - over[1], line: over[0] };
    set(spot); put(tag, ox + x, oy + spot.y);
  }
  function placeTools() {
    if (!tools) return;
    const { w, h } = stage.size, ox = el.offsetLeft, oy = el.offsetTop, s = safeRect();
    tools.classList.toggle("on", view !== "intro");
    [[cobalt, -1], [saga, 1]].forEach(([car, side]) => {
      const b = btn[car.name]; if (!b) return;
      const box = onScreen(car), open = visit === car.name, off = view === "intro" || !box || !!visit && !open || car === cobalt && (S.over || S.bad);
      if (b.hidden !== off) b.hidden = off; if (off) return;
      const near = open ? smooth(0.3, 1, visitK) : 0, out = lerp(10, -0.15 * (box.r - box.l), near);      // up close the place beside the roof, over the bonnet, is free: nearer to the car, away from the headline
      const x = clamp((side < 0 ? box.l : box.r) + side * out, 24, w - 24), y = clamp(box.t + lerp(0.14, 0.08, near) * (box.b - box.t), s.t + 24, s.b - 24);
      const word = QN.t(open ? "car_back" : "car_zoom");
      if (b.title !== word) { b.title = word; b.setAttribute("aria-label", word); }
      b.classList.toggle("back", open); put(b, ox + x - 22, oy + y - 22);
    });
    if (tag) {
      sampleM = QN.sample ? QN.sample() : 0;
      const p = inPicture(-LANE_X + SLAB_W / 2, 0, uz.zAt(sampleM));
      sampleK = !sampleM || !p || S.bad || view === "intro" || visitK > 0 ? 0 : smooth(1, 1.22, Math.abs(carM - sampleM) * PITCH / (2 * cobHalf));
      tag.style.opacity = sampleK.toFixed(2); tag.style.visibility = sampleK > 0.02 ? "" : "hidden";
      if (sampleK > 0.02) placeWords(p, ox, oy);
    }
    if (again) { if (again.hidden) again.hidden = false; again.classList.toggle("off", view === "intro" || !canPlay()); }      // offered when the move has ended
  }
  stage.onUpdate(sync);
  let ro = null;
  if (safeEl && window.ResizeObserver) { ro = new ResizeObserver(() => { if (safeKey() !== drawnKey) stage.invalidate(); }); ro.observe(safeEl); }   // the free area moved: re-frame

  /* ── moves ── */
  function drive() {
    const from = carM, to = targetM(S);
    if (from === to) { stage.invalidate(); return; }
    const span = Math.abs(Math.min(to, cap + 30) - Math.min(from, cap + 30)) * PITCH;
    /* evenly on the screen, not along the road: far months look small, so the way is shared out in 1 / distance (the eye is about `e` months before the line) */
    const e = 40, a = 1 / (from + e), b = 1 / (to + e);
    stage.tween({ key: "drive", dur: clamp(520 + span * 34, 700, 2300), ease: ease.inOut, update: (k) => { carM = k > 0.99999 ? to : 1 / lerp(a, b, k) - e; } });
  }
  function toRest() {            // a cut: everything in its final place
    stage.finishTweens(); view = "rest"; film = 1; visit = null; visitK = 0; carM = targetM(S); stage.invalidate();
  }
  function intro() {
    const tu = Math.min(carM, cap), tm = Math.min(S.monthsMY, cap), t0 = FILM.hold * 1000, T = FILM.dur * 1000;
    const litAt = t0 + T * LIT.from, run = t0 + T * LIT.to - litAt;      // both lanes light up at the same pace: eight slabs are soon done, the others go on and on
    view = "intro"; film = 0; litU = 0; litM = 0; carM = targetM(S);
    stage.tween({ key: "cam", delay: t0, dur: T, ease: ease.linear, update: (k) => { film = k; }, done: () => { view = "rest"; film = 1; } });
    stage.tween({ key: "litU", delay: litAt, dur: run, ease: ease.inOutSine, update: (k) => { litU = tu * k; litM = Math.min(tm, litU); } });
  }
  function goTo(name) {
    const from = visitK, to = name ? 1 : 0;
    if (name) { if (visit && visit !== name) { visitK = 0; } visit = name; }
    stage.tween({ key: "visit", dur: VISIT_S * 1000 * (name ? 1 : 0.85), ease: ease.linear, update: (k) => { visitK = lerp(from, to, k); }, done: () => { if (!to) visit = null; } });
  }
  const leave = () => { if (visit && visitK > 0) goTo(null); };

  /* ── input ── */
  const introKeys = ["pointerdown", "keydown", "wheel", "touchstart", "input", "scroll"];
  let skipped = 0, climbing = 0;
  const skipIntro = (e) => {      // any input ends the opening, except the two language buttons: words, stencils and plates change, the camera goes on
    if (climbing && e && e.type !== "scroll") { window.clearInterval(climbing); climbing = 0; }
    if (view !== "intro" || e && e.target && e.target.closest && e.target.closest(".lang")) return;
    skipped = performance.now(); toRest();
  };
  introKeys.forEach((t) => window.addEventListener(t, skipIntro, { passive: true, capture: true }));
  const onCalc = (e) => {
    const n = e.detail || QN.state(), same = n.months === S.months && n.bad === S.bad;      // a language change sends the same months again
    S = n; writePlates();
    if (same) return;
    if (view === "intro") toRest(); else { leave(); drive(); }
    keepInView();
  };
  const onLang = () => { S = QN.state(); wordSize = null; buildLabels(); writePlates(); };
  document.addEventListener("qn:calc", onCalc);
  document.addEventListener("qn:lang", onLang);

  /* the opening once more: the poster (its first frame) comes back softly, then the move starts */
  const canPlay = () => !stage.still && !S.bad && !S.over && carZ(targetM(S)) < sagaZ() - 11;      // the film needs the Cobalt well behind the Saga
  function onAgain() {
    if (!canPlay() || view === "intro" || climbing) return;
    const start = () => {
      climbing = 0; stage.finishTweens(); visit = null; visitK = 0;
      el.classList.remove("is-live");
      stage.tween({ key: "dip", dur: 320, ease: ease.linear, done: () => { el.classList.add("is-live"); intro(); stage.invalidate(); } });
    };
    if (window.scrollY < 8) { start(); return; }
    const t0 = performance.now(); window.scrollTo({ top: 0, behavior: "smooth" });      // on a phone the button lies below the road: go up first
    let still = 0;
    climbing = window.setInterval(() => { still = window.scrollY < 2 ? still + 1 : 0; if (still > 1) { window.clearInterval(climbing); start(); } else if (performance.now() - t0 > 2000) { window.clearInterval(climbing); climbing = 0; } }, 60);
  }
  if (again) again.addEventListener("click", onAgain);

  /* a narrow touch screen: while the income is typed, the white car stands right under the header and the field above the keyboard */
  const pay = document.querySelector("#pay"), vv = window.visualViewport, narrow = window.matchMedia ? window.matchMedia("(max-width: 61.99rem)") : { matches: false };
  let typing = false, vvTimer = 0;
  const touch = () => (navigator.maxTouchPoints || 0) > 0 || window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
  function keepInView() {
    if (!typing || !pay || !built) return;
    const seen = vv ? vv.height : window.innerHeight, y0 = window.scrollY, room = parseFloat(css().getPropertyValue("--hh")) || 0;
    const z = S.bad ? 0 : S.over ? sampleM : S.months, keep = { p: camera.position.clone(), q: camera.quaternion.clone(), m: camera.projectionMatrix.clone(), i: camera.projectionMatrixInverse.clone() };
    applyPose(camera, restPose(targetM(S))); const box = onScreen(null, { x: -LANE_X, z: carZ(z) }, cobalt.size); restPose(carM);      // (and the scale of the strips back to where the car is)
    camera.position.copy(keep.p); camera.quaternion.copy(keep.q); camera.projectionMatrix.copy(keep.m); camera.projectionMatrixInverse.copy(keep.i); camera.updateMatrixWorld(true);
    if (!box) return;
    const car = el.getBoundingClientRect().top + y0 + box.t, field = pay.getBoundingClientRect().bottom + y0 + 14;
    const low = field - seen, want = Math.max(low, Math.min(y0, car - room - 10));      // the page moves only as far as it must: the field comes first; then the car, under the header
    if (Math.abs(want - y0) > 12 && want >= 0) window.scrollTo({ top: want, behavior: stage.still ? "auto" : "smooth" });
  }
  const onVv = () => { window.clearTimeout(vvTimer); vvTimer = window.setTimeout(keepInView, 120); };      // the keyboard is sliding in
  const onFocus = () => { if (!narrow.matches || !touch()) return; typing = true; if (view === "intro") toRest(); onVv(); };
  const onBlur = () => { typing = false; };
  if (pay) { pay.addEventListener("focus", onFocus); pay.addEventListener("blur", onBlur); }
  if (vv) vv.addEventListener("resize", onVv);

  /* a car under the pointer */
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), carBox = new THREE.Box3();
  function carAt(e) {
    const r = stage.canvas.getBoundingClientRect(); if (!r.width) return null;
    ndc.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2);
    ray.setFromCamera(ndc, camera);
    let best = null, d = Infinity;
    [cobalt, saga].forEach((c) => {
      const p = c.group.position, far = camera.position.distanceTo(p) * 0.004;      // a small far car gets a little more room
      if (c === cobalt && (S.over || S.bad)) return;
      carBox.min.set(p.x - c.size.width / 2 - far, 0, p.z - c.size.length / 2); carBox.max.set(p.x + c.size.width / 2 + far, c.size.height + far, p.z + c.size.length / 2);
      const hit = ray.ray.intersectBox(carBox, tmpV);
      if (hit && hit.distanceTo(camera.position) < d) { d = hit.distanceTo(camera.position); best = c.name; }
    });
    return best;
  }
  /* the pointer reaches a car: it flashes its lamps twice */
  let hover = null;
  function flash(name) {
    const c = name === "cobalt" ? cobalt : saga;
    stage.tween({ key: "flash", dur: 520, ease: ease.linear, update: (k) => { c.setGlow(k >= 1 ? 1 : 1 + 1.7 * Math.pow(Math.sin(k * 2 * Math.PI), 2)); }, done: () => { cobalt.setGlow(1); saga.setGlow(1); } });
  }
  const onMove = (e) => {
    if (e.pointerType !== "mouse") return;
    const name = view === "rest" && !(visitK > 0) ? carAt(e) : null;
    stage.canvas.style.cursor = visitK > 0 ? "zoom-out" : name ? "pointer" : "";
    if (name && name !== hover && !stage.still) { cobalt.setGlow(1); saga.setGlow(1); flash(name); }
    hover = name;
  };
  const onOut = () => { hover = null; };
  const onClick = (e) => {
    if (view !== "rest" || performance.now() - skipped < 500) return;
    if (visit) { leave(); return; }
    const name = carAt(e); if (name) { goTo(name); stage.canvas.style.cursor = "zoom-out"; }
  };
  const onKey = (e) => { if (e.key === "Escape") leave(); };
  const onBtn = (e) => { if (view !== "rest") return; if (visit) leave(); else goTo(e.currentTarget.dataset.car); };
  Object.values(btn).forEach((b) => b.addEventListener("click", onBtn));
  stage.canvas.addEventListener("pointermove", onMove);
  stage.canvas.addEventListener("pointerleave", onOut);
  stage.canvas.addEventListener("click", onClick);
  window.addEventListener("keydown", onKey);
  window.addEventListener("scroll", leave, { passive: true });

  /* ── first frame: the beauty shot (equal to the poster), then the one orchestrated move ── */
  S = QN.state();
  buildLabels();
  carM = targetM(S); built = true;
  const playIntro = canPlay();      // (an income kept by the browser may not allow it)
  if (playIntro) { view = "intro"; film = 0; litU = 0; litM = 0; }
  stage.onResize(() => { if (kindOf() !== labelKind) buildLabels(); wordSize = null; sync(); });      // also when nothing is drawn (out of sight): the buttons must not keep places of another width
  stage.drawNow();
  if (playIntro) intro();
  /* the page's result appears softly on the two plates, as soon as the letters are there */
  const pv = document.querySelector("#res-uz .pv");
  writePlates();
  fontsReady(pv ? [`800 60px ${getComputedStyle(pv).fontFamily}`] : []).then(() => { if (dead) return; wordSize = null; writePlates(); stage.tween({ key: "plates", delay: 120, dur: 600, ease: ease.inOutSine, update: (k) => { plateK = k; } }); });

  /* tool hooks: show("beauty" | "rest" | "cobalt" | "saga") cuts to a view; poster(kind) returns the beauty frame at poster size */
  hook.show = (v) => {
    stage.finishTweens(); visit = null; visitK = 0; view = "rest"; film = 1;
    if (v === "beauty") { view = "intro"; film = 0; litU = 0; litM = 0; }
    if (v === "cobalt" || v === "saga") { visit = v; visitK = 1; }
    carM = targetM(S); stage.tick(0);
  };
  hook.poster = (kind, type = "image/webp", quality = 0.84) => {
    const P = POSTER[kind], r = stage.renderer, keep = { view, film, litU, litM, visit, visitK, plateK };
    stage.finishTweens(); view = "intro"; film = 0; litU = 0; litM = 0; plateK = 0; carM = targetM(S); sync();
    applyPose(camera, refPose(kind, P, -LANE_X, carZ(carM)));
    r.setPixelRatio(1); r.setSize(P.w, P.h, false); land(kind); cotton.setHeight(P.h); r.render(scene, camera);
    const url = stage.canvas.toDataURL(type, quality);
    r.setPixelRatio(stage.size.dpr); r.setSize(stage.size.w, stage.size.h, false); land(kindOf()); cotton.fit();
    ({ view, film, litU, litM, visit, visitK } = keep); plateK = 1; stage.tick(0);
    return url;
  };
  hook.dev = { stage, world, cobalt, saga, uz, my, labels, sync, THREE, FILM, POSTER, SAGA_SHOT, COME, HALF, keepInView };

  function destroy() {
    if (dead) return; dead = true;
    introKeys.forEach((t) => window.removeEventListener(t, skipIntro, { capture: true }));
    window.removeEventListener("keydown", onKey); window.removeEventListener("scroll", leave);
    document.removeEventListener("qn:calc", onCalc); document.removeEventListener("qn:lang", onLang);
    Object.values(btn).forEach((b) => { b.removeEventListener("click", onBtn); b.hidden = true; });
    if (tools) tools.classList.remove("on");
    if (again) { again.removeEventListener("click", onAgain); again.hidden = true; }
    window.clearInterval(climbing); window.clearTimeout(vvTimer);
    if (pay) { pay.removeEventListener("focus", onFocus); pay.removeEventListener("blur", onBlur); }
    if (vv) vv.removeEventListener("resize", onVv);
    if (ro) ro.disconnect();
    if (built) world.dispose();
    stage.destroy();                 // the hooks stay: state() keeps answering from the page after a fallback
  }
  return { destroy };
}
