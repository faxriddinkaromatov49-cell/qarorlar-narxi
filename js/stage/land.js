/*
 * Qarorlar narxi · js/stage/land.js · the country beside the road, one and the same for the whole page.
 *
 * One picture, img/land.webp (painted by tools/stage/land_atlas.py after the owner's road illustration), holds every plant: six
 * poplars, three mulberry trees, three hedge pieces, two houses, a pole, cotton plants, rows of cotton seen from afar and one ready
 * strip of country that repeats sideways (the export scene and the footer show that strip). The picture is loaded once; every scene
 * has its own texture of it, because every scene has its own graphics context.
 *
 * loadLand(stage) → Promise of land: { texture, dispose() }. It never fails: without the picture a scene has no plants.
 * treeLine(land, { place, air, field }) → { mesh, set({ grow, air }) }       one draw call: field ground, rows far away, hedge, houses, trees
 * cotton(land, plants, { air, ... }) → { points, fit(px), set(...) }          one draw call: plants near enough to be seen one by one
 * plantTrees(...), rowsAlong(...), rowsAcross(...): where things stand. Seeded, so a poster equals the first live frame.
 * STRIP: where the ready strip lies in the picture. AIR_GLSL: the haze, for a scene that draws the strip itself.
 *
 * The haze over the land (air) is not the haze of the road: the road melts into the glow of the sky, the land stays a dark, blue
 * evening in front of it. Its strength depends on the distance only at the ground and fades with the height, so a tree has at its
 * foot exactly the haze of the field in front of it and stands on it. Colours are display values, alpha is premultiplied.
 */
import { THREE, clamp, lerp, smooth } from "./core.js";

/* atlas:start (written by tools/stage/land_atlas.py) */
const SHEET = [2048, 664];
const CELLS = {      // x, y, width, height, pixels below the foot
  above1: [1708, 176, 204, 112, 3],
  above2: [1708, 296, 204, 112, 3],
  cotton1: [1212, 176, 160, 156, 3],
  cotton2: [1540, 176, 160, 150, 3],
  cotton3: [1380, 176, 152, 156, 3],
  hedge1: [516, 468, 512, 76, 3],
  hedge2: [1036, 468, 512, 76, 3],
  hedge3: [0, 580, 512, 76, 3],
  house1: [0, 468, 264, 104, 3],
  house2: [272, 468, 236, 104, 3],
  mulberry1: [594, 176, 212, 186, 6],
  mulberry2: [814, 176, 186, 182, 6],
  mulberry3: [1008, 176, 196, 168, 6],
  pole: [522, 176, 64, 232, 6],
  poplar1: [0, 176, 87, 284, 6],
  poplar2: [173, 176, 73, 276, 6],
  poplar3: [340, 176, 89, 264, 6],
  poplar4: [95, 176, 70, 284, 6],
  poplar5: [437, 176, 77, 252, 6],
  poplar6: [254, 176, 78, 272, 6],
  row: [520, 580, 1024, 40, 2],
  strip: [0, 0, 2048, 168, 2]
};
/* atlas:end */

const URL_ = new URL("../../img/land.webp", import.meta.url).href;
const POPLARS = ["poplar1", "poplar2", "poplar3", "poplar4", "poplar5", "poplar6"], CROWNS = ["mulberry1", "mulberry2", "mulberry3"], HEDGES = ["hedge1", "hedge2", "hedge3"];
const PLANTS = ["cotton1", "cotton2", "cotton3", "above1", "above2"];
export const STRIP = { v0: CELLS.strip ? CELLS.strip[1] / SHEET[1] : 0, v1: CELLS.strip ? (CELLS.strip[1] + CELLS.strip[3] - CELLS.strip[4]) / SHEET[1] : 0, aspect: CELLS.strip ? CELLS.strip[2] / (CELLS.strip[3] - CELLS.strip[4]) : 1 };

