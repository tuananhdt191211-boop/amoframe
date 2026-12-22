#!/usr/bin/env python3
"""
Dựng bộ màn mở thiệp bằng video (public/mo-thiep/<id>/still.webp + open.mp4) từ một video ngang 16:9
quay phong bì từ trên xuống (máy quay đứng yên, nền trơn có vệt nắng chéo), ví dụ video tạo bằng AI.

Khung dọc 9:16 (1080×1920): phần giữa là video gốc (cắt quanh phong bì), phía trên và dưới là nền
nối dài từ chính nền của video (kéo dài theo hướng vệt nắng, nên vệt nắng chạy liền ra ngoài khung),
chỗ trống để in tên, ngày cưới, tên khách. Video ra: H.264, không tiếng, cùng khung đầu với still.webp.

Cần: python3, opencv-python, numpy, ffmpeg (có libx264 và libwebp).

  python3 scripts/make-photo-opening.py <video.mp4> public/mo-thiep/<id> \
      --crop 250 1030 --top-row 140 --bottom-row 625

  --crop X0 X1      vùng cột lấy từ video gốc (phải chứa trọn phong bì lúc mở rộng nhất)
  --top-row Y       hàng nền sạch (không phong bì, không bóng) ở khung đầu, dùng để nối dài lên trên
  --bottom-row Y    hàng nền sạch phía dưới, dùng để nối dài xuống dưới (tránh logo/watermark)
  --angle DEG       hướng vệt nắng (độ, trục y hướng xuống); bỏ trống thì tự đo trên khung đầu

Script in ra toạ độ phong bì / con dấu (%) theo khung 9:16 để chép vào photo-openings.ts
khi truyền --envelope Y0 Y1 và --seal X Y W (đo trên video gốc, đơn vị pixel).
"""
import argparse
import os
import subprocess
import sys

import cv2
import numpy as np

W, H = 1080, 1920
FEATHER = 56
# Hàng mép trên/dưới của video nén thường bị lỗi màu: bỏ đi vài hàng
TRIM = 4


def streak_angle(frame, box):
    g = cv2.GaussianBlur(cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY).astype(np.float32), (0, 0), 6)
    gx = cv2.Sobel(g, cv2.CV_32F, 1, 0)
    gy = cv2.Sobel(g, cv2.CV_32F, 0, 1)
    m = np.ones(g.shape, bool)
    x0, y0, x1, y1 = box
    m[y0:y1, x0:x1] = False
    jxx, jyy, jxy = (gx * gx)[m].sum(), (gy * gy)[m].sum(), (gx * gy)[m].sum()
    return 0.5 * np.degrees(np.arctan2(2 * jxy, jxx - jyy)) + 90


