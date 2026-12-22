#!/usr/bin/env node
/*
 * Qarorlar narxi · tools/stage/street_picture.js
 * The wide picture that opens the car study: one evening, one road, and the same white Cobalt again and again, waiting at a stop line.
 * It is a photograph of the site's own 3D world, made once and shipped as files (img/navbat-*); the page loads no 3D for it.
 *
 *   node tools/stage/street_picture.js                 both pictures, all sizes, about 3 minutes without a graphics card
 *   node tools/stage/street_picture.js --draft --out /tmp/x      one quick look, small and rough
 *
 * It serves the repo it lies in by itself. Options: --only l | p   --samples 14   --scale 2   --out img   --max 180 (KB per file)
 *   --port 8305 (use a server that already runs there)   --png dir (lossless copies)   --set '{"l":{"fov":17}}' (try other numbers from SHOT)
 *
 * How it is made: the cars come from js/stage/cars.js, sky and haze from js/stage/core.js, trees from js/stage/land.js when that file is there
 * (so a new landscape comes in by running this again). What belongs to this picture only is here: the queue, the wet road and the camera.
 *   - The road is drawn twice: first the world upside down (a second camera below the ground), then the road mirrors that picture, blurred
 *     along the line of sight as wet asphalt does it.
 *   - Every file is the average of many frames whose camera moves a little inside a lens opening: soft edges, a real depth of field, no noise.
 *   - Everything random is seeded: the same commit gives the same picture.
 */
const fs = require("fs"), http = require("http"), path = require("path");
const arg = (name, d) => { const i = process.argv.indexOf("--" + name); return i > 0 && process.argv[i + 1] && !/^--/.test(process.argv[i + 1]) ? process.argv[i + 1] : d; }, has = (name) => process.argv.includes("--" + name);
const root = path.resolve(__dirname, "..", ".."), draft = has("draft"), out = path.resolve(arg("out", path.join(root, "img")));
const samples = +arg("samples", draft ? 1 : 14), scale = +arg("scale", draft ? 0.75 : 2), max = +arg("max", "180") * 1000, png = arg("png", "");

/* cameras: size of the largest file, eye and aim in metres (the first car of the near lane has its nose at z = -0.8, x = 0), vertical field of
   view, haze (metres from the camera: where it begins, where nothing is left), lens: radius of the opening, metres; sun: where the last glow
   stands, degrees to the right of the road's far end */
const SHOT = {
  l: { w: 1600, h: 696, eye: [-10.6, 2.45, 17.0], look: [1.42, 1.02, -4.0], fov: 14.3, fog: [25, 80], lens: 0.035, sun: 19, post: 1 },
  p: { w: 900, h: 1125, eye: [-9.2, 2.7, 15.0], look: [0.25, 1.42, -5.4], fov: 22.4, fog: [25, 84], lens: 0.03, sun: 16, post: 1 }
};
const FILES = { l: [["navbat-1600.webp", 1600], ["navbat-960.webp", 960], ["navbat-480.webp", 480], ["navbat-960.jpg", 960]], p: [["navbat-p-900.webp", 900]] };
const extra = JSON.parse(arg("set", "{}")); for (const k in extra) if (SHOT[k]) Object.assign(SHOT[k], extra[k]);

