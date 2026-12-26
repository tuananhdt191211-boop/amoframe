"""
Pha màu giấy / lót / sáp / khăn cho nhiều mẫu từ một lần dựng trung tính (render-envelope.py --master), đỡ phải dò tia lại
từng mẫu. Mỗi điểm ảnh: (màu dựng - bóng gương) x (màu mới / màu trung tính) + bóng gương, rồi mới qua tông màu AgX.

  bv/bin/pip install OpenEXR opencolorio
  bv/bin/python scripts/tint-envelope.py --masters /tmp/m --sheet /tmp/sheet.jpg        # xem nhanh mọi mẫu
  bv/bin/python scripts/tint-envelope.py --masters /tmp/m --write public/mo-thiep [giay-…]  # ghi still.webp + open.mp4
  bv/bin/python scripts/tint-envelope.py --masters /tmp/ms --write public/mo-thiep cuon-…   # cuộn thư (render-scroll.py)
  bv/bin/python scripts/tint-envelope.py --masters /tmp/mo --write public/mo-thiep quat-…  # đồ vật, khung cảnh (object_sets.py)

--masters có thư mục con leaves / window / soft (f0000.exr…, base.exr) và still-<cảnh>.exr. Bảng màu: PALETTES.
"""
import argparse, glob, json, os, subprocess
from concurrent.futures import ProcessPoolExecutor
import bpy, numpy as np, OpenEXR
import PyOpenColorIO as OCIO
from PIL import Image
from object_sets import OBJECTS

CARD = (0.96, 0.88, 0.74)
REST = 0.12  # độ sáng áng chừng của gỗ, kim loại, lá (chỉ dùng ở mép vật)
OLD = dict(env=0.36, liner=0.62, wax=0.12, card=0.80, cloth=0.62)  # khớp nhánh --master của render-envelope.py

