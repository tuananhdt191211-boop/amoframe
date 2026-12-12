import glob, os
from collections import deque
from PIL import Image

OUT_DIR = "public/game/sprites"
os.makedirs(OUT_DIR, exist_ok=True)

def remove_white_bg(img: Image.Image, threshold: int = 238) -> Image.Image:
    rgba = img.convert("RGBA")
    px = rgba.load()
    w, h = rgba.size
    visited = [[False] * w for _ in range(h)]
    q = deque()

    def is_bg(r, g, b, a):
        return a == 0 or (r >= threshold and g >= threshold and b >= threshold)

    for x in range(w):
        for y in (0, h - 1):
            if is_bg(*px[x, y]):
                visited[y][x] = True
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            if not visited[y][x] and is_bg(*px[x, y]):
                visited[y][x] = True
                q.append((x, y))

    while q:
        x, y = q.popleft()
        px[x, y] = (0, 0, 0, 0)
        for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
            if 0 <= nx < w and 0 <= ny < h and not visited[ny][nx]:
                if is_bg(*px[nx, ny]):
                    visited[ny][nx] = True
                    q.append((nx, ny))

    # Khử viền trắng mờ 1px sát nét vẽ
    for y in range(1, h - 1):
        for x in range(1, w - 1):
            r, g, b, a = px[x, y]
            if a > 0 and r > 226 and g > 226 and b > 226:
                if any(px[nx, ny][3] == 0 for nx, ny in ((x+1,y),(x-1,y),(x,y+1),(x,y-1))):
                    px[x, y] = (r, g, b, 0)

    bbox = rgba.getbbox()
    if bbox:
        pad = 4
        rgba = rgba.crop((
            max(0, bbox[0] - pad),
            max(0, bbox[1] - pad),
            min(w, bbox[2] + pad),
            min(h, bbox[3] + pad),
        ))
    return rgba

def save_webp(im: Image.Image, name: str, max_size: int = 256):
    im.thumbnail((max_size, max_size), Image.Resampling.LANCZOS)
    out = os.path.join(OUT_DIR, f"char_{name}.webp")
    im.save(out, "WEBP", quality=92, method=6)
    print(f"OK -> {out} ({im.size[0]}x{im.size[1]})")

# Tự nhận diện 3 file trong raw_assets theo tên & tỷ lệ khung hình
body_file = faces_file = outfits_file = None
for path in sorted(glob.glob("raw_assets/*")):
    if not path.lower().endswith((".png", ".jpg", ".jpeg", ".webp")):
        continue
    base = os.path.basename(path).lower()
    with Image.open(path) as probe:
        ratio = probe.size[0] / probe.size[1]
    if "face" in base or "magnific" in base:
        faces_file = path
    elif "body" in base or ratio > 1.25:
        body_file = path
    else:
        outfits_file = path

print("Nhan dien:", {"body": body_file, "faces": faces_file, "outfits": outfits_file})

if body_file:
    im = Image.open(body_file)
    w, h = im.size
    cw, ch = w / 3, h / 2
    names = ["body_head", "body_torso", "body_arm_r", "body_arm_l", "body_leg_l", "body_leg_r"]
    for idx, name in enumerate(names):
        r, c = divmod(idx, 3)
        cell = im.crop((int(c * cw), int(r * ch), int((c + 1) * cw), int((r + 1) * ch)))
        save_webp(remove_white_bg(cell), name, 256)

if faces_file:
    im = Image.open(faces_file)
    w, h = im.size
    cw, ch = w / 3, h / 3
    names = [
        "face_happy", "face_smile_closed", "face_smirk",
        "face_excited", "face_sleepy", "face_wink",
        "face_glasses", "face_angry", "face_dreamy",
    ]
    for idx, name in enumerate(names):
        r, c = divmod(idx, 3)
        cell = im.crop((int(c * cw), int(r * ch), int((c + 1) * cw), int((r + 1) * ch)))
        save_webp(remove_white_bg(cell), name, 160)

if outfits_file:
    im = Image.open(outfits_file)
    w, h = im.size
    cw, ch = w / 3, h / 3
    # Hàng 1: Tóc | Hàng 2: Quần áo
    top_rows = [
        (0, 0, "hair_chef"), (0, 1, "hair_bob"), (0, 2, "hair_braids"),
        (1, 0, "outfit_chef"), (1, 1, "outfit_cafe"), (1, 2, "outfit_garden"),
    ]
    for r, c, name in top_rows:
        cell = im.crop((int(c * cw), int(r * ch), int((c + 1) * cw), int((r + 1) * ch)))
        save_webp(remove_white_bg(cell), name, 256)

    # Hàng 3: Tách mỗi đôi giày thành 2 chiếc trái/phải riêng
    for c, style in enumerate(["chef", "cafe", "garden"]):
        cell = im.crop((int(c * cw), int(2 * ch), int((c + 1) * cw), int(3 * ch)))
        mw = cell.size[0] // 2
        save_webp(remove_white_bg(cell.crop((0, 0, mw, cell.size[1]))), f"shoe_{style}_l", 128)
        save_webp(remove_white_bg(cell.crop((mw, 0, cell.size[0], cell.size[1]))), f"shoe_{style}_r", 128)
