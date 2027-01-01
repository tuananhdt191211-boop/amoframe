"""
Đo các bộ đồ vật / khung cảnh (object_sets.py) và ghi src/templates/photo-objects.ts:
  - OBJECT_COLORS: màu nền, màu mực, màu nhấn, nền sáng hay tối của từng bộ (đo trên still.webp);
  - OBJECT_CARDS / OBJECT_TRACKS: ô giấy và phần giấy lộ ra theo từng khung hình (đo trên mặt nạ "card" của phim gốc).
Cách chạy, sau tint-envelope.py --write và render-clouds.py --write:
    bv/bin/python scripts/opening-objects.py --masters /tmp/mo
Rồi chạy scripts/opening-swatches.py. Kiểu nào chưa có phim gốc trong --masters thì giữ đường đi đã ghi lần trước (opening-tracks.json).
"""
import argparse
import colorsys
import glob
import json
import os
from pathlib import Path

import numpy as np
from PIL import Image

from object_sets import OBJECTS, SKIES

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "public/mo-thiep"
OUT = ROOT / "src/templates/photo-objects.ts"
# Cách giấy lộ ra: x = mở ngang, bottom = vật che lùi lên trên (giấy lộ từ dưới), top = vật che lùi xuống, box = nằm yên
REVEAL = {"gapba": "y", "tim": "x", "sach": "x", "gap": "bottom", "canh": "x", "ve": "move", "anh": "top", "pola": "still", "qua": "bottom", "trap": "top", "lua": "bottom", "mat": "bottom"}


def mask(path):
    import OpenEXR

    ch = {k: v for part in OpenEXR.File(path).parts for k, v in part.channels.items()}
    return ch["ViewLayer.maskB"].pixels[..., 0] > 0.55


def runs(line):
    """Đoạn liền dài nhất đang lộ giấy"""
    e = np.flatnonzero(np.diff(np.concatenate([[0], line.astype(int), [0]])))
    a = [(e[i], e[i + 1]) for i in range(0, len(e), 2) if e[i + 1] - e[i] > 6]
    return a


