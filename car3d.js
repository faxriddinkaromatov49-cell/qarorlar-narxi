// Real-time 3D cars (progressive enhancement). Loaded by app.js only after first paint, and only
// when WebGL works, Save-Data is off and reduced motion is not requested. The illustrations stay in
// the HTML as the first image and the fallback; the results (plates, grids) stay in HTML.
// One renderer and one canvas: the canvas moves between the hero and the road band, whichever is on screen.
// Model: Kenney Car Kit "sedan" (CC0), recoloured per instance by repainting its body cell in the texture atlas.
import * as THREE from "./vendor/three-lite.module.min.js";

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (t) => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;
const phone = matchMedia("(max-width: 640px)").matches;
const finePointer = matchMedia("(hover: hover) and (pointer: fine)").matches;

// Atlas cells (px, in the 512x512 colormap) of the painted body: upper body/roof (red in the kit) and the
// lower body (grey-blue two-tone in the kit). Both are repainted so each car reads as one colour.
const BODY_CELL = [384, 128, 64, 128], LOWER_CELL = [192, 256, 64, 128];
const HERO3D = false; // egasi 2026-12-17: tepada illyustratsiyalar qoladi, 3D faqat yo'l rasmida
const PAINT = { cobalt: "#c9cdd2", saga: "#6e1f2a" };

