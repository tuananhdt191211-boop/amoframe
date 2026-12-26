"""
Các kiểu thiệp giấy mở bằng bản lề (PhotoOpening): --kind gate (hai cánh), heart (hai cánh, trái tim xếp lớp), book (sách
bìa vải), fold (gập đôi, đai lụa), letter (thư gấp ba, giấy mép xé). Cách chạy như render-scroll.py.
"""
import sys

KIND = "gate"
if "--kind" in sys.argv:
    i = sys.argv.index("--kind")
    KIND = sys.argv[i + 1]
    del sys.argv[i : i + 2]
from blender_kit import *  # noqa: E402,F403

DUR = {"gate": 3.6, "heart": 3.6, "book": 3.4, "fold": 3.6, "letter": 3.8}[KIND]
W2, H2 = {"gate": (5.9, 7.6), "heart": (5.9, 7.6), "book": (5.6, 7.7), "fold": (6.0, 7.4), "letter": (6.1, 7.9)}[KIND]
M_COVER = material("cover", (0.36,) * 3, 0.9, "paper.png", 5, 0.9, 0.03, extra_noise=0.012)
M_INNER = material("inner", (0.62,) * 3, 0.9, "paper.png", 5, 0.9, 0.03)
M_CARD = material("card", (0.80,) * 3, 0.94, "paper.png", 5, 1.0, 0.04, extra_noise=0.012)
wax = wax_material((0.12,) * 3)
mark(M_COVER, (1, 0, 0)), mark(M_INNER, (0, 1, 0)), mark(wax, (0, 0, 1)), mark(M_CARD, (0, 0, 0), (1, 0, 0))
if KIND == "book":
    M_COVER = material("cloth-cover", (0.36,) * 3, 0.95, "linen.png", 4.2, 1.0, 0.035, tint=0.9)
    mark(M_COVER, (1, 0, 0))
M_SILK = material("silk", (0.12,) * 3, 0.40, "linen.png", 1.6, 0.25, 0.006, tint=0.12)
M_SILK.node_tree.nodes["Principled BSDF"].inputs["Specular IOR Level"].default_value = 0.55
mark(M_SILK, (0, 0, 1))

if KIND in ("book", "letter"):
    M_CLOTH = material("cloth", (0.62,) * 3, 0.97, "linen.png", 11, 1.0, 0.05, tint=0.85)
    mark(M_CLOTH, (0, 0, 0), (0, 1, 0))
if KIND == "book":
    make_cloth(M_CLOTH, flat=(13, 0, 9))
else:
    table({"gate": "walnut", "heart": "marble", "fold": "stone", "letter": "slate"}[KIND])


# ---------- Hoa văn dập nổi ----------
def garland(S=1200, asp=1.0):
    """Dây hoa lá leo dọc mép x = 0 (chỗ hai cánh giáp nhau), độ cao 0..1"""
    w, h = int(S * asp), S
    im = Image.new("L", (w, h), 0)
    d = ImageDraw.Draw(im)

    def leaf(x, y, a, ln, wd):
        ks = np.linspace(0, 1, 22)
        P = [(ln * k, wd * math.sin(math.pi * k**0.8)) for k in ks] + [(ln * k, -wd * math.sin(math.pi * k**0.8)) for k in ks[::-1]]
        d.polygon([(x + p * math.cos(a) - q * math.sin(a), y + p * math.sin(a) + q * math.cos(a)) for p, q in P], fill=205)
        d.line([(x, y), (x + ln * 0.9 * math.cos(a), y + ln * 0.9 * math.sin(a))], fill=120, width=4)

    # ba nhánh lá mảnh vươn từ giữa ra, lá thon thưa dần về ngọn
    for x0, y0, a0, turn, ln, size in ((0.10, 0.93, -1.42, 0.62, 0.80, 1.0), (0.10, 0.07, 1.42, -0.62, 0.80, 1.0), (0.05, 0.60, -0.75, -0.55, 0.30, 0.7), (0.05, 0.40, 0.75, 0.55, 0.30, 0.7)):
        x, y, a, n = x0 * w, y0 * h, a0, 46
        for i in range(n):
            k = i / (n - 1)
            nx, ny = x + ln * h / n * math.cos(a), y + ln * h / n * math.sin(a)
            d.line([(x, y), (nx, ny)], fill=200, width=max(3, int(8 * (1 - k))))
            if i % 4 == 2:
                for s in (1, -1):
                    q = size * (1 - 0.55 * k)
                    leaf(x, y, a + s * (0.72 - 0.25 * k), 118 * q, 20 * q)
            x, y, a = nx, ny, a + turn / n * 1.2
        leaf(x, y, a, 60 * size, 11 * size)
    return np.asarray(im.filter(ImageFilter.GaussianBlur(3)), dtype=np.float32) / 255


