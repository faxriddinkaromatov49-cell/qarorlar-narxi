// Mavzu sahifalari: har biri bitta savolga javob beradi va qidiruvdan kirish yo'li bo'ladi. HTML ni tools/build_pages.js yasaydi.
// Qoida: fakt va raqam faqat app.js dagi tasdiqlangan matn (T) va DATA dan olinadi; bu yerda faqat savol, sarlavha va bog'lovchi gap yoziladi.
// Ruscha matn app.js da yo'q: u shu yerda, tasdiqlangan o'zbekcha matnning tarjimasi sifatida yoziladi (raqamlar DATA dan yoki aynan o'sha matndan).
const { decisionPages } = require("./topic_decisions.js");
const RU = { og_line: "Сколько месяцев дохода стоит новая машина?", og_unit: "мес.", uzn: "Узбекистан", myn: "Малайзия" };
const P = (s) => `<p>${s}</p>`;
const sentences = (s, n) => s.split(/(?<=\.) /).slice(0, n).join(" ");
const at30 = (rows) => Math.round(rows.find((r) => r[0] === 30)[1]);
const pages = ({ DATA, T, months: [uz, my] }) => [
  {
    slug: { uz: "nega-mashina-qimmat", en: "why-are-cars-expensive-in-uzbekistan" },
    sources: ["price", "policy", "share"], home: true, pic: "navbat",
    make(l) {
      const t = T[l], u = l === "uz";
      return {
        title: u ? "Nega O'zbekistonda mashina qimmat? Cobalt va Malayziya | Qarorlar narxi" : "Why are cars so expensive in Uzbekistan? | Qarorlar narxi",
        desc: u ? `Yangi Cobalt ${uz} oylik daromadga teng, Malayziyada Proton Saga ${my} oylik (jon boshiga YaIM, 2024). Daromad farqi, boj va bitta yirik ishlab chiqaruvchi haqida raqamlar, manbasi bilan.`
          : `A new Chevrolet Cobalt is ${uz} months of income in Uzbekistan; a Proton Saga is ${my} in Malaysia (GDP per person, 2024). Import duties, one dominant maker and lower incomes, with sources.`,
        h1: u ? "Nega O'zbekistonda mashina qimmat?" : "Why are cars so expensive in Uzbekistan?",
        lead: u ? `Jon boshiga YaIM bo'yicha (2024) yangi Chevrolet Cobalt O'zbekistonda ${uz} oylik daromadga teng. Malayziyada shunga o'xshash Proton Saga ${my} oylik. Farqning asosiy qismi daromaddan, qolgani mashina narxining o'zidan.`
          : `Measured by GDP per person (2024), a new Chevrolet Cobalt costs ${uz} months of income in Uzbekistan. In Malaysia a similar car, the Proton Saga, costs ${my}. Most of the gap is income; the rest is the price of the car itself.`,
        squares: [[t.uzn, "Chevrolet Cobalt", uz, "uz"], [t.myn, "Proton Saga", my, "my"]],
        note: t.grid_key + " " + t.gl.yaim,
        body: [
          [u ? "Malayziya bilan farq nimadan" : "Where the gap with Malaysia comes from", P(`<b>${t.why1_b}</b> ${t.why1_p}`) + P(`<b>${t.why2_b}</b> ${t.why2_p}`)],
          [u ? "Chet eldan kelgan mashinaga boj qancha" : "How high is the import duty on cars", P(t.boj_p)],
          [u ? "Nega ko'pchilik Chevrolet haydaydi" : "Why most people drive a Chevrolet", P(sentences(t.hero_lede, 2)) + P((u ? "Endi ikki davlatni zavodlar bir xil yoshda bo'lgan paytda solishtiramiz (yosh: birinchi mashina chiqqanidan beri o'tgan yillar). " : "Now compare the two countries when their plants were the same age, counted in years since the first car was built. ") + t.f2_p.slice(t.f2_p.indexOf(u ? "30 yoshida" : "At age 30")))],
          [u ? "Hozir nima o'zgaryapti" : "What is changing now", P(t.f3_p)]
        ],
        not: [t.not_h, t.not_p],
        cta: u ? ["O'z daromadingiz bilan hisoblang", "Oylik daromadingizni yozing: Cobalt necha oyga tengligi chiqadi. Yozganingiz hech qayerga yuborilmaydi."] : ["Try it with your own income", "Type in your monthly income and see how many months a Cobalt takes. What you type is not sent anywhere."]
      };
    }
  },
  {
    slug: { uz: "nega-hamma-chevrolet-haydaydi", ru: "pochemu-vse-ezdyat-na-chevrolet", en: "why-are-all-cars-in-uzbekistan-chevrolet" },
    sources: ["policy", "share"], extraSources: DATA.news.slice(0, 1), home: true, pic: "navbat",
    make(l) {
      const t = T[l], uzS = at30(DATA.share.uz), myS = at30(DATA.share.my);
      if (l === "ru") return {
        title: "Почему в Узбекистане все ездят на Шевроле? Пошлины и один завод | Qarorlar narxi",
        desc: `Импортную машину удорожают пошлины и сборы, местную нет. Через 30 лет после запуска завода UzAuto держит около ${uzS}% рынка. Причины, цифры и источники.`,
        h1: "Почему в Узбекистане все ездят на Шевроле?",
        lead: "Машины из-за рубежа в Узбекистане облагают высокой таможенной пошлиной. Под этой защитой уже 30 лет основную часть рынка занимает один производитель. Сейчас доля Chevrolet снижается, но в январе–октябре 2026 года она всё ещё составляла 74% продаж новых машин.",
        bars: [["UzAuto, Узбекистан", uzS, "uz", "≈"], ["Proton, Малайзия", myS, "my", ""]],
        note: "Доля главного производителя на рынке своей страны в год, когда его заводу исполнилось 30 лет (для Узбекистана это первые три месяца 2026 года, значение приблизительное). 74% выше взяты из другого подсчёта, напрямую сравнивать их нельзя.",
        body: [
          ["Импортная машина дороже из-за пошлины", P("Пошлиной называют платёж, который государство берёт за товар из-за рубежа. В Узбекистане пошлина и другие платежи за импортную машину могут составлять 70% её стоимости и больше (отчёт консалтинговой компании KPMG, 2024). Местная машина их не платит, поэтому импортная не может конкурировать с ней по цене.")],
          ["Как появился один большой завод", P("Узбекистан построил завод вместе с Daewoo и выпустил первую машину в 1996 году. Малайзия пошла похожим путём вместе с Mitsubishi и выпустила первую машину в 1985 году. Обе страны защищали свои заводы пошлинами.") + P(`Когда заводу Proton в Малайзии было 30 лет, он занимал 15% рынка. Его долю в основном забрал второй местный завод, Perodua: вместе у них было 47%. В Узбекистане группа UzAuto на том же сроке занимает около ${uzS}%.`)],
          ["Что меняется сейчас", P("В январе–октябре 2026 года доля Chevrolet в продажах новых машин составила 74%, годом раньше она была около 82%. Доля китайских марок дошла до 18,4%. Этот подсчёт иначе учитывает импорт, поэтому его нельзя напрямую сравнивать с 64% выше.") + P("Две перемены произошли одновременно, и это исследование не проверяло, какая важнее. Первая: в 2022 году электромобили освободили от пошлины до 2030 года, и теперь их ввозят в большом количестве. Вторая: появились новые местные производители (ADM Jizzakh, BYD Uzbekistan).")],
          ["Сколько это стоит семье", P(`Новый Chevrolet Cobalt в Узбекистане стоит столько, сколько составляет доход за ${uz} месяцев, а похожий Proton Saga в Малайзии стоит доход за ${my} месяцев (ВВП на душу населения, 2024 год). Это не зарплата: ВВП на душу населения показывает стоимость всего, что страна произвела за год, в расчёте на одного жителя. Большая часть разницы объясняется тем, что Малайзия богаче.`)]
        ],
        not: ["Чего этот расчёт не показывает", "Это не точный расчёт того, во сколько пошлина обходится семье. Малайзия тоже защищает свои заводы, поэтому она не пример свободного рынка. Рабочие места и опыт, которые создали заводы, здесь не посчитаны. Цены 2024 года, суммы пересчитаны по официальному курсу."],
        cta: ["Посчитать со своим доходом", "Введите месячный доход и узнайте, сколько месячных доходов стоит Cobalt. Калькулятор на узбекском языке. То, что вы введёте, никуда не отправляется."]
      };
      const u = l === "uz", n = t.news[0];
      return {
        title: u ? "Nega O'zbekistonda hamma Chevrolet haydaydi? | Qarorlar narxi" : "Why are all cars in Uzbekistan Chevrolet? | Qarorlar narxi",
        desc: u ? `Chet el mashinasiga boj va boshqa to'lovlar qo'shiladi, mahalliysiga yo'q. Zavod ochilganidan 30 yil o'tib ham UzAuto bozorning taxminan ${uzS} foizini ushlab turibdi. Sabab, raqam va manbalar.`
          : `Imported cars pay duties and other charges; locally built ones do not. Thirty years on, UzAuto still holds about ${uzS}% of the market. The reasons, the numbers and the sources.`,
        h1: u ? "Nega O'zbekistonda hamma Chevrolet haydaydi?" : "Why are all cars in Uzbekistan Chevrolet?",
        lead: u ? "O'zbekistonda chet eldan kelgan mashinaga katta to'lov (boj) qo'shiladi. Shu himoya ostida 30 yil davomida bozorning asosiy qismi bitta ishlab chiqaruvchida bo'lib kelgan. Chevrolet ulushi endi tushyapti, lekin 2026 yil yanvar–oktabrda yangi mashina savdosining 74 foizi hali ham shu marka edi."
          : "Not all of them are, but most new ones: 74% of new cars sold in January to October 2026. Uzbekistan adds heavy taxes (import duties) to foreign cars, and under that protection one producer has held most of the market for thirty years.",
        bars: [[`UzAuto, ${t.uzn}`, uzS, "uz", "≈"], [`Proton, ${t.myn}`, myS, "my", ""]],
        note: u ? "Asosiy zavodning o'z mamlakati bozoridagi ulushi, zavod 30 yoshga to'lganda (O'zbekiston uchun bu 2026 yilning birinchi uch oyi, qiymat taxminiy). Yuqoridagi 74 foiz boshqa hisobdan, u bilan to'g'ridan-to'g'ri solishtirib bo'lmaydi." : "The main maker's share of its home market when the plant was 30 years old (for Uzbekistan this is the first quarter of 2026; the value is approximate). The 74% above comes from a different count and cannot be compared directly with this figure.",
        body: [
          [u ? "Chet el mashinasi boj tufayli qimmat" : "Import duty makes foreign cars expensive", P(t.boj_p)],
          [u ? "Bitta katta zavod qanday paydo bo'lgan" : "How one big carmaker came about", P(sentences(t.car_intro, 2)) + P(t.f2_p.slice(t.f2_p.indexOf(u ? "30 yoshida" : "At age 30")))],
          [u ? "Hozir nima o'zgaryapti" : "What is changing now", P(`<b>${n[0]}.</b> ${n[1]} ${n[2]}`) + P(sentences(t.f3_p, 3))],
          [u ? "Bu oilaga qanchaga tushadi" : "What it costs a family", P((u ? `Yangi Chevrolet Cobalt O'zbekistonda ${uz} oylik, Malayziyada shunga o'xshash Proton Saga ${my} oylik daromadga teng (jon boshiga YaIM, 2024). ` : `A new Chevrolet Cobalt equals ${uz} months of income in Uzbekistan; a similar Proton Saga equals ${my} in Malaysia (GDP per person, 2024). `) + t.why1_b + " " + t.why1_p)]
        ],
        not: [t.not_h, t.not_p],
        cta: u ? ["O'z daromadingiz bilan hisoblang", "Oylik daromadingizni yozing: Cobalt necha oyga tengligi chiqadi. Yozganingiz hech qayerga yuborilmaydi."] : ["Try it with your own income", "Type in your monthly income and see how many months a Cobalt takes. What you type is not sent anywhere."]
      };
    }
  },
  ...decisionPages({ DATA, T })
];
module.exports = { pages, RU };
