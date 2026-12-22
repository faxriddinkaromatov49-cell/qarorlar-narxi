/*
 * Qarorlar narxi · js/stage/core.js · shared 3D engine for the page's stages (three.js r187, WebGL2).
 *
 * World rules (contract section 3): metres, ground y = 0, the road runs toward -Z, +X is screen right.
 * Time is just after sunset and the glow sits at the far end of the road (-Z), so every scene is backlit.
 * Nothing here knows a number or a text of the site: stages pass those in from window.QN.
 *
 * ── API ──────────────────────────────────────────────────────────────────────────────────────────────
 * createStage(el, { mode, manualClock, name, near, far })
 *     One canvas inside `el`, sized to it. Renders ON DEMAND: a frame is drawn only after invalidate()
 *     or while a tween runs. Pauses off-screen and in hidden tabs, caps DPR (2, or 1.5 under 700 px),
 *     steps DPR down when frames are slow, survives context loss (poster back, then restore).
 *     → { el, canvas, renderer, scene, camera, mode, still,
 *         size: { w, h, dpr },                 current CSS size and pixel ratio
 *         invalidate(),                        ask for one frame
 *         onUpdate(fn) / onResize(fn) / onRestore(fn)   each returns an "off" function
 *         tween({ dur, delay, ease, key, update(k), done }) → { cancel(), finish() }
 *                                              k is the eased 0..1; in "static" mode it is applied at once
 *         finishTweens(), moving(),            jump every tween to its end; are tweens running?
 *         manual(on), tick(ms),                test clock: nothing advances until tick(); tick renders now
 *         ready,                               Promise, resolves after the first drawn frame
 *         info(),                              { calls, triangles, dpr, w, h, frames, mode }
 *         destroy() }
 * createDuskWorld(stage, { fogNear, fogFar, road, silhouettes })
 *     Sky dome, haze (fog that takes the colour of the horizon in each direction), image-based light from
 *     a procedural equirect canvas through PMREM, three lights, the ground (asphalt road with edge lines,
 *     centre dashes and an optional start line, shoulder, field) and the far silhouette band.
 *     road: { half, edgeX, edgeW, shoulder, dash: { len, gap, w, x, to } | null, start: { z, w, half } | null }
 *     (dash.to: the centre line exists only beyond this z)
 *     → { ground, setRoad(road), setFog(near, far), rebuildEnv(), dispose() }
 * loadCobalt() → Promise<make>;  make() → car
 *     car: { group (nose toward +Z, origin under the middle of the car, on the ground),
 *            roll(dz)  turn the wheels for a move of dz metres along the car's own forward axis,
 *            setGlow(k) 0..1 strength of the lamp glows and light pools (the glare of a lamp also falls
 *            off when it is seen from the side), size: { length, width, height } }
 * createSlabLane({ x, z0, pitch, gap, width, max, color, offColor, off, yearEvery, markColor, markLeft, markRight })
 *     One lane of luminous slabs running toward -Z from z0, drawn by one quad (prefiltered, so it never
 *     shimmers far away). set({ count, from, to, tail }): `count` slabs exist (float: the last one is
 *     fractional), slabs between `from` and `to` are lit, the others show as `off` (0 = invisible);
 *     `tail` fades the far end out. A painted mark follows every `yearEvery`-th lit slab and reaches
 *     markLeft / markRight metres past the slabs (toward -X / +X).
 *     → { mesh, set(values), values, endZ(n) }
 * createGroundLabels(stage, { max, color, font }) → { mesh, set(items), setAlpha(i, a) }
 *     Stencil texts painted on the asphalt. items: [{ text, x, z, w, l }] (centre, width across the road,
 *     length along it). Waits for the web font, redraw by calling set() again (e.g. on qn:lang).
 * createLightbox(stage, { width, height, legs, image }) → { group, pool }   a backlit board on short legs
 * createGroundDecal(texture, w, l, { additive, opacity, color }) → Mesh     flat quad on the ground
 * glowTexture(stops), shadowTexture(draw), fontsReady(list)
 * fitPose({ points, yaw, pitch, fov, aspect, safe }) → pose      camera that frames `points` in a safe rect
 * lookPose(position, target, fov, aspect), mixPose(out, a, b, k), applyPose(camera, pose)
 *     pose = { p: Vector3, q: Quaternion, f: [left, right, top, bottom] } (frustum at unit distance)
 * aimPose(out, a, b, k, da, db, lift)    a travel from pose a to pose b that keeps aiming at the subject
 *     (da, db: how far along each view axis the subject is), so it stays in the frame on the way
 * ease.{ linear, in, out, inOut, inOutSine, outBack }, clamp, lerp, smooth, token(name, fallback), THREE
 *
 * A second scene (for example a road of year slabs seen from the side, a car driving between two markers)
 * is built from the same calls: createStage → createDuskWorld → createSlabLane / createGroundLabels /
 * loadCobalt → its own camera through lookPose or fitPose. It does not need to edit this file.
 */
import * as THREE from "../../vendor/three.r187.min.js";
import { GLTFLoader } from "../../vendor/three.r187.min.js";

export { THREE };

/* ───────────────────────── small helpers ───────────────────────── */
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, k) => a + (b - a) * k;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const ease = {
  linear: (t) => t,
  in: (t) => t * t * t,
  out: (t) => 1 - Math.pow(1 - t, 3),
  inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  inOutSine: (t) => -(Math.cos(Math.PI * t) - 1) / 2,
  outBack: (t) => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2)
};
const asset = (path) => new URL("../../" + path, import.meta.url).href;

