// 10 qaror sahifalari: har biri bitta savol. Yil, manba, iqtibos va hujjat DATA.delay dan, izohlar T dan; bu yerda faqat savol va bog'lovchi gap.
const NOW = 2026;      // app.js dagi DELAY_NOW bilan bir xil bo'lishi shart (tools/build_pages.js tekshiradi)
const esc = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
const Q = {
  P1: { slug: ["import-mashina-boji", "uzbekistan-car-import-duty"], q: ["Import mashinaga boj qancha va u hali amaldami?", "How high is Uzbekistan's car import duty, and is it still in force?"],
    a: ["Boj va boshqa to'lovlar chet el mashinasi narxining 70 foizi va undan ko'pini tashkil qilishi mumkin (KPMG, 2024). Elektr mashinalar 2030 yilgacha bojdan ozod qilingan. ", "Duties and other charges can reach 70% or more of a foreign car's value (KPMG, 2024). Electric cars are exempt from import duty until 2030. "] },
  H6: { slug: ["chet-eldan-mashina-olib-kirish-qoidalari", "uzbekistan-car-import-rules"], q: ["Chet eldan mashina olib kirish qoidasi: 2024 yildan nima o'zgardi?", "Uzbekistan's car import rules: what changed in 2024?"],
    a: ["2024 yildan xususiy importchilar uchun sertifikat va sinov talab qilinadi. ", "Since 2024 private importers have needed certification and testing. "] },
  P4: { slug: ["paxta-davlat-buyurtmasi", "uzbekistan-cotton-state-order"], q: ["Paxta davlat buyurtmasi qachon bekor qilingan?", "When did Uzbekistan abolish the cotton state order?"] },
  P5: { slug: ["paxtada-majburiy-mehnat", "uzbekistan-cotton-forced-labour"], q: ["Paxtada majburiy mehnat qachon rasman bekor qilingan?", "When did Uzbekistan formally end forced labour in cotton?"] },
  H2: { slug: ["paxta-toqimachilik-klasterlari", "uzbekistan-cotton-clusters"], q: ["Paxta-to'qimachilik klasterlari: fermer paxtani kimga sotishi mumkin?", "Uzbekistan's cotton clusters: who can farmers sell to?"],
    a: ["2018 yildan fermer faqat o'z tumanidagi korxonaga sotishi shart edi. 2025 yilgi farmon uni o'z viloyatidagi istalgan klasterga o'tkazgan. Fermer hali ham o'z viloyatiga bog'langan. ", "From 2018 farmers could sell only to their district's firm. A 2025 decree moved them to any cluster in the same region. Farmers are still tied to their region. "] },
  P6: { slug: ["galla-davlat-buyurtmasi", "uzbekistan-wheat-state-order"], q: ["G'alla davlat buyurtmasi qachon bekor qilingan?", "When did Uzbekistan abolish the wheat state order?"] },
  P8: { slug: ["valyuta-cheklovi-2017", "uzbekistan-currency-reform-2017"], q: ["2017 yilgi valyuta islohoti: valyuta cheklovi qachon bekor qilingan?", "Uzbekistan's 2017 currency reform: when did the controls end?"] },
  H1: { slug: ["svet-va-gaz-tariflari", "uzbekistan-energy-tariffs"], q: ["Svet va gaz tariflari: aholi tannarxdan past narx to'laydimi?", "Uzbekistan's energy tariffs: are households charged below cost?"],
    a: ["Ha. Aholi uchun tannarxdan past narx 1993 yilda joriy qilingan. 2019 yilda qisman yengillashtirilgan, lekin asosiy qismi qolgan. ", "Yes. Pricing household energy below the cost of supply dates from 1993. It was partly eased in 2019, but the core remains. "] },
  P2: { slug: ["navoiy-erkin-iqtisodiy-zonasi", "navoi-free-economic-zone"], q: ["Navoiy erkin iqtisodiy zonasi qachon tashkil topgan va imtiyozlari nima berdi?", "Navoi free economic zone: when was it set up, and did its tax breaks work?"],
    a: ["Zona 2008 yilda tashkil etilgan. 2018 yilgi BMT hisobotida erkin iqtisodiy zonalardagi imtiyozlar xorijiy investorlarni jalb qilmayapti deb yozilgan. ", "The zone dates from 2008. A 2018 UN report said the privileges in free economic zones do not attract foreign investors. "] },
  P10: { slug: ["qirgiziston-chegarasi", "uzbekistan-kyrgyzstan-border"], q: ["Qirg'iziston chegarasi qachon qayta ochila boshlagan?", "When did the Uzbekistan-Kyrgyzstan border reopen?"] }
};
// Bekor qilingan to'rt qaror: nima bekor qilingani aniq aytiladi (majburiy mehnat emas, kvota; mustaqillik emas, buyurtma)
const SUBJ = {
  P4: ["Paxta davlat buyurtmasi", "The cotton state order was"],
  P5: ["Tashkilotlardan terimchi yuborishni talab qilgan kvotalar", "The quotas requiring organisations to send pickers were"],
  P6: ["G'alla davlat buyurtmasi", "The wheat state order was"],
  P8: ["Valyuta cheklovlari", "The currency controls were"]
};
const li = (html) => html.match(/<li>[\s\S]*?<\/li>/g).map((x) => x.replace(/<\/?li>/g, ""));
exports.decisionPages = ({ DATA, T }) => Object.keys(Q).map((id) => {
  const r = DATA.delay.find((x) => x.id === id), q = Q[id];
  return {
    id, now: NOW, slug: { uz: q.slug[0], en: q.slug[1] }, sources: [], extraSources: id === "P1" ? DATA.sources.policy.filter(([, u]) => /kpmg|2022\/12\/19/i.test(u)).map(([s, url]) => ({ src: s.replace(/\.$/, ""), url })) : [], pic: "qarorlar/" + id,
    make(l) {
      const t = T[l], k = t.tl, u = l === "uz", loc = (x) => typeof x === "string" ? x : x[l], [name, what] = t.cases[id];
      const date = (d) => { const [y, m, dd] = d.split("-"); return k.date(+y, k.months[+m - 1], dd ? +dd : undefined); };
      const link = (x) => `<a href="${esc(x.url)}" rel="noopener">${esc(loc(x.name))}</a>`;
      const n = (r.R || NOW) - r.E, least = r.eOrEarlier ? (u ? "kamida " : "at least ") : "", early = r.eOrEarlier ? " " + k.orEarlier : "";
      const s = r.eSrc, lim = li(t.delay_note);
      const subj = SUBJ[id] && SUBJ[id][u ? 0 : 1], span = u ? ` Yillar bo'yicha hisoblasak (${r.E} dan ${r.R || NOW} gacha), bu ${least}${n} yil.` : ` Counted by calendar year (${r.E} to ${r.R || NOW}), that is ${least}${n} years.`;
      const harmLine = id === "P8" ? (u ? `Yangilik maqolasi zararni ${r.E} yilda oldindan aytgan.` : `A news article warned of the harm in ${r.E}.`)
        : r.noAct ? (u ? `Yopilishning zarari ochiq manbada ${r.E} yilda${early} yozilgan.` : `A public source reported the cost of the closure in ${r.E}${early}.`)
        : u ? `Zarari ochiq manbada ${r.E} yilda${early} yozilgan.` : `A public source reported the cost in ${r.E}${early}.`;
      const lead = (q.a ? q.a[u ? 0 : 1] : "") + (r.R ? (u ? `${subj} ${date(r.rAct.date)}da rasman bekor qilingan. ${harmLine}${span}` : `${subj} formally repealed on ${date(r.rAct.date)}. ${harmLine}${span}`)
        : r.noAct ? (u ? `O'tish punktlari amalda ${r.noAct.year} yildan ochila boshlagan, lekin yopilishni bekor qilgan rasmiy hujjat topilmadi. ${harmLine}` : `Crossing points began to reopen in practice in ${r.noAct.year}, but no formal repealing act was found. ${harmLine}`)
        : (u ? `Qaror ${NOW} yilda hali amalda. ${harmLine}${span}` : `As of ${NOW} the decision is still in force. ${harmLine}${span}`));
      const quote = s.quote ? `<blockquote lang="${s.quoteLang || "en"}">${esc(s.quote)}</blockquote>` + (u ? (s.quoteUz ? `<p><b>${k.glossLbl}:</b> ${esc(s.quoteUz)}</p>` : "") : (s.ctxEn ? `<p>${esc(s.ctxEn)}</p>` : "")) : "";
      const act = r.rAct ? `<p>${link(r.rAct)}, ${date(r.rAct.date)}.</p>` : r.noAct ? `<p>${k.noActCard(r.noAct.year, `${link(r.noAct)}, ${date(r.noAct.date)}`)}</p>` : `<p>${u ? "Bekor qilgan hujjat yo'q: qaror hali amalda." : "There is no repealing act: the decision is still in force."}</p>`;
      return {
        title: `${q.q[u ? 0 : 1]} | Qarorlar narxi`,
        desc: subj ? lead : `${name}. ${lead}`, h1: q.q[u ? 0 : 1], lead, small: true,
        body: [
          [k.what, `<p><b>${name}.</b> ${what}.${r.D != null ? " " + k.introduced(r.D) + "." : ""}</p>` + (id === "P1" ? `<p>${t.boj_p}</p>` : "")],
          [k.harm, `<p>${link(s)}${s.date ? `, ${date(s.date)}` : `, ${s.year}`}. ${k.kindLbl}: ${esc(loc(s.kind))}.</p>${quote}` + (r.eOrEarlier ? `<p>${k.earlyNote}</p>` : "")],
          [k.act, act + (r.Q != null && r.qAct ? `<p>${k.partial(r.Q, link(r.qAct))}</p>` : "") + (r.after ? `<p>${esc(loc(r.after))}${r.after.url ? ` <a href="${esc(r.after.url)}" rel="noopener">lex.uz</a>` : ""}</p>` : "")]
        ],
        not: [k.not_h || t.tl_not_h, [lim[2], r.R ? lim[3] : r.noAct ? null : lim[4].replace(/ [^.]*(?:[Bb]ars|[Cc]hiziqlar)[^.]*\.\s*$/, ""), ["P4", "P6"].includes(id) ? lim[6] : null].filter(Boolean).join(" ")],
        cta: u ? ["10 ta qarorni birga ko'rish", "Bu sahifa 10 ta qaror solishtirilgan tadqiqotning bir qismi. Yillar qoidasi oldindan yozib qo'yilgan."] : ["See all ten decisions", "This page is part of a study comparing ten decisions. The rules for the years were written in advance."],
        ctaHref: "../#qarorlar"
      };
    }
  };
});
