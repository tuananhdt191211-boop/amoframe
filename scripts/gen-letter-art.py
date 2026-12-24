"""
Tạo hình trang trí cho thiệp thư tay (public/thiep-tay/*.webp):
  1. nhãn dán 3D: Fluent Emoji của Microsoft (MIT), lấy từ gói npm @lobehub/fluent-emoji-3d, thêm viền trắng cắt bế;
  2. hình dựng bằng code: cành thông, vòng thông, cành mai, cành đào, quả châu, bông tuyết, giấy vụn, pháo hoa, sao.

Chạy:  npm pack @lobehub/fluent-emoji-3d && tar xzf lobehub-*.tgz -C /tmp/fluent
       python3 scripts/gen-letter-art.py /tmp/fluent/package/assets [tên nhãn dán hoặc canh-phuong ...]
Có tên thì chỉ tạo những hình đó; không có thì tạo lại tất cả.
File được cache 30 ngày: đổi hình thì đặt tên mới.
"""
import functools, math, os, random, sys
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageEnhance

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
OUT = os.path.join(ROOT, "public", "thiep-tay")
HOA = os.path.join(ROOT, "public", "hoa")
os.makedirs(OUT, exist_ok=True)

STICKERS = {
    "cay-thong": "1f384", "ong-gia-noel": "1f385", "nguoi-tuyet": "26c4", "bong-tuyet-3d": "2744-fe0f", "tuan-loc": "1f98c", "hop-qua": "1f381",
    "chuong": "1f514", "ngoi-sao": "1f31f", "nen": "1f56f-fe0f", "tat": "1f9e6", "banh-quy": "1f36a", "nha": "1f3e0", "khan-len": "1f9e3",
    "banh-lat": "1f370", "banh-kem": "1f382", "cupcake": "1f9c1", "bong-bay": "1f388", "phao-giay": "1f389", "keo-mut": "1f36d", "keo": "1f36c",
    "gau-bong": "1f9f8", "vuong-mien": "1f451", "cung-ly": "1f942", "long-den": "1f3ee", "phao": "1f9e8", "quyt": "1f34a", "de": "1f410",
    "thu-tim": "1f48c", "hai-tim": "1f495", "tim-lap-lanh": "1f496", "tim-mui-ten": "1f498", "tim-no": "1f49d", "tim": "2764-fe0f",
    "hoa-hong": "1f339", "tulip-3d": "1f337", "hoa-anh-dao": "1f338", "hoa-cuc": "1f33c", "bo-hoa": "1f490", "huong-duong": "1f33b",
    "nhan": "1f48d", "no": "1f380", "buom": "1f98b", "bo-cau": "1f54a-fe0f", "trang": "1f319", "cau-vong": "1f308", "may": "2601-fe0f",
    "ca-phe": "2615", "so-co-la": "1f36b", "dau-tay": "1f353", "cherry": "1f352", "nu-hon": "1f48b", "meo": "1f431", "tho": "1f430", "gau": "1f43b",
    "ga-con": "1f425", "thien-nga": "1f9a2", "canh-cut": "1f427", "not-nhac": "1f3b6", "may-anh": "1f4f7", "thung-thu": "1f4ee", "but-may": "1f58b-fe0f",
    "sach": "1f4d6", "vay": "1f457", "son": "1f484", "tui-xach": "1f45c", "co-bon-la": "1f340", "la": "1f33f", "tra": "1f375", "may-bay": "2708-fe0f",
    "xe-dap": "1f6b2", "vong-quay": "1f3a1", "ten-lua": "1f680", "chia-khoa": "1f511", "xe-may": "1f6f5", "kem": "1f368", "tra-sua": "1f9cb",
    "rai-ca": "1f9a6", "tai-nghe": "1f3a7", "hong-hac": "1f9a9", "dua-hau": "1f349", "sen-3d": "1fab7", "am-tra": "1fad6",
    "mu-tot-nghiep": "1f393", "truong-hoc": "1f3eb", "chong-sach": "1f4da", "ba-lo": "1f392", "but-chi": "270f-fe0f", "bang-khen": "1f4dc",
    "huy-chuong": "1f3c5", "cup-vang": "1f3c6", "ghi-ta": "1f3b8", "bong-ro": "1f3c0", "thuoc-ke": "1f4d0", "co-cu-nhan": "1f469-200d-1f393",
    "cau-cu-nhan": "1f468-200d-1f393", "ghim": "1f4cc", "la-phong": "1f341", "bang-hinh": "1f4fc", "cuon-phim": "1f39e-fe0f", "luu-but": "1f4dd",
}


