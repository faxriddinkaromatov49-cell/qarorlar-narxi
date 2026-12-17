// node check.mjs [glb] : glTF validator, symmetry, ground contact, face direction.
import fs from "node:fs";
import path from "node:path";
import validator from "gltf-validator";
const file = process.argv[2] ?? path.join(import.meta.dirname, "../out/cobalt.glb");
const data = fs.readFileSync(file);
const rep = await validator.validateBytes(new Uint8Array(data));
console.log("validator:", JSON.stringify(rep.issues));

const jl = data.readUInt32LE(12), g = JSON.parse(data.subarray(20, 20 + jl)), bin = data.subarray(28 + jl);
const read = (a) => { const A = g.accessors[a], V = g.bufferViews[A.bufferView], n = A.count * (A.type === "VEC3" ? 3 : 1), o = V.byteOffset ?? 0;
  return Array.from({ length: n }, (_, i) => A.componentType === 5126 ? bin.readFloatLE(o + i * 4) : bin.readUInt16LE(o + i * 2)); };
const tris = [];
(function walk(i, at, flip, s) {
  const n = g.nodes[i], t = n.translation ?? [0, 0, 0]; s *= n.scale?.[0] ?? 1;
  at = at.map((v, k) => v + t[k] * s); if (n.rotation) flip = -flip;
  if (n.mesh != null) for (const p of g.meshes[n.mesh].primitives) {
    const P = read(p.attributes.POSITION), N = read(p.attributes.NORMAL), I = read(p.indices);
    const pt = (A, j, w) => [A[j * 3] * flip * w, A[j * 3 + 1] * w, A[j * 3 + 2] * flip * w];
    for (let k = 0; k < I.length; k += 3) tris.push({ name: n.name, p: [0, 1, 2].map((m) => pt(P, I[k + m], s).map((v, q) => v + at[q])), n: [0, 1, 2].map((m) => pt(N, I[k + m], 1)) });
  }
  for (const c of n.children ?? []) walk(c, at, flip, s);
})(g.scenes[0].nodes[0], [0, 0, 0], 1, 1);
const sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
for (const t of tris) t.g = cross(sub(t.p[1], t.p[0]), sub(t.p[2], t.p[0]));
const all = tris.flatMap((t) => t.p), lo = [0, 1, 2].map((k) => all.reduce((m, p) => Math.min(m, p[k]), 9)), hi = [0, 1, 2].map((k) => all.reduce((m, p) => Math.max(m, p[k]), -9));
console.log("triangles:", tris.length, " KB:", (data.length / 1000).toFixed(1), " box:", lo.map((v) => v.toFixed(3)), hi.map((v) => v.toFixed(3)));
for (const w of ["front-left", "front-right", "back-left", "back-right"])
  console.log(`lowest point of tire-${w}:`, Math.min(...tris.filter((t) => t.name === "tire-" + w).flatMap((t) => t.p.map((p) => p[1]))).toFixed(5));
const key = (p, s) => [p[0] * s, p[1], p[2]].map((v) => Math.round(v * 2e3) + 0).join();
const set = new Set(all.map((p) => key(p, 1))), near = (p) => { for (const a of [0, 4e-4, -4e-4]) for (const b of [0, 4e-4, -4e-4]) for (const c of [0, 4e-4, -4e-4]) if (set.has(key([p[0] + a, p[1] + b, p[2] + c], -1))) return true; return false; };
console.log("points without a mirror twin:", all.filter((p) => !near(p)).length);
console.log("faces against their own normals:", tris.filter((t) => t.n.some((n) => dot(n, t.g) < 0) && Math.hypot(...t.g) > 1e-6).length);
// From outside, the first face a ray meets must face the viewer.
let hits = 0; const bad = {}, where = []; let seed = 1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
for (let i = 0; i < 20000; i++) {
  const target = lo.map((l, k) => l + (hi[k] - l) * rnd()), a = rnd() * 2 * Math.PI, e = Math.asin(rnd() * 1.6 - 0.8);
  const d = [Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a)], o = target.map((v, k) => v - d[k] * 8);
  let best = 1e9, face = null;
  for (const t of tris) {
    const den = dot(t.g, d); if (Math.abs(den) < 1e-14) continue;
    const u = dot(t.g, sub(t.p[0], o)) / den; if (u <= 0 || u >= best) continue;
    const q = o.map((v, k) => v + d[k] * u); let ok = true;
    for (let k = 0; k < 3 && ok; k++) ok = dot(cross(sub(t.p[(k + 1) % 3], t.p[k]), sub(q, t.p[k])), t.g) >= 0;
    if (ok) { best = u; face = [t.name, den]; }
  }
  if (face) { hits++; if (face[1] > 0) where.push(`${face[0]} near ${o.map((v, k) => (v + d[k] * best).toFixed(3))}`);
    if (face[1] > 0) bad[face[0]] = (bad[face[0]] ?? 0) + 1; }
}
console.log(`rays from outside: ${hits} hits, seeing a back face:`, bad, where.slice(0, 5));
