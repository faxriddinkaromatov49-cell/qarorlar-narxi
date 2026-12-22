/*
 * Qarorlar narxi · js/stage/cars.js · the two cars of the site, one factory for every stage.
 *
 * ── API ──────────────────────────────────────────────────────────────────────────────────────────────
 * loadCar(name) → Promise<make>          name: "cobalt" (Chevrolet Cobalt) | "saga" (Proton Saga)
 * make({ paint, glow, beam }) → car      paint: a CSS colour (default: the car's own); beam: false = no light pool
 *     car: { name,
 *            group     nose toward +Z, origin under the middle of the car, on the ground, real metres
 *            size      { length, width, height }
 *            lamps     { head: Vector3, tail: Vector3 }  the lamp centres on the +X side
 *            roll(dz)  turn the wheels for a move of dz metres along the car's own forward axis
 *            setGlow(k)       0..1 strength of head and tail lamps, their glare and the light pool
 *            setPaint(css, shine) }  repaint this one car; shine = strength of the reflections on the paint
 * loadLite() → Promise<{ geometry, size }>   one low-detail sedan for crowds (InstancedMesh), see "crowds" below
 * MATERIALS                              the look of every named material, shared by both cars
 *
 * ── the .glb contract (tools/cars3d/SPEC.md) ─────────────────────────────────────────────────────────
 * Real metres, nose +Z, ground y = 0. Every mesh has a material NAMED after a key of MATERIALS; its own glTF colours
 * are ignored. COLOR_0 (optional) is baked ambient occlusion, 0..1 in every channel; it also scales the light a lamp part gives off, so
 * a lamp can be bright round its bulb and darker toward its edges. The body meshes hang under the
 * node `car` (or the scene root); its extras may give { lampHead: [x,y,z], lampTail: [x,y,z], wheelRadius }: the middle of the lens
 * surface of the +X lamp, where its glare is drawn.
 * Wheels: either one mesh node `wheel` (axle along X, outer face toward +X, centre at the origin) with
 * extras.wheels = [[x,y,z] × 4] on `car`, or four nodes `wheel-…` standing on their axles.
 *
 * A car costs three draw calls whatever its number of materials: everything opaque is merged into one mesh with the
 * material values per vertex, everything see-through into a second one, and the four wheels are one InstancedMesh.
 */
import {
  THREE, createGroundDecal, glowTexture, shadowTexture, clamp, lerp, smooth
} from "./core.js";
import { GLTFLoader, MeshoptDecoder } from "../../vendor/three.r187.min.js";

const asset = (path) => new URL("../../" + path, import.meta.url).href;

/* color, rough(ness), metal(ness), coat (clearcoat), glow (emission, driven by setGlow), env (reflection strength).
   alpha < 1 puts the material into the see-through mesh. "paint" takes its colour from make({ paint }). */