export function rng(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/* ───────────────────────── the picture ───────────────────────── */
let picture = null;
function loadPicture() {
  return picture || (picture = new Promise((ok) => {
    const im = new Image(); im.decoding = "async";
    im.onload = () => (im.decode ? im.decode().catch(() => {}) : Promise.resolve()).then(() => { document.documentElement.classList.add("land"); ok(im); });      // css/sections.css: from now on the footer shows its strip
    im.onerror = () => { picture = null; ok(null); };
    im.src = URL_;
  }));
}
loadPicture();                                 // this file is imported by scenes only: the picture travels together with the cars
export async function loadLand(stage) {
  const im = await loadPicture();
  const t = im ? new THREE.Texture(im) : new THREE.DataTexture(new Uint8Array(4), 1, 1);
  t.flipY = false; t.wrapS = im ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.premultiplyAlpha = !!im;      // the ready strip is as wide as the picture and repeats
  t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true;
  if (im) { t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = Math.min(4, stage.renderer.capabilities.getMaxAnisotropy()); }
  return { stage, texture: t, dispose() { t.dispose(); }, owns(material) { material.addEventListener("dispose", () => t.dispose()); return material; } };      // the texture goes when its scene goes
}
const rect = (k) => { const c = CELLS[k]; return [c[0] / SHEET[0], c[1] / SHEET[1], (c[0] + c[2]) / SHEET[0], (c[1] + c[3] - c[4]) / SHEET[1]]; };     // u0, v0 (top), u1, v1 (where the plant stands)
const aspect = (k) => CELLS[k][2] / (CELLS[k][3] - CELLS[k][4]);

/* ───────────────────────── the haze over the land ─────────────────────────
   air: { far: metres in which it grows to 63 percent of `most`, near: where it begins, most: its strongest value, tall: metres in which
   it thins out above the ground, top: how much of it is left up there, mist: its colour, glow: its colour toward the end of the road,
   wide: how far the glow reaches, degrees, open: [d0, d1, x0, x1] or null: beyond d0 .. d1 metres the land beside the road (x0 .. x1 metres from its
   middle) melts into the light at the end of the road } */
export const AIR = { near: 40, far: 420, most: 0.72, tall: 9, top: 0.42, mist: "#474c78", glow: "#6d5f88", wide: 26, open: null };
const col3 = (css) => { const n = parseInt(css.slice(1), 16); return new THREE.Vector3((n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255); };
export const airUniforms = (a) => ({ uAir: { value: new THREE.Vector4(a.near, a.far, a.most, a.top) }, uMist: { value: col3(a.mist) }, uGlow: { value: new THREE.Vector4(...col3(a.glow).toArray(), a.wide) }, uOpen: { value: new THREE.Vector4(...(a.open || [1e8, 2e8, 0, 1])) } });
export const AIR_GLSL = /* glsl */`
uniform vec4 uAir; uniform vec3 uMist; uniform vec4 uGlow; uniform vec4 uOpen;
/* d: metres away, up: 0 on the ground .. 1 where the haze thins out */
float landAir( float d, float up ) { return ( 1.0 - exp( - max( d - uAir.x, 0.0 ) / uAir.y ) ) * uAir.z * mix( 1.0, uAir.w, smoothstep( 0.0, 1.0, up ) ); }
float landHere( float d, float x ) { return 1.0 - smoothstep( uOpen.x, uOpen.y, d ) * ( 1.0 - smoothstep( uOpen.z, uOpen.w, abs( x ) ) ); }
vec3 landMist( vec2 dir ) { float az = degrees( acos( clamp( - dir.y / max( length( dir ), 1e-4 ), - 1.0, 1.0 ) ) ) / uGlow.w; return mix( uMist, uGlow.rgb, exp( - az * az ) ); }
`;

/* ───────────────────────── quads: field ground, rows far away, hedge, houses, trees ─────────────────────────
   place(add, r) puts things on the ground: add(cell, x, z, height, { flip, far, tone, along, part }). far: additional haze (a row farther back),
   along: [dx, dz] = the picture lies in this direction (hedges); without it the picture turns to the viewer. part: [from, to] of the cell's width.
   Everything is sorted from far to near around `eye`, so every pixel of a tree is drawn over what stands behind it. */
export function treeLine(land, { place, seed = 1, eye = [0, 0], air = {}, field = null, order = -95 } = {}) {
  const A = Object.assign({}, AIR, air), items = [], r = rng(seed);
  place((cell, x, z, h, o = {}) => { if (CELLS[cell]) items.push(Object.assign({ cell, x, z, h, d: Math.hypot(x - eye[0], z - eye[1]) + (o.behind || 0) }, o)); }, r);
  items.sort((a, b) => b.d - a.d);
  const n = items.length, P = new Float32Array(n * 12), O = new Float32Array(n * 8), T = new Float32Array(n * 8), L = new Float32Array(n * 16), I = [];
  items.forEach((q, i) => {
    const [u0, v0, u1, v1] = rect(q.cell), pa = q.part || [0, 1], ua = lerp(u0, u1, pa[0]), ub = lerp(u0, u1, pa[1]), w = q.h * aspect(q.cell) * (pa[1] - pa[0]) * (q.stretch || 1), t = q.along || [0, 0];
    for (let k = 0; k < 4; k++) {
      const s = k % 2, up = k > 1 ? 1 : 0;
      P.set([q.x, q.y || 0, q.z], (i * 4 + k) * 3); O.set([(s - 0.5) * w, up * q.h], (i * 4 + k) * 2);
      T.set([(q.flip ? 1 - s : s) ? ub : ua, up ? v0 : v1], (i * 4 + k) * 2); L.set([t[0], t[1], q.far || 0, (q.tone == null ? 1 : q.tone) + (q.cell === "row" ? 4 : 0)], (i * 4 + k) * 4);      // 4 and up: cotton, it does not grow with the trees
    }
    I.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(P, 3)); g.setAttribute("aOff", new THREE.BufferAttribute(O, 2)); g.setAttribute("aUv", new THREE.BufferAttribute(T, 2)); g.setAttribute("aLook", new THREE.BufferAttribute(L, 4));
  g.setIndex(I);
  const uniforms = Object.assign(airUniforms(A), { uMap: { value: land.texture }, uGrow: { value: 1 }, uTall: { value: A.tall } });
  const mat = new THREE.ShaderMaterial({
    transparent: true, premultipliedAlpha: true, depthWrite: false, fog: false, side: THREE.DoubleSide, uniforms,
    vertexShader: /* glsl */`
      attribute vec2 aOff; attribute vec2 aUv; attribute vec4 aLook; uniform float uGrow, uTall; varying vec2 vUv; varying vec4 vL; varying vec3 vP; varying vec2 vRow;
      void main() {
        vec2 to = cameraPosition.xz - position.xz, t = dot( aLook.xy, aLook.xy ) > 0.25 ? aLook.xy : vec2( to.y, - to.x ) / max( length( to ), 1e-3 );
        float low = step( 3.0, aLook.w ), lies = step( 0.25, dot( aLook.xy, aLook.xy ) ), grow = mix( uGrow, 1.0, low );      /* pieces of the hedge lie end to end: they grow in height only */
        vec3 p = position + vec3( t.x, 0.0, t.y ) * aOff.x * mix( grow, 1.0, lies ); p.y += aOff.y * grow;
        vUv = aUv; vP = p; vRow = vec2( low, float( gl_VertexID % 4 > 1 ) ); vL = vec4( aLook.z, aLook.w - 4.0 * low, aOff.y * mix( 1.0, 0.0, low ) / uTall, length( to ) );
        gl_Position = projectionMatrix * viewMatrix * vec4( p, 1.0 );
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D uMap; varying vec2 vUv; varying vec4 vL; varying vec3 vP; varying vec2 vRow;
      ${AIR_GLSL}
      void main() {
        vec4 c = texture2D( uMap, vUv ); if ( c.a < 0.004 ) discard;
        float lamp = smoothstep( 0.24, 0.36, ( c.r - c.b ) / c.a );                      /* a lit window shines through the haze */
        float f = 1.0 - ( 1.0 - landAir( vL.w, vL.z ) ) * ( 1.0 - vL.x );
        c.rgb = mix( c.rgb * mix( vL.y, 1.0, lamp ), landMist( vP.xz - cameraPosition.xz ) * c.a, f * ( 1.0 - 0.75 * lamp ) );
        float here = landHere( vL.w, vP.x );                                               /* where the land opens: the rows of cotton go first, so they leave no stripes; the rest goes from the foot up */
        gl_FragColor = c * mix( here * mix( smoothstep( 0.0, 0.8, vRow.y ), 1.0, here * here * here * here ), here * here * here, vRow.x );
      }`
  });
  const mesh = new THREE.Mesh(g, land.owns(mat)); mesh.frustumCulled = false; mesh.renderOrder = order; mesh.name = "land";
  let grow = () => 1;                          // lens (1 / tan of half the vertical angle) → how much taller than planted
  mesh.onBeforeRender = (_r, _s, cam) => { uniforms.uGrow.value = grow(cam.projectionMatrix.elements[5]); mat.uniformsNeedUpdate = true; };
  return { mesh, count: n, set(o) { if (o.grow != null) grow = typeof o.grow === "function" ? o.grow : () => o.grow; } };
}

/* A plain dark field under the plants: the ground of the shared world melts into the glow, the land must not. Two triangles per box [x0, x1, z0, z1]; x0 is
   the edge at the road. A box that lies across the road gets no field, only dusk: [from, to, strength, metres where it is gone again].
   turn: z of one row, when the rows run away from the road and not along it. round: [x, z, radius], the field ends in a circle. */
export function fieldGround(boxes, { air = {}, dark = "#121a27", light = "#1c2935", row = 1.34, from = [30, 110], edge = 0.8, dusk = null, turn = null, round = [0, 0, 1e6], order = -96 } = {}) {
  const P = [], I = [], B = [], A = Object.assign({}, AIR, air);
  boxes.forEach(([x0, x1, z0, z1], i) => { P.push(x0, 0, z0, x1, 0, z0, x0, 0, z1, x1, 0, z1); for (let k = 0; k < 4; k++) B.push(x0 * x1 < 0 ? -1 : k % 2 ? Math.abs(x1 - x0) : 0, 0); I.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3); });
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("aIn", new THREE.Float32BufferAttribute(B, 2)); g.setIndex(I);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, premultipliedAlpha: true, depthWrite: false, depthTest: true, fog: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    uniforms: Object.assign(airUniforms(A), { uDark: { value: col3(dark) }, uLight: { value: col3(light) }, uSet: { value: new THREE.Vector4(row, from[0], from[1], edge) }, uTurn: { value: new THREE.Vector2(turn == null ? 0 : 1, turn || 0) }, uRound: { value: new THREE.Vector3(...round) }, uDusk: { value: new THREE.Vector4(...(dusk || [1e8, 2e8, 0, 0])) } }),
    vertexShader: "attribute vec2 aIn; varying vec3 vP; varying float vIn; void main() { vP = position; vIn = aIn.x; gl_Position = projectionMatrix * viewMatrix * vec4( position, 1.0 ); }",
    fragmentShader: /* glsl */`
      varying vec3 vP; varying float vIn; uniform vec3 uDark, uLight; uniform vec4 uSet, uDusk; uniform vec2 uTurn; uniform vec3 uRound;
      ${AIR_GLSL}
      void main() {
        vec2 v = vP.xz - cameraPosition.xz; float d = length( v ), q = mix( vP.x, vP.z - uTurn.y, uTurn.x ) / uSet.x, w = fwidth( q );
        vec3 c = mix( uDark, uLight, mix( 0.45, 0.5 + 0.5 * cos( 6.2832 * q ), 1.0 - smoothstep( 0.2, 0.6, w ) ) );
        float a = smoothstep( uSet.y, uSet.z, d ) * smoothstep( 0.0, uSet.w, vIn ) * pow( landHere( d, vP.x ), 1.0 + 3.0 * smoothstep( uOpen.y * 0.5, uOpen.y * 1.1, d ) );      /* its far end melts away beside the road */
        a *= 1.0 - smoothstep( uRound.z - 1.5, uRound.z, distance( vP.xz, uRound.xy ) );
        vec3 m = landMist( v ); c = mix( c, m, landAir( d, 0.0 ) );
        if ( vIn < 0.0 ) { c = m; a = smoothstep( uDusk.x, uDusk.y, d ) * uDusk.z * ( 1.0 - smoothstep( 0.55, 1.0, d / uDusk.w ) ); }      /* over the road: a little evening in the light at its end */
        gl_FragColor = vec4( c * a, a );
      }` }));
  m.frustumCulled = false; m.renderOrder = order; m.name = "field"; return m;
}

