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
  THREE, createStage, createDuskWorld, createSlabLane, createGroundLabels, createGroundDecal, glowTexture, fontsReady,
  lookPose, applyPose, ease, clamp, lerp, smooth, token
} from "./core.js";
import { loadCar } from "./cars.js";

/* Metres. x: + is the viewer's side of the road. z: the first year begins at 0, later years lie toward -Z (screen right). */
const PITCH = 0.70, GAP = 0.15;                    // one slab = one year (the module of the first screen)
const SLAB = { x: 1.32, w: 2.8 };                  // the lane of the years
const CAR_X = -2.35, STOP = 0.12;                  // the lane of the car, behind the years; its bumper stands this far before the line of a year
const SIGN = { x: 3.05, far: -6.35, y: 2.75, r: 0.66, post: 0.045 };     // far: on the far verge, at the end of a painted line; x: on the near edge of the years (phones, where the far verge of the last years lies outside the picture)
const ROAD = { half: 5.75, edgeX: 5.35, edgeW: 0.16, shoulder: 6.7, dash: { len: 3, gap: 4.5, w: 0.13, x: -0.82 } };

/* The two cameras. Wide pictures: from the roadside, a little ahead of the car, so that one sees its face. Years run left to right, all of them in one still frame.
   Phones: from the air and from the front. The years come down the picture from the upper left, the car comes toward the reader and
   stops close to him, the years behind it lead back to the first sign. All years at once would make the car tiny there, so this camera
   travels: along the road only, never nearer or farther, so that a year has the same size for every decision.
   Frame in px, eye and look in metres relative to the middle of the years (phones: to the year the camera has reached). rise, slide: a shifted lens
   (parts of the half height; slide: to the left and down, parts of the half width and half height). The wide camera looks level, so posts and trees stand upright.
   fan: how far the lines across the road turn toward "straight up in the picture" (0: square to the road, 1: fully). A year is read from its slab straight up,
   so its slab, the stop of the car and its sign have to stand above one another; without this they drift apart to the left and right of the lens.
   sign, text: size of the signs and stencils; text = [width, height] as they appear, in metres at their distance; textX: their lane, on the near edge of
   the asphalt; level: the letters stand level in the picture. track: how many years after the camera's year the car's nose stands: at rest, at rest when the road goes on (more
   room for the arrows), and before the drive. az: how far the
   evening glow reaches round the horizon (the smaller, the wider). */
