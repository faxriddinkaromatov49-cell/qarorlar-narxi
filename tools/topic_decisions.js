// 10 qaror sahifalari: har biri bitta savol. Yil, manba, iqtibos va hujjat DATA.delay dan, izohlar T dan; bu yerda faqat savol va bog'lovchi gap.
const NOW = 2026;      // app.js dagi DELAY_NOW bilan bir xil bo'lishi shart (tools/build_pages.js tekshiradi)
const esc = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
// Har sahifa: q savol, lead javob (E, R va yillar soni shart: pastda tekshiriladi), w qaror nima, near o'xshash savollar.
// Zarar yili oldida "yildayoq" / "as early as": undan oldin ham yozilgan bo'lishi mumkin degani (eOrEarlier), "kamida" / "at least" tushirib qoldirilmaydi.
const Q = {
  P1: { slug: ["import-mashina-boji", "uzbekistan-car-import-duty"], q: ["Import mashinaga boj qancha va u hali amaldami?", "How high is Uzbekistan's car import duty, and is it still in force?"], near: ["H6", "P2", "H1"],
    lead: ["Boj va boshqa to'lovlar chet el mashinasi narxining 70 foizi va undan ham ko'pi bo'lishi mumkin (KPMG, 2024). Elektr mashinalar 2030 yilgacha bojdan ozod qilingan. Boj 2026 yilda ham amalda. Uning zarari haqida 2017 yildayoq yozilgan edi, shundan beri kamida 9 yil bo'ldi.",
      "Duties and other charges can reach 70% or more of a foreign car's value (KPMG, 2024). Electric cars are exempt from import duty until 2030. The duty is still in force in 2026. Its cost was reported as early as 2017, at least 9 years ago."],
    after: ["Boshqacha sanash ham mumkin: AQSh savdo vakilining 2004 yilgi hisoboti olinsa, hozirgacha kamida 22 yil chiqadi. Bu yerda u olinmagan, chunki undagi zarar haqidagi gap umuman import haqida.", "There is another way to count: with a 2004 report of the US Trade Representative the span would be at least 22 years so far. It is not used here because its sentence on harm is about imports in general."] },
  H6: { slug: ["chet-eldan-mashina-olib-kirish-qoidalari", "uzbekistan-car-import-rules"], q: ["Chet eldan mashina olib kirish qoidasi: 2024 yildan nima o'zgardi?", "Uzbekistan's car import rules: what changed in 2024?"], near: ["P1", "P2", "P8"],
    lead: ["2024 yildan xususiy importchilar chet el mashinasi uchun sertifikat olishi va uni sinovdan o'tkazishi kerak. Bu talab 2026 yilda ham amalda. Uning zarari haqida 2024 yildayoq yozilgan edi, shundan beri kamida 2 yil bo'ldi.",
      "Since 2024 private importers have had to get a certificate for a foreign car and have it tested. The rule is still in force in 2026. Its cost was reported as early as 2024, at least 2 years ago."],
    w: ["Chet eldan mashina olib kiradigan xususiy importchilarga sertifikat va sinov talabi qo'yilgan. Talab 2024 yilda kiritilgan.", "Private importers of foreign cars must meet a certification and testing requirement. It was introduced in 2024."] },
  P4: { slug: ["paxta-davlat-buyurtmasi", "uzbekistan-cotton-state-order"], q: ["Paxta davlat buyurtmasi qachon bekor qilingan?", "When did Uzbekistan abolish the cotton state order?"], near: ["P5", "H2", "P6"],
    lead: ["Paxta davlat buyurtmasi 2020 yil 6 martda rasman bekor qilingan. Uning zarari haqida esa 1996 yildayoq yozilgan edi. 1996 dan 2020 gacha sanasak, kamida 24 yil.",
      "The cotton state order was formally repealed on 6 March 2020. Its cost had been reported as early as 1996. Counting from 1996 to 2020, that is at least 24 years."],
    w: ["Fermer paxtasini reja bo'yicha davlatga topshirishi shart edi. Bu tartib 1992 yilda joriy qilingan.", "Farmers had to deliver a set amount of cotton to the state. The system was introduced in 1992."] },
  P5: { slug: ["paxtada-majburiy-mehnat", "uzbekistan-cotton-forced-labour"], q: ["Paxtada majburiy mehnat qachon rasman bekor qilingan?", "When did Uzbekistan formally end forced labour in cotton?"], near: ["P4", "H2", "P6"],
    lead: ["Tashkilotlardan paxtaga terimchi yuborishni talab qilish 2018 yil 10 mayda rasman bekor qilingan. Uning zarari haqida esa 2000 yildayoq yozilgan edi. 2000 dan 2018 gacha sanasak, kamida 18 yil.",
      "The quotas that made organisations send cotton pickers were formally repealed on 10 May 2018. Their cost had been reported as early as 2000. Counting from 2000 to 2018, that is at least 18 years."],
    w: ["Tashkilotlar paxta terimiga odam yuborishi shart edi.", "Organisations were required to send people to pick cotton."] },
  H2: { slug: ["paxta-toqimachilik-klasterlari", "uzbekistan-cotton-clusters"], q: ["Paxta-to'qimachilik klasterlari: fermer paxtani kimga sotishi mumkin?", "Uzbekistan's cotton clusters: who can farmers sell to?"], near: ["P4", "P5", "P6"],
    lead: ["2018 yildan fermer paxtani faqat o'z tumanidagi korxonaga sotishi shart edi. 2025 yilgi farmon buni o'z viloyatidagi istalgan klastergacha kengaytirgan. Fermer hali ham viloyatiga bog'langani uchun bu yerda qaror 2026 yilda ham amalda deb olingan. Uning zarari haqida 2019 yildayoq yozilgan edi, shundan beri kamida 7 yil bo'ldi.",
      "From 2018 farmers could sell their cotton only to the firm in their district. A 2025 decree widened this to any cluster in their region. Farmers are still tied to their region, so the decision is counted here as still in force in 2026. Its cost was reported as early as 2019, at least 7 years ago."],
    w: ["Fermer paxtasini faqat o'z tumanidagi korxonaga (klasterga) sotishi shart edi. Bu tartib 2018 yilda joriy qilingan.", "Farmers were allowed to sell only to their district's firm (the cluster). The system was introduced in 2018."],
    after: ["2025 yilgi farmon (PF-7) fermerni tumanidagi klasterdan viloyatidagi istalgan klasterga o'tkazgan. Hududga bog'liqlik qolgani uchun qaror hali amalda deb yozilgan. \"Tuman\" so'zini qat'iy olsak, u 2025 yilda bekor qilingan bo'lar edi.", "A 2025 decree (UP-7) moved the farmer from the district cluster to any cluster in the same region. A tie to the territory remains, so the decision is recorded as still in force. If \"district\" is read strictly, it would count as repealed in 2025."] },
  P6: { slug: ["galla-davlat-buyurtmasi", "uzbekistan-wheat-state-order"], q: ["G'alla davlat buyurtmasi qachon bekor qilingan?", "When did Uzbekistan abolish the wheat state order?"], near: ["P4", "H2", "P5"],
    lead: ["G'alla davlat buyurtmasi 2020 yil 6 martda rasman bekor qilingan. Uning zarari haqida esa 1997 yildayoq yozilgan edi. 1997 dan 2020 gacha sanasak, kamida 23 yil.",
      "The wheat state order was formally repealed on 6 March 2020. Its cost had been reported as early as 1997. Counting from 1997 to 2020, that is at least 23 years."],
    w: ["Fermer bug'doyni reja bo'yicha davlatga topshirishi shart edi.", "Farmers had to deliver a set amount of wheat to the state."],
    after: ["Majburiyat butunlay yo'qolmagan: 2021 yilgi qaror (PQ-10) bo'yicha fermer sug'oriladigan har gektardan taxminan 2,5 tonna donni birjada bozor narxida sotishi kerak. Bu endi davlatga topshirish rejasi emas. Muqovasida sana yo'q 1996 yilgi hujjat ham hisobga olinsa, muddat 24 yil bo'ladi.", "An obligation remains: under a 2021 resolution (PQ-10) farmers must sell about 2.5 tonnes of grain per irrigated hectare on the commodity exchange at the market price. This is no longer a delivery quota to the state. If an undated 1996 paper is also accepted, the span is 24 years."] },
  P8: { slug: ["valyuta-cheklovi-2017", "uzbekistan-currency-reform-2017"], q: ["2017 yilgi valyuta islohoti: valyuta cheklovi qachon bekor qilingan?", "Uzbekistan's 2017 currency reform: when did the controls end?"], near: ["P1", "P2", "H1"],
    lead: ["Valyuta cheklovlari 2017 yil 2 sentabrda rasman bekor qilingan. Ular zarar keltirishi haqida esa 1996 yilda bir yangilik maqolasi ogohlantirgan edi. 1996 dan 2017 gacha sanasak, 21 yil.",
      "The currency controls were formally repealed on 2 September 2017. A news article had warned of their harm in 1996. Counting from 1996 to 2017, that is 21 years."],
    w: ["Alohida rasmiy kurs bor edi va valyuta almashtirish cheklangan edi.", "There was a separate official rate, and exchanging currency was limited."] },
  H1: { slug: ["svet-va-gaz-tariflari", "uzbekistan-energy-tariffs"], q: ["Svet va gaz tariflari: aholi tannarxdan past narx to'laydimi?", "Uzbekistan's energy tariffs: are households charged below cost?"], near: ["P1", "P8", "P2"],
    lead: ["Ha. Bu tartib 1993 yilda joriy qilingan. 2019 yilda qisman yengillashtirilgan, lekin asosiy qismi 2026 yilda ham amalda. Uning zarari haqida 2007 yildayoq yozilgan edi, shundan beri kamida 19 yil bo'ldi.",
      "Yes. The practice dates from 1993. It was partly eased in 2019, but the core is still in force in 2026. Its cost was reported as early as 2007, at least 19 years ago."],
    w: ["Aholi uchun energiya narxi tannarxdan, ya'ni ishlab chiqarish xarajatidan past qilib belgilangan. Bu tartib 1993 yilda joriy qilingan.", "Energy prices for households are set below the cost of supply. This was introduced in 1993."] },
  P2: { slug: ["navoiy-erkin-iqtisodiy-zonasi", "navoi-free-economic-zone"], q: ["Navoiy erkin iqtisodiy zonasi qachon tashkil topgan va imtiyozlari nima berdi?", "Navoi free economic zone: when was it set up, and did its tax breaks work?"], near: ["P1", "P8", "H6"],
    lead: ["Zona 2008 yilda tashkil etilgan. 2018 yilgi BMT hisobotida erkin iqtisodiy zonalardagi imtiyozlar xorijiy investorlarni jalb qilmayapti deb yozilgan. Imtiyozlar 2026 yilda ham amalda, ya'ni bu haqda yozilganiga kamida 8 yil bo'ldi.",
      "The zone was set up in 2008. A 2018 UN report said the privileges in free economic zones do not attract foreign investors. They are still in force in 2026, at least 8 years after that was first written."],
    w: ["Zonadagi korxonalarga imtiyozlar berilgan. Zona 2008 yilda tashkil etilgan.", "Firms in the zone were given privileges. The zone was set up in 2008."] },
  P10: { slug: ["qirgiziston-chegarasi", "uzbekistan-kyrgyzstan-border"], q: ["Qirg'iziston chegarasi qachon qayta ochila boshlagan?", "When did the Uzbekistan-Kyrgyzstan border reopen?"], near: ["P8", "P5", "H6"],
    lead: ["O'tish punktlari amalda 2017 yildan ochila boshlagan. Lekin yopilishni bekor qilgan rasmiy hujjat topilmadi. Chegara yopilishining zarari haqida esa 2002 yildayoq yozilgan edi.",
      "Crossing points began to reopen in practice in 2017, but no formal act ending the closure was found. The cost of the closure had been reported as early as 2002."],
    w: ["Qirg'iziston bilan chegaradagi o'tish punktlari yopib qo'yilgan edi.", "Crossing points on the border with Kyrgyzstan had been closed."] }
};
exports.decisionPages = ({ DATA, T }) => Object.keys(Q).map((id) => {
  const r = DATA.delay.find((x) => x.id === id), q = Q[id], n = (r.R || NOW) - r.E;
  // qo'lda yozilgan gaplar DATA dan uzilib qolmasin
  q.lead.forEach((s, i) => {
    const must = [r.E, r.rAct ? +r.rAct.date.slice(-2) : r.noAct ? r.noAct.year : NOW, r.R || "", r.noAct ? "" : (r.eOrEarlier ? ["kamida ", "at least "][i] : "") + n + [" yil", " years"][i]];
    for (const m of must) if (!s.includes(String(m))) throw new Error(`topic_decisions.js ${id}: "${m}" yo'q`);
    if (r.eOrEarlier && id !== "P2" && !s.includes([r.E + " yildayoq", "as early as " + r.E][i])) throw new Error(`topic_decisions.js ${id}: "yildayoq" yo'q`);
    if (r.D != null && q.w && !q.w[i].includes(r.D)) throw new Error(`topic_decisions.js ${id}: ${r.D} yo'q`);
  });
  return {
    id, now: NOW, near: q.near, slug: { uz: q.slug[0], en: q.slug[1] }, sources: [], extraSources: id === "P1" ? DATA.sources.policy.filter(([, u]) => /kpmg|2022\/12\/19/i.test(u)).map(([s, url]) => ({ src: s.replace(/\.$/, ""), url })) : [], pic: "qarorlar/" + id,
    make(l) {
      const t = T[l], k = t.tl, u = l === "uz", j = u ? 0 : 1, loc = (x) => typeof x === "string" ? x : x[l], s = r.eSrc;
      const date = (d) => { const [y, m, dd] = d.split("-"); return k.date(+y, k.months[+m - 1], dd ? +dd : undefined); };
      const link = (x) => `<a href="${esc(x.url)}" rel="noopener">${esc(loc(x.name))}</a>`;
      const meaning = u ? s.quoteUz && `<b>Ma'nosi:</b> ${esc(s.quoteUz)}` : s.ctxEn && esc(s.ctxEn);
      const act = r.rAct ? `${link(r.rAct)}, ${date(r.rAct.date)}.`
        : r.noAct ? (u ? `Yopilishni bekor qilgan rasmiy hujjat lex.uz saytida (davlatning rasmiy qonunlar bazasi) topilmadi. Amalda o'tish punktlari ${r.noAct.year} yildan ochila boshlagan (${link(r.noAct)}, ${date(r.noAct.date)}). Bu tadqiqot faqat rasmiy hujjat yilini sanaydi, shuning uchun bu yerda yillar soni yo'q.`
          : `No formal act ending the closure was found on lex.uz, the official legal database. In practice the crossing points began to reopen in ${r.noAct.year} (${link(r.noAct)}, ${date(r.noAct.date)}). This study counts only the year of a formal act, so there is no number of years here.`)
        : u ? "Ha, uni bekor qilgan hujjat yo'q." : "Yes. No act has repealed it.";
      const eased = r.Q != null && r.qAct ? (u ? ` Birinchi yengillik ${r.Q} yilda bo'lgan (${link(r.qAct)}), lekin qarorning asosiy qismi shundan keyin ham qolgan.` : ` It was first eased in ${r.Q} (${link(r.qAct)}), but the core stayed in place after that.`) : "";
      const after = q.after ? `<p>${esc(q.after[j]).replace(/&quot;/g, '"')}${r.after.url ? ` <a href="${esc(r.after.url)}" rel="noopener">lex.uz</a>` : ""}</p>` : "";
      const know = [
        r.eOrEarlier ? (u ? `Zarar yili arxivlardan topilgan eng eski manba bo'yicha olingan. Undan oldingi hujjatlar hali o'qilmagan${r.noAct ? ", zarar oldinroq ham yozilgan bo'lishi mumkin" : ", shuning uchun haqiqiy muddat uzunroq bo'lishi mumkin"}.` : `The year of the first report is the earliest found in searchable archives. Older documents have not been read yet, so ${r.noAct ? "the harm may have been reported earlier" : "the real span may be longer"}.`)
          : (u ? "Zarar yili arxivlardan topilgan eng eski manba bo'yicha olingan, undan oldingisi ham bo'lishi mumkin." : "The year of the first report is the earliest found in searchable archives; an earlier one may exist."),
        u ? "Bunday manba borligi qaror qabul qilganlar zararni bilgan degani emas." : "That a source exists does not show that decision-makers knew of it.",
        r.R ? (u ? "Bekor qilingan yil hujjatdan olingan, amalda eski tartib keyin ham davom etgan bo'lishi mumkin." : "The repeal year comes from the formal act; the practice may have continued after it.")
          : r.noAct ? "" : u ? "Qaror hali amalda, shuning uchun uning yillarini bekor qilingan qarorlarniki bilan teng solishtirib bo'lmaydi." : "The decision is still in force, so its years cannot be compared on equal terms with those of repealed decisions.",
        ["P4", "P6"].includes(id) ? (u ? "Paxta va g'alla rejalari bitta manbadan olingan va bir kunda bekor qilingan, ularni ikkita mustaqil misol deb bo'lmaydi." : "The cotton and wheat orders come from the same source and were repealed on the same day, so they are not two independent cases.") : ""
      ].filter(Boolean).join(" ");
      return {
        title: `${q.q[j]} | Qarorlar narxi`, desc: q.lead[j], h1: q.q[j], lead: q.lead[j], small: true,
        body: [
          [u ? "Bu qanday qaror" : r.R || r.noAct ? "What the decision was" : "What the decision is", `<p>${id === "P1" ? t.boj_p : q.w[j]}</p>`],
          [u ? "Zarari haqida nima yozilgan" : "What was written about its cost", `<p>${link(s)}, ${s.date ? date(s.date) : s.year + (u ? " yil" : "")} (${esc(loc(s.kind))}):</p><blockquote lang="${s.quoteLang || "en"}">${esc(s.quote)}</blockquote>` + (meaning ? `<p>${meaning}</p>` : "")],
          [r.R ? (u ? "Qaysi hujjat bilan bekor qilingan" : "Which act repealed it") : r.noAct ? (u ? "Chegara rasman ochilganmi" : "Was it formally reopened?") : (u ? "Hozir ham amaldami" : "Is it still in force?"), `<p>${act}${eased}</p>${after}`]
        ],
        not: [u ? "Shuni ham bilib qo'ying" : "Keep in mind", know],
        cta: u ? ["10 ta qarorni birga ko'rish", "Bu sahifa 10 ta qarorni solishtirgan tadqiqotning bir qismi. Yillarni qanday sanash oldindan yozib qo'yilgan."] : ["See all ten decisions", "This page is part of a study comparing ten decisions. How the years are counted was written down in advance."],
        ctaHref: "../#qarorlar"
      };
    }
  };
});
