// DATA.delay dagi E va R yillarini kod jadvali (kod_jadvali.csv) bilan solishtiradi.
// Ishlatish: node tools/check_delay.js /mnt/project-files/holatlar/kod_jadvali.csv [P4,P8,H1,H2]
const fs = require("fs"), path = require("path"), vm = require("vm");
const csvPath = process.argv[2], ids = (process.argv[3] || "P4,P8,H1,H2").split(",");
if (!csvPath) { console.error("CSV yo'li berilmadi"); process.exit(2); }

function parseCSV(text) {
  const rows = []; let row = [], f = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === ",") { row.push(f); f = ""; }
    else if (c === "\n") { row.push(f); rows.push(row); row = []; f = ""; }
    else if (c !== "\r") f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  const head = rows.shift();
  return rows.filter((r) => r.length > 1).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] || ""])));
}

const src = fs.readFileSync(path.join(__dirname, "..", "app.js"), "utf8");
const DATA = vm.runInNewContext(src.slice(0, src.indexOf("const T =")) + "; DATA");
const csv = Object.fromEntries(parseCSV(fs.readFileSync(csvPath, "utf8")).map((r) => [r.case, r]));

let fail = 0;
for (const id of ids) {
  const c = csv[id], d = DATA.delay.find((r) => r.id === id);
  if (!c || !d) { console.log(`FAIL ${id}: ${!c ? "CSV da yo'q" : "DATA.delay da yo'q"}`); fail++; continue; }
  const eCsv = /^\d{4}$/.test(c.E_year) ? Number(c.E_year) : null;
  const rCsv = /^\d{4}-\d{2}-\d{2}$/.test(c.R_date) ? Number(c.R_date.slice(0, 4)) : null;  // "ochiq" yoki bo'sh = null
  const okE = eCsv === d.E, okR = rCsv === d.R;
  const L = d.E == null ? null : (d.R != null ? d.R - d.E : "ochiq");
  console.log(`${okE && okR ? "OK  " : "FAIL"} ${id}: E csv=${eCsv} data=${d.E} | R csv=${rCsv} data=${d.R} | L=${L} | status=${d.status}`);
  if (!(okE && okR)) fail++;
}
console.log(fail ? `${fail} ta mos kelmadi` : `Hammasi mos: ${ids.length} ta holat`);
process.exit(fail ? 1 : 0);
