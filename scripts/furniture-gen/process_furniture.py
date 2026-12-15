#!/usr/bin/env python3
"""
Cat anh 2x2 (hoac 1x2) trong scripts/furniture-gen/raw/f001.png -> public/game/sprites/{id}.webp & {id}_back.webp.
Su dung flood-fill tu vien ngoai de tach nen trang #FFFFFF sach ma khong lam thung cac chi tiet trang ben trong do vat.
"""
import json, os, sys
from collections import deque
from PIL import Image, ImageDraw

ROOT = os.getcwd()
GEN_DIR = os.path.join(ROOT, "scripts/furniture-gen")
RAW_DIR = os.path.join(GEN_DIR, "raw")
OUT_DIR = os.path.join(ROOT, "public/game/sprites")
MANIFEST = json.load(open(os.path.join(GEN_DIR, "manifest.json"), encoding="utf8"))

MAX_SIZE = 512
PAD_X = 2
PAD_TOP = 2
PAD_BOTTOM = 2


def find_raw_file(sheet_id: str):
    if not os.path.isdir(RAW_DIR):
        return None
    target = sheet_id.lower()
    for fname in os.listdir(RAW_DIR):
        stem, ext = os.path.splitext(fname)
        if stem.lower() == target and ext.lower() in (".png", ".jpg", ".jpeg", ".webp"):
            return os.path.join(RAW_DIR, fname)
    return None


def remove_white_bg_floodfill(im: Image.Image) -> Image.Image:
    """Tach nen trang noi lien voi vien ngoai + lam mem vien chong rang cua."""
    rgba = im.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()

    def is_bg_seed(r, g, b):
        return r >= 232 and g >= 232 and b >= 232 and (max(r, g, b) - min(r, g, b)) <= 24

    def is_bg_grow(r, g, b):
        return r >= 220 and g >= 220 and b >= 220 and (max(r, g, b) - min(r, g, b)) <= 32

    visited = bytearray(w * h)
    q = deque()

    for x in range(w):
        for y in (0, h - 1):
            r, g, b, a = px[x, y]
            if a == 0 or is_bg_seed(r, g, b):
                idx = y * w + x
                if not visited[idx]:
                    visited[idx] = 1
                    q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            r, g, b, a = px[x, y]
            if a == 0 or is_bg_seed(r, g, b):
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
                    if a == 0 or is_bg_grow(r, g, b):
                        visited[idx] = 1
                        q.append((nx, ny))

    # Lam mem vien 1px tiep giap nen trong suot de giam vien trang (halo)
    edge_updates = []
    for y in range(1, h - 1):
        for x in range(1, w - 1):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            if px[x - 1, y][3] == 0 or px[x + 1, y][3] == 0 or px[x, y - 1][3] == 0 or px[x, y + 1][3] == 0:
                lum = (r + g + b) / 3.0
                sat = max(r, g, b) - min(r, g, b)
                if lum > 205 and sat < 35:
                    new_a = max(0, min(255, int((242 - lum) / 42.0 * 255)))
                    edge_updates.append((x, y, (r, g, b, new_a)))
    for x, y, val in edge_updates:
        px[x, y] = val

    return rgba


def crop_and_fit(im: Image.Image) -> Image.Image:
    bbox = im.getbbox()
    if not bbox:
        return im
    cropped = im.crop(bbox)
    cw, ch = cropped.size
    inner_max = MAX_SIZE - PAD_X * 2
    scale = min(1.0, inner_max / max(cw, ch))
    nw = max(1, int(round(cw * scale)))
    nh = max(1, int(round(ch * scale)))
    if scale < 1.0:
        cropped = cropped.resize((nw, nh), Image.Resampling.LANCZOS)

    out_w = nw + PAD_X * 2
    out_h = nh + PAD_TOP + PAD_BOTTOM
    canvas = Image.new("RGBA", (out_w, out_h), (0, 0, 0, 0))
    canvas.paste(cropped, (PAD_X, PAD_TOP), cropped)
    return canvas


def split_sheet(im: Image.Image, layout: str):
    w, h = im.size
    mx = int(w * 0.015)
    my = int(h * 0.015)
    if layout == "1x2":
        hw = w // 2
        return {
            "TL": im.crop((mx, my, hw - mx, h - my)),
            "TR": im.crop((hw + mx, my, w - mx, h - my)),
        }
    hw, hh = w // 2, h // 2
    return {
        "TL": im.crop((mx, my, hw - mx, hh - my)),
        "TR": im.crop((hw + mx, my, w - mx, hh - my)),
        "BL": im.crop((mx, hh + my, hw - mx, h - my)),
        "BR": im.crop((hw + mx, hh + my, w - mx, h - my)),
    }