/* ═════════════════════════ in the page ═════════════════════════ */
async function street({ kind, shot, scale, samples, tune }) {
  const { THREE, createDuskWorld, lookPose, applyPose, glowTexture, createGroundDecal, clamp, lerp, smooth } = await import("/js/stage/core.js");
  const { loadCar } = await import("/js/stage/cars.js");
  const landLib = await import("/js/stage/land.js").catch(() => null);
  const W = Math.round(shot.w * scale), H = Math.round(shot.h * scale), T = Object.assign({ exposure: 0.80, rim: 3.4, fill: 0.42, hemi: 0.26, post: 0.62, glow: 1.5, env: 1.18, paint: "#dfe2e6", shine: 2.6 }, tune);
  const rng = (seed) => { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };

  const canvas = document.createElement("canvas"), renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = T.exposure; renderer.setPixelRatio(1); renderer.setSize(W, H, false);
  /* the last glow stands where the queue disappears (the shared world has it at the end of the road): the same sky, turned by `sun` degrees */
  const SUN = shot.sun * Math.PI / 180, turned = (code) => code.replaceAll("- d.z / l", `( d.x * ${Math.sin(SUN).toFixed(5)} - d.z * ${Math.cos(SUN).toFixed(5)} ) / l`), shared = THREE.ShaderChunk.fog_pars_fragment;
  THREE.ShaderChunk.fog_pars_fragment = turned(shared);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, W / H, 1, 3000), below = new THREE.PerspectiveCamera(30, W / H, 1, 3000);
  const never = () => () => {}, stage = { scene, renderer, camera, canvas, size: { w: W, h: H, dpr: 1 }, still: true, onRestore: never, onResize: never, onUpdate: never, invalidate() {} };
  const world = createDuskWorld(stage, { fogNear: shot.fog[0], fogFar: shot.fog[1], silhouettes: !landLib });
  world.ground.visible = false; world.dome.material.fragmentShader = turned(world.dome.material.fragmentShader);
  /* the last light comes from the far end on the camera's side and runs along the flanks; the cool sky fills the fronts */
  world.lights.rim.position.set(-3.4, 2.2, -10); world.lights.rim.intensity = T.rim;
  world.lights.fill.position.set(-3, 6, 9); world.lights.fill.intensity = T.fill; world.lights.hemi.intensity = T.hemi;

  /* what the paint and the glass mirror: this evening, with the trees on both sides and the lamps in it (the shared light has an empty horizon) */
  {
    const sphere = new THREE.Mesh(new THREE.IcosahedronGeometry(10, 5), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, toneMapped: false, uniforms: {}, defines: { USE_FOG: "" },
      vertexShader: "varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }",
      fragmentShader: `varying vec3 vD;\n${turned(shared).replace(/uniform vec3 fogColor;[\s\S]*?#endif/, "")}
        float eh( float n ) { return fract( sin( n * 127.1 + 3.7 ) * 43758.5453 ); }
        vec3 lin( vec3 c ) { return pow( c, vec3( 2.2 ) ); }
        void main() {
          vec3 d = normalize( vD ); float e = degrees( asin( d.y ) ), az = qnAz( d ), road = degrees( atan( d.x, - d.z ) ); vec3 L;
          if ( e >= 0.0 ) {
            L = lin( qnSkyAt( e, az ) ) * 1.15 + vec3( 5.2, 2.5, 1.55 ) * exp( - az * az / 1500.0 ) * exp( - e * e / 49.0 );
            float back = max( 0.5 - 0.5 * cos( radians( az ) ), 0.0 ); L += vec3( 0.50, 0.66, 1.0 ) * pow( back, 1.5 ) * exp( - pow( ( e - 38.0 ) / 34.0, 2.0 ) ) * 1.25;
            L += vec3( 0.42, 0.52, 0.80 ) * smoothstep( 35.0, 80.0, e ) * 0.42 + vec3( 0.8, 0.9, 1.0 ) * exp( - pow( ( e - 58.0 ) / 5.0, 2.0 ) ) * smoothstep( 110.0, 135.0, az ) * 2.4;
            /* rows of trees left and right of the road: low near its end, tall beside us */
            float a = abs( road ), tall = 17.0 * smoothstep( 4.0, 80.0, a ) * ( 1.0 - 0.35 * smoothstep( 120.0, 180.0, a ) ), c = road / 5.5, id = floor( c ), f = abs( fract( c ) - 0.5 ) * 2.0, h = tall * ( 0.55 + 0.45 * eh( id ) ) * step( 0.28, eh( id + 40.0 ) ) * pow( max( 1.0 - f * f, 0.0 ), 0.45 );
            L *= mix( 1.0, 0.10, ( 1.0 - smoothstep( h - 0.6, h + 0.6, e ) ) * smoothstep( 6.0, 16.0, a ) );
            L *= mix( 1.0, 0.22, ( 1.0 - smoothstep( 1.6, 2.6, e ) ) * smoothstep( 6.0, 16.0, a ) );
          } else { float k = exp( e / 9.0 ), warm = exp( - az * az / 1500.0 ) * exp( e / 14.0 ) * 0.5; L = vec3( 0.010, 0.012, 0.017 ) + lin( qnSkyAt( 0.0, az ) ) * 0.55 * k + vec3( 0.9, 0.45, 0.28 ) * warm; }
          /* street lamps: small, warm, very bright */
          for ( int i = 0; i < 10; i ++ ) { float s = i < 5 ? 1.0 : - 1.0, n = mod( float( i ), 5.0 ), q = s > 0.0 ? 20.6 : 4.4; vec3 t = normalize( vec3( s * q, 7.6, 6.0 - n * 27.0 ) ); float w = 1.0 - dot( d, t ); L += vec3( 1.0, 0.66, 0.36 ) * 26.0 * exp( - w * 5200.0 / ( 1.0 + n ) ); }
          gl_FragColor = vec4( L, 1.0 );
        }` }));
    const es = new THREE.Scene(); es.add(sphere); const pm = new THREE.PMREMGenerator(renderer), was = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping;
    scene.environment = pm.fromScene(es, 0, 0.1, 100, { size: 512 }).texture; scene.environmentIntensity = T.env; renderer.toneMapping = was; pm.dispose();
  }

  /* ───────── the queue: three lanes, the same car ───────── */
  const LANES = [0, 3.5, 7.0], ROWS = 13, L = 4.48, r = rng(20261222), make = await loadCar("cobalt"), cars = [];
  LANES.forEach((x, li) => {
    let nose = -0.75 - r() * 0.35;
    for (let i = 0; i < ROWS; i++) {
      const c = make({ beam: false }), z = nose - L / 2;
      c.group.position.set(x + (r() - 0.5) * 0.26, 0, z); c.group.rotation.y = (r() - 0.5) * 0.030; c.roll(r() * 2); c.setPaint(T.paint, T.shine); scene.add(c.group);
      cars.push({ car: c, lane: li, row: i, x: c.group.position.x, z, nose });
      nose -= L + 1.75 + r() * 0.85;
    }
  });
  cars.forEach((c) => c.car.setGlow(T.glow));
  const lampY = cars[0].car.lamps.head.y, lampX = cars[0].car.lamps.head.x, front = cars[0].car.lamps.head.z;

  /* headlamps shine on in the haze when the cars themselves are gone: soft discs of light, wider the farther */
  const haloTex = glowTexture([[0, "rgba(255,238,212,0.85)"], [0.08, "rgba(255,228,190,0.42)"], [0.30, "rgba(255,212,164,0.13)"], [0.65, "rgba(255,200,150,0.03)"], [1, "rgba(255,196,146,0)"]], 256), eye0 = new THREE.Vector3(...shot.eye), halos = [];
  const halo = (x, y, z, size, k) => { const m = new THREE.SpriteMaterial({ map: haloTex, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false, toneMapped: false, opacity: k }), s = new THREE.Sprite(m); s.position.set(x, y, z); s.scale.setScalar(size); s.renderOrder = 12; scene.add(s); halos.push(s); return s; };
  cars.forEach((c) => {
    const d = Math.hypot(c.x - eye0.x, c.z - eye0.z), f = smooth(shot.fog[0], shot.fog[1], d);
    [-1, 1].forEach((s) => halo(c.x + s * lampX, lampY, c.z + front + 0.12, 0.85 + 2.4 * f, (0.62 - 0.05 * f) * (1 - smooth(0.90, 1.0, f))));
  });

  /* ───────── street lamps: along the far side, one behind the other; the first ones stand above the picture and light it ───────── */
  const heads = new THREE.Group(); scene.add(heads);
  const POSTS = []; for (let i = 0; i < 9; i++) POSTS.push([20.6, shot.post - i * 27, 8.6]); for (let i = 0; i < 6; i++) POSTS.push([-4.4, 5.5 - i * 27, 8.2]);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x1b2138, roughness: 0.7, envMapIntensity: 0.5 }), headMat = new THREE.MeshBasicMaterial({ color: 0xfff0d2, toneMapped: false, fog: false });
  POSTS.forEach(([x, z, h], i) => {
    const near = x < 0, s = near ? 1 : -1, d = Math.hypot(x - eye0.x, z - eye0.z), f = smooth(shot.fog[0], shot.fog[1] * 1.6, d);
    if (!near) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.10, h, 10), poleMat); p.position.set(x + 1.6, h / 2, z); scene.add(p); const a = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.07, 0.07), poleMat); a.position.set(x + 0.8, h, z); scene.add(a); }
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.10, 0.26), headMat); b.position.set(x, h - 0.05, z); if (d < shot.fog[1] * 1.3) heads.add(b);
    halo(x, h - 0.1, z, 2.6 + 3.4 * f, 0.9 * (1 - 0.6 * f));
    if (i < 3 || (i > 8 && i < 12)) { const pl = new THREE.PointLight(0xffbf80, (near ? 62 : 40) * T.post, 40, 2); pl.position.set(x + s * 0.6, h - 0.3, z); scene.add(pl); }
  });

  /* ───────── trees beyond the road, when the site's landscape module is there ───────── */
  let trees = "none";
  if (landLib && landLib.loadLand && landLib.treeLine) try {
    const land = await landLib.loadLand(stage), P = ["poplar1", "poplar2", "poplar3", "poplar4", "poplar5", "poplar6"], M = ["mulberry1", "mulberry2", "mulberry3"];
    const line = landLib.treeLine(land, { seed: 5, eye: [shot.eye[0], shot.eye[2]], order: -90, air: { near: shot.fog[0] * 1.2, far: shot.fog[1] * 0.72, most: 0.97, tall: 26, top: 0.86, mist: "#5c5b88", glow: "#a88498", wide: 34 },
      place(add, q) {
        const look = () => ({ flip: q() < 0.5, tone: 0.86 + q() * 0.2 });
        for (let z = 30; z > -170; z -= 7 + q() * 15) {                    /* poplars in close groups, a round tree now and then, sky between them */
          if (q() < 0.66) for (let n = 2 + Math.floor(q() * 3.4); n > 0; n--) { add(P[Math.floor(q() * 6)], 27 + q() * 4, z, 8.5 + q() * 6, look()); z -= 1.9 + q() * 1.3; }
          else add(M[Math.floor(q() * 3)], 28 + q() * 3, z, 5.4 + q() * 2.2, look());
        }
        for (let z = 26; z > -150; z -= 7.6) add("hedge" + (1 + Math.floor(q() * 3)), 25.4, z - 3.8, 1.25 + q() * 0.35, { along: [0, -1], flip: q() < 0.5, tone: 0.8 });
      } });
    scene.add(line.mesh); trees = "land.js";
  } catch (e) { console.warn("land.js is there but could not be used: " + e.message); }

  /* ───────── the wet road ───────── */
  const mirror = new THREE.FramebufferTexture(W, H); mirror.minFilter = mirror.magFilter = THREE.LinearFilter; mirror.generateMipmaps = false;
  const first = cars.filter((c) => c.row === 0), NEAR = POSTS.map(([x, z, h]) => new THREE.Vector4(x + (x < 0 ? 0.6 : -0.6), z, h, (x < 0 ? 12 : 30) * T.post));
  const roadMat = new THREE.ShaderMaterial({ fog: true, depthWrite: false, depthTest: false, defines: { NP: NEAR.length, NF: first.length },
    uniforms: Object.assign(THREE.UniformsUtils.merge([THREE.UniformsLib.fog]), { uMir: { value: mirror }, uRes: { value: new THREE.Vector2(W, H) }, uSeed: { value: 0 }, uLamp: { value: NEAR }, uNose: { value: first.map((c) => new THREE.Vector2(c.x, c.z + front)) }, uBeamX: { value: lampX } }),
    vertexShader: /* glsl */`varying vec3 vW;
      #include <fog_pars_vertex>
      void main() { vec4 w = modelMatrix * vec4( position, 1.0 ); vW = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vW; uniform sampler2D uMir; uniform vec2 uRes; uniform float uSeed, uBeamX; uniform vec4 uLamp[ NP ]; uniform vec2 uNose[ NF ];
      #include <fog_pars_fragment>
      float h2( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
      float vn( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h2( i ), h2( i + vec2( 1.0, 0.0 ) ), f.x ), mix( h2( i + vec2( 0.0, 1.0 ) ), h2( i + vec2( 1.0, 1.0 ) ), f.x ), f.y ); }
      float fbm( vec2 p ) { return vn( p ) * 0.52 + vn( p * 2.03 + 7.1 ) * 0.27 + vn( p * 4.1 + 1.7 ) * 0.14 + vn( p * 8.3 + 4.4 ) * 0.07; }
      float band( float d, float hw, float w ) { return clamp( ( min( d + 0.5 * w, hw ) - max( d - 0.5 * w, - hw ) ) / w, 0.0, 1.0 ); }
      vec3 lin( vec3 c ) { return pow( c, vec3( 2.2 ) ); }
      /* the picture of the world upside down, seen through a rough film of water: long upright smears; lamps are far brighter than white paint */
      vec3 seen( vec2 uv ) { vec3 c = texture2D( uMir, uv ).rgb; float m = max( c.r, max( c.g, c.b ) ); return lin( c ) * ( 1.0 + 9.0 * smoothstep( 0.93, 1.0, m ) ); }
      vec3 mirrored( vec2 uv, float rough, vec2 bump ) {
        vec3 s = vec3( 0.0 ); float ws = 0.0;
        for ( int i = 0; i < 14; i ++ ) {
          float a = ( float( i ) + h2( gl_FragCoord.xy + uSeed * 17.31 + float( i ) * 3.7 ) ) / 14.0 * 2.0 - 1.0, b = h2( gl_FragCoord.yx + uSeed * 5.17 + float( i ) * 9.1 ) * 2.0 - 1.0;
          float w = exp( - a * a * 2.6 ); vec2 q = uv + bump * vec2( 0.16, 1.0 ) + vec2( b * 0.10, a ) * rough;
          q = clamp( q, vec2( 0.001 ), vec2( 0.999 ) ); s += seen( q ) * w; ws += w;
        }
        return s / ws;
      }
      void main() {
        vec2 p = vW.xz; vec3 V = vW - cameraPosition; float dist = length( V ); vec3 v = V / dist;
        float wx = max( fwidth( p.x ), 1e-4 ), wz = max( fwidth( p.y ), 1e-4 ), near = 1.0 - smoothstep( 14.0, 46.0, dist );
        float side = 9.25;                                                        /* the middle of the road */
        float lx = p.x < side ? p.x + 1.75 : p.x - side, lane = fract( lx / 3.5 ) * 3.5 - 1.75, wheel = exp( - pow( ( abs( lane ) - 0.78 ) / 0.36, 2.0 ) ) * step( - 1.9, p.x ) * step( p.x, 20.0 );
        float broad = fbm( p * vec2( 0.16, 0.055 ) + 3.0 ), mid = fbm( p * vec2( 0.9, 0.22 ) + 11.0 ), grain = vn( p * 46.0 ) * 0.6 + vn( p * 97.0 ) * 0.4;
        /* water: a thin film everywhere, more of it in the wheel tracks, a few places where it stands */
        float film = clamp( 0.34 + 0.30 * wheel + 0.75 * ( broad - 0.45 ) + 0.30 * ( mid - 0.5 ), 0.0, 1.0 ), stand = 0.85 * smoothstep( 0.53, 0.72, broad + 0.14 * ( mid - 0.5 ) + 0.04 * wheel );
        film = max( film, stand );
        vec3 alb = mix( vec3( 0.040, 0.042, 0.050 ), vec3( 0.013, 0.014, 0.018 ), film ) * mix( 1.0, 0.62 + 0.76 * grain, near * ( 1.0 - 0.8 * stand ) );
        /* paint: stop line, lane lines (closed before the stop line, dashed farther back), the double line in the middle, the edge */
        float worn = 0.74 + 0.26 * smoothstep( 0.30, 0.55, vn( p * 23.0 ) * 0.55 + vn( p * 61.0 ) * 0.45 );
        float stop = band( p.y - 0.42, 0.24, wz ) * step( - 1.95, p.x ) * step( p.x, side - 0.35 );
        float dashed = p.y > - 21.0 ? step( p.y, 0.05 ) : step( fract( ( - p.y - 21.0 ) / 7.0 ), 0.45 );
        float lines = max( band( p.x - 1.75, 0.065, wx ), band( p.x - 5.25, 0.065, wx ) ) * dashed;
        lines = max( lines, max( band( p.x - side + 0.16, 0.06, wx ), band( p.x - side - 0.16, 0.06, wx ) ) * step( p.y, 0.55 ) );
        lines = max( lines, band( p.x + 1.98, 0.075, wx ) ); lines = max( lines, max( band( p.x - side - 3.5, 0.06, wx ), band( p.x - side - 7.0, 0.06, wx ) ) * step( fract( p.y / 7.0 ), 0.45 ) );
        float paint = max( stop, lines ) * worn; alb = mix( alb, vec3( 0.40, 0.42, 0.45 ), paint );
        /* the far edge: a kerb, then earth under the trees */
        float earth = smoothstep( 21.8, 22.1, p.x ); alb = mix( alb, vec3( 0.012, 0.014, 0.018 ), earth ); film *= 1.0 - 0.85 * earth; stand *= 1.0 - earth;
        /* light that falls on it: the evening sky, the street lamps, the headlamps of the first row */
        vec3 E = vec3( 0.25, 0.32, 0.56 ) * 0.62;
        for ( int i = 0; i < NP; i ++ ) { vec3 d = vec3( uLamp[ i ].x - p.x, uLamp[ i ].z, uLamp[ i ].y - p.y ); float q = dot( d, d ); E += vec3( 1.0, 0.60, 0.29 ) * uLamp[ i ].w * d.y / ( q * sqrt( q ) ) * 1.15; }
        for ( int i = 0; i < NF; i ++ ) {
          float d = p.y - uNose[ i ].y; if ( d <= 0.0 ) continue; float sg = 0.36 + 0.17 * d, a = ( p.x - uNose[ i ].x - uBeamX * ( 1.0 + 0.05 * d ) ) / sg, b = ( p.x - uNose[ i ].x + uBeamX * ( 1.0 + 0.05 * d ) ) / sg;
          E += vec3( 1.0, 0.84, 0.62 ) * ( exp( - 0.5 * a * a ) + exp( - 0.5 * b * b ) ) * smoothstep( 0.0, 2.6, d ) * exp( - d / 5.2 ) * 2.6;
        }
        vec3 col = alb * E;
        /* what it mirrors */
        vec2 uv = vec2( gl_FragCoord.x / uRes.x, 1.0 - gl_FragCoord.y / uRes.y ), bump = vec2( vn( p * 13.0 + 5.0 ) - 0.5, vn( p * vec2( 17.0, 11.0 ) ) - 0.5 ) * mix( 0.020, 0.004, stand ) * near;
        float c = clamp( - v.y, 0.0, 1.0 ), F = 0.02 + 0.98 * pow( 1.0 - c, 5.0 );
        vec3 clear = mirrored( uv, mix( 0.040, 0.010, stand ), bump ), dull = mirrored( uv, 0.150, bump * 2.0 );
        col = mix( col, mix( dull * 0.55, clear, 0.30 + 0.62 * film * ( 0.7 + 0.3 * stand ) ), F * mix( 0.16, 0.92, film ) * ( 1.0 - 0.55 * paint ) );
        vec3 dis = pow( max( col, vec3( 0.0 ) ), vec3( 1.0 / 2.2 ) );
        dis = mix( dis, qnHorizon( v ), qnFog( dist, fogNear, fogFar ) );      /* per pixel: the plane is too large for the interpolated distance */
        gl_FragColor = vec4( dis, 1.0 );
      }` });
  const roadGeo = new THREE.PlaneGeometry(900, 900, 1, 1); roadGeo.rotateX(-Math.PI / 2);
  const road = new THREE.Mesh(roadGeo, roadMat); road.position.set(0, 0, -330); road.frustumCulled = false; road.renderOrder = -100; scene.add(road);

  /* ───────── one exposure: many frames through a lens opening, averaged as light ───────── */
  const base = lookPose(eye0, new THREE.Vector3(...shot.look), shot.fov, W / H), X = new THREE.Vector3(1, 0, 0).applyQuaternion(base.q), Y = new THREE.Vector3(0, 1, 0).applyQuaternion(base.q), Z = new THREE.Vector3(0, 0, -1).applyQuaternion(base.q);
  const focus = new THREE.Vector3(shot.focus ? shot.focus[0] : -0.3, 0.75, shot.focus ? shot.focus[1] : -1.4).sub(eye0).dot(Z), halton = (i, b) => { let f = 1, q = 0; while (i > 0) { f /= b; q += f * (i % b); i = Math.floor(i / b); } return q; };
  const toLin = new Float32Array(256); for (let i = 0; i < 256; i++) toLin[i] = Math.pow(i / 255, 2.2);
  const sum = new Float32Array(W * H * 3), px = new Uint8Array(W * H * 4), gl = renderer.getContext(), t0 = performance.now(); let calls = 0, tris = 0;
  for (let s = 0; s < samples; s++) {
    const jx = samples > 1 ? halton(s + 1, 2) - 0.5 : 0, jy = samples > 1 ? halton(s + 1, 3) - 0.5 : 0, a = 2 * Math.PI * halton(s + 1, 5), R = samples > 1 ? shot.lens * Math.sqrt(halton(s + 1, 7)) : 0, ax = R * Math.cos(a), ay = R * Math.sin(a);
    const [l, rr, t, b] = base.f, sx = (rr - l) / W * jx - ax / focus, sy = (t - b) / H * jy - ay / focus;
    const pose = { p: eye0.clone().addScaledVector(X, ax).addScaledVector(Y, ay), q: base.q, f: [l + sx, rr + sx, t + sy, b + sy] };
    /* the world seen from below the road: the same picture upside down */
    applyPose(below, { p: new THREE.Vector3(pose.p.x, -pose.p.y, pose.p.z), q: new THREE.Quaternion(-base.q.x, base.q.y, -base.q.z, base.q.w), f: [pose.f[0], pose.f[1], -pose.f[3], -pose.f[2]] });
    road.visible = false; heads.children.forEach((h) => h.scale.set(1.5, 5, 3)); renderer.render(scene, below); renderer.copyFramebufferToTexture(mirror);
    road.visible = true; heads.children.forEach((h) => h.scale.set(1, 1, 1)); roadMat.uniforms.uSeed.value = s + 1; applyPose(camera, pose); renderer.render(scene, camera);
    calls = renderer.info.render.calls; tris = renderer.info.render.triangles;
    gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px);
    for (let y = 0; y < H; y++) { let o = (H - 1 - y) * W * 3, i = y * W * 4; for (let x = 0; x < W; x++, o += 3, i += 4) { sum[o] += toLin[px[i]]; sum[o + 1] += toLin[px[i + 1]]; sum[o + 2] += toLin[px[i + 2]]; } }
  }
  /* development: a little more contrast in the darks, the corners a shade lower */
  const big = new OffscreenCanvas(W, H), g = big.getContext("2d"), im = g.createImageData(W, H), d = im.data;
  for (let y = 0, o = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, o += 3, i += 4) {
    const u = x / W * 2 - 1, w = y / H * 2 - 1, vig = 1 - 0.13 * smooth(0.55, 1.5, Math.hypot(u, w * 0.8));
    for (let k = 0; k < 3; k++) { let c = Math.pow(sum[o + k] / samples, 1 / 2.2) * vig; c = c + 0.10 * c * (1 - c) * (2 * c - 1) * 2.0; d[i + k] = clamp(c) * 255 + 0.5; } d[i + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  window.__big = big;
  const dbg = renderer.getContext().getError(); renderer.dispose(); renderer.forceContextLoss();
  return { seconds: +((performance.now() - t0) / 1000).toFixed(1), W, H, cars: cars.length, calls, tris, trees, gl: dbg };
}
/* one file out of the large picture: scaled down in steps by the browser, a breath of grain against bands in the sky */
async function file({ width, type, quality }) {
  const big = window.__big, height = Math.round(big.height * width / big.width), bm = await createImageBitmap(big, { resizeWidth: width, resizeHeight: height, resizeQuality: "high" }), c = new OffscreenCanvas(width, height), g = c.getContext("2d"); g.drawImage(bm, 0, 0);
  const im = g.getImageData(0, 0, width, height), d = im.data; let a = 77; const rnd = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  for (let i = 0; i < d.length; i += 4) { const n = (rnd() + rnd() - 1) * 2.0; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
  g.putImageData(im, 0, 0);
  const blob = await c.convertToBlob({ type, quality }), bytes = new Uint8Array(await blob.arrayBuffer()); let s = ""; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768));
  return { type: blob.type, data: btoa(s), width, height };
}

