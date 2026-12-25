// uz/index.html, en/index.html, sitemap.xml va index.html dagi SEO blokini yasaydi. Bu uch fayl qo'lda tahrirlanmaydi:
// index.html (shablon) yoki app.js (matn) o'zgarsa, shu skript qayta ishga tushiriladi.
// Nega: matnni app.js chizadi, qidiruv tizimi va havola ko'rinishi esa tayyor HTML ni o'qiydi; har tilga alohida manzil kerak.
// Ishlatish: node tools/build_pages.js [--check]   (--check: hech narsa yozmaydi, eskirgan fayl bo'lsa xato beradi)
const fs = require("fs"), path = require("path"), vm = require("vm");
const root = path.join(__dirname, ".."), check = process.argv.includes("--check");
const SITE = "https://faxriddinkaromatov49-cell.github.io/qarorlar-narxi/";
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");
const app = read("app.js");
const { DATA, T } = vm.runInNewContext(app.slice(0, app.indexOf("function dur(")) + "; ({ DATA, T })");
const months = [Math.round(DATA.cobaltPriceUZS / DATA.gdpPcMonthlyUZS), Math.round(DATA.sagaYearsMY * 12)];
const esc = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
const nb = (s) => s.replace(/(\d) (?=\d{3}(?!\d))/g, "$1\u00a0");      // app.js render() dagi qoida

const ALTERNATES = [["uz", "uz/"], ["en", "en/"], ["x-default", ""]];
// Yuklab olinadigan narxlar jadvali: Google Dataset Search uchun. Muallif nomi ataylab yozilmagan (saytda muallif ismi yo'q).
const dataset = (l) => ({
  "@context": "https://schema.org", "@type": "Dataset",
  name: l === "uz" ? "Yangi mashina narxlari: O'zbekiston, Qozog'iston va Malayziya, 2018-2025" : "New car prices in Uzbekistan, Kazakhstan and Malaysia, 2018-2025",
  description: l === "uz" ? "O'zbekiston, Qozog'iston va Malayziyada yangi mashinalarning 2018-2025 yillardagi narxlari, har birining sanasi va manbasi bilan. Narxni jon boshiga YaIM bilan solishtirish uchun yig'ilgan." : "Prices of new cars in Uzbekistan, Kazakhstan and Malaysia for 2018-2025, each with its date and source. Collected to compare car prices with GDP per person.",
  url: SITE + l + "/", inLanguage: l, isAccessibleForFree: true, license: "https://creativecommons.org/licenses/by/4.0/",
  creator: { "@type": "Organization", name: "Qarorlar narxi", url: SITE },
  distribution: ["narxlar_1ish.csv"].map((f) => ({ "@type": "DataDownload", encodingFormat: "text/csv", contentUrl: SITE + "data/" + f }))
});
function seo(l, page) {
  const t = T[l], title = esc(t.seo_title), desc = esc(t.seo_desc(...months)), self = SITE + l + "/";
  return [
    `<title>${title}</title>`,
    `<meta name="description" content="${desc}">`,
    `<link rel="canonical" href="${self}">`,
    ...ALTERNATES.map(([h, p]) => `<link rel="alternate" hreflang="${h}" href="${SITE + p}">`),
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="Qarorlar narxi">`,
    `<meta property="og:locale" content="${l === "uz" ? "uz_UZ" : "en_US"}">`,
    `<meta property="og:title" content="${title}">`,
    `<meta property="og:description" content="${desc}">`,
    `<meta property="og:url" content="${self}">`,
    `<meta property="og:image" content="${SITE}img/ulashish-${l}.jpg">`,
    `<meta property="og:image:width" content="1200">`,
    `<meta property="og:image:height" content="630">`,
    `<meta property="og:image:alt" content="${esc(t.og_alt(...months))}">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    ...(page ? [`<script type="application/ld+json">${JSON.stringify(dataset(l)).replace(/</g, "\\u003c")}</script>`] : [])
  ].join("\n");
}
const START = /(<!-- SEO:start[^\n]*-->\n)[\s\S]*?(<!-- SEO:end -->)/;
function swap(s, re, fn) { if (!re.test(s)) throw new Error("index.html da topilmadi: " + re); return s.replace(re, fn); }

const base = swap(read("index.html"), START, (_, a, b) => a + seo("uz", false) + "\n" + b);
function page(l) {
  const t = T[l];
  let s = swap(base, START, (_, a, b) => `<!-- Bu faylni tools/build_pages.js yasagan. Qo'lda o'zgartirilmaydi. -->\n<script>window.QN_PAGE = "${l}"; window.QN_ROOT = "../";</script>\n` + seo(l, true));
  s = swap(s, /<html lang="uz">/, () => `<html lang="${l}">`);
  // fayl yo'llari bir papka yuqoriga
  s = s.replace(/\b(href|src)="(?=(?:img|css|js|fonts|data|vendor|app\.js|LICENSE\.md)\b)/g, '$1="../')
    .replace(/\bsrcset="([^"]+)"/g, (_, v) => `srcset="${v.replace(/(^|,\s*)img\//g, "$1../img/")}"`);
  // tayyor matn: app.js ishga tushganda xuddi shu matnni qayta yozadi
  s = s.replace(/(<(\w+)\b[^>]*\bdata-i18n="(\w+)"[^>]*>)(<\/\2>)/g, (m, open, tag, key, close) => {
    if (typeof t[key] !== "string") throw new Error(`${l}: "${key}" matni yo'q`);
    return open + nb(t[key]).replace(/href="(?=(?:data|kod)\/)/g, 'href="../') + close;
  });
  s = s.replace(/data-alt="(\w+)"([^>]*?) alt=""/g, (m, key, mid) => `data-alt="${key}"${mid} alt="${esc(t[key])}"`);
  s = s.replace(/(<noscript>[\s\S]*?)href="uz\/"([\s\S]*?)href="en\/"/, '$1href="../uz/"$2href="../en/"');
  return s;
}
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${["uz", "en"].map((l) => `  <url>\n    <loc>${SITE}${l}/</loc>\n${ALTERNATES.map(([h, p]) => `    <xhtml:link rel="alternate" hreflang="${h}" href="${SITE + p}"/>`).join("\n")}\n  </url>`).join("\n")}
</urlset>
`;
let old = 0;
for (const [f, s] of [["index.html", base], ["uz/index.html", page("uz")], ["en/index.html", page("en")], ["sitemap.xml", sitemap]]) {
  const p = path.join(root, f), same = fs.existsSync(p) && fs.readFileSync(p, "utf8") === s;
  if (!same) { old++; if (!check) { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, s); } }
  console.log(`${same ? "bir xil " : check ? "ESKIRGAN" : "yozildi "} ${f}`);
}
process.exit(check && old ? 1 : 0);
