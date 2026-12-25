/* Qarorlar narxi. Barcha raqamlar shu faylning boshida, manbasi bilan turadi. */
const DATA = {
  // 2024 yil: narx, kurs va daromad bitta yildan (Jahon banki: 12 652,29 so'm va 4,5764 ringgit = 1 AQSH dollari)
  cobaltPriceUZS: 146500000,   // Cobalt GX-Optima AT Plus, 2024-07-05 savdosi (uz.kursiv.media 2024-07-05 va 2024-07-17). 1 iyulga eng yaqin sana qoidasi; muallif 2026-12-17 tasdiqlagan. 21 iyunda mexanik 125,21 mln edi.
  gdpPcMonthlyUZS: 4021309,    // jon boshiga YaIM 48 255 703,87 so'm / 12 (Jahon banki NY.GDP.PCAP.CN, 2026-12-16 yangilangan versiya; muallif 2026-12-17 tanlagan). Eski versiya: 3 518 870.
  officialWage2024: 5357000,   // rasmiy o'rtacha oylik maosh, 2024 (Kun.uz, 2025-01-25)
  sagaYearsMY: 0.640,          // Proton Saga 1.3 Standard: 34 800 ringgit / jon boshiga YaIM (54 368,27 ringgit)
  axiaYearsMY: 0.405,          // Perodua Axia E: 22 000 ringgit
  export: [
    { id: "th", pct: 64.3, year: 2025 },
    { id: "uz", pct: 12.0, year: 2021 },
    { id: "my", pct: 4.4, year: 2018, range: [3.5, 5.3] }
  ],
  share: {   // [zavod yoshi, ulush %, 1 = taxminiy]
    my: [[3,73,0],[8,74,0],[9,50,1],[16,50,1],[21,30,1],[30,15.3,0],[33,10.8,0],[40,19.4,1]],
    uz: [[27,81,0],[28,73.7,0],[30,64,1]]
  },
  cases: ["P1","P2","P4","P5","P6","P8","P10","H1","H2","H6"],
  // Qaytish kechikishi (OSF t2hxv). D: joriy qilingan yil, E: zarari birinchi ochiq manbada yozilgan yil,
  // R: rasman bekor qilingan yil (null = hali amalda). L saqlanmaydi: R - E yoki DELAY_NOW - E deb hisoblanadi.
  // status: "collecting" (yig'ilmoqda), "draft" (qoralama, o'zgarishi mumkin), "done" (tekshirilgan).
  // Ikkinchi kodlovchi (mustaqil AI agent) kodlari: holatlar/ikkinchi_kodlovchi/kelishuv_2026-12-15.md. r: yil, null = ochiq, "noact" = akt topilmadi.
  // eAcad: zarar yili faqat xalqaro tashkilot va ilmiy hujjat bilan (ro'yxatdagi b tekshiruvi; tasdiqlash_paketi_2026-12-17.md 4-bo'lim). null = hisoblanmadi, "none" = qidirildi, topilmadi. 2026-12-17 tartibli qayta qidiruv: P4 1996 (ILO Khan), P1 2019 (Umirdinov va Turakulov; zarar gapi yangilikka tayanadi), H2 2020 (Jahon banki, Zorya va Babaev), H6 topilmadi, P5 ICG nodavlat tashkilot bo'lgani uchun chiqarildi.
  delayCheck: {
    second: { P1: { e: 2004, r: null }, P5: { e: 2005, r: 2018 }, P6: { e: 1996, r: 2020 }, P10: { e: 2002, r: "noact" } },
    eAcad: { P8: "2000-2001", P4: "1996", P6: "1997", P10: "2002", H1: "2007", P2: "2018", P1: "2019", H2: "2020", H6: "none",
             P5: { uz: "2011 yoki oldinroq (tekshirilmagan)", en: "2011 or earlier (not verified)" } }
  },
  delay: [
    // P1, P5: ikkinchi kodlovchi (mustaqil AI subagent) 2026-12-15 tugadi: R va M mos, E farqi qoida bo'yicha hal qilindi
    // (holatlar/ikkinchi_kodlovchi/kelishuv_2026-12-15.md). P6 muallif qarorini, P10 "akt topilmadi" ko'rinishini kutadi.
    { id: "P1", status: "done", D: null, E: 2017, eOrEarlier: true, R: null, Q: 2020, qAct: { name: { uz: "Prezident qarori PQ-4739", en: "Presidential Resolution PQ-4739" }, url: "https://lex.uz/docs/4840193" }, M: null, T: null, B: true, after: { uz: "Muqobil hisob: ikkinchi tekshiruvchi 2004 yilgi AQSh savdo vakili hisobotini topdi. U qabul qilinsa, hozirgacha kamida 22 yil bo'ladi. Muallif uni olmadi, chunki undagi zarar gapi umuman import haqida.", en: "Alternative count: the second coder found a 2004 report of the US Trade Representative. If it is accepted, the span is at least 22 years so far. The author did not take it because its harm sentence is about imports in general." },   // D bahsli (1996 yoki 1998)
      eSrc: { name: "anhor.uz", year: 2017, date: "2017-11-13",
              kind: { uz: "yangilik maqolasi", en: "news article" },
              quote: "Автомобильный рынок Узбекистана защищен запретительными таможенными пошлинами и акцизами", quoteLang: "ru",
              ctxEn: "(Russian original: Uzbekistan's car market is protected by prohibitive customs duties and excise taxes; the article puts the buyer's overpayment at $393)",
              quoteUz: "O'zbekiston avtomobil bozori taqiqlovchi darajadagi bojxona bojlari va aksizlar bilan himoyalangan (maqola xaridorning ortiqcha to'lovini 393 dollar deb hisoblaydi)", url: "https://anhor.uz/society/pochemu-ravon-v-rossii-stoit-deshevle-chem-chevrolet-v-uzbekistane" },
      rAct: null },
    // P2, H6: muallif 2026-12-15 tanlagan "aniq manbalar" varianti (kod_jadvali.csv). P1 ikkinchi kodlovchini kutadi.
    // quoteLang: iqtibos tili (yo'q bo'lsa "en"). H6 D bahsli (2024 ikkilamchi yoki 2017), shuning uchun null.
    { id: "P2", status: "done", D: 2008, E: 2018, eOrEarlier: true, R: null, Q: 2016, qAct: { name: { uz: "Prezident farmoni PF-4853", en: "Presidential Decree UP-4853" }, url: "https://lex.uz/acts/3056981" }, M: null, T: null, B: false,
      eSrc: { name: { uz: "BMT Taraqqiyot dasturi (UNDP) loyihasi hisoboti \"Об актуальных проблемах развития свободных экономических зон в Республике Узбекистан\"", en: "UNDP project report \"Challenges of development of free economic zones in Uzbekistan\"" }, year: 2018,
              kind: { uz: "BMT hisoboti", en: "UN report" },
              quote: "налоговые и таможенные льготы, предоставляемые участникам СЭЗ, не привлекают иностранных инвесторов", quoteLang: "ru",
              ctxEn: "(Russian original, p.13: the tax and customs privileges given to free economic zone firms do not attract foreign investors)",
              quoteUz: "erkin iqtisodiy zona ishtirokchilariga berilgan soliq va bojxona imtiyozlari xorijiy investorlarni jalb qilmayapti (13-bet)", url: "https://files.acquia.undp.org/public/migration/uz/fd674d7df1d1f991db6196704ae729ed7a0225b08771d0c71d83a26bcc878743.pdf" },
      rAct: null },
    // P4, P8, H1, H2: muallif 2026-12-15 tasdiqlagan kodlar (holatlar/kod_jadvali.csv), manbalar <ID>_dalil_varagi.md dan.
    // Hali "draft": yakuniy tekshiruvdan keyin "done" bo'ladi. eOrEarlier: E yuqori chegara (bundan oldingi hujjatlar o'qilmagan).
    // T va B: null = hali to'liq qidirilmagan (nazoratchi 2026-12-15). quoteUz: o'zbek sahifasida iqtibos ostidagi mazmun, ctxEn: inglizcha sahifadagi izoh.
    { id: "P4", status: "done", D: 1992, E: 1996, eOrEarlier: true, R: 2020, Q: 1993, qAct: { name: { uz: "Vazirlar Mahkamasi qarori 13-son", en: "Cabinet of Ministers Resolution No. 13" }, url: "https://lex.uz/docs/569772" }, M: true, T: true, B: false,
      eSrc: { name: { uz: "Khan, Xalqaro mehnat tashkiloti muhokama hujjati 14", en: "Khan, ILO Issues in Development Discussion Paper 14" }, year: 1996, date: "1996-07",
              kind: { uz: "xalqaro tashkilot hujjati", en: "international organisation paper" },
              quote: "Net state receipts on total cotton procurement in 1994 amounted to $703 million.", ctxEn: "(cotton bought from farmers under the state order at fixed prices)",
              quoteUz: "1994 yilda paxta xaridining davlatga sof tushumi 703 mln dollar bo'lgan (fermerdan davlat buyurtmasi bo'yicha belgilangan narxda olingan paxta)", url: "https://www.ilo.org/sites/default/files/wcmsp5/groups/public/%40ed_emp/documents/publication/wcms_123467.pdf" },
      // P4 E: 2026-12-17 tartibli qayta qidiruvdan keyin muallif kartada 1997 -> 1996 ni tanladi. Oldingi: Chabot va Kyle, Cornell WP 97-12, 1997-07.
      rAct: { name: { uz: "Prezident qarori PQ-4633", en: "Presidential Resolution PQ-4633" }, date: "2020-03-06", url: "https://lex.uz/ru/docs/4756992" } },
    { id: "P5", status: "done", D: null, E: 2000, eOrEarlier: true, R: 2018, Q: null, M: true, T: true, B: false,
      eSrc: { name: "Central Asia-Caucasus Analyst, Balfour", year: 2000, date: "2000-11-08",
              kind: { uz: "tahliliy nashrdagi joydan xabar", en: "field report in an analytical journal" },
              quote: "The human costs are great.", ctxEn: "(of the cotton harvest that used students and state employees)",
              quoteUz: "Insoniy bahosi katta (talabalar va davlat xodimlari jalb qilingan paxta terimi haqida)", url: "https://www.cacianalyst.org/publications/field-reports/item/7376-field-reports-caci-analyst-2000-11-8-art-7376.html" },
      rAct: { name: { uz: "Vazirlar Mahkamasi qarori 349-son", en: "Cabinet of Ministers Resolution No. 349" }, date: "2018-05-10", url: "https://lex.uz/ru/docs/3730223" } },
    // P6: ikkinchi kodlovchi E 1996 (sanasiz muqova) berdi; muallif 2026-12-15 kartada 1997 ni qoldirdi. D bahsli (1992 yoki 1993), shuning uchun null.
    { id: "P6", status: "done", D: null, E: 1997, eOrEarlier: true, R: 2020, Q: 1993, qAct: { name: { uz: "Vazirlar Mahkamasi qarori 13-son", en: "Cabinet of Ministers Resolution No. 13" }, url: "https://lex.uz/docs/569772" }, M: true, T: true, after: { uz: "2021 yilgi qaror (PQ-10) fermerdan sug'oriladigan har gektardan taxminan 2,5 tonna donni birjada bozor narxida sotishni talab qiladi. Bu davlatga topshirish rejasi emas, lekin majburiyat butunlay yo'qolmagan. Muqobil hisob: muqovasida sana yo'q 1996 yilgi hujjat qabul qilinsa, kechikish 24 yil bo'ladi.", en: "A 2021 resolution (PQ-10) requires farmers to sell about 2.5 tonnes of grain per irrigated hectare on the commodity exchange at the market price. This is not a delivery quota to the state, but an obligation remains. Alternative count: if an undated 1996 paper is accepted, the delay is 24 years.", url: "https://lex.uz/docs/5729391" }, B: false,
      eSrc: { name: { uz: "Chabot va Kyle, Kornell universiteti ishchi hujjati 97-12", en: "Chabot and Kyle, Cornell University working paper 97-12" }, year: 1997, date: "1997-07",
              kind: { uz: "universitet ishchi hujjati", en: "university working paper" },
              quote: "Wheat is a losing proposition for farmers in both Karakalpakstan and in Khorezm.",
              quoteUz: "Bug'doy Qoraqalpog'istonda ham, Xorazmda ham fermer uchun zarar keltiradigan ekin", url: "https://ageconsearch.umn.edu/record/127856/files/Cornell_Dyson_wp9712.pdf" },
      rAct: { name: { uz: "Prezident qarori PQ-4634", en: "Presidential Resolution PQ-4634" }, date: "2020-03-06", url: "https://lex.uz/ru/docs/4757015" } },
    { id: "P8", status: "done", D: null, E: 1996, R: 2017, Q: 2000, qAct: { name: { uz: "Vazirlar Mahkamasi qarori 245-son", en: "Cabinet of Ministers Resolution No. 245" }, url: "https://lex.uz/docs/319330" }, M: true, T: false, B: false,   // D bahsli (1996-1997), shuning uchun null
      eSrc: { name: "RFE/RL, Lowell Bezanis", year: 1996, date: "1996-11-09",
              kind: { uz: "yangilik maqolasi, zararni oldindan aytgan", en: "news article; it forecast the harm" },
              quote: "will bring immediate harm to Uzbekistan's new entrepreneurs",
              quoteUz: "O'zbekistonning yangi tadbirkorlariga darhol zarar keltiradi", url: "https://www.rferl.org/a/1082210.html" },
      rAct: { name: { uz: "Prezident farmoni PF-5177", en: "Presidential Decree UP-5177" }, date: "2017-09-02", url: "https://lex.uz/ru/acts/3326423" } },
    // P10: lex.uz da ochuvchi akt topilmadi (ikkala kodlovchi), shuning uchun R yo'q va L hisoblanmaydi.
    // noAct: amalda o'zgargan yil (faqat yangilik manbasi). Chiziq bo'sh kataklar bilan chiziladi, yil soni yozilmaydi.
    { id: "P10", status: "done", D: null, E: 2002, eOrEarlier: true, R: null, Q: null, M: null, T: null, B: false,
      noAct: { year: 2017, name: "RFE/RL", date: "2017-09-06", url: "https://www.rferl.org/a/kyrgyzstan-uzbekistan-major-border-checkpoint-reopened/28720427.html" },
      eSrc: { name: "RFE/RL, Zamira Eshanova", year: 2002, date: "2002-10-18",
              kind: { uz: "yangilik maqolasi", en: "news article" },
              quote: "The artificial closure of the borders caused a sharp rise in the price",
              quoteUz: "Chegaralarning sun'iy yopilishi narxning keskin oshishiga olib keldi", url: "https://www.rferl.org/a/1101120.html" },
      rAct: null },
    { id: "H1", status: "done", D: 1993, E: 2007, eOrEarlier: true, R: null, Q: 2019, qAct: { name: { uz: "Vazirlar Mahkamasi qarori 633-son", en: "Cabinet of Ministers Resolution No. 633" }, url: "https://lex.uz/acts/4453953" }, M: null, T: null, B: false,
      eSrc: { name: { uz: "BMT Taraqqiyot dasturi (UNDP), siyosat sharhi \"Options for Continuing Energy Reforms in Uzbekistan\"", en: "UNDP policy brief \"Options for Continuing Energy Reforms in Uzbekistan\"" }, year: 2007,
              kind: { uz: "BMT hisoboti", en: "UN report" },
              quote: "This flawed tariff policy led to huge losses in the electricity sector",
              quoteUz: "Bu noto'g'ri tarif siyosati elektr sohasida juda katta yo'qotishlarga olib keldi", url: "https://www.undp.org/sites/g/files/zskgke326/files/migration/uz/uzb_un_eng_Policy_Brief_1_2007_Options_for_Continuing_Energy_Reforms_in_Uzbekistan.pdf" },
      rAct: null },
    { id: "H2", status: "done", D: 2018, E: 2019, eOrEarlier: true, R: null, Q: 2023, qAct: { name: { uz: "Prezident farmoni PF-205", en: "Presidential Decree UP-205" }, url: "https://lex.uz/ru/docs/6692968" }, M: null, T: null, B: false, after: { uz: "2025 yilgi farmon (PF-7) fermerni tumandagi klasterdan o'z viloyatidagi istalgan klasterga o'tkazgan. Hududiy bog'liqlik qolgani uchun qaror hali amalda deb yozildi. \"Tuman\" so'zi qat'iy o'qilsa, u 2025 yilda bekor qilingan bo'lar edi.", en: "A 2025 decree (UP-7) moved the farmer from the district cluster to any cluster in the same region. Because a territorial tie remains, the decision is recorded as still in force. On a strict reading of \"district\" it would count as repealed in 2025.", url: "https://lex.uz/docs/7327679" },
      eSrc: { name: "RFE/RL", year: 2019, date: "2019-12-16",
              kind: { uz: "yangilik maqolasi", en: "news article" },
              quote: "he should have earned a profit of 40 million soms", ctxEn: "(a cotton farmer)",
              quoteUz: "u 40 million so'm foyda olishi kerak edi (paxta fermeri haqida)", url: "https://www.rferl.org/a/uzbek-farmers-get-cluster-bombed-by-reforms/30328781.html" },
      rAct: null },
    { id: "H6", status: "done", D: 2024, E: 2024, eOrEarlier: true, R: null, Q: 2026, qAct: { name: { uz: "Prezident farmoni PF-104", en: "Presidential Decree UP-104" }, url: "https://lex.uz/ru/docs/8245277" }, M: null, T: null, B: false,
      eSrc: { name: "kun.uz, Doniyor Tukhsinov", year: 2024, date: "2024-11-17",
              kind: { uz: "yangilik maqolasi", en: "news article" },
              quote: "surged from 2.6 million to 9.1 million UZS", ctxEn: "(the price of a vehicle compliance certificate)",
              quoteUz: "2,6 million so'mdan 9,1 million so'mgacha keskin oshdi (avtomobil muvofiqlik sertifikati narxi haqida)", url: "https://kun.uz/en/news/2024/11/17/uztest-faces-criticism-over-vehicle-testing-delays-and-high-costs" },
      rAct: null }
  ],
  news: [
    { src: "Kun.uz, 2026-11-18", url: "https://kun.uz/en/news/2026/11/18/chinese-car-sales-surge-48-in-uzbekistan-despite-overall-market-decline-61207" },
    { src: "WTO, 2026-11-03", url: "https://www.wto.org/english/news_e/news26_e/acc_01nov26_545_e.htm" },
    { src: "Kun.uz, 2026-10-09", url: "https://kun.uz/en/news/2026/10/09/uzbekistan-plans-open-international-tender-for-uzauto-motors-privatization" }
  ],
  sources: {
    price: [
      ["Kursiv Uzbekistan (2024-07-05). UzAuto Motors kompaniyasi Cobaltni sotuvga qo'ydi.", "https://uz.kursiv.media/uz/2024-07-05/uzauto-motors-kompaniyasi-cobaltni-sotuvga-qoydi/"],
      ["Kursiv Uzbekistan (2024-07-17). UzAuto Motorsda qancha Cobalt qoldi va qanday narxda.", "https://uz.kursiv.media/uz/2024-07-17/uzauto-motorsda-qancha-cobalt-qoldi-va-qanday-narxda/"],
      ["Kun.uz (2023-12-02). UzAuto Motors to resume sales of Cobalt and Damas cars.", "https://kun.uz/en/news/2023/12/02/uzauto-motors-to-resume-sale-of-cobalt-and-damas-cars-in-second-half-of-december"],
      ["Paul Tan's Automotive News. Proton Saga 1.3 Standard MT.", "https://paultan.org/research/proton/saga/p2-13a-mc2/1.3-standard-mt-2022/"],
      ["Autobuzz.my (2023-07-07). Perodua Axia E.", "https://autobuzz.my/2023/07/07/2500-units-of-the-perodua-axia-e-manual-sold-in-just-48-hours/"],
      ["World Bank. GDP per capita (current US$).", "https://data.worldbank.org/indicator/NY.GDP.PCAP.CD"],
      ["World Bank. Official exchange rate.", "https://data.worldbank.org/indicator/PA.NUS.FCRF"],
      ["Kun.uz (2025-01-25). Average salary in Uzbekistan exceeds 5.3 million UZS.", "https://kun.uz/en/news/2025/01/25/average-salary-in-uzbekistan-exceeds-53-million-uzs"]
    ],
    exp: [
      ["Kun.uz (2022-01-29). Kazakhstan remains major importer of Uzbek-made cars.", "https://kun.uz/en/news/2022/01/29/kazakhstan-remains-major-importer-of-uzbek-made-cars"],
      ["National Statistics Committee of Uzbekistan (2026-05-21). Automotive industry over 10 years.", "https://stat.uz/en/press-center/news-of-committee/68399-zbekiston-avtosanoati-s-nggi-10-jilda-andaj-zgardi-4"],
      ["Malay Mail (2018-07-30). MAA on vehicle exports.", "https://www.malaymail.com/news/malaysia/2018/07/30/maa-imposing-curbs-on-foreign-cars-a-regressive-move/1657439"],
      ["Malaysian Automotive Association. Sales and production statistics.", "https://maa.org.my/statistics.html"],
      ["M Report (2026-01-28). Thailand auto production 2025.", "https://www.mreport.co.th/en/news/statistic-and-ranking/556-thailand-automotive-production-dec-2025"],
      ["M Report (2026-02-17). Thailand automotive exports 2025.", "https://mreport.co.th/en/news/statistic-and-ranking/538-thai-automotive-exports-2025"]
    ],
    share: [
      ["Anazawa (2021). The automotive industry in Malaysia. ERIA.", "https://www.eria.org/uploads/media/Research-Project-Report/2021-03-Promotion-Electromobility-ASEAN/7_ch.3-Automotive-Industry-Malaysia.pdf"],
      ["Oxford Business Group (2016). The report: Malaysia 2016.", "https://oxfordbusinessgroup.com/reports/malaysia/2016-report/economy/aiming-higher-sales-and-production-of-motor-vehicles-have-slowed-down-however-potential-remains-for-more-value-added"],
      ["Paul Tan's Automotive News (2017-01-19). Vehicle sales by brand.", "https://paultan.org/2017/01/19/jumlah-jualan-kenderaan-mengikut-jenama-bagi-2016-perodua-kekal-teratas-proton-di-tempat-ketiga"],
      ["Lee (2026-01-02). Proton sales 2025. Paul Tan's Automotive News.", "https://paultan.org/2026/01/02/proton-sells-157976-units-in-2025-3-3-increase-over-2024-6000-exports-highest-in-13-years/"],
      ["Kun.uz (2025-01-16). UzAuto Motors sales 2024.", "https://kun.uz/en/news/2025/01/16/uzauto-motors-still-dominates-uzbekistans-auto-market-with-over-350-thousand-car-sales"],
      ["Uzbekistan Automobile Business Association (2026-05-18). Car market review, Q1 2026.", "https://abauzbekistan.uz/en/news/press-releases/uzbekistan-car-market-review-q1-2026-result.htm"],
      ["UzDaily (2026-04-06). EV imports in Q1 2026.", "https://www.uzdaily.uz/en/uzbekistan-sees-sevenfold-surge-in-ev-imports-in-q1/"]
    ],
    policy: [
      ["KPMG (2024). O'zbekiston avtomobil bozori tahlili.", "https://assets.kpmg.com/content/dam/kpmg/uz/pdf/2024/auto-market.pdf"],
      ["Athukorala (2014). Lessons from Malaysia's national car project.", "https://adab.um.edu.my/index.php/MJES/article/view/2882"],
      ["Kun.uz (2022-12-19). EVs, hybrid cars exempt from customs duty until 2030.", "https://kun.uz/en/news/2022/12/19/evs-hybrid-cars-to-be-exempt-from-customs-duty-until-jan-1-2030"],
      ["UzDaily (2012). Asaka automobile plant turns 16.", "https://www.uzdaily.uz/en/asaka-automobile-plant-turns-16/"]
    ]
  }
};

