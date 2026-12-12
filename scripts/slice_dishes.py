import glob, os
from collections import deque
from PIL import Image

SRC_DIR = "raw_assets/dishes"
OUT_DIR = "public/game/sprites/dishes"
os.makedirs(OUT_DIR, exist_ok=True)

SHEETS_3X3 = {
    "dishes_01": [
        "banh_mi_op_la", "xoi_xeo", "pho_bo",
        "pho_ga", "bun_cha", "banh_mi_thit_nuong",
        "com_tam", "com_ga_hoi_an", "banh_cuon_cha",
    ],
    "dishes_02": [
        "goi_cuon", "bun_dau_mam_tom", "mi_quang",
        "banh_xeo", "banh_da_cua", "cao_lau",
        "bun_bo_hue", "ca_ri_ga", "cha_ca_la_vong",
    ],
    "dishes_03": [
        "lau_hai_san", "muc_nuong_sa_te", "hu_tieu_nam_vang",
        "bo_kho_banh_mi", "ca_kho_to", "cua_rang_me",
        "onigiri_ca_hoi", "takoyaki", "ramen_tonkotsu",
    ],
    "dishes_04": [
        "udon_tempura", "gyudon_bo", "katsudon",
        "sushi_ca_hoi", "sashimi_ca_ngu", "unagi_don",
        "sukiyaki_bo", "wagyu_teppanyaki", "omakase_thuyen",
    ],
    "dishes_05": [
        "kimbap_cuon", "tokbokki_cay", "mi_tuong_den",
        "bibimbap", "ga_ran_sot_cay", "canh_kim_chi",
        "tokbokki_pho_mai", "ba_chi_nuong_han", "ga_ham_sam",
    ],
    "dishes_06": [
        "cua_ngam_tuong", "ha_cao_tom", "com_chien_duong_chau",
        "mi_van_than", "dau_hu_tu_xuyen", "ga_kung_pao",
        "tieu_long_bao", "vit_quay_bac_kinh", "lau_tu_xuyen",
    ],
    "dishes_07": [
        "dimsum_hoang_gia", "tom_hum_sot_xo", "som_tum",
        "pad_thai", "com_chien_dua", "ca_ri_xanh_thai",
        "tom_yum", "xoi_xoai_thai", "suon_cay_thai",
    ],
    "dishes_08": [
        "cua_sot_ca_ri_thai", "mi_y_sot_bo", "sup_bi_do_kem",
        "pizza_margherita", "pasta_carbonara", "lasagna_bo",
        "risotto_nam", "pizza_hai_san", "ca_hoi_sot_bo",
    ],
    "dishes_09": [
        "bo_bit_tet", "bo_ham_ruou_vang", "tom_hum_pho_mai",
        "uc_vit_sot_cam", "risotto_truffle", "beef_wellington",
        "khoai_tay_chien", "hotdog_my", "burger_bo_pho_mai",
    ],
    "dishes_10": [
        "salad_ca_hoi_bo", "fish_and_chips", "suon_nuong_bbq",
        "mac_and_cheese", "tom_hum_bo_toi", "tra_chanh_huong_duong",
        "ca_phe_sua_da", "ca_phe_trung", "tra_dao_cam_sa",
    ],
    "dishes_11": [
        "sinh_to_bo_sap", "matcha_latte", "tra_sua_tran_chau",
        "cappuccino_y", "chocolate_nong", "cocktail_dau_tay",
        "banh_flan", "che_dau_xanh", "che_thai",
    ],
    "dishes_12": [
        "banh_croissant", "pancake_mat_ong", "che_khuc_bach",
        "mochi_matcha", "panna_cotta", "bingsu_xoai",
        "tiramisu_ca_phe", "cheesecake_dau", "banh_lava_socola",
    ],
}

SHEET_DRINKS_3X2 = {
    "drinks_energy": [
        "nuoc_loc", "tra_chanh", "ca_phe_sua_da",
        "sinh_to_bo", "tra_sua_full", "tang_luc",
    ],
}