/* Design tokens come from css/base.css (the authoritative copy); the fallbacks only cover a missing sheet. */
let _probe;
function hex(v) { _probe = _probe || document.createElement("canvas").getContext("2d"); _probe.fillStyle = "#000"; _probe.fillStyle = v; return _probe.fillStyle; }
export function token(name, fallback) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return hex(v || fallback);
}
const rgb01 = (h) => { const n = parseInt(hex(h).slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
const vec3 = (h) => `vec3( ${rgb01(h).map((v) => v.toFixed(4)).join(", ")} )`;
const toLin = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
const toSRGB = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);
/* Small deterministic random (the poster must equal the first live frame, so no Math.random anywhere). */
function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/* ───────────────────────── the dusk sky, as one function ─────────────────────────
   Used four times: the dome, the haze (every material's fog), the asphalt sheen and the light probe.
   Colours are display (sRGB) values and are mixed there, like a CSS gradient. e = elevation in degrees,
   az = degrees away from the far end of the road (-Z). */
const SKY = {
  zen: token("--osmon-0", "#0c1326"), s1: "#162039", s2: "#27345a", s3: "#4a5488",
  haze: token("--tuman", "#5a6398"), mauve: token("--ufq-1", "#8a78a8"), peach: token("--ufq-2", "#e0a98f")
};
const SKY_GLSL = /* glsl */`
#ifndef QN_SKY
#define QN_SKY
const vec3 QN_ZEN = ${vec3(SKY.zen)};
const vec3 QN_S1 = ${vec3(SKY.s1)};
const vec3 QN_S2 = ${vec3(SKY.s2)};
const vec3 QN_S3 = ${vec3(SKY.s3)};
const vec3 QN_HAZE = ${vec3(SKY.haze)};
const vec3 QN_MAUVE = ${vec3(SKY.mauve)};
const vec3 QN_PEACH = ${vec3(SKY.peach)};
vec3 qnSkyAt( float e, float az ) {
	float g = exp( - az * az / 760.0 );
	float gm = exp( - az * az / 3200.0 );
	vec3 c = mix( QN_HAZE, QN_S3, smoothstep( 0.0, 2.4, e ) );
	c = mix( c, QN_S2, smoothstep( 1.8, 5.2, e ) );
	c = mix( c, QN_S1, smoothstep( 4.2, 10.0, e ) );
	c = mix( c, QN_ZEN, smoothstep( 8.0, 20.0, e ) );
	float em = e / 2.3;
	c = mix( c, QN_MAUVE, exp( - em * em ) * ( 0.22 + 0.78 * gm ) * 0.92 );
	float ep = ( e - 0.3 ) / 0.6;
	c = mix( c, QN_PEACH, exp( - ep * ep ) * g * 0.95 );
	float eb = e / 3.4;
	c = mix( c, QN_PEACH, exp( - eb * eb ) * g * 0.24 );
	return c;
}
float qnAz( vec3 d ) {
	float l = length( d.xz );
	return l < 1e-5 ? 0.0 : degrees( acos( clamp( - d.z / l, - 1.0, 1.0 ) ) );
}
vec3 qnSky( vec3 d ) { return qnSkyAt( max( degrees( asin( clamp( d.y, - 1.0, 1.0 ) ) ), 0.0 ), qnAz( d ) ); }
vec3 qnHorizon( vec3 d ) { return qnSkyAt( 0.0, qnAz( d ) ); }
float qnFog( float dist, float near, float far ) { float t = clamp( ( dist - near ) / ( far - near ), 0.0, 1.0 ); return t * t * ( 3.0 - 2.0 * t ); }
#endif
`;
/* The same function in JS (for the light probe canvas). */
const mix3 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const SKYC = Object.fromEntries(Object.entries(SKY).map(([k, v]) => [k, rgb01(v)]));
function skyAt(e, az) {
  const g = Math.exp(-az * az / 760), gm = Math.exp(-az * az / 3200);
  let c = mix3(SKYC.haze, SKYC.s3, smooth(0, 2.4, e));
  c = mix3(c, SKYC.s2, smooth(1.8, 5.2, e));
  c = mix3(c, SKYC.s1, smooth(4.2, 10, e));
  c = mix3(c, SKYC.zen, smooth(8, 20, e));
  c = mix3(c, SKYC.mauve, Math.exp(-Math.pow(e / 2.3, 2)) * (0.22 + 0.78 * gm) * 0.92);
  c = mix3(c, SKYC.peach, Math.exp(-Math.pow((e - 0.3) / 0.6, 2)) * g * 0.95);
  c = mix3(c, SKYC.peach, Math.exp(-Math.pow(e / 3.4, 2)) * g * 0.24);
  return c;
}

/* Haze for every built-in material: three.js mixes fog in after tone mapping, in display space, so the
   chunk can use the sky function directly. The haze takes the colour of the horizon in the direction of
   each pixel, which is why the road dissolves into the glow without a horizon line.
   Materials that add light (glows) set defines.QN_FOG_FADE and fade out instead. */
THREE.ShaderChunk.fog_pars_vertex = /* glsl */`
#ifdef USE_FOG
	varying float vFogDepth;
	varying vec3 vQnDir;
#endif`;
THREE.ShaderChunk.fog_vertex = /* glsl */`
#ifdef USE_FOG
	vFogDepth = length( mvPosition.xyz );
	vQnDir = mvPosition.xyz * mat3( viewMatrix );
#endif`;
THREE.ShaderChunk.fog_pars_fragment = /* glsl */`
#ifdef USE_FOG
	uniform vec3 fogColor;
	varying float vFogDepth;
	varying vec3 vQnDir;
	#ifdef FOG_EXP2
		uniform float fogDensity;
	#else
		uniform float fogNear;
		uniform float fogFar;
	#endif
	${SKY_GLSL}
#endif`;
THREE.ShaderChunk.fog_fragment = /* glsl */`
#ifdef USE_FOG
	#ifdef FOG_EXP2
		float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
	#else
		float fogFactor = qnFog( vFogDepth, fogNear, fogFar );
	#endif
	#ifdef QN_FOG_FADE
		gl_FragColor.rgb *= 1.0 - fogFactor;
	#else
		gl_FragColor.rgb = mix( gl_FragColor.rgb, qnHorizon( normalize( vQnDir ) ), fogFactor );
	#endif
#endif`;

const NOISE_GLSL = /* glsl */`
float qnHash( vec2 p ) { vec3 p3 = fract( vec3( p.xyx ) * 0.1031 ); p3 += dot( p3, p3.yzx + 33.33 ); return fract( ( p3.x + p3.y ) * p3.z ); }
float qnNoise( vec2 p ) {
	vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
	return mix( mix( qnHash( i ), qnHash( i + vec2( 1.0, 0.0 ) ), f.x ), mix( qnHash( i + vec2( 0.0, 1.0 ) ), qnHash( i + vec2( 1.0, 1.0 ) ), f.x ), f.y );
}
/* share of the pixel footprint [d - w/2, d + w/2] that lies inside a band of half-width hw around 0 */
float qnBand( float d, float hw, float w ) { return clamp( ( min( d + 0.5 * w, hw ) - max( d - 0.5 * w, - hw ) ) / w, 0.0, 1.0 ); }
/* integral from 0 to x of a pulse train: period P, pulse length L, pulses start at k * P */
float qnPulse( float x, float P, float L ) { float c = floor( x / P ); return c * L + min( x - c * P, L ); }
`;

/* ───────────────────────── stage: renderer, clock, on-demand loop ───────────────────────── */
export function createStage(el, opts = {}) {
  const o = Object.assign({ mode: "live", manualClock: false, name: "stage", near: 0.3, far: 1800, dprMax: 2, dprNarrow: 1.5, narrowBelow: 700 }, opts);
  const still = o.mode === "static";
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, stencil: false, powerPreference: "default" });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;      // look-dev: ACES keeps the white paint clean and the warm rim / cool front apart; AgX turned the body lilac-grey
  renderer.toneMappingExposure = 0.95;
  renderer.setClearColor(new THREE.Color(token("--osmon-1", "#151b30")), 1);
  el.appendChild(canvas);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 2, o.near, o.far);
  camera.matrixAutoUpdate = true;
  const size = { w: 0, h: 0, dpr: 1 };
  const updaters = new Set(), resizers = new Set(), restorers = new Set(), tweens = new Set();
  let raf = 0, dirty = false, lastTs = 0, time = 0, frames = 0, manual = !!o.manualClock;
  let visible = true, lost = false, dead = false, live = false, adapt = 1, slow = [];
  let last = { calls: 0, triangles: 0 };
  let resolveReady; const ready = new Promise((r) => { resolveReady = r; });

  const canDraw = () => !lost && !dead && size.w > 0 && size.h > 0;
  const awake = () => canDraw() && visible && !document.hidden;

  function measure() {
    const w = Math.round(el.clientWidth), h = Math.round(el.clientHeight);
    const cap = Math.max(1, (w < o.narrowBelow ? o.dprNarrow : o.dprMax) * adapt);
    const dpr = Math.min(window.devicePixelRatio || 1, cap);
    if (w === size.w && h === size.h && dpr === size.dpr) return false;
    size.w = w; size.h = h; size.dpr = dpr;
    if (w > 0 && h > 0) { renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); }
    return true;
  }
  function draw() {
    if (!canDraw()) return;
    renderer.render(scene, camera);
    frames++; last = { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
    if (!live) { live = true; el.classList.add("is-live"); resolveReady(); }
  }
  function step(dt) {
    time += dt;
    for (const t of Array.from(tweens)) {
      t.t += dt; if (t.t < 0) continue;
      const k = t.dur > 0 ? Math.min(1, t.t / t.dur) : 1;
      if (t.update) t.update(t.ez(k), k);
      if (k >= 1) { tweens.delete(t); if (t.done) t.done(); }
    }
    for (const f of updaters) f(dt, time);
    dirty = false;
    draw();
  }
  function loop(ts) {
    raf = 0;
    if (manual || !awake() || (!dirty && !tweens.size)) { lastTs = 0; return; }   // e.g. a resize already drew this state
    if (measure()) resizers.forEach((f) => f(size));                             // a pending layout change is drawn in this same frame
    const dt = lastTs ? Math.min(ts - lastTs, 1000) : 16.7;   // real time: on a slow machine a move has fewer frames, not a longer duration
    if (lastTs && tweens.size) {            // DPR steps down (never up) when animated frames are slow
      slow.push(ts - lastTs);
      if (slow.length >= 14) { const avg = slow.reduce((a, b) => a + b, 0) / slow.length; slow = [];
        if (avg > 30 && size.dpr > 1 && adapt > 0.5) { adapt *= 0.8; if (measure()) resizers.forEach((f) => f(size)); } }
    } else slow = [];
    lastTs = ts;
    step(dt);
    if (tweens.size || dirty) schedule(); else lastTs = 0;
  }
  function schedule() { if (!raf && !manual && awake()) raf = requestAnimationFrame(loop); }
  function invalidate() { dirty = true; schedule(); }
  function finishTweens() { for (const t of Array.from(tweens)) { tweens.delete(t); if (t.update) t.update(1, 1); if (t.done) t.done(); } }
  function tween({ dur = 600, delay = 0, ease: ez = ease.inOut, key, update, done }) {
    if (key) for (const t of Array.from(tweens)) if (t.key === key) tweens.delete(t);
    if (still || dur <= 0 || (!manual && !awake())) { if (update) update(1, 1); if (done) done(); invalidate(); return { cancel() {}, finish() {} }; }
    const t = { t: -delay, dur, ez, key, update, done };
    tweens.add(t); invalidate();
    return { cancel: () => { tweens.delete(t); }, finish: () => { if (tweens.delete(t)) { if (update) update(1, 1); if (done) done(); invalidate(); } } };
  }

  /* size, visibility, tab, context */
  const ro = new ResizeObserver(() => { if (dead) return; if (measure()) { resizers.forEach((f) => f(size)); if (live && (manual || awake())) step(0); else dirty = true; } });
  ro.observe(el);
  const io = new IntersectionObserver((es) => {
    visible = es[es.length - 1].isIntersecting;
    if (!visible) { cancelAnimationFrame(raf); raf = 0; lastTs = 0; if (tweens.size) { finishTweens(); dirty = true; } }
    else if (dirty) schedule();
  }, { rootMargin: "80px" });
  io.observe(el);
  const onVis = () => { if (document.hidden) { cancelAnimationFrame(raf); raf = 0; lastTs = 0; if (tweens.size) { finishTweens(); dirty = true; } } else if (dirty) schedule(); };
  document.addEventListener("visibilitychange", onVis);
  const onDpr = () => { if (measure()) { resizers.forEach((f) => f(size)); invalidate(); } };
  window.addEventListener("resize", onDpr);
  let lostTimer = 0;
  const onLost = (e) => {
    e.preventDefault(); lost = true; live = false; cancelAnimationFrame(raf); raf = 0; lastTs = 0;
    el.classList.remove("is-live"); finishTweens();
    if (o.onLost) o.onLost();
    lostTimer = setTimeout(() => { if (lost && !dead && o.onGiveUp) o.onGiveUp(new Error("WebGL context lost")); }, 8000);
  };
  const onRestored = () => { clearTimeout(lostTimer); lost = false; restorers.forEach((f) => f()); dirty = true; if (manual) draw(); else schedule(); };
  canvas.addEventListener("webglcontextlost", onLost);
  canvas.addEventListener("webglcontextrestored", onRestored);
  measure();

  const sub = (set) => (fn) => { set.add(fn); return () => set.delete(fn); };
  return {
    el, canvas, renderer, scene, camera, mode: o.mode, still, size, ready,
    invalidate, tween, finishTweens,
    moving: () => tweens.size > 0,
    onUpdate: sub(updaters), onResize: sub(resizers), onRestore: sub(restorers),
    manual(on) { manual = !!on; if (!manual) { lastTs = 0; if (dirty || tweens.size) schedule(); } else { cancelAnimationFrame(raf); raf = 0; } },
    isManual: () => manual,
    tick(ms = 0) { if (measure()) resizers.forEach((f) => f(size)); step(Math.max(0, ms)); },
    drawNow() { if (measure()) resizers.forEach((f) => f(size)); step(0); },
    info: () => ({ calls: last.calls, triangles: last.triangles, dpr: size.dpr, w: size.w, h: size.h, frames, mode: o.mode }),
    destroy() {
      if (dead) return; dead = true;
      cancelAnimationFrame(raf); clearTimeout(lostTimer); ro.disconnect(); io.disconnect();
      document.removeEventListener("visibilitychange", onVis); window.removeEventListener("resize", onDpr);
      canvas.removeEventListener("webglcontextlost", onLost); canvas.removeEventListener("webglcontextrestored", onRestored);
      tweens.clear(); el.classList.remove("is-live");
      scene.traverse((n) => { if (n.geometry) n.geometry.dispose(); const m = n.material; if (m) (Array.isArray(m) ? m : [m]).forEach((x) => { if (x.map) x.map.dispose(); x.dispose(); }); });
      if (scene.environment) scene.environment.dispose();
      renderer.dispose(); canvas.remove();
    }
  };
}

