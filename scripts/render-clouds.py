"""
Màn mở "mây trời" (các bộ may-… của PhotoOpening). Mây là khối hạt thật: mật độ 3D (múi tròn + nhiễu nhiều tầng), nắng đi
xuyên khối và tắt dần theo độ dày, rồi ghép nhiều lớp trôi sang hai bên khi máy bay xuyên qua. Hình tự làm, không dùng ảnh.

    python3 scripts/render-clouds.py --sprites /tmp/may                      # dựng 7 đám mây (khoảng 3 phút)
    python3 scripts/render-clouds.py --sprites /tmp/may --write public/mo-thiep [id…]   # ghép phim từng màu trời
    … --sheet xem.jpg                                                        # xem nhanh vài khung

Cần numpy, scipy, pillow, opencv-python-headless, ffmpeg.
"""
import argparse
import os
import subprocess
from concurrent.futures import ProcessPoolExecutor

import cv2
import numpy as np
from PIL import Image
from scipy import ndimage as nd

from object_sets import SKIES

N, DUR, FPS = 7, 3.4, 24


def noise(shape, beta, seed, k0):
    f = np.fft.rfftn(np.random.default_rng(seed).normal(size=shape).astype(np.float32))
    ax = [np.fft.fftfreq(n) * shape[1] for n in shape[:2]] + [np.fft.rfftfreq(shape[2]) * shape[1]]
    k = np.sqrt(sum(np.square(a) for a in np.meshgrid(*ax, indexing="ij", sparse=True)))
    n = np.fft.irfftn(f * np.where(k < k0, 0, np.maximum(k, 1) ** (-beta)), shape, axes=(0, 1, 2))
    return (n / n.std()).astype(np.float32)


