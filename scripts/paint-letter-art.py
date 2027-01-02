"""
Vẽ lại hình của thiệp thư tay theo nét màu nước: public/thiep-tay/ve/<tên>.webp (nhãn dán, cành) và ve/hoa-<tên>.webp (hoa thật trong public/hoa).
Ảnh gốc không đổi; script gom mảng màu (Kuwahara), chồng vài lớp màu loãng, đọng sắc tố ở mép và thêm nét mực đứt quãng. Mỗi hình có hạt ngẫu nhiên riêng theo tên nên chạy lại ra y hệt.

Cần: pip install pillow numpy scipy opencv-python-headless, và bộ Fluent đã giải nén (xem gen-letter-art.py).
Chạy: python3 scripts/paint-letter-art.py /tmp/fluent/package/assets [tên ...]   (không có tên: vẽ mọi hình catalog.ts đang dùng)
File được cache 30 ngày: đổi hình thì đổi luôn tên thư mục "ve" ở đây và trong catalog.ts.
"""
import importlib.util, os, re, sys, zlib
from concurrent.futures import ProcessPoolExecutor
import cv2
import numpy as np
from scipy.ndimage import gaussian_filter as blur

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
PUB = os.path.join(ROOT, "public")
OUT = os.path.join(PUB, "thiep-tay", "ve")
spec = importlib.util.spec_from_file_location("art", os.path.join(ROOT, "scripts", "gen-letter-art.py"))
art = importlib.util.module_from_spec(spec)
spec.loader.exec_module(art)

# Người: dùng bản tóc đen, da sáng của Fluent; mẹ con, bố con ghép từ hai hình
PEOPLE = {"ong-gia-noel": "1f385-1f3fb", "co-giao": "1f469-1f3fb-200d-1f3eb", "thay-giao": "1f468-1f3fb-200d-1f3eb", "co-cu-nhan": "1f469-1f3fb-200d-1f393", "cau-cu-nhan": "1f468-1f3fb-200d-1f393"}
PAIRS = {"me-con": ("1f469-1f3fb", "1f467-1f3fb"), "bo-con": ("1f468-1f3fb", "1f466-1f3fb")}


def noise(s, sig, rng):
    n = blur(rng.standard_normal((s, s)), sig, mode="wrap")
    return n / (n.std() + 1e-9)


def kuwahara(im, r):
    """Mỗi điểm lấy màu trung bình của góc ít đổi màu nhất: gom thành mảng mà vẫn giữ mép"""
    im = im.astype(np.float32)
    g = cv2.cvtColor(im, cv2.COLOR_BGR2GRAY)
    k, means, var = (r + 1, r + 1), [], []
    for anchor in ((0, 0), (r, 0), (0, r), (r, r)):
        m = cv2.blur(g, k, anchor=anchor)
        means.append(cv2.blur(im, k, anchor=anchor))
        var.append(cv2.blur(g * g, k, anchor=anchor) - m * m)
    i = np.argmin(np.stack(var), 0)
    return np.take_along_axis(np.stack(means), i[None, ..., None], 0)[0]


def lab(x):
    return cv2.cvtColor((x / 255).astype(np.float32), cv2.COLOR_BGR2LAB)


