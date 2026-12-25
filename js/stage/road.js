/*
 * Qarorlar narxi · js/stage/road.js · the time road: "years on the road".
 * The road of the first screen as a ruler of years: one slab is one year, and every year is equally long in the picture.
 * Wide windows see it from its side, years run from left to right; phones see it from the air, all years in one still frame. For the chosen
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
  THREE, createStage, createDuskWorld, createSlabLane, createGroundLabels, createGroundDecal, glowTexture, fontsReady,
  lookPose, applyPose, ease, clamp, lerp, smooth, token
} from "./core.js";
import { loadCar } from "./cars.js";
import { loadLand, treeLine, fieldGround, groupsOf, hedgeOf, cotton, rng } from "./land.js";

/* Metres. x: + is the viewer's side of the road. z: the first year begins at 0, later years lie toward -Z (screen right). */
const PITCH = 0.70, GAP = 0.15;                    // one slab = one year (the module of the first screen)
const SLAB = { x: 1.32, w: 2.8 };                  // the lane of the years
const CAR_X = -2.35, STOP = 0.12;                  // the lane of the car, behind the years; its bumper stands this far before the line of a year
const SIGN = { y: 2.75, r: 0.66, post: 0.045 };    // stands on the far verge (POSTER.verge), at the end of a painted line: nothing of it can cover a year
const ROAD = { half: 5.75, edgeX: 5.35, edgeW: 0.16, shoulder: 6.7, dash: { len: 3, gap: 4.5, w: 0.13, x: -0.82 } };

/* The two cameras. Both stand still and see every year, and in both pictures the road is a ruler: every year is equally long on the screen (see rule in mount).
   Wide pictures: from the roadside, a little ahead of the car, so that one sees its face. Years run left to right.
   Phones: from the air and from the front. The years come down the picture from the upper left to the lower right, the car comes toward the reader. This camera stands
   300 m away and looks through a long lens, because the car has its real size: a camera that stands near sees it much larger at the last year than at the first
   (here: by a tenth), and the slabs of a ruler that is even in such a picture differ as much on the ground. The sky does not fit into that picture; its evening light
   lies over it in css/road.css.
   Frame in px, eye and look in metres relative to the middle of the years. slide: a shifted lens (to the left and down, parts of the half width and half height);
   the wide camera looks level, so posts and trees stand upright.
   fan: how far the lines across the road turn toward "straight up in the picture" (0: square to the road, 1: fully). A year is read from its slab straight up,
   so its slab, the stop of the car and its sign have to stand above one another; without this they drift apart to the left and right of the lens.
   sign, text: size of the signs and stencils; text = [width, height] as they appear, in metres at their distance; textX: their lane, on the near edge of
   the asphalt; level: the letters stand level in the picture. verge: the lane of the signs. arrow: where the first one
   ends (metres after the last year), its length and thickness along the road in half widths, metres from one to the next. near: the nearest thing this camera draws, in metres
   (a far camera needs it far out, or the paint flickers on the asphalt). first: metres between the stencil of the first year and the first slab. tight: the small picture of phones,
   where nothing may stand on the years and the name of the decision stands on the lower end. az: how far the evening glow reaches round the horizon (the smaller, the wider). */
export const POSTER = {
  l: { w: 1920, h: 1180, fov: 35.2, slide: [0.664, 0.311], eye: [30, 6.5, -13.9], look: [0.11, 6.5, -11.28], fan: 0.85, fog: [34, 330], sign: 1.05, at: 27, text: [1.62, 0.40], textX: 4.28, level: false, verge: -6.35, arrow: [2.15, 2.8, 1.5, 1.25], az: 0.6 },
  p: { w: 900, h: 1443, fov: 6.18, near: 150, eye: [92.66, 212.13, -193.76], look: [-0.33, 0, -3.1], fan: 0, fog: [286, 506], sign: 1.5, at: 300, text: [1.7, 0.62], textX: 4.12, first: 1.2, level: true, verge: -5.85, arrow: [1.5, 1.3, 0.7, 0.95], tight: true, az: 0.42 }
};

/* Seen from the side the glow at the far end of the road lies outside the frame. Here the same glow is wider, so that its
   shoulder reaches the right edge of the picture. Only this stage's own materials are changed. */
const glowAz = { value: 1 };                     // see POSTER.az; shared by every material that knows the sky
function widenGlow(material) {
  material.uniforms.uAz = glowAz;
  material.fragmentShader = material.fragmentShader.replace("float qnAz( vec3 d ) {", "uniform float uAz;\nfloat qnAz( vec3 d ) {").replace("0.0 : degrees( acos(", "0.0 : uAz * degrees( acos(").replace("az * az / 760.0", "az * az / 3900.0").replace("az * az / 3200.0", "az * az / 7600.0")
    .replace("boll * 0.55", "0.0");              // from the side the cotton bolls of the shared field turn into grey blocks
  material.needsUpdate = true;
}

/* The country beside the road (js/stage/land.js), seen across it: rows of cotton up to the hedge, behind it poplars, mulberry trees and two houses on
   an arc around the middle of the years, on both sides of the picture's middle, wide enough for both cameras. Two draw calls. */
const LAND = 124, ROW = 1.7;                  // metres: from the middle of the years to the trees, between two rows of cotton
const LAND_AIR = { near: 30, far: 120, most: 0.66, tall: 6.5, top: 0.40, mist: "#444870", glow: "#75638a", wide: 46 };
function countryside(stage, soil, midZ) {
  const arc = (k) => (t) => { const a = (3 + t / LAND * 57.3) * Math.PI / 180; return a > 3.08 ? null : { x: -LAND * k * Math.sin(a), z: midZ - LAND * k * Math.cos(a), tall: 9 }; };      // t: metres from the far end of the road
  const line = treeLine(soil, { seed: 11, eye: [28, midZ], air: LAND_AIR, order: 0.2, place(add, r) {
    groupsOf(add, r, { from: 0, to: 400, line: arc(1.16), gap: [3, 15], far: 0.45, houses: 0, poles: 0, size: [0.60, 0.92] });      // pale trees far behind
    hedgeOf(add, r, { from: 0, to: 400, line: arc(1.10), high: () => 4.6, far: 0.34 });
    groupsOf(add, r, { from: 6, to: 400, line: arc(1), gap: [6, 26], houses: 3, poles: 0.12 });
    hedgeOf(add, r, { from: 0, to: 400, line: arc(0.985), high: () => 2.7, behind: -4 });
  } });
  const r = rng(7), plants = [];
  for (let i = -70, z = i * ROW; z < LAND; i++, z += ROW) {                                                  // the rows run from the road to the trees, so they open like a fan
    const reach = Math.sqrt(Math.max(0, (LAND - 3.5) ** 2 - z * z));
    for (let x = 7.6 + r() * 0.4; x < reach; x += (0.64 + r() * 0.28) * (1 + (x - 8) * 0.026)) {
      const ripe = 0.20 + 0.40 * Math.sin(z * 0.15 + x * 0.5) * Math.sin(z * 0.043 + x * 0.21), k = r();      // some patches are open, some not yet
      plants.push([-x, midZ + z + (r() - 0.5) * 0.2, 0.74 + r() * 0.32 + (x - 8) * 0.0022, k < ripe * 0.4 ? 0 : k < ripe ? 2 : 1, (i % 2 ? 0.76 : 0.94) + r() * 0.18, 0]);
    }
  }
  plants.sort((a, b) => a[0] - b[0]);                                                                    // far plants first
  const field = cotton(soil, plants, { air: LAND_AIR, near: 0.76, far: 0.50, quiet: [34, 100], tint: "#dfe5f0", order: 0.4 });
  const ground = fieldGround([[-7.0, -LAND, midZ - LAND, midZ + LAND]], { air: LAND_AIR, row: ROW, turn: midZ, round: [0, midZ, LAND], from: [0, 1], edge: 1.2, order: 0.1 });
  stage.scene.add(ground, line.mesh, field.points);
  field.points.onBeforeRender = (rn) => field.setHeight(rn.domElement.height);      // the poster is drawn in its own size
}