def build_plate(frame, x0, x1, top_row, bottom_row, angle, k, oy):
    """Nền 1080×1920 nối dài từ khung đầu theo hướng vệt nắng."""
    src = cv2.GaussianBlur(frame, (0, 0), 1.2).astype(np.float32)
    sh, sw = src.shape[:2]
    dx, dy = np.cos(np.radians(angle)), np.sin(np.radians(angle))
    if dy < 0:
        dx, dy = -dx, -dy
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    sx = xx / k + x0
    sy = (yy - oy) / k
    mapx = np.empty_like(sx)
    mapy = np.empty_like(sy)
    up = sy < top_row
    t = (top_row - sy[up]) / dy
    mapx[up] = sx[up] + t * dx
    mapy[up] = top_row
    dn = ~up
    t = (sy[dn] - bottom_row) / dy
    mapx[dn] = sx[dn] - t * dx
    mapy[dn] = bottom_row
    mapx = np.clip(mapx, 0, sw - 1)
    plate = cv2.remap(src, mapx, mapy, cv2.INTER_LINEAR)

    # Khớp độ sáng ở mép khung video: bù chênh lệch giữa hàng nối và hàng mép thật, nhạt dần ra xa
    cols = np.clip(np.arange(W) / k + x0, 0, sw - 1)
    for edge_row, sign in ((TRIM + FEATHER // (2 * k), -1), (sh - 1 - TRIM - FEATHER // (2 * k), 1)):
        real = cv2.remap(src, cols[None, :].astype(np.float32), np.full((1, W), edge_row, np.float32), cv2.INTER_LINEAR)
        y_edge = int(round(oy + edge_row * k))
        y_edge = min(max(y_edge, 0), H - 1)
        delta = real[0] - plate[y_edge]
        delta = cv2.GaussianBlur(delta[None], (0, 0), 25)[0]
        if sign < 0:
            rows = np.arange(0, y_edge + 1)
            fade = np.clip(1 - (y_edge - rows) / 420.0, 0, 1)
        else:
            rows = np.arange(y_edge, H)
            fade = np.clip(1 - (rows - y_edge) / 420.0, 0, 1)
        plate[rows] += delta[None] * fade[:, None, None]

    # Tối nhẹ về hai đầu màn hình, thêm hạt cho giống chất video
    dist = np.abs(yy - H / 2) / (H / 2)
    plate *= (1 - 0.10 * np.clip(dist - 0.45, 0, 1) / 0.55)[..., None]
    rng = np.random.default_rng(3)
    plate += rng.normal(0, 1.6, plate.shape).astype(np.float32)
    return np.clip(plate, 0, 255).astype(np.uint8)


def main():
    p = argparse.ArgumentParser()
    p.add_argument("video")
    p.add_argument("outdir")
    p.add_argument("--crop", nargs=2, type=int, required=True)
    p.add_argument("--top-row", type=int, required=True)  # hàng tính theo video gốc
    p.add_argument("--bottom-row", type=int, required=True)
    p.add_argument("--angle", type=float)
    p.add_argument("--envelope", nargs=2, type=float)
    p.add_argument("--seal", nargs=3, type=float)
    p.add_argument("--crf", type=int, default=21)
    a = p.parse_args()

    cap = cv2.VideoCapture(a.video)
    fps = cap.get(cv2.CAP_PROP_FPS) or 24
    ok, first = cap.read()
    if not ok:
        sys.exit("Không đọc được video")
    first = first[TRIM:-TRIM]
    sh, sw = first.shape[:2]
    x0, x1 = a.crop
    k = W / (x1 - x0)
    vh = int(round(sh * k))
    oy = (H - vh) // 2
    angle = a.angle if a.angle is not None else streak_angle(first, (x0 + 60, a.top_row - TRIM, x1 - 60, a.bottom_row - TRIM))
    print(f"vệt nắng {angle:.1f}°, tỉ lệ {k:.4f}, video đặt ở y {oy}..{oy + vh}")

    plate = build_plate(first, x0, x1, a.top_row - TRIM, a.bottom_row - TRIM, angle, k, oy)
    alpha = np.ones((vh, 1, 1), np.float32)
    ramp = (np.arange(FEATHER, dtype=np.float32) + 0.5) / FEATHER
    alpha[:FEATHER, 0, 0] = ramp
    alpha[-FEATHER:, 0, 0] = ramp[::-1]
    base = plate[oy : oy + vh].astype(np.float32)

    def compose(frame):
        mid = cv2.resize(frame[:, x0:x1], (W, vh), interpolation=cv2.INTER_LANCZOS4).astype(np.float32)
        out = plate.copy()
        out[oy : oy + vh] = np.clip(mid * alpha + base * (1 - alpha), 0, 255).astype(np.uint8)
        return out

    os.makedirs(a.outdir, exist_ok=True)
    still = compose(first)
    tmp_png = os.path.join(a.outdir, ".still.png")
    cv2.imwrite(tmp_png, still)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", tmp_png, "-c:v", "libwebp", "-quality", "88",
                    os.path.join(a.outdir, "still.webp")], check=True)
    os.remove(tmp_png)

    tmp = os.path.join(a.outdir, ".open.tmp.mp4")
    enc = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{W}x{H}",
                            "-r", f"{fps:.4f}", "-i", "-", "-an", "-c:v", "libx264", "-preset", "slow",
                            "-crf", str(a.crf), "-pix_fmt", "yuv420p", "-profile:v", "high", "-movflags", "+faststart",
                            tmp], stdin=subprocess.PIPE)
    frame = first
    n = 0
    while ok:
        enc.stdin.write(compose(frame).tobytes())
        n += 1
        ok, frame = cap.read()
        if ok:
            frame = frame[TRIM:-TRIM]
    enc.stdin.close()
    if enc.wait() != 0:
        sys.exit("ffmpeg lỗi")
    os.replace(tmp, os.path.join(a.outdir, "open.mp4"))
    print(f"{n} khung, {n / fps:.2f}s")

    if a.envelope:
        t, b = a.envelope
        print(f"envelope: {{ top: {(oy + (t - TRIM) * k) / H * 100:.1f}, bottom: {(oy + (b - TRIM) * k) / H * 100:.1f} }}")
    if a.seal:
        sxp, syp, swp = a.seal
        print(f"seal: {{ x: {(sxp - x0) * k / W * 100:.1f}, y: {(oy + (syp - TRIM) * k) / H * 100:.1f}, size: {swp * k / W * 100:.1f} }}")


if __name__ == "__main__":
    main()