def remove_bg_and_soft_shadow(img: Image.Image, size: int = 192) -> Image.Image:
    rgba = img.convert("RGBA")
    px = rgba.load()
    w, h = rgba.size
    visited = [[False] * w for _ in range(h)]
    q = deque()

    # Nền trắng + vùng bóng đổ xám rất nhạt ngoài mép đĩa
    def is_outer_bg(r, g, b, a):
        if a == 0:
            return True
        mn, mx = min(r, g, b), max(r, g, b)
        return mn >= 216 and (mx - mn) <= 13

    for x in range(w):
        for y in (0, h - 1):
            if is_outer_bg(*px[x, y]):
                visited[y][x] = True
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            if not visited[y][x] and is_outer_bg(*px[x, y]):
                visited[y][x] = True
                q.append((x, y))

    while q:
        x, y = q.popleft()
        px[x, y] = (0, 0, 0, 0)
        for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
            if 0 <= nx < w and 0 <= ny < h and not visited[ny][nx]:
                if is_outer_bg(*px[nx, ny]):
                    visited[ny][nx] = True
                    q.append((nx, ny))

    # Làm mềm viền bóng xám sát đáy đĩa (3 lớp pixel ngoài cùng)
    for _ in range(3):
        to_soften = []
        for y in range(1, h - 1):
            for x in range(1, w - 1):
                r, g, b, a = px[x, y]
                if a == 0:
                    continue
                mn, mx = min(r, g, b), max(r, g, b)
                if mn >= 180 and (mx - mn) <= 14:
                    if any(px[nx, ny][3] < 40 for nx, ny in ((x+1,y),(x-1,y),(x,y+1),(x,y-1))):
                        avg = (r + g + b) // 3
                        new_a = max(0, min(a, int((222 - avg) * 4.5)))
                        to_soften.append((x, y, r, g, b, new_a))
        for x, y, r, g, b, na in to_soften:
            px[x, y] = (0, 0, 0, 0) if na < 18 else (r, g, b, na)

    # Cắt gọn theo bounding box phần đặc (alpha > 35) rồi căn giữa vào khung vuông
    alpha_mask = rgba.getchannel("A").point(lambda v: 255 if v > 35 else 0)
    bbox = alpha_mask.getbbox()
    if bbox:
        pad = 4
        rgba = rgba.crop((
            max(0, bbox[0] - pad),
            max(0, bbox[1] - pad),
            min(w, bbox[2] + pad),
            min(h, bbox[3] + pad),
        ))

    inner = int(size * 0.90)
    rgba.thumbnail((inner, inner), Image.Resampling.LANCZOS)
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    ox = (size - rgba.size[0]) // 2
    oy = (size - rgba.size[1]) // 2
    canvas.paste(rgba, (ox, oy), rgba)
    return canvas

def process_sheet(prefix: str, cols: int, rows: int, names: list[str]) -> int:
    matches = sorted(glob.glob(os.path.join(SRC_DIR, f"{prefix}.*")))
    if not matches:
        print(f"Bo qua (chua thay): {SRC_DIR}/{prefix}.*")
        return 0
    im = Image.open(matches[0]).convert("RGBA")
    w, h = im.size
    # Che trắng góc dưới-phải (~7%) để bỏ dấu sao mờ trước khi cắt ô cuối
    px = im.load()
    for y in range(int(h * 0.93), h):
        for x in range(int(w * 0.93), w):
            px[x, y] = (255, 255, 255, 255)

    cw, ch = w / cols, h / rows
    count = 0
    for idx, name in enumerate(names):
        r, c = divmod(idx, cols)
        cell = im.crop((int(c * cw), int(r * ch), int((c + 1) * cw), int((r + 1) * ch)))
        out_img = remove_bg_and_soft_shadow(cell, size=192)
        out_path = os.path.join(OUT_DIR, f"{name}.webp")
        out_img.save(out_path, "WEBP", quality=88, method=6)
        count += 1
    print(f"OK {prefix} -> da xuat {count} mon")
    return count

total = 0
for k, names in SHEETS_3X3.items():
    total += process_sheet(k, 3, 3, names)
for k, names in SHEET_DRINKS_3X2.items():
    total += process_sheet(k, 3, 2, names)

print(f"\n>>> HOAN TAT! Tong file .webp trong {OUT_DIR}:", len(glob.glob(os.path.join(OUT_DIR, "*.webp"))))