export async function mount({ el, QN, mode, first = true }) {
  const cfg = window.QN3D || {};
  const hooks = (window.__qnStage = window.__qnStage || {});
  let dead = false, built = false;
  const stage = createStage(el, { mode, manualClock: !!cfg.manualClock, name: "road", onGiveUp: (e) => { destroy(); QN.fail("road", e); } });
  const { scene, camera } = stage, NEAR = camera.near;

  /* what the page says, and what is on screen right now */
  let rows = QN.delay(), tl = QN.tl;
  const longest = () => rows.filter((r) => !r.open && !r.noAct).reduce((a, b) => (b.end - b.E > a.end - a.E ? b : a));
  let sel = longest().id;
  const row = () => rows.find((r) => r.id === sel) || rows[0];
  let waiting = first && !stage.still;        // before the first drive the car stands at the start of the stretch
  let carYear = waiting ? row().E : row().end; // the year at the car's nose: slabs behind it are lit
  let back = null;                            // while the car runs back to the start of the next stretch: the year at its nose (nothing is lit then)
  /* The road is a ruler, so the years are even in the picture, not on the ground: a camera that does not look square at the road sees a near metre longer than a far one.
     The lane keeps its two ends. Between them a year lies s / (r + k * s) metres from the first one, s being its place on an even scale; r: how much nearer to the
     camera the last year is than the first (spread sets both for the camera in use). The slabs follow the same scale (seat). */
  const rule = { r: 1, k: 0 };
  const n = (y) => y - tl.from, total = tl.to - tl.from, LEN = total * PITCH, midZ = -LEN / 2, zOf = (y) => { const s = n(y) * PITCH; return -s / (rule.r + rule.k * s); };
  /* The line of a year crosses the road from its slab to the far verge. All these lines run toward one point behind the viewer (fan.z, 1 / fan.a metres
     before the slabs), as on a road that bends gently round him: at(y, x) is where the line of year y passes the lane x. See POSTER.fan. */
  const fan = { a: 0, z: 0 }, at = (y, x) => { const z = zOf(y); return z + (fan.z - z) * fan.a * (x - SLAB.x); };
  const seat = (lane, y) => {                 // puts a lane of slabs so that its first joint is the line of year y and all joints follow the lines (a projective matrix: the slabs stay whole in the shader), on the scale of the ruler
    const { a, z } = fan, h = lane.opts.y, m = lane.mesh, q = 1 + rule.k * zOf(y);
    lane.bend(rule.r / (q * q), -rule.k / q);
    m.matrixAutoUpdate = false; m.matrix.set(1 + a * SLAB.x, 0, 0, SLAB.x, a * h, 1, 0, h, a * z, 0, 1, zOf(y), a, 0, 0, 1); m.matrixWorldNeedsUpdate = true;
  };

  const hook = hooks.road = {
    ready: stage.ready, info: stage.info,
    state: () => { const r = row(); return { id: r.id, E: r.E, end: r.end, R: r.R, open: r.open, noAct: r.noAct, lit: [r.E, clamp(carYear, r.E, r.end)], carYear: back == null ? carYear : back, moving: stage.moving(), lang: QN.state().lang }; },
    manual: (on) => stage.manual(on), tick: (ms) => stage.tick(ms)
  };

  let make;
  try { make = await loadCar("cobalt"); } catch (e) { stage.destroy(); if (hooks.road === hook) delete hooks.road; throw e; }
  if (dead) return { destroy };
  const soil = await loadLand(stage); if (dead) return { destroy };

  /* ── scene ── */
  let kind = "l";                             // which of the two cameras; set from the style sheet
  const UZ = token("--uz", "#4d97ee"), WHITE = token("--belgi", "#f4f5f3"), YELLOW = token("--chiziq", "#f4c20d"), INK = token("--asfalt", "#12151d");
  const world = createDuskWorld(stage, { fogNear: 34, fogFar: 330, road: ROAD });
  [world.dome, world.ground].forEach((m) => widenGlow(m.material));
  world.ground.material.fragmentShader = world.ground.material.fragmentShader.replace("gl_FragColor = vec4( col, 1.0 );",     // the land ends behind the line of trees: from there on the glow of the sky
    `if ( length( vW.xz - vec2( 0.0, ${midZ.toFixed(2)} ) ) > ${LAND.toFixed(1)} ) discard; gl_FragColor = vec4( col, 1.0 );`);

  countryside(stage, soil, midZ);
  const car = make(); car.group.rotation.y = Math.PI; scene.add(car.group);
  const half = car.size.length / 2;
  car.group.children.forEach((m) => { if (m.renderOrder === 4) m.material.color.set("#ffbb6e"); });      // on dark asphalt the shared light pool looks grey: warmer here

  const lane = (o) => { const s = createSlabLane(Object.assign({ x: SLAB.x, z0: 0, pitch: PITCH, gap: GAP, width: SLAB.w, max: total, color: UZ }, o)); widenGlow(s.mesh.material); scene.add(s.mesh); return s; };
  const years = lane({ offColor: "#46527f", off: 0.62 });                           // every year of the timeline; lit ones glow
  const ahead = lane({ offColor: UZ, off: 0.30, y: 0.009 });                        // the years the car has yet to pass
  const holes = lane({ offColor: "#10141f", off: 0.94, y: 0.010, width: SLAB.w - 0.34, gap: GAP + 0.30 });   // no formal act: outlines only
  const past = lane({ offColor: UZ, off: 1, y: 0.0095 });                           // the light of the choice before, going out
  ahead.mesh.renderOrder = 1.1; past.mesh.renderOrder = 1.15; holes.mesh.renderOrder = 1.2; past.mesh.visible = false;

  /* flat road paint: one mesh. quads: [x0, x1, z0, z1, colour, strength, strength at z1] or [[x, z] × 4, colour, strength, strength of the last two corners] */
  function paintMesh(order, y, light = false) {
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, blending: light ? THREE.AdditiveBlending : THREE.NormalBlending }));
    if (light) mesh.material.defines = { QN_FOG_FADE: "" };
    mesh.renderOrder = order; mesh.frustumCulled = false; scene.add(mesh);
    const c = new THREE.Color();
    return { mesh, set(quads) {
      const pos = [], col = [], idx = [];
      quads.forEach((q, i) => {
        const pts = Array.isArray(q[0]) ? q.slice(0, 4) : [[q[0], q[2]], [q[1], q[2]], [q[0], q[3]], [q[1], q[3]]];
        c.set(q[4]);
        pts.forEach((p, j) => { pos.push(p[0], y, p[1]); col.push(c.r, c.g, c.b, j < 2 || q[6] == null ? q[5] : q[6]); });
        idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3);
      });
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 4)); g.setIndex(idx);
      mesh.geometry.dispose(); mesh.geometry = g;
    } };
  }
  const marks = paintMesh(1.6, 0.013), arrows = paintMesh(1.4, 0.012), crossing = paintMesh(1.5, 0.012);
  /* light on the slabs: every slab flares up as the bumper leaves it and calms down behind the car; ahead of the car lies the light of its lamps */
  const flare = paintMesh(1.3, 0.0105, true), litAt = new Array(total).fill(-1e9), FLARE = 230;
  let clock = 0;
  const lamp = (() => {                       // a warm patch that moves with the bumper: it reaches the slabs two metres ahead and is gone after eleven
    const NX = 7, ND = 16, pos = [], col = [], idx = [], c = new THREE.Color("#ffc27a"), x0 = SLAB.x - SLAB.w / 2 - 0.05;
    for (let i = 0; i <= ND; i++) for (let j = 0; j <= NX; j++) {
      const d = 0.5 + i / ND * 10.5, x = x0 + j / NX * SLAB.w, wide = 0.7 + 0.36 * d, off = x - CAR_X - 0.6;
      pos.push(x, 0.011, -d); col.push(c.r, c.g, c.b, 0.62 * Math.exp(-off * off / (2 * wide * wide)) * smooth(0.3, 3, d) * Math.exp(-d / 6.5) * (1 - smooth(7, 11, d)));
      if (i < ND && j < NX) { const a = i * (NX + 1) + j, b = a + NX + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 4)); g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    m.material.defines = { QN_FOG_FADE: "" }; m.renderOrder = 1.35; scene.add(m); return m;
  })();
  function buildLight() {
    const q = []; for (let i = 0; i < total; i++) { const a = tl.from + i + GAP / 2 / PITCH, b = tl.from + i + 1 - GAP / 2 / PITCH, x0 = SLAB.x - SLAB.w / 2, x1 = SLAB.x + SLAB.w / 2; q.push([[x0, at(a, x0)], [x1, at(a, x1)], [x0, at(b, x0)], [x1, at(b, x1)], "#c98d40", 0, 0]); }      // added to the blue of the slab this gives a pale, almost white blue
    flare.set(q); flare.mesh.visible = false;
  }
  function shineOn(moved) {                   // moved: the lit end before this frame (null: nothing drove)
    const r = row(), end = clamp(carYear, r.E, r.end), c = flare.mesh.geometry.attributes.color; let any = false;
    for (let i = 0; i < total; i++) {
      const y = tl.from + i + 1; if (moved != null && y > moved + 1e-6 && y <= end + 1e-6 && y > r.E) litAt[i] = clock;
      const t = clock - litAt[i], k = r.noAct || t < 0 || t > FLARE * 6 ? 0 : 0.62 * Math.exp(-t / FLARE);
      if (k > 0.004) any = true; for (let j = 0; j < 4; j++) c.setW(i * 4 + j, k > 0.004 ? k : 0);
    }
    c.needsUpdate = true; flare.mesh.visible = any; return any;
  }

  /* stencils: decades and the last year in worn white. The marked year has its own words on the yellow line (see hang) */
  const decades = createGroundLabels(stage, { max: 6, color: "#c9cfdd" });
  scene.add(decades.mesh);
  /* Letters on a road are drawn for the place they are read from: here every stencil leans so that it stands upright in the picture. */
  function eyeAt(x, z, pose = refPose(kind)) {                      // how the picture sees the ground point (x, z)
    const ax = (a, b, c) => new THREE.Vector3(a, b, c).applyQuaternion(pose.q), F = ax(0, 0, -1), R = ax(1, 0, 0), U = ax(0, 1, 0), d = new THREE.Vector3(x, 0, z).sub(pose.p);
    const depth = d.dot(F), s = d.dot(R) / depth, t = d.dot(U) / depth;
    return { up: (s * F.x - R.x) / (R.z - s * F.z), level: (t * F.x - U.x) / (U.z - t * F.z),          // dz per dx of the ground directions that look vertical and horizontal
      span: (v) => Math.hypot(v[0] * (R.x - s * F.x) + v[1] * (R.z - s * F.z), v[0] * (U.x - t * F.x) + v[1] * (U.z - t * F.z)) };   // apparent length of a ground step
  }
  function through(pose) {                    // from the ground into the picture and back; [right, up] at unit distance, as in pose.f
    const ax = (a, b, c) => new THREE.Vector3(a, b, c).applyQuaternion(pose.q), F = ax(0, 0, -1), R = ax(1, 0, 0), U = ax(0, 1, 0), p = pose.p;
    return { see: (x, z) => { const d = new THREE.Vector3(x, 0, z).sub(p), k = d.dot(F); return [d.dot(R) / k, d.dot(U) / k]; },
      lay: (s, t) => { const d = F.clone().addScaledVector(R, s).addScaledVector(U, t), k = -p.y / d.y; return [p.x + d.x * k, p.z + d.z * k]; } };
  }
  function standUp(labels, ys) {              // four corners per stencil: upright, and as large as POSTER.text says
    const p = labels.mesh.geometry.attributes.position, { text: [tw, th] } = POSTER[kind], pose = refPose(kind);
    ys.forEach((y, i) => {
      const [LABEL_X, z] = spot(y), e = eyeAt(LABEL_X, z, pose);
      let b = POSTER[kind].level ? [1, e.level] : [0, -1], u = [-1, -e.up];
      const right = e.level && b[1] > 0 ? -1 : 1, kb = right * tw / 2 / e.span(b), ku = th / 2 / e.span(u);
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([i1, i2], j) => p.setXYZ(i * 4 + j, LABEL_X + b[0] * kb * i1 + u[0] * ku * i2, 0.012, z + b[1] * kb * i1 + u[1] * ku * i2));
    });
    p.needsUpdate = true;
  }
  /* Where the stencil of a year stands: beside its slab, on the near edge of the asphalt. On phones the first year is painted before the first slab instead, like the 0 of a ruler:
     beside it, the word would push the whole road away from the left edge of the small picture. */
  const spot = (y) => { const P = POSTER[kind]; return P.first && y === tl.from ? [SLAB.x, zOf(y) + P.first] : [P.textX, at(y, P.textX)]; };
  let decadeYears = [], shownYears = [];
  function buildLabels() {
    const list = decadeYears = []; for (let y = Math.ceil(tl.from / 10) * 10; y <= tl.to; y += 10) list.push(y);
    if (tl.to - list[list.length - 1] >= 4) list.push(tl.to);
    decades.set(list.map((y) => ({ text: String(y), x: 0, z: 0, w: 1, l: 1 }))); standUp(decades, list);
    list.forEach((_, i) => decades.setAlpha(i, 0.78));
    const P = POSTER[kind], s0 = SLAB.x + SLAB.w / 2, q = list.filter((y) => !(P.first && y === tl.from)).map((y) => (P.tight ? stroke(y, s0 + 0.12, s0 + 0.55, 0.05, "#c9cfdd", 0.7) : stroke(y, s0 + 0.08, s0 + 0.68, 0.026, "#c9cfdd", 0.7)));      // a short mark leads from the slab to its stencil
    q.push(stroke(tl.guide, guideEnd(), -ROAD.edgeX + 0.25, 0.055, YELLOW, 0.95));
    marks.set(q);
  }
  const stroke = (y, x0, x1, half, css, k0, k1 = k0) => [[x0, at(y, x0) + half], [x0, at(y, x0) - half], [x1, at(y, x1) + half], [x1, at(y, x1) - half], css, k0, k1];      // paint along the line of year y
  const guideEnd = () => (POSTER[kind].tight ? SLAB.x + SLAB.w / 2 + 0.55 : ROAD.edgeX - 0.2);            // where the yellow line ends on the reader's side: there its words hang

  /* ── signs ── */
  const SIGN_FONT = "800 100px 'Sofia Sans Extra Condensed', 'Arial Narrow', sans-serif";
  const shade = glowTexture([[0, "rgba(0,0,0,0.9)"], [0.35, "rgba(0,0,0,0.45)"], [1, "rgba(0,0,0,0)"]], 64);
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
    const foot = createGroundDecal(shade, 1.1, 0.8, { opacity: 0.8, order: 2 });
    group.add(plate, post); scene.add(group, foot);
    let shown = null;
    function paint(text, hollow) {
      const ink = hollow ? WHITE : INK, bg = hollow ? INK : WHITE;
      g.fillStyle = bg; g.fillRect(0, 0, 256, 256);
      g.strokeStyle = ink; g.lineWidth = hollow ? 12 : 6; g.beginPath();
      if (round) g.arc(128, 128, 112, 0, 7); else if (g.roundRect) g.roundRect(14, 14, 228, 228, 10); else g.rect(14, 14, 228, 228);
      g.stroke();
      g.fillStyle = ink; g.font = SIGN_FONT; g.textAlign = "center"; g.textBaseline = "alphabetic";
      const t = g.measureText(text), fit = 186 / t.width; g.save(); g.translate(128, 128); g.scale(fit, fit); g.fillText(text, 0, 37); g.restore();
      tex.needsUpdate = true;
    }
    return { group, plate, foot, face(pose) {                                // post and board stand parallel to the picture: upright, round and square wherever the sign is; the board has the same size everywhere
      const P = POSTER[kind], depth = group.position.clone().sub(pose.p).dot(new THREE.Vector3(0, 0, -1).applyQuaternion(pose.q)), k = P.sign * Math.max(depth, 1) / P.at, r = SIGN.r * k;
      group.quaternion.copy(pose.q); plate.scale.setScalar(k); group.userData.r = r;
      post.scale.y = 1 - r / SIGN.y;                                          // it ends where the board begins: behind the board it would show as a hairline through the year
    }, turn(k) { plate.rotation.y = (1 - k) * 1.45; }, light(k) { m.material.color.setScalar(k); }, set(year, hollow = false) {
      const x = POSTER[kind].verge; group.position.set(x, 0, at(year, x)); foot.position.set(x, 0.014, at(year, x)); this.face(refPose(kind));
      const key = year + "|" + hollow; if (key === shown) return; shown = key; paint(String(year), hollow);
      fontsReady([SIGN_FONT]).then(() => { if (!dead && key === shown) { paint(String(year), hollow); stage.invalidate(); } });
    } };
  }
  const signE = makeSign(true), signR = makeSign(false);

  /* ── the chosen decision ── */
  let chevrons = [];                          // the arms of the arrows on the ground, for the tool hook
  let settled = false;                        // are the signs, stencils and words arranged for this choice, language and size?
  function dress() {
    const r = row();
    seat(years, tl.from); seat(ahead, r.E); seat(holes, r.E);
    ahead.set({ count: r.end - r.E, from: 0, to: 0, tail: 0 });
    holes.set({ count: r.noAct ? r.end - r.E : 0, from: 0, to: 0, tail: 0 });
    signE.set(r.E); signR.group.visible = signR.foot.visible = !r.open; if (!r.open) signR.set(r.end, r.noAct);
    arrows.mesh.visible = r.open; settled = false;
  }
  function buildArrows() {          // the light goes on: a ribbon without year joints that fades into the haze, with chevrons in it
    const q = [], h = SLAB.w / 2, y0 = tl.to + GAP / 2 / PITCH, len = 6, parts = 16, fade = (t) => 0.62 * Math.pow(1 - t, 1.7), L = SLAB.x - h, R = SLAB.x + h;      // len: in years
    for (let i = 0; i < parts; i++) { const a = y0 + i / parts * len, b = y0 + (i + 1) / parts * len; q.push([[L, at(a, L)], [R, at(a, R)], [L, at(b, L)], [R, at(b, R)], UZ, fade(i / parts), fade((i + 1) / parts)]); }
    /* Seen at a slant, an arrow that is even on the road has one long thin arm and one short thick one. So each is drawn even in the picture at rest, its point along the road,
       as wide as the ribbon allows there, and then laid on the ground. */
    const { see, lay } = through(refPose(kind)), on = (y, x) => see(x, at(y, x));
    const [first, back, thick, apart] = POSTER[kind].arrow;
    chevrons = [1, 0.72, 0.42].flatMap((a, i) => {
      const y = y0 + (first + i * apart) / PITCH, tip = on(y, SLAB.x), next = on(y + 0.5, SLAB.x), l = Math.hypot(next[0] - tip[0], next[1] - tip[1]), d = [(next[0] - tip[0]) / l, (next[1] - tip[1]) / l];
      const half = 0.6 * Math.min(...[L, R].map((x) => { const e = on(y, x); return Math.abs((e[0] - tip[0]) * d[1] - (e[1] - tip[1]) * d[0]); })), step = (k, side) => lay(tip[0] - (d[0] * k - d[1] * side) * half, tip[1] - (d[1] * k + d[0] * side) * half);
      return [-1, 1].map((side) => [step(back + thick, side), step(back, side), step(thick, 0), step(0, 0), "#dfeaff", a, a]);
    });
    arrows.set([...q, ...chevrons]);
  }

  /* ── camera: the reference frame, cropped like CSS cover ── */
  const css = () => getComputedStyle(el), kindNow = () => (css().getPropertyValue("--poster").trim() === "p" ? "p" : "l");
  kind = kindNow();
  const refPose = (kind) => {                                 // slide: a shifted lens, see POSTER
    const P = POSTER[kind], v = (a) => new THREE.Vector3(a[0], a[1], midZ + a[2]), pose = lookPose(v(P.eye), v(P.look), P.fov, P.w / P.h);
    const [sx, sy] = P.slide || [0, 0], dx = sx * pose.f[1], dy = sy * pose.f[2]; pose.f[0] -= dx; pose.f[1] -= dx; pose.f[2] -= dy; pose.f[3] -= dy; return pose;
  };
  function spread() {                         // what the camera asks of the road: the scale of the years, and the point toward which their lines run
    const P = POSTER[kind], pose = refPose(kind), ax = (a, b, c) => new THREE.Vector3(a, b, c).applyQuaternion(pose.q), deep = (z) => new THREE.Vector3(SLAB.x, 0, z).sub(pose.p).dot(ax(0, 0, -1));
    rule.r = deep(-LEN) / deep(0); rule.k = (1 - rule.r) / LEN;      // a step on the screen is a step on the ground divided by its depth: with this the depth cancels out along the middle of the slabs
    fan.a = 0; if (!P.fan) return;
    const up = ax(0, 1, 0), g = up.multiplyScalar(-pose.p.y / up.y).add(pose.p);      // for fan = 1: where the eye's own vertical meets the ground; every line then stands upright in the picture
    fan.a = P.fan / (g.x - SLAB.x); fan.z = g.z;
  }
  function cropPose() {
    const { w, h } = stage.size, s = css(), P = POSTER[kind], pose = refPose(kind);
    /* the crop of the poster, as the browser computes it: "58%", or "calc(100% + 129px)" where so much of the picture lies below the stage, however low the window is */
    const sA = w / h, rA = P.w / P.h, fx = sA > rA ? 1 : sA / rA, fy = sA > rA ? rA / sA : 1;
    const part = (at, room, f, len) => { const [, k = 50] = /([\d.]+)%/.exec(at) || [], [, px = 0] = /([\d.]+)px/.exec(at) || []; return clamp(room * k / 100 - px * f / len, 0, room); };
    const ox = part(s.backgroundPositionX, 1 - fx, fx, w), oy = part(s.backgroundPositionY, 1 - fy, fy, h);
    const [l, r, t, b] = pose.f, nl = l + (r - l) * ox, nt = t - (t - b) * oy;
    pose.f = [nl, nl + (r - l) * fx, nt, nt - (t - b) * fy];
    return pose;
  }

  /* ── one place that puts everything where the state says ── */
  let lastZ = null, drawn = "", litTo = null;
  function sync() {
    if (stage.size.w < 2 || stage.size.h < 2) return;
    if (kindNow() !== kind) { kind = kindNow(); aim(); }
    const r = row(), z = at(back == null ? carYear : back, CAR_X) + STOP + half;
    if (lastZ !== null && z !== lastZ) car.roll(lastZ - z);
    lastZ = z;
    car.group.position.set(CAR_X, 0, z); lamp.position.z = z - half;
    years.set({ count: total, from: n(r.E), to: n(clamp(carYear, r.E, r.end)), tail: 0 });
    arrows.mesh.material.opacity = smooth(r.end - 1.5, r.end, carYear);
    const now = back == null ? carYear : r.E; shineOn(litTo != null && now > litTo && now - litTo < 6 ? litTo : null); litTo = now;      // a jump is not a drive: it leaves no light behind
    /* road signs are reflective: they shine when the headlights come near */
    const lampZ = z - half, near = (sign) => { const d = lampZ - sign.group.position.z; return smooth(15, 2.5, d) * smooth(-1.5, 0.2, d); };
    signE.light(0.92 + 0.08 * near(signE)); signR.light(0.92 + 0.08 * near(signR));
    if (built && (!settled || drawn !== stage.size.w + "x" + stage.size.h)) {
      if (drawn && drawn.split("x")[0] !== String(stage.size.w)) steady();
      drawn = stage.size.w + "x" + stage.size.h; applyPose(camera, cropPose()); arrange();      // signs and words are arranged for the picture at rest
    }
  }
  const ground = () => { const v = css().getPropertyValue("--tag-1"); return stage.size.h - (parseFloat(v) || 0) * (/rem/.test(v) ? parseFloat(getComputedStyle(document.documentElement).fontSize) : 1); };      // below this line the picture fades into the caption
  stage.onUpdate((dt) => { clock += dt; sync(); });
  stage.onResize(() => { if (built) sync(); });      // the words are part of the page: they move at once, also while the picture is out of sight

  /* ── moves ── */
  function drive(turn = true, from0 = null) {
    const r = row(), from = r.E, to = r.end, dur = clamp(900 + (to - from) * 62, 1200, 2400);
    carYear = from; lastZ = null; litTo = null; back = null;
    /* Before the new drive the car goes back to the first year of the stretch: quickly, in reverse. */
    const way = from0 == null ? 0 : Math.abs(from0 - from), rew = way < 0.01 ? 0 : clamp(160 + way * 12, 220, 400), all = rew + dur;
    if (rew && !stage.still) back = from0;
    if (turn) {                               // the first sign turns its new face to the reader at once, the last one when the car arrives
      signE.turn(0); signR.turn(0);
      stage.tween({ key: "face", dur: 420, ease: ease.out, update: signE.turn });
      stage.tween({ key: "arrive", delay: rew + dur * 0.84, dur: 440, ease: ease.outBack, update: signR.turn });
    }
    stage.tween({ key: "drive", dur: all, ease: ease.linear, update: (e, k) => {
      const t = k * all;
      if (t < rew) { back = lerp(from0, from, ease.inOutSine(t / rew)); say(0); return; }
      const j = Math.min(1, (t - rew) / dur), q = ease.inOutSine(j);
      back = null;
      carYear = lerp(from, to, q); say(j);
    } });
    stage.tween({ key: "glow", dur: all + FLARE * 6, ease: ease.linear });      // nothing moves any more, the last slabs are still calming down
  }
  /* each word comes with its mark: the first as the car leaves it, the last as it arrives */
  function say(k) { wordE.style.opacity = String(smooth(0.05, 0.3, k)); wordR.style.opacity = String(smooth(0.9, 1, k)); }

  /* ── words beside the signs: they say in letters what the round and the square mark mean ── */
  const road = el.closest(".road") || el.parentElement, ui = road.querySelector(".road-ui");
  const make$ = (tag, cls, parent) => { const e = document.createElement(tag); if (cls) e.className = cls; if (parent) parent.append(e); return e; };
  const words = make$("div", "tr-words"); words.setAttribute("aria-hidden", "true"); el.after(words);
  const wordE = make$("span", "tr-w", words), wordR = make$("span", "tr-w", words), wordG = make$("span", "tr-w tr-g", words);
  const v = new THREE.Vector3();
  const px = (x, y, z) => { v.set(x, y, z).project(camera); return [(v.x + 1) / 2 * stage.size.w, (1 - v.y) / 2 * stage.size.h]; };
  const boxOf = (pts) => ({ x0: Math.min(...pts.map((p) => p[0])), x1: Math.max(...pts.map((p) => p[0])), y0: Math.min(...pts.map((p) => p[1])), y1: Math.max(...pts.map((p) => p[1])) });
  const hit = (a, b) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));
  const area = (a) => (a.x1 - a.x0) * (a.y1 - a.y0);
  const side = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  function hull(pts) {                        // the outline round a few points
    const q = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), half = (list) => { const o = []; list.forEach((p) => { while (o.length > 1 && side(o[o.length - 2], o[o.length - 1], p) <= 0) o.pop(); o.push(p); }); o.pop(); return o; };
    return [...half(q), ...half(q.reverse())];
  }
  function discBox(sign) {
    const g = sign.group; g.updateMatrixWorld(); sign.plate.getWorldPosition(v); const m = v.clone(), c = px(m.x, m.y, m.z), d = -m.applyMatrix4(camera.matrixWorldInverse).z;
    const r = g.userData.r / d * camera.projectionMatrix.elements[5] * stage.size.h / 2; return { x0: c[0] - r, x1: c[0] + r, y0: c[1] - r, y1: c[1] + r };
  }
  /* px between a box and an outline in the picture, measured along the sides of both; below 0: how deep the box lies in it */
  function gap(t, poly) {
    const c = [[t.x0, t.y0], [t.x1, t.y0], [t.x1, t.y1], [t.x0, t.y1]]; let best = -1e9;
    const along = (x, y) => { const a = c.map((p) => p[0] * x + p[1] * y), b = poly.map((p) => p[0] * x + p[1] * y); best = Math.max(best, Math.min(...a) - Math.max(...b), Math.min(...b) - Math.max(...a)); };
    along(1, 0); along(0, 1);
    poly.forEach((p, i) => { const q = poly[(i + 1) % poly.length], x = q[0] - p[0], y = q[1] - p[1], l = Math.hypot(x, y); if (l > 0.01) along(y / l, -x / l); });
    return best;
  }
  const outline = (t) => [[t.x0, t.y0], [t.x1, t.y0], [t.x1, t.y1], [t.x0, t.y1]], onRoad = (y, x) => px(x, 0, at(y, x));      // onRoad: where the line of year y passes the lane x, in the picture
  /* What the picture shows, as outlines in px: nothing may stand on it. to: the last year of the strip (when the road goes on: the arrows too) */
  function shapes() {
    const r = row(), near = SLAB.x + SLAB.w / 2, far = SLAB.x - SLAB.w / 2, slabs = (a, b) => [onRoad(a, far), onRoad(b, far), onRoad(b, near), onRoad(a, near)], signs = r.open ? [signE] : [signE, signR], discs = signs.map(discBox);
    return { slabs, strip: slabs(tl.from, tl.to + (r.open ? 5 : 0)), yellow: [onRoad(tl.guide, guideEnd()), onRoad(tl.guide, -ROAD.edgeX + 0.25)], discs, posts: signs.map((q, i) => [[(discs[i].x0 + discs[i].x1) / 2, discs[i].y1], px(q.group.position.x, 0, q.group.position.z)]),
      years: decadeYears.map((_, i) => { const p = decades.mesh.geometry.attributes.position; return boxOf([0, 1, 2, 3].map((j) => px(p.getX(i * 4 + j), 0, p.getZ(i * 4 + j)))); }) };
  }
  /* Draws the lines that lead to the signs, finds each word a free spot beside its mark, and leaves out painted years that something covers.
     Works on what the picture shows, so it holds for every decision, language and screen size. */
  function arrange() {
    settled = true;
    const r = row(), { w, h } = stage.size, b = car.size.width / 2, L = car.size.length, zn = at(r.end, CAR_X) + STOP, tight = !!POSTER[kind].tight, corners = [];
    /* from the slab of a year across the road, past the bumper of the car, to the far verge and the sign; broken where no formal act was found */
    const x0 = SLAB.x - SLAB.w / 2 - 0.12, x1 = POSTER[kind].verge + 0.12, lines = [stroke(r.E, x0, x1, 0.05, WHITE, 0.9)];
    if (!r.open) { if (!r.noAct) lines.push(stroke(r.end, x0, x1, 0.05, WHITE, 0.9)); else for (let x = x0; x > x1 + 0.3; x -= 1) lines.push(stroke(r.end, x, Math.max(x1, x - 0.6), 0.05, WHITE, 0.9)); }
    crossing.set(lines);

    for (const x of [CAR_X - b, CAR_X + b]) for (const y of [0, car.size.height]) for (const z of [zn, zn + L]) corners.push(px(x, y, z));
    const carBox = boxOf(corners), { strip, yellow, discs, posts, years } = shapes(), [g0, g1] = yellow;
    shownYears = decadeYears.map((_, i) => discs.every((q) => hit(q, years[i]) < area(years[i]) * 0.04));
    const keep = [[strip, 5], [yellow, 3], [hull(corners), 6], ...discs.map((q) => [outline(q), 6]), ...posts.map((q) => [q, 4]), ...[r.E, ...(r.open ? [] : [r.end])].map((y) => [[onRoad(y, x0), onRoad(y, x1)], 2]),
      ...years.filter((_, i) => shownYears[i]).map((q) => [outline(q), 3])], M = 9,      // [outline, px to keep from it]
      floor = tight ? Math.min(h - 8, nameEl.getBoundingClientRect().top - words.getBoundingClientRect().top - 4) : h - 8;      // on phones the name of the decision stands on the lower end of the picture
    /* spots(bw, bh) → [[x, y], …], the best place first. What each place would cost: how far down the list it is, a second line, a push away from the edge, words of the yellow line away from it, and every px too close to an outline */
    const places = (node, spots) => {
      const text = document.createRange(), pad = 2 * parseFloat(getComputedStyle(node).paddingLeft); text.selectNodeContents(node);
      return (tight ? ["12rem", "8.6rem", "6.4rem"] : ["14rem", "6.4rem"]).flatMap((wide, narrow) => {                    // as one line if there is room, else in two lines; the box is as wide as the longer line
        node.style.maxWidth = wide; node.style.width = ""; const width = node.style.width = Math.ceil(text.getBoundingClientRect().width + pad + 0.5) + "px";
        const bw = node.offsetWidth, bh = node.offsetHeight;
        return spots(bw, bh).map(([sx, sy], i) => {
          const x = clamp(sx, 8, Math.max(8, w - bw - 8)), y = clamp(sy, 8, floor - bh), t = { x0: x, x1: x + bw, y0: y, y1: y + bh };
          return { node, wide, width, t, cost: i * 40 + narrow * (tight ? 15 : 60) + (Math.abs(x - sx) + Math.abs(y - sy)) * 6 + (tight ? Math.max(0, y + bh - ground() - 14) * 8 : 0) + (node === wordG ? Math.max(0, gap(t, yellow) - 8) * 6 : 0) + keep.reduce((q, [o, m]) => q + Math.max(0, (o === yellow && node === wordG && !tight ? -2 : m) - gap(t, o)) * 60, 0) };
        });
      });
    };
    const beside = (q, order) => (bw, bh) => { const cx = (q.x0 + q.x1) / 2, cy = (q.y0 + q.y1) / 2, S = { right: [q.x1 + M, cy - bh / 2], left: [q.x0 - M - bw, cy - bh / 2], above: [Math.min(cx - bw / 2, w - 8 - bw), q.y0 - M - bh], below: [Math.min(cx - bw / 2, w - 8 - bw), q.y1 + M], higher: [cx - bw / 2, Math.min(q.y0, carBox.y0) - M - bh] }; return order.map((k) => S[k]); };
    const on = (a, b, x) => lerp(a[1], b[1], (x - a[0]) / (b[0] - a[0])), steep = Math.hypot(1, (strip[2][1] - strip[3][1]) / (strip[2][0] - strip[3][0]));
    const under = (x) => on(strip[3], strip[2], x) + 6 * steep;      // the first free height below the strip for a box that ends at x, 6 px clear of its edge (phones: there the strip falls steeply to the right)
    const atE = places(wordE, beside(discs[0], n(r.E) > total * 0.6 && !tight ? ["left", "right", "above", "below"] : ["right", "left", "above", "below"]));
    const goesOn = px(SLAB.x - SLAB.w / 2, 0.5, at(tl.to + 3, SLAB.x - SLAB.w / 2));
    const atR = places(wordR, !r.open ? beside(discs[1], tight ? ["above", "left", "below"] : ["right", "above", "left", "below", "higher"]) : !tight ? beside(boxOf([goesOn]), ["above", "right", "higher", "left"])
      : (bw, bh) => { const q = years[decadeYears.indexOf(tl.to)]; return [...(q ? [[q.x0 - M - bw, (q.y0 + q.y1 - bh) / 2]] : []), ...[2.2, 3.2, 4.4].map((k) => { const x = onRoad(tl.to + k, SLAB.x + SLAB.w / 2)[0]; return [x - bw, under(x)]; })]; });      // phones: left of the last painted year, so that the line reads "not yet repealed · 2026"; else under the arrows
    /* the words of the yellow line hang on its near end like a flag; on phones on its far end, over the field, where the near one has no room */
    const atG = places(wordG, (bw, bh) => {
      if (!tight) return [[g0[0] - 1.5, g0[1]], [g0[0] - bw + 1.5, g0[1]]];
      return [...[-5, 8].map((o) => { const x = Math.max(8 + bw, g0[0] + o); return [x - bw, Math.max(o < 0 ? g0[1] - bh / 2 : g0[1] + 5, under(x))]; }),
        ...[4, 14, 24].map((o) => [g1[0] - o - bw, on(g0, g1, g1[0] - o) - 5 - bh]), [g1[0] + 5, Math.min(g1[1] - bh / 2, carBox.y0 - 7 - bh)]];
    });
    /* the three words that together stand best. The words of the two signs look alike: one under the other, with less than two lines of their own text between them, they read as one text,
       and the lower one is taken for the second sentence of the upper sign. Such a pair costs as much as a word that stands 7 px deep in the picture. */
    const close = (p, q) => Math.max(0, 4 - gap(p.t, outline(q.t))) * 60, lh = getComputedStyle(wordE), apart = 2 * (parseFloat(lh.lineHeight) || 1.2 * parseFloat(lh.fontSize)) || 36; let best = null;
    const asOne = (p, q) => (Math.min(p.t.x1, q.t.x1) - Math.max(p.t.x0, q.t.x0) > 8 && Math.max(q.t.y0 - p.t.y1, p.t.y0 - q.t.y1) < apart ? 420 : 0);
    atE.forEach((e) => atR.forEach((q) => { const two = e.cost + q.cost + close(e, q) + asOne(e, q); if (!best || two < best.cost) atG.forEach((g) => { const cost = two + g.cost + close(e, g) + close(q, g); if (!best || cost < best.cost) best = { cost, all: [e, q, g] }; }); }));
    best.all.forEach(({ node, wide, width, t }) => { node.style.maxWidth = wide; node.style.width = width; node.style.transform = `translate(${t.x0.toFixed(1)}px, ${t.y0.toFixed(1)}px)`; });
    decadeYears.forEach((_, i) => { if (best.all.some(({ t }) => hit(t, years[i]) > 0)) shownYears[i] = false; decades.setAlpha(i, shownYears[i] ? 0.78 : 0); });
  }

  /* ── the choice: caption and ten buttons ── */
  const cap = make$("div", "tr-cap"), live = make$("div", "tr-live", cap);
  live.setAttribute("aria-live", "off"); live.setAttribute("aria-atomic", "true");      // read out only after a choice, not when the page changes its language
  const nameEl = make$("p", "tr-name", live), plateEl = make$("p", "tr-n", live), more = make$("a", "tr-more", cap), pick = make$("div", "tr-pick");
  ui.prepend(cap, pick); pick.setAttribute("role", "group");
  const cardOf = (id) => document.querySelector(`#dc-list .dc[data-id="${id}"]`);
  more.addEventListener("click", (e) => {
    if (typeof QN.openRow === "function") { try { if (QN.openRow(sel) !== false) { e.preventDefault(); return; } } catch (err) { console.warn("road: openRow", err && err.message); } }      // the page opens the row of this decision in its table; without that the link leads to the card
    const card = cardOf(sel); if (!card) return;
    e.preventDefault();
    card.scrollIntoView({ behavior: stage.still ? "auto" : "smooth", block: "start" });
    const h = card.querySelector("h4"); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
  });
  const buttons = new Map();
  rows.forEach((r) => {
    const b = make$("button", "", pick); b.type = "button"; b.dataset.id = r.id;
    const img = make$("img", "", b); img.alt = ""; img.width = 480; img.height = 320; img.decoding = "async"; img.src = new URL(`../../img/qarorlar/${r.id}-480.webp`, import.meta.url).href;
    make$("span", "", b); b.addEventListener("click", () => choose(r.id)); buttons.set(r.id, b);
  });
  function fill(name, plate, r) {            // the label of the page, its number larger, as on a number plate
    name.textContent = r.name; plate.textContent = ""; plate.classList.toggle("soft", r.noAct);
    r.label.split(/(\d+)/).forEach((t) => { if (/^\d+$/.test(t)) make$("b", "", plate).textContent = t; else if (t) plate.append(t); });
  }
  function caption() {
    const r = row();
    fill(nameEl, plateEl, r);
    more.textContent = QN.t("dc_more"); more.href = "#dc-h-" + r.id;
    buttons.forEach((b, id) => b.setAttribute("aria-pressed", String(id === r.id)));
    const k = QN.t("tl");
    settled = false; wordG.textContent = k.guide; wordE.textContent = k.keyE; wordR.textContent = r.open ? k.keyOpen : r.noAct ? k.keyNoAct : k.keyR;
  }
  function steady() {                        // the caption is as tall as its longest text, so the buttons under it never move
    const box = cap.cloneNode(true), name = box.querySelector(".tr-name"), plate = box.querySelector(".tr-n");
    box.setAttribute("aria-hidden", "true"); box.firstChild.removeAttribute("aria-live"); box.style.cssText = `position:absolute;visibility:hidden;width:${cap.offsetWidth}px`; ui.append(box);
    let h = 0; rows.forEach((r) => { fill(name, plate, r); h = Math.max(h, box.offsetHeight); });
    box.remove(); cap.style.minHeight = h + "px";
  }
  function texts() {
    pick.setAttribute("aria-label", QN.t("road_pick"));
    rows.forEach((r) => { const b = buttons.get(r.id); if (b) b.lastChild.textContent = r.name; });
    caption(); steady();
  }
  function choose(id) {
    if (!rows.some((r) => r.id === id)) return;
    live.setAttribute("aria-live", "polite");
    const old = row(), lit = back == null ? clamp(carYear, old.E, old.end) - old.E : 0, nose = back == null ? carYear : back;
    if (lit > 0 && !stage.still) {
      seat(past, old.E); past.set({ count: lit, from: 0, to: 0, tail: 0 }); past.mesh.visible = !old.noAct;
      stage.tween({ key: "past", dur: 420, ease: ease.out, update: (k) => { past.mesh.material.uniforms.uOff.value.w = 1 - k; }, done: () => { past.mesh.visible = false; } });
    }
    sel = id; waiting = false; caption(); dress(); drive(true, nose);
    reveal(stage.still ? "auto" : "smooth");
  }
  function reveal(behavior) {                 // brings the pressed button into the middle of the row (phones)
    const box = pick.getBoundingClientRect(), a = buttons.get(sel).getBoundingClientRect();
    if (a.left < box.left + 16 || a.right > box.right - 16) pick.scrollBy({ left: a.left - box.left - (box.width - a.width) / 2, behavior });
  }
  const onLang = () => { live.setAttribute("aria-live", "off"); rows = QN.delay(); tl = QN.tl; texts(); settled = false; stage.invalidate(); };
  document.addEventListener("qn:lang", onLang);

  function aim() { const P = POSTER[kind]; camera.near = P.near || NEAR; spread(); world.setFog(...P.fog); glowAz.value = P.az; buildLabels(); buildLight(); buildArrows(); dress(); }     // everything that depends on the camera
  aim(); texts(); say(waiting ? 0 : 1); built = true;
  stage.drawNow(); reveal("auto");
  document.fonts.ready.then(() => { if (!dead) { steady(); settled = false; stage.invalidate(); } });

  /* the first time the picture is on the screen, the car drives the first stretch once */
  let io = null;
  if (waiting) {
    io = new IntersectionObserver((es) => { if (!es.some((e) => e.isIntersecting)) return; io.disconnect(); io = null; if (waiting) { waiting = false; drive(false); } }, { threshold: Math.min(0.55, 0.8 * window.innerHeight / Math.max(1, el.clientHeight)) });      // (a low window never holds half of the picture)
    io.observe(el);
  }

  /* tool hook: where things stand in the picture now, in px of the stage (tools/stage/road_check.js) */
  hook.look = () => {
    const r = row(), S0 = SLAB.x - SLAB.w / 2, S1 = SLAB.x + SLAB.w / 2, eye = camera.position, bumper = [], body = car.group.children[0].geometry.attributes.position, all = [], q = new THREE.Vector3();
    car.group.updateMatrixWorld(true);
    for (let i = 0; i < body.count; i++) { q.fromBufferAttribute(body, i); const front = q.z > half - 0.04; q.applyMatrix4(car.group.matrixWorld); const p = px(q.x, q.y, q.z); all.push(p); if (front) bumper.push(p); }
    const now = shapes(), across = (y) => [S0, CAR_X, POSTER[kind].verge].map((x) => onRoad(y, x)), sign = (s) => ({ box: discBox(s), foot: px(s.group.position.x, 0, s.group.position.z), depth: Math.hypot(s.group.position.x - eye.x, s.group.position.z - eye.z), turned: Math.abs(s.plate.rotation.y) });
    const word = (n) => { const a = n.getBoundingClientRect(), b = el.getBoundingClientRect(); return { text: n.textContent, on: +(n.style.opacity || 1), x0: a.left - b.left, x1: a.right - b.left, y0: a.top - b.top, y1: a.bottom - b.top }; };
    return { w: stage.size.w, h: stage.size.h, kind, car: hull(all), bumper, carDepth: Math.hypot(CAR_X - eye.x, car.group.position.z - eye.z), lineE: across(r.E), lineEnd: across(r.end), signE: sign(signE), signR: r.open ? null : sign(signR),
      strip: now.strip, lit: now.slabs(r.E, r.end), guide: now.yellow, posts: now.posts, chevrons: r.open ? chevrons.map((q) => q.slice(0, 4).map((p) => px(p[0], 0, p[1]))) : [], words: { E: word(wordE), R: word(wordR), G: word(wordG) }, arrows: [1, 3.6].map((k) => px(SLAB.x, 0, at(tl.to + k / PITCH, SLAB.x))),
      years: [tl.from, tl.to].map((y) => [S0, S1].map((x) => onRoad(y, x))), ruler: Array.from({ length: total + 1 }, (_, i) => onRoad(tl.from + i, SLAB.x)), carAt: [tl.from, tl.to].map((y) => [0, car.size.length].map((d) => px(CAR_X, 0, at(y, CAR_X) + STOP + d))), low: ground(), stencils: decadeYears.map((y, i) => ({ y, shown: shownYears[i] !== false, box: now.years[i] })) };
  };
  /* tool hook: the first live frame of a camera at poster size (tools/stage/road_posters.js) */
  hook.poster = (k, type = "image/webp", quality = 0.8, scale = 1) => {
    const P = POSTER[k], rn = stage.renderer, keep = { sel, carYear }, size = Object.assign({}, stage.size);
    if (P.tight) Object.assign(stage.size, { w: 390, h: 390 * P.h / P.w });      // signs and stencils are arranged as on a phone
    stage.finishTweens(); back = null; sel = longest().id; carYear = row().E; kind = k; aim(); el.style.setProperty("--poster", k); lastZ = null; sync();
    applyPose(camera, refPose(k));
    rn.setPixelRatio(1); rn.setSize(Math.round(P.w * scale), Math.round(P.h * scale), false); rn.render(scene, camera);
    const url = stage.canvas.toDataURL(type, quality);
    Object.assign(stage.size, size); el.style.removeProperty("--poster"); rn.setPixelRatio(stage.size.dpr); rn.setSize(stage.size.w, stage.size.h, false);
    ({ sel, carYear } = keep); kind = kindNow(); aim(); lastZ = null; stage.tick(0);
    return url;
  };
  hook.dev = { stage, world, car, aim, fan, at, years, ahead, holes, decades: decades.mesh, POSTER, THREE, select(id) { stage.finishTweens(); sel = id; waiting = false; dress(); if (built) caption(); carYear = row().end; back = null; lastZ = null; say(1); stage.invalidate(); }, atStart(id) { this.select(id); carYear = row().E; say(0); stage.invalidate(); }, drive };

  function destroy() {
    if (dead) return; dead = true;
    if (built) {
      world.dispose(); if (io) io.disconnect();
      document.removeEventListener("qn:lang", onLang);
      words.remove(); cap.remove(); pick.remove();
    }
    stage.destroy();
  }
  return { destroy };
}
