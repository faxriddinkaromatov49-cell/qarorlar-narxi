#!/usr/bin/env python3
"""10 qaror kartalari uchun rasmlarni tayyorlaydi.

Ishlatish:  python3 tools/add_card_images.py PAPKA
PAPKA ichida 10 ta PNG: 1.png..10.png (tartib DATA.delay dagidek) yoki {id}.png (P1.png, H6.png ...).
Har rasm markazdan 3:2 ga kesiladi va img/qarorlar/{id}-480|960.webp va .jpg bo'lib saqlanadi
(sifat 72, metadata yo'q). Oxirida app.js dagi DC_IMG uchun qator chiqadi.
"""
import sys
from pathlib import Path
from PIL import Image

IDS = ["P1", "P2", "P4", "P5", "P6", "P8", "P10", "H1", "H2", "H6"]   # DATA.delay tartibi
WIDTHS = (480, 960)
OUT = Path(__file__).resolve().parent.parent / "img" / "qarorlar"


def crop32(im):
    w, h = im.size
    if w * 2 > h * 3:   # juda keng: yonlaridan kesiladi
        nw = h * 3 // 2
        return im.crop(((w - nw) // 2, 0, (w - nw) // 2 + nw, h))
    nh = w * 2 // 3
    return im.crop((0, (h - nh) // 2, w, (h - nh) // 2 + nh))


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    src = Path(sys.argv[1])
    OUT.mkdir(parents=True, exist_ok=True)
    done = []
    for i, cid in enumerate(IDS, 1):
        f = next((p for p in (src / f"{cid}.png", src / f"{i}.png") if p.exists()), None)
        if not f:
            print(f"yo'q: {cid}.png yoki {i}.png")
            continue
        im = crop32(Image.open(f).convert("RGB"))
        for w in WIDTHS:
            r = im.resize((w, w * 2 // 3), Image.LANCZOS)
            r.save(OUT / f"{cid}-{w}.webp", "WEBP", quality=72, method=6)
            r.save(OUT / f"{cid}-{w}.jpg", "JPEG", quality=72, optimize=True, progressive=True)
        done.append(cid)
        print(f"{f.name} -> {cid}")
    print("\napp.js:  const DC_IMG = new Set([" + ", ".join(f'"{c}"' for c in done) + "]);")


if __name__ == "__main__":
    main()
