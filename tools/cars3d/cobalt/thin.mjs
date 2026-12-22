// Thins dense panels with an error limit, keeping borders and the shading of the dense surface: node thin.mjs in.bin out.bin   (meshoptimizer from CARS3D_NPM)
import { createRequire } from "node:module"; import { pathToFileURL } from "node:url"; import { readFileSync, writeFileSync } from "node:fs";
const req = createRequire((process.env.CARS3D_NPM || "/tmp/L/v") + "/x.js"); const { MeshoptSimplifier: M } = await import(pathToFileURL(req.resolve("meshoptimizer")).href); await M.ready;
const b = readFileSync(process.argv[2]), n = b.readUInt32LE(0); let o = 4; const out = [], ab = (len) => { const a = b.buffer.slice(b.byteOffset + o, b.byteOffset + o + len); o += len; return a; };
for (let i = 0; i < n; i++) {
  const nv = b.readUInt32LE(o), nf = b.readUInt32LE(o + 4), err = b.readFloatLE(o + 8), w = b.readFloatLE(o + 12); o += 16;
  const V = new Float32Array(ab(nv * 12)), N = new Float32Array(ab(nv * 12)), L = new Uint8Array(ab(nv)); o += (4 - nv % 4) % 4; const F = new Uint32Array(ab(nf * 12));
  const [G] = M.simplifyWithAttributes(F, V, 3, N, 3, [w, w, w], L, 0, err, ["ErrorAbsolute"]);
  out.push(Uint32Array.of(G.length / 3), G);
}
writeFileSync(process.argv[3], Buffer.concat(out.map((a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength))));