def load_furniture_dims():
    import subprocess as _sp
    js = (
        'const fs=require("fs"),vm=require("vm"),ts=require("typescript");'
        'const o=ts.transpileModule(fs.readFileSync("src/game/data/furniture.ts","utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;'
        'const s={exports:{},module:{exports:{}},require};s.module.exports=s.exports;vm.runInNewContext(o,s);'
        'const m={};for(const f of s.module.exports.FURNITURE_LIST)m[f.id]=[f.w,f.h];process.stdout.write(JSON.stringify(m));'
    )
    return json.loads(_sp.check_output(["node", "-e", js], text=True))

FURN_DIMS = load_furniture_dims()

def auto_orient_2x1(im: Image.Image, item_id: str) -> Image.Image:
    dims = FURN_DIMS.get(item_id)
    if not dims or dims[0] == dims[1]:
        return im
    rgba = im.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()
    band = max(4, int(h * 0.08))
    xs = [x for y in range(max(0, h - band), h) for x in range(w) if px[x, y][3] >= 120]
    if xs and (sum(xs) / len(xs)) / max(1, w) < 0.48:
        return rgba.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    return rgba

def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    processed = []
    for sheet in MANIFEST["sheets"]:
        raw_path = find_raw_file(sheet["sheetId"])
        if not raw_path:
            continue
        im = Image.open(raw_path).convert("RGBA")
        quads = split_sheet(im, sheet.get("layout", "2x2"))
        for slot in sheet["slots"]:
            qim = quads.get(slot["pos"])
            if qim is None or slot["id"] == "door":
                continue
            clean = auto_orient_2x1(crop_and_fit(remove_white_bg_floodfill(qim)), slot['id'])
            out_path = os.path.join(OUT_DIR, slot["file"])
            clean.save(out_path, "WEBP", quality=90, method=6)
            processed.append((slot["file"], clean))
        print(f"OK {sheet['sheetId']} -> {', '.join(s['file'] for s in sheet['slots'])}")

    if not processed:
        print("Chua tim thay file anh nao trong scripts/furniture-gen/raw/ (vi du: f001.png)")
        return

    # Tao anh preview kiem tra nhanh tat ca sprite vua cat
    cols = 6
    cell = 180
    rows = (len(processed) + cols - 1) // cols
    sheet_img = Image.new("RGB", (cols * cell, rows * cell), (236, 245, 224))
    draw = ImageDraw.Draw(sheet_img)
    for idx, (fname, sp) in enumerate(processed):
        r, c = divmod(idx, cols)
        x0, y0 = c * cell, r * cell
        draw.rectangle([x0, y0, x0 + cell - 1, y0 + cell - 1], outline=(190, 205, 175))
        thumb = sp.copy()
        thumb.thumbnail((cell - 20, cell - 34), Image.Resampling.LANCZOS)
        sheet_img.paste(thumb, (x0 + (cell - thumb.width) // 2, y0 + 6 + (cell - 34 - thumb.height)), thumb)
        draw.text((x0 + 6, y0 + cell - 20), fname[:24], fill=(40, 40, 40))

    preview_path = os.path.join(GEN_DIR, "preview_processed.jpg")
    sheet_img.save(preview_path, "JPEG", quality=88)
    print(f"\nXONG! Da xuat {len(processed)} sprite vao public/game/sprites/")
    print(f"Mo anh kiem tra chat luong: {preview_path}")
    sync_textures_ts()


if __name__ == "__main__":
    main()


def sync_textures_ts():
    import re as _re
    from datetime import datetime as _dt
    tp = os.path.join(ROOT, "src/game/engine/textures.ts")
    if not os.path.exists(tp):
        return
    ver = _dt.now().strftime("%Y%m%d%H%M%S")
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
        txt = _re.sub(r"// AUTO-SYNC-SPRITES-START[\s\S]*?// AUTO-SYNC-SPRITES-END", block, txt, count=1)
        open(tp, "w", encoding="utf8").write(txt)
        print(f"Da tu dong dong bo textures.ts (v={ver}, {len(front_ids)} front, {len(back_ids)} back)")
