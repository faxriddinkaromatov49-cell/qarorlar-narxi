// uz/index.html, en/index.html, mavzu sahifalari (tools/topic_pages.js), sitemap.xml va index.html dagi SEO blokini yasaydi. Yasalgan fayllar qo'lda tahrirlanmaydi:
// index.html (shablon) yoki app.js (matn) o'zgarsa, shu skript qayta ishga tushiriladi.
// Nega: matnni app.js chizadi, qidiruv tizimi va havola ko'rinishi esa tayyor HTML ni o'qiydi; har tilga alohida manzil kerak.
// Ishlatish: node tools/build_pages.js [--check]   (--check: hech narsa yozmaydi, eskirgan fayl bo'lsa xato beradi)
const fs = require("fs"), path = require("path"), vm = require("vm");
const root = path.join(__dirname, ".."), check = process.argv.includes("--check");
const SITE = "https://faxriddinkaromatov49-cell.github.io/qarorlar-narxi/";
// Kirganlar hisoblagichi (GoatCounter) hisob nomi: https://<nom>.goatcounter.com . Bo'sh bo'lsa, hisoblagich ham, u haqdagi gap ham saytga qo'yilmaydi.
// vendor/count.js: GoatCounter skripti (ISC litsenziyasi), manzil: github.com/arp242/goatcounter, public/count.js
const COUNTER = process.env.QN_COUNTER || "qarorlar";
const counter = (up) => COUNTER ? `<script data-goatcounter="https://${COUNTER}.goatcounter.com/count" async src="${up}vendor/count.js"></script>\n` : "";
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

/* Mavzu sahifalari: JavaScriptsiz oddiy HTML, /uz/<slug>/ va /en/<slug>/ . Bosh sahifa pastidagi havolalar orqali topiladi. */
const topics = require("./topic_pages.js").pages({ DATA, T, months });
const delayNow = +app.match(/DELAY_NOW = (\d+)/)[1];
for (const tp of topics) if (tp.now && tp.now !== delayNow) throw new Error("topic_decisions.js: NOW app.js dagi DELAY_NOW dan farq qiladi");
const langs = (tp) => Object.keys(tp.slug);
const topicPath = (tp, l) => `${l}/${tp.slug[l]}/`;
const topicLinks = topics.filter((tp) => tp.home).map((tp) => `    <br>${langs(tp).map((l) => `<a href="${topicPath(tp, l)}" lang="${l}">${tp.make(l).h1}</a>`).join(" · ")}\n`).join("");
const base = [[/(<!-- COUNT:start[^\n]*-->\n)[\s\S]*?( *<!-- COUNT:end -->)/, COUNTER ? `    <br><span data-i18n="count_note"></span>\n` : ""], [/(<!-- COUNTJS:start[^\n]*-->\n)[\s\S]*?(<!-- COUNTJS:end -->)/, counter("")]].reduce((s, [re, x]) => swap(s, re, (_, a, b) => a + x + b), swap(swap(read("index.html"), START, (_, a, b) => a + seo("uz", false) + "\n" + b),
  /(<!-- TOPICS:start[^\n]*-->\n)[\s\S]*?( *<!-- TOPICS:end -->)/, (_, a, b) => a + topicLinks + b));
