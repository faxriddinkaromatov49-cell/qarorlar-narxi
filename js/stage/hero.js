/*
 * Qarorlar narxi · js/stage/hero.js · the hero stage: "36 slabs to the car".
 * Two lanes start at a white start line where the viewer stands. Left (x = -1.75): one luminous slab per month of
 * income, leading to the 3D Chevrolet Cobalt. Right (x = +1.75): the Malaysian months, leading to the 3D Proton Saga,
 * in true scale. Every number and text comes from window.QN; the stage draws none of its own.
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
 * the Cobalt's beauty shot = the poster, back along the road, past the Saga (over its roof on tall pictures), rest. A click on a car
 * goes to its close view and back (goTo, visitWay); the scene is aria-hidden, so this is an extra for the eye only.
 * Nothing here writes to the page.
 *
 * When the look changes, or a car file: node tools/stage/make_posters.js (the poster is the first live frame).
 */
import {
  THREE, createStage, createDuskWorld, createSlabLane, createGroundLabels, createGroundDecal,
  fitPose, lookPose, applyPose, ease, clamp, lerp, smooth, token
} from "./core.js";
import { loadCar } from "./cars.js";

const LANE_X = 1.75;        // lane centres (contract 3.1)
const PITCH = 0.58;         // one slab + one gap, metres
const GAP = 0.13;
const SLAB_W = 1.5;
const Z0 = 0.35;            // the lanes begin this far behind the start line
const CAR_GAP = 0.55;       // free asphalt between the last slab and the bumper
const HAZE_M = 560;         // "more than the lane shows": the car is parked this many months out, inside the haze
const HALF = 3.5;           // the rest view frames the road from -HALF to +HALF at the start line: lanes sit at 25% and 75%
const LABEL = { w: 1.45, l: 3.6, gap: 0.2 };

/* The Cobalt's beauty shot is also the poster. Reference frames (px) and cameras, relative to the parked car. */
export const POSTER = {
  l: { w: 1920, h: 1010, fov: 30, eye: [3.6, 1.0, 8.6], look: [-3.2, 0.62, -2.6] },
  p: { w: 900, h: 1700, fov: 44, eye: [5.0, 1.25, 10.4], look: [-0.15, 1.95, 0.0] }
};
/* The Saga's own beauty shot (on a click), same frames. */
const SAGA_SHOT = {
  l: { fov: 30, eye: [-3.3, 1.0, 9.6], look: [-2.88, 0.70, 0.6] },      // the Cobalt stands between the headline and the Saga
  p: { fov: 44, eye: [-5.0, 1.25, 10.4], look: [0.35, 1.95, 0.0] }
};
/* The intro between the two ends. t: share of the move. eye and aim in metres: x on the road, z from the Saga's middle.
   fov: of the visible picture height. pace: how much speed is kept while passing this key. Two keys: passing the Saga (fast, so that
   the frame edge cuts it for a moment only), then the slow moment in front of it. Wide: past its flank. Tall: over its roof, because a
   narrow picture would show empty asphalt for half a second and then a cut car. */
const FILM = {
  hold: 0.28, dur: 3.40,     // seconds
  l: [
    { t: 0.30, eye: [-0.55, 1.05, 0.2], aim: [0.35, 0.78, -13], fov: 41, pace: 1 },
    { t: 0.45, eye: [-0.95, 1.18, 9.0], aim: [1.75, 0.80, -4], fov: 33.5, pace: 0.5 }
  ],
  p: [
    { t: 0.265, eye: [0.90, 2.30, -0.6], aim: [-0.25, 1.30, -13], fov: 54, pace: 1 },
    { t: 0.455, eye: [1.00, 2.75, 8.2], aim: [1.45, 1.30, -3.6], fov: 52, pace: 0.6 }
  ]
};
const VISIT_S = 1.25;

/* ───────── the roadside, after the owner's road illustration: white marker posts with a black band, cotton rows ─────────
   Small deterministic random: the poster must equal the first live frame. */