/* ───────────────────────── textures drawn in code ───────────────────────── */
function canvasOf(w, h) { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; }
/* Radial glow. stops: [[offset 0..1, "rgba(...)"], ...] */
export function glowTexture(stops, sizePx = 128) {
  const c = canvasOf(sizePx, sizePx), g = c.getContext("2d"), r = sizePx / 2;
  const gr = g.createRadialGradient(r, r, 0, r, r, r);
  stops.forEach(([p, col]) => gr.addColorStop(p, col));
  g.fillStyle = gr; g.fillRect(0, 0, sizePx, sizePx);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
/* Free-form alpha texture (contact shadows, light pools). draw(ctx, w, h) paints it. */
export function shadowTexture(draw, w = 256, h = 512) {
  const c = canvasOf(w, h); draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
/* Flat quad on the ground: w across the road (X), l along it (Z). */
export function createGroundDecal(texture, w, l, { additive = false, opacity = 1, color = 0xffffff, order = 3 } = {}) {
  const geo = new THREE.PlaneGeometry(w, l); geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({ map: texture, color, transparent: true, opacity, depthWrite: false, toneMapped: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
  if (additive) mat.defines = { QN_FOG_FADE: "" };
  const m = new THREE.Mesh(geo, mat); m.renderOrder = order; return m;
}
/* Resolves when the listed fonts can be drawn on a canvas (or after 2.5 s, so a blocked font never stalls). */
export function fontsReady(list) {
  if (!document.fonts || !document.fonts.load) return Promise.resolve();
  const all = Promise.all(list.map((f) => document.fonts.load(f).catch(() => null)));
  return Promise.race([all, new Promise((r) => setTimeout(r, 2500))]);
}

/* ───────────────────────── world: sky, haze, light, ground, far band ───────────────────────── */
const ROAD = { half: 4.75, edgeX: 4.3, edgeW: 0.15, shoulder: 6.2, dash: { len: 3, gap: 4.5, w: 0.12, x: 0 }, start: null };

export function createDuskWorld(stage, opts = {}) {
  const { scene, renderer } = stage;
  const o = Object.assign({ fogNear: 14, fogFar: 185, silhouettes: true }, opts);
  const road = Object.assign({}, ROAD, opts.road || {});
  scene.fog = new THREE.Fog(new THREE.Color(SKY.haze), o.fogNear, o.fogFar);

  /* sky dome: always centred on the camera, drawn first */
  const dome = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 3), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthTest: false, depthWrite: false, fog: false,
    vertexShader: /* glsl */`varying vec3 vDir; void main() { vDir = position; vec4 p = projectionMatrix * vec4( mat3( viewMatrix ) * position, 1.0 ); gl_Position = p.xyww; }`,
    fragmentShader: /* glsl */`varying vec3 vDir;\n${SKY_GLSL}\n${NOISE_GLSL}
      void main() {
        vec3 d = normalize( vDir );
        vec3 c = qnSky( d );
        /* thin flat clouds, as in the owner's road illustration: a little lighter than the sky, warmer near the glow */
        float e = degrees( asin( clamp( d.y, - 1.0, 1.0 ) ) ), az = qnAz( d ) * sign( d.x );
        float n = qnNoise( vec2( az * 0.045 + 3.0, e * 0.62 ) ) * 0.62 + qnNoise( vec2( az * 0.13, e * 1.9 + 7.0 ) ) * 0.38;
        float cl = smoothstep( 0.60, 0.80, n ) * smoothstep( 2.2, 5.5, e ) * ( 1.0 - smoothstep( 13.0, 22.0, e ) );
        vec3 cc = mix( QN_S3, QN_MAUVE, 0.35 + 0.45 * exp( - az * az / 1500.0 ) );
        c = mix( c, cc, cl * 0.30 );
        c += ( qnHash( gl_FragCoord.xy ) - 0.5 ) / 255.0;
        gl_FragColor = vec4( c, 1.0 );
      }`
  }));
  dome.frustumCulled = false; dome.renderOrder = -200; scene.add(dome);

  /* three lights (the rest is image-based): cool sky, warm rim from the glow, cool fill from the viewer's side */
  const hemi = new THREE.HemisphereLight(0x8a9bd6, 0x14161c, 0.3);
  const rim = new THREE.DirectionalLight(0xffc7a0, 3.0); rim.position.set(6, 2.4, -10);
  const fill = new THREE.DirectionalLight(0xb4c6ff, 0.45); fill.position.set(-4, 6, 8);
  scene.add(hemi, rim, fill, rim.target, fill.target);

  /* image-based light: a procedural equirect canvas → PMREM. The canvas stores radiance / RANGE. */
  const RANGE = 8;
  function envCanvas() {
    const W = 512, H = 256, c = canvasOf(W, H), g = c.getContext("2d"), im = g.createImageData(W, H), d = im.data;
    for (let j = 0; j < H; j++) {
      const lat = (0.5 - (j + 0.5) / H) * Math.PI, el = lat * 180 / Math.PI, cl = Math.cos(lat);
      for (let i = 0; i < W; i++) {
        const lon = ((i + 0.5) / W - 0.5) * 2 * Math.PI, x = cl * Math.cos(lon), z = cl * Math.sin(lon);
        const az = Math.acos(clamp(-z / Math.max(cl, 1e-5), -1, 1)) * 180 / Math.PI;   // 0 = far end of the road
        let L;
        if (el >= 0) {
          L = skyAt(el, az).map(toLin).map((v) => v * 1.15);
          const glow = Math.exp(-az * az / 1500) * Math.exp(-Math.pow(el / 7, 2));        // the sunset band: bright, warm
          L = [L[0] + 5.2 * glow, L[1] + 2.5 * glow, L[2] + 1.55 * glow];
          const back = Math.max(0, -Math.cos(az * Math.PI / 180) * 0.5 + 0.5);              // blue-hour sky behind the viewer
          const fillL = Math.pow(back, 1.5) * Math.exp(-Math.pow((el - 38) / 34, 2)) * 1.25;
          L = [L[0] + 0.50 * fillL, L[1] + 0.66 * fillL, L[2] + 1.0 * fillL];
          const top = smooth(35, 80, el) * 0.42;                                             // soft light from above
          L = [L[0] + 0.42 * top, L[1] + 0.52 * top, L[2] + 0.8 * top];
          /* one long soft strip high behind the viewer: gives the clearcoat a clean highlight line */
          const strip = Math.exp(-Math.pow((el - 58) / 5, 2)) * smooth(110, 135, az) * 2.4;
          L = [L[0] + 0.8 * strip, L[1] + 0.9 * strip, L[2] + 1.0 * strip];
        } else {
          const hz = skyAt(0, az).map(toLin), k = Math.exp(el / 9);                          // ground: dark asphalt, haze near the horizon
          const warm = Math.exp(-az * az / 1500) * Math.exp(el / 14) * 0.5;
          L = [0.010 + hz[0] * 0.55 * k + 0.9 * warm, 0.012 + hz[1] * 0.55 * k + 0.45 * warm, 0.017 + hz[2] * 0.55 * k + 0.28 * warm];
        }
        const p = (j * W + i) * 4;
        d[p] = Math.round(255 * toSRGB(clamp(L[0] / RANGE))); d[p + 1] = Math.round(255 * toSRGB(clamp(L[1] / RANGE))); d[p + 2] = Math.round(255 * toSRGB(clamp(L[2] / RANGE))); d[p + 3] = 255;
      }
    }
    g.putImageData(im, 0, 0);
    return c;
  }
  let envRT = null;
  function rebuildEnv() {
    const tex = new THREE.CanvasTexture(envCanvas());
    tex.mapping = THREE.EquirectangularReflectionMapping; tex.colorSpace = THREE.SRGBColorSpace;
    const pm = new THREE.PMREMGenerator(renderer);
    const rt = pm.fromEquirectangular(tex);
    pm.dispose(); tex.dispose();
    if (envRT) envRT.dispose();
    envRT = rt; scene.environment = rt.texture; scene.environmentIntensity = RANGE;
  }
  rebuildEnv();
  const offRestore = stage.onRestore(rebuildEnv);

  /* ground: one quad, everything painted in the shader with analytic antialiasing */
  const groundMat = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, fog: false,
    uniforms: {
      uRoad: { value: new THREE.Vector4() }, uDash: { value: new THREE.Vector4() }, uDashTo: { value: 1e6 }, uStart: { value: new THREE.Vector4() },
      uFog: { value: new THREE.Vector2(o.fogNear, o.fogFar) }
    },
    vertexShader: /* glsl */`varying vec3 vW; void main() { vec4 w = modelMatrix * vec4( position, 1.0 ); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */`
      varying vec3 vW;
      uniform vec4 uRoad;   /* asphalt half-width, edge line x, edge line half-width, outer edge of the shoulder */
      uniform vec4 uDash;   /* length, gap, half-width, x (length 0 = no centre line) */
      uniform float uDashTo; /* the centre line exists only beyond this z (first dash starts here) */
      uniform vec4 uStart;  /* z, half-thickness, half-length, on */
      uniform vec2 uFog;
      ${SKY_GLSL}
      ${NOISE_GLSL}
      void main() {
        vec3 V = vW - cameraPosition; float dist = length( V ); vec3 v = V / dist;
        float x = vW.x, z = vW.z, ax = abs( x );
        float wx = max( fwidth( x ), 1e-4 ), wz = max( fwidth( z ), 1e-4 );
        float near = 1.0 - smoothstep( 5.0, 26.0, dist );
        float grain = ( qnNoise( vW.xz * 31.0 ) - 0.5 ) * near;
        float streak = qnNoise( vec2( x * 2.6, z * 0.19 ) );
        float patchy = qnNoise( vW.xz * 0.12 + 3.7 );
        /* asphalt: token --asfalt in the wheel paths, a little lighter and bluer elsewhere */
        vec3 asph = mix( vec3( 0.068, 0.080, 0.112 ), vec3( 0.108, 0.124, 0.170 ), 0.22 + 0.42 * patchy + 0.30 * streak );
        asph *= 1.0 + 0.26 * grain;
        /* paint */
        float edge = qnBand( ax - uRoad.y, uRoad.z, wx );
        float dash = 0.0;
        if ( uDash.x > 0.0 ) {
          float P = uDash.x + uDash.y, zz = min( uDashTo, 4000.0 * P ) - z;
          dash = ( qnPulse( max( zz + 0.5 * wz, 0.0 ), P, uDash.x ) - qnPulse( max( zz - 0.5 * wz, 0.0 ), P, uDash.x ) ) / wz * qnBand( x - uDash.w, uDash.z, wx );
        }
        float start = uStart.w * qnBand( z - uStart.x, uStart.y, wz ) * qnBand( x, uStart.z, wx );
        float wear = 0.80 + 0.20 * qnNoise( vW.xz * 5.0 ) - 0.25 * near * qnNoise( vW.xz * 23.0 );
        vec3 paint = vec3( 0.70, 0.725, 0.78 ) * wear;
        vec3 col = mix( asph, paint, clamp( max( edge, dash ) * 0.92, 0.0, 1.0 ) );
        col = mix( col, vec3( 0.86, 0.875, 0.90 ) * ( 0.88 + 0.12 * wear ), start );
        /* shoulder and field */
        float sh = smoothstep( uRoad.x - 0.06 - wx, uRoad.x + 0.06 + wx, ax + ( qnNoise( vec2( z * 0.8, 1.0 ) ) - 0.5 ) * 0.14 );
        float fl = smoothstep( uRoad.w - 0.35, uRoad.w + 0.35, ax + ( qnNoise( vec2( z * 0.3, 9.0 ) ) - 0.5 ) * 0.7 );
        vec3 gravel = vec3( 0.135, 0.140, 0.172 ) * ( 0.84 + 0.34 * qnNoise( vW.xz * 8.0 ) * near + 0.16 * patchy );
        float rp = x / 0.96, rw = fwidth( rp ), rows = 0.5 + 0.5 * cos( 6.2832 * rp ), rf = 1.0 - smoothstep( 0.22, 0.7, rw );
        float boll = step( 0.86, qnHash( floor( vec2( rp, z * 3.2 ) ) ) ) * smoothstep( 0.55, 0.9, rows ) * ( 1.0 - smoothstep( 0.05, 0.3, max( rw, fwidth( z * 3.2 ) ) ) );
        vec3 field = mix( vec3( 0.047, 0.066, 0.098 ), vec3( 0.078, 0.108, 0.132 ), ( rows * rf + 0.5 * ( 1.0 - rf ) ) * ( 0.75 + 0.5 * patchy ) );
        field = mix( field, vec3( 0.52, 0.56, 0.66 ), boll * 0.55 );
        col = mix( col, gravel, sh ); col = mix( col, field, fl );
        /* the sky on the road: asphalt shines toward the glow at grazing angles */
        float fres = pow( 1.0 - clamp( - v.y, 0.0, 1.0 ), 5.0 );
        float gloss = mix( 0.52 * ( 0.72 + 0.56 * streak ), 0.12, sh ); gloss = mix( gloss, 0.05, fl );
        vec3 refl = qnSky( normalize( vec3( v.x, - v.y * 1.6 + 0.010, v.z ) ) );
        col = mix( col, refl, fres * gloss );
        /* haze */
        col = mix( col, qnHorizon( v ), qnFog( dist, uFog.x, uFog.y ) );
        col += ( qnHash( gl_FragCoord.xy ) - 0.5 ) / 255.0;
        gl_FragColor = vec4( col, 1.0 );
      }`
  });
  const groundGeo = new THREE.PlaneGeometry(4000, 4000); groundGeo.rotateX(-Math.PI / 2);
  const ground = new THREE.Mesh(groundGeo, groundMat); ground.frustumCulled = false; ground.renderOrder = -100; scene.add(ground);
  function setRoad(r) {
    Object.assign(road, r);
    groundMat.uniforms.uRoad.value.set(road.half, road.edgeX, road.edgeW / 2, road.shoulder);
    const d = road.dash; groundMat.uniforms.uDash.value.set(d ? d.len : 0, d ? d.gap : 1, d ? d.w / 2 : 0, d ? d.x : 0);
    groundMat.uniforms.uDashTo.value = d && d.to != null ? d.to : 1e6;
    const s = road.start; groundMat.uniforms.uStart.value.set(s ? s.z : 0, s ? s.w / 2 : 0, s ? s.half : 0, s ? 1 : 0);
    stage.invalidate();
  }
  setRoad({});

  /* far band: poplars, low buildings, lamp posts, a few warm lights. Real geometry, 2 draw calls. */
  let band = null;
  if (o.silhouettes) { band = silhouetteBand(stage); scene.add(band.mesh, band.lights); }

  return {
    ground, dome, lights: { hemi, rim, fill }, road, setRoad, rebuildEnv,
    setFog(near, far) { scene.fog.near = near; scene.fog.far = far; groundMat.uniforms.uFog.value.set(near, far); stage.invalidate(); },
    dispose() { offRestore(); if (envRT) envRT.dispose(); }
  };
}

function silhouetteBand(stage) {
  const R = 620, r = rng(20261222), pos = [], col = [], lp = [], ls = [];
  const dark = rgb01("#141a31");
  const at = (az, t, y, dist) => { const a = az * Math.PI / 180, d = dist || R; return [d * Math.sin(a) + t * Math.cos(a), y, -d * Math.cos(a) + t * Math.sin(a)]; };
  /* polygon given in (tangent metres, height metres); alpha grows out of the ground mist */
  function poly(az, pts, alpha, dist) {
    const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length, cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
    const push = (p) => { pos.push(...at(az, p[0], p[1], dist)); col.push(dark[0], dark[1], dark[2], alpha * smooth(0.0, 5.0, p[1] + 0.6)); };
    for (let i = 0; i < pts.length; i++) { push([cx, cy]); push(pts[i]); push(pts[(i + 1) % pts.length]); }
  }
  const poplar = (az, h, w, a, d) => poly(az, [[-0.26 * w, 0], [0.26 * w, 0], [0.5 * w, 0.34 * h], [0.4 * w, 0.7 * h], [0.12 * w, 0.95 * h], [0, h], [-0.12 * w, 0.95 * h], [-0.4 * w, 0.7 * h], [-0.5 * w, 0.34 * h]], a, d);
  const tree = (az, h, w, a, d) => { const p = []; for (let i = 0; i < 10; i++) { const t = i / 10 * 2 * Math.PI; p.push([Math.cos(t) * w * 0.5 * (0.85 + 0.3 * r()), h * 0.55 + Math.sin(t) * h * 0.45]); } poly(az, p, a, d); poly(az, [[-0.07 * w, 0], [0.07 * w, 0], [0.07 * w, h * 0.3], [-0.07 * w, h * 0.3]], a, d); };
  const box = (az, w, h, a, d, t0 = 0) => poly(az, [[t0 - w / 2, 0], [t0 + w / 2, 0], [t0 + w / 2, h], [t0 - w / 2, h]], a, d);
  const light = (az, t, y, s, d) => { lp.push(...at(az, t, y, d)); ls.push(s); };
  const clear = (az) => Math.abs(az) > 1.5;     // the road corridor stays open
  /* far, pale layer first (drawn first), then the nearer, darker one */
  for (let i = 0; i < 80; i++) {
    const az0 = (r() * 2 - 1) * 180, d = R * 1.45, n = 2 + Math.floor(r() * 7), step = (9 + r() * 6) / d * 180 / Math.PI;
    for (let k = 0; k < n; k++) {
      const az = az0 + k * step; if (!clear(az)) continue;
      if (r() < 0.75) poplar(az, 19 + r() * 14, 6 + r() * 3, 0.4, d); else tree(az, 12 + r() * 7, 18 + r() * 12, 0.4, d);
    }
  }
  for (let i = 0; i < 70; i++) {
    let az = (r() * 2 - 1) * 180; if (!clear(az)) continue;
    const kind = r(), a = 0.82;
    if (kind < 0.55) {              // a row of poplars
      const n = 3 + Math.floor(r() * 8), step = (7 + r() * 5) / R * 180 / Math.PI;
      for (let k = 0; k < n; k++) { const z = az + k * step; if (clear(z)) poplar(z, 17 + r() * 12, 5 + r() * 2.2, a); }
    } else if (kind < 0.8) {       // low buildings, some with a lit window
      const n = 1 + Math.floor(r() * 3);
      for (let k = 0; k < n; k++) {
        const w = 22 + r() * 46, h = 6 + r() * 8, z = az + k * (w + 6) / R * 180 / Math.PI; if (!clear(z)) continue;
        box(z, w, h, a); if (r() < 0.5) box(z, w * 0.4, h + 3 + r() * 3, a, R, (r() - 0.5) * w * 0.4);
        if (r() < 0.7) light(z, (r() - 0.5) * w * 0.7, h * (0.35 + r() * 0.3), 0.8 + r() * 0.6);
      }
    } else if (kind < 0.93) {      // lamp posts along a far road
      const n = 3 + Math.floor(r() * 5), step = 46 / R * 180 / Math.PI;
      for (let k = 0; k < n; k++) { const z = az + k * step; if (!clear(z)) continue; box(z, 0.9, 12, a); box(z, 5.5, 0.7, a, R, 2.3); poly(z, [[-0.4, 11.3], [5, 11.3], [5, 12], [-0.4, 12]], a); light(z, 4.6, 11.4, 1.5); }
    } else tree(az, 10 + r() * 7, 16 + r() * 12, a);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 4));
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide }));
  mesh.frustumCulled = false; mesh.renderOrder = -150;
  const lg = new THREE.BufferGeometry();
  lg.setAttribute("position", new THREE.Float32BufferAttribute(lp, 3));
  lg.setAttribute("aSize", new THREE.Float32BufferAttribute(ls, 1));
  const lights = new THREE.Points(lg, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    uniforms: { uPx: { value: 1 } },
    vertexShader: /* glsl */`attribute float aSize; uniform float uPx; void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); gl_PointSize = aSize * uPx; }`,
    fragmentShader: /* glsl */`void main() { float d = length( gl_PointCoord - 0.5 ) * 2.0; float a = exp( - d * d * 5.0 ) * ( 1.0 - smoothstep( 0.8, 1.0, d ) ); gl_FragColor = vec4( vec3( 1.0, 0.80, 0.52 ) * a, 1.0 ); }`
  }));
  lights.frustumCulled = false; lights.renderOrder = -149;
  const px = () => { lights.material.uniforms.uPx.value = stage.size.dpr * Math.max(3.2, stage.size.h / 150); };
  px(); stage.onResize(px);
  return { mesh, lights };
}

/* ───────────────────────── the Cobalt ───────────────────────── */
function mergeMeshes(list) {
  let nv = 0, ni = 0;
  list.forEach((m) => { nv += m.geometry.attributes.position.count; ni += m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count; });
  const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), I = new Uint32Array(ni), v = new THREE.Vector3(), nm = new THREE.Matrix3();
  let vo = 0, io = 0;
  list.forEach((m) => {
    const g = m.geometry, p = g.attributes.position, n = g.attributes.normal; nm.getNormalMatrix(m.matrixWorld);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); P.set([v.x, v.y, v.z], (vo + i) * 3);
      v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); N.set([v.x, v.y, v.z], (vo + i) * 3);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) I[io + i] = g.index.getX(i) + vo; else for (let i = 0; i < p.count; i++) I[io + i] = vo + i;
    vo += p.count; io += g.index ? g.index.count : p.count;
  });
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(P, 3)); out.setAttribute("normal", new THREE.BufferAttribute(N, 3)); out.setIndex(new THREE.BufferAttribute(I, 1));
  out.computeBoundingSphere(); out.computeBoundingBox();
  return out;
}

export async function loadCobalt() {
  const gltf = await new GLTFLoader().loadAsync(asset("3d/cobalt.glb"));
  const root = gltf.scene;
  root.traverse((n) => { if (n.name.startsWith("cobalt")) n.scale.setScalar(1); });   // the file is scaled for an old viewer: back to metres
  root.updateMatrixWorld(true);

  const mats = {
    paint: new THREE.MeshPhysicalMaterial({ color: 0xf1f2f0, roughness: 0.5, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.7 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x05080e, roughness: 0.05, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 2.2 }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x0b0b0d, roughness: 0.92, envMapIntensity: 0.6 }),
    trim: new THREE.MeshStandardMaterial({ color: 0x0c0e12, roughness: 0.58, envMapIntensity: 0.8 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xd2d8e0, roughness: 0.17, metalness: 1, envMapIntensity: 1.25 }),
    headlight: new THREE.MeshPhysicalMaterial({ color: 0x9aa7ba, roughness: 0.14, metalness: 0.65, clearcoat: 1, emissive: 0xffe2b8, emissiveIntensity: 0.55 }),
    lens: new THREE.MeshBasicMaterial({ color: 0xfff4dc, toneMapped: false }),
    lens_rear: new THREE.MeshStandardMaterial({ color: 0xc4c9d0, roughness: 0.22 }),
    plate: new THREE.MeshStandardMaterial({ color: 0xf4f5f3, roughness: 0.5 }),
    taillight: new THREE.MeshStandardMaterial({ color: 0x4a0406, emissive: 0xff1c1c, emissiveIntensity: 1.5, roughness: 0.35 })
  };
  const under = (n, name) => { for (let p = n; p; p = p.parent) if (p.name === name) return true; return false; };
  const wheelOf = (n) => { for (let p = n; p; p = p.parent) if (/^wheel-/.test(p.name)) return p; return null; };
  const groups = {}, wheelNodes = [];
  const lampSum = { head: new THREE.Vector3(), headN: 0, tail: new THREE.Vector3(), tailN: 0 };
  root.traverse((n) => {
    if (/^wheel-/.test(n.name)) wheelNodes.push(n);
    if (!n.isMesh) return;
    let key = n.material.name;
    if (key === "lens" && under(n, "taillights")) key = "lens_rear";
    if (!mats[key]) key = "trim";
    n.userData.key = key;
    if (wheelOf(n)) return;
    (groups[key] = groups[key] || []).push(n);
    if (key === "lens" || key === "taillight") {     // lamp centres on the +x side, for the glows
      const p = n.geometry.attributes.position, v = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(n.matrixWorld); if (v.x > 0) { if (key === "lens") { lampSum.head.add(v); lampSum.headN++; } else { lampSum.tail.add(v); lampSum.tailN++; } } }
    }
  });
  const body = Object.keys(groups).map((k) => ({ key: k, geo: mergeMeshes(groups[k]) }));
  const head = lampSum.headN ? lampSum.head.divideScalar(lampSum.headN) : new THREE.Vector3(0.68, 0.72, 1.97);
  const tail = lampSum.tailN ? lampSum.tail.divideScalar(lampSum.tailN) : new THREE.Vector3(0.7, 0.89, -2.03);
  const bb = new THREE.Box3().setFromObject(root), dim = bb.getSize(new THREE.Vector3());

  const lampGlow = glowTexture([[0, "rgba(255,246,226,1)"], [0.09, "rgba(255,238,206,0.72)"], [0.22, "rgba(255,226,182,0.2)"], [0.5, "rgba(255,214,160,0.05)"], [1, "rgba(255,210,150,0)"]]);
  const tailGlow = glowTexture([[0, "rgba(255,70,60,0.9)"], [0.25, "rgba(255,40,40,0.28)"], [1, "rgba(255,30,30,0)"]]);
  /* contact shadow: a tight dark core under the body, darker under the four wheels, a wide soft skirt */
  const shadow = shadowTexture((g, w, h) => {
    g.filter = "blur(30px)"; g.fillStyle = "rgba(0,0,0,0.62)"; g.beginPath(); g.roundRect(w * 0.20, h * 0.11, w * 0.60, h * 0.78, 40); g.fill();
    g.filter = "blur(11px)"; g.fillStyle = "rgba(0,0,0,0.80)"; g.beginPath(); g.roundRect(w * 0.27, h * 0.15, w * 0.46, h * 0.70, 26); g.fill();
    g.filter = "blur(6px)"; g.fillStyle = "rgba(0,0,0,0.9)";
    [[0.29, 0.303], [0.71, 0.303], [0.29, 0.715], [0.71, 0.715]].forEach(([x, y]) => { g.beginPath(); g.ellipse(w * x, h * y, w * 0.062, h * 0.058, 0, 0, 7); g.fill(); });
    g.filter = "none";
  });
  /* headlight pools on the asphalt: a hot spot under each lamp and a long soft lobe ahead; zero at every edge */
  const pool = shadowTexture((g, w, h) => {
    const blob = (cx, cy, rx, ry, stops) => {
      const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1); stops.forEach(([p, c]) => gr.addColorStop(p, c));
      g.save(); g.translate(cx, cy); g.scale(rx, ry); g.fillStyle = gr; g.fillRect(-1, -1, 2, 2); g.restore();
    };
    g.globalCompositeOperation = "lighter";
    [0.37, 0.63].forEach((x) => {
      blob(w * x, h * 0.48, w * 0.32, h * 0.47, [[0, "rgba(255,226,186,0.26)"], [0.5, "rgba(255,222,178,0.11)"], [1, "rgba(255,218,170,0)"]]);
      blob(w * x, h * 0.80, w * 0.21, h * 0.15, [[0, "rgba(255,236,204,0.42)"], [0.5, "rgba(255,230,192,0.15)"], [1, "rgba(255,226,184,0)"]]);
    });
  }, 256, 512);

  return function make() {
    const group = new THREE.Group(); group.name = "cobalt";
    body.forEach(({ key, geo }) => { const m = new THREE.Mesh(geo, mats[key]); m.name = "cobalt-" + key; group.add(m); });
    const wheels = wheelNodes.map((src) => { const w = src.clone(true); w.traverse((n) => { if (n.isMesh) n.material = mats[n.userData.key]; }); group.add(w); return w; });
    const sh = createGroundDecal(shadow, dim.x * 1.72, dim.z * 1.42, { opacity: 0.92, order: 2 }); sh.position.y = 0.004; group.add(sh);
    const beam = createGroundDecal(pool, 6.6, 10, { additive: true, opacity: 1, order: 4 }); beam.position.set(0, 0.006, dim.z / 2 + 4.25); beam.rotation.y = Math.PI; group.add(beam);
    const glows = [];
    const sprite = (tex, x, y, z, s, op) => { const mt = new THREE.SpriteMaterial({ map: tex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: op, toneMapped: false }); mt.defines = { QN_FOG_FADE: "" }; const sp = new THREE.Sprite(mt); sp.position.set(x, y, z); sp.scale.setScalar(s); sp.renderOrder = 10; sp.userData.op = op; group.add(sp); glows.push(sp); return sp; };
    [1, -1].forEach((s) => { sprite(lampGlow, s * head.x, head.y, head.z + 0.06, 0.85, 1).userData.axis = [s * 0.45, 1]; sprite(tailGlow, s * tail.x, tail.y, tail.z - 0.05, 0.7, 0.8).userData.axis = [s * 0.45, -1]; });
    let angle = 0, glow = 1;
    const axis = new THREE.Vector3(), toEye = new THREE.Vector3();
    glows.forEach((sp) => { sp.onBeforeRender = (r, sc, camera) => {      // a lamp shines along its axis: seen from the side its glare is weaker
      axis.set(sp.userData.axis[0], 0, sp.userData.axis[1]).transformDirection(group.matrixWorld);
      toEye.setFromMatrixPosition(sp.matrixWorld).sub(camera.position).negate().normalize();
      sp.material.opacity = sp.userData.op * glow * lerp(0.35, 1, smooth(0.45, 0.95, axis.dot(toEye)));
    }; });
    return {
      group, wheels, size: { length: dim.z, width: dim.x, height: dim.y }, lamps: { head, tail },
      roll(dz) { angle += dz / 0.316; wheels.forEach((w) => { w.rotation.x = angle; }); },
      setGlow(k) { glow = k; beam.material.opacity = k; }
    };
  };
}

/* ───────────────────────── slab lane ───────────────────────── */
export function createSlabLane(opts = {}) {
  const o = Object.assign({ x: 0, z0: 0, pitch: 0.7, gap: 0.16, width: 1.5, max: 120, color: "#4d97ee", offColor: "#252e52", off: 0,
    yearEvery: 0, markColor: token("--chiziq", "#f4c20d"), markLeft: 0, markRight: 0, markW: 0.1, y: 0.008 }, opts);
  const ext = Math.max(o.markLeft, o.markRight, 0.9);          // room for the light that spills onto the asphalt
  const len = o.max * o.pitch + 1.2;
  const geo = new THREE.PlaneGeometry(o.width + 2 * ext, len); geo.rotateX(-Math.PI / 2); geo.translate(0, 0, -len / 2 + 0.6);
  const values = { count: 0, from: 0, to: 0, tail: 0 };
  const mat = new THREE.ShaderMaterial({
    transparent: true, premultipliedAlpha: true, depthWrite: false, fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      uDim: { value: new THREE.Vector4(o.pitch, o.gap, o.width / 2, o.max) },
      uState: { value: new THREE.Vector4(0, 0, 0, 0) },            // count, from, to, tail
      uColor: { value: new THREE.Vector3(...rgb01(o.color)) },
      uOff: { value: new THREE.Vector4(...rgb01(o.offColor), o.off) },
      uMark: { value: new THREE.Vector4(o.yearEvery, o.markW / 2, o.markLeft, o.markRight) },
      uMarkColor: { value: new THREE.Vector3(...rgb01(o.markColor)) }
    }]),
    vertexShader: /* glsl */`
      varying vec2 vL; varying vec3 vV;
      #include <fog_pars_vertex>
      void main() {
        vL = vec2( position.x, - position.z );
        vec4 w = modelMatrix * vec4( position, 1.0 ); vV = w.xyz - cameraPosition;
        vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      varying vec2 vL; varying vec3 vV;
      uniform vec4 uDim; uniform vec4 uState; uniform vec3 uColor; uniform vec4 uOff; uniform vec4 uMark; uniform vec3 uMarkColor;
      ${SKY_GLSL}
      #include <fog_pars_fragment>
      ${NOISE_GLSL}
      /* length of slab surface between 0 and x; slabs exist up to n (the last one is fractional) */
      float slabInt( float x, float n ) {
        float P = uDim.x, g = uDim.y, L = P - g, fl = floor( n );
        float xe = fl * P + 0.5 * g + L * ( n - fl );
        x = clamp( x, 0.0, xe );
        float c = floor( x / P );
        return c * L + clamp( x - c * P - 0.5 * g, 0.0, L );
      }
      float cover( float a, float b, float n ) { return ( slabInt( b, n ) - slabInt( a, n ) ) / max( b - a, 1e-5 ); }
      void main() {
        float P = uDim.x, g = uDim.y, L = P - g, hw = uDim.z;
        float u = vL.x, v = vL.y;
        float wu = max( fwidth( u ), 1e-4 ), wv = max( fwidth( v ), 1e-4 );
        float across = qnBand( u, hw, wu );
        float n = min( uState.x, uDim.w );
        float a = v - 0.5 * wv, b = v + 0.5 * wv;
        float all = cover( a, b, n ) * across;                                         /* any slab */
        float lit = max( cover( a, b, min( n, uState.z ) ) - cover( a, b, min( n, uState.y ) ), 0.0 ) * across;
        float off = max( all - lit, 0.0 ) * uOff.w;
        /* how the slab is lit inside: a brighter far rim, a soft sheen, one in a few a touch dimmer. Fades to a flat tone far away. */
        float cell = floor( v / P ), fv = ( v - cell * P - 0.5 * g ) / L;
        float detail = 1.0 - smoothstep( 0.12, 0.45, wv / P );
        float rim = smoothstep( 0.80, 0.99, fv ) * 0.55 + smoothstep( 0.86, 1.0, abs( u ) / hw ) * 0.30;
        float tone = 0.93 + 0.07 * qnHash( vec2( cell, 3.0 ) ) - 0.10 * ( 1.0 - fv ) + 0.05 * qnNoise( vL * 9.0 );
        vec3 face = uColor * mix( 1.0, tone, detail );
        face = mix( face, vec3( 1.0 ), rim * detail * 0.38 );
        vec3 view = normalize( vV );
        float fres = pow( 1.0 - clamp( - view.y, 0.0, 1.0 ), 5.0 );
        face = mix( face, qnSky( normalize( vec3( view.x, - view.y * 1.6 + 0.01, view.z ) ) ), fres * 0.30 );
        /* the far end can dissolve (more slabs than the lane shows) */
        float tailFade = 1.0 - uState.w * smoothstep( 0.72, 1.0, v / ( uDim.w * P ) );
        lit *= tailFade;
        /* light spilled on the asphalt next to and between the slabs */
        float near = cover( v - 0.55, v + 0.55, min( n, uState.z ) ) - cover( v - 0.55, v + 0.55, min( n, uState.y ) );
        float du = max( abs( u ) - hw, 0.0 );
        float spill = max( near, 0.0 ) * tailFade * ( exp( - du / 0.16 ) * 0.36 + exp( - du / 0.55 ) * 0.14 ) * ( 1.0 - 0.75 * all );
        /* a painted line after every full group of slabs that is lit */
        float mark = 0.0;
        if ( uMark.x > 0.0 ) {
          float Y = uMark.x * P, k = floor( v / Y + 0.5 );
          float on = step( 0.5, k ) * step( k * uMark.x, min( n, uState.z ) + 1e-3 ) * step( uState.y, k * uMark.x - 0.5 );
          mark = on * qnBand( v - k * Y, uMark.y, wv ) * qnBand( u - 0.5 * ( uMark.w - uMark.z ), hw + 0.5 * ( uMark.w + uMark.z ), wu );
        }
        vec3 slab = face * lit + uOff.rgb * off;
        float alpha = clamp( lit + off, 0.0, 1.0 );
        vec3 paint = uMarkColor * ( 0.86 + 0.14 * qnNoise( vL * 14.0 ) );
        vec3 col = slab * ( 1.0 - mark ) + paint * mark; alpha = alpha * ( 1.0 - mark ) + mark;
        /* haze: surfaces go to the horizon colour, spilled light just fades */
        #ifdef USE_FOG
          float f = qnFog( vFogDepth, fogNear, fogFar );
          col = mix( col, qnHorizon( normalize( vQnDir ) ) * alpha, f );
          spill *= 1.0 - f;
        #endif
        gl_FragColor = vec4( col + uColor * spill, alpha );
      }`
  });
  const mesh = new THREE.Mesh(geo, mat); mesh.position.set(o.x, o.y, o.z0); mesh.renderOrder = 1; mesh.frustumCulled = false;
  return {
    mesh, values, opts: o,
    set(v) { Object.assign(values, v); mat.uniforms.uState.value.set(values.count, values.from, values.to, values.tail); },
    endZ(n) { const fl = Math.floor(n); return o.z0 - (fl * o.pitch + (n > fl ? 0.5 * o.gap + (o.pitch - o.gap) * (n - fl) : -0.5 * o.gap)); }
  };
}

/* ───────────────────────── stencil texts on the asphalt ───────────────────────── */
export function createGroundLabels(stage, opts = {}) {
  const o = Object.assign({ max: 10, color: token("--chiziq", "#f4c20d"), font: "800 100px 'Sofia Sans Extra Condensed', 'Arial Narrow', sans-serif", y: 0.012 }, opts);
  const CW = 384, CH = 192, c = canvasOf(CW, CH * o.max), g = c.getContext("2d");
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = Math.min(8, stage.renderer.capabilities.getMaxAnisotropy());
  const pos = new Float32Array(o.max * 12), uv = new Float32Array(o.max * 8), col = new Float32Array(o.max * 16), idx = [];
  const rgb = rgb01(o.color);
  for (let i = 0; i < o.max; i++) {
    idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3);
    const v0 = 1 - (i * CH + 6) / (CH * o.max), v1 = 1 - ((i + 1) * CH - 6) / (CH * o.max);
    uv.set([0, v1, 1, v1, 0, v0, 1, v0], i * 8);
    for (let k = 0; k < 4; k++) col.set([rgb[0], rgb[1], rgb[2], 0], i * 16 + k * 4);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 4)); geo.setIndex(idx); geo.setDrawRange(0, 0);
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, vertexColors: true, transparent: true, depthWrite: false, toneMapped: false }));
  mesh.frustumCulled = false; mesh.renderOrder = 1.5;
  let items = [], token_ = 0;
  function paint() {
    g.clearRect(0, 0, CW, c.height);
    g.font = o.font; g.textAlign = "center"; g.textBaseline = "alphabetic"; g.fillStyle = "#fff";
    const widest = Math.max(1, ...items.map((it) => g.measureText(it.text).width)), fit = Math.min((CH - 28) / 74, (CW - 26) / widest);   // 74 = cap height at 100 px
    const rnd = rng(77);
    items.forEach((it, i) => {
      g.save(); g.translate(CW / 2, i * CH + CH / 2); g.scale(fit, fit * 1.0);
      const m = g.measureText(it.text), asc = m.actualBoundingBoxAscent || 70, desc = m.actualBoundingBoxDescent || 0;
      g.fillText(it.text, 0, (asc - desc) / 2); g.restore();
      /* worn paint: small bites out of the letters */
      g.save(); g.globalCompositeOperation = "destination-out";
      for (let k = 0; k < 90; k++) { g.globalAlpha = 0.25 + rnd() * 0.5; const s = 1 + rnd() * 3.5; g.fillRect(rnd() * CW, i * CH + rnd() * CH, s * (1 + rnd() * 3), s); }
      g.restore();
    });
    tex.needsUpdate = true;
  }
  function set(list) {
    items = list.slice(0, o.max);
    items.forEach((it, i) => {
      const x0 = it.x - it.w / 2, x1 = it.x + it.w / 2, zn = it.z + it.l / 2, zf = it.z - it.l / 2;   // text reads from the start line: top = far
      pos.set([x0, o.y, zn, x1, o.y, zn, x0, o.y, zf, x1, o.y, zf], i * 12);
    });
    geo.attributes.position.needsUpdate = true; geo.setDrawRange(0, items.length * 6);
    paint(); stage.invalidate();
    const mine = ++token_;
    if (!(document.fonts && document.fonts.check && document.fonts.check(o.font)))      // the web font is still on its way: paint again when it lands
      fontsReady([o.font]).then(() => { if (mine === token_) { paint(); stage.invalidate(); } });
  }
  function setAlpha(i, a) {
    if (i >= o.max || col[i * 16 + 3] === a) return;
    for (let k = 0; k < 4; k++) col[i * 16 + k * 4 + 3] = a;
    geo.attributes.color.needsUpdate = true;
  }
  return { mesh, set, setAlpha, get count() { return items.length; } };
}

/* ───────────────────────── backlit board on short legs ───────────────────────── */
export function createLightbox(stage, opts = {}) {
  const o = Object.assign({ width: 3.2, height: 1.6, legs: 0.55, depth: 0.16, image: null, face: token("--belgi", "#f4f5f3") }, opts);
  const group = new THREE.Group(); group.name = "lightbox";
  const c = canvasOf(1024, Math.round(1024 * o.height / o.width)), g = c.getContext("2d");
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = Math.min(8, stage.renderer.capabilities.getMaxAnisotropy());
  function paint(img) {
    const w = c.width, h = c.height, gr = g.createRadialGradient(w / 2, h * 0.52, h * 0.1, w / 2, h * 0.52, w * 0.62);
    gr.addColorStop(0, o.face); gr.addColorStop(1, "#d3d9e4");                     // the lamps behind the face are a little brighter in the middle
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    if (img) { const s = Math.min(w * 0.93 / img.width, h * 0.93 / img.height), iw = img.width * s, ih = img.height * s; g.drawImage(img, (w - iw) / 2, (h - ih) / 2 + h * 0.01, iw, ih); }
    tex.needsUpdate = true; stage.invalidate();
  }
  paint(null);
  const cy = o.legs + o.height / 2;
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(o.width, o.height), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  panel.position.set(0, cy, o.depth / 2 + 0.004); group.add(panel);
  const parts = [new THREE.BoxGeometry(o.width + 0.14, o.height + 0.14, o.depth).translate(0, cy, 0)];
  [-1, 1].forEach((s) => parts.push(new THREE.BoxGeometry(0.09, o.legs, 0.09).translate(s * (o.width / 2 - 0.34), o.legs / 2, 0)));
  const tmp = parts.map((geo) => { const m = new THREE.Mesh(geo); m.updateMatrixWorld(); return m; });
  const frame = new THREE.Mesh(mergeMeshes(tmp), new THREE.MeshStandardMaterial({ color: 0x10131b, roughness: 0.55, metalness: 0.35 }));
  parts.forEach((p) => p.dispose()); group.add(frame);
  /* light around the box (behind it, so only the halo shows) and on the asphalt in front of it */
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(o.width * 1.9, o.height * 2.5), new THREE.MeshBasicMaterial({
    map: glowTexture([[0, "rgba(214,224,246,0.55)"], [0.5, "rgba(200,212,240,0.22)"], [1, "rgba(190,200,235,0)"]]), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false }));
  halo.material.defines = { QN_FOG_FADE: "" }; halo.position.set(0, cy, -o.depth / 2 - 0.02); halo.renderOrder = 9; group.add(halo);
  const poolTex = shadowTexture((x, w, h) => {      // half an ellipse of light in front of the face, zero at every edge
    const gr = x.createRadialGradient(0, 0, 0, 0, 0, 1);
    gr.addColorStop(0, "rgba(206,216,240,0.50)"); gr.addColorStop(0.3, "rgba(196,208,236,0.22)"); gr.addColorStop(0.7, "rgba(190,200,230,0.05)"); gr.addColorStop(1, "rgba(190,200,230,0)");
    x.save(); x.translate(w / 2, 0); x.scale(w / 2, h); x.fillStyle = gr; x.fillRect(-1, 0, 2, 1); x.restore();
  }, 256, 256);
  const pool = createGroundDecal(poolTex, o.width * 1.7, 3.6, { additive: true, opacity: 0.42, order: 4 });
  pool.position.set(0, 0.006, o.depth / 2 + 1.8); group.add(pool);
  const shTex = shadowTexture((x, w, h) => { x.filter = "blur(14px)"; x.fillStyle = "rgba(0,0,0,0.8)"; x.beginPath(); x.roundRect(w * 0.1, h * 0.3, w * 0.8, h * 0.4, 20); x.fill(); x.filter = "none"; }, 256, 128);
  const sh = createGroundDecal(shTex, o.width * 1.15, 1.5, { opacity: 0.85, order: 2 }); sh.position.set(0, 0.004, -0.05); group.add(sh);
  if (o.image) {
    const img = new Image(); img.decoding = "async";
    img.onload = () => paint(img); img.src = asset(o.image);
  }
  return { group, panel, pool, size: { width: o.width + 0.14, height: o.legs + o.height + 0.07 } };
}

/* ───────────────────────── camera poses ─────────────────────────
   pose = { p, q, f: [l, r, t, b] }: position, orientation and the frustum at unit distance, so a pose can
   also hold an off-centre crop (the poster crop) and two poses can be mixed. */
export function lookPose(position, target, fov, aspect) {
  const m = new THREE.Matrix4().lookAt(position, target, new THREE.Vector3(0, 1, 0));
  const t = Math.tan(fov * Math.PI / 360);
  return { p: position.clone(), q: new THREE.Quaternion().setFromRotationMatrix(m), f: [-t * aspect, t * aspect, t, -t] };
}
export function mixPose(out, a, b, k) {
  out.p.lerpVectors(a.p, b.p, k); out.q.slerpQuaternions(a.q, b.q, k);
  for (let i = 0; i < 4; i++) out.f[i] = lerp(a.f[i], b.f[i], k);
  return out;
}
/* Like mixPose, but the camera keeps aiming at a point that travels from a's aim to b's aim (da and db
   metres along each view axis), so a subject near those two points stays in the frame all the way.
   lift raises the path in the middle. Both poses must be free of roll (lookPose and fitPose are). */
const _aimA = new THREE.Vector3(), _aimB = new THREE.Vector3(), _aimM = new THREE.Matrix4(), _aimUp = new THREE.Vector3(0, 1, 0);
export function aimPose(out, a, b, k, da, db, lift = 0) {
  _aimA.set(0, 0, -1).applyQuaternion(a.q).multiplyScalar(da).add(a.p);
  _aimB.set(0, 0, -1).applyQuaternion(b.q).multiplyScalar(db).add(b.p);
  out.p.lerpVectors(a.p, b.p, k); out.p.y += lift;
  out.q.setFromRotationMatrix(_aimM.lookAt(out.p, _aimA.lerp(_aimB, k), _aimUp));
  for (let i = 0; i < 4; i++) out.f[i] = lerp(a.f[i], b.f[i], k);
  return out;
}
export function applyPose(camera, pose) {
  const n = camera.near, f = camera.far;
  camera.position.copy(pose.p); camera.quaternion.copy(pose.q);
  camera.projectionMatrix.makePerspective(pose.f[0] * n, pose.f[1] * n, pose.f[2] * n, pose.f[3] * n, n, f);
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  camera.updateMatrixWorld(true);
}
/* A camera with a fixed direction (yaw: + turns left, pitch: + looks down, degrees) placed so that every
   point lies inside the safe rect (NDC: x0, x1, y0, y1 in -1..1). The content is fitted tight across the
   width and stands on the bottom edge; if it would be too tall it is fitted to the height instead. */
export function fitPose({ points, yaw = 0, pitch = 10, fov = 30, aspect = 2, safe = { x0: -1, x1: 1, y0: -1, y1: 1 } }) {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-pitch * Math.PI / 180, yaw * Math.PI / 180, 0, "YXZ"));
  const R = new THREE.Vector3(1, 0, 0).applyQuaternion(q), U = new THREE.Vector3(0, 1, 0).applyQuaternion(q), B = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
  const tv = Math.tan(fov * Math.PI / 360), th = tv * aspect;
  const nL = R.clone().addScaledVector(B, safe.x0 * th), nR = R.clone().addScaledVector(B, safe.x1 * th);
  const nB = U.clone().addScaledVector(B, safe.y0 * tv), nT = U.clone().addScaledVector(B, safe.y1 * tv);
  let mL = Infinity, MR = -Infinity, mB = Infinity, MT = -Infinity;
  points.forEach((p) => { mL = Math.min(mL, nL.dot(p)); MR = Math.max(MR, nR.dot(p)); mB = Math.min(mB, nB.dot(p)); MT = Math.max(MT, nT.dot(p)); });
  const solve = (a, b, c, d) => {            // rows a, b, c; right side d
    const m = new THREE.Matrix3().set(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z).invert();
    return new THREE.Vector3(d[0], d[1], d[2]).applyMatrix3(m);
  };
  let p = solve(nL, nR, nB, [mL, MR, mB]);
  if (nT.dot(p) < MT - 1e-6) {               // too tall: fit top and bottom, centre across
    const mid = nL.clone().add(nR);
    p = solve(nB, nT, mid, [mB, MT, mL + MR]);
  }
  return { p, q, f: [-th, th, tv, -tv] };
}