function page(l) {
  const t = T[l];
  let s = swap(base, START, (_, a, b) => `<!-- Bu faylni tools/build_pages.js yasagan. Qo'lda o'zgartirilmaydi. -->\n<script>window.QN_PAGE = "${l}"; window.QN_ROOT = "../";</script>\n` + seo(l, true));
  s = swap(s, /<html lang="uz">/, () => `<html lang="${l}">`);
  // fayl yo'llari bir papka yuqoriga
  s = s.replace(/\b(href|src)="(?=(?:img|css|js|fonts|data|vendor|app\.js|LICENSE\.md)\b|(?:uz|en|ru)\/[a-z])/g, '$1="../')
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
const RU_COUNT = { count_note: "Число посещений считает сервис GoatCounter (страница, откуда пришли, браузер, экран и страна). Cookie не используются." };
const langName = { uz: "O'zbekcha", ru: "Русский", en: "English" };
const RU = { alt_navbat: "Кадр из 3D-модели: одинаковые белые Cobalt стоят в очереди на вечерней дороге", model_credit: "3D-модель машины: сделана программным кодом для этого сайта", foot: "Qarorlar narxi. Независимое ученическое исследование." };
const word = { uz: ["Manbalar", "Boshqa savollar"], ru: ["Источники", ""], en: ["Sources", "Other questions"] };
const topicAlts = (tp) => langs(tp).map((l) => [l, topicPath(tp, l)]);
function topicPage(tp, l) {
  const c = tp.make(l), t = T[l] || RU, self = SITE + topicPath(tp, l);
  const src = [...new Map(tp.sources.flatMap((g) => DATA.sources[g]).concat((tp.extraSources || []).map((n) => [n.src + ".", n.url])).map((s) => [s[1], s])).values()];
  const card = tp.id ? ["qarorlar/" + tp.id, "960x640", "3 / 2"] : null, rest = topics.filter((x) => x !== tp && x.slug[l] && (!tp.near || tp.near.includes(x.id) || x === topics[0]));      // qaror sahifasida 4 ta yaqin savol, mashina sahifalarida hammasi
  const pic = card ? `<figure><picture><source type="image/webp" srcset="../../img/${card[0]}-480.webp 480w, ../../img/${card[0]}-960.webp 960w" sizes="(max-width: 50rem) 92vw, 46rem"><img src="../../img/${card[0]}-960.jpg" width="960" height="640" decoding="async" alt=""></picture><figcaption class="small">${t.ill_credit}</figcaption></figure>`
    : `<figure><picture><source type="image/webp" srcset="../../img/navbat-480.webp 480w, ../../img/navbat-960.webp 960w, ../../img/navbat-1600.webp 1600w" sizes="(max-width: 50rem) 92vw, 46rem"><img src="../../img/navbat-960.jpg" width="960" height="418" loading="lazy" decoding="async" alt="${esc(t.alt_navbat)}"></picture><figcaption class="small">${t.model_credit}</figcaption></figure>`;
  const chart = c.squares ? `<div class="sq">${c.squares.map(([a, b, n, k]) => `<div class="${k}"><b>${n} ${t.og_unit}</b><span>${a}<br>${b}</span><div aria-hidden="true">${"<i></i>".repeat(n)}</div></div>`).join("")}</div>`
    : c.bars ? `<div class="br">${c.bars.map(([a, n, k, pre]) => `<div class="${k}"><span>${a}</span><b>${pre}${n}%</b><i style="width:${n}%" aria-hidden="true"></i></div>`).join("")}</div>` : "";
  return `<!DOCTYPE html>
<!-- Bu faylni tools/build_pages.js yasagan. Qo'lda o'zgartirilmaydi. -->
<html lang="${l}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(c.title)}</title>
<meta name="description" content="${esc(c.desc)}">
<link rel="canonical" href="${self}">
${topicAlts(tp).map(([h, p]) => `<link rel="alternate" hreflang="${h}" href="${SITE + p}">`).join("\n")}
<meta property="og:type" content="article">
<meta property="og:site_name" content="Qarorlar narxi">
<meta property="og:title" content="${esc(c.h1)}">
<meta property="og:description" content="${esc(c.desc)}">
<meta property="og:url" content="${self}">
<meta property="og:image" content="${SITE}img/ulashish-${l}.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="stylesheet" href="../../css/base.css">
<link rel="stylesheet" href="../../css/page.css">
</head>
<body>
<header class="wrap pg-top"><a class="brand" href="${T[l] ? "../" : "../../"}"><span class="mark" aria-hidden="true"></span>Qarorlar narxi</a>${langs(tp).filter((o) => o !== l).map((o) => `<a class="other" href="../../${topicPath(tp, o)}" lang="${o}" hreflang="${o}">${langName[o]}</a>`).join("")}</header>
<main class="wrap"><article class="pg">
<h1>${c.h1}</h1>
<p class="lead">${nb(c.lead)}</p>
${chart}
${c.note ? `<p class="small">${nb(c.note)}</p>` : ""}
${pic}
${c.body.map(([h, b]) => `<h2>${h}</h2>\n${nb(b)}`).join("\n")}
<section class="not"><h2>${c.not[0]}</h2><p>${nb(c.not[1])}</p></section>
<p style="margin-top:var(--s7)">${c.cta[1]}</p>
<p><a class="go" href="${T[l] ? c.ctaHref || "../" : "../../uz/"}">${c.cta[0]}</a></p>
${src.length ? `<h2>${word[l][0]}</h2>
<ul>${src.map((s) => `<li><a href="${esc(s[1])}" rel="noopener">${s[0]}</a></li>`).join("")}</ul>` : ""}
${rest.length ? `<h2>${word[l][1]}</h2>
<ul>${rest.map((x) => `<li><a href="../${x.slug[l]}/">${x.make(l).h1}</a></li>`).join("")}</ul>` : ""}
<p class="small" style="margin-top:2rem">${t.foot.split(". ").slice(0, 2).join(". ").replace(/\.$/, "")}.${l === "ru" ? " Русский текст переведён с узбекского с помощью ИИ." : ""}${COUNTER ? " " + (T[l] || RU_COUNT).count_note : ""}</p>
</article></main>
${counter("../../")}</body>
</html>
`;
}
const urls = [...["uz", "en"].map((l) => [l + "/", ALTERNATES]), ...topics.flatMap((tp) => langs(tp).map((l) => [topicPath(tp, l), topicAlts(tp)]))];
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls.map(([u, alts]) => `  <url>\n    <loc>${SITE + u}</loc>\n${alts.map(([h, p]) => `    <xhtml:link rel="alternate" hreflang="${h}" href="${SITE + p}"/>`).join("\n")}\n  </url>`).join("\n")}
</urlset>
`;
let old = 0;
for (const [f, s] of [["index.html", base], ["uz/index.html", page("uz")], ["en/index.html", page("en")], ...topics.flatMap((tp) => langs(tp).map((l) => [topicPath(tp, l) + "index.html", topicPage(tp, l)])), ["sitemap.xml", sitemap]]) {
  const p = path.join(root, f), same = fs.existsSync(p) && fs.readFileSync(p, "utf8") === s;
  if (!same) { old++; if (!check) { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, s); } }
  console.log(`${same ? "bir xil " : check ? "ESKIRGAN" : "yozildi "} ${f}`);
}
process.exit(check && old ? 1 : 0);