/* ───────────────────────── cotton plants, one point each ─────────────────────────
   plants: [x, z, height, picture 0..4, tone, seen only in a tall frame 0 | 1], sorted from far to near. */
export function cotton(land, plants, { air = {}, near = 1, far = 0.72, quiet = [10, 70], tint = "#e2e6f2", order = -90 } = {}) {
  const n = plants.length, P = new Float32Array(n * 3), L = new Float32Array(n * 4), A = Object.assign({}, AIR, air), r = rng(17);
  plants.forEach(([x, z, h, k, tone, tall], i) => { P.set([x, h * 0.5, z], i * 3); L.set([h, k, tone, (r() < 0.5 ? 0 : 1) + (tall ? 2 : 0)], i * 4); });
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(P, 3)); g.setAttribute("aLook", new THREE.BufferAttribute(L, 4));
  const uniforms = Object.assign(airUniforms(A), { uMap: { value: land.texture }, uH: { value: 1000 }, uTallOn: { value: 0 }, uCell: { value: PLANTS.map((k) => new THREE.Vector4(...(CELLS[k] ? rect(k) : [0, 0, 1, 1]))) }, uAsp: { value: PLANTS.map((k) => (CELLS[k] ? aspect(k) : 1)) },
    uTone: { value: new THREE.Vector4(near, far, quiet[0], quiet[1]) }, uTint: { value: col3(tint) } });
  const mat = new THREE.ShaderMaterial({
    transparent: true, premultipliedAlpha: true, depthWrite: false, fog: false, uniforms,
    vertexShader: /* glsl */`
      attribute vec4 aLook; uniform float uH, uTallOn; uniform vec4 uCell[ ${PLANTS.length} ]; uniform float uAsp[ ${PLANTS.length} ];
      varying vec4 vCell; varying vec4 vL; varying vec3 vP;
      void main() {
        vec4 p = modelViewMatrix * vec4( position, 1.0 ); gl_Position = projectionMatrix * p; int k = int( aLook.y + 0.5 );
        float tall = step( 1.5, aLook.w ), flip = aLook.w - 2.0 * tall, a = uAsp[ k ], s = aLook.x * max( a, 1.0 ) * projectionMatrix[ 1 ][ 1 ] * uH * 0.5 / max( - p.z, 0.1 );
        gl_PointSize = mix( 1.0, uTallOn, tall ) * max( s, 2.0 );
        vCell = uCell[ k ]; vL = vec4( aLook.z, flip, a, min( s / 2.0, 1.0 ) ); vP = position;
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D uMap; uniform vec4 uTone; uniform vec3 uTint; varying vec4 vCell; varying vec4 vL; varying vec3 vP;
      ${AIR_GLSL}
      void main() {
        vec2 q = gl_PointCoord; if ( vL.y > 0.5 ) q.x = 1.0 - q.x;
        if ( vL.z > 1.0 ) q.y = ( q.y - 0.5 ) * vL.z + 0.5; else q.x = ( q.x - 0.5 ) / vL.z + 0.5;
        if ( q.x < 0.0 || q.x > 1.0 || q.y < 0.0 || q.y > 1.0 ) discard;
        vec4 c = texture2D( uMap, mix( vCell.xy, vCell.zw, q ) ); if ( c.a < 0.004 ) discard;
        vec2 v = vP.xz - cameraPosition.xz; float d = length( v );
        c.rgb *= uTint * vL.x * mix( uTone.x, uTone.y, smoothstep( uTone.z, uTone.w, d ) );
        c.rgb = mix( c.rgb, landMist( v ) * c.a, landAir( d, 0.0 ) );
        gl_FragColor = c * vL.w;
      }`
  });
  const points = new THREE.Points(g, land.owns(mat)); points.frustumCulled = false; points.renderOrder = order; points.name = "cotton";
  const px = () => { uniforms.uH.value = land.stage.size.h * land.stage.size.dpr; };
  px(); land.stage.onResize(px);
  return { points, count: n, fit: px, setHeight(v) { uniforms.uH.value = v; }, set(o) { if (o.tall != null) uniforms.uTallOn.value = o.tall ? 1 : 0; } };
}

