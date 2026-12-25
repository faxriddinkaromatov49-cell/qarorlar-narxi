// Mavzu sahifalari: har biri bitta savolga javob beradi va qidiruvdan kirish yo'li bo'ladi. HTML ni tools/build_pages.js yasaydi.
// Qoida: fakt va raqam faqat app.js dagi tasdiqlangan matn (T) va DATA dan olinadi; bu yerda faqat savol, sarlavha va bog'lovchi gap yoziladi.
const P = (s) => `<p>${s}</p>`;
const sentences = (s, n) => s.split(/(?<=\.) /).slice(0, n).join(" ");
module.exports = ({ DATA, T, months: [uz, my] }) => [
  {
    slug: { uz: "nega-mashina-qimmat", en: "why-are-cars-expensive-in-uzbekistan" },
    sources: ["price", "policy", "share"],
    make(l) {
      const t = T[l], u = l === "uz";
      return {
        title: u ? "Nega O'zbekistonda mashina qimmat? Cobalt va Malayziya | Qarorlar narxi" : "Why are cars so expensive in Uzbekistan? | Qarorlar narxi",
        desc: u ? `Yangi Cobalt ${uz} oylik daromadga teng, Malayziyada Proton Saga ${my} oylik (jon boshiga YaIM, 2024). Boj, bitta ishlab chiqaruvchi va daromad farqi: sabablar manbasi bilan.`
          : `A new Chevrolet Cobalt is ${uz} months of income in Uzbekistan; a Proton Saga is ${my} in Malaysia (GDP per person, 2024). Import duties, one dominant maker and lower incomes, with sources.`,
        h1: u ? "Nega O'zbekistonda mashina qimmat?" : "Why are cars so expensive in Uzbekistan?",
        lead: u ? `Yangi Chevrolet Cobalt O'zbekistonda ${uz} oylik daromadga teng. Malayziyada shunga o'xshash Proton Saga ${my} oylik. Farqning asosiy qismi daromaddan, qolgani mashina narxining o'zidan.`
          : `A new Chevrolet Cobalt costs ${uz} months of income in Uzbekistan. In Malaysia a similar car, the Proton Saga, costs ${my}. Most of the gap is income; the rest is the price of the car itself.`,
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
  }
];
