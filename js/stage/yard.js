/*
 * Qarorlar narxi · js/stage/yard.js · the export scene: "100 cars".
 *
 * Three lots of one hundred small cars stand side by side behind one white border line. The cars that were sold abroad
 * drive straight over the line and park beyond it in the same rows of ten (five on phones), starting at the line: read
 * upwards from the line, the parked rows are a bar chart made of cars, and every bar can be counted.
 * The number plates are empty until the last car of their country has left the line behind it: the scene earns its numbers.
 * Every number and every text comes from window.QN (exports(), t()); this file knows none.
 *
 * ── how it is built ───────────────────────────────────────────────────────────────────────────────────────────────
 * World: border line at z = 0, home at +z (towards the viewer), abroad at -z (towards the glow). Cars face -z.
 * One InstancedMesh holds all three hundred cars. The matrices are written once (everybody at home); the drive itself is
 * three instance numbers (metres to drive, start time, duration) and one clock per lot, evaluated in the vertex shader,
 * and the same few lines of GLSL move the shadows, the lamps and the light on the asphalt.
 * The cars of one column leave front car first and all drive the same way, so no car can ever touch another.
 *
 * ── contract with css/yard.css ────────────────────────────────────────────────────────────────────────────────────
 * `--yard: l | p` on the stage picks the composition (ten or five cars per row). The stage keeps one aspect ratio per
 * composition, so the poster (same camera, everybody at home) and the first live frame are the same picture at any width.
 */
import {
  THREE, createStage, createDuskWorld, fitPose, applyPose, clamp, token
} from "./core.js";
import { loadLite } from "./cars.js";
import { loadLand, STRIP } from "./land.js";

/* cols: cars per row · bay: one parking bay, metres (a: its length beyond the line) · gap: metres between two lots · strip: free asphalt beyond the line and before it (on phones
   the two side labels stand there, so it is wide) · pitch, fov: the yard is seen from kilometres away through a very long lens, like a photograph from a plane. There is
   almost no perspective, so a car in the last row covers as much of the picture as a car in the first one, and the painted areas can be compared by eye. The little that is
   left (about a twentieth) is given back by `a`: a row beyond the line is as high in the picture as a row before it · safe: where the cars
   may stand (NDC) · edge: how far beyond the last bays the land dissolves into the evening ·
   wave: seconds between one row and the next · speed: metres per second · lampOut: lamp posts outside the lots · size: the poster, px */
export const SCENES = {
  l: { cols: 10, bay: { w: 2.5, l: 5.2, a: 5.4 }, gap: 7.8, strip: [6.0, 6.0], side: 4.0, pitch: 30, fov: 1.3, safe: { x0: -0.93, x1: 0.93, y0: -0.92, y1: 0.56 }, edge: 13, wave: 0.15, speed: 30, lampOut: 2.9, size: [1440, 760] },
  p: { cols: 5, bay: { w: 2.5, l: 4.95, a: 5.15 }, gap: 4.6, strip: [10.0, 10.0], side: 0.4, pitch: 24.5, fov: 1.0, safe: { x0: -0.97, x1: 0.97, y0: -0.935, y1: 0.68 }, edge: 15, wave: 0.085, speed: 57, lampOut: 2.6, size: [780, 1320] }
};
const PACE = { hold: 0.45, col: 0.22, base: 0.75 };      // seconds: everybody waits, spread inside a row, the shortest drive
const ASLEEP = 0.74;                             // paint of a car that stays: the eye should go to the ones that left
/* A car that lies inside a published range is a sign, not a measure: always cut in the middle, so the cut says "not certain" and no number (the plate says it). */
const CUT = { at: 0.5, gap: 0.40, half: 0.13 };  // share of the car in paint; metres from the paint to the line that closes the empty part; half the width of that line
const EVEN = [1.02, 1.06, 0.90];                 // the evening light is blue: the paint is evened out, so that a car has the colour of its bar
const RIM = `pow( vTint / vec3( ${EVEN.map((v) => v.toFixed(2)).join(", ")} ), vec3( 0.4545 ) ) * 1.16`;      // the outline of an uncertain car needs no such help: it is not lit
const SHARE = 0.8;                               // the cars set off when this much of the picture is on the screen

const rnd = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };   // the same on every machine: the poster must match
const lin = (css) => { const c = new THREE.Color(css); return [c.r, c.g, c.b]; };                     // working (linear) values
const raw = (css) => { const n = parseInt(css.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };

/* ───────────────────────── numbers: from QN.exports() to cars ─────────────────────────
   Each car is one percent. One exact share is shown in whole cars (its plate keeps the exact text). Only a published range
   makes cars that are not whole: solid = the share of this car that is certain, maybe = the share that lies inside the range.
   A car with any of the two stands beyond the line. */
export function plan(rows) {
  return rows.map((r) => {
    const lo = r.range ? r.range[0] : Math.round(r.pct), hi = r.range ? r.range[1] : lo, n = Math.ceil(hi - 1e-9), cars = [];
    for (let i = 0; i < n; i++) cars.push({ solid: clamp(lo - i), maybe: clamp(hi - i) - clamp(lo - i) });
    return { id: r.id, cars, abroad: cars.filter((c) => c.solid >= 1 - 1e-9).length, uncertain: cars.filter((c) => c.maybe > 1e-9).length, home: 100 - n };
  });
}

/* ───────────────────────── GLSL shared by everything that belongs to a car ───────────────────────── */
export const DRIVE = /* glsl */`
attribute vec4 aMove;            /* metres to drive (0 = stays), start (s), duration (s), lot */
uniform vec3 uClock;             /* seconds since the start, one clock per lot */
/* 0 at home, 1 beyond the line: how much a car shows its uncertain share */
float qnDoubt() { float t = ( aMove.w < 0.5 ? uClock.x : aMove.w < 1.5 ? uClock.y : uClock.z ) - aMove.y; return smoothstep( 0.30, 0.75, t / aMove.z ); }
/* x: metres driven, y: push (+1 pulls away, -1 brakes), z: lamps 0..1 (out again once the car stands), w: 0 before it wakes, then 1 */
vec4 qnDrive() {
	if ( aMove.x <= 0.0 ) return vec4( 0.0 );
	float t = ( aMove.w < 0.5 ? uClock.x : aMove.w < 1.5 ? uClock.y : uClock.z ) - aMove.y;
	float k = clamp( t / aMove.z, 0.0, 1.0 ), s = k * k * k * ( k * ( 6.0 * k - 15.0 ) + 10.0 );
	float on = smoothstep( - 0.30, - 0.12, t ), done = smoothstep( aMove.z, aMove.z + 0.45, t );
	return vec4( aMove.x * s, k * ( 1.0 - k ) * ( 1.0 - 2.0 * k ) * 10.4, on * ( 1.0 - done ), on );
}`;
const NOISE = /* glsl */`
float yHash( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
float yNoise( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( yHash( i ), yHash( i + vec2( 1.0, 0.0 ) ), f.x ), mix( yHash( i + vec2( 0.0, 1.0 ) ), yHash( i + vec2( 1.0, 1.0 ) ), f.x ), f.y ); }
/* share of the pixel [d - w/2, d + w/2] covered by a line of half-width h: thin lines never shimmer */
float yLine( float d, float h, float w ) { return clamp( ( min( d + 0.5 * w, h ) - max( d - 0.5 * w, - h ) ) / w, 0.0, 1.0 ); }
`;
const LAMPS = /* glsl */`
uniform vec4 uLamp[ LAMP_N ];    /* x, z, reach (m), strength */
float qnPool( vec2 p ) { float s = 0.0; for ( int i = 0; i < LAMP_N; i ++ ) { vec2 d = ( p - uLamp[ i ].xy ) / uLamp[ i ].z; float q = 1.0 + 3.2 * dot( d, d ); s += uLamp[ i ].w * max( 1.0 / ( q * q ) - 0.012, 0.0 ); } return s; }
`;

/* The cars never turn and the camera stands still, so a face that looks away from it in every part of the picture can never be
   seen: it is left out (nose, windscreen, underbody, half of each wheel). Car axes: nose +z, the camera is behind and above. */
function seenFaces(g, S) {
  const half = Math.atan(Math.tan(S.fov * Math.PI / 360) * Math.hypot(1, S.size[0] / S.size[1])), limit = -Math.sin(half + 0.06), t = S.pitch * Math.PI / 180;
  const pos = g.attributes.position, n = g.index ? g.index.count : pos.count, at = (i) => (g.index ? g.index.getX(i) : i), keep = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), eye = new THREE.Vector3(0, Math.sin(t), -Math.cos(t));
  for (let i = 0; i < n; i += 3) {
    a.fromBufferAttribute(pos, at(i)); b.fromBufferAttribute(pos, at(i + 1)).sub(a); c.fromBufferAttribute(pos, at(i + 2)).sub(a);
    if (b.cross(c).normalize().dot(eye) > limit) keep.push(at(i), at(i + 1), at(i + 2));
  }
  g.setIndex(keep); g.clearGroups();
  return g;
}

