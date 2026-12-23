// Reduces every panel with an error limit, normals weighted in: node reduce.mjs in out (see mesh.py, reduce_all)
import { createRequire } from "node:module"; import { pathToFileURL } from "node:url"; import { readFileSync, writeFileSync } from "node:fs";
const req = createRequire((process.env.CARS3D_NPM || "/tmp/L/v") + "/x.js"); const { MeshoptSimplifier: S } = await import(pathToFileURL(req.resolve("meshoptimizer")).href); await S.ready;
S.useExperimentalFeatures = true;
const raw = readFileSync(process.argv[2]), b = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength), d = new DataView(b); let o = 4; const out = [];
for (let k = 0, n = d.getInt32(0, true); k < n; k++) {
  const nv = d.getInt32(o, true), ni = d.getInt32(o + 4, true), err = d.getFloat32(o + 8, true), w = d.getFloat32(o + 12, true); o += 16;
  const P = new Float32Array(b, o, nv * 3); o += nv * 12; const N = new Float32Array(b, o, nv * 3); o += nv * 12; const I = new Uint32Array(b, o, ni); o += ni * 4;
  const [R] = S.simplifyWithAttributes(I, P, 3, N, 3, [w, w, w], null, 0, err, ["ErrorAbsolute"]);
  out.push(Buffer.from(new Int32Array([R.length]).buffer), Buffer.from(R.buffer, R.byteOffset, R.byteLength));
}
writeFileSync(process.argv[3], Buffer.concat(out));