def heart_field(x, y, r):
    """Khoảng cách có dấu tới viền trái tim cỡ r (dương ở trong)"""
    k = np.linspace(0, 2 * math.pi, 240)
    px, py = r / 17 * 16 * np.sin(k) ** 3, r / 17 * (13 * np.cos(k) - 5 * np.cos(2 * k) - 2 * np.cos(3 * k) - np.cos(4 * k)) + r * 0.13
    dist = np.min(np.hypot(x[..., None] - px, y[..., None] - py), -1)
    from matplotlib.path import Path

    ins = Path(np.stack([px, py], -1)).contains_points(np.stack([x.ravel(), y.ravel()], -1)).reshape(x.shape)
    return np.where(ins, dist, -dist)


def smooth(d, w):
    k = np.clip(d / w + 0.5, 0, 1)
    return k * k * (3 - 2 * k)


# ---------- Tấm bìa có bản lề ----------
class Panel:
    """side: phía bản lề (l, r, t, b); span = (dài từ bản lề, nửa rộng dọc bản lề)"""

    def __init__(self, name, side, ln, half, at, z, mats, relief=None, thick=0.05, ns=150, nv=230, deckle=0.0, mid=0.0):
        self.side, self.at, self.z, self.ln, self.th = side, at, z, ln, thick
        s, v = np.linspace(0, 1, ns), np.linspace(-1, 1, nv)
        self.S, self.V = np.meshgrid(s * ln, v * half, indexing="ij")
        self.mid = mid
        if deckle:
            g = np.random.default_rng(len(name) * 7)
            wob = sum(a * np.interp(v * f * 10 % 40, np.arange(41), g.uniform(-1, 1, 41)) for f, a in ((1, 0.6), (2.7, 0.35), (6.1, 0.25)))
            self.S = self.S + (s[:, None] ** 6) * wob[None, :] * deckle
            wb = sum(a * np.interp(s * f * 10 % 40, np.arange(41), g.uniform(-1, 1, 41)) for f, a in ((1, 0.6), (2.7, 0.35), (6.1, 0.25)))
            self.V = self.V + np.sign(self.V) * (np.abs(self.V) / half) ** 8 * wb[:, None] * deckle
        self.R = relief(self.S, self.V) if relief else 0 * self.S
        uv = np.stack([self.S + 3, self.V + 9], -1)
        self.out = grid_mesh(name, np.zeros((*self.S.shape, 3)), uv, *self.S.shape, mats[0])
        self.ins = grid_mesh(name + "-in", np.zeros((*self.S.shape, 3)), uv + 4, *self.S.shape, mats[1])
        a = np.arange(ns * nv).reshape(ns, nv)
        ring = np.concatenate([a[0, :], a[1:, -1], a[-1, -2::-1], a[-2:0:-1, 0]])
        self.ring = ring
        m = len(ring)
        me = bpy.data.meshes.new(name + "-edge")
        me.from_pydata(np.zeros((2 * m, 3)).tolist(), [], [(i, (i + 1) % m, m + (i + 1) % m, m + i) for i in range(m)])
        me.materials.append(mats[0])
        self.edge = bpy.data.objects.new(name + "-edge", me)
        scene.collection.objects.link(self.edge)

    def pose(self, k, flex=0.55, end=math.pi * 0.985, sag=0.0):
        """k: 0 đóng, 1 mở hết. Giấy hơi cong theo quán tính khi đang lật"""
        n = self.S.shape[0]
        g = np.linspace(0, 1, n)
        th = end * k - flex * math.sin(math.pi * k) * g**1.3 + 0.035 * g * (1 - k)
        ds = np.diff(self.S, axis=0, prepend=self.S[:1])
        X = np.cumsum(np.cos(th)[:, None] * ds, 0)
        Z = np.cumsum(np.sin(th)[:, None] * ds, 0)
        nx, nz = -np.sin(th)[:, None], np.cos(th)[:, None]
        outs = []
        for off in (self.R + self.th, 0 * self.R):
            x, z = X + nx * off, Z + nz * off
            x0, y0 = self.at
            v = self.V + self.mid
            if self.side == "l":
                P = (x0 + x, y0 + v)
            elif self.side == "r":
                P = (x0 - x, y0 + v)
            elif self.side == "t":
                P = (x0 + v, y0 - x)
            else:
                P = (x0 + v, y0 + x)
            outs.append(np.stack([P[0], P[1], np.maximum(self.z + z, 0.02)], -1))
        set_verts(self.out, outs[0]), set_verts(self.ins, outs[1])
        a = [o.reshape(-1, 3)[self.ring] for o in outs]
        set_verts(self.edge, np.concatenate(a))
        self.last = outs[0]

    def frame(self, i, j):
        """Khung toạ độ tại một điểm lưới, để gắn con dấu"""
        P = self.last
        p = Vector(P[i, j])
        a, b = Vector(P[min(i + 6, P.shape[0] - 1), j]) - Vector(P[max(i - 6, 0), j]), Vector(P[i, min(j + 6, P.shape[1] - 1)]) - Vector(P[i, max(j - 6, 0)])
        return p, a.normalized(), b.normalized()