const T = {
uz: {
  // --- Redizayn uchun yangi UI kalitlari (2026-12-17). Faqat saytda bor gaplardan tuzilgan, yangi da'vo yo'q; manba kaliti har qator yonida. ---
  meta_desc: "O'zbekistonning iqtisodiy qarorlari oddiy oilaga qanchaga tushishini o'lchaydigan mustaqil tadqiqot loyihasi.",   // index.html dagi mavjud meta matni
  // Qidiruv natijasi va havola ko'rinishi (tools/build_pages.js ham o'qiydi). a, b DATA dan hisoblanadi (kf1_n dagi raqamlar).
  seo_title: "Cobalt necha oylik daromad? O'zbekiston va Malayziya | Qarorlar narxi",
  seo_desc: (a, b) => `Yangi Chevrolet Cobalt O'zbekistonda ${a} oylik, Malayziyada shunga o'xshash Proton Saga ${b} oylik daromadga teng (jon boshiga YaIM, 2024). O'z daromadingizni yozib, hisoblab ko'ring.`,
  og_alt: (a, b) => `Kechki yo'lda oq sedan rasmi (sun'iy intellekt chizgan) va yozuv: yangi mashina O'zbekistonda ${a} oylik, Malayziyada ${b} oylik daromad`,
  og_line: "Yangi mashina necha oylik daromad?", og_unit: "oy",
  privacy: "Yozganingiz hech qayerga yuborilmaydi va saqlanmaydi.",   // calc_note oxirgi gapi, so'zma-so'z
  calc_more: "Bu hisob qanday qilingan?",   // ochiladigan blok sarlavhasi (calc_hint shu ichida)
  kf_h: "Asosiy topilmalar",
  kf1_n: (a, b) => `${a} oy va ${b} oy`,   // a, b DATA dan hisoblanadi (avg_line dagi raqamlar bilan bir xil)
  kf1_p: "Yangi mashina necha oylik daromadga teng, ikkala davlatda bir xil o'lchov (jon boshiga YaIM) bilan: O'zbekistonda Cobalt, Malayziyada Proton Saga.",   // avg_line, uz_head, my_head
  kf2_n: (u, th) => `${u} foiz va ${th} foiz`,   // DATA.export dan
  kf2_p: (yu, yt) => `Ishlab chiqarilgan mashinalarning chet elga sotilgan ulushi: O'zbekiston (${yu} yil) va Tailand (${yt} yil).`,   // c1_cap, c1_src
  kf3_p: "Paxtani davlatga majburiy topshirish rejasining zarari ochiq yozilgandan reja bekor qilingungacha.",   // delay_lead (raqam DATA.delay P4 dan, tl.years orqali)
  how_h: "Bu ish haqida qisqacha",
  how: [
    "Maktab o'quvchisining mustaqil tadqiqoti.",   // about_who, foot
    "10 ta qaror va narx qismining qoidalari ma'lumot yig'ishdan oldin OSF saytiga sanasi bilan yozilgan.",   // m1_p, path[1]
    "Har raqamning manbasi bor.",   // m2_h
    "Kim nima qilgani, sun'iy intellekt nima qilgani ham, ochiq yozilgan.",   // m3_h, m3_p
    "Mashina tadqiqoti maqolasi hozircha hech qaysi jurnalda emas va mustaqil olimlar tekshiruvidan o'tmagan."   // car_status, path[0]
  ],
  steps_label: "Ish qanday qilingan, qadamma-qadam",
  steps: [
    ["Savol", "Savolni, davlatlarni va o'lchov qoidalarini muallif tanlagan.", "#loyiha", "about_h2"],   // m3_p
    ["Qoida oldin", "Qoidalar ma'lumot yig'ishdan oldin OSF saytiga yozilgan.", "https://osf.io/t2hxv/", "osf.io/t2hxv"],   // m1_h, m1_p
    ["Manba yig'ish", "Faqat ochiq manbalar ishlatilgan, tasdiqlanmagan raqam yozilmagan.", "#srcbox", "src_h"],   // m2_p
    ["Ikkinchi tekshiruv", "To'rtta qaror alohida sun'iy intellekt agenti tomonidan qayta kodlangan. Rejada ikkinchi kodlovchi odam bo'lishi kerak edi.", "#qarorlar", "nav_delay"],   // delay_who
    ["Cheklovlar", "Hisob nimani ko'rsatmasligi har bo'limda ochiq yozilgan.", "#why", "not_h"]   // not_h, tl_not_h
  ],
  limits_more: (n) => `Yana ${n} ta cheklov`,
  // Rasmlar: sayt egasi ChatGPT bilan chizdirgan illyustratsiyalar (2026-12-17), haqiqiy fotosurat emas.
  ill_credit: "Illyustratsiya: sun'iy intellekt yordamida chizilgan",
  ill_note: "Rasmlar ikki modelni umumiy ko'rinishda ko'rsatadi, narxi olingan aniq versiyani emas.",
  ill_h: "Rasmlar",
  model_credit: "3D mashina modeli: shu sayt uchun dastur kodi bilan yasalgan",
  model_note: "Yo'ldagi 3D mashina: Cobalt'ning soddalashtirilgan modeli.",
  ill_foot3d: "Qarorlar yonidagi o'nta rasm sun'iy intellekt yordamida chizilgan illyustratsiya, fotosurat emas. Yo'l, daraxtlar va paxta dalasi shu sayt uchun dastur kodi bilan chizilgan.",   // 3D ko'rinish uchun: u yerda ikki mashina, ko'cha va yo'l rasmlari yo'q
  ill_foot: "Saytdagi rasmlar (ikki mashina, Chorsu oldidagi ko'cha, paxta dalasi orasidagi yo'l) sun'iy intellekt yordamida chizilgan illyustratsiyalar, fotosurat emas.",
  alt_ill_cobalt: "Kumushrang Chevrolet Cobalt rasmi, o'ngga qaragan.",
  alt_ill_saga: "To'q qizil Proton Saga rasmi, chapga qaragan.",
  alt_ill_kocha: "Toshkentdagi Chorsu bozoriga o'xshash naqshli gumbaz oldida qator turgan oq sedanlar rasmi.",
  alt_navbat: "3D modeldan olingan rasm: kechki yo'lda navbatda turgan bir xil oq Cobalt mashinalari",
  gl: {   // matn_audit.md G bo'limi ta'riflari
    boj: "Boj: chet eldan kelgan molga davlat qo'shadigan to'lov. Mahalliy mashina uni to'lamaydi.",
    yaim: "Jon boshiga YaIM (yalpi ichki mahsulot): mamlakat bir yilda ishlab chiqargan hamma narsaning qiymati, aholi soniga bo'lingan. Bu maosh emas: davlatlarni bir xil o'lchov bilan solishtirish uchun ishlatiladi.",
    jst: "Jahon savdo tashkiloti (JST): davlatlar savdo qoidalarini kelishadigan tashkilot.",
    lexuz: "lex.uz: O'zbekiston qonun va qarorlarining rasmiy bazasi.",
    osf: "OSF: tadqiqotchilar rejasini sanasi bilan yozib qo'yadigan bepul sayt. Yozilgan rejadagi har o'zgarish ko'rinib turadi."
  },
  gl_close: "Yopish",
  // Ikki tadqiqot tasmasi va 10 qaror kartalari (2026-12-17): faqat UI yorliqlari. Teaser: kf1_p boshi va mavjud delay_h2.
  studies_h: "Ikki tadqiqot", study_car: "Mashina narxi", study_car_p: "Yangi mashina necha oylik daromadga teng",   // kf1_p boshi
  dc_h: "10 ta qaror bir qarashda",
  dc_cap: "Har karta bitta qaror. Raqam pul emas, yillar soni: zarari ochiq yozilgandan qaror bekor qilingungacha yoki hozirgacha. \"Kamida\" degani: zarar bundan oldin ham yozilgan bo'lishi mumkin.",
  // Diagramma izohlari (17 Dec, sovuq o'quvchi): faqat o'qish yo'riqnomasi, yangi fakt yo'q.
  axis_y: "Asosiy zavodning o'z bozoridagi ulushi", axis_x0: "0 = zavod ochilgan yil", dot_exact: "aniq qiymat", dot_approx: "taxminiy qiymat",
  t1_read: "Jadvalni o'qish: narx farqi = O'zbekistondagi mashinaning dollar narxi Malayziyadagidan necha marta yuqori. Daromad farqi = Malayziyada jon boshiga YaIM O'zbekistondagidan necha marta yuqori. Jami = shu ikki sonning ko'paytmasi.",   // delay_p ta'rifi
  dc_more: "Batafsil",
  dc_open: "Qatorni bosing: rasmi va manbalari ochiladi.",
  tl_all: "Hammasini bitta vaqt chizig'ida ko'rish",
  title: "Qarorlar narxi", skip: "Asosiy matnga o'tish", nav_label: "Sahifa bo'limlari",
  nav_car: "Mashina tadqiqoti", nav_now: "2026 yil", nav_delay: "10 ta qaror", nav_method: "Usul va manbalar", nav_about: "Loyiha haqida",
  hero_h1: "Nega hamma Chevrolet haydaydi?",
  hero_lede: "O'zbekistonda chet eldan kelgan mashinaga katta to'lov (boj) qo'shiladi. Shu himoya ostida 30 yil davomida bozorning asosiy qismi bitta ishlab chiqaruvchida bo'lib kelgan. Bu sayt mashina bu yerda va Malayziyada oilaga qanchaga tushishini solishtiradi va farqning qanchasi himoyadan ekanini o'rganadi.",
  calc_label: "Oylik daromadingizni yozing",
  calc_unit: "so'm",
  chips_label: "Tayyor raqamlar", chips_intro: "Yoki tayyor raqamni bosing:",
  chip1: "4,0 mln", chip1s: "namuna raqam", chip2: "5,36 mln", chip2s: "rasmiy o'rtacha maosh", chip3: "10 mln", chip3s: "yuqori daromad",
  calc_hint: "Qutidagi 4,0 mln namuna raqam, maosh emas. U shunday topilgan: mamlakat 2024 yilda ishlab chiqargan hamma narsaning qiymati aholi soniga va 12 oyga bo'lingan. Iqtisodchilar buni jon boshiga YaIM deydi. Rasmiy o'rtacha maosh 2024 yilda 5,36 mln so'm bo'lgan.",
  grid_key: "Bir katak bir oylik daromad. Bir qator bir yil.",
  road_key: "Bir plita bir oylik daromad. Sariq chiziq har to'liq yilni bildiradi.",   // 3D yo'l uchun o'qish yo'riqnomasi (yangi fakt yo'q)
  troad_key: "Bir plita bir yil. Mashina zarari yozilgan yildan qaror bekor qilingan yilgacha yoki hozirgacha yuradi.",   // vaqt yo'li uchun (tl_cap va dc_cap mazmuni)
  yard_key: "Har davlatdan 100 ta ishlab chiqarilgan mashina. Oq chiziqdan o'tganlari chet elga sotilgan.",   // eksport sahnasi (c1_src mazmuni, yangi fakt yo'q)
  yard_range: "Chala bo'yalgan mashinalar: aniq ulush shu oraliqda.",   // c1_src dagi oraliq
  yard_abroad: "Chet elga sotilgan", yard_home: "Mamlakatda qolgan",
  yard_model: "Bu sahnadagi mashinalar bitta shartli model, rangi davlatni bildiradi.",
  yard_again: "Yana ko'rsatish",      // sahna tugmasi: mashinalar yana bir marta yo'lga chiqadi
  car_zoom: "Mashinani yaqindan ko'rish", car_back: "Yo'lga qaytish",      // birinchi sahnadagi ikki mashina yonidagi doira tugma
  model_note2: "Malayziya yo'lidagi 3D mashina: Proton Saga'ning soddalashtirilgan modeli, suratlariga qarab shu sayt uchun yasalgan.",
  road_pick: "Qarorni tanlang",
  uz_head: "O'zbekiston: Chevrolet Cobalt, 146,5 mln so'm (2024)",
  my_head: "Malayziya: shunga o'xshash sedan, Proton Saga (2024)",
  res_uz: (y, m) => `<small>Sizning daromadingiz bilan</small>${dur(y, m, "uz")}`,
  res_over: "<small>Sizning daromadingiz bilan</small>10 yildan ko'p",
  res_bad: "Daromadni raqam bilan yozing",
  res_my: "<small>Jon boshiga YaIM bilan</small>8 oy",
  my_fixed: "Bu qator siz yozgan raqamga bog'liq emas. U Malayziyaning namuna raqami (jon boshiga YaIM) bilan hisoblangan.",
  avg_line: "Ikkala davlatda bir xil o'lchov (namuna raqam) bilan solishtirsak: O'zbekistonda 36 oy, Malayziyada 8 oy. Malayziyadagi eng arzon mashina (Perodua Axia) esa 5 oyga teng.",
  calc_note: "Hisob daromadning hammasi mashinaga ketadi deb oladi. Hayotda odam ovqatga va uyga ham pul sarflaydi, kreditga olsa foiz ham to'laydi. Demak haqiqiy muddat bundan uzun. Cobalt narxi (146,5 mln so'm, avtomat uzatmali) 2024 yil 5 iyuldagi savdodan olingan. Shu yil 21 iyunda mexanik uzatmali Cobalt 125,2 mln so'm edi (31 oy), 5 iyulda esa faqat avtomat qolgan. Oldindan yozilgan qoida 1 iyulga eng yaqin sanani oladi. Yozganingiz hech qayerga yuborilmaydi va saqlanmaydi.",
  aria_grid: (n) => `${n} ta to'ldirilgan katak`,
  why_h: "Bu farq nimadan",
  why1_b: "Malayziya boyroq.", why1_p: "U yerda bir kishiga to'g'ri keladigan ishlab chiqarish 3,1 baravar ko'p. Farqning asosiy qismi shundan.",
  why2_b: "Mashinaning o'zi ham bu yerda qimmatroq.", why2_p: "Dollarga o'girsak, Cobalt 11 600 dollar (2024 yil 5 iyul, avtomat; 21 iyunda mexanik 9 900 dollar edi), Proton Saga 7 600 dollar turadi. Ya'ni Cobalt narxi Saga narxidan taxminan 30 dan 52 foizgacha baland. Ikki mashina o'xshash, lekin aynan bir xil emas.",
  t1_more_h: "Besh yil bo'yicha natija va tugamagan qismlar",
  t1_more: "<p>Hisob besh yil uchun bor: 2020, 2022, 2023, 2024 va 2025. Har yili O'zbekistondagi eng arzon mahalliy yangi mashina (2020 va 2022 yillarda Chevrolet Spark, 2023-2025 yillarda Cobalt) jon boshiga YaIMning necha yiliga tengligi topilgan va Malayziyadagi eng arzon mahalliy mashina (Perodua Axia) uchun xuddi shu o'lchovga bo'lingan. Natija: 2020 yilda 5,5 marta, 2022 yilda 6,6 marta, 2023 yilda 7,3 marta, 2024 yilda 7,5 marta, 2025 yilda 6,6 marta. O'rtadagi qiymat (mediana) 6,59 marta. 2019 yilda Malayziya narxi, 2021 yilda esa qoidaga mos narx topilmadi. 2022 yil uchun olingan Spark eng arzon versiya ekani to'liq tasdiqlanmagan. 2018 yil ham hisobga kirmadi: o'sha yil 1 iyulda eng arzon mahalliy mashina Matiz edi va uning narxi topilmadi. Spark bilan hisoblansa 7,2 marta chiqadi, lekin bu asosiy natijaga kirmaydi. Daromad uchun Jahon bankining 2026 yil 16 dekabrda yangilangan raqamlari olingan: unda O'zbekiston daromadi taxminan 14 foiz yuqoriga qayta hisoblangan. Eski raqamlar bilan o'rtadagi qiymat 7,57 marta edi.</p><p>Boshqa mashina bilan tekshiruv (eng ko'p sotilgan model yoki Malayziyada Proton Saga) faqat 2 yil ma'lumot berdi. Bu xulosa uchun yetmaydi, lekin ikkala yilda ham farq 1 dan katta (3,7-4,6 marta).</p><p>Bu farq ikki qismdan iborat: mashina narxi farqi va daromad farqi. Ikkalasini ko'paytirsak, yuqoridagi son chiqadi. Farqning katta qismi daromaddan keladi: dollarda O'zbekistondagi mashina Malayziyadagidan 1,3-2,4 baravar qimmat, Malayziyada jon boshiga YaIM esa 2,9-4,2 baravar yuqori. Shuning uchun butun farqni himoya siyosatining narxi deb o'qib bo'lmaydi. Mashinalar ham bir xil emas: Cobalt Axiadan kattaroq.</p><div style='overflow-x:auto'><table><thead><tr><th scope='col'>Yil</th><th scope='col'>O'zbekiston, dollar</th><th scope='col'>Malayziya (Axia), dollar</th><th scope='col'>Narx farqi, marta</th><th scope='col'>Daromad farqi, marta</th><th scope='col'>Jami, marta</th></tr></thead><tbody><tr><th scope='row'>2020</th><td>7 287 (Spark)</td><td>5 559</td><td>1,31</td><td>4,17</td><td>5,5</td></tr><tr><th scope='row'>2022</th><td>9 420 (Spark)</td><td>5 474</td><td>1,72</td><td>3,83</td><td>6,6</td></tr><tr><th scope='row'>2023</th><td>10 592 (Cobalt)</td><td>4 824</td><td>2,20</td><td>3,32</td><td>7,3</td></tr><tr><th scope='row'>2024</th><td>11 579 (Cobalt)</td><td>4 807</td><td>2,41</td><td>3,11</td><td>7,5</td></tr><tr><th scope='row'>2025</th><td>11 759 (Cobalt)</td><td>5 135</td><td>2,29</td><td>2,88</td><td>6,6</td></tr></tbody></table></div><p>Dollarga yillik o'rtacha rasmiy kurs bilan o'girilgan (Jahon banki).</p><p>2024 yil uchun bu yerda 3,04 yil (36 oy) ko'rsatilgan, mashina maqolasida esa 2,94-3,16 yil. Raqamlar yaqin, lekin asosi boshqa: bu yerda Jahon bankining 2026 yil dekabrda yangilangan daromad raqami va 1 iyul qoidasi bo'yicha narx olingan. 21 iyundagi savdoda eng arzon Cobalt mexanik (125,2 mln so'm) edi, 5 iyuldagi savdoda esa faqat avtomat (146,5 mln so'm) qolgan; oldindan yozilgan qoida 1 iyulga eng yaqin sanani oladi.</p><p>Qozog'iston boshqa savol uchun olingan: bir xil mashina (Cobalt) qo'shni bozorda dollarda qancha turadi. Bu rivojlanish yo'li o'xshash davlatni tanlash emas, shuning uchun Qozog'istonning daromadi yuqoriligi bu solishtirishga to'sqinlik qilmaydi. Solishtirish faqat 2025 yil uchun bor. O'sha yili Cobalt O'zbekistonda 11 759 dollar, Qozog'istonda 13 991 dollar turgan, ya'ni O'zbekistonda 16 foiz arzon. Qozog'istondagi Cobalt Qostanay shahrida yig'iladi. Bitta yil xulosa chiqarishga yetmaydi.</p><p>Ikki qism hali tugamagan: ikkala davlatga chetdan olib kelinadigan bitta model narxini solishtirish va ortiqcha to'lov summasini hisoblash. Besh davra qidiruvda qoidaga mos model topilmadi. Lekin ayrim manbalarni (eski sahifalarning arxiv nusxalari, kolesa.kz) ochib bo'lmadi, shuning uchun qidiruv to'liq emas. Bu oldindan yozilgan rejadan chetlanish sifatida yoziladi.</p><p>Narxlarning to'liq ro'yxati (har yil, har model, manba havolasi va sanasi bilan) fayl qilib yuklab olinadi: <a href=\"data/narxlar_1ish.csv\" download>narxlar_1ish.csv</a>. Ustunlar izohi: <a href=\"data/README_narxlar_1ish.md\">README</a> (ingliz tilida). Bu fayl va <a href=\"kod/README.md\">hisob skripti</a> bilan yuqoridagi besh yil, median va narx-daromad jadvalini qayta hisoblash mumkin. Qo'shimcha tekshiruv raqamlari ham shu skriptdan chiqadi: 2018 yilgi Spark bilan 7,2, boshqa mashinalar bilan 3,7-4,6 (narxlari <a href=\"data/sezgirlik_1ish.csv\" download>sezgirlik_1ish.csv</a> faylida) va Jahon bankining eski versiyasi bilan 7,57 (<a href=\"data/wdi_2026-11-11.csv\" download>wdi_2026-11-11.csv</a>). Faqat 2,94-3,16 qayta hisoblanmaydi: bu muallifning mashina haqidagi maqolasidan olingan raqam.</p>",
  not_h: "Bu hisob nimani ko'rsatmaydi",
  not_p: "Bu boj oilaga qanchaga tushishining aniq hisobi emas. Malayziya ham o'z zavodlarini himoya qiladi, shuning uchun u erkin bozor namunasi emas. Zavodlar yaratgan ish o'rinlari va tajriba bu yerda sanalmagan. Narxlar 2024 yilniki, valyuta rasmiy kurs bo'yicha o'girilgan.",
  car_h2: "Himoya bor, eksport kam",
  car_intro: "Ikkala davlat ham o'xshash yo'ldan yurgan: chet el firmasi bilan birga zavod qurgan (O'zbekiston Daewoo bilan, Malayziya Mitsubishi bilan) va uni boj bilan himoya qilgan. Malayziya birinchi mashinasini 1985 yilda, O'zbekiston 1996 yilda chiqargan. Demak Malayziya shu yo'lda 11 yil oldinda, va uning tajribasi O'zbekistonni nima kutayotganini ko'rsatishi mumkin.",
  boj_h: "Boj nima.",
  boj_p: "Boj bu chet eldan kelgan molga davlat qo'shadigan to'lov. O'zbekistonda chet eldan keltirilgan mashinaga boj va boshqa to'lovlar uning narxining 70 foizi va undan ko'pini tashkil qilishi mumkin (KPMG maslahat kompaniyasi hisoboti, 2024). Mahalliy mashina bularni to'lamaydi, shuning uchun chet el mashinasi u bilan narxda raqobat qila olmaydi.",
  f1_h: "Himoyalangan zavodlar chet elda kam sotdi",
  f1_p: "Chet elda zavod ancha kam himoyalangan, shuning uchun eksport (chet elga sotish) qattiqroq sinov. Bu tadqiqot uni asosiy sinov deb oladi. Tailand bitta milliy zavodni qo'llab-quvvatlamagan, chet el firmalarini chaqirgan va hozir mashinalarining uchdan ikki qismini chet elga sotadi. O'zbekiston 2021 yilda 12 foizini sotgan, shuning 93 foizi Qozog'istonga ketgan. Bir narsani hisobga olish kerak: O'zbekiston dengizdan uzoq, bu eksportni qiyinlashtiradi.",
  c1_cap: "Tailand mashinalarining 64 foizini chet elga sotadi, O'zbekiston 2021 yilda 12 foizini sotgan",
  c1_src: "Ishlab chiqarilgan mashinalarning chet elga sotilgan ulushi. Har davlat uchun tekshirib bo'lingan eng oxirgi yil olingan, shuning uchun yillar har xil. Malayziya uchun 3,5 dan 5,3 foizgacha oraliq ma'lum, grafikda o'rtasi ko'rsatilgan.",
  f2_h: "30 yildan keyin ham bozorning deyarli uchdan ikki qismi bitta guruhda",
  f2_p: "Grafikda yil emas, zavod yoshi turadi: birinchi mashina chiqqanidan beri necha yil o'tgani. Shunda ikki davlatni bir xil yoshda solishtirish mumkin. 30 yoshida Malayziyaning Proton zavodi bozorning 15 foizini ushlagan. Uning ulushini asosan ikkinchi mahalliy zavod (Perodua) olgan: ikkalasi birga 47 foiz edi. O'zbekistonda UzAuto guruhi shu yoshda taxminan 64 foizni ushlab turibdi.",
  c2_cap: "30 yoshida Malayziyaning ikki mahalliy zavodi birga 47 foizni ushlagan (Proton 15 foiz), UzAuto esa 64 foizni",
  c2_src: "Asosiy zavodning o'z mamlakati bozoridagi ulushi. 0 yosh Malayziyada 1985 yil, O'zbekistonda 1996 yil. O'zbekistonning 30 yoshdagi qiymati 2026 yilning birinchi uch oyiga tegishli. O'zbekiston qiymatlari har xil manbadan olingan, hisoblash usuli biroz farq qiladi. Bo'sh doira taxminiy qiymatni bildiradi.",
  table_view: "Jadval ko'rinishi",
  f3_h: "Nega ulush endi tushyapti",
  f3_p: "Ikki o'zgarish bir vaqtda yuz bergan, bu tadqiqot qaysi biri muhimroq ekanini tekshirmagan. Birinchisi: 2022 yilda elektr mashinalar 2030 yilgacha bojdan ozod qilingan, va ular ko'plab kirib kelyapti. Ikkinchisi: yangi mahalliy ishlab chiqaruvchilar paydo bo'lgan (ADM Jizzax, BYD Uzbekistan). Malayziyada himoya qo'shni davlatlar bilan tuzilgan savdo kelishuvi talab qilgandagina kamaygan, hukumat buni 2005 yilgacha kechiktirgan. O'zbekistonda hozircha bunday tashqi majburiyat yo'q.",
  car_status: "Bu tadqiqot maqolasi hozircha hech qaysi jurnalda emas va mustaqil olimlar tekshiruvidan o'tmagan. To'liq matni hali bu yerga qo'yilmagan.",
  axis_x: "Zavod yoshi (yil)", ser_my: "Malayziya (Proton)", ser_uz: "O'zbekiston (UzAuto)", an1: "Ikkinchi zavod ochildi", an2: "Boj pasayishi e'lon qilindi", an30: "30 yosh",
  th: "Tailand", uzn: "O'zbekiston", myn: "Malayziya", approx: "taxminan", age: "yosh", th_age: "Yosh", th_share: "Ulush", th_c: "Davlat",
  now_h2: "2026 yilda nima bo'lyapti",
  now_intro: "Tadqiqot 2026 yil oktabrda tugatilgan. Quyida 2026 yil yangiliklari:",
  news: [
    ["2026 yil yanvar–oktabr", "Yangi mashina savdosida Chevrolet ulushi 74 foiz. Bir yil oldin taxminan 82 foiz edi. Xitoy markalari ulushi 18,4 foizga yetgan.", "Bu hisob import mashinalarni boshqacha sanaydi, shuning uchun yuqoridagi 64 foiz bilan to'g'ridan-to'g'ri solishtirib bo'lmaydi."],
    ["2026 yil noyabr", "O'zbekistonning Jahon savdo tashkilotiga kirish muzokaralari hal qiluvchi bosqichda, aniq sana aytilmagan. Bu tashkilotda davlatlar savdo qoidalarini kelishadi.", "A'zolik bojga yuqori chegara qo'yadi. Boj tushadimi yo'qmi, kelishilgan shartlarga bog'liq."],
    ["2026 yil oktabr", "Davlat UzAuto Motors kompaniyasidagi 99,7 foiz ulushini sotishga tayyorlanmoqda. Ochiq xalqaro tanlov o'tkazilishi aytilgan, xaridor hali tanlanmagan.", ""]
  ],
  src_word: "Manba",
  delay_h2: "Qaror zarari ochiq manbada yozilgandan keyin qancha vaqt amalda qoladi",
  delay_lead: (r) => `Masalan, paxtani davlatga majburiy topshirish rejasining zarari ${r.E} yilda ochiq yozilgan edi. Reja ${r.R} yilda bekor qilindi. Orada ${r.eOrEarlier ? "kamida " : ""}${r.R - r.E} yil o'tdi.`,
  delay_p: "Loyihaning ikkinchi qismi 10 ta qarorni o'rganadi. Har qaror uchun ikki yil topiladi. Birinchisi, qarorning jiddiy zarari ochiq manbada birinchi marta yozilgan yil. Ikkinchisi, qaror rasman bekor qilingan yil. Chiziq shu ikki yil orasini ko'rsatadi: zarari yozilgandan bekor qilingungacha o'tgan yillar (qaytish kechikishi). Hali bekor qilinmagan qaror uchun \"hozirgacha N yil\" deb yoziladi. \"Kamida\" so'zi undan oldingi manba ham bo'lishi mumkinligini bildiradi.",
  tl_cap: "Har qator bitta qaror. Ko'k chiziq zarari yozilgan yildan qaror bekor qilingan yilgacha boradi. Bir katak bir yil",
  tl_2016: "2016 yil sentabrda mamlakat rahbariyati almashgan. Chiziq shu sanani ko'rsatadi, sababni emas.",
  tl_not_h: "Bu nimani ko'rsatmaydi",
  delay_note: "<ul><li>O'nta holat sababni isbotlamaydi, faqat manzarani ko'rsatadi. Ko'p qaror 2016 dan keyin bekor qilingan bo'lsa ham, buni rahbar almashgani qilgan deb bo'lmaydi. O'sha yillarda boshqa narsalar ham o'zgargan.</li><li>Holatlar tasodifiy olinmagan: muallif oldin tuzgan 16 qarorlik ro'yxatdan 10 tasi tanlangan. Tanlanganda ularning bir nechtasi 2016 dan keyin bekor qilingani allaqachon ma'lum edi.</li><li>Zarar yozilgan yil qidirib bo'ladigan arxivlarda topilgan eng erta yil. Undan oldingi manba bo'lishi mumkin. Manba borligi qaror qabul qilganlar zarardan xabardor bo'lganini ko'rsatmaydi.</li><li>Bekor qilingan yil rasmiy hujjat yili. Amalda eski tartib keyin ham davom etgan bo'lishi mumkin.</li><li>Hali bekor qilinmagan qarorning yillari hali tugamagan. Ularni bekor qilingan qarorlar bilan teng solishtirib bo'lmaydi. Chiziqlarni o'rtachalash yoki uzunligi bo'yicha tartiblash ham to'g'ri emas.</li><li>Manbalar bir xil kuchda emas. Ba'zisida o'lchangan raqam bor, ba'zisida muallifning bahosi, oldindan aytilgan taxmin yoki bitta odamning misoli. Manba turi har qarorning ichida yozilgan.</li><li>Paxta va g'alla rejalari bitta manbadan olingan va bir kunda bekor qilingan. Ularni ikkita mustaqil holat deb sanab bo'lmaydi.</li><li>Tashqi bosim va foyda oluvchi belgilari faqat topilgan hujjatga tayanadi. \"Topilmadi\" degani \"bo'lmagan\" degani emas.</li></ul><p>Holatlar qanday tanlangani va yillar qanday topilishi oldindan yozib qo'yilgan: <a href=\"https://osf.io/t2hxv/\">osf.io/t2hxv</a>.</p>",
  delay_who: "Dalillarni sun'iy intellekt qidirgan va yil takliflarini bergan. Har qarorning yillarini muallif tasdiqlagan. To'rtta qaror (avtosanoat, majburiy mehnat, g'alla, chegara) faqat qoidani ko'rgan alohida sun'iy intellekt agenti tomonidan qayta kodlangan: 12 ta koddan 9 tasi mos chiqdi (bekor qilingan yil 4 tadan 4, 2016 yil sentabrdan keyin bekor qilinganmi degan belgi 4 tadan 4, zarar yili 4 tadan 1). Demak zarar yili eng noaniq son: farqlar qoida bo'yicha hal qilingan, ya'ni shartlarga javob beradigan eng erta hujjat olingan. Oldindan yozilgan rejada ikkinchi kodlovchi mustaqil odam bo'lishi kerak edi. Bu rejadan chetlanish.",
  delay_find_h: "Nima ko'rindi",
  delay_find: "<ul><li>Rasman bekor qilingan to'rtta qarorning (valyuta cheklovi, paxta rejasi, g'alla rejasi, paxtada majburiy mehnat) har birida zarar haqidagi ochiq manba bekor qilishdan kamida 18 yil oldin mavjud edi.</li><li>To'rttalasi 2016 yil sentabrdan keyin bekor qilingan. Uchtasida bekor qilishdan oldingi ikki yilda Jahon bankining sharti ham topildi (paxta va g'alla uchun bu 2018 yilgi bitta dastur hujjati; majburiy mehnatdagi shart 2014 yilda qo'yilgan va shu ikki yil ichida ham amalda bo'lgani 2017 yilgi hisobotda yozilgan). Valyuta cheklovida bunday shart topilmadi. Shuning uchun rahbariyat almashuvi va tashqi bosimni bir-biridan ajratib bo'lmaydi.</li><li>Beshta qaror hali amalda. To'rttasi zarari yozilgandan keyin qisman yengillashtirilgan, lekin asosiy qismi qolgan. Navoiy zonasida 2016 yilgi o'zgarish zarar yozilishidan oldin bo'lgan.</li><li>Qirg'iziston chegarasi amalda 2017 yildan ochila boshlagan, lekin rasmiy hujjat topilmadi. Faqat rasmiy hujjatga tayanadigan o'lchov bunday o'zgarishni ko'ra olmaydi.</li><li>Nomi aytilgan asosiy foyda oluvchi faqat bitta qarorda topildi (avtosanoat himoyasi).</li></ul>",
  ev_h: "Ochiq dalillar jadvali va ma'lumot fayli",
  ev_p: "Har qaror uchun asosiy manba va hujjat shu jadvalda, havolasi bilan. To'liq jadvalni (iqtiboslar, sahifalar va izohlar bilan) fayl qilib yuklab olish mumkin: <a href=\"data/qarorlar.csv\" download>qarorlar.csv</a>. Ikkinchi tekshiruvchi kodlari alohida faylda: <a href=\"data/ikkinchi_kodlovchi.csv\" download>ikkinchi_kodlovchi.csv</a>. Fayllar o'zbek tilida.",
  ev_note: "Ustunlar nimani bildiradi. <b>Zarar yozilgan yil</b>: qaror zarari ochiq manbada birinchi yozilgan yil. <b>Bekor qilgan hujjat</b>: qarorni rasman bekor qilgan qonun hujjati (PQ = Prezident qarori, PF = Prezident farmoni). <b>Ikkinchi tekshiruvchi</b>: to'rt qarorni faqat qoidani ko'rib, alohida qayta kodlagan sun'iy intellekt agentlari topgan zarar yili va bekor yili; qolgan oltitasi qayta kodlanmagan. Oxirgi ikki ustun oldindan yozilgan rejadagi qo'shimcha tekshiruvlar. <b>Yangiliksiz zarar yili</b>: yangilik maqolalarini hisobga olmay, faqat xalqaro tashkilot va ilmiy hujjatlar bilan topilgan zarar yili. \"Topilmadi\" qidirildi, lekin bunday hujjat chiqmadi degani. Avtosanoatdagi 2019 yilgi ilmiy maqola zarar haqidagi gapini yangilikdan olgan. <b>Yengillashtirishgacha, yil</b>: zarar yozilgan yildan birinchi qisman yengillashtirishgacha o'tgan yillar. Minus belgisi qaror zarari yozilishidan oldin ham bir marta yengillashtirilganini bildiradi. RFE/RL = Ozodlik radiosi, UNDP = BMT Taraqqiyot dasturi. Telefonda jadvalni chapga surib ko'ring.",
  ev: { th: ["Qaror", "Zarar yozilgan yil va manba", "Bekor qilgan hujjat", "Birinchi yengillashtirish", "Ikkinchi tekshiruvchi", "Yangiliksiz zarar yili", "Yengillashtirishgacha, yil"],
        open: "hali amalda", noact: "rasmiy hujjat topilmadi", none: "topilmadi", notdone: "hisoblanmadi", notsecond: "qayta kodlanmagan",
        second: (e, r) => `zarar yili ${e}, bekor qilish ${r}`, earlier: "yoki oldinroq" },
  delay_dev_h: "Oldindan yozilgan rejadan chetlanishlar (to'liq ro'yxat)",
  delay_dev: "<ol><li>Dalillarni sun'iy intellekt agentlari qidirdi va kod takliflarini berdi. Har qarorni uchta mustaqil agent kodladi, farq bo'lganda muallif variantni tanladi. Rejada kodlovchi muallifning o'zi edi.</li><li>Yillarni muallif qarorma-qaror tasdiqladi. Qolgan belgilarni (qisman yengillashtirish, tashqi bosim, foyda oluvchi, joriy qilingan yil) bitta paket qilib tasdiqladi.</li><li>Ikkinchi kodlovchi mustaqil odam emas, har qaror uchun alohida sun'iy intellekt agenti bo'ldi.</li><li>Chegara qarori ikkinchi tekshiruvda ikki marta kodlandi, hisobga birinchisi olindi.</li><li>Rejadagi manba tartibiga to'liq amal qilinmadi: qidiruv umumiy internet qidiruvidan boshlandi, ayrim bazalar bir necha qarorda qidirilmadi, o'zbekcha kalit so'zlar kam ishlatildi. 17 dekabrda bekor qilingan 4 qaror uchun rejadagi tartibda qayta qidirildi va ochilmagan eski hujjatlar qidirildi. Natijada paxta zarar yili 1997 dan 1996 ga o'zgardi. Jahon bankining 1995 yilgi paxta hujjati topildi, lekin u faqat 2010 yilda ochiq qilingani uchun olinmadi. Ayrim saytlarning ichki qidiruvi va Xalqaro valyuta jamg'armasining 1995 va 1996 yilgi hisobotlari baribir ochilmadi.</li><li>Faqat ilmiy va xalqaro tashkilot manbalari bilan qayta hisob dastlab 10 qarordan 4 tasida bajarilmagan edi; 17 dekabrda bajarildi (dalillar jadvalida).</li><li>Asosiy qidiruvdan keyin topilgan hujjatlar bor (chegara, g'alla, avtosanoat, klasterlar bo'yicha).</li><li>Zarar yili manbalarining bir qismi rejada nomlangan nashrlardan emas (RFE/RL, anhor.uz, Central Asia-Caucasus Analyst). Valyuta cheklovidagi manba zararni o'lchamagan, oldindan aytgan.</li><li>Majburiy mehnatda tashqi bosim belgisi talqin bilan qo'yildi: shart ikki yillik oynadan oldin qo'yilgan, lekin oynada amalda bo'lgan.</li><li>Energiya tariflarida joriy qilingan yil qidirilmadi. Joriy qilingan yillar alohida tahlil qilinmadi, rejadagi qo'shimcha tahlillar qilinmadi.</li><li>Rasmiy hujjat topilmagan chegara qarori uchun alohida ko'rinish rejada yo'q edi.</li></ol><p>Har chetlanishning sababini muallif yakuniy hisobotda yozadi.</p>",
  delay_pred_h: "Oldindan yozilgan bashorat",
  delay_pred: "Hali bekor qilinmagan uchta qaror uchun bashorat natijalarni ko'rishdan oldin yozib qo'yilgan (2026 yil 1 noyabr). Birinchisi: avtosanoat himoyasi, paxta-to'qimachilik klasterlari va mashina importi qoidalarining asosiy qismi 2028 yil 31 dekabrgacha bekor qilinmaydi, agar tashqi majburiyat buni talab qilmasa. Ikkinchisi: agar Jahon savdo tashkilotiga kirish hujjati yoki Xalqaro valyuta jamg'armasi yoxud Jahon banki dasturining sharti shu qarorlardan birini aniq nomlasa, u ikki yil ichida bekor qilinadi yoki kamaytiriladi. Tekshiruv sanalari: 2027 yil 31 dekabr va 2028 yil 31 dekabr. Bashorat noto'g'ri chiqsa ham shu yerda yoziladi.",
  delay_rest: (n, names) => `Yana ${n} ta qaror ustida ish ketmoqda: ${names}.`,
  delay_status: (c) => `Hozirgi holat: 10 holatdan ${[c.done && `${c.done} tasi tayyor`, c.draft && `${c.draft} tasi qoralama`, c.collecting && `${c.collecting} tasida yillar yig'ilmoqda`].filter(Boolean).join(", ")}.${c.draft ? " Qoralama degani: yillar topilgan va muallif tasdiqlagan, lekin yakuniy tekshiruv hali tugamagan." : " Yillarni muallif tasdiqlagan, xulosa 2026 yil 17 dekabrda yakunlangan. \"Yoki oldinroq\" yozilgan joyda eskiroq manba topilishi mumkin."}`,
  tl: {
    keyD: "joriy qilingan", keyE: "zarari yozilgan", keyR: "bekor qilingan", keyBar: "bir katak bir yil", keyOpen: "hali bekor qilinmagan", keyNoAct: "amalda o'zgargan, rasmiy hujjat topilmadi",
    noActLbl: "rasmiy hujjat topilmadi",
    noActCard: (y, src) => `Bekor qiluvchi rasmiy hujjat lex.uz saytida (davlatning rasmiy qonunlar bazasi) topilmadi. Amalda o'tish punktlari ${y} yildan ochila boshlagan (${src}). Loyiha qoidasi faqat rasmiy hujjat yilini oladi, shuning uchun bu qaror uchun yillar soni hisoblanmaydi.`,
    chipNoAct: "Rasmiy hujjat topilmagani uchun hisoblanmaydi",
    srNoAct: (r) => `Zarari ${r.E} yilda${r.eOrEarlier ? " yoki oldinroq" : ""} yozilgan. Amalda ${r.noAct.year} yildan o'zgargan, rasmiy hujjat topilmadi, yillar soni hisoblanmaydi.`,
    years: (n, e) => n === 0 ? "o'sha yili" : `${e ? "kamida " : ""}${n} yil`, sofar: (n, e) => `hozirgacha ${e ? "kamida " : ""}${n} yil`,
    orEarlier: "yoki oldinroq", earlyNote: "Bundan oldingi hujjatlar hali o'qilmagan, shuning uchun haqiqiy muddat bundan uzun bo'lishi mumkin.",
    guide: "2016: rahbariyat almashuvi", collecting: "yig'ilmoqda", draft: "qoralama",
    partial: (y, a) => `Birinchi qisman yengillashtirish: ${y} yil, ${a}. Qarorning asosiy qismi shundan keyin ham qolgan.`,
    what: "Qaror nima", introduced: (y) => `Joriy qilingan yil: ${y}`,
    harm: "Zarari birinchi yozilgan", act: "Bekor qilgan hujjat", notYet: "Hali bekor qilinmagan. Amalda qolgan har yil chiziqqa bir katak qo'shadi.",
    quoteNote: "inglizcha asl matndan", quoteNoteRu: "ruscha asl matndan", noLink: "havola yo'q",
    kindLbl: "Manba turi", glossLbl: "O'zbekcha mazmuni",
    chipM: { yes: "2016 yil sentabrdan keyin bekor qilingan", no: "2016 yil sentabrgacha bekor qilingan", open: "Hali bekor qilinmagan" },
    chipT: { lbl: "Tashqi bosim", yes: "hujjatlangan", no: "qoidadagi 2 yil ichida topilmadi", na: "hali tekshirilmagan", open: "hali bekor qilinmagani uchun qo'llanmaydi" },
    chipB: { lbl: "Nomi aytilgan foyda oluvchi", yes: "topildi", no: "topilmadi", na: "hali tekshirilmagan" },
    chipHelp: ["Bu belgi qaror 2016 yil sentabrdagi rahbariyat almashuvidan oldin yoki keyin bekor qilinganini aytadi, xolos.", "Tashqi bosim: bekor qilishdan oldingi 2 yilda shu qarorni nomlagan tashqi talab qidiriladi (boykot, Xalqaro valyuta jamg'armasi yoki Jahon banki sharti, Jahon savdo tashkiloti talabi).", "Foyda oluvchi: qarordan asosiy foyda ko'rgan firma yoki tashkilot manbada nomi bilan aytilgan bo'lsa belgilanadi."],
    draftNote: "Qoralama: bu yillar hali tekshirilmoqda va o'zgarishi mumkin.",
    collectingNote: "Bu holat bo'yicha yillar hali yig'ilmoqda. Topilgach shu yerda manbasi bilan ko'rsatiladi.",
    sr: (r) => (r.D != null ? `Joriy qilingan ${r.D} yil, zarari` : "Zarari") + ` ${r.E} yilda${r.eOrEarlier ? " yoki oldinroq" : ""} yozilgan, ` + (r.R ? `${r.R} yilda bekor qilingan: ${r.lbl}.` : `hali bekor qilinmagan: ${r.lbl}.`),
    srCollecting: "Yillar yig'ilmoqda.",
    months: ["yanvar","fevral","mart","aprel","may","iyun","iyul","avgust","sentabr","oktabr","noyabr","dekabr"],
    date: (y, m, d) => d ? `${y} yil ${d} ${m}` : `${y} yil ${m}`,
    demoTop: "NAMUNA MA'LUMOT, haqiqiy emas",
    demoBanner: "<b>NAMUNA MA'LUMOT, haqiqiy emas.</b> Bu yillar va manbalar faqat chiziq ko'rinishini baholash uchun o'ylab topilgan. Haqiqiy ma'lumotni ko'rish uchun manzildan ?demo=1 ni olib tashlang."
  },
  cases: {
    P1:["Avtosanoat himoyasi","Chet el mashinasi to'laydigan, mahalliy mashina to'lamaydigan boj va soliqlar"],
    P2:["Navoiy erkin iqtisodiy zonasi","Zona korxonalariga berilgan imtiyozlar"],
    P4:["Paxta davlat buyurtmasi","Fermer paxtani davlatga topshirishi shart bo'lgan reja"],
    P5:["Paxtada majburiy mehnat","Tashkilotlardan terimchi yuborishni talab qilish"],
    P6:["G'alla mustaqilligi","Bug'doyni davlatga topshirish rejasi"],
    P8:["Valyuta cheklovi","Alohida rasmiy kurs va valyuta almashtirish cheklovi"],
    P10:["Qirg'iziston chegarasi","O'tish punktlarining yopilishi"],
    H1:["Energiya tariflari","Aholi uchun tannarxdan (ishlab chiqarish xarajatidan) past narx"],
    H2:["Paxta-to'qimachilik klasterlari","Fermer faqat o'z tumanidagi korxonaga sotishi sharti"],
    H6:["Mashina importi qoidalari","2024 yildan xususiy importchilar uchun sertifikat va sinov"]
  },
  method_h2: "Bu qanday qilingan",
  m1_h: "Qoida oldin, ma'lumot keyin",
  m1_p: "Loyihaning ikki yangi qismida nimani qanday o'lchash qoidalari ma'lumot yig'ishdan oldin OSF saytiga sanasi bilan yozib qo'yilgan. OSF tadqiqot rejasini saqlaydigan bepul sayt: unga yozilgan rejadagi har o'zgarish ko'rinib turadi. Shunda natijani ko'rib, qoidani bildirmay o'zgartirib bo'lmaydi. 10 ta qaror rejasi ochiq: <a href=\"https://osf.io/t2hxv/\">osf.io/t2hxv</a>. Narx rejasi 2026 yil 1 noyabrda yozilgan va natija chiqquncha yopiq turadi: u 2018 yildan 2026 yilgacha narxlarni yangidan yig'adigan alohida ish. Bu sahifadagi 2024 yil raqamlari esa mashina tadqiqotidan olingan. Unda ko'rsatkichlar ma'lumot yig'ishdan oldin belgilangan, keyin kiritilgan ikkita aniqlik maqolaning o'zida ochiq aytilgan.",
  m2_h: "Har raqamning manbasi bor",
  m2_p: "Faqat ochiq manbalar ishlatilgan: statistika idoralari, Jahon banki, ilmiy ishlar, tadqiqot hisobotlari va yangiliklar. Ochiq manbadan tasdiqlanmagan raqam yozilmagan. Taxminiy qiymatlar grafikda alohida belgilangan.",
  m3_h: "Kim nima qilgan",
  m3_p: "Savolni, davlatlarni va o'lchov qoidalarini muallif tanlagan, xulosalar uchun muallif javob beradi. Mashina maqolasidagi raqamlarni asl manbasi bilan muallif solishtirgan. 2018-2026 yillar narx qatorlarini sun'iy intellekt agentlari yig'di va tekshirdi. Kalkulyatordagi va besh yillik jadvaldagi mashina narxlarini muallif ham manbasini ochib tekshirgan. Qoidani qanday qo'llash haqidagi har bir qarorni muallif o'zi qabul qildi. O'nta qaror qismida dalillarni sun'iy intellekt qidirgan va yil takliflarini bergan, muallif esa har qarorning yillarini tasdiqlagan. Sun'iy intellekt (Claude, Anthropic) manba qidirishda, hisobni qayta tekshirishda, oldindan yozilgan reja matnini tayyorlashda, matnni tahrirlashda va shu saytni qurishda yordam bergan.",
  src_h: "Barcha manbalar ro'yxati",
  src_groups: { price: "Narx va daromad", exp: "Eksport", share: "Bozor ulushi", policy: "Himoya va tarix" },
  about_h2: "Loyiha qanday boshlangan",
  about_p: "Hammasi oddiy kuzatuvdan boshlangan: O'zbekistonda deyarli hamma Chevrolet haydaydi. Keyin savol tug'ilgan: bu himoya bo'lmaganida mamlakat qanday bo'lardi. Bitta davlatning o'ziga qarab bunga javob topib bo'lmaydi. Shuning uchun loyiha har bir qarorni shunga o'xshash yo'ldan o'tgan boshqa davlat bilan solishtiradi. Maqsad kimnidir ayblash emas, qarorning narxini o'lchash.",
  about_who: "Muallif O'zbekistonlik maktab o'quvchisi. Jurnallar maqolani muallif ismini bilmagan holda tekshirishi mumkin, shuning uchun ism bu yerda vaqtincha yozilmagan.",
  voice_q: "Manba topish qiyin bo'ldi. To'g'ri xulosa chiqarish ham, uni odamlarga tushuntirish ham qiyin bo'ldi.", voice_by: "Muallif, nima qiyin bo'lgani haqida",
  path: [["2026 yil 31 oktabr", "Mashina tadqiqoti maqolasi yozib bo'lindi"], ["2026 yil 1 noyabr", "Narx qismining rejasi OSF saytiga yozildi"], ["2026 yil dekabr", "Shu sayt ochildi"]],
  foot: "Qarorlar narxi. Mustaqil o'quvchi tadqiqoti. Oxirgi yangilanish: 2026 yil 26 dekabr.",
  lic_file: "Litsenziya matni (LICENSE.md)",
  count_note: "Kirganlar soni GoatCounter xizmati bilan sanaladi (qaysi sahifa, qayerdan kelingan, brauzer, ekran va davlat). Cookie ishlatilmaydi.",
  lic: "Sayt matni, ma'lumot fayllari va kodi <a href=\"https://creativecommons.org/licenses/by/4.0/\" rel=\"license noopener\">CC BY 4.0</a> litsenziyasi ostida: manbani (Qarorlar narxi va sayt manzili) ko'rsatib, erkin foydalanish mumkin. Rasmlar sun'iy intellekt yordamida chizilgan illyustratsiyalar. Iqtiboslar o'z manbalariga tegishli."
},
en: {
  // --- New UI keys for the redesign (2026-12-17). Built only from statements already on the site; source key beside each line. ---
  meta_desc: "An independent research project that measures what Uzbekistan's economic decisions cost an ordinary family.",   // meta description, EN of the existing UZ text
  // Search result and link preview (also read by tools/build_pages.js). a, b computed from DATA (the numbers of kf1_n).
  seo_title: "Car prices in Uzbekistan, in months of income | Qarorlar narxi",
  seo_desc: (a, b) => `A new Chevrolet Cobalt costs ${a} months of income in Uzbekistan; a similar Proton Saga costs ${b} in Malaysia (GDP per person, 2024). Type in your own income and compare.`,
  og_alt: (a, b) => `Drawing (AI-generated) of a white sedan on an evening road, with the words: a new car is ${a} months of income in Uzbekistan, ${b} in Malaysia`,
  og_line: "How many months of income is a new car?", og_unit: "months",
  privacy: "What you type is not sent or saved anywhere.",   // last sentence of calc_note, verbatim
  calc_more: "How is this calculated?",
  kf_h: "Key findings",
  kf1_n: (a, b) => `${a} months and ${b}`,   // a, b computed from DATA (same numbers as avg_line)
  kf1_p: "A new car in months of income, measured the same way in both countries (output per person): the Cobalt in Uzbekistan, the Proton Saga in Malaysia.",   // avg_line, uz_head, my_head
  kf2_n: (u, th) => `${u}% and ${th}%`,   // from DATA.export
  kf2_p: (yu, yt) => `Share of the cars built that were sold abroad: Uzbekistan (${yu}) and Thailand (${yt}).`,   // c1_cap, c1_src
  kf3_p: "From the first public report of the cotton delivery quota's harm to the quota's repeal.",   // delay_lead (number from DATA.delay P4 via tl.years)
  how_h: "This work in brief",
  how: [
    "An independent research project by a high-school student.",   // about_who, foot
    "For the ten decisions and the price part, the rules were filed on OSF, with a date, before any data was collected.",   // m1_p, path[1]
    "Every number has a source.",   // m2_h
    "Who did what, including what AI did, is written down openly.",   // m3_h, m3_p
    "The car paper is not with any journal at the moment and has not been peer reviewed."   // car_status, path[0]
  ],
  steps_label: "How the work was done, step by step",
  steps: [
    ["Question", "The author chose the question, the countries and the measurement rules.", "#loyiha", "about_h2"],   // m3_p
    ["Rules first", "The rules were filed on OSF before any data was collected.", "https://osf.io/t2hxv/", "osf.io/t2hxv"],   // m1_h, m1_p
    ["Sources", "Only open sources were used; a figure that could not be confirmed was not used.", "#srcbox", "src_h"],   // m2_p
    ["Second check", "Four decisions were coded again by a separate AI agent. The plan said the second coder would be a person.", "#qarorlar", "nav_delay"],   // delay_who
    ["Limits", "Each part says openly what its numbers do not show.", "#why", "not_h"]   // not_h, tl_not_h
  ],
  limits_more: (n) => `${n} more limits`,
  // Pictures: illustrations the site owner generated with ChatGPT (2026-12-17), not photographs.
  ill_credit: "Illustration: AI-generated",
  ill_note: "The drawings show the two models in general, not the exact versions whose prices are used.",
  ill_h: "Pictures",
  model_credit: "3D car model: generated by code for this site",
  model_note: "The 3D car on the road is a simplified model of the Cobalt.",
  ill_foot3d: "The ten pictures beside the decisions are AI-generated illustrations, not photographs. The road, the trees and the cotton fields are drawn by code for this site.",   // for the 3D view: the pictures of the two cars, the street and the road are not shown there
  ill_foot: "The pictures on this site (the two cars, the street outside Chorsu, the road through cotton fields) are AI-generated illustrations, not photographs.",
  alt_ill_cobalt: "Drawing of a silver Chevrolet Cobalt, facing right.",
  alt_ill_saga: "Drawing of a maroon Proton Saga, facing left.",
  alt_ill_kocha: "Drawing of white sedans parked in a row in front of a tiled dome like that of Chorsu bazaar in Tashkent.",
  alt_navbat: "Picture made from the 3D model: identical white Cobalts waiting in a queue on a road at dusk",
  gl: {   // matn_audit.md section G definitions
    boj: "Import duty: a tax the state adds to goods from abroad. A locally built car does not pay it.",
    yaim: "GDP per capita: the value of everything a country produces in a year, divided by its population. It is not a wage: it is used to compare countries on the same measure.",
    jst: "World Trade Organization (WTO): where countries agree the rules of trade.",
    lexuz: "lex.uz: the official database of Uzbekistan's laws and decrees.",
    osf: "OSF: a free site where researchers file their plans with a date. Any later change to a filed plan is visible."
  },
  gl_close: "Close",
  // Two-studies strip and decision cards (2026-12-17): UI labels only. Teasers: start of kf1_p and the existing delay_h2.
  studies_h: "Two studies", study_car: "Car price", study_car_p: "A new car in months of income",   // start of kf1_p
  dc_h: "The ten decisions at a glance",
  dc_cap: "One card per decision. The number is years, not money: from the first public report of the cost to repeal, or to now. \"At least\" means the cost may have been reported even earlier.",
  axis_y: "Main maker's share of its home market", axis_x0: "0 = year the plant opened", dot_exact: "exact value", dot_approx: "approximate value",
  t1_read: "How to read the table: price gap = how many times the Uzbek car's dollar price is above the Malaysian one. Income gap = how many times GDP per person in Malaysia is above Uzbekistan's. Total = the two numbers multiplied.",   // delay_p definition
  dc_more: "Details",
  dc_open: "Press a row to open its picture and sources.",
  tl_all: "See all ten on one timeline",
  title: "The Price of Decisions (Qarorlar narxi)", skip: "Skip to main content", nav_label: "Page sections",
  nav_car: "The car study", nav_now: "In 2026", nav_delay: "Ten decisions", nav_method: "Method and sources", nav_about: "About",
  hero_h1: "Why does everyone drive a Chevrolet?",
  hero_lede: "Uzbekistan adds heavy taxes (import duties) to foreign cars. Under that protection, one producer has held most of the market for thirty years. This site compares what a car costs a family here and in Malaysia, and asks how much of the gap protection could explain.",
  calc_label: "Type your monthly income",
  calc_unit: "soum",
  chips_label: "Preset amounts", chips_intro: "Or tap a preset:",
  chip1: "4.0 million", chip1s: "the sample number", chip2: "5.36 million", chip2s: "official average wage", chip3: "10 million", chip3s: "a high income",
  calc_hint: "The 4.0 million in the box is a sample number, not a salary. It is the value of everything Uzbekistan produced in 2024, divided by its population and by 12 months. Economists call it GDP per capita. The official average wage in 2024 was 5.36 million soum.",
  grid_key: "One square is one month of income. One row is one year.",
  road_key: "One slab is one month of income. A yellow line marks each full year.",   // reading guide for the 3D road (no new fact)
  troad_key: "One slab is one year. The car drives from the year the cost was first reported to the year of repeal, or to now.",   // time road (same content as tl_cap and dc_cap)
  yard_key: "100 cars produced in each country. Those past the white line were sold abroad.",   // export scene (same content as c1_src)
  yard_range: "Partly painted cars: the exact share lies within this range.",   // the range in c1_src
  yard_abroad: "Sold abroad", yard_home: "Stayed in the country",
  yard_model: "The cars in this scene are one generic model; the colour stands for the country.",
  yard_again: "Play again",      // scene button: the cars set off once more
  car_zoom: "See the car up close", car_back: "Back to the road",      // the round button beside each of the two cars on the first road
  model_note2: "The 3D car on the Malaysian lane: a simplified model of the Proton Saga, made for this site from photographs.",
  road_pick: "Choose a decision",
  uz_head: "Uzbekistan: Chevrolet Cobalt, 146.5 million soum (2024)",
  my_head: "Malaysia: a comparable sedan, the Proton Saga (2024)",
  res_uz: (y, m) => `<small>On your income</small>${dur(y, m, "en")}`,
  res_over: "<small>On your income</small>more than 10 years",
  res_bad: "Type your income as a number",
  res_my: "<small>On output per person (GDP per capita)</small>8 months",
  my_fixed: "This row does not depend on what you type. It uses Malaysia's own sample number (GDP per capita).",
  avg_line: "Measured the same way in both countries (output per person): 36 months in Uzbekistan, 8 months in Malaysia. Malaysia's cheapest car, the Perodua Axia, takes 5 months.",
  calc_note: "The sum assumes all income goes to the car. In real life people also pay for food and housing, and pay interest if they borrow, so the true wait is longer. The Cobalt price (146.5 million soum, automatic gearbox) comes from the sales window of 5 July 2024. On 21 June that year a manual Cobalt cost 125.2 million soum (31 months), but on 5 July only automatics were offered. The rule written in advance takes the date nearest 1 July. What you type is not sent or saved anywhere.",
  aria_grid: (n) => `${n} filled squares`,
  why_h: "Where the gap comes from",
  why1_b: "Malaysia is richer.", why1_p: "Output per person there is 3.1 times higher. Most of the gap is that.",
  why2_b: "The car itself also costs more here.", why2_p: "In dollars the Cobalt costs $11,600 (5 July 2024, automatic; the manual cost $9,900 on 21 June) and the Proton Saga $7,600. The Cobalt's price is about 30% to 52% above the Saga's. The two cars are similar but not identical.",
  t1_more_h: "Results over five years, and what is unfinished",
  t1_more: "<p>The sum exists for five years: 2020, 2022, 2023, 2024 and 2025. For each year the price of Uzbekistan's cheapest locally made new car (the Chevrolet Spark in 2020 and 2022, the Cobalt in 2023-2025) was turned into years of output per person and divided by the same measure for Malaysia's cheapest locally made car (the Perodua Axia). The result: 5.5 times in 2020, 6.6 in 2022, 7.3 in 2023, 7.5 in 2024 and 6.6 in 2025. The middle value (median) is 6.59 times. For 2019 the Malaysian price was not found, and for 2021 no price that meets the rule was found. For 2022 it is not fully confirmed that the Spark version used was the cheapest one. 2018 is not counted either: on 1 July that year the cheapest local car was the Matiz and its price was not found. With the Spark the result would be 7.2 times, but that is not part of the main result. Income uses the World Bank figures as revised on 16 December 2026, which raised Uzbekistan's income by about 14%. With the earlier figures the median was 7.57 times.</p><p>A check with other cars (the best-selling model, or the Proton Saga in Malaysia) gave only 2 years of data. That is too few for a conclusion, but in both years the gap is above 1 (3.7-4.6 times).</p><p>This gap has two parts: the price gap and the income gap. Multiplied together they give the number above. Most of it comes from income: in dollars the car in Uzbekistan costs 1.3-2.4 times more than the one in Malaysia, while Malaysia's output per person is 2.9-4.2 times higher. So the whole gap should not be read as the cost of protection. The cars are not the same either: the Cobalt is larger than the Axia.</p><div style='overflow-x:auto'><table><thead><tr><th scope='col'>Year</th><th scope='col'>Uzbekistan, dollars</th><th scope='col'>Malaysia (Axia), dollars</th><th scope='col'>Price gap, times</th><th scope='col'>Income gap, times</th><th scope='col'>Total, times</th></tr></thead><tbody><tr><th scope='row'>2020</th><td>7,287 (Spark)</td><td>5,559</td><td>1.31</td><td>4.17</td><td>5.5</td></tr><tr><th scope='row'>2022</th><td>9,420 (Spark)</td><td>5,474</td><td>1.72</td><td>3.83</td><td>6.6</td></tr><tr><th scope='row'>2023</th><td>10,592 (Cobalt)</td><td>4,824</td><td>2.20</td><td>3.32</td><td>7.3</td></tr><tr><th scope='row'>2024</th><td>11,579 (Cobalt)</td><td>4,807</td><td>2.41</td><td>3.11</td><td>7.5</td></tr><tr><th scope='row'>2025</th><td>11,759 (Cobalt)</td><td>5,135</td><td>2.29</td><td>2.88</td><td>6.6</td></tr></tbody></table></div><p>Converted to dollars at the yearly average official exchange rate (World Bank).</p><p>For 2024 this page shows 3.04 years (36 months); the car paper gives 2.94-3.16. The numbers are close but rest on different inputs: this page uses the World Bank income figures revised in December 2026 and the price set by the 1 July rule. The cheapest Cobalt in the 21 June sales window was a manual (125.2 million soum), but only automatics (146.5 million soum) were offered on 5 July, and the rule written in advance takes the date nearest 1 July.</p><p>Kazakhstan is used for a different question: what the same car (the Cobalt) costs in dollars in a neighbouring market. It is not chosen as a country on a similar development path, so Kazakhstan's higher income does not rule the comparison out. It exists for 2025 only. That year a Cobalt cost 11,759 dollars in Uzbekistan and 13,991 dollars in Kazakhstan, so it was 16% cheaper in Uzbekistan. The Cobalt sold in Kazakhstan is assembled in Kostanay. One year is not enough for a conclusion.</p><p>Two parts are not finished: comparing the price of one model that is imported into both countries, and the total overpayment. Five rounds of searching found no model that meets the rule. Some sources (archived copies of old pages, kolesa.kz) could not be opened, so the search is not complete. This will be reported as a deviation from the plan written in advance.</p><p>The full price list (every year and model, with source link and date) can be downloaded as a file: <a href=\"data/narxlar_1ish.csv\" download>narxlar_1ish.csv</a>. What the columns mean: <a href=\"data/README_narxlar_1ish.md\">README</a>. With this file and the <a href=\"kod/README.md\">calculation script</a> the five years, the median and the price-and-income table above can be recomputed. The same script also gives the extra-check figures: 7.2 with the 2018 Spark, 3.7-4.6 with other cars (prices in <a href=\"data/sezgirlik_1ish.csv\" download>sezgirlik_1ish.csv</a>) and 7.57 with the World Bank's older version (<a href=\"data/wdi_2026-11-11.csv\" download>wdi_2026-11-11.csv</a>). Only 2.94-3.16 is not recomputed: it is the figure from the author's own car paper.</p>",
  not_h: "What this sum does not show",
  not_p: "It is not the exact cost of the duties. Malaysia also protects its carmakers, so it is not a free-market benchmark. The jobs and skills the plants created are not counted here. Prices are from 2024, converted at official exchange rates.",
  car_h2: "Protected, but few exports",
  car_intro: "Both countries took a similar road: each built a plant with a foreign carmaker (Uzbekistan with Daewoo, Malaysia with Mitsubishi) and sheltered it behind import duties. Malaysia built its first car in 1985, Uzbekistan in 1996. Malaysia started 11 years earlier, so its experience may hint at what lies ahead for Uzbekistan.",
  boj_h: "What a duty is.",
  boj_p: "An import duty is a tax the state adds to goods from abroad. In Uzbekistan, duties and other charges on an imported car can reach 70% or more of its value (a 2024 report by the consultancy KPMG). A locally built car does not pay them, so imports cannot compete with it on price.",
  f1_h: "The protected plants sold little abroad",
  f1_p: "Abroad a plant gets far less shelter, so exports are a tougher test. This study treats them as the main one. Thailand backed no single national firm, invited foreign carmakers, and now sells two thirds of its cars abroad. Uzbekistan exported 12% in 2021, and 93% of those cars went to Kazakhstan. One caveat: Uzbekistan is far from any seaport, which makes exporting harder.",
  c1_cap: "Thailand sells 64% of its cars abroad. Uzbekistan sold 12% in 2021",
  c1_src: "Exports as a share of cars produced. Each country shows its latest year that could be verified, so the years differ. For Malaysia the known range is 3.5% to 5.3%; the midpoint is shown.",
  f2_h: "After 30 years, one group still holds almost two thirds of the market",
  f2_p: "The chart uses plant age, not calendar year: the number of years since the first car was built. That lets the two countries be compared at the same age. At age 30 Malaysia's Proton held 15% of its home market. Most of what it lost went to a second local maker, Perodua: together they held 47%. Uzbekistan's UzAuto group holds about 64% at the same age.",
  c2_cap: "At age 30 Malaysia's two local makers held 47% together (Proton 15%). UzAuto holds 64%",
  c2_src: "The lead producer's share of its home market. Age 0 is 1985 in Malaysia and 1996 in Uzbekistan. Uzbekistan's value at age 30 covers the first three months of 2026. Uzbekistan's values come from different sources that count slightly differently. Hollow points are approximate.",
  table_view: "Table view",
  f3_h: "Why the share is falling now",
  f3_p: "Two changes happened at the same time; this study does not test which mattered more. First, in 2022 electric cars were exempted from import duty until 2030, and they are arriving in large numbers. Second, new local producers have appeared (ADM Jizzakh, BYD Uzbekistan). In Malaysia, protection fell only when a trade agreement with its neighbours required it, and the government delayed that until 2005. Uzbekistan has no outside commitment of that kind yet.",
  car_status: "The paper on this study is not with any journal at the moment and has not been peer reviewed. The full text has not been posted here yet.",
  axis_x: "Plant age (years)", ser_my: "Malaysia (Proton)", ser_uz: "Uzbekistan (UzAuto)", an1: "A second maker opens", an2: "Duty cuts announced", an30: "Age 30",
  th: "Thailand", uzn: "Uzbekistan", myn: "Malaysia", approx: "about", age: "age", th_age: "Age", th_share: "Share", th_c: "Country",
  now_h2: "What is happening in 2026",
  now_intro: "The study was finished in October 2026. News from 2026:",
  news: [
    ["January to October 2026", "Chevrolet's share of new car sales is 74%. A year earlier it was about 82%. Chinese brands have reached 18.4%.", "This count treats imports differently, so it cannot be compared directly with the 64% above."],
    ["November 2026", "Uzbekistan's talks to join the World Trade Organization are in a decisive phase, with no date set. The WTO is where countries agree trade rules.", "Membership would cap car duties. Whether they fall depends on the terms agreed."],
    ["October 2026", "The state is preparing to sell its 99.7% stake in UzAuto Motors. An open international tender has been announced; no buyer has been chosen.", ""]
  ],
  src_word: "Source",
  delay_h2: "How long a decision lasts after a public source first reported its cost",
  delay_lead: (r) => `For example, the harm of the state quota that forced farmers to deliver cotton was described in a public source in ${r.E}. The quota was repealed in ${r.R}. ${r.eOrEarlier ? "At least " : ""}${r.R - r.E} years passed in between.`,
  delay_p: "The second part of the project studies 10 decisions. For each one it finds two years. The first is the year a public source first reported a serious cost. The second is the year the decision was formally repealed. The bar shows the years between the two (the reversal delay). A decision still in force is shown as \"N years so far\". \"At least\" means an earlier source may exist.",
  tl_cap: "One row per decision. The blue bar runs from the year the cost was first reported to the year of formal repeal. One square is one year",
  tl_2016: "In September 2016 the country's leadership changed. The line marks that date, not a cause.",
  tl_not_h: "What this does not show",
  delay_note: "<ul><li>Ten cases describe a pattern; they do not prove a cause. If many decisions were repealed after 2016, that alone does not show the change of leadership repealed them. Other things changed in those years too.</li><li>The cases were chosen, not sampled: ten were taken from a list of 16 decisions the author had drawn up earlier. When they were chosen, it was already known that several had been repealed after 2016.</li><li>The first-source year is the earliest found in searchable archives. An earlier source may exist. A source existing does not show that decision-makers knew of it.</li><li>The repeal year is the year of the formal act. The practice may have continued after it.</li><li>For decisions still in force the count is not finished, so open and closed cases are not comparable lengths. The bars should not be averaged or ranked.</li><li>The sources are not equally strong. Some give a measured number; others give the writer's judgement, a forecast, or one person's case. The type of source is shown inside each decision.</li><li>The cotton and wheat orders are coded from the same source and were repealed on the same day. They are not two independent cases.</li><li>The outside-pressure and beneficiary tags rest only on documents that were found. \"None found\" does not mean there was none.</li></ul><p>How the cases were chosen and how the years are found was written down in advance: <a href=\"https://osf.io/t2hxv/\">osf.io/t2hxv</a>.</p>",
  delay_who: "AI searched for the evidence and proposed the years. The author confirmed the years for each decision. Four decisions (car protection, forced labour, wheat, border) were coded again by a separate AI agent that saw only the rules: 9 of 12 codes matched (repeal year 4 of 4, the repealed-after-September-2016 mark 4 of 4, first-report year 1 of 4). So the first-report year is the least certain number: disagreements were settled by the rule, taking the earliest document that meets the criteria. The plan written in advance said the second coder would be an independent person. This is a deviation from the plan.",
  delay_find_h: "What was found",
  delay_find: "<ul><li>For each of the four formally repealed decisions (currency controls, the cotton order, the wheat order, forced labour in cotton), a public source reporting the cost existed at least 18 years before repeal.</li><li>All four were repealed after September 2016. For three of them a World Bank condition was also found in the two years before repeal (one shared 2018 programme document for cotton and wheat; the forced-labour condition dates from 2014, and a 2017 report documents that it was still in force within those two years). None was found for currency controls. So the change of leadership and outside pressure cannot be told apart.</li><li>Five decisions are still in force. Four were partly eased after the cost was reported, but the core remains. For the Navoi zone the 2016 change came before the cost report.</li><li>The Kyrgyzstan border began to reopen in practice in 2017, but no formal act was found. A measure that relies only on formal acts cannot see a change like this.</li><li>A named main beneficiary was found for only one decision (car industry protection).</li></ul>",
  ev_h: "Open evidence table and data file",
  ev_p: "The main source and act for each decision are in this table, with links. The full table (quotes, page numbers and notes) can be downloaded as a file: <a href=\"data/qarorlar.csv\" download>qarorlar.csv</a>. The second coder's codes are in a separate file: <a href=\"data/ikkinchi_kodlovchi.csv\" download>ikkinchi_kodlovchi.csv</a>. The files are in Uzbek.",
  ev_note: "What the columns mean. <b>First-report year</b>: the year the decision's harm was first written down in a public source. <b>Repealing act</b>: the legal act that formally repealed it (PQ = Presidential Resolution, PF = Presidential Decree). <b>Second coder</b>: the first-report and repeal years found by AI agents that re-coded four decisions separately, seeing only the rules; the other six were not re-coded. The last two columns are extra checks named in the plan written in advance. <b>First-report year without news</b>: the first-report year using only international-organisation and academic documents, leaving out news articles. \"Not found\" means it was searched for and no such document turned up. The 2019 academic article for the car industry takes its statement of harm from a news report. <b>Years to first easing</b>: years from the first-report year to the first partial easing. A minus sign means the decision had already been eased once before its harm was written down. RFE/RL = Radio Free Europe/Radio Liberty, UNDP = UN Development Programme. On a phone, swipe the table left.",
  ev: { th: ["Decision", "First-report year and source", "Repealing act", "First partial easing", "Second coder", "First-report year without news", "Years to first easing"],
        open: "still in force", noact: "no formal act found", none: "not found", notdone: "not computed", notsecond: "not coded again",
        second: (e, r) => `first report ${e}, repeal ${r}`, earlier: "or earlier" },
  delay_dev_h: "Deviations from the plan written in advance (full list)",
  delay_dev: "<ol><li>AI agents searched for the evidence and proposed the codes. Three independent agents coded each decision, and where they differed the author chose. The plan named the author as the coder.</li><li>The author confirmed the years decision by decision. The other tags (partial easing, outside pressure, beneficiary, year introduced) were confirmed as one package.</li><li>The second coder was not an independent person but a separate AI agent for each decision.</li><li>The border decision was coded twice in the second check; the first coding counts.</li><li>The registered order of sources was not fully followed: searches began with general web search, some databases were not searched for several decisions, and Uzbek keywords were rarely used. On 17 December the 4 repealed decisions were searched again in the registered order, and older unopened documents were looked for. As a result the cotton first-report year moved from 1997 to 1996. A 1995 World Bank cotton document was found but not used, because it was made public only in 2010. Some sites' internal search and the IMF's 1995 and 1996 reports still could not be opened.</li><li>The recount using only academic and international-organisation sources was at first not done for 4 of the 10 decisions; it was done on 17 December (see the evidence table).</li><li>Some documents were found after the main search (border, wheat, car protection, clusters).</li><li>Some first-report sources come from outlets not named in the plan (RFE/RL, anhor.uz, Central Asia-Caucasus Analyst). The currency-controls source forecast the harm instead of measuring it.</li><li>For forced labour the outside-pressure tag rests on an interpretation: the condition was set before the two-year window but was in force during it.</li><li>The year introduced was not searched for energy tariffs. Years introduced were not analysed separately, and the extra analyses mentioned in the plan were not done.</li><li>The plan had no separate treatment for the border decision, where no formal act was found.</li></ol><p>The author will give the reason for each deviation in the final report.</p>",
  delay_pred_h: "A prediction written down in advance",
  delay_pred: "For three decisions still in force, a prediction was registered before any results were seen (1 November 2026). First: the core of car industry protection, the cotton-textile clusters and the car import rules will not be removed by 31 December 2028, unless an outside commitment requires it. Second: if a WTO accession protocol, or a condition of an IMF or World Bank programme, explicitly names one of these decisions, it will be removed or reduced within two years. Check dates: 31 December 2027 and 31 December 2028. If the prediction fails, that will be reported here too.",
  delay_rest: (n, names) => `${n === 1 ? "One more decision is" : `${["", "", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"][n] || n} more decisions are`} in progress: ${names}.`,
  delay_status: (c) => `Status: of 10 cases, ${[c.done && `${c.done} finished`, c.draft && `${c.draft} in draft`, c.collecting && `${c.collecting} still being collected`].filter(Boolean).join(", ")}.${c.draft ? " Draft means the years have been found and confirmed by the author, but the final check is not finished." : " The author confirmed the years; the conclusions were finalised on 17 December 2026. Where it says \"or earlier\", an older source may still turn up."}`,
  tl: {
    keyD: "introduced", keyE: "cost first reported", keyR: "repealed", keyBar: "one square per year", keyOpen: "not yet repealed", keyNoAct: "changed in practice, no formal act found",
    noActLbl: "no formal act found",
    noActCard: (y, src) => `No formal repealing act was found on lex.uz, the official legal database. In practice the crossing points began to reopen in ${y} (${src}). The project's rule counts only the year of a formal act, so no number of years is computed for this decision.`,
    chipNoAct: "Not computed because no formal act was found",
    srNoAct: (r) => `Harm documented ${r.E}${r.eOrEarlier ? " or earlier" : ""}. Changed in practice from ${r.noAct.year}, no formal act found, no number of years computed.`,
    years: (n, e) => n === 0 ? "same year" : `${e ? "at least " : ""}${n} year${n === 1 ? "" : "s"}`, sofar: (n, e) => `${e ? "at least " : ""}${n} year${n === 1 ? "" : "s"} so far`,
    orEarlier: "or earlier", earlyNote: "Earlier documents have not been read yet, so the real span may be longer.",
    guide: "2016: change of leadership", collecting: "collecting", draft: "draft",
    partial: (y, a) => `First partial easing: ${y}, ${a}. The core of the decision stayed in place after it.`,
    what: "What the decision is", introduced: (y) => `Year introduced: ${y}`,
    harm: "Cost first reported", act: "Act that repealed it", notYet: "Not yet repealed. Each year it stays in force adds a square to the bar.",
    quoteNote: "", quoteNoteRu: "", noLink: "no link",
    kindLbl: "Type of source", glossLbl: "",
    chipM: { yes: "Repealed after September 2016", no: "Repealed before September 2016", open: "Not repealed yet" },
    chipT: { lbl: "Outside pressure", yes: "documented", no: "none found under the two-year rule", na: "not checked yet", open: "does not apply until repeal" },
    chipB: { lbl: "Named beneficiary", yes: "found", no: "none found", na: "not checked yet" },
    chipHelp: ["This tag only says whether the decision was repealed before or after the change of leadership in September 2016.", "Outside pressure: a boycott, an IMF or World Bank condition, or a WTO demand naming this decision, within the two years before repeal.", "Named beneficiary: a firm or organisation documented as the main winner from the decision."],
    draftNote: "Draft: these years are still being checked and may change.",
    collectingNote: "The years for this case are still being collected. They will appear here with their sources.",
    sr: (r) => (r.D != null ? `Introduced ${r.D}, harm` : "Harm") + ` documented ${r.E}${r.eOrEarlier ? " or earlier" : ""}, ` + (r.R ? `repealed ${r.R}: ${r.lbl}.` : `not yet repealed: ${r.lbl}.`),
    srCollecting: "Years being collected.",
    months: ["January","February","March","April","May","June","July","August","September","October","November","December"],
    date: (y, m, d) => d ? `${d} ${m} ${y}` : `${m} ${y}`,
    demoTop: "SAMPLE DATA, not real",
    demoBanner: "<b>SAMPLE DATA, not real.</b> These years and sources are invented only to judge how the timeline looks. Remove ?demo=1 from the address to see the real data."
  },
  cases: {
    P1:["Car industry protection","Duties and taxes an imported car pays and a local one does not"],
    P2:["Navoi free economic zone","Privileges for firms in the zone"],
    P4:["Cotton state order","A quota farmers had to deliver to the state"],
    P5:["Forced labour in cotton","Quotas requiring organisations to send pickers"],
    P6:["Grain self-sufficiency","A wheat quota farmers had to deliver to the state"],
    P8:["Currency controls","A separate official rate and limits on exchanging currency"],
    P10:["Kyrgyzstan border","Closure of crossing points"],
    H1:["Energy tariffs","Household prices set below the cost of supply"],
    H2:["Cotton-textile clusters","Farmers allowed to sell only to their district's firm"],
    H6:["Car import rules","Certification and testing for private importers since 2024"]
  },
  method_h2: "How this was done",
  m1_h: "Rules first, data second",
  m1_p: "For the project's two new parts, the rules for what to measure and how were written down on OSF, with a date, before any data was collected. OSF is a free site that stores research plans: any later change to a filed plan is visible, so the rules cannot be changed quietly after seeing the result. The plan for the ten decisions is public: <a href=\"https://osf.io/t2hxv/\">osf.io/t2hxv</a>. The price plan was filed on 1 November 2026 and stays closed until the results are out: it is a separate, new collection of prices for 2018 to 2026. The 2024 figures on this page come from the car study. There the indicators were defined before the data was collected, and two clarifications added later are stated openly in the paper.",
  m2_h: "Every number has a source",
  m2_p: "Only open sources are used: statistical agencies, the World Bank, academic studies, research reports and the press. A figure that could not be confirmed in an open source was not used. Approximate values are marked on the chart.",
  m3_h: "Who did what",
  m3_p: "The author chose the question, the countries and the measurement rules, and is responsible for the conclusions. The author checked the figures in the car paper against their original sources. AI agents collected and checked the 2018-2026 price series. The author also opened the sources and checked the car prices in the calculator and in the five-year table. The author made every decision on how to apply the rules. In the ten-decisions part AI searched for the evidence and proposed the years, and the author confirmed the years for each decision. AI (Claude, by Anthropic) helped search for sources, recheck the calculations, prepare the text of the plan registered in advance, edit the text and build this site.",
  src_h: "Full list of sources",
  src_groups: { price: "Prices and income", exp: "Exports", share: "Market share", policy: "Protection and history" },
  about_h2: "How the project started",
  about_p: "It began with a simple observation: in Uzbekistan almost everyone drives a Chevrolet. Then came a question: what would the country look like without that protection? Looking at one country alone cannot answer that, so the project compares each decision with another country that took a similar road. The aim is to measure what a decision costs, not to blame anyone.",
  about_who: "The author is a high-school student in Uzbekistan. The name is withheld here for now because journals may review the paper without knowing who wrote it.",
  voice_q: "Finding sources was hard. So was drawing the right conclusion, and then explaining it to people.", voice_by: "The author, on what was hard",
  path: [["31 October 2026", "The paper on the car study was finished"], ["1 November 2026", "The plan for the price part was filed on OSF"], ["December 2026", "This site went up"]],
  foot: "Qarorlar narxi (The Price of Decisions). An independent student research project. Last updated 26 December 2026.",
  lic_file: "Licence text (LICENSE.md)",
  count_note: "Visits are counted with GoatCounter (page, referring site, browser, screen size and country). No cookies are used.",
  lic: "The site's text, data files and code are licensed under <a href=\"https://creativecommons.org/licenses/by/4.0/\" rel=\"license noopener\">CC BY 4.0</a>: free to reuse with credit to Qarorlar narxi and the site address. The pictures are AI-generated illustrations. Quotations belong to their sources."
}};

function dur(y, m, lang) {
  if (lang === "uz") return [y ? `${y} yil` : "", m ? `${m} oy` : ""].filter(Boolean).join(" ") || "1 oydan kam";
  const a = [y ? `${y} year${y > 1 ? "s" : ""}` : "", m ? `${m} month${m > 1 ? "s" : ""}` : ""].filter(Boolean);
  return a.join(" ") || "less than 1 month";
}
let lang = window.QN_LANG === "en" ? "en" : "uz";      // index.html boshida tanlanadi (birinchi chizishdan oldin): saqlangan tanlov, ?lang=, brauzer tili
const ROOT = window.QN_ROOT || "";      // /uz/ va /en/ sahifalarida "../": rasm va fayllar bosh papkada turadi
const $ = (s) => document.querySelector(s);
const t = () => T[lang];
const num = (n, d = 1) => n.toLocaleString(lang === "uz" ? "ru-RU" : "en-US", { maximumFractionDigits: d }).replace(/ /g, " ");
const CHIPS = [DATA.gdpPcMonthlyUZS, DATA.officialWage2024, 10000000];

/* Hisob bloki: mashina rasmi, raqam belgisi (natija) va oylar to'ri. Matnlar mavjud kalitlardan olinadi. */
const RM = window.matchMedia ? matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };
// Mavjud natija satrlari "<small>kim uchun</small>qiymat" ko'rinishida: ularni o'zgartirmasdan ikkiga ajratamiz.
function splitRes(html) {
  const d = document.createElement("div"); d.innerHTML = html;
  const s = d.querySelector("small"), label = s ? s.textContent.trim() : "";
  if (s) s.remove();
  return { label, value: d.textContent.trim() };
}
function setPlate(el, code, value) {
  el.innerHTML = `<span class="pc" aria-hidden="true"><i></i>${code}</span><span class="pv">${value == null ? `<span aria-hidden="true">&mdash;&thinsp;&mdash;</span>` : esc(value)}</span>`;
}
// Faqat holati o'zgargan kataklar yangilanadi (CSS o'tishi 180 ms).
function grid(el, months, empty) {
  const rows = empty ? 3 : Math.max(1, Math.min(10, Math.ceil(months / 12))), n = rows * 12;
  while (el.children.length < n) {
    const c = document.createElement("span"); c.className = "cell"; c.style.setProperty("--i", el.children.length);
    const i = document.createElement("i"); i.style.transform = "scaleX(0)"; c.appendChild(i); el.appendChild(c);
  }
  while (el.children.length > n) el.lastChild.remove();
  Array.from(el.children).forEach((c, k) => {
    const f = empty ? 0 : Math.max(0, Math.min(1, months - k)), v = f.toFixed(2);
    if (c.dataset.f !== v) { c.dataset.f = v; c.firstChild.style.transform = `scaleX(${v})`; c.classList.toggle("on", f > 0); }
  });
  el.classList.toggle("over", !empty && months > 120);
  if (!empty) el.setAttribute("aria-label", t().aria_grid(Math.max(1, Math.round(Math.min(months, 120)))));
}
function payValue() { return parseInt($("#pay").value.replace(/\D/g, ""), 10); }
let liveTimer;
function announce(text, now) {
  clearTimeout(liveTimer);
  if (now) $("#res-live").textContent = text;
  else liveTimer = setTimeout(() => { $("#res-live").textContent = text; }, 700);
}
/* Bitta hisob: shuncha daromad bilan mashina necha oyga teng. Hisoblagich, 3D yo'l va namuna raqam shundan foydalanadi. */
function monthsFor(pay) { return pay >= 1000 ? DATA.cobaltPriceUZS / pay : null; }
/* Bir xil o'lchov (jon boshiga YaIM) bilan: Cobalt va Saga necha oy. */
function avgMonths() { return [Math.round(DATA.cobaltPriceUZS / DATA.gdpPcMonthlyUZS), Math.round(DATA.sagaYearsMY * 12)]; }
function uzMonths() { return monthsFor(payValue()); }
function calc(quiet) {
  const raw = $("#pay").value.trim(), pay = payValue(), out = $("#res-uz"), g = $("#grid-uz"), msg = $("#pay-msg");
  document.querySelectorAll("#chips button").forEach((b, i) => b.setAttribute("aria-pressed", String(CHIPS[i] === pay)));
  const months = monthsFor(pay), bad = months === null;
  msg.hidden = !bad; msg.textContent = bad ? t().res_bad : "";
  if (bad && raw !== "") $("#pay").setAttribute("aria-invalid", "true"); else $("#pay").removeAttribute("aria-invalid");
  out.classList.toggle("bad", bad);
  $("#who-uz").textContent = splitRes(t().res_uz(0, 0)).label;
  if (bad) {
    setPlate(out, "UZ", null); grid(g, 0, true); fitPlates(); g.setAttribute("aria-label", t().res_bad);
    if (!quiet) announce(t().res_bad);
    emitCalc();
    return;
  }
  let r;
  if (months > 120) r = splitRes(t().res_over);
  else { const whole = Math.max(1, Math.round(months)); r = splitRes(t().res_uz(Math.floor(whole / 12), whole % 12)); if (months < 1) r.value = "< " + r.value; }
  setPlate(out, "UZ", r.value); grid(g, months); fitPlates();
  if (!quiet) announce(`${r.label}: ${r.value}`);
  emitCalc();
}
function calcMy() {
  const r = splitRes(t().res_my);
  setPlate($("#res-my"), "MY", r.value); $("#who-my").textContent = r.label;
  grid($("#grid-my"), DATA.sagaYearsMY * 12);
}
/* Malayziya belgisi yozilgan raqamga bog'liq emas, shuning uchun o'lchami ham o'zgarmaydi. O'zbekiston belgisi shu o'lchamdan
   boshlaydi va faqat matni ustuniga (max-width:100%) sig'masa kichrayadi (matn o'ralmaydi). */
function fitPlates() {
  const fit = (p, fs) => {
    const v = p.querySelector(".pv"), put = () => v.style.setProperty("--pf", fs + "px");
    v.style.removeProperty("--pf"); fs = fs || parseFloat(getComputedStyle(v).fontSize); put();
    while (p.scrollWidth > p.clientWidth && fs > 13) { fs -= 1; put(); }
    return fs;
  };
  fit($("#res-uz"), fit($("#res-my")));
}
function fmtInput() {
  const el = $("#pay"), v = el.value.replace(/\D/g, "").slice(0, 12).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  el.style.setProperty("--belgilar", Math.max(9, v.length));      // telefonda uzun raqam kichikroq harfda to'liq ko'rinadi (css/hero.css)
  if (v === el.value) return;
  let right = el.value.slice(el.selectionEnd).replace(/\D/g, "").length, i = v.length;      // kursor joyida qoladi: undan o'ngda avvalgidek shuncha raqam turadi
  el.value = v;
  while (right > 0 && i > 0) if (v[--i] !== " ") right--;
  if (v[i - 1] === " ") i--;
  if (document.activeElement === el) el.setSelectionRange(i, i);
}
function setPay(v) { $("#pay").value = String(v); fmtInput(); calc(); }

/* Sarlavha ostidagi bitta jim qator: bu kimning ishi. Matn "Bu ish haqida qisqacha" ro'yxatining birinchi qatori. */
document.addEventListener("qn:lang", () => { $("#by-line").textContent = t().how[0]; });

/* 3D sahnalar uchun ko'prik. Sahna kodi DATA va T ga tegmaydi: raqam va matnni faqat shu yerdan oladi. */
function qnState() {
  const months = uzMonths(), bad = months === null;
  return { lang, bad, months, over: !bad && months > 120, cap: 120, monthsMY: DATA.sagaYearsMY * 12 };
}
function emitCalc() { document.dispatchEvent(new CustomEvent("qn:calc", { detail: qnState() })); }
window.QN = {
  state: qnState,
  sample: () => monthsFor(CHIPS[0]),      // namuna raqam (birinchi tayyor tugma) necha oyga teng
  t: (k) => t()[k],
  yearLabel: (n) => dur(n, 0, lang),
  monthLabel: (m) => { const n = Math.max(1, Math.round(m)); return dur(Math.floor(n / 12), n % 12, lang); },      // oylar soni so'z bilan, raqam belgisidagidek yaxlitlangan
  delay: () => DELAY_ROWS().filter((r) => r.status !== "collecting" && r.E != null).map((r) => {
    const open = r.R == null && !r.noAct, end = r.noAct ? r.noAct.year : open ? TL_TO : r.R;
    return { id: r.id, name: t().cases[r.id][0], E: r.E, R: r.R, end, open, noAct: !!r.noAct, label: rowLbl(r) };
  }),
  /* eksport ulushi: pct foiz, range bo'lsa [quyi, yuqori]; label ekranda yozilgan ko'rinishi (bars() bilan bir xil) */
  exports: () => DATA.export.map((r) => ({ id: r.id, name: { th: t().th, uz: t().uzn, my: t().myn }[r.id], pct: r.pct, range: r.range || null, year: r.year, label: exportLabel(r) })),
  get tl() { return { from: TL_FROM, to: TL_TO, guide: 2016 }; },
  setPay,
  fail(name, err) {
    console.warn("3D off:", name, err && err.message);
    const d = document.documentElement;
    holdPlace(() => {
      if (name === "hero") { d.classList.remove("try3d"); d.classList.add("no3d"); requestAnimationFrame(fitPlates); }
      else d.classList.add("no3d-" + name);
    }, "main [id]:not(.stage)");      // sahna qutisi yo'qoladi, unga suyanib bo'lmaydi
  }
};

function bars() {
  const name = { th: t().th, uz: t().uzn, my: t().myn };
  $("#chart-export").innerHTML = DATA.export.map((r) =>
    `<div class="bar-row" title="${name[r.id]}, ${r.year}: ${num(r.pct)}%"><div>${name[r.id]}<small>${r.year}</small></div>
     <div class="bar-track"><div class="bar-fill" style="width:${r.pct}%;background:var(--${r.id})"></div>
     <span class="bar-val" style="left:${r.pct}%">${exportLabel(r)}</span></div></div>`).join("");
  /* Sahnada Malayziyaning butun oralig'i ko'rinadi (chala bo'yalgan mashinalar), o'rtasi faqat ustunlarda: shu gap ustunlar tagida qoladi. */
  $("#yard-src").textContent = t().c1_src.replace(/(, grafikda o'rtasi ko'rsatilgan|; the midpoint is shown)\.$/, ".");
  /* Sahna rasm, uning raqamlari mashinalar chiziqdan o'tgach chiqadi: ekran o'quvchi dasturga uchala raqam boshidan matn bo'lib turadi. */
  $("#export-list").innerHTML = DATA.export.map((r) => `<li>${name[r.id]}, ${r.year}: ${exportLabel(r)}</li>`).join("");
  if (!foldBars.on) foldBars();
}
/* 3D sahna bor joyda ustunlar uning ostidagi yopiq "Jadval ko'rinishi" ichida turadi. 3D bo'lmasa yoki sahna keyin ishlamay qolsa, ochiq.
   Qog'ozga sahna chiqmaydi, shuning uchun chop etishda ustunlar doim ochiladi, keyin avvalgi holatiga qaytadi. */
function foldBars() {
  const d = $(".yard-table"), c = document.documentElement.classList, scene = () => c.contains("try3d") && !c.contains("no3d-yard");
  let before = null;
  const open = () => { if (before == null) { before = d.open; d.open = true; } }, back = () => { if (before != null) { d.open = before; before = null; } };
  foldBars.on = true; d.open = !scene();
  if (d.open) return;
  new MutationObserver((m, o) => { if (!scene()) { o.disconnect(); before = null; d.open = true; } }).observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  addEventListener("beforeprint", open); addEventListener("afterprint", back);
  const paper = window.matchMedia && matchMedia("print"); if (paper && paper.addEventListener) paper.addEventListener("change", (e) => (e.matches ? open() : back()));
}
const exportLabel = (r) => (r.range ? num(r.range[0]) + "–" + num(r.range[1]) : num(r.pct)) + "%";
function line() {
  const svg = $("#chart-share"), tip = $("#tip");
  const W = Math.max(300, Math.round(svg.parentNode.clientWidth)), small = W < 520;
  const H = small ? 320 : 400, L = 44, R = 14, Tp = 48, B = 48;
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`); svg.setAttribute("aria-label", t().c2_cap);
  const x = (a) => L + (a / 40) * (W - L - R), y = (v) => Tp + (1 - v / 100) * (H - Tp - B);
  let s = "";
  for (const v of [0, 25, 50, 75, 100]) s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)" stroke-width="1"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${v}%</text>`;
  for (const a of (small ? [0, 20, 40] : [0, 10, 20, 30, 40])) s += `<text x="${x(a)}" y="${H - B + 20}" text-anchor="middle">${a}</text>`;
  s += `<text x="${(L + W - R) / 2}" y="${H - 6}" text-anchor="middle">${t().axis_x} (${t().axis_x0})</text>`;
  s += `<text class="ytitle" x="0" y="14">${t().axis_y}, %</text>`;
  s += `<line x1="${x(30)}" x2="${x(30)}" y1="${Tp - 6}" y2="${H - B}" stroke="var(--ink-2)" stroke-width="1" stroke-dasharray="3 4"/><text class="ann" x="${x(30)}" y="${Tp - 12}" text-anchor="middle">${t().an30}</text>`;
  if (!small) {
    s += `<line x1="${x(9)}" x2="${x(9)}" y1="${y(50) + 8}" y2="${y(50) + 26}" stroke="var(--ink-2)"/><text class="ann" x="${x(9) - 4}" y="${y(50) + 40}">${t().an1}</text>`;
    s += `<line x1="${x(18)}" x2="${x(18)}" y1="${y(42) - 8}" y2="${y(42) - 44}" stroke="var(--ink-2)"/><text class="ann" x="${x(18) - 4}" y="${y(42) - 50}">${t().an2}</text>`;
  }
  let hits = "";
  for (const id of ["my", "uz"]) {
    const pts = DATA.share[id];
    s += `<polyline fill="none" stroke="var(--${id})" stroke-width="${id === "uz" ? 3 : 2}" stroke-linejoin="round" points="${pts.map((p) => x(p[0]) + "," + y(p[1])).join(" ")}"/>`;
    for (const p of pts) {
      const lbl = `${id === "my" ? t().ser_my : t().ser_uz}, ${t().age} ${p[0]}: ${p[2] ? t().approx + " " : ""}${num(p[1])}%`;
      s += `<circle cx="${x(p[0])}" cy="${y(p[1])}" r="5" fill="${p[2] ? "var(--paint)" : `var(--${id})`}" stroke="${p[2] ? `var(--${id})` : "var(--paint)"}" stroke-width="2"/>`;
      hits += `<circle class="hit" cx="${x(p[0])}" cy="${y(p[1])}" r="18" fill="transparent" tabindex="0" role="img" aria-label="${lbl}"/>`;
    }
  }
  s += `<text class="lbl" x="${x(30) + 10}" y="${y(64) + 5}">${small ? "" : t().approx + " "}64%</text><text class="lbl" x="${x(30) - 8}" y="${y(15.3) + 22}" text-anchor="end">${num(15.3)}%</text>`;
  s += `<text class="lbl" x="${x(27) - 8}" y="${y(81) - 10}" text-anchor="end">${t().ser_uz}</text><text class="lbl" x="${x(40)}" y="${y(19.4) - (small ? 30 : 14)}" text-anchor="end">${t().ser_my}</text>`;
  svg.innerHTML = s + hits;
  $("#share-key").innerHTML = `<span><i class="dot"></i>${t().dot_exact}</span><span><i class="dot hollow"></i>${t().dot_approx}</span>`;
  const hide = () => { tip.hidden = true; };
  svg.querySelectorAll(".hit").forEach((c) => {
    const show = () => { const b = c.getBoundingClientRect(), w = svg.parentNode.getBoundingClientRect();
      tip.textContent = c.getAttribute("aria-label"); tip.hidden = false;
      const half = tip.offsetWidth / 2 + 4;
      tip.style.left = Math.min(Math.max(b.left + b.width / 2 - w.left, half), w.width - half) + "px"; tip.style.top = (b.top - w.top + 10) + "px"; };
    c.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") show(); }); c.addEventListener("focus", show);
    c.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") hide(); }); c.addEventListener("blur", hide);
    c.addEventListener("pointerdown", (e) => { if (e.pointerType !== "mouse") { e.stopPropagation(); show(); } });
  });
  let rows = "";
  for (const id of ["uz", "my"]) for (const p of DATA.share[id]) rows += `<tr><td>${id === "uz" ? t().uzn : t().myn}</td><td>${p[0]}</td><td>${p[2] ? t().approx + " " : ""}${num(p[1])}%</td></tr>`;
  $("#table-share").innerHTML = `<table><thead><tr><th>${t().th_c}</th><th>${t().th_age}</th><th>${t().th_share}</th></tr></thead><tbody>${rows}</tbody></table>`;
}
/* Qaytish kechikishi vaqt chizig'i. L hech qayerda saqlanmaydi, shu yerda hisoblanadi. */
const TL_FROM = 1990, TL_TO = 2026, DELAY_NOW = 2026;
const DEMO = new URLSearchParams(location.search).get("demo") === "1";
// Faqat ?demo=1 bo'lganda ishlatiladi. O'YLAB TOPILGAN qiymatlar, hech biri haqiqiy emas.
function demoDelay() {
  const rows = [
    ["P1", 1996, 2002, null, false, true, true], ["P2", 2008, 2012, 2019, true, false, true],
    ["P4", 1991, 1995, 2020, true, true, false], ["P5", 1991, 2004, 2022, true, true, false],
    ["P6", 1993, 2001, null, false, false, false], ["P8", 1994, 1998, 2017, true, false, false],
    ["P10", 2010, 2011, 2018, true, false, false], ["H1", 1995, 2005, null, false, true, false],
    ["H2", 2018, 2019, null, false, true, true], ["H6", 2024, 2024, null, false, false, true]
  ];
  return rows.map(([id, D, E, R, M, T, B]) => ({ id, status: "done", D, E, R, Q: null, M: R ? M : null, T, B,
    eSrc: { name: { uz: "Namuna manba (o'ylab topilgan)", en: "Sample source (invented)" }, year: E, quote: { uz: "Namuna iqtibos, haqiqiy emas.", en: "Sample quote, not real." }, url: null },
    rAct: R ? { name: { uz: "Namuna hujjat (o'ylab topilgan)", en: "Sample act (invented)" }, date: `${R}-06-01`, url: null } : null }));
}
const DELAY_ROWS = () => DEMO ? demoDelay() : DATA.delay;
const tlOpen = new Set();
const pct = (y) => ((y - TL_FROM) / (TL_TO - TL_FROM)) * 100;
const loc = (v) => (v && typeof v === "object") ? v[lang] : v;
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
function delayL(r) { return r.E == null ? null : (r.R != null ? r.R - r.E : DELAY_NOW - r.E); }
function delayLbl(r) { const k = t().tl, L = delayL(r); return r.R == null ? k.sofar(L, r.eOrEarlier) : k.years(L, r.eOrEarlier); }
// Vaqt chizig'idagi qator yorlig'i (kartalar ham shuni ishlatadi): akt topilmagan qarorda yil soni yo'q.
function rowLbl(r) { return r.noAct ? t().tl.noActLbl : delayLbl(r); }
function fmtDate(iso) {
  const [y, m, d] = iso.split("-").map(Number);   // "YYYY-MM" ham bo'lishi mumkin (kunsiz)
  return t().tl.date(y, t().tl.months[m - 1], d);
}
function tlKey() {
  const k = t().tl, i = (cls, text) => `<li><i class="${cls}"></i>${text}</li>`;
  $("#tl-key").innerHTML = i("kbar", k.keyBar) + i("mk e", k.keyE) + i("mk r", k.keyR) + i("kbar open", k.keyOpen) + i("kbar soft", k.keyNoAct) + i("mk d", k.keyD);
}
function tlAxis() {
  const ticks = [1990, 2000, 2010, 2020, 2026];      // 2016 ni sariq chiziqning o'z yozuvi aytadi; boshlanish va tugash yillari har qatorning o'zida. 2020 juda tor ekranda 2026 ga tegib qoladi, u yerda ko'rsatilmaydi (.tick.opt)
  $("#tl-axis").innerHTML = `<div class="rail">` +
    ticks.map((y) => `<span class="tick${y === 2020 ? " opt" : ""}" style="--x:${pct(y)}%">${y}</span>`).join("") +
    `<span class="guide-lbl" style="--x:${pct(2016)}%">${t().tl.guide}</span></div>`;
}
/* Qatordagi yo'l: bitta katak bitta yil. Belgilar yo'l bo'yidagi ustunchadek kataklar ustida, yili yonida turadi (yillar DATA dagi E va R ning o'zi):
   hech bir katak belgi ostida qolmaydi, kataklarni sanab chiqish mumkin. */
function tlTrack(r) {
  if (r.status === "collecting" || r.E == null) return `<span class="rail empty"><span class="muted">${t().tl.collecting}</span></span>`;
  const open = r.R == null && !r.noAct, end = r.noAct ? r.noAct.year : open ? TL_TO : r.R, n = end - r.E;
  const sign = (cls, y) => `<span class="yl${y > TL_TO - 5 ? " l" : ""}" style="--x:${pct(y)}%"><i class="mk ${cls}"></i>${y}</span>`;
  let h = `<span class="rail">`;
  if (r.D != null && r.D < r.E) h += `<span class="pre" style="--a:${pct(r.D)}%;--b:${pct(r.E)}%"></span>`;
  if (r.D != null) h += `<span class="mk d" style="--x:${pct(r.D)}%"></span>`;
  if (n > 0) h += `<span class="bar${open ? " open" : ""}${r.noAct ? " soft" : ""}" style="--a:${pct(r.E)}%;--b:${pct(end)}%;--n:${n}"></span>`;
  return h + sign("e", r.E) + (open ? "" : sign("r" + (r.noAct ? " soft" : ""), end)) + `</span>`;
}
/* Ochilgan qator: egasining rasmi katta, yonida qaror nima, zarari qachon yozilgan, qaysi hujjat bekor qilgan. Belgi va uning izohi yonma-yon. */
function tlCard(r) {
  const k = t().tl, c = t().cases[r.id];
  const link = (name, url) => url ? `<a href="${esc(url)}" rel="noopener">${esc(name)}</a>` : `${esc(name)} <span class="muted">(${k.noLink})</span>`;
  const src = (f) => `${ROOT}img/qarorlar/${r.id}-480.${f} 480w, ${ROOT}img/qarorlar/${r.id}-960.${f} 960w`, sz = "(max-width: 899px) 100vw, 30rem";
  const what = `<div class="tl-what"><h5>${k.what}</h5><p>${c[1]}.</p>${r.D != null ? `<p class="small">${k.introduced(r.D)}</p>` : ""}</div>`;
  const pic = DC_IMG.has(r.id) ? `<picture class="tl-pic" aria-hidden="true"><source type="image/webp" srcset="${src("webp")}" sizes="${sz}"><img src="${ROOT}img/qarorlar/${r.id}-960.jpg" srcset="${src("jpg")}" sizes="${sz}" width="960" height="640" loading="lazy" decoding="async" alt=""></picture>` : "";
  if (r.status === "collecting" || r.E == null) return pic + what + `<div class="tl-notes"><p>${k.collectingNote}</p></div>`;
  const s = r.eSrc, note = (x) => x ? `<p class="small">${x}</p>` : "";
  const enQuote = typeof s.quote === "string", qLang = s.quoteLang || "en";   // satr iqtibos = asl tildagi (odatda inglizcha) matn
  const gloss = !enQuote ? "" : lang === "uz" ? (s.quoteUz ? `<p class="gloss" lang="uz"><span class="muted">${k.glossLbl}:</span> ${esc(s.quoteUz)}</p>` : "") + note(qLang === "ru" ? k.quoteNoteRu : k.quoteNote)
    : note(s.ctxEn && esc(s.ctxEn));
  const harm = `<div class="tl-harm"><h5><i class="mk e"></i>${k.harm}</h5><p class="yr">${s.year}${r.eOrEarlier ? ` <span class="yr-q">${k.orEarlier}</span>` : ""}</p><p>${link(loc(s.name), s.url)}${s.date ? `, ${fmtDate(s.date)}` : ""}</p>` +
    note(s.kind && `${k.kindLbl}: ${esc(loc(s.kind))}`) + `</div>` + (s.quote ? `<div class="tl-say"><blockquote lang="${enQuote ? qLang : lang}">${esc(loc(s.quote))}</blockquote>${gloss}</div>` : "");
  const act = `<div class="tl-act"><h5>${r.R == null && !r.noAct ? "" : `<i class="mk r${r.noAct ? " soft" : ""}"></i>`}${k.act}</h5>` + (r.rAct ? `<p class="yr">${r.R}</p><p>${link(loc(r.rAct.name), r.rAct.url)}, ${fmtDate(r.rAct.date)}</p>`
    : r.noAct ? `<p class="yr w">${k.keyNoAct}</p><p>${k.noActCard(r.noAct.year, `${link(r.noAct.name, r.noAct.url)}, ${fmtDate(r.noAct.date)}`)}</p>`
    : `<p class="yr w">${t().ev.open}</p><p>${k.notYet}</p>`) +
    note(r.Q != null && r.qAct && k.partial(r.Q, link(loc(r.qAct.name), r.qAct.url))) + `</div>`;
  const notes = note(r.after && esc(loc(r.after)) + (r.after.url ? " " + link("lex.uz", r.after.url) : "")) + note(r.eOrEarlier && k.earlyNote) + note(r.status === "draft" && k.draftNote);
  // Uch holat: true, false, null (hali tekshirilmagan). M va T faqat bekor qilingan qarorga tegishli (T: R dan oldingi 2 yil).
  const st = (v) => v === true ? "yes" : v === false ? "no" : "na", open = r.R == null;
  const two = (x, v) => `<span>${x.lbl}:</span> <b>${x[st(v)]}</b>`;
  const tags = [[r.noAct ? ["na", `<b>${k.chipNoAct}</b>`] : open ? ["na", `<b>${k.chipM.open}</b>`] : r.M == null ? null : [st(r.M), `<b>${k.chipM[st(r.M)]}</b>`, k.chipHelp[0]]],
    [open || r.T == null ? null : [st(r.T), two(k.chipT, r.T), k.chipHelp[1]]],   // tekshirilmagan belgi ko'rsatilmaydi (o'quvchi sinovi 2026-12-17)
    [r.B == null ? null : [st(r.B), two(k.chipB, r.B), k.chipHelp[2]]]].flat().filter(Boolean);
  const chips = `<ul class="tl-chips">${tags.map((x) => `<li class="chip ${x[0]}">${x[1]}</li>`).join("")}</ul>`;
  const help = tags.some((x) => x[2]) ? `<ul class="tl-help">${tags.filter((x) => x[2]).map((x) => `<li>${x[2]}</li>`).join(" ")}</ul>` : "";
  return pic + what + harm + act + (notes ? `<div class="tl-notes">${notes}</div>` : "") + chips + help;
}
/* Qator boshi: bitta tugma. Yil soni raqam belgisida, son atrofidagi so'zlar kichik. */
function rowPlate(r) {
  const m = rowLbl(r).match(/^(.*?)\s*(\d+)\s*(.*)$/), w = (x) => x ? `<span>${esc(x)}</span>` : "";
  return `<span class="dc-n${r.noAct ? " soft" : m && !m[1] ? " bare" : ""}">${m ? [w(m[1]), `<b>${m[2]}</b>`, w(m[3])].filter(Boolean).join(" ") : esc(rowLbl(r))}</span>`;
}
/* "Nima ko'rindi" ustidagi kichik yo'l: jadvaldagi bekor qilingan qarorlarning o'zi, o'sha kataklar, o'sha sariq chiziq. Raqam va so'z yangi emas. */
function findPic() {
  const k = t().tl, rows = DELAY_ROWS().filter((r) => r.status !== "collecting" && r.E != null && r.R != null);
  $("#find-key").innerHTML = `<i class="mk r"></i>${k.keyR}`;
  $("#find-pic").innerHTML = `<p class="rail"><span class="guide-lbl" style="--x:${pct(2016)}%">${k.guide}</span></p>` +
    rows.map((r) => `<p><span class="fd-name">${t().cases[r.id][0]}</span><span class="rail"><span class="bar" style="--a:${pct(r.E)}%;--b:${pct(r.R)}%;--n:${r.R - r.E}"></span><span class="yl" style="--x:${pct(r.R)}%"><i class="mk r"></i>${r.R}</span></span></p>`).join("");
}
/* Sahifa ochilganda hamma qator yopiq: o'nta qaror bir qarashda ko'rinadi. O'quvchi ochgan qator u yopguncha ochiq qoladi. */
function setRow(id, open) {
  const li = $(`#tl-rows .tl-row[data-id="${id}"]`); if (!li) return;
  li.querySelector(".tl-btn").setAttribute("aria-expanded", String(open)); $("#tl-card-" + id).hidden = !open; li.classList.toggle("is-on", open);
  open ? tlOpen.add(id) : tlOpen.delete(id);
}
function timeline() {
  const k = t().tl, all = DELAY_ROWS(), has = (r) => r.status !== "collecting" && r.E != null;
  const rows = all.filter(has), rest = all.filter((r) => !has(r));
  $("#tl-rest").hidden = !rest.length;
  $("#tl-rest").textContent = rest.length ? t().delay_rest(rest.length, rest.map((r) => t().cases[r.id][0]).join(", ")) : "";
  const p4 = all.find((r) => r.id === "P4");   // kirish gapi faqat ma'lumotdan quriladi
  $("#delay-lead").hidden = !(p4 && has(p4) && p4.R != null);
  $("#delay-lead").textContent = $("#delay-lead").hidden ? "" : t().delay_lead(p4);
  $("#demo-top").hidden = !DEMO; $("#demo-banner").hidden = !DEMO;
  if (DEMO) { $("#demo-top").textContent = k.demoTop; $("#demo-banner").innerHTML = k.demoBanner; }
  tlKey(); tlAxis();
  $("#tl-rows").innerHTML = rows.map((r) => {
    const L = delayL(r), on = tlOpen.has(r.id), sr = r.noAct ? k.srNoAct(r) : k.sr({ ...r, L, lbl: delayLbl(r) });
    const thumb = DC_IMG.has(r.id) ? `<picture class="tl-th" aria-hidden="true"><source type="image/webp" srcset="${ROOT}img/qarorlar/${r.id}-480.webp"><img src="${ROOT}img/qarorlar/${r.id}-480.jpg" width="480" height="320" loading="lazy" decoding="async" alt=""></picture>` : "";
    return `<li class="tl-row dc ${r.status}${on ? " is-on" : ""}" data-id="${r.id}"><div class="tl-top">${thumb}` +
      `<h4 class="tl-name" id="dc-h-${r.id}"><button type="button" class="tl-btn" aria-expanded="${on}" aria-controls="tl-card-${r.id}" aria-describedby="tl-sr-${r.id}">${t().cases[r.id][0]}</button></h4>` +
      (r.status === "draft" ? `<em class="tag">${k.draft}</em>` : "") + `<span class="sr" id="tl-sr-${r.id}">${sr}</span>` +
      `<span class="tl-track" aria-hidden="true">${tlTrack(r)}</span><span class="tl-n" aria-hidden="true">${rowPlate(r)}</span><i class="chev" aria-hidden="true"></i></div>` +
      `<div class="tl-card" id="tl-card-${r.id}"${on ? "" : " hidden"}>${tlCard(r)}</div></li>`;
  }).join("");
  $("#tl-rows").querySelectorAll(".tl-btn").forEach((b) => b.addEventListener("click", () => setRow(b.closest(".tl-row").dataset.id, b.getAttribute("aria-expanded") !== "true")));
  findPic();
  const n = { done: 0, draft: 0, collecting: 0 };
  DATA.delay.forEach((r) => { n[r.status] = (n[r.status] || 0) + 1; });
  $("#delay-status").textContent = t().delay_status(n);
}
/* Rasmlar: sun'iy intellekt chizgan illyustratsiyalar. Alt matni tanlangan tilda. */
function alts() {
  document.querySelectorAll("[data-alt]").forEach((img) => { img.alt = t()[img.dataset.alt]; });
}
// Asosiy topilmalar: raqamlar faqat DATA dan hisoblanadi, matn mavjud yoki yangi (manbali) kalitlardan.
function findings() {
  const ex = Object.fromEntries(DATA.export.map((r) => [r.id, r]));
  const items = [
    [t().kf1_n(...avgMonths()), t().kf1_p, "#why", t().why_h]
  ];
  if (ex.uz && ex.th) items.push([t().kf2_n(num(ex.uz.pct, 0), num(ex.th.pct, 0)), t().kf2_p(ex.uz.year, ex.th.year), "#mashina", t().car_h2]);
  const p4 = DATA.delay.find((r) => r.id === "P4");
  if (p4 && p4.E != null && p4.R != null) { const s = t().tl.years(p4.R - p4.E, p4.eOrEarlier); items.push([s.charAt(0).toUpperCase() + s.slice(1), t().kf3_p, "#dc-list", t().dc_h]); }
  $("#kf-list").innerHTML = items.map(([n, p, href, go]) => `<li><a href="${href}"><span class="kf-n">${n}</span><span class="kf-p">${p}</span><span class="kf-go">${go}</span></a></li>`).join("");
}
function howStrip() {
  $("#how-list").innerHTML = t().how.map((s) => `<li><span>${s}</span></li>`).join("");
  const st = $("#steps"); st.setAttribute("aria-label", t().steps_label);
  st.innerHTML = t().steps.map(([h, p, href, k]) => `<li><b>${h}</b><span>${p}</span><a href="${href}"${href.startsWith("http") ? ' rel="noopener"' : ""}>${t()[k] || k}</a></li>`).join("");
}
// "Bu nimani ko'rsatmaydi": birinchi uchta band doim ko'rinadi (S-6), qolganlari ochiladigan blokda. Matn o'zgarmaydi.
function limits() {
  const d = document.createElement("div"); d.innerHTML = t().delay_note;
  const lis = Array.from(d.querySelectorAll("ul > li")).map((l) => l.outerHTML), ps = Array.from(d.children).filter((e) => e.tagName === "P").map((p) => p.outerHTML).join("");
  $("#limits").innerHTML = `<ul>${lis.slice(0, 3).join("")}</ul>` + (lis.length > 3 ? `<details class="more"><summary>${t().limits_more(lis.length - 3)}</summary><ul>${lis.slice(3).join("")}</ul></details>` : "") + ps;
}
/* Atamalar: sahifadagi birinchi uchrashida tugma, bosilganda qisqa ta'rif (matn_audit.md G). */
const GL = {
  uz: [["boj", ".lede", /\bboj\b/], ["yaim", ".car.my .fixed", /jon boshiga YaIM/], ["jst", "#news", /Jahon savdo tashkiloti\w*/], ["osf", "#how-list", /\bOSF\b/], ["lexuz", "#tl-rows", /lex\.uz/]],
  en: [["boj", ".lede", /import duties/], ["yaim", ".car.my .fixed", /GDP per capita/], ["jst", "#news", /World Trade Organization/], ["osf", "#how-list", /\bOSF\b/], ["lexuz", "#tl-rows", /lex\.uz/]]
};
function glossary() {
  GL[lang].forEach(([k, sel, re]) => {
    const root = $(sel); if (!root) return;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = w.nextNode())) {
      if (n.parentNode.closest("a,button,.gl-wrap")) continue;
      const m = n.data.match(re); if (!m) continue;
      const after = n.splitText(m.index); after.splitText(m[0].length);
      const wrap = document.createElement("span"); wrap.className = "gl-wrap";
      wrap.innerHTML = `<button type="button" class="gl" aria-expanded="false" aria-controls="gl-${k}">${esc(m[0])}</button><span class="gl-note" id="gl-${k}" role="note" hidden>${esc(t().gl[k])}</span>`;
      after.replaceWith(wrap);
      const pre = wrap.previousSibling, post = wrap.nextSibling;   // "(atama)" qavsi bilan bitta qatorda qolsin
      if (pre && post && pre.nodeType === 3 && post.nodeType === 3 && pre.data.endsWith("(") && post.data.startsWith(")")) {
        pre.data = pre.data.slice(0, -1); post.data = post.data.slice(1);
        const nb = document.createElement("span"); nb.className = "gl-nb"; wrap.before(nb); nb.append("(", wrap, ")");
      }
      break;
    }
  });
}
function glClose(except) {
  document.querySelectorAll(".gl[aria-expanded='true']").forEach((b) => { if (b !== except) { b.setAttribute("aria-expanded", "false"); $("#" + b.getAttribute("aria-controls")).hidden = true; } });
}
document.addEventListener("click", (e) => {
  const b = e.target.closest(".gl");
  if (!b) { if (!e.target.closest(".gl-note")) glClose(); return; }
  const open = b.getAttribute("aria-expanded") !== "true"; glClose(b);
  b.setAttribute("aria-expanded", String(open));
  const note = $("#" + b.getAttribute("aria-controls")); note.hidden = !open;
  if (open) { note.style.left = "0px"; const r = note.getBoundingClientRect(), over = r.right - (document.documentElement.clientWidth - 12);
    if (over > 0) note.style.left = -Math.min(over, r.left - 12) + "px"; }
});
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  const b = document.querySelector(".gl[aria-expanded='true']"); if (b) { glClose(); b.focus(); }
});