export const POSTER = {
  l: { w: 1920, h: 1180, fov: 35.2, slide: [0.664, 0.311], eye: [30, 6.5, -13.9], look: [0.11, 6.5, -11.28], fan: 0.85, fog: [34, 330], sign: 1.05, at: 27, text: [1.62, 0.40], textX: 4.28, level: false, az: 0.6 },
  p: { w: 900, h: 1443, fov: 75.7, rise: -0.30, eye: [9.54, 8.80, -15.26], look: [-0.94, 2.67, -1.98], fan: 0, fog: [42, 340], sign: 1.4, at: 18, text: [1.7, 0.62], textX: 4.12, level: true, track: { rest: 12, open: 9, start: 7.2 }, az: 0.42 }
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

/* The land beside the road, as in the owner's road illustration: a field of cotton in rows up to a line of poplars and
   mulberry trees. Two draw calls. Everything is placed by one seeded random row, so the poster equals the live frame. */
function plantAtlas() {                       // four little pictures side by side: two clumps of leaves, two open bolls
  const S = 128, c = document.createElement("canvas"); c.width = S * 4; c.height = S;
  const g = c.getContext("2d"), leaf = (x, y, r, a, col) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = col; g.beginPath(); g.moveTo(0, -r); g.quadraticCurveTo(r * 0.75, -r * 0.2, 0, r); g.quadraticCurveTo(-r * 0.75, -r * 0.2, 0, -r); g.fill(); g.restore(); };
  const tones = ["#0f1c24", "#14262d", "#1a3036", "#21393f", "#2a454b"];
  let q = 5; const rnd = () => (q = (q * 48271) % 2147483647) / 2147483647;
  for (const k of [0, 1]) for (let i = 0; i < 46; i++) {
    const t = i / 45, w = 0.42 * (1 - 0.35 * t), x = S * (k + 0.5 + (rnd() * 2 - 1) * w * 0.8), y = S * (0.86 - 0.62 * t + (rnd() - 0.5) * 0.12);
    leaf(x, y, S * (0.10 + 0.07 * rnd()), (rnd() - 0.5) * 2.4, tones[Math.min(4, Math.floor(t * 3.4 + rnd() * 1.6))]);
  }
  for (const k of [2, 3]) {
    const cx = S * (k + 0.5), cy = S * 0.5, n = k === 2 ? 4 : 3;
    g.fillStyle = "#33303f"; for (let i = 0; i < 4; i++) leaf(cx + (i - 1.5) * S * 0.11, cy + S * 0.24, S * 0.19, (i - 1.5) * 0.55, "#2d2c3a");
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (i - (n - 1) / 2) * (k === 2 ? 1.15 : 1.35), x = cx + Math.cos(a) * S * 0.17, y = cy + Math.sin(a) * S * 0.11, r = S * 0.215;
      const gr = g.createRadialGradient(x - r * 0.1, y - r * 0.45, r * 0.1, x, y, r); gr.addColorStop(0, "#f0eef4"); gr.addColorStop(0.55, "#d3d3e2"); gr.addColorStop(1, "#9a9dbb");
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; return t;
}
const LAND = 124;                             // metres from the middle of the years to the trees
function countryside(scene, midZ) {
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

  const pos = [], look = [];                  // look: size in metres, which picture, brightness
  for (let x = 118; x > 7.6; x -= 0.96 * (1 + (x - 8) * 0.012)) {
    const d = x - 8, step = 0.46 + d * 0.011, open = [];
    for (let z = midZ - 118; z < midZ + 24 + d * 0.6; z += step) {
      const zz = z + (rnd() - 0.5) * step * 0.7, tall = 0.62 + rnd() * 0.34;
      if (Math.hypot(x, zz - midZ) > LAND - 3) continue;                                 // the trees stand here
      pos.push(-x + (rnd() - 0.5) * 0.3, tall * 0.42, zz); look.push(tall * 1.15, rnd() < 0.5 ? 0 : 1, 0.8 + rnd() * 0.35);
      const ripe = 0.30 + 0.62 * (0.5 + 0.5 * Math.sin(z * 0.19 + x * 0.7) * Math.sin(z * 0.043 + x * 0.21));      // some plants are open, some not yet
      for (let i = 0; i < 2; i++) if (rnd() < ripe) open.push([-x + 0.12 + (rnd() - 0.5) * 0.3, tall * (0.45 + rnd() * 0.5), zz + (rnd() - 0.5) * step, 0.15 + rnd() * rnd() * 0.15]);
    }
    open.forEach((o) => { pos.push(o[0], o[1], o[2]); look.push(o[3], rnd() < 0.5 ? 2 : 3, 0.82 + rnd() * 0.24); });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("aLook", new THREE.Float32BufferAttribute(look, 3));
  const field = new THREE.Points(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, uniforms: { uPx: { value: 1000 }, map: { value: plantAtlas() } },
    vertexShader: `attribute vec3 aLook; uniform float uPx; varying vec3 vL; varying float vD; void main() { vec4 p = modelViewMatrix * vec4( position, 1.0 ); gl_Position = projectionMatrix * p;
      float s = aLook.x * uPx / - p.z; gl_PointSize = max( s, 2.0 ); vL = vec3( aLook.yz, min( s / 2.0, 1.0 ) ); vD = - p.z; }`,
    fragmentShader: `uniform sampler2D map; varying vec3 vL; varying float vD;
      void main() { vec4 c = texture2D( map, vec2( ( vL.x + 0.02 + gl_PointCoord.x * 0.96 ) * 0.25, 1.0 - gl_PointCoord.y ) );
        float far = smoothstep( 34.0, 150.0, vD ); vec3 col = mix( c.rgb * vL.y * ( vL.x > 1.5 ? 0.94 : 0.84 ), vec3( 0.255, 0.262, 0.390 ), far * 0.55 );
        gl_FragColor = vec4( col, c.a * vL.z * ( vL.x > 1.5 ? 0.92 - 0.55 * far : 1.0 - 0.35 * far ) ); }`
  }));
  field.frustumCulled = false; field.renderOrder = 0.4; scene.add(field);
  field.onBeforeRender = (r, sc, cam) => { field.material.uniforms.uPx.value = r.domElement.height / 2 * cam.projectionMatrix.elements[5]; };

  /* the far edge of the field, on an arc around the years. az: degrees from the end of the road; t, y: metres along and up */
  const P = [], C = [], col = new THREE.Color(), R = LAND;
  const at = (az, t, y) => { const a = az * Math.PI / 180, r = R; return [-r * Math.sin(a) + t * Math.cos(a), y, midZ - r * Math.cos(a) - t * Math.sin(a)]; };
  const put = (az, pts, css, alpha = 1, foot = 0) => {
    col.set(css); const cx = pts.reduce((q, p) => q + p[0], 0) / pts.length, cy = pts.reduce((q, p) => q + p[1], 0) / pts.length;
    const v = (p) => { P.push(...at(az, p[0], p[1])); C.push(col.r, col.g, col.b, alpha * (foot ? smooth(-0.1, foot, p[1]) : 1)); };
    pts.forEach((p, i) => { v([cx, cy]); v(p); v(pts[(i + 1) % pts.length]); });
  };
  const wobble = (n, f) => Array.from({ length: n }, (_, i) => f(i / n * 2 * Math.PI, 0.9 + 0.2 * rnd()));
  const poplar = (az, t, h, css) => { const w = h * (0.085 + rnd() * 0.03); put(az, wobble(16, (a, k) => { const y = 0.54 - 0.46 * Math.cos(a), s = Math.sin(a); return [t + s * w * k * Math.pow(Math.sin(Math.PI * Math.pow(y, 0.72)), 0.6), y * h]; }), css); put(az, [[t - 0.12, 0], [t + 0.12, 0], [t + 0.1, h * 0.2], [t - 0.1, h * 0.2]], css); };
  const round = (az, t, h, w, css) => {      // a mulberry tree: a lumpy crown on a short trunk
    const p1 = rnd() * 6, p2 = rnd() * 6, k = (a) => 1 + 0.07 * Math.sin(3 * a + p1) + 0.05 * Math.sin(5 * a + p2) + 0.03 * Math.sin(9 * a + p1);
    put(az, wobble(30, (a) => [t + Math.sin(a) * w * 0.5 * k(a), h * 0.6 - Math.cos(a) * h * 0.4 * k(a)]), css); put(az, [[t - 0.16, 0], [t + 0.16, 0], [t + 0.12, h * 0.4], [t - 0.12, h * 0.4]], css);
  };
  const FAR = "#333b62", MID = "#232c50", NEAR = "#1b2342", LAMP = "#e9b87c", step = 180 / Math.PI / R;       // degrees per metre
  for (let az = 5; az < 150; az += 2 + rnd() * 7) {                                          // pale trees far behind
    const n = 1 + Math.floor(rnd() * 5), tall = 5.5 + rnd() * 3.5; let t = 0;
    if (rnd() < 0.7) for (let i = 0; i < n; i++) { poplar(az, t, tall * (0.7 + rnd() * 0.4), "#454b78"); t += 1.6 + rnd() * 1.8; } else round(az, 0, 4 + rnd() * 1.5, 7 + rnd() * 4, "#454b78");
  }
  for (const [css, base, amp, sd] of [[FAR, 2.3, 1.0, 1.3], [NEAR, 1.15, 0.55, 4.1]]) {      // two low hedges
    const f = (j) => base + amp * (Math.sin(j * 0.11 + sd) * 0.5 + Math.sin(j * 0.29 + sd * 2) * 0.3 + Math.sin(j * 0.61 + sd) * 0.2);
    for (let i = 0; i < 330; i++) { const w = 0.45 / step; put(4 + i * 0.45, [[0, 0], [w, 0], [w, f(i + 1)], [0, f(i)]], css, 1, 0.8); }
  }
  for (let az = 9; az < 150; az += 9 + rnd() * 10) {                                         // small groups of trees with wide gaps, as in the owner's picture
    const n = 2 + Math.floor(rnd() * 2.4), tall = 5.2 + rnd() * 3.6;
    if (rnd() < 0.72) { let t = 0; for (let i = 0; i < n; i++) { poplar(az, t, tall * (0.72 + rnd() * 0.34), i % 2 ? NEAR : MID); t += 1.5 + rnd() * 1.5; } }
    else for (let i = 0; i < n; i++) round(az, i * (3.6 + rnd() * 1.6), 3.0 + rnd() * 1.3, 3.6 + rnd() * 1.6, i % 2 ? NEAR : MID);
  }
  for (const [az, k] of [[46, 1], [92, 0.86]]) {                                             // two farm houses, somebody is at home
    put(az, [[-4.4, 0], [4.4, 0], [4.4, 2.2], [3.3, 3.3], [-3.3, 3.3], [-4.4, 2.2]].map((p) => [p[0] * k, p[1] * k]), NEAR);
    for (const t of [1.0, 2.2]) put(az, [[t, 0.95], [t + 0.6, 0.95], [t + 0.6, 1.65], [t, 1.65]].map((p) => [p[0] * k, p[1] * k]), LAMP, 0.9);
  }
  const lg = new THREE.BufferGeometry(); lg.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); lg.setAttribute("color", new THREE.Float32BufferAttribute(C, 4));
  const line = new THREE.Mesh(lg, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide }));
  line.frustumCulled = false; line.renderOrder = 0.2; scene.add(line);
  return (front) => [field, line].forEach((o) => { o.scale.z = front ? -1 : 1; o.position.z = front ? 2 * midZ : 0; });      // it is planted for one side of the view only: mirrored for the camera that looks from the front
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
  const TRACK = POSTER.p.track, restYear = (r) => r.end - (r.open ? TRACK.open : TRACK.rest), startYear = (r) => Math.min(r.E - TRACK.start, restYear(r));
  let camYear = waiting ? startYear(row()) : restYear(row());      // the year the phone camera has reached
  let back = null;                            // phones, while the road runs back to the start of the next stretch: the year at the car's nose (nothing is lit then)
  const n = (y) => y - tl.from, zOf = (y) => -n(y) * PITCH, total = tl.to - tl.from, midZ = zOf((tl.from + tl.to) / 2);
  /* The line of a year crosses the road from its slab to the far verge. All these lines run toward one point behind the viewer (fan.z, 1 / fan.a metres
     before the slabs), as on a road that bends gently round him: at(y, x) is where the line of year y passes the lane x. See POSTER.fan. */
  const fan = { a: 0, z: 0 }, at = (y, x) => { const z = zOf(y); return z + (fan.z - z) * fan.a * (x - SLAB.x); };
  const seat = (lane, y) => {                 // puts a lane of slabs so that its first joint is the line of year y and all joints follow the lines (a projective matrix: the slabs stay whole in the shader)
    const { a, z } = fan, h = lane.opts.y, m = lane.mesh;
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

  /* ── scene ── */
  let kind = "l";                             // which of the two cameras; set from the style sheet
  const UZ = token("--uz", "#4d97ee"), WHITE = token("--belgi", "#f4f5f3"), YELLOW = token("--chiziq", "#f4c20d"), INK = token("--asfalt", "#12151d");
  const world = createDuskWorld(stage, { fogNear: 34, fogFar: 330, road: ROAD, silhouettes: false });      // its far band would float above this field
  [world.dome, world.ground].forEach((m) => widenGlow(m.material));
  world.ground.material.fragmentShader = world.ground.material.fragmentShader.replace("gl_FragColor = vec4( col, 1.0 );",     // the land ends behind the line of trees: from there on the glow of the sky
    `if ( length( vW.xz - vec2( 0.0, ${midZ.toFixed(2)} ) ) > ${LAND.toFixed(1)} ) discard; gl_FragColor = vec4( col, 1.0 );`);

  const turnLand = countryside(scene, midZ);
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
  function standUp(labels, ys) {              // four corners per stencil: upright, and as large as POSTER.text says
    const p = labels.mesh.geometry.attributes.position, { text: [tw, th], textX: LABEL_X } = POSTER[kind], pose = refPose(kind);
    ys.forEach((y, i) => {
      const z = at(y, LABEL_X), e = eyeAt(LABEL_X, z, pose);
      let b = POSTER[kind].level ? [1, e.level] : [0, -1], u = [-1, -e.up];
      const right = e.level && b[1] > 0 ? -1 : 1, kb = right * tw / 2 / e.span(b), ku = th / 2 / e.span(u);
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([i1, i2], j) => p.setXYZ(i * 4 + j, LABEL_X + b[0] * kb * i1 + u[0] * ku * i2, 0.012, z + b[1] * kb * i1 + u[1] * ku * i2));
    });
    p.needsUpdate = true;
  }
  let decadeYears = [], shownYears = [];
  function buildLabels() {
    const list = decadeYears = []; for (let y = Math.ceil(tl.from / 10) * 10; y <= tl.to; y += 10) list.push(y);
    if (tl.to - list[list.length - 1] >= 4) list.push(tl.to);
    decades.set(list.map((y) => ({ text: String(y), x: 0, z: 0, w: 1, l: 1 }))); standUp(decades, list);
    list.forEach((_, i) => decades.setAlpha(i, 0.78));
    const s0 = SLAB.x + SLAB.w / 2, q = list.map((y) => (POSTER[kind].track ? stroke(y, s0 + 0.12, s0 + 0.55, 0.05, "#c9cfdd", 0.7) : stroke(y, s0 + 0.08, s0 + 0.68, 0.026, "#c9cfdd", 0.7)));
    q.push(stroke(tl.guide, guideEnd(), -ROAD.edgeX + 0.25, 0.055, YELLOW, 0.95));
    marks.set(q);
  }
  const stroke = (y, x0, x1, half, css, k0, k1 = k0) => [[x0, at(y, x0) + half], [x0, at(y, x0) - half], [x1, at(y, x1) + half], [x1, at(y, x1) - half], css, k0, k1];      // paint along the line of year y
  const guideEnd = () => (POSTER[kind].track ? SLAB.x + SLAB.w / 2 + 0.55 : ROAD.edgeX - 0.2);            // where the yellow line ends on the reader's side: there its words hang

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
    const foot = createGroundDecal(shade, 1.1, 0.8, { opacity: 0.8, order: 2 }); foot.position.y = 0.014;
    group.add(plate, post, foot); group.position.x = SIGN.x; scene.add(group);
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
    return { group, plate, face(pose) {                                      // parallel to the picture (a disc stays round also far from its middle), and the same size wherever the sign stands
      const { x, z } = group.position, P = POSTER[kind], depth = new THREE.Vector3(x, plate.position.y, z).sub(pose.p).dot(new THREE.Vector3(0, 0, -1).applyQuaternion(pose.q)), k = P.sign * Math.max(depth, 1) / P.at;
      const f = new THREE.Vector3(0, 0, 1).applyQuaternion(pose.q); group.rotation.y = Math.atan2(f.x, f.z); plate.scale.setScalar(k); group.userData.r = SIGN.r * k;
    }, turn(k) { plate.rotation.y = (1 - k) * 1.45; }, light(k) { m.material.color.setScalar(k); }, set(year, x, hollow = false, y = SIGN.y) {
      plate.position.y = y; post.scale.y = y / SIGN.y;
      group.position.set(x, 0, at(year, x)); this.face(refPose(kind, restYear(row())));
      const key = year + "|" + hollow; if (key === shown) return; shown = key; paint(String(year), hollow);
      fontsReady([SIGN_FONT]).then(() => { if (!dead && key === shown) { paint(String(year), hollow); stage.invalidate(); } });
    } };
  }
  const signE = makeSign(true), signR = makeSign(false);

  /* ── the chosen decision ── */
  let settled = false;                        // are the signs, stencils and words arranged for this choice, language and size?
  function dress() {
    const r = row();
    seat(years, tl.from); seat(ahead, r.E); seat(holes, r.E);
    ahead.set({ count: r.end - r.E, from: 0, to: 0, tail: 0 });
    holes.set({ count: r.noAct ? r.end - r.E : 0, from: 0, to: 0, tail: 0 });
    signR.group.visible = !r.open; if (!r.open) signR.set(r.end, POSTER[kind].track ? SIGN.x : SIGN.far, r.noAct);
    arrows.mesh.visible = r.open; settled = false;
  }
  function buildArrows() {          // the light goes on: a ribbon without year joints that fades into the haze, with chevrons in it
    const q = [], h = SLAB.w / 2, y0 = tl.to + GAP / 2 / PITCH, len = POSTER[kind].track ? 9 : 6, parts = 16, fade = (t) => 0.62 * Math.pow(1 - t, 1.7), L = SLAB.x - h, R = SLAB.x + h;      // len: in years
    for (let i = 0; i < parts; i++) { const a = y0 + i / parts * len, b = y0 + (i + 1) / parts * len; q.push([[L, at(a, L)], [R, at(a, R)], [L, at(b, L)], [R, at(b, R)], UZ, fade(i / parts), fade((i + 1) / parts)]); }
    const th = 0.36, d = 0.74, hh = h * 0.62;
    [1, 0.72, 0.42].forEach((a, i) => {
      const zc = at(y0 + (1.05 + i * 1.25) / PITCH, SLAB.x), k = eyeAt(SLAB.x, zc, refPose(kind, tl.to - TRACK.open)).up, on = (x, z) => [x, z + k * (x - SLAB.x)];
      [-1, 1].forEach((sd) => q.push([on(SLAB.x + sd * hh, zc), on(SLAB.x + sd * hh, zc - th), on(SLAB.x, zc - d), on(SLAB.x, zc - d - th), "#dfeaff", a, a]));
    });
    arrows.set(q);
  }

  /* ── camera: the reference frame, cropped like CSS cover ── */
  const css = () => getComputedStyle(el), kindNow = () => (css().getPropertyValue("--poster").trim() === "p" ? "p" : "l");
  kind = kindNow();
  const refPose = (kind, year = camYear) => {                 // rise, slide: a shifted lens, see POSTER
    const P = POSTER[kind], z0 = P.track ? zOf(year) : midZ, v = (a) => new THREE.Vector3(a[0], a[1], z0 + a[2]), rise = P.rise || 0, pose = lookPose(v(P.eye), v(P.look), P.fov, P.w / (P.h / (1 + rise / 2)));
    pose.f[2] *= 1 + rise; const [sx, sy] = P.slide || [0, 0], dx = sx * pose.f[1], dy = sy * pose.f[2]; pose.f[0] -= dx; pose.f[1] -= dx; pose.f[2] -= dy; pose.f[3] -= dy; return pose;
  };
  function spread() {                         // the point toward which the lines of the years run: for fan = 1 it is where the eye's own vertical meets the ground, and every line stands upright in the picture
    const P = POSTER[kind]; fan.a = 0; if (!P.fan) return;
    const pose = refPose(kind), up = new THREE.Vector3(0, 1, 0).applyQuaternion(pose.q), g = up.multiplyScalar(-pose.p.y / up.y).add(pose.p);
    fan.a = P.fan / (g.x - SLAB.x); fan.z = g.z;
  }
  function cropPose(year = camYear) {
    const { w, h } = stage.size, s = css(), P = POSTER[kind], pose = refPose(kind, year);
    const num = (name, d) => { const v = parseFloat(s.getPropertyValue(name)); return isFinite(v) ? v : d; };
    const sA = w / h, rA = P.w / P.h, fx = sA > rA ? 1 : sA / rA, fy = sA > rA ? rA / sA : 1;
    const ox = (1 - fx) * num("--poster-x", 50) / 100, oy = (1 - fy) * num("--poster-y", 50) / 100;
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
      drawn = stage.size.w + "x" + stage.size.h; applyPose(camera, cropPose(restYear(r))); stencils(restYear(r)); [signE, signR].forEach((q) => q.face(refPose(kind, restYear(r)))); arrange();      // signs and words are arranged for the picture at rest
    }
    applyPose(camera, cropPose()); stencils();
    if (POSTER[kind].track) [signE, signR].forEach((q) => q.face(refPose(kind)));
  }
  const ground = () => { const v = css().getPropertyValue("--tag-1"); return stage.size.h - (parseFloat(v) || 0) * (/rem/.test(v) ? parseFloat(getComputedStyle(document.documentElement).fontSize) : 1); };      // below this line the picture fades into the caption
  /* The travelling camera: the painted years stay upright in the picture, and one that would be cut by the edge or by the caption fades out. */
  function stencils(year = camYear) {
    if (!built || !POSTER[kind].track) return;
    const keep = camYear; camYear = year; standUp(decades, decadeYears); camYear = keep;
    const w = stage.size.w, low = ground(), seen = (labels, i) => { const p = labels.mesh.geometry.attributes.position, b = boxOf([0, 1, 2, 3].map((j) => px(p.getX(i * 4 + j), 0, p.getZ(i * 4 + j)))); return smooth(-6, 6, Math.min(b.x0, w - b.x1)) * smooth(6, -4, b.y1 - low); };
    const tick = marks.mesh.geometry.attributes.color;                    // the short mark beside a year comes and goes with it
    decadeYears.forEach((_, i) => { const k = (shownYears[i] === false ? 0 : 1) * seen(decades, i); decades.setAlpha(i, 0.78 * k); for (let j = 0; j < 4; j++) tick.setW(i * 4 + j, 0.7 * k); }); tick.needsUpdate = true;
  }
  stage.onUpdate((dt) => { clock += dt; sync(); });
  stage.onResize(() => { if (built) sync(); });      // the words are part of the page: they move at once, also while the picture is out of sight

  /* ── moves ── */
  function drive(turn = true, from0 = null) {
    const r = row(), from = r.E, to = r.end, dur = clamp(900 + (to - from) * 62, 1200, 2400);
    carYear = from; lastZ = null; litTo = null; back = null;
    /* Before the new drive the car goes back to the first year of the stretch: quickly, in reverse. On phones the picture shows a part of the road only,
       so there the road runs back under the car, which stays in the picture. */
    const cam0 = camYear, a = startYear(r), b = restYear(r), way = from0 == null ? 0 : Math.abs(from0 - from);
    const rew = way < 0.01 ? 0 : kind === "p" ? clamp(300 + way * 16, 360, 700) : clamp(160 + way * 12, 220, 400), all = rew + dur;
    if (rew && !stage.still) back = from0;
    if (turn) {                               // the first sign turns its new face to the reader at once, the last one when the car arrives
      signE.turn(0); signR.turn(0);
      stage.tween({ key: "face", dur: 420, ease: ease.out, update: signE.turn });
      stage.tween({ key: "arrive", delay: rew + dur * 0.84, dur: 440, ease: ease.outBack, update: signR.turn });
    }
    stage.tween({ key: "drive", dur: all, ease: ease.linear, update: (e, k) => {
      const t = k * all;
      if (t < rew) { const q = ease.inOutSine(t / rew); back = lerp(from0, from, q); camYear = lerp(cam0, a, q); say(0); return; }
      const j = Math.min(1, (t - rew) / dur), q = ease.inOutSine(j);
      back = null;
      carYear = lerp(from, to, q); camYear = lerp(a, b, q); say(j);
    } });
    stage.tween({ key: "glow", dur: all + FLARE * 6, ease: ease.linear });      // nothing moves any more, the last slabs are still calming down
  }
  /* first the drive, then the words: on phones the picture moves until the car stands */
  function say(k) { wordE.style.opacity = String(kind === "p" ? smooth(0.86, 1, k) : smooth(0.05, 0.3, k)); wordR.style.opacity = String(kind === "p" ? smooth(0.86, 1, k) : smooth(0.9, 1, k)); wordG.style.opacity = String(kind === "p" ? smooth(0.86, 1, k) : 1); }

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
  const inside = (poly, x, y) => poly.every((a, i) => side(a, poly[(i + 1) % poly.length], [x, y]) >= 0);
  function discBox(sign) {
    const g = sign.group, y = sign.plate.position.y, c = px(g.position.x, y, g.position.z), d = -v.set(g.position.x, y, g.position.z).applyMatrix4(camera.matrixWorldInverse).z;
    const r = g.userData.r / d * camera.projectionMatrix.elements[5] * stage.size.h / 2; return { x0: c[0] - r, x1: c[0] + r, y0: c[1] - r, y1: c[1] + r };
  }
  /* Places the signs and the lines that lead to them, finds each word a free spot beside its mark, and drops stencils that something covers.
     Works on what the picture shows, so it holds for every decision, language and screen size. */
  function arrange() {
    settled = true;
    const r = row(), { w, h } = stage.size, b = car.size.width / 2, L = car.size.length, zn = at(r.end, CAR_X) + STOP, tight = !!POSTER[kind].track, corners = [];
    for (const x of [CAR_X - b, CAR_X + b]) for (const y of [0, car.size.height]) for (const z of [zn, zn + L]) corners.push(px(x, y, z));
    const carBox = boxOf(corners), shape = hull(corners), onCar = (t) => { let k = 0; for (let i = 0; i < 12; i++) for (let j = 0; j < 6; j++) if (inside(shape, lerp(t.x0, t.x1, i / 11), lerp(t.y0, t.y1, j / 5))) k++; return k / 72 * area(t); };
    let far = true;
    if (tight) {            // phones: the first sign stands beside the years; if it would hide the parked car it grows taller or moves to the far side of the road
      const site = [[SIGN.x, SIGN.y, 0], [SIGN.x, SIGN.y + 1.3, 0.10], [SIGN.far, SIGN.y, 0.16]].map(([x, y, base]) => {
        signE.set(r.E, x, false, y); const q = discBox(signE), rim = 12, seen = hit(q, { x0: rim, x1: w - rim, y0: rim, y1: h - rim }) / area(q);
        return { x, y, cost: base + hit(q, carBox) / area(q) * 1.4 + (1 - seen) * 6 };
      }).sort((p, q) => p.cost - q.cost)[0];
      signE.set(r.E, site.x, false, site.y); far = site.x === SIGN.far;
    } else signE.set(r.E, SIGN.far);
    /* the painted lines that lead from the slab of a year across the road, past the bumper of the car, to the far verge and the sign; broken where no formal act was found */
    const x0 = SLAB.x - SLAB.w / 2 - 0.12, x1 = SIGN.far + 0.12, lines = far ? [stroke(r.E, x0, x1, 0.05, WHITE, 0.9)] : [];
    if (!r.open) { if (!r.noAct) lines.push(stroke(r.end, x0, x1, 0.05, WHITE, 0.9)); else for (let x = x0; x > x1 + 0.3; x -= 1) lines.push(stroke(r.end, x, Math.max(x1, x - 0.6), 0.05, WHITE, 0.9)); }
    crossing.mesh.visible = lines.length > 0; if (lines.length) crossing.set(lines);

    const discs = [discBox(signE)]; if (!r.open) discs.push(discBox(signR));
    const pos = decades.mesh.geometry.attributes.position, stencil = (i) => boxOf([0, 1, 2, 3].map((j) => px(pos.getX(i * 4 + j), 0, pos.getZ(i * 4 + j))));
    const g0 = px(guideEnd(), 0, at(tl.guide, guideEnd())), g1 = px(-ROAD.edgeX + 0.25, 0, at(tl.guide, -ROAD.edgeX + 0.25)), yellow = [0, 0.25, 0.5, 0.75, 1].map((k) => [lerp(g0[0], g1[0], k), lerp(g0[1], g1[1], k)]);
    const busy = []; decadeYears.forEach((y, i) => { const bx = stencil(i); shownYears[i] = discs.every((q) => hit(q, bx) < area(bx) * 0.04); if (shownYears[i]) busy.push(bx); });
    const lit = [], dim = []; for (let y = tl.from; y < tl.to; y++) for (const x of [-1, 0, 1]) { const X = SLAB.x + x * SLAB.w / 2.1; (y >= r.E && y < r.end ? lit : dim).push(px(X, 0, at(y + 0.5, X))); }
    const over = (t, pts) => pts.filter((p) => p[0] > t.x0 - 2 && p[0] < t.x1 + 2 && p[1] > t.y0 - 2 && p[1] < t.y1 + 2).length;
    const taken = [], M = 9;
    /* spots(bw, bh) → [[x, y, extra cost], …], the best place first */
    const place = (node, spots, one = 0) => {
      const text = document.createRange(), pad = 2 * parseFloat(getComputedStyle(node).paddingLeft); text.selectNodeContents(node);
      let best = null;
      (tight ? ["12rem", "8.6rem", "6.4rem"] : ["14rem", "6.4rem"]).forEach((wide, narrow) => {                    // as one line if there is room, else in two lines; the box is as wide as the longer line
        node.style.maxWidth = wide; node.style.width = ""; node.style.width = Math.ceil(text.getBoundingClientRect().width + pad + 0.5) + "px";
        const bw = node.offsetWidth, bh = node.offsetHeight;
        spots(bw, bh).forEach(([sx, sy, more = 0], i) => {
          const x = clamp(sx, 8, Math.max(8, w - bw - 8)), y = clamp(sy, 8, h - bh - 8), t = { x0: x, x1: x + bw, y0: y, y1: y + bh };
          const cost = i * 40 + more + narrow * (!tight ? 60 : node === wordG && narrow > 1 ? 90 : 25) + (tight ? Math.max(0, Math.abs(x - sx) - 4) * 6 + Math.max(0, y + bh - ground() - 14) * 8 : 0) + onCar(t) * 1.5 + [...discs, ...taken].reduce((q, o) => q + (hit(t, o) > 0 ? 400 : 0) + hit(t, o) * 4, 0) + busy.reduce((q, o) => q + hit(t, o) * 2, 0)
            + over(t, lit) * 160 + (node === wordG ? over(t, dim) * 30 : over(t, yellow) * 60);
          if (!best || cost < best.cost) best = { cost, t, wide, width: node.style.width };
        });
      });
      node.style.maxWidth = best.wide; node.style.width = best.width;
      taken.push(best.t); node.style.transform = `translate(${best.t.x0.toFixed(1)}px, ${best.t.y0.toFixed(1)}px)`;
    };
    const beside = (q, order) => (bw, bh) => { const cx = (q.x0 + q.x1) / 2, cy = (q.y0 + q.y1) / 2, foot = px(SIGN.x, 0, at(r.end, SIGN.x)); const S = { right: [q.x1 + M, cy - bh / 2], left: [q.x0 - M - bw, cy - bh / 2], above: [cx - bw / 2, q.y0 - M - bh], below: [cx - bw / 2, q.y1 + M], higher: [cx - bw / 2, Math.min(q.y0, carBox.y0) - M - bh], foot: [foot[0] + 12, foot[1] - 5], lower: [q.x0 - M - bw + 8, cy + 6] }; return order.map((k) => S[k]); };
    const dot = (p) => ({ x0: p[0], x1: p[0], y0: p[1], y1: p[1] });
    place(wordE, beside(discs[0], n(r.E) > total * 0.6 ? ["left", "right", "above", "below"] : ["right", "left", "above", "below"]));
    if (r.open) { const far = SLAB.x - SLAB.w / 2, near = SLAB.x + SLAB.w / 2; place(wordR, beside(dot(tight ? px(near, 0, at(tl.to + 3.4, near)) : px(far, 0.5, at(tl.to + 3, far))), tight ? ["left", "lower", "above", "right"] : ["above", "right", "higher", "left"])); }
    else place(wordR, beside(discs[1], tight ? ["foot", "right", "below", "above", "left"] : ["right", "above", "left", "below", "higher"]));
    /* the words of the yellow line hang on its near end like a flag; on phones on its far end where the near one has no room */
    place(wordG, (bw, bh) => (tight ? [[g0[0] - bw - 5, g0[1] - bh / 2 + 4], [g0[0] - bw + 6, g0[1] + 5], [g1[0] + 5, g1[1] - bh - 3], [g1[0] - bw / 2, g1[1] - bh - 3], [g1[0] - bw + 14, g1[1] - bh - 3]] : [[g0[0] - 1.5, g0[1]], [g0[0] - bw + 1.5, g0[1]]]));
    decadeYears.forEach((y, i) => { if (taken.some((t) => hit(t, stencil(i)) > 0)) shownYears[i] = false; decades.setAlpha(i, shownYears[i] ? 0.78 : 0); });
  }

  /* ── the choice: caption and ten buttons ── */
  const cap = make$("div", "tr-cap"), live = make$("div", "tr-live", cap);
  live.setAttribute("aria-live", "polite"); live.setAttribute("aria-atomic", "true");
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
    const img = make$("img", "", b); img.alt = ""; img.width = 480; img.height = 320; img.decoding = "async"; img.src = `img/qarorlar/${r.id}-480.webp`;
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
  const onLang = () => { rows = QN.delay(); tl = QN.tl; texts(); settled = false; stage.invalidate(); };
  document.addEventListener("qn:lang", onLang);

  function aim() { const P = POSTER[kind]; spread(); world.setFog(...P.fog); glowAz.value = P.az; turnLand(true); buildLabels(); buildLight(); buildArrows(); dress(); }     // everything that depends on the camera
  aim(); texts(); say(waiting ? 0 : 1); built = true;
  stage.drawNow(); reveal("auto");
  document.fonts.ready.then(() => { if (!dead) { steady(); settled = false; stage.invalidate(); } });

  /* the first time the picture is on the screen, the car drives the first stretch once */
  let io = null;
  if (waiting) {
    io = new IntersectionObserver((es) => { if (!es.some((e) => e.isIntersecting)) return; io.disconnect(); io = null; if (waiting) { waiting = false; drive(false); } }, { threshold: 0.55 });
    io.observe(el);
  }

  /* tool hook: where things stand in the picture now, in px of the stage (tools/stage/road_check.js) */
  hook.look = () => {
    const r = row(), S0 = SLAB.x - SLAB.w / 2, S1 = SLAB.x + SLAB.w / 2, eye = camera.position, bumper = [], body = car.group.children[0].geometry.attributes.position, all = [], q = new THREE.Vector3();
    car.group.updateMatrixWorld(true);
    for (let i = 0; i < body.count; i++) { q.fromBufferAttribute(body, i); const front = q.z > half - 0.04; q.applyMatrix4(car.group.matrixWorld); const p = px(q.x, q.y, q.z); all.push(p); if (front) bumper.push(p); }
    const across = (y) => [S0, CAR_X, SIGN.far].map((x) => px(x, 0, at(y, x))), sign = (s) => ({ box: discBox(s), foot: px(s.group.position.x, 0, s.group.position.z), depth: Math.hypot(s.group.position.x - eye.x, s.group.position.z - eye.z), turned: Math.abs(s.plate.rotation.y) }), p = decades.mesh.geometry.attributes.position;
    const word = (n) => { const a = n.getBoundingClientRect(), b = el.getBoundingClientRect(); return { text: n.textContent, on: +(n.style.opacity || 1), x0: a.left - b.left, x1: a.right - b.left, y0: a.top - b.top, y1: a.bottom - b.top }; };
    return { w: stage.size.w, h: stage.size.h, kind, car: hull(all), bumper, carDepth: Math.hypot(CAR_X - eye.x, car.group.position.z - eye.z), lineE: across(r.E), lineEnd: across(r.end), signE: sign(signE), signR: r.open ? null : sign(signR),
      guide: [px(guideEnd(), 0, at(tl.guide, guideEnd())), px(-ROAD.edgeX + 0.25, 0, at(tl.guide, -ROAD.edgeX + 0.25))], words: { E: word(wordE), R: word(wordR), G: word(wordG) }, arrows: [1, 3.6].map((k) => px(SLAB.x, 0, at(tl.to + k / PITCH, SLAB.x))),
      years: [tl.from, tl.to].map((y) => [S0, S1].map((x) => px(x, 0, at(y, x)))), stencils: decadeYears.map((y, i) => ({ y, shown: shownYears[i] !== false, box: boxOf([0, 1, 2, 3].map((j) => px(p.getX(i * 4 + j), 0, p.getZ(i * 4 + j)))) })) };
  };
  /* tool hook: the first live frame of a camera at poster size (tools/stage/road_posters.js) */
  hook.poster = (k, type = "image/webp", quality = 0.8, scale = 1) => {
    const P = POSTER[k], rn = stage.renderer, keep = { sel, carYear, camYear }, size = Object.assign({}, stage.size);
    if (P.track) Object.assign(stage.size, { w: 390, h: 390 * P.h / P.w });      // signs and stencils are arranged as on a phone
    stage.finishTweens(); back = null; sel = longest().id; carYear = row().E; camYear = startYear(row()); kind = k; aim(); el.style.setProperty("--poster", k); lastZ = null; sync();
    applyPose(camera, refPose(k));
    rn.setPixelRatio(1); rn.setSize(Math.round(P.w * scale), Math.round(P.h * scale), false); rn.render(scene, camera);
    const url = stage.canvas.toDataURL(type, quality);
    Object.assign(stage.size, size); el.style.removeProperty("--poster"); rn.setPixelRatio(stage.size.dpr); rn.setSize(stage.size.w, stage.size.h, false);
    ({ sel, carYear, camYear } = keep); kind = kindNow(); aim(); lastZ = null; stage.tick(0);
    return url;
  };
  hook.dev = { stage, world, car, aim, fan, at, years, ahead, holes, decades: decades.mesh, POSTER, THREE, select(id) { stage.finishTweens(); sel = id; waiting = false; dress(); if (built) caption(); carYear = row().end; camYear = restYear(row()); back = null; lastZ = null; say(1); stage.invalidate(); }, atStart(id) { this.select(id); carYear = row().E; camYear = startYear(row()); say(0); stage.invalidate(); }, drive };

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
