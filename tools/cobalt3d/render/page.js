// Runs in the headless browser: loads the GLB and draws one view at a time.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

window.load = async (b64) => {
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const gltf = await new GLTFLoader().parseAsync(bytes.buffer, "");
  const car = gltf.scene;
  const size = new THREE.Box3().setFromObject(car.getObjectByName("wheel-front-left")).getSize(new THREE.Vector3());
  car.scale.multiplyScalar(0.632 / size.y); // always draw in metres
  const scene = new THREE.Scene();
  scene.add(car, new THREE.HemisphereLight(0xffffff, 0x8f969c, 2.0));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(4, 7, 5); sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 }); sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 6;
  const rear = new THREE.DirectionalLight(0xffffff, 0.9); rear.position.set(-3, 4, -6);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity: 0.3 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
  car.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  scene.add(sun, rear, floor);
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.shadowMap.enabled = true;
  document.body.appendChild(r.domElement);
  window.draw = (v) => {
    r.setSize(v.w, v.h); r.setClearColor(0xb9c3cc, v.clear ? 0 : 1); floor.visible = !v.clear;
    let cam;
    if (v.ortho) { const h = v.ortho / v.w * v.h; cam = new THREE.OrthographicCamera(-v.ortho / 2, v.ortho / 2, h / 2, -h / 2, 0.1, 60); }
    else cam = new THREE.PerspectiveCamera(v.fov, v.w / v.h, 0.1, 60);
    if (v.up) cam.up.set(...v.up);
    cam.position.set(...v.from); cam.lookAt(...v.at);
    if (v.roll) cam.rotateZ(v.roll);
    r.render(scene, cam);
  };
};
