"""
Dựng ảnh / video mở phong bì như chụp thật bằng Blender Cycles (dò tia, bóng và giấy thật), cho PhotoOpening
(src/templates/photo-openings.ts). Máy chủ và trình duyệt không cần file này, chỉ chạy khi làm bộ mới.

  python3 -m venv bv && bv/bin/pip install bpy pillow
  bv/bin/python scripts/render-envelope.py --out /tmp/r --size 540x960 --samples 48 --t 0,1.1,4.4
  bv/bin/python scripts/render-envelope.py --out /tmp/r --size 720x1280 --samples 16 --fps 24
  ffmpeg -framerate 24 -i /tmp/r/f%04d.png -an -c:v libx264 -crf 20 -preset slow -pix_fmt yuv420p -movflags +faststart open.mp4

Đơn vị trong cảnh là cm. Máy ảnh nhìn thẳng từ trên xuống nên chữ in bằng HTML khớp với tấm thiệp.
--tex: thư mục có paper.png, linen.png (đổi từ public/giay/*.webp).
"""
from blender_kit import *  # noqa: F403

DUR = 4.2  # giây
HX, HY = 8.4, 5.9  # nửa rộng / nửa cao phong bì
CX, CY = 7.55, 5.15  # nửa rộng / nửa cao thiệp
PAPER = 0.035
FLAP = 7.3  # chiều dài nắp
SEAL_S = 5.4  # con dấu cách nếp gấp

ENVELOPE = (0.255, 0.285, 0.200)
LINER = (0.78, 0.69, 0.53)
CARD = (0.96, 0.88, 0.74)
CLOTH = (0.72, 0.625, 0.50)
WAX = (0.022, 0.060, 0.026)
if A.master:
    # tint-envelope.py đọc đúng các số này (OLD)
    ENVELOPE, LINER, CARD, CLOTH, WAX = (0.36,) * 3, (0.62,) * 3, (0.80,) * 3, (0.62,) * 3, (0.12,) * 3


M_ENV = material("env", ENVELOPE, 0.92, "paper.png", 7, 1.0, 0.022, extra_noise=0.02)
M_LINER = material("liner", LINER, 0.9, "paper.png", 7, 0.9, 0.025, extra_noise=0.01)
M_CARD = material("card", CARD, 0.94, "paper.png", 5, 1.0, 0.05, extra_noise=0.018)
M_CLOTH = material("cloth", CLOTH, 0.97, "linen.png", 11, 1.0, 0.05, tint=0.85)

wax = wax_material(WAX)


mark(M_ENV, (1, 0, 0))
mark(M_LINER, (0, 1, 0))
mark(wax, (0, 0, 1))
mark(M_CARD, (0, 0, 0), (1, 0, 0))
mark(M_CLOTH, (0, 0, 0), (0, 1, 0))


def body(x, y, layer):
    """Mặt trên phong bì: mép gấp bo tròn, giữa hơi phồng vì có thiệp bên trong"""
    # Miệng phong bì (cạnh trên) hở, không gấp sát xuống như ba cạnh kia
    d = np.minimum(np.minimum(HX - np.abs(x), HY + y), HY - y + 0.12)
    bulge = 0.10 * np.clip(1 - (x / HX) ** 2, 0, 1) * np.clip(1 - (y / HY) ** 2, 0, 1)
    return 0.05 + round_up(d, 0.42) * (0.24 + layer) + bulge


def outline(L, half, tip, n=120):
    """Nửa bề rộng cánh giấy theo khoảng cách tới nếp gấp: cạnh gần thẳng, mũi bo tròn bán kính `tip`"""
    s = L * np.sin(np.linspace(0, np.pi / 2, n))
    ang = math.atan2(half, L + tip * 0.5)
    c = L - tip  # tâm cung mũi
    edge = half * (1 - s / (c + tip / math.sin(ang)))
    arc = np.sqrt(np.clip(tip**2 - (s - c) ** 2, 0, None))
    touch = c + tip * math.sin(ang)
    w = np.where(s < touch, edge, arc)
    # góc sát nếp gấp vát nhẹ như khuôn bế thật
    return s, np.maximum(w - 0.16 * np.exp(-s / 0.18), 0.0)


Q = np.linspace(-1, 1, 81)


def flap_xy(L, half, tip, base, direction, lateral):
    s, w = outline(L, half, tip)
    S = np.repeat(s[:, None], len(Q), 1)
    lat = w[:, None] * Q[None, :]
    x = base[0] + direction[0] * S + lateral[0] * lat
    y = base[1] + direction[1] * S + lateral[1] * lat
    return S, lat, x, y