def save(img, name, size=None, q=84):
    if size:
        img.thumbnail((size, size), Image.LANCZOS)
    img.save(os.path.join(OUT, name + ".webp"), quality=q, method=6)


def sticker(src, name):
    im = Image.open(src).convert("RGBA")
    pad = 14
    c = Image.new("RGBA", (im.width + pad * 2, im.height + pad * 2))
    c.alpha_composite(im, (pad, pad))
    a = c.getchannel("A").point(lambda v: 255 if v > 90 else 0)
    # Viền trắng: nở vùng có hình ra ~8px rồi làm mịn mép
    big = a.filter(ImageFilter.MaxFilter(15)).filter(ImageFilter.GaussianBlur(2.2)).point(lambda v: max(0, min(255, (v - 96) * 4)))
    out = Image.new("RGBA", c.size, (255, 255, 255, 0))
    out.paste((255, 253, 250, 255), (0, 0), big)
    out.alpha_composite(c)
    out = out.crop(out.getchannel("A").getbbox())
    save(out, name)


# ---------- Dựng bằng code (vẽ ở kích thước gấp đôi rồi thu nhỏ) ----------
R = random.Random(8)


def lerp(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


def needles(d, x0, y0, ang, length, dense, col0, col1, nl):
    """Một nhánh thông: thân cong nhẹ, lá kim hai bên, lá trên sáng hơn lá dưới"""
    pts, x, y, a = [], x0, y0, ang
    bend = R.uniform(-0.25, 0.25)
    n = int(length / 4)
    for i in range(n):
        pts.append((x, y, a))
        x += math.cos(a) * 4
        y += math.sin(a) * 4
        a += bend / n
    d.line([(p[0], p[1]) for p in pts], fill=(92, 66, 44, 255), width=6, joint="curve")
    for i, (px, py, pa) in enumerate(pts):
        t = i / max(1, n - 1)
        l = nl * (0.75 + 0.35 * math.sin(math.pi * min(1, t * 1.1 + 0.15)))
        for side in (-1, 1):
            for _ in range(dense):
                sp = pa + side * R.uniform(0.35, 0.95)
                ll = l * R.uniform(0.75, 1.1)
                c = lerp(col0, col1, R.random() ** 1.3)
                d.line([(px, py), (px + math.cos(sp) * ll, py + math.sin(sp) * ll)], fill=c + (255,), width=R.choice((2, 3, 3)))
    tip = pts[-1]
    for _ in range(14):
        sp = tip[2] + R.uniform(-0.6, 0.6)
        d.line([(tip[0], tip[1]), (tip[0] + math.cos(sp) * nl * 0.8, tip[1] + math.sin(sp) * nl * 0.8)], fill=lerp(col0, col1, 0.8) + (255,), width=3)
    return pts


def ball(size, base, hi=(255, 255, 255), dark=0.35):
    """Dựng một lần cho mỗi màu rồi thu nhỏ"""
    return ball_hd(base, hi, dark).resize((size, size), Image.LANCZOS)


@functools.lru_cache(None)
def ball_hd(base, hi, dark):
    """Khối cầu bóng: sáng lệch trên trái, tối viền dưới, chấm phản chiếu"""
    s = 330
    im = Image.new("RGBA", (s, s))
    px = im.load()
    r = s / 2 - 1
    for j in range(s):
        for i in range(s):
            dx, dy = (i - s / 2) / r, (j - s / 2) / r
            q = dx * dx + dy * dy
            if q > 1:
                continue
            z = math.sqrt(1 - q)
            diff = max(0, -0.45 * dx - 0.6 * dy + 0.66 * z)
            spec = max(0, -0.38 * dx - 0.5 * dy + 0.78 * z) ** 38
            k = dark + (1 - dark) * diff
            edge = min(1, (1 - math.sqrt(q)) * r)
            c = [min(255, int(base[t] * k * 1.12 + hi[t] * spec * 0.9)) for t in range(3)]
            px[i, j] = (*c, int(255 * edge))
    return im


def fir(name, w, h, stems, berries=0, balls=()):
    im = Image.new("RGBA", (w, h))
    # Dây treo quả châu nằm sau lá
    for x, y, s, _ in balls:
        ImageDraw.Draw(im).line([(x + s / 2, y - 260), (x + s / 2, y + 8)], fill=(190, 150, 80, 255), width=4)
    for col0, col1, shade in (((18, 52, 38), (36, 84, 58), 1), ((34, 86, 58), (112, 158, 104), 0)):
        layer = Image.new("RGBA", (w, h))
        d = ImageDraw.Draw(layer)
        for x, y, a, l in stems:
            j = R.uniform(-0.12, 0.12) if shade else 0
            needles(d, x, y, a + j, l * (0.92 if shade else 1), 1, col0, col1, 58)
        if shade:
            layer = layer.filter(ImageFilter.GaussianBlur(1.2))
        im.alpha_composite(layer)
    spots = []
    for x, y, a, l in stems:
        for _ in range(berries):
            t = R.uniform(0.02, 0.55)
            spots.append((x + math.cos(a) * l * t + R.uniform(-22, 22), y + math.sin(a) * l * t + R.uniform(-22, 22)))
    for x, y in spots:
        s = R.randint(26, 38)
        b = ball(s, (196, 28, 38))
        im.alpha_composite(b, (max(0, min(w - s, int(x - s / 2))), max(0, min(h - s, int(y - s / 2)))))
    for x, y, s, col in balls:
        cap = ball(int(s * 0.26), (212, 170, 90))
        im.alpha_composite(cap, (int(x + s * 0.37), int(y - s * 0.13)))
        im.alpha_composite(ball(s, col), (x, y))
    im = im.crop(im.getchannel("A").getbbox())
    save(im, name, 640)


def branch(name, flower, tint=None, n=15, seed=3):
    """Cành mai / đào: cành khẳng khiu tách nhánh, gắn hoa thật (ảnh public/hoa) thu nhỏ, thêm nụ"""
    r = random.Random(seed)
    W, H = 1240, 1000
    im = Image.new("RGBA", (W, H))
    d = ImageDraw.Draw(im)
    nodes, side = [], [1]

    def grow(x, y, a, l, w, depth):
        steps = int(l / 14)
        for i in range(steps):
            nx, ny = x + math.cos(a) * 14, y + math.sin(a) * 14
            ww = max(3, w * (1 - 0.6 * i / steps))
            d.line([(x, y), (nx, ny)], fill=(74, 50, 38, 255), width=int(ww))
            d.line([(x - 1, y - ww * 0.22), (nx - 1, ny - ww * 0.22)], fill=(124, 92, 70, 255), width=max(1, int(ww * 0.25)))
            x, y = nx, ny
            a += r.uniform(-0.16, 0.16)
            if i > 2 and i % 3 == 0:
                nodes.append((x, y, depth))
            if depth < 2 and i > 3 and i % 7 == 0:
                side[0] = -side[0]
                grow(x, y, a + side[0] * r.uniform(0.45, 0.8), l * r.uniform(0.38, 0.55), ww * 0.65, depth + 1)
        nodes.append((x, y, 3))

    grow(10, 190, 0.3, 1050, 26, 0)
    fl = Image.open(os.path.join(HOA, flower + ".webp")).convert("RGBA")
    if tint:
        al = fl.getchannel("A")
        g = ImageEnhance.Contrast(fl.convert("L")).enhance(1.15)
        lo, mid, hi = tint
        lut = [[], [], []]
        for v in range(256):
            t = v / 255
            c = lerp(lo, mid, t / 0.55) if t < 0.55 else lerp(mid, hi, (t - 0.55) / 0.45)
            for k in range(3):
                lut[k].append(c[k])
        fl = Image.merge("RGBA", (*[g.point(lut[k]) for k in range(3)], al))
    r.shuffle(nodes)
    for i, (x, y, dep) in enumerate(nodes[: n * 2]):
        if i >= n or dep == 3 and r.random() < 0.4:
            col = tint[1] if tint else (226, 88, 128)
            for _ in range(2):
                s = r.randint(24, 40)
                bx, by = int(x + r.uniform(-24, 24)), int(y + r.uniform(-24, 24))
                if 0 < bx < W - s and 0 < by < H - s:
                    im.alpha_composite(ball(s, col, dark=0.55), (bx, by))
            continue
        s = r.randint(105, 190)
        f = fl.resize((s, int(s * fl.height / fl.width)), Image.LANCZOS).rotate(r.uniform(0, 360), expand=True, resample=Image.BICUBIC)
        px, py = int(x - f.width / 2), int(y - f.height / 2)
        pad = 16
        sh = Image.new("L", (f.width + pad * 2, f.height + pad * 2))
        sh.paste(f.getchannel("A").point(lambda v: v // 4), (pad, pad))
        shade = Image.new("RGBA", sh.size, (50, 25, 20, 0))
        shade.putalpha(sh.filter(ImageFilter.GaussianBlur(7)))
        for layer, x0, y0 in ((shade, px - pad + 5, py - pad + 10), (f, px, py)):
            cut = (max(0, -x0), max(0, -y0), min(layer.width, W - x0), min(layer.height, H - y0))
            if cut[0] < cut[2] and cut[1] < cut[3]:
                im.alpha_composite(layer.crop(cut), (x0 + cut[0], y0 + cut[1]))
    im = im.crop(im.getchannel("A").getbbox())
    save(im, name, 640)


def poinciana(name, seed=5):
    """Cành phượng: lá kép lông chim xanh, từng chùm hoa đỏ cam (hoa thật trong public/hoa nhuộm màu) và nụ"""
    r = random.Random(seed)
    W, H = 1240, 1040
    im = Image.new("RGBA", (W, H))

    def leaf(d, x, y, a, l, shade):
        """Một lá: gân cong, hai hàng lá chét nhỏ dần về ngọn"""
        n, bend = int(l / 15), r.uniform(-0.35, 0.35)
        for i in range(n):
            t = i / n
            nx, ny = x + math.cos(a) * 15, y + math.sin(a) * 15
            d.line([(x, y), (nx, ny)], fill=(96, 118, 58, 255), width=4)
            q = 50 * math.sin(math.pi * min(1, 0.25 + t * 0.72))
            for side in (-1, 1):
                b = a + side * 1.18
                ex, ey = nx + math.cos(b) * q, ny + math.sin(b) * q
                ox, oy = -math.sin(b) * 5.5, math.cos(b) * 5.5
                mx, my = (nx + ex) / 2, (ny + ey) / 2
                c = lerp((44, 92, 48), (128, 172, 84), r.random() * 0.6 + (0 if shade else 0.3))
                d.polygon([(nx, ny), (mx + ox, my + oy), (ex, ey), (mx - ox, my - oy)], fill=c + (255,))
            x, y, a = nx, ny, a + bend / n

    d = ImageDraw.Draw(im)
    stem, x, y, a = [], 0, 150, 0.42
    for _ in range(62):
        stem.append((x, y, a))
        x, y, a = x + math.cos(a) * 14, y + math.sin(a) * 14, a - 0.0045
    for k, (sx, sy, sa) in enumerate(stem[4::5]):
        side = 1 if k % 2 else -1
        leaf(d, sx, sy, sa + side * r.uniform(0.55, 0.95), r.uniform(300, 430) * (1 - k * 0.03), k % 3 == 0)
    leaf(d, *stem[-1], 330, False)
    for i in range(len(stem) - 1):
        d.line([stem[i][:2], stem[i + 1][:2]], fill=(98, 72, 48, 255), width=int(20 - i * 0.22))
    fl = Image.open(os.path.join(HOA, "peach-blossom.webp")).convert("RGBA")
    g = ImageEnhance.Contrast(fl.convert("L")).enhance(1.2)
    dark, mid, light = (134, 14, 12), (226, 52, 28), (255, 168, 96)
    lut = [[lerp(dark, mid, v / 140)[k] if v < 140 else lerp(mid, light, (v - 140) / 115)[k] for v in range(256)] for k in range(3)]
    red = Image.merge("RGBA", (*[g.point(lut[k]) for k in range(3)], fl.getchannel("A")))
    spots = []
    for cx, cy, n, R0 in ((170, 250, 9, 135), (480, 370, 9, 135), (800, 440, 6, 105)):
        for i in range(n):
            t, rr = i * 2.4, R0 * math.sqrt(i / n)
            spots.append((cx + math.cos(t) * rr, cy + math.sin(t) * rr * 0.85, r.randint(120, 185)))
    for cx, cy in ((930, 500), (640, 440), (330, 340)):
        for _ in range(4):
            s = r.randint(28, 46)
            im.alpha_composite(ball(s, (208, 40, 26), dark=0.5), (int(cx + r.uniform(-24, 24)), int(cy + r.uniform(-24, 24))))
    r.shuffle(spots)
    for x, y, s in spots:
        f = red.resize((s, int(s * red.height / red.width)), Image.LANCZOS).rotate(r.uniform(0, 360), expand=True, resample=Image.BICUBIC)
        px, py, pad = max(20, int(x - f.width / 2)), max(20, int(y - f.height / 2)), 16
        sh = Image.new("L", (f.width + pad * 2, f.height + pad * 2))
        sh.paste(f.getchannel("A").point(lambda v: v // 3), (pad, pad))
        shade = Image.new("RGBA", sh.size, (50, 14, 10, 0))
        shade.putalpha(sh.filter(ImageFilter.GaussianBlur(7)))
        im.alpha_composite(shade, (px - pad + 5, py - pad + 10))
        im.alpha_composite(f, (px, py))
    save(im.crop(im.getchannel("A").getbbox()), name, 640)


GOLD = ((150, 104, 44), (214, 170, 92), (250, 226, 160))


def foil(size):
    """Tấm nhũ vàng: gợn sáng ngẫu nhiên, dùng làm chất liệu cho mặt nạ"""
    n = Image.effect_noise((size // 10, size // 10), 90).resize((size, size), Image.BICUBIC).filter(ImageFilter.GaussianBlur(5))
    n = ImageEnhance.Contrast(n).enhance(2.2)
    lut = [[], [], []]
    for v in range(256):
        t = v / 255
        c = lerp(GOLD[0], GOLD[1], t * 2) if t < 0.5 else lerp(GOLD[1], GOLD[2], t * 2 - 1)
        for k in range(3):
            lut[k].append(c[k])
    return Image.merge("RGB", [n.point(lut[k]) for k in range(3)])


def masked(name, draw, size=1000, fill=None, out=520):
    m = Image.new("L", (size, size))
    draw(ImageDraw.Draw(m), size)
    base = fill if fill else foil(size)
    if isinstance(base, tuple):
        base = Image.new("RGB", (size, size), base)
    im = base.convert("RGBA")
    im.putalpha(m)
    save(im.crop(im.getchannel("A").getbbox()), name, out)


def star_pts(cx, cy, r1, r2, n, rot=-math.pi / 2):
    return [(cx + (r1 if i % 2 == 0 else r2) * math.cos(rot + math.pi * i / n), cy + (r1 if i % 2 == 0 else r2) * math.sin(rot + math.pi * i / n)) for i in range(n * 2)]


def d_stars(d, s):
    for x, y, r in ((500, 420, 210), (190, 250, 90), (820, 180, 110), (250, 700, 120), (760, 740, 80), (520, 860, 55), (900, 480, 45), (90, 500, 40)):
        d.polygon(star_pts(x, y, r, r * 0.22, 4), fill=255)


def heart_poly(cx, cy, r, rot=0.0):
    p = []
    for i in range(80):
        t = 2 * math.pi * i / 80
        x = 16 * math.sin(t) ** 3 / 17
        y = -(13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)) / 17
        p.append((cx + r * (x * math.cos(rot) - y * math.sin(rot)), cy + r * (x * math.sin(rot) + y * math.cos(rot))))
    return p


def d_hearts(d, s):
    for x, y, r, a in ((480, 480, 230, -0.15), (170, 220, 95, 0.3), (800, 230, 120, 0.25), (820, 720, 90, -0.3), (210, 780, 110, -0.2)):
        d.line(heart_poly(x, y, r, a) + heart_poly(x, y, r, a)[:2], fill=255, width=14 if r > 100 else 10, joint="curve")


def d_flake(d, s):
    c = s / 2
    for k in range(6):
        a = math.pi / 3 * k - math.pi / 2
        ex, ey = c + math.cos(a) * 460, c + math.sin(a) * 460
        d.line([(c, c), (ex, ey)], fill=255, width=20)
        for t, l in ((0.34, 90), (0.55, 150), (0.78, 95)):
            bx, by = c + math.cos(a) * 460 * t, c + math.sin(a) * 460 * t
            for sd in (-1, 1):
                b = a + sd * math.pi / 3.2
                d.line([(bx, by), (bx + math.cos(b) * l, by + math.sin(b) * l)], fill=255, width=16)
        d.ellipse([ex - 20, ey - 20, ex + 20, ey + 20], fill=255)
    d.polygon(star_pts(c, c, 80, 40, 6), fill=255)


def d_firework(d, s):
    rr = random.Random(5)
    for cx, cy, R0, n in ((420, 440, 390, 34), (800, 760, 190, 22), (820, 180, 150, 18)):
        for k in range(n):
            a = 2 * math.pi * k / n + rr.uniform(-0.05, 0.05)
            r0, r1 = R0 * rr.uniform(0.18, 0.32), R0 * rr.uniform(0.78, 1)
            steps = 14
            for i in range(steps):
                t0 = r0 + (r1 - r0) * i / steps
                t1 = r0 + (r1 - r0) * (i + 0.72) / steps
                sag = (t1 / R0) ** 2 * R0 * 0.07
                w = max(2, int(9 * i / steps + 2))
                d.line([(cx + math.cos(a) * t0, cy + math.sin(a) * t0 + sag), (cx + math.cos(a) * t1, cy + math.sin(a) * t1 + sag)], fill=255, width=w)
            ex, ey = cx + math.cos(a) * r1, cy + math.sin(a) * r1 + R0 * 0.07
            d.ellipse([ex - 9, ey - 9, ex + 9, ey + 9], fill=255)


def d_laurel(d, s):
    for sd in (-1, 1):
        pts = []
        for i in range(60):
            t = i / 59
            a = math.pi / 2 + sd * (0.12 + t * 2.35)
            pts.append((500 + 400 * math.cos(a), 480 + 400 * math.sin(a), a))
        d.line([(x, y) for x, y, _ in pts], fill=255, width=7)
        for i in range(4, 60, 5):
            x, y, a = pts[i]
            for o in (-1, 1):
                la = a + sd * math.pi / 2 + o * 0.62
                L_ = 78 * (1 - 0.35 * i / 60)
                ex, ey = x + math.cos(la) * L_, y + math.sin(la) * L_
                nx, ny = -math.sin(la) * L_ * 0.2, math.cos(la) * L_ * 0.2
                mx, my = (x + ex) / 2, (y + ey) / 2
                d.polygon([(x, y), (mx + nx, my + ny), (ex, ey), (mx - nx, my - ny)], fill=255)


def confetti(name, cols):
    rr = random.Random(11)
    im = Image.new("RGBA", (1100, 520))
    for _ in range(95):
        w, h = rr.randint(12, 30), rr.randint(8, 46)
        p = Image.new("RGBA", (w, h), (*rr.choice(cols), 255))
        if rr.random() < 0.4:
            p = Image.new("RGBA", (h, h))
            ImageDraw.Draw(p).ellipse([0, 0, h - 1, h - 1], fill=(*rr.choice(cols), 255))
        p = p.rotate(rr.uniform(0, 360), expand=True, resample=Image.BICUBIC)
        # Dày ở trên, thưa dần xuống dưới
        im.alpha_composite(p, (rr.randint(0, 1040), int(440 * rr.random() ** 1.9)))
    save(im, name, 760)


def main(assets, only=()):
    if only:
        for name in only:
            if name == "canh-phuong":
                poinciana(name)
            else:
                sticker(os.path.join(assets, STICKERS[name] + ".webp"), name)
        return
    if assets:
        for name, code in STICKERS.items():
            sticker(os.path.join(assets, code + ".webp"), name)
    down, pi = math.pi / 2, math.pi
    fir("canh-thong", 1200, 900, [(40, 80, 0.45, 820), (60, 60, 0.05, 620), (40, 90, 0.95, 560), (300, 200, -0.1, 420), (320, 260, 1.05, 380)], berries=3)
    fir("thong-qua-chau", 1300, 1000, [(30, 60, 0.35, 900), (40, 40, 0.02, 700), (30, 80, 0.85, 560), (420, 180, 0.9, 340), (520, 170, -0.05, 420)], berries=2,
        balls=((330, 420, 190, (176, 22, 34)), (640, 500, 150, (206, 160, 78)), (110, 520, 130, (214, 214, 220))))
    fir("day-thong", 1900, 560, [(950, 70, 0.12, 860), (950, 70, pi - 0.12, 860), (950, 90, 0.42, 560), (950, 90, pi - 0.42, 560), (560, 150, down + 0.3, 200), (1340, 150, down - 0.3, 200), (950, 90, down, 210)], berries=3)
    branch("canh-dao", "peach-blossom", n=30, seed=4)
    branch("canh-mai", "peach-blossom", tint=((176, 96, 8), (250, 190, 24), (255, 243, 160)), n=30, seed=9)
    poinciana("canh-phuong")
    for n, col in (("chau-do", (190, 24, 36)), ("chau-vang", (212, 164, 78)), ("chau-xanh", (28, 104, 76)), ("chau-bac", (205, 210, 220))):
        b = Image.new("RGBA", (340, 400))
        dd = ImageDraw.Draw(b)
        dd.ellipse([150, 4, 190, 54], outline=(176, 132, 62, 255), width=6)
        dd.rounded_rectangle([136, 42, 204, 84], 8, fill=(206, 160, 82, 255))
        b.alpha_composite(ball(330, col), (5, 66))
        save(b, n, 260)
    masked("sao-vang", d_stars)
    masked("tim-vang", d_hearts)
    masked("tuyet-bac", d_flake, fill=(196, 212, 228), out=360)
    masked("tuyet-vang", d_flake, out=360)
    masked("phao-hoa", d_firework, out=640)
    masked("nguyet-que", d_laurel, out=520)
    confetti("giay-vun", [(232, 92, 120), (246, 190, 84), (96, 176, 172), (120, 134, 214), (250, 224, 214)])
    confetti("giay-vun-vang", [(214, 170, 92), (240, 212, 140), (176, 126, 58), (250, 236, 208)])


main(sys.argv[1] if len(sys.argv) > 1 else None, sys.argv[2:])