function rng(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/* Posts on both shoulders, one every `step` metres: they give the eye a measure of the distance. The first stands where no post
   touches the outline of the Cobalt in the poster. One draw call. */
function markerPosts({ x = 5.5, from = -20, to = -350, step = 11 } = {}) {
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
  const n = Math.floor((from - to) / step) + 1, r = rng(41), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1);
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0, envMapIntensity: 1.5 }), n * 2);
  for (let i = 0; i < n * 2; i++) {
    const side = i % 2 ? 1 : -1, z = from - Math.floor(i / 2) * step;
    mesh.setMatrixAt(i, M.compose(new THREE.Vector3(side * x, -0.02, z), Q.setFromEuler(E.set((r() - 0.5) * 0.05, side * -0.12, (r() - 0.5) * 0.05)), one));
  }
  mesh.frustumCulled = false; mesh.name = "posts";
  return mesh;
}

/* The far band of core.js, seen here through a long lens: turned so that poplars and lamp posts, not low buildings, stand
   at the end of the road, and drawn as one flat paper-cut layer (nearest shapes first, each pixel once), as in the illustration.
   One shape is a fan of triangles around its middle point: 9 = poplar, 10 = round tree (its trunk, 4, follows), 4 = box. The round
   trees and the feet of the lamp posts are left out: enlarged like this they read as odd cut-outs. */
function farBand(scene) {
  scene.children.forEach((o) => {
    if (o.renderOrder !== -150 && o.renderOrder !== -149) return;
    o.rotation.y = 162 * Math.PI / 180;
    if (!o.isMesh) return;
    const P = o.geometry.attributes.position, idx = [], same = (a, b) => P.getX(a) === P.getX(b) && P.getY(a) === P.getY(b) && P.getZ(a) === P.getZ(b);
    for (let i = 0, round = false; i < P.count;) {
      let j = i + 3, top = 0; while (j < P.count && same(i, j)) j += 3;
      for (let k = i; k < j; k++) top = Math.max(top, P.getY(k));
      const n = (j - i) / 3;
      if (!(n === 10 || (n === 4 && (round || top < 1)))) for (let k = i; k < j; k++) idx.push(k);
      round = n === 10; i = j;
    }
    o.geometry.setIndex(idx.reverse());
    Object.assign(o.material, { depthWrite: true, depthTest: true, depthFunc: THREE.LessDepth });
    o.material.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace("#include <project_vertex>", "#include <project_vertex>\n gl_Position.z = gl_Position.w * 0.99999; vColor.a *= smoothstep( 0.8, 5.0, position.y );"); };
  });
}

/* The light the headlamps throw on the road: two soft wedges that open and fade, no visible rim. It lies under the slabs
   (order below theirs), so it lights the asphalt and never bleaches the months. */
function headBeam(car) {
  const W = 128, H = 256, w = 8.8, l = 15, cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const g = cv.getContext("2d"), im = g.createImageData(W, H), xl = car.lamps.head.x;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const u = (i + 0.5) / W * 2 - 1, v = (j + 0.5) / H, d = v * l, X = u * w / 2; let L = 0;
    for (const s of [-1, 1]) { const sig = 0.34 + 0.15 * d; L += Math.exp(-Math.pow(X - s * xl * (1 + 0.05 * d), 2) / (2 * sig * sig)); }
    L *= smooth(0.0, 2.4, d) * Math.exp(-d / 4.2) * 0.62 * (1 - smooth(0.62, 1, Math.abs(u))) * (1 - smooth(0.55, 1, v));
    const k = (j * W + i) * 4; im.data[k] = 255; im.data[k + 1] = 229; im.data[k + 2] = 194; im.data[k + 3] = Math.round(255 * clamp(L));
  }
  g.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  const m = createGroundDecal(t, w, l, { additive: true, opacity: 0.8, order: 0.5 }); m.position.set(0, 0.006, car.size.length / 2 + l / 2 - 0.25);
  car.group.add(m); return m;
}