/* ═════════════════════════ in Node ═════════════════════════ */
function playwright() {
  try { return require("playwright"); } catch (e) { /* look in the global folder */ }
  try { return require(path.join(require("child_process").execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright")); } catch (e) { console.error("Playwright is not installed (npm i -g playwright)."); process.exit(2); }
}
function serve() {
  const type = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".webp": "image/webp", ".jpg": "image/jpeg", ".png": "image/png", ".glb": "model/gltf-binary" };
  const server = http.createServer((req, res) => {
    const f = path.join(root, decodeURIComponent(req.url.split("?")[0])); if (!f.startsWith(root + path.sep)) { res.writeHead(403); res.end(); return; }
    fs.readFile(f, (err, data) => { res.writeHead(err ? 404 : 200, { "content-type": type[path.extname(f)] || "application/octet-stream" }); res.end(err ? "" : data); });
  });
  return new Promise((ok) => server.listen(0, "127.0.0.1", () => ok(server)));
}
(async () => {
  const { chromium } = playwright(), server = arg("port", "") ? null : await serve(), port = server ? server.address().port : arg("port", "");
  const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
  try {
    fs.mkdirSync(out, { recursive: true });
    for (const kind of arg("only", "") ? [arg("only", "")] : ["l", "p"]) {
      const page = await browser.newPage(); page.on("pageerror", (e) => console.error("page error:", String(e))); page.on("console", (m) => { if (/error|warning/.test(m.type()) && !/GPU stall|GL Driver|404/.test(m.text())) console.error(m.type(), m.text().slice(0, 900)); });
      await page.route("**/__navbat.html", (q) => q.fulfill({ contentType: "text/html", body: '<!DOCTYPE html><link rel="stylesheet" href="/css/base.css"><link rel="icon" href="data:,">' }));
      await page.goto(`http://localhost:${port}/__navbat.html`, { waitUntil: "load" });
      console.log(kind, JSON.stringify(await page.evaluate(street, { kind, shot: SHOT[kind], scale, samples, tune: extra.tune || {} })));
      const list = draft ? [[`navbat-${kind}-draft.jpg`, Math.round(SHOT[kind].w * scale)]] : FILES[kind];
      for (const [name, width] of list) {
        const type = /webp$/.test(name) ? "image/webp" : "image/jpeg"; let q = 0.9, r, data;
        for (;; q -= 0.03) { r = await page.evaluate(file, { width, type, quality: q }); if (r.type !== type) throw new Error("the browser did not write " + type); data = Buffer.from(r.data, "base64"); if (data.length <= max || q < 0.5) break; }
        fs.writeFileSync(path.join(out, name), data); console.log(path.join(path.relative(process.cwd(), out) || ".", name), `${r.width}x${r.height}`, data.length, "bytes, quality", q.toFixed(2), data.length > max ? "TOO LARGE" : "");
      }
      if (png) { const r = await page.evaluate(file, { width: SHOT[kind].w, type: "image/png" }); fs.mkdirSync(png, { recursive: true }); fs.writeFileSync(path.join(png, `navbat-${kind}.png`), Buffer.from(r.data, "base64")); }
      await page.close();
    }
  } finally { await browser.close(); if (server) { if (server.closeAllConnections) server.closeAllConnections(); server.close(); } }
})().catch((e) => { console.error(e); process.exit(1); });