/* Boxes merged into one geometry: { x, y, z, w, h, d, c: css colour }, (x, z) the middle, y the foot. */
function boxes(list) {
  const P = [], N = [], C = [], I = [], unit = new THREE.BoxGeometry(1, 1, 1), up = unit.attributes.position, un = unit.attributes.normal, ui = unit.index;
  list.forEach((b) => {
    const o = P.length / 3, c = lin(b.c);
    for (let i = 0; i < up.count; i++) {
      P.push(b.x + up.getX(i) * b.w, b.y + (up.getY(i) + 0.5) * b.h, b.z + up.getZ(i) * b.d);
      N.push(un.getX(i), un.getY(i), un.getZ(i)); C.push(c[0], c[1], c[2]);
    }
    for (let i = 0; i < ui.count; i++) I.push(o + ui.getX(i));
  });
  unit.dispose();
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I);
  return g;
}

export async function mount({ el, QN, mode, first = true }) {
  const cfg = window.QN3D || {};
  const hooks = (window.__qnStage = window.__qnStage || {});
  let dead = false, built = null, view = first && mode !== "static" ? "home" : "rest";
  const stage = createStage(el, { mode, manualClock: !!cfg.manualClock, name: "yard", onGiveUp: (e) => { QN.fail("yard", e); try { destroy(); } catch (x) { stage.destroy(); } } });      // (the context can go while the cars are still loading: then there is less to clear away)
  const { scene, camera } = stage;
  const kindNow = () => (getComputedStyle(el).getPropertyValue("--yard").trim() === "p" ? "p" : "l");

  let rows = QN.exports(), lots = plan(rows);
  const hook = hooks.yard = {
    ready: stage.ready, info: stage.info,
    state: () => ({ lots: lots.map(({ id, abroad, uncertain, home }) => ({ id, abroad, uncertain, home })), moving: stage.moving(), view, lang: QN.state().lang, plates: tags.map((n) => n.classList.contains("is-on")) }),
    manual: (on) => stage.manual(on),
    tick: (ms) => stage.tick(ms)
  };

  let lite;
  try { lite = await loadLite(); } catch (e) { stage.destroy(); if (hooks.yard === hook) delete hooks.yard; throw e; }
  if (dead) return { destroy };
  const soil = await loadLand(stage); if (dead) return { destroy };

  /* light, haze and sky colours come from the shared evening; its ground and dome are made for a low camera and stay hidden */
  const world = createDuskWorld(stage);
  world.ground.visible = false; world.dome.visible = false;
  /* seen from above, roofs must keep the country's colour: the last glow only grazes the front edge of bonnet and roof, the light from above is the cool one,
     and the tails, which look away from the glow, are a little darker: that gives a car seen without perspective its volume */
  world.lights.rim.position.set(1.5, 1.7, -10); world.lights.rim.intensity = 0.9;
  world.lights.hemi.color.set(0xd9dfee); world.lights.hemi.intensity = 0.55;
  world.lights.fill.color.set(0xdfe6fb); world.lights.fill.position.set(-4, 8.5, 1.8); world.lights.fill.intensity = 1.55;

  const clock = new THREE.Vector3(-1, -1, -1);
  const U = { uClock: { value: clock } }, uGrain = { value: 1 };
  const WARM = "vec3( 1.0, 0.72, 0.40 )";

  /* ───────────────────────── one composition: geometry that depends on cars per row ───────────────────────── */
  function build(kind) {
    const S = SCENES[kind], BAY = S.bay, [sAway, sHome] = S.strip, group = new THREE.Group(); scene.add(group);
    const homeRows = 100 / S.cols, awayRows = Math.ceil(Math.max(...lots.map((l) => l.cars.length)) / S.cols);
    const lotW = S.cols * BAY.w, stepX = lotW + S.gap, cx = lots.map((_, i) => (i - (lots.length - 1) / 2) * stepX);
    const zHome = (r) => sHome + (r + 0.5) * BAY.l, zAway = (r) => -(sAway + (r + 0.5) * BAY.a);
    const zNear = sHome + homeRows * BAY.l, zFar = -(sAway + awayRows * BAY.a), halfAll = stepX * (lots.length - 1) / 2 + lotW / 2;

    /* ── cars ── */
    const matrix = [], move = [], look = [], tint = [], halfL = lite.size.length / 2;
    const longest = lots.map(() => 0), earned = lots.map(() => 0);      // seconds: the last car stands, the last car has left the line behind it
    const under = [[Infinity, -Infinity], [Infinity, -Infinity]];              // seconds: cars of the last lot are in the strip beyond the line, before it (on phones the two side labels stand there)
    const pace = (k) => k * k * k * (k * (6 * k - 15) + 10), after = (share) => { let a = 0, b = 1; for (let i = 0; i < 22; i++) { const k = (a + b) / 2; if (pace(k) < share) a = k; else b = k; } return b; };
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1);
    lots.forEach((lot, li) => {
      const n = lot.cars.length, colour = lin(token("--" + lot.id, "#aab4c8")).map((v, i) => v * EVEN[i]);
      /* which bay beyond the line is whose: the first row at the line fills from the left */
      const deep = Array.from({ length: S.cols }, (_, c) => Math.floor(n / S.cols) + (c < n % S.cols ? 1 : 0));   // cars that leave from column c
      for (let r = 0; r < homeRows; r++) for (let c = 0; c < S.cols; c++) {
        const seed = li * 1000 + r * S.cols + c, jx = (rnd(seed + 1) - 0.5) * 0.14, jz = (rnd(seed + 2) - 0.5) * 0.22;
        const x = cx[li] + (c + 0.5 - S.cols / 2) * BAY.w, z = zHome(r), goes = r < deep[c];
        M.compose(P.set(x + jx, 0, z + jz), Q.setFromAxisAngle(Y, Math.PI), ONE); matrix.push(M.clone());
        if (goes) {
          const to = deep[c] - 1 - r, metres = z + jz - zAway(to) + (rnd(seed + 4) - 0.5) * 0.2;       // the front car goes farthest
          const start = PACE.hold + r * S.wave + Math.abs(c + 0.5 - S.cols / 2) / S.cols * PACE.col + rnd(seed + 5) * 0.05, dur = PACE.base + metres / S.speed;
          longest[li] = Math.max(longest[li], start + dur + 0.5); earned[li] = Math.max(earned[li], start + dur * after((z + jz + halfL) / metres));
          if (li === lots.length - 1) [[0, -sAway], [sHome, 0]].forEach(([a, b], k) => { under[k] = [Math.min(under[k][0], start + dur * after((z + jz - halfL - a) / metres)), Math.max(under[k][1], start + dur * after((z + jz + halfL - b) / metres))]; });
          const car = lot.cars[to * S.cols + c];
          move.push(metres, start, dur, li); look.push(car.maybe > 1e-9 ? CUT.at : 1, 0, 0.94 + 0.12 * rnd(seed + 6), 1);
        } else { move.push(0, 0, 1, li); look.push(1, 0, 0.94 + 0.12 * rnd(seed + 6), 0); }
        tint.push(...colour);
      }
    });
    const N = matrix.length, movers = []; for (let i = 0; i < N; i++) if (move[i * 4] > 0) movers.push(i);
    const pick = (src, w, list) => { const a = new Float32Array(list.length * w); list.forEach((i, k) => { for (let j = 0; j < w; j++) a[k * w + j] = src[i * w + j]; }); return new THREE.InstancedBufferAttribute(a, w); };
    const all = matrix.map((_, i) => i);
    function crowd(geometry, material, list, order) {
      const g = geometry.clone(); g.setAttribute("aMove", pick(move, 4, list)); g.setAttribute("aLook", pick(look, 4, list)); g.setAttribute("aTint", pick(tint, 3, list));
      const m = new THREE.InstancedMesh(g, material, list.length); list.forEach((i, k) => m.setMatrixAt(k, matrix[i]));
      m.frustumCulled = false; m.renderOrder = order; group.add(m); return m;
    }

    /* ── lamp posts stand between the lots, never in front of a car ── */
    const lampX = [-(halfAll + S.lampOut), ...cx.slice(1).map((x) => x - stepX / 2), halfAll + S.lampOut];
    const lampZ = kind === "l" ? [zFar * 0.52, zNear * 0.60] : [zFar * 0.75, zNear * 0.28, zNear * 0.80];
    const lamps = []; lampZ.forEach((z) => lampX.forEach((x) => lamps.push(new THREE.Vector4(x, z, kind === "l" ? 15 : 12, 1))));
    /* the lit booths stand between two lots, just beyond the line (on phones only one: the side labels need the room of the other); their windows are lamps too */
    const booth = kind === "l" ? 3.2 : 2.3, huts = cx.slice(0, kind === "l" ? -1 : -2).map((x) => new THREE.Vector4(x + stepX / 2, -2.6, booth / 2, 1.1));      // x, z, half the width, half the depth
    const lights = lamps.concat(huts.map((h) => new THREE.Vector4(h.x, 0.6, 5.5, 0.6)));
    const defines = { LAMP_N: lights.length, HUT_N: huts.length }, uLamp = { value: lights };

    /* ── car body: the shared evening light on a standard material, colours per car ── */
    const carMat = new THREE.MeshStandardMaterial({ roughness: 0.40, metalness: 0.0, envMapIntensity: 1.0 });
    carMat.defines = Object.assign({}, defines);
    carMat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, U, { uLamp });
      s.vertexShader = s.vertexShader
        .replace("#include <common>", `#include <common>\n${DRIVE}\nattribute vec3 aPart; attribute vec4 aLook; attribute vec3 aTint;\nvarying vec3 vPart; varying vec4 vLook; varying vec3 vTint; varying vec3 vBody; varying float vLamps; varying float vDoubt; varying float vAwake; varying vec2 vGround;`)
        .replace("#include <begin_vertex>", `#include <begin_vertex>
          vec4 drive = qnDrive();
          transformed.y += clamp( drive.y, - 1.0, 1.0 ) * transformed.z * 0.016;
          transformed.z += drive.x;
          vPart = aPart; vLook = aLook; vTint = aTint; vBody = position; vLamps = drive.z; vAwake = drive.w; vDoubt = aLook.x > 0.999 ? 0.0 : qnDoubt();
          vGround = ( modelMatrix * instanceMatrix * vec4( transformed, 1.0 ) ).xz;`);
      s.fragmentShader = s.fragmentShader
        .replace("#include <common>", `#include <common>\n${NOISE}${LAMPS}\nvarying vec3 vPart; varying vec4 vLook; varying vec3 vTint; varying vec3 vBody; varying float vLamps; varying float vDoubt; varying float vAwake; varying vec2 vGround;`)
        .replace("#include <color_fragment>", `
          float paint = smoothstep( 0.35, 0.65, vPart.x ), glassy = ( 1.0 - paint ) * smoothstep( 0.80, 0.95, vBody.y );
          vec3 body = vTint * vLook.z * mix( ${ASLEEP.toFixed(2)}, 1.06, vAwake );
          float tail = smoothstep( 0.75, 0.95, vPart.z ), head = smoothstep( 0.30, 0.45, vPart.z ) * ( 1.0 - tail );
          diffuseColor.rgb = mix( mix( mix( vec3( 0.010, 0.011, 0.014 ), vec3( 0.006, 0.008, 0.013 ), glassy ), vec3( 0.34, 0.012, 0.014 ), tail ), body, paint );`)
        .replace("#include <roughnessmap_fragment>", "float roughnessFactor = mix( mix( 0.85, 0.34, glassy ), 0.42, paint );")
        .replace("#include <emissivemap_fragment>", `
          totalEmissiveRadiance += vec3( 1.0, 0.045, 0.03 ) * tail * ( 0.05 + 2.6 * vLamps ) + vec3( 1.0, 0.86, 0.62 ) * head * 2.4 * vLamps;
          /* the lamp posts, as light from above */
          totalEmissiveRadiance += ( diffuseColor.rgb * 0.62 + 0.012 ) * ${WARM} * qnPool( vGround ) * ( 0.30 + 0.70 * clamp( normalize( ( vec4( normal, 0.0 ) * viewMatrix ).xyz ).y, 0.0, 1.0 ) );`)
        /* a car inside a published range: the front half painted, a clean cut, behind it an empty outline.
           The empty part is not a black car but no car: the colour of the asphalt, windows a shade darker (display colours, after tone mapping) */
        .replace("#include <colorspace_fragment>", `#include <colorspace_fragment>
          if ( vLook.x < 0.999 ) {
            float behind = ${halfL.toFixed(4)} - vBody.z - vLook.x * ${(2 * halfL).toFixed(4)}, aa = fwidth( behind ) + 1e-4;      /* metres behind the cut */
            float bare = smoothstep( - 0.5 * aa, 0.5 * aa, behind ) * vDoubt, rim = yLine( behind - ${CUT.gap.toFixed(2)}, ${CUT.half.toFixed(2)}, aa ) * vDoubt;
            gl_FragColor.rgb = mix( gl_FragColor.rgb, mix( vec3( 0.074, 0.084, 0.122 ), vec3( 0.150, 0.166, 0.226 ), max( paint, 1.0 - smoothstep( 0.80, 0.95, vBody.y ) ) ), bare );
            gl_FragColor.rgb = mix( gl_FragColor.rgb, ${RIM}, rim );
          }`)
        .replace("#include <aomap_fragment>", "float ao = mix( 0.25, 1.0, vPart.y ); reflectedLight.indirectDiffuse *= ao; reflectedLight.indirectSpecular *= ao * ao * mix( vec3( 0.52 ), vec3( 0.30, 0.42, 0.62 ), glassy );");
    };
    carMat.customProgramCacheKey = () => "qn-yard-car-" + kind;
    const geo = lite.geometry.clone(); geo.setAttribute("aPart", geo.attributes.color); geo.deleteAttribute("color");
    const cars = crowd(seenFaces(geo.clone(), S), carMat, all, 5); cars.userData.clock = { uClock: U.uClock };

    /* ── the empty half of such a car: an outline in the country's colour, closed at the cut. A wider copy of the car, drawn over the
       ground but about 2.6 m deeper than the car itself (0.008 between near and far, which are 650 m and 2 apart), so that nothing of it shows except the rim ── */
    const unsure = movers.filter((i) => look[i * 4] < 0.999);
    let outline = null;
    if (unsure.length) {
      const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, uniforms: { uClock: U.uClock, uWide: { value: kind === "l" ? 0.17 : 0.20 } },
        vertexShader: `${DRIVE}\nattribute vec3 aTint; attribute vec4 aLook; uniform float uWide; varying vec3 vTint; varying float vBehind;\nvoid main() { vec3 p = position + normal * uWide * qnDoubt(); vBehind = ${halfL.toFixed(4)} - position.z - aLook.x * ${(2 * halfL).toFixed(4)}; p.z += qnDrive().x; vTint = aTint; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4( p, 1.0 ); gl_Position.z += 0.008 * gl_Position.w; }`,
        fragmentShader: `varying vec3 vTint; varying float vBehind; void main() { if ( vBehind < ${(CUT.gap - CUT.half).toFixed(2)} ) discard; gl_FragColor = vec4( ${RIM}, 1.0 ); }` });
      const hull = geo.clone(), hp = hull.attributes.position, hn = hull.attributes.normal, sum = new Map(), key = (i) => [hp.getX(i), hp.getY(i), hp.getZ(i)].map((v) => Math.round(v * 200)).join();
      for (let i = 0; i < hp.count; i++) { const k = key(i), v = sum.get(k) || new THREE.Vector3(); sum.set(k, v.add(P.fromBufferAttribute(hn, i))); }
      for (let i = 0; i < hp.count; i++) { P.copy(sum.get(key(i))).normalize(); hn.setXYZ(i, P.x, P.y, P.z); }
      outline = crowd(hull, m, unsure, 4);
    }

    /* ── shadows: drawn in the shader (soft boxes), so nothing depends on canvas filters ── */
    const flat = new THREE.PlaneGeometry(1, 1); flat.rotateX(-Math.PI / 2);
    const shadow = crowd(flat, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uClock: U.uClock },
      vertexShader: `${DRIVE}\nvarying vec2 vP;\nvoid main() { vec3 p = vec3( position.x * 3.6, 0.01, position.z * 7.4 - 0.55 ); vP = p.xz; p.z += qnDrive().x; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4( p, 1.0 ); }`,
      fragmentShader: `varying vec2 vP;
        float soft( vec2 p, vec2 b, float s ) { vec2 q = abs( p ) - b; return 1.0 - smoothstep( - s, s, length( max( q, 0.0 ) ) + min( max( q.x, q.y ), 0.0 ) ); }
        void main() { float a = 1.0 - ( 1.0 - 0.80 * soft( vP, vec2( 0.80, 2.14 ), 0.22 ) ) * ( 1.0 - 0.42 * soft( vP + vec2( 0.0, 0.45 ), vec2( 0.86, 2.45 ), 0.75 ) ); gl_FragColor = vec4( 0.008, 0.012, 0.028, a ); }` }), all, 2);

    /* ── lamps of the cars on the move: glare around the tail lamps, light on the asphalt ahead ── */
    const quad = new THREE.PlaneGeometry(1, 1), two = [];
    movers.forEach((i) => two.push(i, i));
    const glare = crowd(quad, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uClock: U.uClock },
      vertexShader: `${DRIVE}\nvarying vec2 vP; varying float vA;\nvoid main() { vec4 d = qnDrive(); float side = mod( float( gl_InstanceID ), 2.0 ) * 2.0 - 1.0; vP = uv * 2.0 - 1.0; vA = d.z;
        vec4 c = modelViewMatrix * instanceMatrix * vec4( side * 0.66, 0.88, ${(-halfL - 0.02).toFixed(3)} + d.x, 1.0 ); c.xy += position.xy * 1.9; c.z += 0.6; gl_Position = projectionMatrix * c; }`,
      fragmentShader: `varying vec2 vP; varying float vA; void main() { float r = dot( vP, vP ); float a = ( exp( - r * 26.0 ) * 0.62 + exp( - r * 5.5 ) * 0.26 ) * ( 1.0 - smoothstep( 0.7, 1.0, r ) ) * vA; gl_FragColor = vec4( vec3( 1.0, 0.16, 0.10 ) * a, 1.0 ); }` }), two, 9);
    const beam = crowd(flat, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uClock: U.uClock },
      vertexShader: `${DRIVE}\nvarying vec2 vP; varying float vA;\nvoid main() { vec4 d = qnDrive(); vP = vec2( position.x * 2.0, position.z + 0.5 ); vA = d.z;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4( position.x * 4.2, 0.03, ${(halfL + 0.1).toFixed(3)} + ( position.z + 0.5 ) * 9.0 + d.x, 1.0 ); }`,
      fragmentShader: `varying vec2 vP; varying float vA; void main() { float w = 0.30 + 0.62 * vP.y; float a = exp( - vP.x * vP.x / ( w * w ) * 2.6 ) * ( 1.0 - smoothstep( 0.55, 1.0, abs( vP.x ) ) ) * smoothstep( 0.0, 0.06, vP.y ) * exp( - vP.y * 2.6 ) * ( 1.0 - smoothstep( 0.7, 1.0, vP.y ) ); gl_FragColor = vec4( vec3( 1.0, 0.86, 0.62 ) * a * vA * 0.46, 1.0 ); }` }), movers, 3);

    const wake = crowd(flat, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uClock: U.uClock },
      vertexShader: `${DRIVE}\nvarying vec2 vP; varying float vA;\nvoid main() { vec4 d = qnDrive(); vP = vec2( position.x * 2.0, 0.5 - position.z ); vA = d.z;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4( position.x * 3.0, 0.03, ${(-halfL + 0.35).toFixed(3)} - ( 0.5 - position.z ) * 4.8 + d.x, 1.0 ); }`,
      fragmentShader: `varying vec2 vP; varying float vA; void main() { float l = ( vP.x - 0.40 ) * 2.6, r = ( vP.x + 0.40 ) * 2.6; float a = ( exp( - l * l ) + exp( - r * r ) ) * smoothstep( 0.0, 0.16, vP.y ) * exp( - vP.y * 3.0 ) * ( 1.0 - smoothstep( 0.6, 1.0, vP.y ) ) * ( 1.0 - smoothstep( 0.55, 1.0, abs( vP.x ) ) ); gl_FragColor = vec4( vec3( 1.0, 0.10, 0.07 ) * a * vA * 0.36, 1.0 ); }` }), movers, 3);

    /* ── ground: asphalt, bays, the border line, warm pools; dissolves into the evening at the far edge ── */
    const zEnd = zFar - S.edge, gw = 260, groundGeo = new THREE.PlaneGeometry(gw, zNear + 60 - zEnd); groundGeo.rotateX(-Math.PI / 2);
    const groundMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, defines, fog: true,
      uniforms: Object.assign(THREE.UniformsUtils.merge([THREE.UniformsLib.fog]), { uLamp, uHut: { value: huts },
        uLot: { value: new THREE.Vector4(lotW / 2, stepX, BAY.w, BAY.l) }, uRow: { value: new THREE.Vector4(homeRows, awayRows, (lots.length - 1) / 2, BAY.a) }, uStrip: { value: new THREE.Vector2(sAway, sHome) }, uEdge: { value: kind === "l" ? 0.40 : 0.60 },
        uGrain, uEnd: { value: new THREE.Vector2(zFar - 2.5, zEnd) }, uPaint: { value: new THREE.Vector3(...raw(token("--belgi", "#f4f5f3"))) } }),
      vertexShader: `varying vec3 vW; void main() { vec4 w = modelMatrix * vec4( position, 1.0 ); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */`
        varying vec3 vW; uniform vec4 uLot; uniform vec4 uRow; uniform vec2 uStrip; uniform float uEdge; uniform vec2 uEnd; uniform float uGrain; uniform vec3 uPaint; uniform vec4 uHut[ HUT_N ];
        ${NOISE}${LAMPS}
        void main() {
          vec2 p = vW.xz, w = max( fwidth( p ), vec2( 1e-4 ) );
          float broad = yNoise( p * 0.07 + 3.0 ), mid = yNoise( p * vec2( 0.55, 0.16 ) + 11.0 ), fine = yNoise( p * 2.1 );
          vec3 col = mix( vec3( 0.054, 0.066, 0.104 ), vec3( 0.096, 0.113, 0.170 ), 0.18 + 0.44 * broad + 0.26 * mid + 0.12 * fine );
          /* bays: a ledger of cells, one per car */
          float free = p.y > 0.0 ? uStrip.y : uStrip.x, k = clamp( floor( p.x / uLot.y + 0.5 ), - uRow.z, uRow.z ), u = p.x - k * uLot.y, z = abs( p.y ) - free, rows = p.y > 0.0 ? uRow.x : uRow.y, deep = p.y > 0.0 ? uLot.w : uRow.w;
          float all = rows * deep, inX = yLine( u, uLot.x + 0.085, w.x ), inZ = yLine( z - 0.5 * all, 0.5 * all + 0.085, w.y );
          float du = ( fract( ( u + uLot.x ) / uLot.z + 0.5 ) - 0.5 ) * uLot.z, dz = ( fract( z / deep + 0.5 ) - 0.5 ) * deep;
          float five = ( fract( ( u + uLot.x ) / ( uLot.z * 5.0 ) + 0.5 ) - 0.5 ) * uLot.z * 5.0, fifth = ( fract( z / ( deep * 5.0 ) + 0.5 ) - 0.5 ) * deep * 5.0;      /* every fifth line is stronger: the eye counts in fives */
          float along = max( yLine( du, 0.05, w.x ) * 0.42, yLine( five, 0.085, w.x ) * 0.86 ) * step( abs( u ), uLot.x + 0.5 ) * inZ, across = max( yLine( dz, 0.05, w.y ) * 0.30, yLine( fifth, 0.085, w.y ) * 0.62 ) * step( abs( z - 0.5 * all ), 0.5 * all + 0.5 ) * inX;
          float bays = max( along, across ) * ( 0.72 + 0.28 * fine );
          /* tyre marks where the lanes cross the free strip */
          float lane = abs( du ) - 0.5 * uLot.z + 0.70, cross = step( abs( u ), uLot.x ) * ( 1.0 - smoothstep( free - 1.0, free + 3.0, abs( p.y ) ) );
          col *= 1.0 - 0.24 * cross * exp( - lane * lane * 34.0 ) * ( 0.45 + 0.55 * yNoise( vec2( p.x * 2.6, p.y * 0.35 ) ) );
          for ( int i = 0; i < HUT_N; i ++ ) col *= 1.0 - 0.6 * exp( - 1.2 * length( max( abs( p - uHut[ i ].xy ) - uHut[ i ].zw, 0.0 ) ) );      /* the booths stand on the ground */
          /* light from the posts, from the windows of the booths and from the last glow behind the trees */
          float pool = qnPool( p );
          float glow = ( 1.0 - smoothstep( uEnd.x, 30.0, p.y ) ) * exp( - p.x * p.x / 3600.0 ) * smoothstep( uEnd.x - 2.0, uEnd.x + 14.0, p.y );
          col += vec3( 0.330, 0.222, 0.112 ) * pool * ( 0.84 + 0.16 * mid + 0.12 * ( fine - 0.5 ) ) + vec3( 0.125, 0.088, 0.108 ) * glow;
          col = mix( col, vec3( 0.66, 0.70, 0.80 ) + vec3( 0.20, 0.12, 0.02 ) * pool, bays * ( 0.55 + 0.45 * min( pool, 1.0 ) ) );
          /* the border: the brightest thing on the ground */
          float edge = yLine( p.y, uEdge, w.y ), spill = exp( - abs( p.y ) * 0.85 ) * 0.055;
          col += uPaint * spill;
          col = mix( col, uPaint * ( 0.93 + 0.07 * fine ), edge );
          /* beyond the yard: a dark field, then mist */
          float field = 1.0 - smoothstep( uEnd.x - 3.2, uEnd.x + 2.4, p.y );
          col = mix( col, vec3( 0.085, 0.098, 0.140 ) + 0.03 * yNoise( p * vec2( 0.8, 0.25 ) ), field );
          col += uGrain * ( yHash( gl_FragCoord.xy ) - 0.5 ) / 255.0;
          gl_FragColor = vec4( col, smoothstep( uEnd.y, uEnd.x, p.y ) );
        }` });
    const ground = new THREE.Mesh(groundGeo, groundMat); ground.position.set(0, 0, (zNear + 60 + zEnd) / 2); ground.renderOrder = 0; ground.frustumCulled = false; group.add(ground);

    /* ── the border itself: small white posts between the lanes, a low rail between the lots ── */
    const white = "#e9ebee", dark = "#1a1f2e", parts = [], heads = [];
    cx.forEach((x) => { for (let c = 0; c <= S.cols; c++) { const px = x - lotW / 2 + c * BAY.w; parts.push({ x: px, y: 0, z: 0, w: 0.16, h: 0.62, d: 0.16, c: white }, { x: px, y: 0.62, z: 0, w: 0.17, h: 0.12, d: 0.17, c: dark }, { x: px, y: 0.74, z: 0, w: 0.16, h: 0.14, d: 0.16, c: white }); } });
    const rail = (a, b) => {
      const w = b - a; if (w < 0.6) return;
      parts.push({ x: (a + b) / 2, y: 0.62, z: 0, w, h: 0.26, d: 0.12, c: white }, { x: (a + b) / 2, y: 0.24, z: 0, w, h: 0.16, d: 0.10, c: "#aab1bf" });
      const n = Math.max(1, Math.round(w / 2.4)); for (let i = 0; i <= n; i++) parts.push({ x: a + w * i / n, y: 0, z: 0, w: 0.14, h: 0.95, d: 0.16, c: white });
    };
    for (let i = 0; i < cx.length - 1; i++) rail(cx[i] + lotW / 2, cx[i + 1] - lotW / 2);
    rail(-130, cx[0] - lotW / 2); rail(cx[cx.length - 1] + lotW / 2, 130);
    /* the crossing is open: a striped boom stands upright at each corner of a lot, a small lit booth between the lots */
    const arm = kind === "l" ? 5.2 : 4.6;
    cx.forEach((x, li) => [-1, 1].forEach((s) => {
      const corner = li * 2 + (s + 1) / 2; if (kind === "p" && corner > cx.length * 2 - 4 && corner < cx.length * 2 - 1) return;        // phones: the side labels stand there
      const px = x + s * (lotW / 2 + 0.75), n = 7;
      parts.push({ x: px, y: 0, z: -0.62, w: 0.5, h: 1.05, d: 0.5, c: "#3a4364" });
      for (let i = 0; i < n; i++) parts.push({ x: px, y: 1.05 + arm * i / n, z: -0.62, w: 0.20, h: arm / n, d: 0.20, c: i % 2 ? "#2a3150" : white });
    }));
    const panes = [];
    huts.forEach(({ x, y: z }) => {
      parts.push({ x, y: 0, z, w: booth, h: 2.5, d: 2.2, c: "#a3a8b8" }, { x, y: 2.5, z: z + 0.15, w: booth + 0.7, h: 0.18, d: 3.0, c: "#868da4" }, { x, y: 2.34, z: z + 1.67, w: booth + 0.7, h: 0.34, d: 0.06, c: "#4c5676" }, { x, y: 1.05, z: z + 1.16, w: 0.12, h: 0.95, d: 0.05, c: "#4c5676" });
      panes.push({ x, y: 1.05, z: z + 1.12, w: booth * 0.74, h: 0.95, d: 0.04, c: "#ffd79a" });
    });
    /* lamp posts: a mast with two arms */
    const mastH = kind === "l" ? 7.6 : 6.6;
    lamps.forEach((l) => {
      parts.push({ x: l.x, y: 0, z: l.y, w: 0.42, h: 0.5, d: 0.42, c: "#232a3f" }, { x: l.x, y: 0, z: l.y, w: 0.15, h: mastH, d: 0.15, c: "#4a5370" }, { x: l.x, y: mastH, z: l.y, w: 2.7, h: 0.12, d: 0.12, c: "#4a5370" });
      [-1, 1].forEach((s) => heads.push({ x: l.x + s * 1.28, y: mastH - 0.10, z: l.y, w: 0.86, h: 0.14, d: 0.36, c: "#ffe6bd" }));
    });
    const props = new THREE.Mesh(boxes(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.0, envMapIntensity: 1.0 })); props.renderOrder = 5; props.frustumCulled = false; group.add(props);
    const bulbs = new THREE.Mesh(boxes(heads.concat(panes)), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog: false })); bulbs.renderOrder = 6; bulbs.frustumCulled = false; group.add(bulbs);
    const haloGeo = new THREE.InstancedBufferGeometry(); haloGeo.index = quad.index; haloGeo.setAttribute("position", quad.attributes.position); haloGeo.setAttribute("uv", quad.attributes.uv);
    haloGeo.setAttribute("aAt", new THREE.InstancedBufferAttribute(new Float32Array([...heads.flatMap((h) => [h.x, h.y, h.z, 6.5]), ...panes.flatMap((h) => [h.x, h.y + 0.2, h.z + 0.4, 7.5])]), 4)); haloGeo.instanceCount = heads.length + panes.length;
    const halo = new THREE.Mesh(haloGeo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec4 aAt; varying vec2 vP; varying float vS; void main() { vP = uv * 2.0 - 1.0; vS = aAt.w > 7.0 ? 0.34 : 1.0; vec4 c = modelViewMatrix * vec4( aAt.xyz, 1.0 ); c.xy += position.xy * aAt.w; c.z += 1.0; gl_Position = projectionMatrix * c; }`,
      fragmentShader: `varying vec2 vP; varying float vS; void main() { float r = dot( vP, vP ); float a = ( exp( - r * 40.0 ) * 0.55 * vS + exp( - r * 6.0 ) * 0.22 ) * ( 1.0 - smoothstep( 0.6, 1.0, r ) ); gl_FragColor = vec4( vec3( 1.0, 0.76, 0.46 ) * a, 1.0 ); }` })); halo.frustumCulled = false; halo.renderOrder = 10; group.add(halo);

    /* ── the evening behind the yard ── */
    const sky = backdrop(group, kind);

    return { kind, S, group, cars, shadow, glare, beam, wake, outline, ground, sky, carMat, lotW, stepX, cx, zNear, zFar, zEnd, halfAll, zAway, longest, earned, under, homeRows, awayRows, uLamp, N, movers, length: lite.size.length };
  }

  /* The evening behind the yard, drawn on the picture plane above the line where the land dissolves (uH, NDC): the sky, and the ready strip of
     country of js/stage/land.js twice, small and pale far behind, then nearer: the same trees, houses and hedge as beside the two roads. */
  function backdrop(group, kind) {
    const uH = { value: 0.6 }, uAspect = { value: 2 };
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), soil.owns(new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, fog: true,
      uniforms: Object.assign(THREE.UniformsUtils.merge([THREE.UniformsLib.fog]), { uH, uAspect, uLand: { value: soil.texture }, uTree: { value: kind === "l" ? 0.68 : 0.62 } }),
      vertexShader: `varying vec2 vN; void main() { vN = position.xy; gl_Position = vec4( position.xy, 1.0, 1.0 ); }`,
      fragmentShader: /* glsl */`
        varying vec2 vN; uniform float uH, uAspect, uTree; uniform sampler2D uLand;
        #include <fog_pars_fragment>
        ${NOISE}
        /* x, y: from the horizon, in halves of the picture's height; h: height of the strip in the same measure; haze: at the foot, at the top */
        vec4 country( float x, float y, float h, vec3 mist, vec2 haze ) {
          float t = y / h; vec2 uv = vec2( x / ( h * ${STRIP.aspect.toFixed(4)} ), mix( ${STRIP.v1.toFixed(5)}, ${STRIP.v0.toFixed(5)}, clamp( t, 0.0, 1.0 ) ) );
          vec4 c = texture2D( uLand, uv ) * step( 0.0, t ) * step( t, 1.0 );
          float lamp = smoothstep( 0.24, 0.36, ( c.r - c.b ) / max( c.a, 1e-3 ) ) * step( 0.42, yHash( vec2( floor( uv.x + 0.31 ), 5.0 ) ) );      /* not in every house somebody is at home */
          c.rgb = mix( c.rgb, mist * c.a, mix( haze.x, haze.y, smoothstep( 0.0, 0.75, t ) ) * ( 1.0 - 0.8 * lamp ) );
          return c;
        }
        void main() {
          float v = ( vN.y - uH ) / ( 1.0 - uH ), x = vN.x * uAspect, y = vN.y - uH, h = uTree * ( 1.0 - uH );
          vec3 c = qnSkyAt( max( v - 0.11, 0.0 ) * ${kind === "l" ? "14.6" : "16.4"}, vN.x * 34.0 );      /* the glow begins at the top of the hedge and is low: the name of the first lot, written higher up, needs a dark sky */
          float cl = yNoise( vec2( x * 1.3 + 4.0, v * 7.0 ) ) * 0.65 + yNoise( vec2( x * 3.4, v * 17.0 + 7.0 ) ) * 0.35;
          c = mix( c, mix( QN_S3, QN_MAUVE, 0.55 ), smoothstep( 0.55, 0.8, cl ) * smoothstep( 0.25, 0.6, v ) * 0.28 );
          vec3 mist = mix( vec3( 0.275, 0.292, 0.462 ), vec3( 0.415, 0.352, 0.505 ), exp( - vN.x * vN.x * 2.2 ) );
          vec4 far = country( x + 3.1, y + 0.006, h * 0.66, mist, vec2( 0.80, 0.62 ) ), near = country( x + 0.35, y + 0.010, h, mist, vec2( 0.60, 0.24 ) );
          c = c * ( 1.0 - far.a ) + far.rgb; c = c * ( 1.0 - near.a ) + near.rgb;
          /* the fields in front of it, darker towards the yard */
          vec3 land = mix( vec3( 0.098, 0.110, 0.158 ), mix( vec3( 0.090, 0.108, 0.180 ), mist, 0.60 ), smoothstep( - 0.40, 0.0, v ) );
          c = mix( c, land, 1.0 - smoothstep( - 0.045, - 0.008, v ) );
          c += ( yHash( gl_FragCoord.xy ) - 0.5 ) / 255.0;
          gl_FragColor = vec4( c, 1.0 );
        }` })));
    m.frustumCulled = false; m.renderOrder = -10; group.add(m);
    return { mesh: m, uH, uAspect };
  }

  /* ───────────────────────── camera and labels ───────────────────────── */
  const V = new THREE.Vector3();
  function project(x, y, z) { V.set(x, y, z).project(camera); return [(V.x + 1) / 2, (1 - V.y) / 2, V.y]; }
  function frame(aspect) {
    const b = built, S = b.S, x = b.halfAll + S.side, pts = [];
    [-x, x].forEach((px) => pts.push(new THREE.Vector3(px, 0, b.zNear + 0.3), new THREE.Vector3(px, 0, b.zFar)));
    const pose = fitPose({ points: pts, pitch: S.pitch, fov: S.fov, aspect, safe: S.safe }), d = pose.p.length();
    camera.near = d - 250; camera.far = d + 400;      // kilometres away: all of the depth buffer goes to the yard
    applyPose(camera, pose); world.setFog(d + 6, d + 330);
    b.sky.uH.value = project(0, 0, b.zEnd + (b.zFar - b.zEnd) * 0.30)[2]; b.sky.uAspect.value = aspect;
  }
  const labels = document.createElement("div"); labels.className = "yard-labels"; el.appendChild(labels);
  let tags = [], sides = [];
  function writeLabels() {
    rows = QN.exports(); labels.textContent = "";
    const add = (parent, tag, cls, text) => { const n = document.createElement(tag); n.className = cls; if (text != null) n.textContent = text; parent.appendChild(n); return n; };
    sides = ["yard_abroad", "yard_home"].map((k, i) => add(labels, "span", "yard-side " + (i ? "home" : "abroad"), QN.t(k)));
    tags = rows.map((r) => {
      const box = add(labels, "div", "yard-tag"), who = add(box, "span", "yard-who", r.name); add(who, "small", "", String(r.year));
      const plate = add(box, "span", "yard-plate"); plate.style.setProperty("--c", "var(--" + r.id + ")");
      const code = add(plate, "span", "yc"); add(code, "i", ""); code.append(r.id.toUpperCase()); add(add(plate, "span", "yv"), "span", "yn", r.label);
      return box;
    });
    lots.forEach((_, i) => hand(i)); placeLabels();
  }
  /* a plate is empty until its number has been earned */
  function hand(i) {
    const t = clock.getComponent(i); if (tags[i]) tags[i].classList.toggle("is-on", t >= (built ? built.earned[i] : 0) + 0.1);
    /* on phones the cars of the last lot drive through the side labels: a word steps back while they pass */
    if (built && i === lots.length - 1) sides.forEach((n, k) => n.classList.toggle("is-under", built.kind === "p" && t > built.under[k][0] && t < built.under[k][1]));
  }
  function placeLabels() {
    if (!built || !sides.length) return;
    const b = built, at = (n, p) => { n.style.left = (p[0] * 100).toFixed(3) + "%"; n.style.top = (p[1] * 100).toFixed(3) + "%"; };
    tags.forEach((n, i) => { const deep = Math.ceil(lots[i].cars.length / b.S.cols); at(n, project(b.cx[i], 1.5, b.zAway(deep - 1) - b.S.bay.a / 2 - 0.5)); });      // higher than any roof
    /* beside the first lot; on phones in the free strip of the last lot, where the fewest cars pass */
    const wide = b.kind === "l", x = wide ? b.cx[0] - b.lotW / 2 - 1.7 : b.cx[b.cx.length - 1] + b.lotW / 2;
    const p = [project(x, 1.0, 0), project(x, 0, 0.5)], note = el.parentNode.querySelector(".yard-note"), box = el.getBoundingClientRect();
    /* on wide pictures they stand between the margin of the page and the first lot, in two lines when the room asks for it */
    const margin = Math.max(note ? note.getBoundingClientRect().left - box.left : 0, 14);
    sides.forEach((n, i) => { at(n, p[i]); n.style.maxWidth = wide ? Math.max(14, Math.floor(p[i][0] * box.width - margin)) + "px" : ""; });
    /* the margin leaves less than the longest word (very wide screens): then the edge of the picture counts */
    if (wide) sides.forEach((n, i) => { if (n.scrollWidth > n.clientWidth + 1) n.style.maxWidth = Math.floor(p[i][0] * box.width - 14) + "px"; });
  }

  /* ───────────────────────── the one movement ───────────────────────── */
  const END = 1e3;
  const put = (i, t) => { clock.setComponent(i, t); hand(i); };
  function set(v) { view = v; lots.forEach((_, i) => put(i, v === "home" ? -1 : END)); stage.invalidate(); }
  function drive(list) {
    if (!built) return;
    if (stage.still) { set("rest"); return; }
    view = "drive";
    list.forEach((i) => {
      const total = built.longest[i];
      put(i, -1);
      stage.tween({ key: "lot" + i, dur: total * 1000, ease: (k) => k, update: (k) => put(i, k * total), done: () => { put(i, END); if (!stage.moving()) view = "rest"; } });
    });
  }
  const play = () => drive(lots.map((_, i) => i));
  const settle = () => { if (view === "drive") { stage.finishTweens(); set("rest"); } };

  /* the scene waits, everybody at home and the plates empty, until most of it is on the screen; a window too low to ever show that much
     does not keep the reader waiting: there it starts as soon as the picture fills more than half of the window */
  function inSight() {
    const r = el.getBoundingClientRect(), bar = document.querySelector("header.top"), top = bar ? Math.max(0, Math.min(bar.getBoundingClientRect().bottom, 200)) : 0;
    const room = innerHeight - top, seen = Math.min(r.bottom, innerHeight) - Math.max(r.top, top), need = SHARE * r.height;
    return seen >= (need <= room ? need : 0.55 * room) - 1;
  }
  let started = view === "rest", watch = null;
  function start() { if (started || dead) return; started = true; if (watch) { watch.disconnect(); watch = null; } play(); }
  function lotAt(e) {              // the lot under the pointer, -1 = none
    if (!built) return -1;
    const r = stage.canvas.getBoundingClientRect(), n = new THREE.Vector3((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2, 0.5).unproject(camera).sub(camera.position);
    if (n.y > -1e-3) return -1;
    const k = -camera.position.y / n.y, x = camera.position.x + n.x * k, z = camera.position.z + n.z * k;
    return z > built.zNear + 2 || z < built.zFar - 4 ? -1 : built.cx.findIndex((c) => Math.abs(x - c) < built.lotW / 2 + 1);
  }
  function onTap(e) {
    if (view === "drive") { settle(); return; }
    const hit = lotAt(e); if (hit >= 0) { started = true; drive([hit]); }
  }
  const onMove = (e) => { if (e.pointerType === "mouse") el.classList.toggle("over-lot", lotAt(e) >= 0); };
  const onKey = () => settle();
  el.addEventListener("click", onTap); el.addEventListener("pointermove", onMove, { passive: true }); window.addEventListener("keydown", onKey, { passive: true });
  /* the button under the picture: once more, for a reader who scrolled past while the cars were on their way */
  const again = stage.still ? null : document.querySelector(".yard-again");
  const onAgain = () => { const r = el.getBoundingClientRect(); if (r.top < -0.2 * r.height) el.scrollIntoView({ block: "center", behavior: "smooth" }); started = true; if (watch) { watch.disconnect(); watch = null; } stage.finishTweens(); play(); };
  if (again) { again.hidden = false; again.addEventListener("click", onAgain); }
  const onLang = () => { writeLabels(); };
  document.addEventListener("qn:lang", onLang);

  /* ───────────────────────── put it together ───────────────────────── */
  function dropScene() { if (!built) return; const g = built.group; scene.remove(g); g.traverse((n) => { if (n.geometry) n.geometry.dispose(); if (n.material) n.material.dispose(); if (n.isInstancedMesh) n.dispose(); }); built = null; }
  function layout() {
    if (stage.size.w < 2 || stage.size.h < 2) return;
    const kind = kindNow();
    if (!built || built.kind !== kind) { if (built) { stage.finishTweens(); dropScene(); } built = build(kind); }
    frame(stage.size.w / stage.size.h); placeLabels();
  }
  stage.onResize(layout);
  layout(); if (!built) built = build(kindNow());
  set(view); writeLabels(); layout();
  stage.drawNow();
  if (!started && window.IntersectionObserver) {
    watch = new IntersectionObserver(() => { if (inSight()) start(); }, { threshold: Array.from({ length: 21 }, (_, i) => i / 20) });
    watch.observe(el);
  } else if (!started) start();

  /* tool hooks: show("home" | "rest"), play(), poster(kind) = the first frame at poster size */
  hook.show = (v) => { stage.finishTweens(); started = true; if (watch) { watch.disconnect(); watch = null; } set(v); stage.tick(0); };
  hook.play = () => { started = true; if (watch) { watch.disconnect(); watch = null; } play(); };
  hook.poster = (kind, type = "image/webp", quality = 0.82) => {
    const keep = view, was = built.kind, [w, h] = SCENES[kind].size, r = stage.renderer;
    stage.finishTweens(); if (was !== kind) { dropScene(); built = build(kind); }
    set("home"); frame(w / h); uGrain.value = 0; r.setPixelRatio(1); r.setSize(w, h, false); r.render(scene, camera);
    const url = stage.canvas.toDataURL(type, quality); uGrain.value = 1;
    r.setPixelRatio(stage.size.dpr); r.setSize(stage.size.w, stage.size.h, false);
    if (was !== kind) { dropScene(); built = build(was); }
    layout(); set(keep === "drive" ? "rest" : keep); stage.tick(0);
    return url;
  };
  hook.dev = { stage, world, get built() { return built; }, clock, camera, project, THREE, plan };

  /* What the reader saw last stays behind as a still picture (css/yard.css shows it where the poster was): a stage that is
     taken away while it is far off the screen, and mounted again later, never shows an empty box or cars that are back home. */
  function keepStill() {
    if (!built || view === "home" || !stage.size.w) return;
    stage.finishTweens(); set("rest"); stage.tick(0);
    const url = stage.canvas.toDataURL("image/webp", 0.7);
    if (url.length > 2000) el.style.setProperty("--oxirgi-" + built.kind, `url(${url})`);
  }
  function destroy() {
    if (dead) return;
    try { keepStill(); } catch (e) { /* no picture then */ }
    dead = true;
    if (watch) watch.disconnect();
    el.removeEventListener("click", onTap); el.removeEventListener("pointermove", onMove); el.classList.remove("over-lot"); window.removeEventListener("keydown", onKey); document.removeEventListener("qn:lang", onLang);
    if (built) { dropScene(); world.dispose(); }
    if (again) { again.hidden = true; again.removeEventListener("click", onAgain); }
    labels.remove(); stage.destroy();
  }
  return { destroy };
}