export async function start() {
  const cars = document.querySelector(".hero .cars");
  const road = document.querySelector("#qarorlar .road");
  if (!cars) return;

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, phone ? 1.5 : 2));
  renderer.setClearColor(0x000000, 0);
  const canvas = renderer.domElement;
  canvas.setAttribute("aria-hidden", "true");
  canvas.className = "car3d-canvas";

  const gltf = await new THREE.GLTFLoader().loadAsync("3d/sedan.glb");
  const baseMap = (() => { let m; gltf.scene.traverse((o) => { if (o.isMesh && !m) m = o.material.map; }); return m; })();

  function paintedMaterial(hex) {
    const img = baseMap.image, c = document.createElement("canvas");
    c.width = img.width; c.height = img.height;
    const g = c.getContext("2d");
    g.drawImage(img, 0, 0);
    const k = img.width / 512, col = new THREE.Color(hex), white = new THREE.Color("#ffffff");
    const fill = ([x, y, w, h], c0, c1) => {
      const grad = g.createLinearGradient(0, y * k, 0, (y + h) * k);
      grad.addColorStop(0, "#" + c0.getHexString()); grad.addColorStop(1, "#" + c1.getHexString());
      g.fillStyle = grad; g.fillRect(x * k, y * k, w * k, h * k);
    };
    fill(BODY_CELL, col.clone().lerp(white, 0.14), col);
    fill(LOWER_CELL, col.clone().multiplyScalar(0.9), col.clone().multiplyScalar(0.78));
    // A new texture (own Source) per car; a clone would share the uploaded image between the two cars.
    const map = new THREE.CanvasTexture(c);
    for (const key of ["flipY", "colorSpace", "wrapS", "wrapT", "magFilter", "minFilter", "channel"]) map[key] = baseMap[key];
    let mat; gltf.scene.traverse((o) => { if (o.isMesh && !mat) mat = o.material; });
    const m = mat.clone(); m.map = map; m.roughness = 0.85; m.metalness = 0;
    return m;
  }

  // Soft elliptical contact shadow, drawn once.
  const shadowTex = (() => {
    const c = document.createElement("canvas"); c.width = c.height = 128;
    const g = c.getContext("2d"), r = g.createRadialGradient(64, 64, 4, 64, 64, 64);
    r.addColorStop(0, "rgba(22,24,27,0.55)"); r.addColorStop(0.55, "rgba(22,24,27,0.22)"); r.addColorStop(1, "rgba(22,24,27,0)");
    g.fillStyle = r; g.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();

  function makeCar(hex, shadowOpacity) {
    const car = new THREE.Group(), body = gltf.scene.clone(true), mat = paintedMaterial(hex);
    body.traverse((o) => { if (o.isMesh) o.material = mat; });
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 3.3),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: shadowOpacity }));
    sh.rotation.x = -Math.PI / 2; sh.position.y = 0.005; sh.renderOrder = -1;
    car.add(sh, body);
    car.userData.wheels = [];
    body.traverse((o) => { if (/^wheel/.test(o.name)) car.userData.wheels.push(o); });
    return car;
  }

  // ---------- Hero: two cars facing each other ----------
  const hero = { scene: new THREE.Scene(), cam: new THREE.PerspectiveCamera(16, 2, 1, 200), host: document.createElement("div") };
  hero.host.className = "car3d hero3d";
  if (HERO3D) cars.prepend(hero.host);
  hero.scene.add(new THREE.HemisphereLight(0xffffff, 0xb9bec4, 2.1));
  const sun = new THREE.DirectionalLight(0xffffff, 1.5); sun.position.set(-3, 6, 5); hero.scene.add(sun);
  const cobalt = makeCar(PAINT.cobalt, 0.85), saga = makeCar(PAINT.saga, 0.85);
  hero.scene.add(cobalt, saga);
  const photos = cars.querySelectorAll(".car-photo");
  let heroLayout = null;

  const ray = new THREE.Raycaster(), ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
  function groundAt(cam, w, h, px, py) {
    ray.setFromCamera({ x: (px / w) * 2 - 1, y: -(py / h) * 2 + 1 }, cam);
    return ray.ray.intersectPlane(ground, hit) ? hit.clone() : new THREE.Vector3();
  }

  function layoutHero() {
    const cr = cars.getBoundingClientRect(), p0 = photos[0].getBoundingClientRect(), p1 = photos[1].getBoundingClientRect();
    const ph = p0.height, top = p0.top - cr.top - ph * 0.25, h = ph * 1.2, w = cr.width;
    Object.assign(hero.host.style, { top: top + "px", height: h + "px" });
    hero.cam.aspect = w / h;
    // Camera a little above, looking slightly down; distance does not matter for scale (we scale to fit).
    hero.cam.position.set(0, 3.2, 26); hero.cam.lookAt(0, 0.45, 0); hero.cam.updateProjectionMatrix();
    hero.cam.updateMatrixWorld();
    const yLine = (p0.top - cr.top) + ph * 0.73 - top; // wheels line of the illustrations (box px)
    const a = groundAt(hero.cam, w, h, p0.left - cr.left + p0.width / 2, yLine);
    const b = groundAt(hero.cam, w, h, p1.left - cr.left + p1.width / 2, yLine);
    const e = groundAt(hero.cam, w, h, p0.left - cr.left + p0.width * 0.9, yLine);
    const halfBox = e.distanceTo(a) / 0.8; // world units per half photo box
    heroLayout = { a, b, scale: (halfBox * 2 * 0.74) / 2.55, unit: halfBox, w, h };
  }

  let heroP = 0, px = 0, py = 0, tpx = 0, tpy = 0;
  function drawHero() {
    if (!heroLayout) layoutHero();
    const L = heroLayout, r = hero.host.getBoundingClientRect();
    const doc = r.top + scrollY;
    const target = ease(clamp(scrollY / Math.max(240, doc + r.height * 0.3)));
    heroP = lerp(heroP, target, 0.12);
    px = lerp(px, tpx, 0.06); py = lerp(py, tpy, 0.06);
    const turn = 0.62 * (1 - heroP), apart = L.unit * 0.16 * heroP;
    for (const [car, at, dir] of [[cobalt, L.a, 1], [saga, L.b, -1]]) {
      car.scale.setScalar(L.scale);
      car.position.set(at.x - dir * apart, 0, at.z);
      // dir=1 faces +x (right), dir=-1 faces -x; "turn" brings the nose toward the viewer (three-quarter view).
      car.rotation.y = dir * (Math.PI / 2 - turn);
      for (const w of car.userData.wheels) w.rotation.x = apart * 3;
    }
    hero.cam.position.set(px * 1.2, 3.2 - py * 0.6, 26);
    hero.cam.lookAt(0, 0.45, 0);
    return Math.abs(heroP - target) > 0.0005 || Math.abs(px - tpx) > 0.001 || Math.abs(py - tpy) > 0.001;
  }
  if (finePointer) addEventListener("pointermove", (e) => {
    tpx = e.clientX / innerWidth - 0.5; tpy = e.clientY / innerHeight - 0.5; wake();
  }, { passive: true });

  // ---------- Road band: one silver sedan coming from the horizon (oncoming, left lane) ----------
  let band = null;
  if (road) {
    band = { scene: new THREE.Scene(), cam: new THREE.PerspectiveCamera(40, 3, 0.5, 400), host: document.createElement("div") };
    band.host.className = "car3d band3d";
    road.querySelector("picture").after(band.host);
    band.scene.add(new THREE.HemisphereLight(0xaab6d8, 0x1d2230, 1.5));
    const moon = new THREE.DirectionalLight(0xc8d2ec, 0.9); moon.position.set(4, 8, -6); band.scene.add(moon);
    band.car = makeCar(PAINT.cobalt, 0.7); band.car.scale.setScalar(1.2); band.car.rotation.y = 0; // nose toward camera (+z)
    band.scene.add(band.car);
  }
  // Painted road: 960x436, horizon at y=208, road centre x=480; object-fit:cover, object-position 50% 58%.
  const IMG = { w: 960, h: 436, hy: 208, f: 599, camH: 1.45 };
  function layoutBand() {
    const w = road.clientWidth, h = road.clientHeight;
    const s = Math.max(w / IMG.w, h / IMG.h), offY = (h - IMG.h * s) * 0.58;
    const f = IMG.f * s, horizon = IMG.hy * s + offY;
    band.cam.aspect = w / h;
    band.cam.fov = THREE.MathUtils.radToDeg(2 * Math.atan(h / 2 / f));
    band.cam.position.set(0, IMG.camH, 0);
    band.cam.rotation.set(Math.atan((h / 2 - horizon) / f), 0, 0); // tilt so the horizon sits where the picture's is
    band.cam.updateProjectionMatrix();
    band.layout = { w, h };
  }
  let bandP = 0;
  function drawBand() {
    if (!band.layout) layoutBand();
    const r = road.getBoundingClientRect(), vh = innerHeight;
    const target = clamp((vh - r.top) / (vh * 0.85 + r.height * 0.2));
    bandP = lerp(bandP, target, 0.1);
    const z = -lerp(140, 9, ease(bandP));
    band.car.position.set(-1.9, 0, z);
    for (const w of band.car.userData.wheels) w.rotation.x = z * 1.6;
    return Math.abs(bandP - target) > 0.0005;
  }

  // ---------- Loop: runs only while a host is on screen and something moves ----------
  const visible = new Set();
  let active = null, raf = 0, shown = false;
  const io = new IntersectionObserver((es) => {
    for (const e of es) e.isIntersecting ? visible.add(e.target) : visible.delete(e.target);
    wake();
  }, { rootMargin: "100px 0px" });
  if (HERO3D) io.observe(hero.host); if (band) io.observe(road);

  function pick() {
    const want = visible.has(hero.host) ? "hero" : band && visible.has(road) ? "band" : null;
    if (want && want !== active) {
      active = want;
      const S = want === "hero" ? hero : band;
      S.host.appendChild(canvas);
      const w = want === "hero" ? (heroLayout || (layoutHero(), heroLayout)) : (band.layout || (layoutBand(), band.layout));
      renderer.setSize(w.w, w.h, false);
    }
    return want;
  }
  function frame() {
    raf = 0;
    const want = pick();
    if (!want) return;
    const moving = want === "hero" ? drawHero() : drawBand();
    renderer.render(want === "hero" ? hero.scene : band.scene, want === "hero" ? hero.cam : band.cam);
    if (!shown && want === "hero") { shown = true; requestAnimationFrame(() => cars.classList.add("is3d")); }
    if (band && want === "band") road.classList.add("is3d");
    if (moving) wake();
  }
  function wake() { if (!raf) raf = requestAnimationFrame(frame); }
  addEventListener("scroll", wake, { passive: true });
  let rt;
  addEventListener("resize", () => {
    clearTimeout(rt);
    rt = setTimeout(() => {
      heroLayout = null; if (band) band.layout = null; active = null; wake();
    }, 120);
  });
  document.documentElement.classList.add("has3d");
  wake();
}
