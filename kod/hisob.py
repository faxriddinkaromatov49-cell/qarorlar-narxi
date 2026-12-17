"""1-ish (mashina narxi) hisob skripti: oldindan ro'yxatga olingan qoidalar bo'yicha B, RB, A1 va sezgirlik.
Kirish: data/narxlar_1ish.csv (saytdagi narx fayli), data/wdi_2026-12-17.csv (Jahon banki WDI, 2026-12-16 versiyasi),
bahs/sezgirlik_malumot.csv (ixtiyoriy, repoda yo'q; bo'lmasa sezgirlik qismi o'tkazib yuboriladi).
Ishga tushirish: python3 -I kod/hisob.py  (repo papkasidan)
"""
import csv, statistics, sys, os
D = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'data')
def num(x):
    try: return float(x)
    except: return None
wdi = {}
for r in csv.DictReader(open(os.path.join(D, 'wdi_2026-12-17.csv'))):
    wdi[(r['country'], r['indicator'], int(r['year']))] = float(r['value'])
ISO = {'UZ': 'UZB', 'KZ': 'KAZ', 'Malaysia': 'MYS', 'MY': 'MYS'}
def gdp(c, y): return wdi.get((ISO[c], 'NY.GDP.PCAP.CN', y))
def fx(c, y): return wdi.get((ISO[c], 'PA.NUS.FCRF', y))
price = {}; stype = {}
for r in csv.DictReader(open(os.path.join(D, 'narxlar_1ish.csv'))):
    for m in r['measure'].split(','):
        price[(r['country'], m.strip(), int(r['year']))] = num(r['price'])
        stype[(r['country'], m.strip(), int(r['year']))] = r['source_type'].strip()
YEARS = range(2018, 2027)
def missing(name, vals):  # 72-35: ma'lumotsiz yillar ro'yxati
    print(f"  {name} ma'lumotsiz yillar: {', '.join(str(y) for y in YEARS if y not in vals) or 'yo\'q'}")
def summary(name, vals, hyp=None):
    ys = sorted(vals)
    print(f"\n== {name}: {len(ys)} yil ==")
    for y in ys: print(f"  {y}: {vals[y]:.3f}")
    if ys:
        v = list(vals.values())
        print(f"  median {statistics.median(v):.4f}, oraliq {min(v):.3f}-{max(v):.3f}")
    if hyp:
        n = len(ys); above = sum(1 for v in vals.values() if v > 1)
        if n < 3: verdict = 'tavsif (3 yildan kam)'
        elif above == n: verdict = 'tasdiqlandi'
        elif above > n / 2: verdict = 'qisman tasdiqlandi'
        else: verdict = 'tasdiqlanmadi'
        print(f"  {hyp}: {verdict} ({above}/{n} yil 1 dan katta)")
def B(c, p, y):
    g = gdp(c, y)
    return p / g if (p and g) else None
# B va RB
rb = {}; bu = {}; bm = {}
for y in range(2018, 2027):
    u = B('UZ', price.get(('UZ', 'B', y)), y); m = B('Malaysia', price.get(('Malaysia', 'B', y)), y)
    if u: bu[y] = u
    if m: bm[y] = m
    if u and m: rb[y] = u / m
summary('B(UZ), yil', bu); missing('B(UZ)', bu)
summary('B(MY), yil', bm); missing('B(MY)', bm)
summary('RB', rb, 'H2'); missing('RB', rb)
print('  (2026: WDI qiymati yo\'q)')
# A1
a1 = {}
for y in range(2018, 2027):
    pu, pk = price.get(('UZ', 'A1', y)), price.get(('KZ', 'A1', y))
    if pu and pk and fx('UZ', y) and fx('KZ', y):
        a1[y] = (pu / fx('UZ', y)) / (pk / fx('KZ', y))
summary('A1 (gipoteza yo\'q)', a1); missing('A1', a1)
# (d) A1 faqat rasmiy ro'yxat manbalari (source_type 1) bilan
a1d = {y: v for y, v in a1.items() if stype.get(('UZ', 'A1', y)) == '1' and stype.get(('KZ', 'A1', y)) == '1'}
summary('(d) A1 faqat rasmiy ro\'yxatlar (source_type 1)', a1d)
# Sezgirlik (b), (c)
sp = os.path.join(D, 'bahs', 'sezgirlik_malumot.csv')
if os.path.exists(sp):
    s = {}
    for r in csv.DictReader(open(sp)):
        if r.get('include', 'y') == 'n': continue
        c = {'UZ': 'UZ', 'Malaysia': 'Malaysia'}[r['country']]  # boshqa nom kelsa xato beradi
        s[(r['analysis'], c, int(r['year']))] = num(r['price'])
    for an, label in [('b', '(b) eng ko\'p sotilgan model'), ('c', '(c) Malayziya = Proton Saga')]:
        out = {}
        for y in range(2018, 2026):
            pu = s.get((an, 'UZ', y)) if an == 'b' else price.get(('UZ', 'B', y))
            pm = s.get((an, 'Malaysia', y))
            u, m = B('UZ', pu, y), B('Malaysia', pm, y)
            if u and m: out[y] = u / m
        summary('RB sezgirlik ' + label, out, 'H2'); missing('RB ' + an, out)
