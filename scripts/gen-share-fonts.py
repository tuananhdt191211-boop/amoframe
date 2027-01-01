#!/usr/bin/env python3
"""
Phông cho ảnh xem trước khi gửi link (src/lib/share-card.tsx). Bộ vẽ ảnh chỉ đọc được TTF tĩnh, không dùng được phông của next/font.

    pip install fonttools && python3 scripts/gen-share-fonts.py

Tải bản TTF của đúng các phông trong FONT_LIST (src/templates/design.ts) và Imbue của site từ Google Fonts (giấy phép OFL),
bỏ ký tự không dùng, ghi src/assets/fonts/share/{khoá}.ttf và src/lib/share-fonts.ts (bề ngang chữ để tự chỉnh cỡ tên dài).
"""
import io, re, urllib.request
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools import subset

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "src/assets/fonts/share"
FONTS = ROOT / "src/templates/fonts.ts"

# khoá xuất trong fonts.ts -> tên Google Fonts
names = {k: v.replace("_", " ") for k, v in re.findall(r"export const (\w+) ?= ?([A-Z]\w+)\(", FONTS.read_text())}
names |= {"beVietnam": "Be Vietnam Pro", "playfair": "Playfair Display", "greatVibes": "Great Vibes"}
AXES = {"imbue": "wght@300"}
names["imbue"] = "Imbue"

VI = "àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ"
CHARS = "".join(map(chr, range(0x20, 0x17F))) + VI + VI.upper() + "–—‘’“”…•"
LOW = "nguyễnhoàngbảotrâmminhkhangthuhàđứcphươnglinh"
UP = "NHBTMKTHĐPLVAQ"

def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "curl/8"})).read()

OUT.mkdir(parents=True, exist_ok=True)
rows = []
for key, family in sorted(names.items()):
    css = get(f"https://fonts.googleapis.com/css2?family={family.replace(' ', '+')}{':' + AXES[key] if key in AXES else ''}").decode()
    font = TTFont(io.BytesIO(get(re.search(r"url\((\S+?\.ttf)\)", css).group(1))))
    opt = subset.Options(layout_features=["kern", "mark", "mkmk"], hinting=False, notdef_outline=True)
    s = subset.Subsetter(opt)
    s.populate(text=CHARS)
    s.subset(font)
    cmap = font.getBestCmap()
    missing = [c for c in VI + VI.upper() if ord(c) not in cmap]
    assert not missing, (key, missing)
    font.save(OUT / f"{key}.ttf")
    em = font["head"].unitsPerEm
    avg = lambda text: sum(font["hmtx"][cmap[ord(c)]][0] for c in text) / len(text) / em
    x = font["glyf"][cmap[ord("x")]]
    rows.append(f"  {key}: {{ low: {avg(LOW):.3f}, up: {avg(UP):.3f}, x: {(x.yMax - x.yMin) / em:.3f} }},")
    print(key, (OUT / f"{key}.ttf").stat().st_size)
(ROOT / "src/lib/share-fonts.ts").write_text(
    "/** Tạo bằng scripts/gen-share-fonts.py: bề ngang trung bình chữ thường, chữ hoa và chiều cao chữ x, so với cỡ chữ */\n"
    "export const SHARE_FONTS = {\n" + "\n".join(rows) + "\n} as const;\n\nexport type ShareFont = keyof typeof SHARE_FONTS;\n")
