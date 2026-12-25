// Havola ko'rinishidagi rasmlar: img/ulashish-uz.jpg va img/ulashish-en.jpg (img/ulashish.jpg ustiga app.js dagi raqam va yozuv).
// Ishlatish: NODE_PATH=$(npm root -g) node tools/share_images.js
const fs = require("fs"), path = require("path"), vm = require("vm"), { RU } = require("./topic_pages.js"), { chromium } = require("playwright");
const root = path.join(__dirname, ".."), app = fs.readFileSync(path.join(root, "app.js"), "utf8");
const { DATA, T } = vm.runInNewContext(app.slice(0, app.indexOf("function dur(")) + "; ({ DATA, T })");
const uz = Math.round(DATA.cobaltPriceUZS / DATA.gdpPcMonthlyUZS), my = Math.round(DATA.sagaYearsMY * 12);
const uri = (f, m) => `data:${m};base64,${fs.readFileSync(path.join(root, f)).toString("base64")}`;
const html = (t) => `<!DOCTYPE html><style>
@font-face{font-family:XC;font-weight:800;src:url(${uri("fonts/sofia-sans-extra-condensed-latin.woff2", "font/woff2")})}
@font-face{font-family:UI;font-weight:600;src:url(${uri("fonts/sofia-sans-latin.woff2", "font/woff2")})}
@font-face{font-family:RU;font-weight:600 800;src:url(${uri("fonts/sofia-sans-cyrillic.woff2", "font/woff2")})}
body{margin:0;width:1200px;height:630px;background:url(${uri("img/ulashish.jpg", "image/jpeg")});color:#f2f3f7;font-family:UI,RU;font-weight:600}
h1{position:absolute;left:56px;top:30px;margin:0;font:800 76px/1 XC,RU}
.r{position:absolute;top:126px;display:flex;align-items:center;gap:22px;font-size:32px;line-height:1.15}
.p{font:800 112px/1 XC,RU;background:#f4f5f3;color:#12151d;border-radius:10px;padding:8px 24px 4px;white-space:nowrap}
.p small{font-size:56px}
.b{position:absolute;right:48px;bottom:30px;font:800 40px/1 XC,RU;color:#f4c20d}
</style><h1${t.uzn === RU.uzn ? ' style="font-size:52px;top:42px"' : ""}>${t.og_line}</h1>
<div class="r" style="left:56px"><span class="p">${uz} <small>${t.og_unit}</small></span><span>${t.uzn}<br>Chevrolet Cobalt</span></div>
<div class="r" style="left:660px"><span class="p">${my} <small>${t.og_unit}</small></span><span>${t.myn}<br>Proton Saga</span></div>
<div class="b">Qarorlar narxi</div>`;
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1200, height: 630 } });
  for (const l of ["uz", "en", "ru"]) {
    await p.setContent(html(T[l] || RU)); await p.evaluate(() => document.fonts.ready);
    await p.screenshot({ path: path.join(root, `img/ulashish-${l}.jpg`), type: "jpeg", quality: 88 });
  }
  await b.close();
})();