# id mẫu: cảnh, giấy phong bì, giấy lót, sáp, khăn (màu mong muốn trên màn hình ở chỗ có nắng)
PALETTES = {
    "toi-gian": ("window", "#e9e6e0", "#3a3836", "#23211f", "#c9c5bf"),
    "thu-tay": ("window", "#cfa88f", "#efe3d2", "#8a3420", "#d9cbb8"),
    "xanh-reu": ("leaves", "#dfcfaa", "#4d6b52", "#a9853f", "#5f7a63"),
    "song-hy": ("soft", "#b3372f", "#efd9b4", "#c79a4a", "#dcc7ab"),
    "bien-xanh": ("window", "#8fbcc4", "#f0ece2", "#17606f", "#dad6cc"),
    "hoa-hong": ("leaves", "#e2b4bb", "#f5e9e4", "#a63c55", "#e0d2cc"),
    "keo-ngot": ("window", "#f0bccb", "#fbf0ea", "#cf5f83", "#e8dad4"),
    "buom-xuan": ("leaves", "#c0afd4", "#f1eaf0", "#5d4090", "#dcd4dc"),
    "seoul": ("window", "#ddd2c3", "#a88e72", "#80633f", "#d0c6b9"),
    "hong-dao": ("leaves", "#edb79e", "#f8ebdf", "#b9543a", "#e5d5c6"),
    "vuon-anh": ("leaves", "#ede6d4", "#8b9b6b", "#50632f", "#cfc9b6"),
    "duong-xi": ("leaves", "#8fa77f", "#f0ead8", "#2f5225", "#d3cebf"),
    "be-sua": ("leaves", "#d8c3a8", "#f3e9da", "#6b4a2b", "#e0d6c8"),
    "rung-thong": ("leaves", "#e6d3a6", "#38574a", "#b08a42", "#47604f"),
    "hong-mua-dong": ("window", "#b98d9b", "#f0e8e6", "#5a2c40", "#cdd2d9"),
    "versailles": ("leaves", "#efe5d6", "#c4a877", "#a67f3e", "#d6c9b8"),
    "thanh-diep": ("leaves", "#7f9c86", "#f0ecdf", "#28493a", "#d6d5ca"),
    "nau-moc": ("window", "#a98668", "#f0e4d1", "#4f2f1c", "#d8cab7"),
    "lam-pastel": ("window", "#a3b9d0", "#f3f0e9", "#2f5480", "#d8d9d9"),
    "song-hy-nhung": ("soft", "#8e2028", "#d9b878", "#c79a4a", "#c9ada0"),
    "ngoc-bich": ("leaves", "#5f978f", "#efe8d8", "#14463f", "#d2d3ca"),
    "tap-chi-xam": ("window", "#9ea5af", "#efece6", "#333b48", "#cfccc7"),
    "tem-thu-xanh": ("window", "#eef0f1", "#5d88b9", "#1f4d85", "#c6cdd4"),
    "ba-khung-ngoc": ("window", "#f1e7da", "#d3b495", "#a37a56", "#ddd1c4"),
    "ba-khung-do-ruou": ("window", "#f0e4d8", "#7d2a36", "#701624", "#cdbdb0"),
    "thu-in-lam-ngoc": ("leaves", "#a5cbc5", "#f5f0e4", "#1f6b66", "#dcdacf"),
    "mau-nuoc-champagne": ("leaves", "#e3cba2", "#f8efdf", "#a07733", "#ddd1bd"),
    "chuyen-bay-xanh-dem": ("window", "#e2d2ad", "#26355a", "#20305a", "#3d4a66"),
    "tem-lam-suong": ("window", "#b0bcdb", "#f2efe9", "#34488a", "#d6d6da"),
    "da-tiec-so-co-la": ("leaves", "#d9b98a", "#523726", "#4f2c1a", "#6a5140"),
    "so-tay-champagne": ("window", "#f2e7d3", "#c9a469", "#b18539", "#cbb999"),
    "neon-den-vang-kim": ("window", "#d8bd7e", "#2b2723", "#1d1a17", "#4a4642"),
    "thu-in-xam-khoi": ("window", "#c9c9c8", "#f2efe9", "#454b54", "#dcd9d4"),
    "bien-lam-ngoc": ("window", "#7fb5b0", "#f3ecdd", "#1c5e5a", "#dccfb9"),
    "thu-in-cam-dat": ("leaves", "#cf8a64", "#f6e8d8", "#8a3a18", "#dccab8"),
    "thuan-xam-khoi": ("leaves", "#efedea", "#8b9099", "#3d434c", "#c4c3c1"),
    "song-hy-hong-hy": ("soft", "#d65a68", "#f8dfcf", "#a5142c", "#ecd3cb"),
    "thu-in-o-liu": ("leaves", "#a9b184", "#f3edda", "#47551f", "#d9d3c0"),
    "bien-trang-la": ("leaves", "#f1f1ea", "#7c9672", "#35552b", "#ccd0c4"),
}

# Cuộn thư (render-scroll.py --master): cảnh, dải lụa, không dùng, sáp, khăn
SCROLLS = {
    "mau-don-ngoc": ("window", "#cbb291", "#ffffff", "#8a6a43", "#ddd2c3"),
    "sen-trang": ("leaves", "#7f9a80", "#ffffff", "#2f4a34", "#d5d6cb"),
    "xuan-sang": ("soft", "#b5382e", "#ffffff", "#8c1f18", "#dfcbb0"),
    "tra-my": ("leaves", "#b5475a", "#ffffff", "#6e1c2b", "#dccdbd"),
    "chieu-thu": ("soft", "#b98a3c", "#ffffff", "#7a2a14", "#d9c6a2"),
    "hoa-hue": ("leaves", "#a9b596", "#ffffff", "#54663f", "#d9d8cf"),
    "hoa-kho": ("leaves", "#b0805c", "#ffffff", "#6b4126", "#d2c2ac"),
    "dong-lua": ("leaves", "#c4a24c", "#ffffff", "#775716", "#ddd2b6"),
    "vom-bac-ha": ("leaves", "#8fc0ab", "#ffffff", "#25664b", "#d3d8d2"),
    "tap-chi-sen-hong": ("window", "#dc93b0", "#ffffff", "#96335f", "#ddd1cf"),
    "thu-in-hong-cam": ("window", "#e79a7f", "#ffffff", "#a8432a", "#e2d2c6"),
    "kinh-tim-ca": ("window", "#9d74a2", "#ffffff", "#552b5a", "#cfc8cd"),
    "co-dien-champagne": ("window", "#d2b98f", "#ffffff", "#94713c", "#d8cbb6"),
    "no-xam-khoi": ("window", "#8b919a", "#ffffff", "#33383f", "#cbc9c6"),
}
SETS = {f"giay-{k}": v for k, v in PALETTES.items()} | {f"cuon-{k}": v for k, v in SCROLLS.items()}
SETS |= {f"{o}-{k}": (o, *v) for o, t in OBJECTS.items() for k, v in t.items()}

