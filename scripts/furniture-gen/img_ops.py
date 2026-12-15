#!/usr/bin/env python3
import json, os, re, shutil, sys
from collections import deque
from datetime import datetime
from PIL import Image

ROOT = os.getcwd()
GEN_DIR = os.path.join(ROOT, "scripts/furniture-gen")
CACHE_DIR = os.path.join(GEN_DIR, ".cache")
TRASH_DIR = os.path.join(GEN_DIR, "trash")
OUT_DIR = os.path.join(ROOT, "public/game/sprites")
MANIFEST_PATH = os.path.join(GEN_DIR, "manifest.json")

MAX_SIZE = 512
PAD = 2
STARTER_KEEP = {"table_wood.webp", "chair_wood.webp", "chair_wood_back.webp", "counter_wood.webp", "decor_bonsai.webp"}


def load_dims():
    if not os.path.exists(MANIFEST_PATH):
        return {}
    m = json.load(open(MANIFEST_PATH, encoding="utf8"))
    return {it["id"]: (it["w"], it["h"], it.get("mount", "floor")) for it in m.get("items", [])}


def remove_white_bg_floodfill(im: Image.Image) -> Image.Image:
    rgba = im.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()

    def is_seed(r, g, b):
        return r >= 232 and g >= 232 and b >= 232 and (max(r, g, b) - min(r, g, b)) <= 24

    def is_grow(r, g, b):
        return r >= 220 and g >= 220 and b >= 220 and (max(r, g, b) - min(r, g, b)) <= 32

    visited = bytearray(w * h)
    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            r, g, b, a = px[x, y]
            if a == 0 or is_seed(r, g, b):
                idx = y * w + x
                if not visited[idx]:
                    visited[idx] = 1
                    q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            r, g, b, a = px[x, y]
            if a == 0 or is_seed(r, g, b):
                idx = y * w + x
                if not visited[idx]:
                    visited[idx] = 1
                    q.append((x, y))

    while q:
        cx, cy = q.popleft()
        px[cx, cy] = (255, 255, 255, 0)
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < w and 0 <= ny < h:
                idx = ny * w + nx
                if not visited[idx]:
                    r, g, b, a = px[nx, ny]
                    if a == 0 or is_grow(r, g, b):
                        visited[idx] = 1
                        q.append((nx, ny))

    edges = []
    for y in range(1, h - 1):
        for x in range(1, w - 1):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            if px[x - 1, y][3] == 0 or px[x + 1, y][3] == 0 or px[x, y - 1][3] == 0 or px[x, y + 1][3] == 0:
                lum = (r + g + b) / 3.0
                sat = max(r, g, b) - min(r, g, b)
                if lum > 205 and sat < 35:
                    na = max(0, min(255, int((242 - lum) / 42.0 * 255)))
                    edges.append((x, y, (r, g, b, na)))
    for x, y, val in edges:
        px[x, y] = val
    return rgba


def crop_fit(im: Image.Image) -> Image.Image:
    bbox = im.getbbox()
    if not bbox:
        return im
    cr = im.crop(bbox)
    cw, ch = cr.size
    inner = MAX_SIZE - PAD * 2
    scale = min(1.0, inner / max(cw, ch))
    if scale < 1.0:
        cr = cr.resize((max(1, round(cw * scale)), max(1, round(ch * scale))), Image.Resampling.LANCZOS)
    nw, nh = cr.size
    cv = Image.new("RGBA", (nw + PAD * 2, nh + PAD * 2), (0, 0, 0, 0))
    cv.paste(cr, (PAD, PAD), cr)
    return cv


def auto_orient_2x1(im: Image.Image, dims) -> Image.Image:
    if not dims or dims[2] == "wall" or dims[0] == dims[1]:
        return im
    rgba = im.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()
    band = max(4, int(h * 0.08))
    xs = [x for y in range(max(0, h - band), h) for x in range(w) if px[x, y][3] >= 120]
    if xs and (sum(xs) / len(xs)) / max(1, w) < 0.48:
        return rgba.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    return rgba


def sync_textures_ts():
    tp = os.path.join(ROOT, "src/game/engine/textures.ts")
    if not os.path.exists(tp):
        return ""
    ver = datetime.now().strftime("%Y%m%d%H%M%S")
    front_ids, back_ids = [], []
    for fn in sorted(os.listdir(OUT_DIR)):
        if not fn.endswith(".webp") or fn.startswith("char_") or fn == "door.webp":
            continue
        stem = fn[:-5]
        if stem.endswith("_back"):
            back_ids.append(stem[:-5])
        else:
            front_ids.append(stem)
    f_lines = "\n".join(f'  "{x}",' for x in front_ids)
    b_lines = "\n".join(f'  "{x}",' for x in back_ids)
    block = (
        "// AUTO-SYNC-SPRITES-START\n"
        f'export const SPRITE_ASSET_VERSION = "{ver}";\n\n'
        "/** Danh sách nội thất đã có ảnh 2D tách nền trong public/game/sprites/<id>.webp */\n"
        "export const SPRITE_FURNITURE_IDS = new Set<string>([\n"
        f"{f_lines}\n"
        "]);\n\n"
        "/** Danh sách nội thất có thêm góc mặt sau trong public/game/sprites/<id>_back.webp */\n"
        "export const SPRITE_FURNITURE_BACK_IDS = new Set<string>([\n"
        f"{b_lines}\n"
        "]);\n"
        "// AUTO-SYNC-SPRITES-END"
    )
    txt = open(tp, encoding="utf8").read()
    if "// AUTO-SYNC-SPRITES-START" in txt:
        txt = re.sub(r"// AUTO-SYNC-SPRITES-START[\s\S]*?// AUTO-SYNC-SPRITES-END", block, txt, count=1)
        open(tp, "w", encoding="utf8").write(txt)
    return ver