export const MATERIALS = {
  paint:          { color: "#f1f2f0", rough: 0.50, metal: 0.00, coat: 1.0, env: 1.70 },
  "gloss-black":  { color: "#07080a", rough: 0.35, metal: 0.00, coat: 1.0, env: 1.50 },   // mirror caps, pillar trims
  trim:           { color: "#0c0e12", rough: 0.58, metal: 0.00, coat: 0.0, env: 0.80 },   // matte plastic: grille slats, lower bumper, wipers
  gap:            { color: "#030406", rough: 0.95, metal: 0.00, coat: 0.0, env: 0.15 },   // wheel wells, openings, everything deep
  seam:           { color: "#030406", rough: 0.95, metal: 0.00, coat: 0.0, env: 0.15, thin: true },   // the floor of the 5 mm shut lines between two panels
  interior:       { color: "#0b0d12", rough: 0.85, metal: 0.00, coat: 0.0, env: 0.50 },
  rubber:         { color: "#0b0b0d", rough: 0.92, metal: 0.00, coat: 0.0, env: 0.60 },
  rim:            { color: "#b9bec6", rough: 0.32, metal: 0.85, coat: 0.6, env: 1.20 },
  disc:           { color: "#5b5f66", rough: 0.45, metal: 0.90, coat: 0.0, env: 0.90 },
  chrome:         { color: "#d2d8e0", rough: 0.17, metal: 1.00, coat: 0.0, env: 1.25 },
  "lamp-bowl":    { color: "#aeb8c8", rough: 0.20, metal: 0.95, coat: 0.0, env: 1.30, glow: 0.10 },   // the reflector behind the clear cover
  "lamp-dark":    { color: "#0d1015", rough: 0.30, metal: 0.20, coat: 0.6, env: 1.10 },               // the dark mask around it
  "lamp-led":     { color: "#fff4dc", rough: 0.40, metal: 0.00, coat: 0.0, env: 0.00, glow: 3.2 },    // lit source
  amber:          { color: "#c4650e", rough: 0.25, metal: 0.10, coat: 1.0, env: 1.10, glow: 0.06 },
  "lamp-lit":     { color: "#c3cad6", rough: 0.24, metal: 0.90, coat: 0.0, env: 1.20, glow: 0.45, glowColor: "#ffe6c0" },   // the part of the reflector that a bulb lights
  "tail-red":     { color: "#5a0508", rough: 0.22, metal: 0.00, coat: 1.0, env: 1.20, glow: 0.90, glowColor: "#ff1c1c" },
  "tail-dark":    { color: "#3a0306", rough: 0.20, metal: 0.00, coat: 1.0, env: 1.20, glow: 0.16, glowColor: "#ff1c1c" },     // red lens with no bulb behind it
  "tail-led":     { color: "#ff3a30", rough: 0.40, metal: 0.00, coat: 0.0, env: 0.00, glow: 2.6, glowColor: "#ff2a22" },
  "tail-clear":   { color: "#b9bec6", rough: 0.18, metal: 0.10, coat: 1.0, env: 1.10 },
  plate:          { color: "#f4f5f3", rough: 0.50, metal: 0.00, coat: 0.0, env: 0.90 },
  glass:          { color: "#05080e", rough: 0.05, metal: 0.00, coat: 1.0, env: 0.90, alpha: 0.86 },
  "lamp-cover":   { color: "#0b0e13", rough: 0.04, metal: 0.00, coat: 1.0, env: 2.00, alpha: 0.12 },   // dark on purpose: a pale cover turns milky in the low sun
  /* names used by the first Cobalt file */
  headlight:      { color: "#9aa7ba", rough: 0.14, metal: 0.65, coat: 1.0, env: 1.10, glow: 0.55, glowColor: "#ffe2b8" },
  lens:           { color: "#fff4dc", rough: 0.40, metal: 0.00, coat: 0.0, env: 0.00, glow: 3.2 },
  "lens-rear":    { color: "#c4c9d0", rough: 0.22, metal: 0.00, coat: 0.0, env: 1.00 },
  taillight:      { color: "#4a0406", rough: 0.35, metal: 0.00, coat: 0.6, env: 1.10, glow: 1.50, glowColor: "#ff1c1c" }
};

/* shine: strength of the reflections on the body paint (a dark colour shows them far more than white does) */
const CARS = {
  cobalt: { file: "3d/cobalt.glb", paint: "#e6e8ea", shine: 1.6, wheelRadius: 0.317 },
  saga:   { file: "3d/saga.glb", paint: "#85061a", shine: 0.34, wheelRadius: 0.2915 }
};

const lin = (css) => { const c = new THREE.Color(css); return [c.r, c.g, c.b]; };      // working (linear) values
const loader = () => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
function fetchCar(name) {
  const spec = CARS[name]; if (!spec) throw new Error("unknown car: " + name);
  return loader().loadAsync(asset(spec.file));
}

/* ───────────────────────── one physical material for everything opaque, values per vertex ─────────────────────────
   aSurf = roughness, metalness, clearcoat, env strength (negative = a thin seam, see below) · aGlow = emitted light (linear rgb) · aBase = colour (linear rgb), ambient occlusion;
   aBase.r < 0 marks body paint, whose colour is the uniform uPaint. */