def paint(im, seed, S, photo):
    """im: BGRA. photo: ảnh hoa, cành thật (giữ nhiều chi tiết hơn nhãn dán)"""
    rng = np.random.default_rng(seed)
    f = (S - 60) / max(im.shape[:2])
    im = cv2.resize(im, None, fx=f, fy=f, interpolation=cv2.INTER_AREA if f < 1 else cv2.INTER_CUBIC)
    c = np.zeros((S, S, 4), np.float32)
    y, x = (S - im.shape[0]) // 2, (S - im.shape[1]) // 2
    c[y : y + im.shape[0], x : x + im.shape[1]] = im
    a = np.clip(c[..., 3] / 255, 0, 1)
    rgb = c[..., :3]
    # Loang màu mép ra ngoài để lớp màu không bị viền trắng
    _, lb = cv2.distanceTransformWithLabels((a < 0.6).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    ys, xs = np.where(a >= 0.6)
    near = np.zeros(lb.max() + 1, int)
    near[lb[ys, xs]] = np.arange(len(ys))
    near = near[lb]
    rgb = np.where((a < 0.6)[..., None], rgb[ys[near], xs[near]], rgb)
    # Tay người không kẻ thẳng được: xô nhẹ cả hình
    w = 1.6 if photo else 3.4
    gx, gy = np.meshgrid(np.arange(S), np.arange(S))
    dx, dy = ((noise(S, 26, rng) + noise(S, 6, rng) * 0.32) * w for _ in range(2))
    shift = lambda z: cv2.remap(z.astype(np.float32), (gx + dx).astype(np.float32), (gy + dy).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    rgb, a = shift(rgb), shift(a)
    flat = rgb
    for r in (4, 3, 2) if photo else (9, 7, 5):
        flat = kuwahara(flat, r)
    L = lab(flat)
    # Vài lớp màu chồng nhau, ranh giới lượn theo nhiễu
    step = 9 if photo else 13
    q = L[..., 0] / step + noise(S, 9, rng) * 0.16
    l = (np.floor(q) + 1 / (1 + np.exp(-(q - np.floor(q) - 0.5) * 9))) * step
    l = l * 0.84 + 17 if photo else l * 0.72 + 28
    ab = blur(L[..., 1:], (3, 3, 0)) * 0.82
    # Hồng cánh sen chói của nhãn dán ngả về đỏ son
    pink = 0 if photo else np.clip((ab[..., 0] - 25) / 30, 0, 1) * np.clip((18 - ab[..., 1]) / 25, 0, 1)
    ab[..., 1] += 2.5 + pink * 20
    ab[..., 0] -= pink * 5
    L = np.dstack([np.clip(l + noise(S, 38, rng) * 3, 0, 98), ab]).astype(np.float32)
    out = cv2.cvtColor(L, cv2.COLOR_LAB2BGR)
    A = (a > 0.5).astype(np.float32)
    inside = cv2.distanceTransform(A.astype(np.uint8), cv2.DIST_L2, 5)
    rim = np.exp(-(((inside - 3) / 3.2) ** 2)) * (0.55 + 0.45 * np.clip(noise(S, 20, rng) * 0.6 + 0.5, 0, 1))
    grain = 1 + noise(S, 0.9, rng) * 0.022 + noise(S, 2.4, rng) * 0.018
    pool = np.clip(1 + noise(S, 30, rng) * 0.1, 0.72, 1.22)
    out = np.clip(1 - (1 - out) * ((1 + 0.42 * rim) * grain * pool)[..., None], 0, 1)
    # Nét mực nâu mảnh, đứt quãng
    g = lab(kuwahara(rgb, 5))
    edge = sum(np.hypot(cv2.Sobel(blur(g[..., i], 1.6), cv2.CV_32F, 1, 0), cv2.Sobel(blur(g[..., i], 1.6), cv2.CV_32F, 0, 1)) * k for i, k in ((0, 1), (1, 0.6), (2, 0.6)))
    edge = np.clip((edge - 22) / 50, 0, 1) * A
    line = np.exp(-(((inside - 1) / 1.7) ** 2)) * A
    ink = np.maximum(edge * (0.28 if photo else 0.5), line * (0.45 if photo else 0.8)) * np.clip(0.72 + noise(S, 14, rng) * 0.42, 0.05, 1)
    out = out * (1 - ink[..., None]) + np.array([0.17, 0.2, 0.32]) * ink[..., None]
    return (np.dstack([out, np.clip(blur(A, 1.0) * 1.05, 0, 1)]) * 255).clip(0, 255).astype(np.uint8)


def pair(assets, big, small):
    c = art.Image.new("RGBA", (330, 300))
    for name, x, y, s in ((big, 0, 20, 270), (small, 140, 118, 182)):
        c.alpha_composite(art.Image.open(f"{assets}/{name}.webp").convert("RGBA").resize((s, s), art.Image.LANCZOS).crop((0, 0, s, min(s, 300 - y))), (x, y))
    return c


def one(job):
    assets, kind, name = job
    photo = kind != "s"
    if kind == "f":
        im = art.Image.open(f"{PUB}/hoa/{name}.webp")
    elif kind == "r":
        im = art.Image.open(f"{PUB}/thiep-tay/{name}.webp")
    elif name in art.DRAWN:
        im = art.DRAWN[name]()
        im = im.crop(im.getchannel("A").getbbox())
    elif name in PAIRS:
        im = pair(assets, *PAIRS[name])
    else:
        im = art.Image.open(f"{assets}/{PEOPLE.get(name) or art.STICKERS[name]}.webp")
    px = cv2.cvtColor(np.array(im.convert("RGBA")), cv2.COLOR_RGBA2BGRA)
    res = paint(px, zlib.crc32(name.encode()), 900 if photo else 640, photo)
    res = art.Image.fromarray(cv2.cvtColor(res, cv2.COLOR_BGRA2RGBA))
    res = res.crop(res.getchannel("A").point(lambda v: 255 if v > 8 else 0).getbbox())
    size = 640 if kind == "r" else 420 if kind == "f" else 340
    res.thumbnail((size, size), art.Image.LANCZOS)
    res.save(f"{OUT}/{'hoa-' if kind == 'f' else ''}{name}.webp", quality=82, method=6)


def wash():
    """Vệt màu loang làm mặt nạ (kênh alpha) phía sau hình lớn: cards.css tô màu theo mẫu"""
    S, rng = 600, np.random.default_rng(12)
    gx, gy = np.meshgrid(np.linspace(-1, 1, S), np.linspace(-1, 1, S))
    d = np.hypot(gx, gy * 1.12) + noise(S, 44, rng) * 0.085 + noise(S, 13, rng) * 0.022
    body = 1 / (1 + np.exp((d - 0.72) * 46))
    a = body * (0.5 + noise(S, 50, rng) * 0.13) + np.exp(-(((d - 0.7) / 0.02) ** 2)) * 0.3
    a = np.clip(a * (1 + noise(S, 1, rng) * 0.05), 0, 1) * 255
    im = art.Image.fromarray(np.dstack([np.zeros((S, S, 3)), a]).astype(np.uint8), "RGBA")
    im.save(f"{OUT}/loang.webp", quality=70, method=6)


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    cv2.setNumThreads(1)
    src = open(os.path.join(ROOT, "src", "cards", "catalog.ts")).read()
    foil = set(re.search(r"FOIL = new Set<Asset>\(\[(.*?)\]\)", src, re.S)[1].replace('"', "").replace(" ", "").split(","))
    used = sorted(set(re.findall(r'"([fsr]:[a-z0-9-]+)"', src)) | {"s:but-may", "s:but-chi"})
    only = set(sys.argv[2:])
    jobs = [(sys.argv[1], *u.split(":")) for u in used if u not in foil and (not only or u[2:] in only)]
    wash()
    with ProcessPoolExecutor() as pool:
        list(pool.map(one, jobs))
    print(len(jobs), "hình")