def cmd_slice(payload):
    os.makedirs(CACHE_DIR, exist_ok=True)
    dims_map = load_dims()
    kind = payload["kind"]
    key = payload["key"]
    files = payload["files"]
    layout = payload["layout"]
    slot_ids = payload.get("slotIds", [])

    crops = []
    if kind == "item" and len(files) == 2:
        # 2 file rieng biet: <id>.png va <id>_back.png
        for fp in files:
            crops.append(Image.open(fp).convert("RGBA"))
    else:
        im = Image.open(files[0]).convert("RGBA")
        w, h = im.size
        mx, my = int(w * 0.012), int(h * 0.012)
        if layout == "2x2":
            hw, hh = w // 2, h // 2
            crops = [
                im.crop((mx, my, hw - mx, hh - my)),
                im.crop((hw + mx, my, w - mx, hh - my)),
                im.crop((mx, hh + my, hw - mx, h - my)),
                im.crop((hw + mx, hh + my, w - mx, h - my)),
            ]
        elif layout == "1x2" and (w / max(1, h) >= 1.25):
            hw = w // 2
            crops = [
                im.crop((mx, my, hw - mx, h - my)),
                im.crop((hw + mx, my, w - mx, h - my)),
            ]
        else:
            crops = [im]

    out = []
    stamp = datetime.now().strftime("%H%M%S")
    for idx, cr in enumerate(crops):
        cleaned = crop_fit(remove_white_bg_floodfill(cr))
        item_id = slot_ids[idx] if idx < len(slot_ids) else ""
        if item_id:
            cleaned = auto_orient_2x1(cleaned, dims_map.get(item_id))
        cname = f"{kind}_{key}_{idx}_{stamp}.png"
        cpath = os.path.join(CACHE_DIR, cname)
        cleaned.save(cpath, "PNG")
        out.append({"idx": idx, "cacheFile": cname, "w": cleaned.width, "h": cleaned.height})

    print(json.dumps({"ok": True, "crops": out}))


def cmd_approve(payload):
    os.makedirs(OUT_DIR, exist_ok=True)
    saved = []
    for e in payload.get("entries", []):
        src = os.path.join(CACHE_DIR, os.path.basename(e["cacheFile"]))
        dest_name = os.path.basename(e["destFile"])
        if not os.path.exists(src) or not dest_name.endswith(".webp") or dest_name == "door.webp":
            continue
        im = Image.open(src).convert("RGBA")
        if e.get("flipH"):
            im = im.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        im.save(os.path.join(OUT_DIR, dest_name), "WEBP", quality=92, method=6)
        saved.append(dest_name)
    ver = sync_textures_ts()
    print(json.dumps({"ok": True, "saved": saved, "version": ver}))


def cmd_flip(payload):
    fn = os.path.basename(payload["file"])
    fp = os.path.join(OUT_DIR, fn)
    if not os.path.exists(fp):
        raise FileNotFoundError(fn)
    im = Image.open(fp).convert("RGBA").transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    im.save(fp, "WEBP", quality=92, method=6)
    ver = sync_textures_ts()
    print(json.dumps({"ok": True, "file": fn, "version": ver}))


def cmd_swap(payload):
    a = os.path.join(OUT_DIR, os.path.basename(payload["fileA"]))
    b = os.path.join(OUT_DIR, os.path.basename(payload["fileB"]))
    if not os.path.exists(a) or not os.path.exists(b):
        raise FileNotFoundError("Thieu file de trao")
    tmp = a + ".swap_tmp"
    os.rename(a, tmp)
    os.rename(b, a)
    os.rename(tmp, b)
    ver = sync_textures_ts()
    print(json.dumps({"ok": True, "version": ver}))


def cmd_delete(payload):
    os.makedirs(TRASH_DIR, exist_ok=True)
    fn = os.path.basename(payload["file"])
    fp = os.path.join(OUT_DIR, fn)
    if os.path.exists(fp):
        shutil.move(fp, os.path.join(TRASH_DIR, fn))
    ver = sync_textures_ts()
    print(json.dumps({"ok": True, "deleted": fn, "version": ver}))


def cmd_reset_non_starter(_payload):
    os.makedirs(TRASH_DIR, exist_ok=True)
    moved = []
    for fn in sorted(os.listdir(OUT_DIR)):
        if not fn.endswith(".webp") or fn.startswith("char_") or fn in STARTER_KEEP:
            continue
        shutil.move(os.path.join(OUT_DIR, fn), os.path.join(TRASH_DIR, fn))
        moved.append(fn)
    ver = sync_textures_ts()
    print(json.dumps({"ok": True, "movedCount": len(moved), "version": ver}))


if __name__ == "__main__":
    cmd = sys.argv[1]
    payload = json.loads(sys.stdin.read() or "{}")
    handlers = {
        "slice": cmd_slice,
        "approve": cmd_approve,
        "flip": cmd_flip,
        "swap": cmd_swap,
        "delete": cmd_delete,
        "reset_non_starter": cmd_reset_non_starter,
    }
    handlers[cmd](payload)