function surfaceMaterial(transparent) {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 1, metalness: 1, clearcoat: 1, clearcoatRoughness: 0.04, transparent, depthWrite: !transparent });
  const uniforms = m.userData.uniforms = { uPaint: { value: new THREE.Color(MATERIALS.paint.color) }, uShine: { value: 1 }, uGlow: { value: 1 } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec4 aBase; attribute vec4 aSurf; attribute vec4 aGlow; varying vec4 vBase; varying vec4 vSurf; varying vec4 vGlow;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvBase = aBase; vSurf = aSurf; vGlow = aGlow;");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec3 uPaint; uniform float uShine; uniform float uGlow; varying vec4 vBase; varying vec4 vSurf; varying vec4 vGlow;")
      /* A seam is narrower than a pixel when the car is small: the picture then hits it here and misses it there, and the line breaks into
         black dots. So the seam, and the shade baked into the rolled edges beside it, take on the paint's colour as a pixel grows wider than the seam. */
      .replace("#include <color_fragment>", `
        float qnSeam = clamp( 0.0085 / max( 0.7071 * length( vec2( dFdx( vViewPosition.x ), dFdy( vViewPosition.y ) ) ), 1e-5 ), 0.0, 1.0 ); qnSeam *= qnSeam;
        diffuseColor.rgb = vBase.r < - 0.5 ? uPaint : vSurf.w < 0.0 ? mix( uPaint * 0.62, vBase.rgb, qnSeam ) : vBase.rgb;`
        + (transparent ? " diffuseColor.a = vGlow.a;" : ""))
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = vSurf.x;")
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor = vSurf.y;")
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance = vGlow.rgb * uGlow * vBase.a;")
      .replace("#include <lights_physical_fragment>", "#include <lights_physical_fragment>\nmaterial.clearcoat = vSurf.z;")
      /* baked occlusion darkens the ambient light fully and the reflections partly (a deep gap reflects nothing) */
      .replace("#include <aomap_fragment>", `
        float qnAO = vSurf.w < 0.0 ? mix( 1.0, vBase.a, qnSeam ) : vBase.r < - 0.5 ? mix( max( vBase.a, 0.8 ), vBase.a, qnSeam ) : vBase.a, qnSpec = clamp( pow( qnAO + 0.12, 1.6 ), 0.0, 1.0 ) * abs( vSurf.w ) * ( vBase.r < - 0.5 ? uShine : 1.0 );
        reflectedLight.indirectDiffuse *= qnAO;
        reflectedLight.indirectSpecular *= qnSpec;
        reflectedLight.directSpecular *= mix( 1.0, 0.3 * qnAO, smoothstep( 0.5, 0.9, vSurf.x ) );      // rubber and rough plastic: no brown veil from the low sun
        if ( vBase.r < - 0.5 ) { reflectedLight.indirectSpecular *= 0.3; reflectedLight.directSpecular *= 0.3; }      // paint: the clear coat carries the reflections, the coat of colour below keeps its colour
        #ifdef USE_CLEARCOAT
          clearcoatSpecularIndirect *= qnSpec;
        #endif`)
      /* see-through parts keep their reflections at full strength: only the body of the glass is thin */
      .replace("#include <opaque_fragment>", transparent ? `
        float qnShine = max( max( outgoingLight.r, outgoingLight.g ), outgoingLight.b );
        diffuseColor.a = clamp( max( diffuseColor.a, qnShine * 0.9 ), 0.0, 1.0 );
        #include <opaque_fragment>` : "#include <opaque_fragment>");
  };
  m.customProgramCacheKey = () => "qn-car-" + (transparent ? "glass" : "solid");
  return m;
}

/* Merges a list of { geometry, matrix, key } into one geometry with the attributes above. */
function mergeParts(parts) {
  let nv = 0, ni = 0;
  parts.forEach(({ geometry: g }) => { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; });
  const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), B = new Float32Array(nv * 4), S = new Float32Array(nv * 4), G = new Float32Array(nv * 4), I = new Uint32Array(ni);
  const v = new THREE.Vector3(), nm = new THREE.Matrix3();
  let vo = 0, io = 0;
  parts.forEach(({ geometry: g, matrix, key }) => {
    const def = MATERIALS[key], p = g.attributes.position, n = g.attributes.normal, ao = g.attributes.color;
    const base = key === "paint" ? [-1, 0, 0] : lin(def.color), glow = lin(def.glowColor || def.color).map((c) => c * (def.glow || 0));
    nm.getNormalMatrix(matrix);
    for (let i = 0; i < p.count; i++) {
      const o = vo + i;
      v.fromBufferAttribute(p, i).applyMatrix4(matrix); P.set([v.x, v.y, v.z], o * 3);
      v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); N.set([v.x, v.y, v.z], o * 3);
      B.set([base[0], base[1], base[2], ao ? ao.getX(i) : 1], o * 4);
      S.set([def.rough, def.metal, def.coat, def.thin ? -def.env : def.env], o * 4);
      G.set([glow[0], glow[1], glow[2], def.alpha == null ? 1 : def.alpha], o * 4);
    }
    const c = g.index ? g.index.count : p.count;
    for (let i = 0; i < c; i++) I[io + i] = (g.index ? g.index.getX(i) : i) + vo;
    vo += p.count; io += c;
  });
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(P, 3)); out.setAttribute("normal", new THREE.BufferAttribute(N, 3));
  out.setAttribute("aBase", new THREE.BufferAttribute(B, 4)); out.setAttribute("aSurf", new THREE.BufferAttribute(S, 4)); out.setAttribute("aGlow", new THREE.BufferAttribute(G, 4));
  out.setIndex(new THREE.BufferAttribute(I, 1));
  out.computeBoundingBox(); out.computeBoundingSphere();
  return out;
}

