"""
Ảnh nhỏ và bảng màu cho phần chọn màn mở (DesignEditor.tsx), làm từ public/mo-thiep/*/still.webp:
  - public/mo-thiep/<id>/thumb.webp: ô vuông quanh phong bì, 200px;
  - src/templates/photo-swatches.ts: [giấy, sáp, nền] của từng bộ, đo thẳng trên ảnh.
Chạy lại mỗi khi thêm hay đổi một bộ: python3 scripts/opening-swatches.py (cần pillow, numpy).
"""
import io
import subprocess
from pathlib import Path

import numpy as np
from PIL import Image

from object_sets import OBJECTS, SKIES

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "public/mo-thiep"
OUT = ROOT / "src/templates/photo-swatches.ts"

# Theo đầu tên bộ: ô giấy trống [x0, y0, x1, y1] và tâm con dấu [x, y], % ảnh; bán kính vòng đo sáp, % chiều rộng
SPOTS = {
    "thu-hong-": ((14, 59, 30, 65), (50.2, 58.6), (3.5, 5.5)),
    "bo-cau-": ((14, 58, 28, 65), (50, 53.7), (8, 10)),
    "thu-gap-": ((26, 40, 36, 45), (41.7, 48.5), (3, 5)),
    "phong-bi-hong-dat": ((20, 56, 32, 63), (50.5, 51.8), (2, 5)),
    "giay-": ((16, 45, 28, 57), (50, 48.7), (3.5, 5.5)),
    "cuon-": ((24, 49, 38, 52), (50, 50), (3, 5)),
}


# Đồ vật, khung cảnh: màu lấy thẳng từ bảng màu; ảnh nhỏ lấy ở giây này của phim (lúc đẹp nhất), không có = ảnh lúc đóng
MAIN = {f"{o}-{k}": (v[0], v[2], v[3]) for o, t in OBJECTS.items() for k, v in t.items()} | {k: (v[4], v[3], v[1]) for k, v in SKIES.items()}
SHOT = {"quat": 3.3, "hoa": 3.7, "gapba": 0.0, "dia": 3.0, "nhan": 3.0, "kinh": 1.2, "ve": 2.2, "phim": 0.7, "mat": 0.0}


def color(px):
    return "#%02x%02x%02x" % tuple(int(v) for v in np.median(px.reshape(-1, 3), axis=0))


def main():
    rows = []
    for d in sorted(SRC.iterdir()):
        if not (d / "still.webp").exists():
            continue
        if d.name in MAIN:
            main_, wax, back = MAIN[d.name]
            kind = d.name.split("-")[0]
            im = Image.open(d / "still.webp").convert("RGB")
            if SHOT.get(kind) and (d / "open.mp4").exists():
                raw = subprocess.run(["ffmpeg", "-loglevel", "error", "-ss", str(SHOT[kind]), "-i", str(d / "open.mp4"), "-frames:v", "1", "-f", "image2pipe", "-c:v", "png", "-"], capture_output=True).stdout
                im = Image.open(io.BytesIO(raw)).convert("RGB") if raw else im
            w, h = im.size
            if back == "#ffffff":  # mặt bàn cố định màu: đo trên ảnh
                back = color(np.asarray(im)[int(h * 0.2) : int(h * 0.27)])
            rows.append((d.name, main_, wax, back))
            im.crop((int(0.05 * w), int(h / 2 - 0.45 * w), int(0.95 * w), int(h / 2 + 0.45 * w))).resize((200, 200), Image.LANCZOS).save(d / "thumb.webp", quality=78, method=6)
            continue
        paper, (sx, sy), (r0, r1) = next(v for k, v in SPOTS.items() if d.name.startswith(k))
        im = Image.open(d / "still.webp").convert("RGB")
        w, h = im.size
        a = np.asarray(im)
        x0, y0, x1, y1 = (int(v * s / 100) for v, s in zip(paper, (w, h, w, h)))
        yy, xx = np.ogrid[:h, :w]
        r = np.hypot(xx - sx * w / 100, yy - sy * h / 100) / w * 100
        rows.append((d.name, color(a[y0:y1, x0:x1]), color(a[(r > r0) & (r < r1)]), color(a[int(h * 0.2) : int(h * 0.27)])))
        side = 0.86 * w
        top = 0.5 * h - side / 2
        im.crop((int(0.07 * w), int(top), int(0.93 * w), int(top + side))).resize((200, 200), Image.LANCZOS).save(d / "thumb.webp", quality=78, method=6)
    body = "".join(f'  "{i}": ["{p}", "{s}", "{c}"],\n' for i, p, s, c in rows)
    OUT.write_text(
        "/** Màu [giấy, sáp, nền] đo trên ảnh của từng bộ màn mở. Sinh bằng scripts/opening-swatches.py, không sửa tay. */\n"
        f"export const PHOTO_SWATCHES = {{\n{body}}} as const;\n",
        encoding="utf-8",
    )


main()