def static_flap(name, L, half, tip, base, direction, lateral, layer):
    S, lat, x, y = flap_xy(L, half, tip, base, direction, lateral)
    q = np.abs(np.repeat(Q[None, :], S.shape[0], 0))
    z = body(x, y, layer) + 0.06 * q**4 * np.sin(np.pi * np.clip(S / L, 0, 1))
    v = np.stack([x, y, z], -1)
    return grid_mesh(name, v, np.stack([x + 3 * layer, y + 7 * layer], -1), *S.shape, M_ENV, PAPER)


# Lưng phong bì + lót
def sheet(name, hx, hy, z, mat, thick, n=60):
    x, y = np.meshgrid(np.linspace(-hx, hx, n), np.linspace(-hy, hy, n))
    v = np.stack([x, y, np.full_like(x, z)], -1)
    return grid_mesh(name, v, np.stack([x, y], -1), n, n, mat, thick)


sheet("back", HX - 0.02, HY, 0.03, M_ENV, PAPER)
sheet("liner", HX - 0.35, HY - 0.12, 0.062, M_LINER, 0.015)
static_flap("side-l", HX + 0.35, HY, 0.9, (-HX, 0), (1, 0), (0, 1), 0.0)
static_flap("side-r", HX + 0.35, HY, 0.9, (HX, 0), (-1, 0), (0, 1), 0.02)
static_flap("bottom", 6.7, HX, 0.9, (0, -HY), (0, 1), (1, 0), 0.07)

# Nắp trên: uốn quanh nếp gấp theo góc
TS, TLAT, TX, TY = flap_xy(FLAP, HX, 0.95, (0, HY), (0, -1), (1, 0))
TZ = body(TX, TY, 0.14)
TQ = np.abs(np.repeat(Q[None, :], TS.shape[0], 0))
TZ = TZ + 0.13 * TQ**3 * np.sin(np.pi * np.clip(TS / FLAP, 0, 1))
HINGE = 0.10


def bend(S, lat, off, phi, lag):
    """Đặt các điểm của nắp: phi = góc mở ở nếp gấp, lag = độ cong trễ của mũi nắp"""
    fine = np.linspace(0, FLAP, 400)
    al = phi - lag * (fine / FLAP) ** 1.2
    ds = fine[1] - fine[0]
    yy = np.concatenate([[0], np.cumsum(np.cos(al))[:-1] * ds])
    zz = np.concatenate([[0], np.cumsum(np.sin(al))[:-1] * ds])
    a = np.interp(S, fine, al)
    y = HY - np.interp(S, fine, yy) + np.sin(a) * off
    z = HINGE + np.interp(S, fine, zz) + np.cos(a) * off
    return np.stack([lat, y, z], -1)


top = grid_mesh("top", np.zeros((*TS.shape, 3)), np.stack([TX + 5, TY + 2], -1), *TS.shape, M_ENV, PAPER)
IS, IW = outline(FLAP - 0.55, HX - 0.62, 0.8)
IS2 = np.repeat(IS[:, None], len(Q), 1)
ILAT = IW[:, None] * Q[None, :]
inner = grid_mesh("inner", np.zeros((*IS2.shape, 3)), np.stack([ILAT + 11, IS2], -1), *IS2.shape, M_LINER, 0.012)


seal = make_seal(wax)


# ---------- Tấm thiệp: giấy dày, khung bản kẽm lún xuống ----------
def make_card():
    # Lưới dày hơn ở mép khung lún để cạnh sắc
    def axis(h, inset):
        e = h - inset
        return np.unique(np.concatenate([np.linspace(-h, h, 90)] + [s * e + np.linspace(-0.07, 0.07, 9) for s in (-1, 1)]))

    ax, ay = axis(CX, 0.62), axis(CY, 0.62)
    x, y = np.meshgrid(ax, ay)
    d = np.minimum(CX - 0.62 - np.abs(x), CY - 0.62 - np.abs(y))
    k = np.clip(d / 0.05 + 0.5, 0, 1)
    z = -0.022 * k * k * (3 - 2 * k)
    v = np.stack([x, y, z], -1)
    return grid_mesh("card", v, np.stack([x + 2, y + 4], -1), len(ay), len(ax), M_CARD, 0.045)


card = make_card()


make_cloth(M_CLOTH)


# ---------- Dòng thời gian ----------