/* Cotton: plants in rows along the road, drawn as upright sprites from far to near. One draw call. */
function cottonField(stage, { x0 = 6.9, rows = 30, row = 1.34, from = 14, to = -250 } = {}) {
  const S = 160, V = 4, cv = document.createElement("canvas"); cv.width = S * V; cv.height = S;
  const g = cv.getContext("2d"), r = rng(7);
  for (let v = 0; v < V; v++) {
    g.save(); g.translate(v * S, 0); g.beginPath(); g.rect(2, 0, S - 4, S); g.clip();
    const leaf = (x, y, a, l, c) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = c; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l * 0.55, -l * 0.5, l, 0); g.quadraticCurveTo(l * 0.55, l * 0.5, 0, 0); g.fill(); g.restore(); };
    for (let i = 0; i < 46; i++) { const h = Math.pow(r(), 0.8), y = S * (0.98 - h * 0.74), w = S * (0.40 - h * 0.20); leaf(S / 2 + (r() * 2 - 1) * w * 0.7, y, (r() * 2 - 1) * 2.6 - 1.2, S * (0.12 + r() * 0.1), ["#16212c", "#1b2a34", "#21333b", "#1a2733"][Math.floor(r() * 4)]); }
    const n = 4 + Math.floor(r() * 3);
    for (let i = 0; i < n; i++) {
      const x = S * (0.5 + (r() - 0.5) * 0.56), y = S * (0.20 + r() * 0.44), k = S * (0.058 + r() * 0.026);
      g.fillStyle = "#3a2f33"; [0, 1, 2].forEach((q) => { g.beginPath(); g.ellipse(x + (q - 1) * k * 0.9, y + k * 0.85, k * 0.42, k * 0.75, (q - 1) * -0.7, 0, 7); g.fill(); });
      [["#a9b0c6", 0, 0.16], ["#d9ddea", -0.10, -0.06]].forEach(([c, ox, oy]) => { g.fillStyle = c; [[-0.62, 0.1, 0.72], [0.62, 0.1, 0.72], [0, -0.42, 0.78], [0, 0.36, 0.7]].forEach(([a, b, q]) => { g.beginPath(); g.arc(x + (a + ox) * k, y + (b + oy) * k, q * k * (c === "#a9b0c6" ? 1 : 0.86), 0, 7); g.fill(); }); });
    }
    g.restore();
  }
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.NoColorSpace; tex.anisotropy = 4;
  const plants = [];
  for (let i = 0; i < rows; i++) for (const side of [-1, 1]) {
    const x = x0 + i * row;
    for (let z = from - r(), far = 0; z > to; z -= (0.42 + r() * 0.26) * (1 + 2.6 * far)) {      // farther away one plant stands for a few
      far = smooth(20, 150, Math.hypot(x, z));
      plants.push([side * (x + (r() - 0.5) * 0.16), z, (0.66 + r() * 0.26) * (1 + 0.2 * far), Math.floor(r() * V), 0.78 + r() * 0.24]);
    }
  }
  plants.sort((a, b) => a[1] - b[1]);
  const pos = new Float32Array(plants.length * 3), inf = new Float32Array(plants.length * 3);
  plants.forEach(([x, z, h, v, b], i) => { pos.set([x, h * 0.47, z], i * 3); inf.set([h, v, b], i * 3); });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("aInfo", new THREE.BufferAttribute(inf, 3));
  const mat = new THREE.ShaderMaterial({
    transparent: true, premultipliedAlpha: true, depthWrite: false, fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uMap: { value: null }, uH: { value: 1 }, uEnd: { value: new THREE.Vector2(to + 90, to) } }]),
    vertexShader: /* glsl */`
      attribute vec3 aInfo; uniform float uH; uniform vec2 uEnd; varying vec3 vInfo;
      #include <fog_pars_vertex>
      void main() {
        vec4 mvPosition = modelViewMatrix * vec4( position, 1.0 );
        gl_Position = projectionMatrix * mvPosition;
        gl_PointSize = aInfo.x * projectionMatrix[ 1 ][ 1 ] * uH * 0.5 / max( - mvPosition.z, 0.1 );
        vInfo = vec3( aInfo.y, aInfo.z, smoothstep( uEnd.y, uEnd.x, position.z ) );
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D uMap; varying vec3 vInfo;
      #include <fog_pars_fragment>
      void main() {
        vec4 t = texture2D( uMap, vec2( ( floor( vInfo.x + 0.5 ) + clamp( gl_PointCoord.x, 0.02, 0.98 ) ) / ${V.toFixed(1)}, 1.0 - gl_PointCoord.y ) );
        vec3 c = t.a > 0.0 ? t.rgb / max( t.a, 1e-3 ) : vec3( 0.0 );
        c *= vInfo.y * vec3( 0.74, 0.78, 0.88 ) * mix( 1.0, 0.62, smoothstep( 12.0, 52.0, vFogDepth ) );      /* quiet in the distance: the lanes lead */
        float f = qnFog( vFogDepth, fogNear, fogFar ), a = t.a * vInfo.z;
        gl_FragColor = vec4( mix( c, qnHorizon( normalize( vQnDir ) ), f ) * a, a );
      }`
  });
  tex.premultiplyAlpha = true; mat.uniforms.uMap.value = tex;
  const points = new THREE.Points(geo, mat); points.frustumCulled = false; points.renderOrder = -90; points.name = "cotton";
  const fit = () => { mat.uniforms.uH.value = stage.size.h * stage.size.dpr; };
  fit(); stage.onResize(fit);
  return { points, setHeight(px) { mat.uniforms.uH.value = px; }, fit };
}

