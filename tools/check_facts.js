// Redizayn faktlarga tegmaganini tekshiradi: eski (git ref) va yangi app.js dagi DATA hamda
// lug'atning har bir eski kaliti ikkala tilda bir xil bo'lishi kerak. Yangi kalitlarga ruxsat bor.
// Ishlatish: node tools/check_facts.js [origin/main]
const { execSync } = require("child_process"), fs = require("fs"), path = require("path"), vm = require("vm");
const ref = process.argv[2] || "origin/main";
const load = (src) => vm.runInNewContext(src.slice(0, src.indexOf("function dur(")) + "; ({ DATA, T })");
const oldSrc = execSync(`git show ${ref}:app.js`, { cwd: path.join(__dirname, ".."), encoding: "utf8" });
const newSrc = fs.readFileSync(path.join(__dirname, "..", "app.js"), "utf8");
const A = load(oldSrc), B = load(newSrc);
const norm = (v) => typeof v === "function" ? "fn:" + v.toString() : v;
let fail = 0, n = 0;
function cmp(a, b, p) {
  if (a && typeof a === "object") {
    if (!b || typeof b !== "object") { console.log("FAIL", p, "yo'qolgan yoki turi o'zgargan"); fail++; return; }
    for (const k of Object.keys(a)) cmp(a[k], b[k], p + "." + k);
    if (Array.isArray(a) && a.length !== b.length) { console.log("FAIL", p, "massiv uzunligi"); fail++; }
    return;
  }
  n++;
  if (norm(a) !== norm(b)) { console.log("FAIL", p, JSON.stringify(norm(a)).slice(0, 80), "->", JSON.stringify(norm(b)).slice(0, 80)); fail++; }
}
cmp(A.DATA, B.DATA, "DATA");
if (JSON.stringify(A.DATA) !== JSON.stringify(B.DATA)) { console.log("FAIL DATA JSON farq qiladi"); fail++; }
for (const l of ["uz", "en"]) cmp(A.T[l], B.T[l], "T." + l);
const added = (l) => Object.keys(B.T[l]).filter((k) => !(k in A.T[l]));
console.log(`Tekshirilgan qiymatlar: ${n}. Yangi kalitlar uz: ${added("uz").length}, en: ${added("en").length}.`);
if (added("uz").join() !== added("en").join()) { console.log("FAIL yangi kalitlar ikki tilda bir xil emas"); fail++; }
console.log(fail ? `${fail} ta farq` : "DATA va barcha eski matnlar o'zgarmagan (ikkala tilda).");
process.exit(fail ? 1 : 0);
