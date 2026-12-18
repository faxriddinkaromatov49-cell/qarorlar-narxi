# Skriptlar: saytdagi raqamlarni chiqaradigan va tekshiradigan kod

Hammasi repo papkasidan ishga tushiriladi. Oxirgi natijalar: `tools/test_natija_2026-12-17.txt`.

| Skript | Nima qiladi | Kirish | Ishga tushirish |
|---|---|---|---|
| `kod/hisob.py` | 1-ish (mashina narxi): har yil uchun narx yillik daromadning necha yiliga tengligi (B), O'zbekiston va Malayziya nisbati (RB, median), Qozog'iston bilan solishtirish (A1). Saytdagi besh yillik blok raqamlari shundan. | `data/narxlar_1ish.csv`, `data/wdi_2026-12-17.csv` (Jahon banki, 2026-12-16 versiyasi); sezgirlik uchun `data/sezgirlik_1ish.csv` va `data/wdi_2026-11-11.csv` (Jahon bankining oldingi versiyasi) | `python3 -I kod/hisob.py` |
| `kod/test_hisob.py` | `hisob.py` ni ishga tushirib, saytda e'lon qilingan qiymatlar (RB yillari, median 6,59, B 2024 = 3,04, A1 2025 = 0,84 va boshqalar) bilan solishtiradi. 29 tekshiruv. | yuqoridagidek | `python3 -I kod/test_hisob.py` |
| `tools/check_delay.js` | 2-ish (10 qaror): saytdagi `DATA.delay` dagi zarar yili va bekor yilini kod jadvali bilan solishtiradi. | `data/qarorlar.csv`, `app.js` | `node tools/check_delay.js data/qarorlar.csv P8,P4,H1,H2,P2,H6,P1,P5,P6,P10` |
| `tools/check_facts.js` | Fakt qo'riqchisi: `app.js` dagi `DATA` va har matn kalitini (uz, en) boshqa git versiya bilan solishtiradi va har o'zgargan qiymatni chiqaradi. Har nashrdan oldin ishlatiladi: faqat rejalashtirilgan kalitlar o'zgarishi kerak. | `app.js`, git | `node tools/check_facts.js origin/main` |
| `tools/add_card_images.py` | 10 qaror kartalari uchun rasmlarni o'lchamlarga keltiradi (raqam chiqarmaydi). | rasm papkasi | `python3 tools/add_card_images.py PAPKA` |
| `tools/build_three.sh` | 3D mashina uchun three.js qismini yig'adi (raqam chiqarmaydi). | npm paketlari | faylning boshidagi izohga qarang |
| `tools/cobalt3d/` | Yo'l rasmidagi 3D Cobalt modelini yasaydi (raqam chiqarmaydi). | | `tools/cobalt3d/README.md` |

Eslatmalar:
- `data/narxlar_1ish.csv` loyihaning ichki narx faylidan faqat ichki izohlar ustuni olib tashlangan nusxa; narxlar bir xil. Shuning uchun `hisob.py` bu ochiq fayl bilan ham bir xil natija beradi (test 29/29).
- Sezgirlik (qo'shimcha tekshiruv) raqamlari ham `hisob.py` dan chiqadi: 2018 yilgi Spark bilan RB 7,185 (saytda 7,2); boshqa mashinalar bilan RB 3,684-4,565 (saytda 3,7-4,6; `data/sezgirlik_1ish.csv`, `include` = n qatorlar hisobga olinmaydi); Jahon bankining 2026-11-11 versiyasi bilan RB median 7,574 (saytda 7,57; `data/wdi_2026-11-11.csv`).
- `data/sezgirlik_1ish.csv` loyihaning ichki sezgirlik faylidan faqat ichki izohlar ustuni olib tashlangan nusxa.
- Saytdagi 2,94-3,16 yil qayta hisoblanmaydi: bu yuborilgan mashina maqolasida berilgan qiymat (maqola anonim tekshiruvda, shuning uchun nomi aytilmaydi).
- Litsenziya: `LICENSE.md` (CC BY 4.0). Jahon banki ma'lumotlari ham CC BY 4.0.