def track(masters, kind):
    d = os.path.join(masters, kind)
    full = mask(os.path.join(d, "base.exr"))
    H, W = full.shape
    rows = json.load(open(f"{d}/rows.json")) if os.path.exists(f"{d}/rows.json") else {}
    F = []
    for f in sorted(glob.glob(f"{d}/f*.exr")):
        m = mask(f)
        y = rows.get(os.path.basename(f)[:-4], 0)
        full = full.copy()
        full[y : y + len(m)] = m
        F.append(full)
    how = REVEAL[kind]
    last = F[-1]
    if kind in ("anh", "pola"):  # ô ảnh = lỗ giữa viền trắng của tấm trên cùng
        yy, xx = np.nonzero(last)
        cy, cx = H // 2 if kind == "anh" else int(H * 0.47), W // 2
        l = cx - np.argmax(last[cy, cx::-1])
        r = cx + np.argmax(last[cy, cx:])
        t = cy - np.argmax(last[cy::-1, cx])
        b = cy + np.argmax(last[cy:, cx])
    else:
        col = max(runs(last[:, W // 2]), key=lambda q: q[1] - q[0])
        t, b = col
        l, r = max(runs(last[(t + b) // 2]), key=lambda q: q[1] - q[0])
    P = lambda v, n: round(float(v) / n * 100, 2)
    card = dict(x=P((l + r) / 2, W), y=P(t, H), w=P(r - l, W), h=P(b - t, H))
    top, bottom, xs = [], [], []
    mid, my = W // 2, (t + b) // 2
    for f in F:
        if kind == "anh":  # viền trái của tấm trên cùng lộ dần khi bao giấy trượt xuống
            c = f[t:b, max(l - 6, 0) : l - 2].mean(1) > 0.5
            q = runs(c)
            top.append(t), bottom.append(t + q[0][1] if q and q[0][0] < 12 else t)
        elif how == "still":
            top.append(t), bottom.append(b)
        elif how == "x":
            q = [a for a in runs(f[my, l:r])]
            a = max(q, key=lambda v: v[1] - v[0]) if q else ((r - l) // 2, (r - l) // 2)
            if kind == "sach" and not q:
                a = (r - l, r - l)
            xs.append((l + a[0], l + a[1]))
        else:
            c = f[:, mid - 40 : mid + 40].mean(1) > 0.6
            q = runs(c) if how == "move" else runs(c[t:b])
            if how != "move":
                q = [(a + t, z + t) for a, z in q]
            if not q:
                e = {"bottom": b, "top": t}.get(how, (t + b) // 2)
                top.append(e), bottom.append(e)
                continue
            a, z = {"bottom": q[-1], "top": q[0]}.get(how, max(q, key=lambda v: v[1] - v[0]))
            if how == "bottom" and b - z > 25 or how == "top" and a - t > 25:
                a = z = b if how == "bottom" else t
            top.append(a), bottom.append(z)
    n = len(F)
    res = dict(card=card, fps=24)
    if xs:
        done = next((i for i in range(n) if all(q[0] <= l + 4 and q[1] >= r - 4 for q in xs[i:])), n)
        res |= dict(x=[[P(a, W), P(z, W)] for a, z in xs[: done + 1]], out=done)
    else:
        if how == "move":  # vé: cả tờ trượt lên, mép dưới bị bao da che
            pos = [[P(a + (b - t) / 2, H), 100, 100] for a in top]
            res["pos"] = pos
            res |= dict(top=[[0]] * 1, bottom=[[P(v, H)] for v in bottom], out=9999)
            return res
        done = next((i for i in range(n) if all(top[k] <= t + 4 and bottom[k] >= b - 4 for k in range(i, n))), n)
        res |= dict(top=[[P(v, H)] for v in top[: done + 1]], bottom=[[P(v, H)] for v in bottom[: done + 1]], out=done)
    return res


def lum(c):
    return float(np.dot((np.asarray(c, float) / 255) ** 2.2, (0.2126, 0.7152, 0.0722)))


def hexc(c):
    return "#%02x%02x%02x" % tuple(int(round(float(v))) for v in c)


def tones(name, main):
    a = np.asarray(Image.open(SRC / name / "still.webp").convert("RGB").resize((216, 384)))
    band = np.concatenate([a[30:105].reshape(-1, 3), a[300:365].reshape(-1, 3)])
    back = np.percentile(band, 25, axis=0) if name.startswith("den-") else np.median(band, axis=0)  # đèn trời: lấy màu trời
    light = lum(back) > 0.20
    h, l, s = colorsys.rgb_to_hls(*(int(main[i : i + 2], 16) / 255 for i in (1, 3, 5)))
    if s < 0.08 or main == "#ffffff":
        h, _, s = colorsys.rgb_to_hls(*(back / 255))
    rgb = lambda L, S: hexc([v * 255 for v in colorsys.hls_to_rgb(h, L, S)])
    mid = lum(back) < 0.45  # nền lưng chừng: mực phải thật đậm
    ink = rgb(0.08 if mid else 0.13, min(0.35, s)) if light else "#fbf3e6"
    accent = rgb(0.17 if mid else 0.27, min(0.55, max(s, 0.25))) if light else "#ecd3a8"
    return [hexc(back), ink, accent, "light" if light else "dark"]


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--masters", default="/tmp/mo")
    ap.add_argument("--kinds", default="", help="kiểu vừa quay xong cần đo lại, cách nhau dấu phẩy; trống = mọi kiểu có phim gốc")
    A = ap.parse_args()
    keep = Path(__file__).resolve().parent / "opening-tracks.json"
    T = json.loads(keep.read_text()) if keep.exists() else {}
    for k in A.kinds.split(",") if A.kinds else REVEAL:
        if os.path.exists(f"{A.masters}/{k}/base.exr") and k in REVEAL:
            T[k] = track(A.masters, k)
            print(k, T[k]["card"], "out", T[k]["out"])
    # Ống kính: vòng khẩu độ tròn dần, tính thẳng từ chuyển động trong render-objects.py (kinh)
    ks = [min(1, max(0, (i / 24 - 0.15) / 2.05)) for i in range(68)]
    T["kinh"] = dict(card=dict(x=50, y=39.4, w=38, h=21.4), fps=24, r=[round((0.35 + 3.75 * k**3 * (k * (k * 6 - 15) + 10)) * 4.55, 2) for k in ks], out=9999)
    keep.write_text(json.dumps(T, separators=(",", ":")))
    main = {f"{o}-{k}": v[0] for o, t in OBJECTS.items() for k, v in t.items()} | {k: v[1] for k, v in SKIES.items()}
    ids = [i for i in main if (SRC / i / "still.webp").exists()]
    js = lambda v: json.dumps(v, separators=(", ", ": "))
    out = ['/** Sinh bằng scripts/opening-objects.py, không sửa tay. */\nimport type { CardTrack } from "./photo-openings";\n']
    out.append("/** Màu nền, mực, nhấn, nền sáng / tối của từng bộ */\nexport const OBJECT_COLORS = {")
    out += [f"  {js(i)}: {js(tones(i, main[i]))}," for i in ids]
    out.append("} as const;\n\n/** Ô giấy (% khung hình) để in tên hoặc đặt ảnh */\nexport const OBJECT_CARDS = {")
    out += [f"  {k}: {{ x: {t['card']['x']}, y: {t['card']['y']}, w: {t['card']['w']}, h: {t['card']['h']} }}," for k, t in T.items()]
    out.append("};\n\nexport const OBJECT_TRACKS: Record<string, CardTrack> = {")
    for k, t in T.items():
        q = dict(fps=t["fps"], cols=[0, 100][:2], top=[r * 2 for r in t.get("top", [[0]])], bottom=[r * 2 for r in t.get("bottom", [[100]])], out=t["out"])
        if "x" in t:
            q["x"] = t["x"]
        if "r" in t:
            q["r"] = t["r"]
        if "pos" in t:
            q["card"] = t["pos"]
        out.append(f"  {k}: {{ " + ", ".join(f"{a}: {js(b)}" for a, b in q.items()) + " },")
    out.append("};\n")
    OUT.write_text("\n".join(out), encoding="utf-8")
    print(len(ids), "bộ")