cfg = OCIO.Config.CreateFromFile(os.path.join(bpy.utils.system_resource("DATAFILES"), "colormanagement", "config.ocio"))

dv = OCIO.DisplayViewTransform(src="Linear Rec.709", display="sRGB", view="AgX")
lv = OCIO.LegacyViewingPipeline()
lv.setDisplayViewTransform(dv)
lv.setLooksOverrideEnabled(True)
lv.setLooksOverride("AgX - High Contrast")
VIEW = lv.getProcessor(cfg).getDefaultCPUProcessor()
EXPO = 2**0.12


def show(lin):
    a = np.ascontiguousarray(np.maximum(lin, 0) * EXPO, dtype=np.float32)
    VIEW.applyRGB(a)
    return np.clip(a, 0, 1)


def load(path):
    ch = {k: v for part in OpenEXR.File(path).parts for k, v in part.channels.items()}
    g = lambda k: ch["ViewLayer." + k].pixels[..., :3].astype(np.float32)
    a, b = g("maskA"), g("maskB")
    gloss = (g("Glossy Direct") + g("Glossy Indirect")) * g("Glossy Color")
    comb = g("Combined")
    return comb, np.minimum(gloss, comb) * a[..., 2:3], a, b


def hexrgb(h):
    return np.array([int(h[i : i + 2], 16) / 255 for i in (1, 3, 5)], dtype=np.float32)


def solve(target, light, old, mute=0.22, hue=False):
    """Tìm màu vật liệu để chỗ có nắng hiện đúng màu `target` sau khi qua AgX. hue: màu quá sáng thì tối đều, không lệch sắc"""
    al = target**2.2
    for _ in range(60):
        d = show((al * light / old).reshape(1, 1, 3))[0, 0]
        al = al * (np.maximum(target, 0.01) / np.maximum(d, 0.01)) ** (0.6 if hue else 1.3)
        if hue:
            al = al * min(1, 0.97 / al.max())
        al = np.clip(al, 0.002, 0.97)
    # Giấy thật nhuộm không tươi bằng màu màn hình: rút bớt độ rực, nhất là ở vùng bóng đổ
    gray = float(al @ np.array([0.2126, 0.7152, 0.0722]))
    return al + (gray - al) * mute


_ref = {}


def materials(masters, name):
    scene, env, liner, wax, cloth = SETS[name]
    if scene not in _ref:
        # ref-<cảnh>.exr: cảnh đã mở. Mỗi vật liệu đo nắng ở ảnh thấy nó nhiều hơn (lúc đóng hay đã mở)
        shots = [load(p) for p in (os.path.join(masters, f"{k}-{scene}.exr") for k in ("still", "ref")) if os.path.exists(p)]

        def lit(which, ch, q):
            best = max(shots, key=lambda s: float((s[which][..., ch] > 0.99).mean()))
            m = best[which][..., ch] > 0.99
            return np.percentile((best[0] - best[1])[m], q, axis=0) if m.sum() > 50 else np.ones(3)

        _ref[scene] = (lit(2, 0, 60), lit(3, 1, 70), lit(2, 2, 70), lit(2, 1, 60))
    le, lc, lw, ll = _ref[scene]
    if name.startswith("cuon-"):  # dải lụa phần lớn nằm trong bóng: lấy nắng đo trên khăn
        return dict(
            env=solve(hexrgb(env), lc * OLD["env"] / OLD["cloth"], OLD["env"], 0.25, True),
            liner=np.ones(3),
            wax=solve(hexrgb(wax), lw, OLD["wax"], 0.1, True),
            cloth=solve(hexrgb(cloth), lc, OLD["cloth"], 0.5, True),
            card=np.array(CARD),
        )
    if not name.startswith("giay-"):  # đồ vật: giữ đúng sắc đã chọn, cả màu rất đậm; nền dịu hơn vật
        return dict(
            halo=scene == "den",
            env=solve(hexrgb(env), le, OLD["env"], 0.14, True),
            liner=solve(hexrgb(liner), ll, OLD["liner"], 0.16, True),
            wax=solve(hexrgb(wax), lw, OLD["wax"], 0.05, True),
            cloth=solve(hexrgb(cloth), lc, OLD["cloth"], 0.36, True),
            card=np.array(CARD),
        )
    return dict(
        env=solve(hexrgb(env), le, OLD["env"]),
        liner=solve(hexrgb(liner), le * OLD["liner"] / OLD["env"], OLD["liner"]),
        wax=solve(hexrgb(wax), lw, OLD["wax"], 0.1),
        cloth=solve(hexrgb(cloth), lc, OLD["cloth"]),
        card=np.array(CARD),
    )