/* The glare of a lamp: an additive picture that faces the camera. It is a fault of the eye, not a thing in the world, so up close it is
   small and leaves the lamp to be seen, and from afar it is wide. Its depth is taken 30 cm nearer to the camera: the bumper round
   the lamp does not cut it, while the rest of the car still hides a lamp on its far side. */
function glareMaterial(map, opacity) {
  const m = new THREE.SpriteMaterial({ map, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity, toneMapped: false });
  m.defines = { QN_FOG_FADE: "" };
  m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader
    .replace("#ifndef USE_SIZEATTENUATION", "float qnD = max( length( mvPosition.xyz ), 1.0 ); scale *= clamp( qnD / 14.0, 0.5, 1.15 );\n#ifndef USE_SIZEATTENUATION")
    .replace("gl_Position = projectionMatrix * mvPosition;", "gl_Position = projectionMatrix * mvPosition; { vec4 q = projectionMatrix * vec4( mvPosition.xyz * ( 1.0 - 0.3 / qnD ), 1.0 ); gl_Position.z = q.z / q.w * gl_Position.w; }"); };
  m.customProgramCacheKey = () => "qn-glare";
  return m;
}

/* ───────────────────────── a car ───────────────────────── */
export async function loadCar(name) {
  const spec = CARS[name], gltf = await fetchCar(name), root = gltf.scene;
  root.traverse((n) => { if (/^cobalt/.test(n.name)) n.scale.setScalar(1); });      // the first file was scaled for an older viewer
  root.updateMatrixWorld(true);

  let extras = {};
  root.traverse((n) => { if (n.userData && (n.userData.lampHead || n.userData.wheels || n.userData.wheelRadius)) extras = n.userData; });
  const up = (n, test) => { for (let p = n; p; p = p.parent) if (test(p)) return p; return null; };
  const wheelRoot = (n) => up(n, (p) => /^wheel($|-)/.test(p.name));
  const solid = [], clear = [], wheel = [], places = [];
  const lamp = { head: new THREE.Vector3(), headN: 0, tail: new THREE.Vector3(), tailN: 0 }, v = new THREE.Vector3();
  let firstWheel = null;
  root.traverse((n) => {
    if (/^wheel-/.test(n.name)) { places.push(new THREE.Vector3().setFromMatrixPosition(n.matrixWorld)); }
    if (!n.isMesh) return;
    let key = n.material.name;
    if (key === "lens" && up(n, (p) => p.name === "taillights")) key = "lens-rear";
    if (!MATERIALS[key]) { console.warn("[cars] " + name + ": unknown material " + key); key = "trim"; }
    const w = wheelRoot(n);
    if (w) {                                           // one wheel is kept; the other three are instances of it
      if (!firstWheel && v.setFromMatrixPosition(w.matrixWorld).x >= 0) firstWheel = w;
      if (w === firstWheel) wheel.push({ geometry: n.geometry, matrix: new THREE.Matrix4().copy(w.matrixWorld).invert().multiply(n.matrixWorld), key });
      return;
    }
    (MATERIALS[key].alpha != null ? clear : solid).push({ geometry: n.geometry, matrix: n.matrixWorld.clone(), key });
    if (!extras.lampHead && /^(lens|lamp-led|taillight|tail-led)$/.test(key)) {       // no extras: lamp centres are averaged
      const p = n.geometry.attributes.position, front = key === "lens" || key === "lamp-led";
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(n.matrixWorld); if (v.x > 0) { if (front) { lamp.head.add(v); lamp.headN++; } else { lamp.tail.add(v); lamp.tailN++; } } }
    }
  });
  if (extras.wheels) extras.wheels.forEach((p) => places.push(new THREE.Vector3(...p)));
  const head = extras.lampHead ? new THREE.Vector3(...extras.lampHead) : lamp.headN ? lamp.head.divideScalar(lamp.headN) : new THREE.Vector3(0.66, 0.72, 1.97);
  const tail = extras.lampTail ? new THREE.Vector3(...extras.lampTail) : lamp.tailN ? lamp.tail.divideScalar(lamp.tailN) : new THREE.Vector3(0.7, 0.89, -2.03);
  const radius = extras.wheelRadius || spec.wheelRadius;
  const geoSolid = mergeParts(solid), geoClear = clear.length ? mergeParts(clear) : null, geoWheel = mergeParts(wheel);
  const bb = geoSolid.boundingBox.clone(), dim = bb.getSize(new THREE.Vector3()); dim.y = bb.max.y;

  /* shared by every copy of this car */
  const lampGlow = glowTexture([[0, "rgba(255,248,232,0.95)"], [0.05, "rgba(255,241,214,0.6)"], [0.14, "rgba(255,230,190,0.2)"], [0.4, "rgba(255,218,168,0.06)"], [1, "rgba(255,210,150,0)"]]);
  const tailGlow = glowTexture([[0, "rgba(255,70,60,0.7)"], [0.22, "rgba(255,40,40,0.2)"], [1, "rgba(255,30,30,0)"]]);
  const DW = 1.72, DL = 1.42;        // the shadow decal is this much wider and longer than the car
  /* Both ground textures are worked out per pixel: the canvas blur filter is missing in Safari, where they would get hard edges. */
  const pixels = (alpha, r, gr, b) => (g, w, h) => {
    const im = g.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = (y * w + x) * 4; im.data[k] = r; im.data[k + 1] = gr; im.data[k + 2] = b; im.data[k + 3] = Math.round(255 * clamp(alpha((x + 0.5) / w, (y + 0.5) / h))); }
    g.putImageData(im, 0, 0);
  };
  /* contact shadow: a tight dark core under the body, darker under the four wheels, a wide soft skirt */
  const step = (d) => 0.5 + 0.5 * Math.tanh(0.85 * d), box = (u, v, x, y, s) => step((u - x) * 256 / s) * step((1 - x - u) * 256 / s) * step((v - y) * 512 / s) * step((1 - y - v) * 512 / s);
  const feet = places.map((p) => [0.5 + p.x / (dim.x * DW), 0.5 - p.z / (dim.z * DL)]);
  const shadow = shadowTexture(pixels((u, v) => {
    const wheels = feet.reduce((a, [x, y]) => Math.max(a, 1 - smooth(0.5, 1.45, Math.hypot((u - x) / 0.062, (v - y) / 0.058))), 0);
    return 1 - (1 - 0.62 * box(u, v, 0.20, 0.11, 30)) * (1 - 0.80 * box(u, v, 0.27, 0.15, 11)) * (1 - 0.9 * wheels);
  }, 0, 0, 0), 128, 256);
  /* the light the headlamps throw on the road: two soft wedges that open and fade, no visible rim. It lies under the slabs (order below
     theirs), so it lights the asphalt and never bleaches the numbers. */
  const BEAM = { w: 8.8, l: 15, k: 0.8 };
  const pool = shadowTexture(pixels((u, v) => {
    const d = v * BEAM.l, x = (u - 0.5) * BEAM.w, sig = 0.34 + 0.15 * d;
    const two = [-1, 1].reduce((a, s) => a + Math.exp(-Math.pow(x - s * head.x * (1 + 0.05 * d), 2) / (2 * sig * sig)), 0);
    return two * smooth(0, 2.4, d) * Math.exp(-d / 4.2) * 0.62 * (1 - smooth(0.62, 1, Math.abs(u * 2 - 1))) * (1 - smooth(0.55, 1, v));
  }, 255, 229, 194), 128, 256);

  return function make({ paint = spec.paint, glow: glow0 = 1, beam: withBeam = true } = {}) {
    const group = new THREE.Group(); group.name = name;
    const solidMat = surfaceMaterial(false), clearMat = geoClear ? surfaceMaterial(true) : null, mats = [solidMat, clearMat].filter(Boolean);
    const body = new THREE.Mesh(geoSolid, solidMat); body.name = name + "-body"; group.add(body);
    if (geoClear) { const c = new THREE.Mesh(geoClear, clearMat); c.name = name + "-glass"; c.renderOrder = 6; group.add(c); }
    const wheels = new THREE.InstancedMesh(geoWheel, solidMat, places.length); wheels.name = name + "-wheels"; wheels.frustumCulled = false; group.add(wheels);
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), ONE = new THREE.Vector3(1, 1, 1);
    let angle = 0;
    function turn() {
      places.forEach((p, i) => { const right = p.x < 0; E.set(right ? -angle : angle, right ? Math.PI : 0, 0, "YXZ"); M.compose(p, Q.setFromEuler(E), ONE); wheels.setMatrixAt(i, M); });
      wheels.instanceMatrix.needsUpdate = true;
    }
    turn();

    const sh = createGroundDecal(shadow, dim.x * DW, dim.z * DL, { opacity: 0.92, order: 2 }); sh.position.y = 0.004; group.add(sh);
    let beam = null;
    if (withBeam) { beam = createGroundDecal(pool, BEAM.w, BEAM.l, { additive: true, opacity: BEAM.k, order: 0.5 }); beam.position.set(0, 0.006, dim.z / 2 + BEAM.l / 2 - 0.25); group.add(beam); }
    const glows = [];
    const sprite = (tex, x, y, z, s, op) => { const mt = glareMaterial(tex, op); const sp = new THREE.Sprite(mt); sp.position.set(x, y, z); sp.scale.setScalar(s); sp.renderOrder = 10; sp.userData.op = op; group.add(sp); glows.push(sp); return sp; };
    [1, -1].forEach((s) => { sprite(lampGlow, s * head.x, head.y, head.z, 0.9, 1).userData.axis = [s * 0.45, 1]; sprite(tailGlow, s * tail.x, tail.y, tail.z, 0.8, 0.8).userData.axis = [s * 0.45, -1]; });
    let glow = glow0;
    const axis = new THREE.Vector3(), toEye = new THREE.Vector3();
    glows.forEach((sp) => { sp.onBeforeRender = (r, sc, camera) => {      // a lamp shines along its axis: seen from the side its glare is weaker, from the other end of the car (through the glass) it is gone
      axis.set(sp.userData.axis[0], 0, sp.userData.axis[1]).transformDirection(group.matrixWorld);
      toEye.setFromMatrixPosition(sp.matrixWorld).sub(camera.position).negate().normalize();
      const c = axis.dot(toEye); sp.material.opacity = sp.userData.op * glow * lerp(0.35, 1, smooth(0.45, 0.95, c)) * smooth(-0.35, 0, c);
    }; });
    const car = {
      name, group, wheels, size: { length: dim.z, width: dim.x, height: dim.y }, lamps: { head: head.clone(), tail: tail.clone() },
      roll(dz) { angle += dz / radius; turn(); },
      setGlow(k) { glow = k; mats.forEach((m) => { m.userData.uniforms.uGlow.value = k; }); if (beam) beam.material.opacity = BEAM.k * k; },
      setPaint(css, shine = spec.shine) { mats.forEach((m) => { const u = m.userData.uniforms; u.uPaint.value.set(css); u.uShine.value = shine; }); }
    };
    car.setPaint(paint); car.setGlow(glow0);
    return car;
  };
}