/* ───────────────────────── who stands where ───────────────────────── */
/* Groups of trees with gaps between them, as in the owner's picture: poplars in twos and threes, a lone mulberry tree, now and then a house or a pole.
   line(t): t metres along the line → { x, z, along: [dx, dz], tall: height of a full poplar there } or null where nothing may stand. The light comes from
   where lit(x, z) says: 1 = from the right of the picture. */
export function groupsOf(add, r, { from, to, line, gap = [26, 60], lit = () => 1, far = 0, houses = 2, poles = 0.1, size = [0.72, 1] }) {
  let t = from + r() * gap[0], left = houses, last = "";
  while (t < to) {
    const here = line(t); let w = 6;
    if (here) {
      const T = here.tall, flip = lit(here.x, here.z) < 0, k = r(), put = (cell, dt, h, o) => { const p = line(t + dt); if (p) add(cell, p.x, p.z, h, Object.assign({ flip: r() < 0.25 ? !flip : flip, far, tone: 0.94 + r() * 0.12 }, o)); };
      if (left > 0 && last !== "house" && k > 0.78) { put(CROWNS[Math.floor(r() * 3)], T * 0.95, T * (0.50 + r() * 0.1), { behind: 4, far: far + 0.12 }); put(left % 2 ? "house1" : "house2", 0, T * 0.50, { flip: false, behind: -9, far: -0.30 }); w = T * 1.5; left--; last = "house"; }
      else if (k < poles) { put("pole", 0, T * 0.66); w = T * 0.4; last = "pole"; }
      else if (k < 0.62) { const n = 1 + Math.floor(r() * 3.6); let s = 0; for (let i = 0; i < n; i++) { put(POPLARS[Math.floor(r() * 6)], s, T * lerp(size[0], size[1], r()), { behind: r() * 3 }); s += T * (0.15 + r() * 0.12); } w = s; last = "poplars"; }
      else { const n = 1 + Math.floor(r() * 2.2); let s = 0; for (let i = 0; i < n; i++) { put(CROWNS[Math.floor(r() * 3)], s, T * (0.44 + r() * 0.16), { behind: 2 + r() * 3 }); s += T * (0.46 + r() * 0.2); } w = s; last = "crowns"; }
    }
    t += w + (here ? here.tall / 9 : 1) * lerp(gap[0], gap[1], r() * r());
  }
}
/* The hedge at the end of the field: pieces laid end to end, each one a little into the next. */
export function hedgeOf(add, r, { from, to, line, high, far = 0, tone = 1, behind = 0 }) {
  let t = from, k = Math.floor(r() * 3);
  while (t < to) {
    const a0 = line(t); if (!a0) { t += 4; continue; }
    const h = high(a0), w = h * aspect(HEDGES[0]), a = line(t + w), b = a || a0; k = (k + 1 + Math.floor(r() * 2)) % 3;
    const dx = b.x - a0.x, dz = b.z - a0.z, L = Math.hypot(dx, dz) || 1;
    if (a) add(HEDGES[k], (a0.x + b.x) / 2, (a0.z + b.z) / 2, h, { along: [dx / L, dz / L], stretch: L / w * 1.004, far, tone, behind });
    t += w;
  }
}
export { clamp, lerp, smooth, CELLS, PLANTS };