def halo(comb):
    """Quầng sáng quanh nguồn sáng (đèn trời): phần sáng loang ra ba cỡ, như ống kính chụp đêm"""
    h, w = comb.shape[:2]
    img = lambda x, size: np.stack([np.asarray(Image.fromarray(x[..., c]).resize(size, Image.BILINEAR)) for c in range(3)], -1)
    s = img(np.maximum(comb - 0.10, 0).astype(np.float32), (w // 4, h // 4))
    fy, fx = np.fft.fftfreq(2 * s.shape[0])[:, None, None], np.fft.rfftfreq(2 * s.shape[1])[None, :, None]
    f = np.fft.rfft2(s, (2 * s.shape[0], 2 * s.shape[1]), (0, 1))
    lens = sum(k * np.exp(-2 * (np.pi * w * r / 4) ** 2 * (fx**2 + fy**2)) for k, r in ((0.16, 0.008), (0.17, 0.03), (0.20, 0.09)))
    g = np.maximum(np.fft.irfft2(f * lens, axes=(0, 1))[: s.shape[0], : s.shape[1]], 0)
    return comb + img(g.astype(np.float32), (w, h))


def tint(data, mat):
    comb, gl, a, b = data
    if mat.get("halo"):
        comb = halo(comb)
    parts = [(a[..., 0:1], "env"), (a[..., 1:2], "liner"), (a[..., 2:3], "wax"), (b[..., 0:1], "card"), (b[..., 1:2], "cloth")]
    num = sum(m * mat[k].astype(np.float32) for m, k in parts)
    den = sum(m * OLD[k] for m, k in parts)
    rest = np.clip(1 - sum(m for m, _ in parts), 0, 1)  # gỗ, kim loại, lá: giữ nguyên màu dựng
    out = show((comb - gl) * (num + rest * REST) / np.maximum(den + rest * REST, 1e-4) + gl)
    return (out * 255 + 0.5).astype(np.uint8)


def spill(im, first, y0, y1, reach=150):
    """Mỗi khung chỉ dựng dải y0..y1, nhưng bóng đổ có khi chạy ra ngoài dải: kéo bóng ở mép dải tan dần ra ngoài thay vì đứt ngang"""
    h, w = im.shape[:2]
    out = None
    for edge, sign in ((y0, -1), (y1, 1)):
        if edge <= 0 or edge >= h:
            continue
        a, b = (edge, edge + 5) if sign < 0 else (edge - 5, edge)
        r = (im[a:b].astype(np.float32).mean(0) + 2) / (first[a:b].astype(np.float32).mean(0) + 2)
        if np.abs(r - 1).max() < 0.03:
            continue
        n = min(reach, h - edge if sign > 0 else edge)
        out = im.copy() if out is None else out
        for d in range(0, n, 2):  # càng xa càng nhạt và càng nhoè
            k = 1 - d / n
            k = k * k * (3 - 2 * k)
            m = 1 + 2 * (d // 5)
            q = np.pad(r, ((m // 2, m // 2), (0, 0)), "edge")
            c = np.cumsum(np.concatenate([np.zeros((1, 3), np.float32), q]), 0)
            g = np.minimum(1 + ((c[m:] - c[:-m]) / m - 1) * k, 1.01)
            ys = slice(edge + d, min(edge + d + 2, h)) if sign > 0 else slice(max(edge - d - 2, 0), edge - d)
            out[ys] = np.clip(im[ys] * g, 0, 255)
    return im if out is None else out


def follow(part, start, tail, y, at):
    """Từng cột: phần ngoài dải đã đi được bao nhiêu từ khung đầu sang khung cuối, đo ngay ở mép dưới của dải để bóng liền mạch"""
    e = y + part.shape[0]
    a = part[-6:].astype(np.float32).mean((0, 2))
    b, c = (x[e - 6 : e].mean((0, 2)) for x in (start, tail))
    d = c - b
    k = min(1, max(0, (at - 0.2) / 0.5))
    k = np.full(len(d), k * k * (3 - 2 * k), np.float32)
    sure = np.abs(d) > 8
    k[sure] = np.clip((a - b)[sure] / d[sure], 0, 1)
    return np.convolve(np.pad(k, 12, "edge"), np.full(25, 1 / 25, np.float32), "valid")


def write(job):
    masters, out, name = job
    scene = SETS[name][0]
    mat = materials(masters, name)
    d = os.path.join(out, name)
    os.makedirs(d, exist_ok=True)
    im = Image.fromarray(tint(load(os.path.join(masters, f"still-{scene}.exr")), mat))
    im.save(os.path.join(d, "still.webp"), quality=78, method=6)
    base = tint(load(os.path.join(masters, scene, "base.exr")), mat)
    first = base.copy()
    start = first.astype(np.float32)
    h, w = base.shape[:2]
    rows = os.path.join(masters, scene, "rows.json")  # hàng bắt đầu của từng khung (mặc định từ mép trên)
    rows = json.load(open(rows)) if os.path.exists(rows) else {}
    ff = subprocess.Popen(
        ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{w}x{h}", "-framerate", "24", "-i", "-", "-an",
         "-c:v", "libx264", "-threads", "1", "-crf", "22", "-preset", "slow", "-pix_fmt", "yuv420p", "-movflags", "+faststart", os.path.join(d, "open.mp4")],
        stdin=subprocess.PIPE,
    )
    # tail.exr (tuỳ kiểu): khung cuối dựng trọn hình. Phần ngoài dải chuyển dần từ khung đầu sang khung cuối (bóng của nắp đã mở)
    tail = os.path.join(masters, scene, "tail.exr")
    tail = tint(load(tail), mat).astype(np.float32) if os.path.exists(tail) else None
    files = sorted(glob.glob(os.path.join(masters, scene, "f*.exr")))
    for i, f in enumerate(files):
        part = tint(load(f), mat)
        y = rows.get(os.path.basename(f)[:-4], 0)
        if tail is not None:
            t = follow(part, start, tail, y, i / len(files))
            first = base = (start + (tail - start) * t[None, :, None] + 0.5).astype(np.uint8)
            base = base.copy()
        base[y : y + part.shape[0]] = part
        ff.stdin.write(spill(base, first, y, y + part.shape[0]).tobytes())
    ff.stdin.close()
    ff.wait()
    return name


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("ids", nargs="*")
    ap.add_argument("--masters", default="/tmp/m")
    ap.add_argument("--sheet")
    ap.add_argument("--write")
    A = ap.parse_args()
    ids = A.ids or [k for k in SETS if k.startswith("giay-")]
    if A.sheet:
        tw, th, cols = 216, 300, 10
        sheet = Image.new("RGB", (tw * cols, th * ((len(ids) + cols - 1) // cols)))
        cache = {}
        for i, n in enumerate(ids):
            s = SETS[n][0]
            if s not in cache:
                cache[s] = load(os.path.join(A.masters, f"still-{s}.exr"))
            im = Image.fromarray(tint(cache[s], materials(A.masters, n)))
            w, h = im.size
            sheet.paste(im.crop((0, int(h * 0.11), w, int(h * 0.89))).resize((tw, th)), ((i % cols) * tw, i // cols * th))
        sheet.save(A.sheet, quality=90)
    if A.write:
        with ProcessPoolExecutor(4) as ex:
            for n in ex.map(write, [(A.masters, A.write, n) for n in ids]):
                print(n, flush=True)