export async function mount({ el, QN, mode }) {
  const cfg = window.QN3D || {};
  const hooks = (window.__qnStage = window.__qnStage || {});
  let dead = false, built = false;
  const stage = createStage(el, { mode, manualClock: !!cfg.manualClock, name: "hero", onGiveUp: (e) => { destroy(); QN.fail("hero", e); } });
  const { scene, camera } = stage;

  /* state: S is what the page says, the rest is what is on screen right now */
  let S = QN.state();
  let view = "rest";
  let carM = 0;             // where the Cobalt stands, in months of slabs
  let litU = 0, litM = 0;   // lit slabs in each lane
  let film = 1;             // the intro: 0 = beauty shot, 1 = rest view
  let visit = null, visitK = 0;   // the car being looked at closely, and how far the camera is on its way there
  let lastZ = null, labelItems = [], cobHalf = 2.24, sagaHalf = 2.17;
  const cap = S.cap || 120;
  const targetM = (s) => (s.bad ? 0 : s.over ? HAZE_M : s.months);
  const laneEnd = (m) => -(Z0 + m * PITCH);
  const carZ = (m) => laneEnd(m) - CAR_GAP - cobHalf;
  const sagaZ = () => laneEnd(S.monthsMY) - CAR_GAP - sagaHalf;

  /* test hooks (contract section 6); they exist from the start, the scene fills them in */
  const hook = hooks.hero = {
    ready: stage.ready,
    info: stage.info,
    state: () => ({ view, visit, months: S.months, monthsMY: S.monthsMY, carZ: built ? cobalt.group.position.z : carZ(targetM(S)), over: S.over, bad: S.bad, moving: stage.moving(), lit: litU, litMY: litM, lang: S.lang }),
    manual: (on) => stage.manual(on),
    tick: (ms) => stage.tick(ms)
  };

  let makeCobalt, makeSaga;
  try { [makeCobalt, makeSaga] = await Promise.all([loadCar("cobalt"), loadCar("saga")]); }
  catch (e) { stage.destroy(); if (hooks.hero === hook) delete hooks.hero; throw e; }
  if (dead) return { destroy };

  /* ── scene ── */
  const world = createDuskWorld(stage, { fogNear: 18, fogFar: 400, road: { start: { z: 0, w: 0.30, half: 4.3 }, dash: { len: 3, gap: 4.5, w: 0.12, x: 0, to: -1.4 } } });
  const cobalt = makeCobalt({ beam: false }), saga = makeSaga({ beam: false });
  [cobalt, saga].forEach((c) => { headBeam(c); c.group.children.forEach((o) => { if (o.isSprite && o.position.z < 0) o.visible = false; }); });      // seen from the front only: the glare of the tail lamps would show through the glass
  farBand(scene);
  const cotton = cottonField(stage);
  scene.add(cobalt.group, saga.group, markerPosts(), cotton.points); cobHalf = cobalt.size.length / 2; sagaHalf = saga.size.length / 2;
  const laneOpts = { z0: -Z0, pitch: PITCH, gap: GAP, width: SLAB_W, max: cap, yearEvery: 12 };
  const uz = createSlabLane(Object.assign({ x: -LANE_X, color: token("--uz", "#4d97ee"), markLeft: LABEL.w + LABEL.gap + 0.12, markRight: 0.12 }, laneOpts));
  const my = createSlabLane(Object.assign({ x: LANE_X, color: token("--my", "#aab4c8"), markLeft: 0.12, markRight: LABEL.w + LABEL.gap + 0.12 }, laneOpts));
  scene.add(uz.mesh, my.mesh);
  const labels = createGroundLabels(stage, { max: 12 });
  scene.add(labels.mesh);

  function placeSaga() { saga.group.position.set(LANE_X, 0, sagaZ()); }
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

  /* ── the rest view ── */
  const safeEl = el.parentElement ? el.parentElement.querySelector(".safe") : null;
  const css = () => getComputedStyle(el);
  const num = (name, d) => { const v = parseFloat(css().getPropertyValue(name)); return isFinite(v) ? v : d; };
  const kindOf = () => (css().getPropertyValue("--poster").trim() === "l" ? "l" : "p");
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
    const tv = h / (2 * (sw / (2 * HALF)) * dolly);                                            // the start line fills the safe width from that distance
    const hy = 1 - 2 * (s.t + num("--horizon", 0.2) * sh) / h;                               // the horizon, in NDC
    const pitch = Math.atan(hy * tv);
    const vx = lerp(safe.x0, safe.x1, num("--vanish", 0.5));                                 // the road's vanishing point
    const yaw = Math.atan(vx * tv * aspect * Math.cos(pitch));
    const pts = [new THREE.Vector3(-HALF, 0, 0.42), new THREE.Vector3(HALF, 0, 0.42)];         // the start line with both lane feet
    boxPoints(pts, saga, saga.group.position.z);
    boxPoints(pts, cobalt, carZ(mm));
    return fitPose({ points: pts, yaw: yaw * 180 / Math.PI, pitch: pitch * 180 / Math.PI, fov: 2 * Math.atan(tv) * 180 / Math.PI, aspect, safe });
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
  const beautyPose = () => { const k = kindOf(); return crop(refPose(k, POSTER[k], -LANE_X, carZ(carM)), k); };
  /* can the camera see the Cobalt from there, or does the Saga stand in between? */
  function blocked(pose, z) {
    const box = new THREE.Box3(new THREE.Vector3(LANE_X - saga.size.width / 2 - 0.5, 0, saga.group.position.z - sagaHalf - 0.7), new THREE.Vector3(LANE_X + saga.size.width / 2 + 0.5, 1.9, saga.group.position.z + sagaHalf + 0.7));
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
    if (name === "saga") return crop(refPose(k, SAGA_SHOT[k], LANE_X, saga.group.position.z), k);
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
    const b = beautyPose(), zs = saga.group.position.z;
    return along([keyOf(0, b, b.aim), ...FILM[kindOf()].map((k) => keyAt(k, zs, frame(k.fov))), keyOf(1, rest, aimDepth(rest, zs - 6))], t, pose);
  }
  function visitWay(name, t, rest) {
    const to = visitPose(name), zs = saga.group.position.z, keys = [keyOf(0, rest, aimDepth(rest, zs - 6))];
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
    const z = carZ(carM);
    if (lastZ !== null && z !== lastZ) cobalt.roll(z - lastZ);
    lastZ = z;
    cobalt.group.position.set(-LANE_X, 0, z);
    uz.set({ count: litU, from: 0, to: litU, tail: smooth(cap + 1, cap + 16, carM) });
    my.set({ count: litM, from: 0, to: litM, tail: 0 });
    labelItems.forEach((it, i) => labels.setAlpha(i, clamp(((it.lit === "u" ? litU : litM) - (it.k * 12 - 1.2)) / 1.2) * 0.92));
    const rest = restPose(carM);
    applyPose(camera, film < 1 ? filmPose(film, rest) : visit && visitK > 0 ? visitWay(visit, visitK, rest) : rest);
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
    const litAt = t0 + T * 0.40, run = t0 + T * 0.97 - litAt;      // both lanes light up at the same pace: eight slabs are soon done, the others go on and on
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
  let skipped = 0;
  const skipIntro = () => { if (view === "intro") { skipped = performance.now(); toRest(); } };
  introKeys.forEach((t) => window.addEventListener(t, skipIntro, { passive: true, capture: true }));
  const onCalc = (e) => { S = e.detail || QN.state(); if (view === "intro") toRest(); else { leave(); drive(); } };
  const onLang = () => { S = QN.state(); buildLabels(); if (view === "intro") toRest(); else stage.invalidate(); };
  document.addEventListener("qn:calc", onCalc);
  document.addEventListener("qn:lang", onLang);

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
  stage.canvas.addEventListener("pointermove", onMove);
  stage.canvas.addEventListener("pointerleave", onOut);
  stage.canvas.addEventListener("click", onClick);
  window.addEventListener("keydown", onKey);
  window.addEventListener("scroll", leave, { passive: true });

  /* ── first frame: the beauty shot (equal to the poster), then the one orchestrated move ── */
  S = QN.state();
  placeSaga(); buildLabels();
  carM = targetM(S); built = true;
  const playIntro = !stage.still && !S.bad && !S.over && carZ(carM) < sagaZ() - 11;      // the film needs the Cobalt well behind the Saga (an income kept by the browser may not give that)
  if (playIntro) { view = "intro"; film = 0; litU = 0; litM = 0; }
  stage.drawNow();
  if (playIntro) intro();

  /* tool hooks: show("beauty" | "rest" | "cobalt" | "saga") cuts to a view; poster(kind) returns the beauty frame at poster size */
  hook.show = (v) => {
    stage.finishTweens(); visit = null; visitK = 0; view = "rest"; film = 1;
    if (v === "beauty") { view = "intro"; film = 0; litU = 0; litM = 0; }
    if (v === "cobalt" || v === "saga") { visit = v; visitK = 1; }
    carM = targetM(S); stage.tick(0);
  };
  hook.poster = (kind, type = "image/webp", quality = 0.84) => {
    const P = POSTER[kind], r = stage.renderer, keep = { view, film, litU, litM, visit, visitK };
    stage.finishTweens(); view = "intro"; film = 0; litU = 0; litM = 0; carM = targetM(S); sync();
    applyPose(camera, refPose(kind, P, -LANE_X, carZ(carM)));
    r.setPixelRatio(1); r.setSize(P.w, P.h, false); cotton.setHeight(P.h); r.render(scene, camera);
    const url = stage.canvas.toDataURL(type, quality);
    r.setPixelRatio(stage.size.dpr); r.setSize(stage.size.w, stage.size.h, false); cotton.fit();
    ({ view, film, litU, litM, visit, visitK } = keep); stage.tick(0);
    return url;
  };
  hook.dev = { stage, world, cobalt, saga, uz, my, labels, sync, THREE, FILM, POSTER, SAGA_SHOT };

  function destroy() {
    if (dead) return; dead = true;
    introKeys.forEach((t) => window.removeEventListener(t, skipIntro, { capture: true }));
    window.removeEventListener("keydown", onKey); window.removeEventListener("scroll", leave);
    document.removeEventListener("qn:calc", onCalc); document.removeEventListener("qn:lang", onLang);
    if (ro) ro.disconnect();
    if (built) world.dispose();
    stage.destroy();                 // the hooks stay: state() keeps answering from the page after a fallback
  }
  return { destroy };
}
