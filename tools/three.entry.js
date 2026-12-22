// three.js r187 (WebGL build), the glTF loader and the meshopt decoder (the car files are meshopt-compressed)
// as one ES module for js/stage/*. Rebuild: see tools/build_three.sh
export * from "three";
export { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
export { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