def sheet(name, w, h, z, mat, at=(0, 0), frame=0.55, deckle=0.0, wave=0.03, th=0.05):
    x, y = np.meshgrid(np.linspace(-w, w, 200), np.linspace(-h, h, 260))
    d = np.minimum(w - np.abs(x), h - np.abs(y))
    zz = z + wave * (1 + np.sin(x * 0.5 + 0.8) * np.sin(y * 0.42 + 1.3)) - 0.022 * smooth(d - frame, 0.05)
    grid_mesh(name, np.stack([x + at[0], y + at[1], zz], -1), np.stack([x + 13, y + 7], -1), *x.shape, mat, th)


def attach(seal, panel, i, j, k=1.0, turn=0.1, off=0.06):
    p, a, b = panel.frame(i, j)
    if panel.side == "l":
        xa, ya = a, b
    elif panel.side == "r":
        xa, ya = -a, b
    elif panel.side == "t":
        xa, ya = b, -a
    else:
        xa, ya = b, a
    za = xa.cross(ya).normalized()
    m = Matrix((xa, za.cross(xa).normalized(), za)).transposed().to_4x4()
    m.translation = p + za * off
    seal.matrix_world = m @ Matrix.Rotation(turn, 4, "Z") @ Matrix.Scale(k, 4)


