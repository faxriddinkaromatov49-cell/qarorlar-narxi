"""hisob.py uchun test: skriptni yakuniy kirishlar bilan ishga tushiradi va saytda e'lon qilingan qiymatlarni tekshiradi.
Ishga tushirish: python3 -I kod/test_hisob.py  (repo papkasidan)"""
import subprocess, sys, os, re, csv
D = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
out = subprocess.run([sys.executable, '-I', os.path.join(D, 'kod', 'hisob.py')], capture_output=True, text=True, check=True).stdout
def block(name):
    m = re.search(r'== ' + re.escape(name) + r'.*?==\n(.*?)(?=\n==|\Z)', out, re.S); assert m, name
    return {int(y): float(v) for y, v in re.findall(r'  (\d{4}): ([\d.]+)', m.group(1))}, m.group(1)
ok = 0; fail = 0
def check(label, got, want, tol=0.005):
    global ok, fail
    good = abs(got - want) <= tol
    print(f"{'PASS' if good else 'FAIL'}  {label}: skript {got:.4f}, kutilgan {want}")
    ok += good; fail += not good
rb, rbtxt = block('RB:')
for y, v in {2020: 5.46, 2022: 6.59, 2023: 7.30, 2024: 7.50, 2025: 6.59}.items(): check(f'RB {y}', rb[y], v)
check('RB yillar soni', len(rb), 5, 0)
check('RB median', float(re.search(r'median ([\d.]+)', rbtxt).group(1)), 6.59)
check('H2 tasdiqlandi', 1.0 if 'H2: tasdiqlandi' in rbtxt else 0.0, 1, 0)
bu, _ = block('B(UZ)')
check('B(UZ) min', min(bu.values()), 2.58); check('B(UZ) max', max(bu.values()), 3.09); check('B(UZ) 2024', bu[2024], 3.04)
a1, _ = block('A1 (')
check('A1 2025', a1[2025], 0.84)
# Narx/daromad bo'linishi (saytdagi jadval) va qo'lda hisoblangan bitta qator: 2023
w = {(r['country'], r['indicator'], int(r['year'])): float(r['value']) for r in csv.DictReader(open(os.path.join(D, 'data', 'wdi_2026-12-17.csv')))}
split = {2020: (73262000, 23367, 1.31, 4.17), 2022: (104095000, 24090, 1.72, 3.83), 2023: (124295000, 22000, 2.20, 3.32), 2024: (146500000, 22000, 2.41, 3.11), 2025: (147916000, 22000, 2.29, 2.88)}
for y, (pu, pm, pg, ig) in split.items():
    fu, fm = w['UZB', 'PA.NUS.FCRF', y], w['MYS', 'PA.NUS.FCRF', y]
    price_gap = (pu / fu) / (pm / fm); inc_gap = (w['MYS', 'NY.GDP.PCAP.CN', y] / fm) / (w['UZB', 'NY.GDP.PCAP.CN', y] / fu)
    check(f'narx farqi {y}', price_gap, pg); check(f'daromad farqi {y}', inc_gap, ig)
    check(f'narx x daromad = RB {y}', price_gap * inc_gap, rb[y], 0.001)
# Qo'lda: 2023 Cobalt 124 295 000 / 40 221 119,49 = 3,0903; Axia 22 000 / 51 964,63 = 0,42337; RB = 7,2994
check('qo\'lda B(UZ) 2023', bu[2023], 124295000 / 40221119.4916503, 0.0005)
check('qo\'lda RB 2023', rb[2023], 7.2994, 0.0005)
# Sezgirlik raqamlari (saytda 7,2; 3,7-4,6; 7,57)
check('2018 Spark RB', float(re.search(r'UZ 2018 Spark.*?RB ([\d.]+)', out, re.S).group(1)), 7.185, 0.001)
sb, _ = block('RB sezgirlik (b)'); sc, _ = block('RB sezgirlik (c)')
check('sezgirlik min', min(list(sb.values()) + list(sc.values())), 3.684, 0.001)
check('sezgirlik max', max(list(sb.values()) + list(sc.values())), 4.565, 0.001)
_, oldtxt = block('RB eski WDI')
check('eski WDI median', float(re.search(r'median ([\d.]+)', oldtxt).group(1)), 7.574, 0.001)
print(f"\nJami: {ok} PASS, {fail} FAIL")
sys.exit(1 if fail else 0)