def pose(t):
    e = ease(t, 0.15, 1.5)
    phi = e * (math.pi - 0.004)
    lag = 0.75 * math.sin(math.pi * e)
    off = TZ - HINGE
    set_verts(top, bend(TS, TLAT, off * (1 - e), phi, lag))
    si = IS2 + 0.12
    ox = np.interp(si, TS[:, 0], (TZ - HINGE)[:, 40]) * (1 - e)
    set_verts(inner, bend(si, ILAT, ox - 0.03, phi, lag))
    P = bend(np.array([SEAL_S - 0.05, SEAL_S, SEAL_S + 0.05]), np.zeros(3), np.full(3, 0.40 * (1 - e) + 0.02), phi, lag)
    down = Vector(P[2] - P[0]).normalized()
    xa = Vector((1, 0, 0))
    ya = -down
    za = xa.cross(ya)
    m = Matrix((xa, ya, za)).transposed().to_4x4()
    m.translation = Vector(P[1])
    seal.matrix_world = m @ Matrix.Rotation(0.08, 4, "Z")
    # Thiệp: trượt khỏi phong bì, nâng lên, hạ về giữa khung hình
    up = ease(t, 1.25, 2.55)
    back = ease(t, 2.6, 3.95)
    lift = ease(t, 2.4, 3.2) - 0.78 * ease(t, 3.0, 4.1)
    y = -0.2 + 11.6 * up - 10.9 * back
    tilt = 0.10 * math.sin(math.pi * ease(t, 2.42, 3.9))
    z = 0.165 + CY * math.sin(tilt) + 4.2 * lift
    card.matrix_world = Matrix.Translation((0, y, z)) @ Matrix.Rotation(tilt, 4, "X")


def write_track(path):
    """Mỗi khung hình: tâm thiệp, độ phóng, độ dẹt; kèm mép túi phong bì và mép nắp để cắt phần chữ bị giấy che"""
    COLS = [round(v) for v in np.linspace(0.09, 0.5, 15) * RW]  # nửa trái, nửa phải đối xứng

    def mask(obs):
        im = Image.new("L", (RW, RH), 0)
        d = ImageDraw.Draw(im)
        for ob in obs:
            co = np.empty(len(ob.data.vertices) * 3, dtype=np.float32)
            ob.data.vertices.foreach_get("co", co)
            m = np.array(ob.matrix_world)
            q = project(co.reshape(-1, 3) @ m[:3, :3].T + m[:3, 3])
            for f in ob.data.polygons:
                d.polygon([tuple(q[i]) for i in f.vertices], fill=255)
        return np.asarray(im) > 0

    pose(0)
    m = mask([bpy.data.objects[n] for n in ("side-l", "side-r", "bottom")])
    pocket = [pct(np.argmax(m[:, c])) for c in COLS]
    n = int(DUR * A.fps) + 1
    frames, flap = [], []
    for i in range(n):
        t = i / A.fps
        pose(t)
        bpy.context.view_layer.update()
        mw = np.array(card.matrix_world)
        a, b, r = (project(mw[:3, :3] @ np.array(v) + mw[:3, 3]) for v in ((0, CY, 0), (0, -CY, 0), (CX, 0, 0)))
        frames.append([pct((a[1] + b[1]) / 2), round(float(r[0] - RW / 2) / RW * 200, 2), pct(b[1] - a[1])])
        if ease(t, 0.15, 1.5) < 0.5:
            m = mask([top, inner, seal])
            flap.append([pct(RH - np.argmax(m[::-1, c])) if m[:, c].any() else 0 for c in COLS])
    flap.append([0] * len(COLS))  # nắp đã dựng đứng: không che thiệp nữa
    out = next(i for i in range(n) if ease(i / A.fps, 1.25, 2.55) > 0.985)
    j = lambda v: "[" + ", ".join(f"{x:g}" for x in v) + "]"
    rows = lambda v: "[\n" + "".join(f"    {j(x)},\n" for x in v) + "  ]"
    with open(path, "w") as f:
        f.write(
            "/**\n * Đường đi của tấm thiệp trong phim open.mp4 của các bộ giay-…, để chữ HTML nằm sẵn trên giấy và trượt cùng thiệp.\n"
            " * Sinh bằng scripts/render-envelope.py --track (cùng cảnh với phim), không sửa tay. Mọi số là % khung hình.\n */\n"
            "import type { CardTrack } from \"./photo-openings\";\n\n"
            f"export const ENVELOPE_TRACK: CardTrack = {{\n  fps: {A.fps},\n"
            "  /** Mỗi khung: [tâm thiệp y, rộng, cao] */\n"
            f"  card: {rows(frames)},\n"
            "  /** Các cột x (nửa trái, nửa phải đối xứng) của top và bottom */\n"
            f"  cols: {j([round(c / RW * 100, 2) for c in COLS])},\n"
            "  /** Mép dưới của nắp, từng khung, tới khi nắp dựng đứng */\n"
            f"  top: {rows(flap)},\n"
            "  /** Mép trên của túi phong bì: thiệp nằm dưới mép này thì bị che */\n"
            f"  bottom: {rows([pocket])},\n"
            "  /** Từ khung này thiệp đã ra hẳn khỏi phong bì, không còn bị che */\n"
            f"  out: {out},\n}};\n"
        )


if A.track:
    write_track(A.track)
    raise SystemExit

render(pose, DUR, cut=0.70)