def cloud(seed, W=640, H=352, D=300):
    """Một đám mây: ảnh [nắng, sáng trời, độ đục]"""
    r = np.random.default_rng(seed)
    z, y, x = np.meshgrid(np.linspace(-1, 1, D) * D / W, np.linspace(-1, 1, H) * H / W, np.linspace(-1, 1, W), indexing="ij", sparse=True)
    f = np.full((D, H, W), -9, np.float32)
    for _ in range(34):
        cx = r.uniform(-0.70, 0.70)
        rad = (0.25 * (1 - abs(cx / 0.9) ** 2) + 0.05) * r.uniform(0.5, 1.05)
        cy, cz = 0.27 - rad * r.uniform(0.5, 1.5), r.uniform(-0.16, 0.16)
        f = np.maximum(f, ((1 - np.sqrt((x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2) / rad) * rad / 0.16).astype(np.float32))
    f = f + 0.17 * noise((D, H, W), 2.7, seed + 50, 5) + 0.10 * (0.6 - np.abs(noise((D, H, W), 2.4, seed + 90, 12)))
    f -= np.clip((y - 0.25) * 7, 0, 3)
    den = np.clip(f * 4.5, 0, 1) * 0.17
    del f
    # Nắng xiên từ trên trái, chếch phía trước: dồn mật độ dọc tia bằng cách trượt từng lát ngang
    T, sh = np.zeros((D, W), np.float32), np.empty_like(den)
    for j in range(H):
        T = nd.shift(T, (0.75, 0.62), order=1, mode="constant") + den[:, j] * 1.4
        sh[:, j] = T
    L = 0.70 * np.exp(-sh * 0.50) + 0.24 * np.exp(-sh * 0.10) + 0.06 * np.exp(-sh * 0.03)
    amb = np.exp(-nd.uniform_filter(den, 27) * 15)
    tr, C = np.ones((H, W), np.float32), np.zeros((H, W, 2), np.float32)
    for i in range(D):
        a = 1 - np.exp(-den[i] * 1.1)
        C[..., 0] += tr * a * L[i]
        C[..., 1] += tr * a * amb[i]
        tr *= 1 - a
    return np.dstack([C, 1 - tr]).astype(np.float32)


lin = lambda h: np.array([int(h[i : i + 2], 16) / 255 for i in (1, 3, 5)], np.float32) ** 2.2

# mây: (đám, x, y tâm lúc đầu % khung, rộng % khung, độ sâu: càng gần càng trôi nhanh, lật)
rng = np.random.default_rng(4)
LAYERS = [
    (0, 12, 22, 95, 0.2, 0), (3, 90, 30, 105, 0.3, 1), (1, 46, 41, 120, 0.4, 0),
    (4, 2, 50, 150, 0.6, 1), (2, 98, 56, 160, 0.7, 0), (5, 44, 65, 165, 0.85, 0),
    (6, 100, 78, 190, 1.0, 1), (0, 0, 84, 200, 1.1, 0), (1, 60, 99, 220, 1.3, 1),
]


def frame(sp, sky, t, W, H):
    top, mid, low, sun, shade = (lin(c) for c in SKIES[sky])
    v = np.linspace(0, 1, H, dtype=np.float32)[:, None, None]
    s = np.clip(v / 0.55, 0, 1)
    img = np.repeat(np.where(v < 0.55, top + (mid - top) * s, mid + (low - mid) * np.clip((v - 0.55) / 0.45, 0, 1)), W, 1)
    k = t / DUR
    e = k * k * (3 - 2 * k) if 0 < k < 1 else float(k >= 1)
    for n, cx, cy, wd, dp, flip in LAYERS:
        c = sp[n][:, ::-1] if flip else sp[n]
        z = 1 + 0.9 * e * dp
        side = 1 if cx > 48 else -1
        x = cx + side * e * (wd * 0.55 + 45 + dp * 45)
        y = cy + e * dp * 10 * (1 if cy > 46 else -1)
        sc = wd / 100 * W / c.shape[1] * z
        M = np.array([[sc, 0, x / 100 * W - sc * c.shape[1] / 2], [0, sc, y / 100 * H - sc * c.shape[0] / 2]], np.float32)
        q = cv2.warpAffine(c, M, (W, H), flags=cv2.INTER_CUBIC if sc > 1 else cv2.INTER_AREA)
        q = np.clip(q, 0, None)
        fog = 0.40 * (1 - min(1, dp))  # mây xa chìm vào màu trời
        dim = 1 - 0.38 * np.clip((v * 100 - y) / (wd * 0.16 * z) * 0.5 + 0.5, 0, 1)  # đáy mây sẫm hơn đỉnh
        lit = (q[..., :1] * sun * 1.24 + q[..., 1:2] * shade * 0.50) * dim
        img = img * (1 - q[..., 2:].clip(0, 1)) + lit * (1 - fog) + q[..., 2:].clip(0, 1) * mid * fog
    img = np.where(img > 0.6, 0.6 + 0.4 * (1 - np.exp(-(img - 0.6) / 0.4)), img)
    return (np.clip(img, 0, 1) ** (1 / 2.2) * 255 + 0.5).astype(np.uint8)


def make(job):
    k, path = job
    np.save(path, cloud(k * 7 + 3))


def write(job):
    sprites, out, sky = job
    sp = [np.load(f"{sprites}/c{k}.npy") for k in range(N)]
    d = os.path.join(out, sky)
    os.makedirs(d, exist_ok=True)
    Image.fromarray(frame(sp, sky, 0, 1080, 1920)).save(f"{d}/still.webp", quality=80, method=6)
    ff = subprocess.Popen(
        ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", "720x1280", "-framerate", str(FPS), "-i", "-", "-an", "-c:v", "libx264", "-threads", "1",
         "-crf", "24", "-preset", "slow", "-pix_fmt", "yuv420p", "-movflags", "+faststart", f"{d}/open.mp4"], stdin=subprocess.PIPE)
    for i in range(int(DUR * FPS) + 1):
        ff.stdin.write(frame(sp, sky, i / FPS, 720, 1280).tobytes())
    ff.stdin.close()
    ff.wait()
    return sky


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("ids", nargs="*")
    ap.add_argument("--sprites", required=True)
    ap.add_argument("--write")
    ap.add_argument("--sheet")
    A = ap.parse_args()
    os.makedirs(A.sprites, exist_ok=True)
    todo = [(k, f"{A.sprites}/c{k}.npy") for k in range(N) if not os.path.exists(f"{A.sprites}/c{k}.npy")]
    with ProcessPoolExecutor(3) as ex:
        list(ex.map(make, todo))
        for s in ex.map(write, [(A.sprites, A.write, i) for i in A.ids or SKIES]) if A.write else []:
            print(s, flush=True)
    if A.sheet:
        sp = [np.load(f"{A.sprites}/c{k}.npy") for k in range(N)]
        ims = [frame(sp, s, t, 270, 480) for s, t in [("may-xanh", 0), ("may-xanh", 1.4), ("may-xanh", 2.1), ("may-xanh", 3.4), ("may-hong", 0), ("may-vang", 0), ("may-tim", 0), ("may-dem", 0)]]
        Image.fromarray(np.hstack(ims)).save(A.sheet, quality=90)