function evidence() {
  const k = t().ev, tl = t().tl, L = (v) => (v && typeof v === "object" ? v[lang] : v);
  const a = (txt, url) => (url ? `<a href="${url}" rel="noopener">${txt}</a>` : txt);
  const rows = DATA.delay.map((r) => {
    const sec = DATA.delayCheck.second[r.id], ac = DATA.delayCheck.eAcad[r.id];
    const rep = r.noAct ? k.noact : r.R == null ? k.open : `${r.R}, ${a(L(r.rAct.name), r.rAct.url)}`;
    const q = r.Q == null ? k.none : `${r.Q}${r.qAct ? ", " + a(L(r.qAct.name), r.qAct.url) : ""}`;
    const s2 = sec ? k.second(sec.e, sec.r === "noact" ? k.noact : sec.r == null ? k.open : sec.r) : k.notsecond;
    return `<tr><th scope="row">${t().cases[r.id][0]}</th><td>${r.E}${r.eOrEarlier ? " " + k.earlier : ""}, ${a(L(r.eSrc.name), r.eSrc.url)}</td><td>${rep}</td><td>${q}</td><td>${s2}</td><td>${ac == null ? k.notdone : ac === "none" ? k.none : L(ac)}</td><td>${r.Q == null ? k.notdone : String(r.Q - r.E).replace("-", "\u2212")}</td></tr>`;
  }).join("");
  $("#ev-table").innerHTML = `<table><thead><tr>${k.th.map((h) => `<th scope="col">${h}</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table>`;
}
/* Ikki tadqiqot tasmasi: bosh ekranda sayt ikki ishdan iboratligi ko'rinadi. Matn mavjud yoki faqat yorliq kalitlardan. */
function studies() {
  $("#studies").innerHTML = `<p class="studies-h" id="studies-h">${t().studies_h}</p>` +
    `<a href="#mashina"><span class="st-ic car" aria-hidden="true"><i></i><i></i><i></i></span><b>${t().study_car}</b><span class="st-p">${t().study_car_p}</span></a>` +
    `<a href="#qarorlar"><span class="st-ic dec" aria-hidden="true"></span><b>${t().nav_delay}</b><span class="st-p">${t().delay_h2}</span></a>` +
    // K-4: "qanday qilingan" birinchi ekranda. Faqat mavjud how / steps matnlari (how[0], steps[1][0], how[2]) va nav_method.
    `<p class="st-how">${[t().how[0], t().steps[1][0], t().how[2]].map((x) => `<span>${x.replace(/\.$/, "")}</span>`).join("")}<a href="#usul">${t().nav_method}</a></p>`;
}
/* Mashina qismining oxirida ikkinchi tadqiqotga burilish belgisi: bitta havola, to'rtta kichik rasm. Faqat mavjud matnlar. */
function nextStudy() {
  const n = $("#next-study"); n.setAttribute("aria-label", t().studies_h);
  n.innerHTML = `<a href="#qarorlar"><svg class="ns-fork" viewBox="0 0 56 84" width="56" height="84" aria-hidden="true"><path class="main" d="M16 84V0"/><path d="M16 84V62C16 40 28 34 56 34"/></svg>` +
    `<span class="ns-t"><b>${t().nav_delay}</b> <span class="ns-p">${t().delay_h2}</span></span>` +
    `<span class="ns-img" aria-hidden="true">${["P5", "P6", "P8", "H1"].map((id) => `<img src="${ROOT}img/qarorlar/${id}-480.webp" width="480" height="320" loading="lazy" decoding="async" alt="">`).join("")}</span></a>`;
}
/* Qaror rasmlari: img/qarorlar/{id}-480|960.webp (+ .jpg): qatorda kichik, ochilgan qatorda katta. Rasm kelganda id shu yerga qo'shiladi (tools/add_card_images.py chiqaradi). */
const DC_IMG = new Set(["P1", "P2", "P4", "P5", "P6", "P8", "P10", "H1", "H2", "H6"]);
/* Panel boshi: sarlavha, o'qish yo'riqnomasi va rasm izohi. dc_cap ning birinchi gapi ("Har karta bitta qaror") endi to'g'ri emas:
   uning o'rnida tl_cap ("Har qator bitta qaror") turadi, qolgan gaplari so'zma-so'z ko'rsatiladi. */
function gallery() {
  $("#dc-h").textContent = t().dc_h;
  $("#dc-lead").textContent = t().tl_cap + ". " + t().dc_open;
  $("#dc-cap").textContent = t().dc_cap.replace(/^[^.]*\.\s*/, "");
  $("#dc-credit").hidden = !DC_IMG.size; $("#dc-credit").textContent = DC_IMG.size ? t().ill_credit : "";
}
/* Yuqoridagi yo'l sahnasi shu bilan qatorni ochadi: qator ochiladi, sarlavha ostiga keladi, fokus uning tugmasiga o'tadi. */
window.QN.openRow = (id) => {
  const li = $(`#tl-rows .tl-row[data-id="${id}"]`); if (!li) return false;
  setRow(id, true);
  li.scrollIntoView({ behavior: RM.matches || document.documentElement.classList.contains("motion-off") ? "auto" : "smooth", block: "start" });
  li.querySelector(".tl-btn").focus({ preventScroll: true });
  return true;
};
/* Sahifa o'zgarganda (til, 3D dan rasmga qaytish) o'quvchi turgan joy ekranda siljimaydi: ko'rinib turgan oxirgi belgili bo'lak ushlab turiladi. */
function holdPlace(change, marks = "main [id]") {
  const mark = scrollY < 1 ? null : Array.from(document.querySelectorAll(marks)).filter((e) => e.getClientRects().length && e.getBoundingClientRect().top <= innerHeight / 3).pop();
  const id = mark && mark.id, was = mark && mark.getBoundingClientRect().top;
  change();
  const now = id && document.getElementById(id);
  if (now && now.getClientRects().length) window.scrollBy({ top: now.getBoundingClientRect().top - was, behavior: "instant" });
}
function render() {
  clearTimeout(liveTimer); $("#res-live").textContent = "";
  document.documentElement.lang = lang; document.title = t().seo_title;
  document.querySelector('meta[name="description"]').setAttribute("content", t().seo_desc(...avgMonths()));
  $("#nav").setAttribute("aria-label", t().nav_label);
  /* Mingliklar orasidagi bo'sh joy satr oxirida uzilmaydi: matn o'zgarmaydi, faqat yozilayotganda bo'sh joy turi almashadi. */
  const nb = (x) => x.replace(/(\d) (?=\d{3}(?!\d))/g, "$1\u00a0").replace(/href="(?=(?:data|kod)\/)/g, `href="${ROOT}`);
  document.querySelectorAll("[data-i18n]").forEach((el) => { el.innerHTML = nb(t()[el.dataset.i18n]); });
  // calc_note oxirgi gapi (maxfiylik) kiritish maydoni ostida alohida turadi, shuning uchun bu yerda takrorlanmaydi.
  $("#calc-note").innerHTML = nb(t().calc_note.replace(" " + t().privacy, ""));
  document.querySelectorAll(".lang button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.lang === lang)));
  $("#chips").setAttribute("aria-label", t().chips_label);
  $("#chips").innerHTML = `<span class="chipintro">${t().chips_intro}</span>` + [1, 2, 3].map((i) => `<button type="button" data-v="${CHIPS[i - 1]}">${t()["chip" + i]}<small>${t()["chip" + i + "s"]}</small></button>`).join("");
  document.querySelectorAll("#chips button").forEach((b) => b.addEventListener("click", () => { noIntro(); setPay(b.dataset.v); }));
  calcMy();
  $("#news").innerHTML = t().news.map((n, i) => `<li><time>${n[0]}</time><div><p>${n[1]}</p>${n[2] ? `<p class="news-note">${n[2]}</p>` : ""}<p class="news-src">${t().src_word}: <a href="${DATA.news[i].url}" rel="noopener">${DATA.news[i].src}</a></p></div></li>`).join("");
  timeline(); limits(); studies(); nextStudy(); gallery();
  { const tb = document.querySelector(".t1-more table"); if (tb) tb.insertAdjacentHTML("afterend", `<p class="tab-read">${t().t1_read}</p>`); }
  alts();
  $("#sources").innerHTML = Object.keys(DATA.sources).map((g) => `<h4>${t().src_groups[g]}</h4><ul>${DATA.sources[g].map((s) => `<li${lang === "uz" ? ' lang="en"' : ""}><a href="${s[1]}" rel="noopener">${s[0]}</a> <span>${new URL(s[1]).hostname.replace("www.", "")}</span></li>`).join("")}</ul>`).join("") +
    `<h4>${t().ill_h}</h4><ul><li><span class="only2d">${t().ill_foot}</span><span class="only3d">${t().ill_foot3d}</span></li></ul>`;
  $("#path").innerHTML = t().path.map((p) => `<li><time>${p[0]}</time><span>${p[1]}</span></li>`).join("");
  findings(); howStrip(); evidence();
  calc(true); bars(); line(); glossary();
  document.dispatchEvent(new CustomEvent("qn:lang", { detail: { lang } }));
}
/* Bosh sahifa ketma-ketligi: kataklar to'ladi, so'ng raqam belgisi "o'rnatiladi". Bir marta, reduced-motion da yo'q. */
let introTimers = [];
function noIntro() {
  introTimers.forEach(clearTimeout); introTimers = [];
  document.querySelectorAll(".grid").forEach((g) => g.classList.remove("intro"));
}
function intro() {
  // 3D sahna bor joyda kirish harakati sahnaning o'zida (js/stage/hero.js). Raqam belgilari har doim birinchi chizishdan ko'rinadi.
  if (RM.matches || document.documentElement.classList.contains("try3d")) { noIntro(); return; }
  const START = 250, CELL = 320;
  const plan = [["#grid-my", DATA.sagaYearsMY * 12], ["#grid-uz", uzMonths()]];
  plan.forEach(([g, m]) => {
    const n = Math.ceil(Math.min(m || 0, 120)), step = n > 60 ? Math.max(6, (1600 - START - CELL) / n) : 28;
    $(g).style.setProperty("--step", step + "ms");
  });
  introTimers.push(setTimeout(() => document.querySelectorAll(".grid").forEach((g) => g.classList.remove("intro")), 2400));
}
/* Sarlavha: o'qish chizig'i va faol bo'lim. */
function headerInit() {
  const bar = $("#progress"), links = Array.from(document.querySelectorAll("#nav a")), nav = $("#nav");
  let ticking = false;
  const upd = () => { ticking = false; const h = document.documentElement, p = h.scrollTop / Math.max(1, h.scrollHeight - innerHeight); bar.style.transform = `scaleX(${Math.min(1, Math.max(0, p))})`; };
  addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(upd); } }, { passive: true });
  upd();
  /* Telefonda: pastga o'qiganda sarlavha yashirinadi, tepaga surilganda qaytadi. */
  const top = $(".top"), pay = $("#pay"), narrow = matchMedia("(max-width:980px)"); let lastY = scrollY;
  /* Sahifa tepasida sarlavha shaffof (ortida sahnaning osmoni), surilishi bilan yer oladi. */
  const ground = () => top.classList.toggle("solid", scrollY > 4);
  addEventListener("scroll", ground, { passive: true }); ground();
  addEventListener("scroll", () => { const y = scrollY, d = y - lastY; if (Math.abs(d) < 6) return;
    top.classList.toggle("hid", narrow.matches && (d > 0 || document.activeElement === pay) && y > 200 && !top.querySelector(":focus-visible")); lastY = y; }, { passive: true });      // raqam yozilayotganda sahna sahifani biroz suradi: sarlavha o'sha paytda qaytib chiqmaydi
  top.addEventListener("focusin", () => top.classList.remove("hid"));
  const ids = links.map((a) => a.getAttribute("href").slice(1));
  let last = null;
  const setActive = () => {
    const line = innerHeight * 0.3; let cur = null, best = -Infinity;
    ids.forEach((id) => { const s = document.getElementById(id), top = s ? s.getBoundingClientRect().top : Infinity; if (top <= line && top > best) { best = top; cur = id; } });
    links.forEach((a) => {
      const on = a.getAttribute("href") === "#" + cur;
      if (on) { if (a.getAttribute("aria-current") !== "true") { a.setAttribute("aria-current", "true");
        if (nav.scrollWidth > nav.clientWidth) nav.scrollTo({ left: a.offsetLeft - (nav.clientWidth - a.offsetWidth) / 2, behavior: RM.matches ? "auto" : "smooth" }); } }
      else a.removeAttribute("aria-current");
    });
    if (!cur && last && nav.scrollLeft > 0) nav.scrollTo({ left: 0, behavior: RM.matches ? "auto" : "smooth" });
    last = cur;
  };
  addEventListener("scroll", () => requestAnimationFrame(setActive), { passive: true }); setActive();
  const fade = () => nav.classList.toggle("more", nav.scrollLeft + nav.clientWidth < nav.scrollWidth - 4);
  nav.addEventListener("scroll", fade, { passive: true }); addEventListener("resize", fade); fade();
}
/* Kataklar qatori ko'payib yoki kamayganda ham yozilayotgan maydon ekranda joyida turadi. */
function typed() {
  const el = $("#pay"), y = el.getBoundingClientRect().top; calc();
  const d = el.getBoundingClientRect().top - y; if (d) window.scrollBy({ top: d, behavior: "instant" });
}
let timer;
$("#pay").value = String(DATA.gdpPcMonthlyUZS); fmtInput();
$("#pay").addEventListener("input", () => { noIntro(); fmtInput(); clearTimeout(timer); timer = setTimeout(typed, 150); });
$("#calc").addEventListener("submit", (e) => e.preventDefault());
document.addEventListener("pointerdown", () => { $("#tip").hidden = true; });
document.querySelectorAll(".lang button").forEach((b) => b.addEventListener("click", () => {
  lang = b.dataset.lang; try { localStorage.setItem("qn-lang", lang); } catch (e) {} noIntro(); holdPlace(render);
  if (window.QN_PAGE && window.QN_PAGE !== lang) { history.replaceState(null, "", `../${lang}/${location.search}${location.hash}`); window.QN_PAGE = lang; }      // manzil ham shu tilniki bo'ladi: nusxa olingan havola to'g'ri tilda ochiladi
}));
if (window.ResizeObserver) { let w = 0; new ResizeObserver(() => { const n = $("#chart-share").parentNode.clientWidth; if (Math.abs(n - w) > 8) { w = n; line(); } }).observe($("#chart-share").parentNode); }
render(); intro(); headerInit();
addEventListener("resize", () => requestAnimationFrame(fitPlates));
if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitPlates);
/* 3D sahnalar: sahifa to'liq yuklangach va faqat QN3D.mode "off" bo'lmasa (qaror index.html boshida qilinadi).
   Sahna yuklanmasa yoki ishlamasa, QN.fail sahifani oddiy ko'rinishga (rasmlar va kataklar) qaytaradi. */
(function stages() {
  const M = window.QN3D || { mode: "off" };
  if (M.mode === "off") return;
  /* pastdagi sahnaning fayli 20 soniyada ham kelmasa, jadval va rasm ochiladi: bo'lim bo'sh qolmaydi */
  const load = (name, el) => {
    let gone = false; const late = name === "hero" ? 0 : setTimeout(() => { gone = true; window.QN.fail(name, new Error("too slow")); }, 20000);
    import(`./js/stage/${name}.js`).then((m) => (gone ? null : m.mount({ el, QN: window.QN, mode: M.mode }))).then((s) => { clearTimeout(late); if (gone && s) s.destroy(); })
      .catch((e) => { clearTimeout(late); if (!gone) window.QN.fail(name, e); });
  };
  const idle = (fn) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 1500 }) : setTimeout(fn, 200));
  const start = () => {
    idle(() => load("hero", $("#stage-hero")));
    /* pastdagi sahnalar bir ekran qolganda yuklanadi */
    ["yard", "road"].forEach((name) => {
      const el = $("#stage-" + name);
      if (!el) return;
      if (!window.IntersectionObserver) { window.QN.fail(name, new Error("no IntersectionObserver")); return; }
      const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); load(name, el); } }, { rootMargin: "100% 0px" });
      io.observe(el);
    });
  };
  if (document.readyState === "complete") start(); else addEventListener("load", start, { once: true });
})();
