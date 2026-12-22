// A packed car file back to plain floats, for the checks: node unpack.mjs in.glb out.glb
// Needs, in the folder CARS3D_NPM (default /tmp/L/v): npm i @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer gltf-validator
import { createRequire } from "node:module"; import { pathToFileURL } from "node:url"; import { readFileSync } from "node:fs";
const req = createRequire((process.env.CARS3D_NPM || "/tmp/L/v") + "/x.js"), load = (n) => import(pathToFileURL(req.resolve(n)).href);
const { NodeIO } = await load("@gltf-transform/core"), { ALL_EXTENSIONS } = await load("@gltf-transform/extensions"), { dequantize } = await load("@gltf-transform/functions");
const { MeshoptDecoder } = await load("meshoptimizer"); await MeshoptDecoder.ready;
const [, , inp, out] = process.argv;
const v = req("gltf-validator"), rep = await v.validateBytes(new Uint8Array(readFileSync(inp)), { ignoredIssues: ["UNSUPPORTED_EXTENSION"] });
const doc = await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder }).read(inp);
await doc.transform(dequantize());
doc.getRoot().listExtensionsUsed().forEach((e) => { if (/meshopt|quantiz/i.test(e.extensionName)) e.dispose(); });
await new NodeIO().registerExtensions(ALL_EXTENSIONS).write(out, doc);
console.log(JSON.stringify({ errors: rep.issues.numErrors, messages: rep.issues.messages.filter((m) => m.severity === 0).slice(0, 5).map((m) => m.code + " " + m.pointer) }));