/* ───────────────────────── crowds ─────────────────────────
   One low-detail sedan as a single geometry for an InstancedMesh (hundreds of cars, one draw call).
   Attributes: position (metres, nose +Z, on the ground), normal, color = [paint mask 0/1, ambient occlusion 0..1, lamp: 0 none, 0.5 head, 1 tail].
   File: 3d/lite.glb, one mesh; COLOR_0 holds the same three values. */
export async function loadLite() {
  const gltf = await loader().loadAsync(asset("3d/lite.glb"));
  gltf.scene.updateMatrixWorld(true);
  let mesh = null; gltf.scene.traverse((n) => { if (n.isMesh && !mesh) mesh = n; });
  const g = mesh.geometry, out = new THREE.BufferGeometry();
  /* the file stores small integers: read them as floats first, then apply the node's scale */
  const read = (a, n) => { const f = new Float32Array(a.count * n); for (let i = 0; i < a.count; i++) for (let k = 0; k < n; k++) f[i * n + k] = a.getComponent(i, k); return new THREE.BufferAttribute(f, n); };
  out.setAttribute("position", read(g.attributes.position, 3)); out.setAttribute("normal", read(g.attributes.normal, 3)); out.setAttribute("color", read(g.attributes.color, 3));
  if (g.index) out.setIndex(g.index);
  out.applyMatrix4(mesh.matrixWorld);
  out.computeBoundingBox(); out.computeBoundingSphere();
  const s = out.boundingBox.getSize(new THREE.Vector3());
  return { geometry: out, size: { length: s.z, width: s.x, height: out.boundingBox.max.y } };
}