if KIND in ("gate", "heart"):
    G = garland(asp=W2 / (2 * H2))

    def relief(sgn):
        def f(S_, V_):
            edge = W2 - S_  # khoảng cách tới mép giữa
            if KIND == "gate":
                u = np.clip(edge / W2 * G.shape[1], 0, G.shape[1] - 1).astype(int)
                v = np.clip((V_ + H2) / (2 * H2) * G.shape[0], 0, G.shape[0] - 1).astype(int)
                return 0.085 * G[v, u] * smooth(edge - 0.12, 0.1)
            r = 0 * S_
            for i, q in enumerate((3.9, 3.1, 2.3, 1.5)):  # bốn lớp giấy hình tim xếp chồng, nhỏ dần
                r = r + 0.17 * smooth(heart_field(sgn * edge, V_ - 0.1, q), 0.045)
            d_ = np.minimum(H2 - np.abs(V_), S_)
            return r - 0.02 * smooth(0.04 - np.abs(d_ - 0.6), 0.04)

        return f

    sheet("base", W2, H2, 0.06, M_INNER, wave=0.01)
    sheet("card", W2 - 0.55, H2 - 0.55, 0.12, M_CARD)
    left = Panel("left", "l", W2 - 0.012, H2, (-W2, 0), 0.24, (M_COVER, M_INNER), relief(-1), ns=260, nv=520)
    right = Panel("right", "r", W2 - 0.012, H2, (W2, 0), 0.24, (M_COVER, M_INNER), relief(1), ns=260, nv=520)
    seal = make_seal(wax) if KIND == "gate" else None

    def pose(t):
        a, b = ease(t, 0.15, 2.9), ease(t, 0.35, 3.15)
        right.pose(a), left.pose(b)
        if seal:
            attach(seal, left, left.S.shape[0] - 1, left.S.shape[1] // 2, 0.95, off=0.10)

    XR = lambda t: (left, right)
elif KIND == "book":
    n = 22
    for i in range(n):  # xấp trang giấy
        sheet(f"pg{i}", W2 - 0.22 + 0.02 * math.sin(i * 2.1), H2 - 0.22 + 0.015 * math.cos(i * 1.7), 0.12 + i * 0.036, M_CARD, at=(0.02, 0), frame=0.62 if i == n - 1 else 99, wave=0.012 if i == n - 1 else 0, th=0.02)
    sheet("back", W2, H2, 0.06, M_COVER, frame=99, wave=0)

    sp = sprig(900)

    def relief(S_, V_):
        d_ = np.minimum(np.minimum(H2 - np.abs(V_), 2 * W2 - S_), S_ - 0.95)
        r = -0.035 * smooth(0.05 - np.abs(d_ - 0.75), 0.05) - 0.10 * np.exp(-(((S_ - 0.75) / 0.13) ** 2))  # khung ép chìm, rãnh gáy
        u, v = (S_ - W2 - 0.45) / 5.4 * 900 + 450, 450 - (V_ - 0.2) / 5.4 * 900
        ok = (u >= 0) & (u < 899) & (v >= 0) & (v < 899)
        q = np.where(ok, sp[np.clip(v, 0, 899).astype(int), np.clip(u, 0, 899).astype(int)], 0)
        return r - 0.05 * q - 0.10 * np.clip(1 - d_ / 0.10, 0, 1) ** 2 * (d_ < 0.1) * (S_ > 3)

    cover = Panel("cover", "l", 2 * W2, H2, (-W2, 0), 0.97, (M_COVER, M_INNER), relief, thick=0.16, ns=300, nv=330)
    yy, xx = np.meshgrid(np.linspace(-H2 - 2.6, H2, 200), np.linspace(-0.22, 0.22, 7), indexing="ij")
    out = np.clip((-H2 - yy) / 1.0, 0, 1)
    grid_mesh("marker", np.stack([xx + 4.55 + 0.4 * out**2 * np.sin(out * 2), yy, 0.955 - out * out * (3 - 2 * out) * 0.86 + 0.03 * np.sin(xx * 9)], -1), np.stack([xx, yy], -1), 200, 7, M_SILK, 0.015)

    def pose(t):
        cover.pose(ease(t, 0.15, 3.1), flex=0.10, end=math.pi * 0.965)
elif KIND == "fold":
    sheet("base", W2, H2, 0.06, M_COVER, frame=99, wave=0.0)
    sheet("card", W2 - 0.4, H2 - 0.4, 0.13, M_CARD)

    def relief(S_, V_):
        d_ = np.minimum(np.minimum(W2 - np.abs(V_), 2 * H2 - S_), S_)
        return -0.022 * smooth(d_ - 0.7, 0.05)

    cover = Panel("cover", "t", 2 * H2, W2, (0, H2), 0.26, (M_COVER, M_INNER), relief, ns=230, nv=200)
    # đai lụa quấn ngang, con dấu ở giữa
    bw = 1.05
    g = np.concatenate([np.linspace(-W2 - 0.5, -W2 + 0.4, 40), np.linspace(-W2 + 0.45, W2 - 0.45, 120), np.linspace(W2 - 0.4, W2 + 0.5, 40)])
    bx, bv = np.meshgrid(g, np.linspace(-1, 1, 31), indexing="ij")
    ov = np.clip((np.abs(bx) - W2 - 0.03) / 0.35, 0, 1)
    bz = 0.47 - 0.44 * ov * ov * (3 - 2 * ov) + 0.022 * np.sin(bv * 5 + bx * 0.7) + 0.014 * np.sin(bv * 11 + 1 - bx * 0.3)
    band = grid_mesh("band", np.zeros((*bx.shape, 3)), np.stack([bv, bx], -1), *bx.shape, M_SILK, 0.018)
    seal = make_seal(wax)

    def pose(t):
        p = ease(t, 0.1, 1.5) * 24  # đai lụa kéo sang phải mang theo con dấu
        b = np.stack([bx + p, bv * bw - 0.4, bz + 0.04 * np.sin(bx * 1.1 - p)], -1)
        set_verts(band, b)
        seal.matrix_world = Matrix.Translation((p, -0.4, 0.50)) @ Matrix.Rotation(0.1 - p * 0.02, 4, "Z") @ Matrix.Scale(0.92, 4)
        cover.pose(ease(t, 0.75, 3.35), flex=0.6)
else:
    P3 = 2 * H2 / 3
    x, y = np.meshgrid(np.linspace(-W2, W2, 200), np.linspace(-H2, H2, 300))
    d = np.minimum(W2 - np.abs(x), H2 - np.abs(y))
    crease = sum(np.exp(-(((y - s * P3 / 2) / 0.05) ** 2)) for s in (1, -1))
    TH, BH = P3 * 0.98, P3 * 0.98
    # phần giữa nằm yên, hai phần gập lại phía trên
    m = np.abs(y) < P3 / 2 + 0.001
    xm, ym = np.meshgrid(np.linspace(-W2, W2, 200), np.linspace(-P3 / 2, P3 / 2, 120))
    grid_mesh("mid", np.stack([xm, ym, 0.10 + 0.02 * np.sin(xm * 0.7 + ym)], -1), np.stack([xm + 13, ym + 7], -1), *xm.shape, M_CARD, 0.05)
    bot = Panel("bottom", "b", BH, W2, (0, -P3 / 2), 0.17, (M_CARD, M_CARD), None, thick=0.035, ns=120, nv=200, deckle=0.10)
    top = Panel("top", "t", TH, W2, (0, P3 / 2), 0.28, (M_CARD, M_CARD), None, thick=0.035, ns=120, nv=200, deckle=0.10)
    seal = make_seal(wax)

    def pose(t):
        top.pose(ease(t, 0.15, 2.3), flex=0.55, end=math.pi * 0.975)
        bot.pose(ease(t, 1.2, 3.5), flex=0.55, end=math.pi * 0.975)
        attach(seal, top, int(top.S.shape[0] * 0.90), top.S.shape[1] // 2, 0.95, off=0.08)

TOP = {"fold": 0.0, "letter": 0.22}.get(KIND, 0.27)
render(pose, DUR, cut=lambda t: (TOP, 0.77))
