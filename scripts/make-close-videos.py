#!/usr/bin/env python3
"""
Phim đóng phong bì cho nút "Đóng thiệp" (PhotoOpening.tsx, closeVideoOf trong photo-openings.ts).

Với mỗi public/mo-thiep/<bộ>/open.mp4, viết close.mp4 cạnh nó: chính phim mở chạy ngược
(ffmpeg -vf reverse), cùng khung hình, cùng số hình mỗi giây, H.264, không tiếng. Khung đầu của
close.mp4 là khung cuối của phim mở, khung cuối là still.webp, nên màn mở đóng lại liền mạch.

Chạy lại sau khi thêm hay sửa một bộ có open.mp4:
  python3 scripts/make-close-videos.py            # chỉ bộ chưa có close.mp4 hoặc open.mp4 mới hơn
  python3 scripts/make-close-videos.py --all      # làm lại tất cả
  python3 scripts/make-close-videos.py giay-paris # vài bộ

Cần: ffmpeg và ffprobe có libx264. tests/photo-close.test.ts báo lỗi nếu bộ nào thiếu close.mp4.
"""
import argparse
import os
import subprocess
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent / "public" / "mo-thiep"


def frames(path: Path) -> int:
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-count_frames", "-select_streams", "v:0",
         "-show_entries", "stream=nb_read_frames", "-of", "csv=p=0", str(path)],
        check=True, capture_output=True, text=True,
    ).stdout.strip()
    return int(out)


def make(folder: Path) -> str:
    src, dst = folder / "open.mp4", folder / "close.mp4"
    tmp = folder / "close.tmp.mp4"
    subprocess.run(
        ["ffmpeg", "-y", "-loglevel", "error", "-i", str(src), "-vf", "reverse", "-an",
         "-c:v", "libx264", "-preset", "slow", "-crf", "21", "-pix_fmt", "yuv420p", "-profile:v", "high",
         "-threads", "1", "-movflags", "+faststart", str(tmp)],
        check=True,
    )
    a, b = frames(src), frames(tmp)
    if a != b:
        tmp.unlink()
        raise SystemExit(f"{folder.name}: {b} khung hình, phim mở có {a}")
    os.replace(tmp, dst)
    return f"{folder.name}: {b} khung, {dst.stat().st_size // 1024} KB"


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("ids", nargs="*", help="tên thư mục trong public/mo-thiep (bỏ trống = mọi bộ)")
    p.add_argument("--all", action="store_true", help="làm lại cả bộ đã có close.mp4")
    a = p.parse_args()
    folders = [ROOT / i for i in a.ids] if a.ids else sorted(d for d in ROOT.iterdir() if (d / "open.mp4").exists())
    todo = [
        d for d in folders
        if a.all or a.ids or not (d / "close.mp4").exists()
        or (d / "close.mp4").stat().st_mtime < (d / "open.mp4").stat().st_mtime
    ]
    with ThreadPoolExecutor(max_workers=os.cpu_count() or 2) as pool:
        for line in pool.map(make, todo):
            print(line)
    print(f"Xong {len(todo)} bộ")


if __name__ == "__main__":
    main()
