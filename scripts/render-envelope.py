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
import argparse, math, os
import bpy, numpy as np
from mathutils import Matrix, Vector
from PIL import Image, ImageDraw, ImageFilter

ap = argparse.ArgumentParser()
ap.add_argument("--out", default="/tmp/r")
ap.add_argument("--tex", default="/tmp/tex")
ap.add_argument("--size", default="540x960")
ap.add_argument("--samples", type=int, default=48)
ap.add_argument("--t", default="")
ap.add_argument("--fps", type=int, default=24)
ap.add_argument("--part", default="0/1")
ap.add_argument("--light", default="leaves", choices=["leaves", "window", "soft"], help="bóng lá, nắng qua ô cửa sổ, nắng dịu")
ap.add_argument("--seal", default="sprig", choices=["sprig", "rings", "hy"], help="nhành lá, đôi nhẫn, song hỷ")
ap.add_argument("--master", action="store_true", help="giấy màu trung tính, lưu EXR để scripts/tint-envelope.py pha màu cho nhiều mẫu")
ap.add_argument("--track", default="", help="ghi đường đi của tấm thiệp ra file .ts (chữ HTML bám theo thiệp), không dựng ảnh")
A = ap.parse_args()

DUR = 4.2  # giây
HX, HY = 8.4, 5.9  # nửa rộng / nửa cao phong bì
CX, CY = 7.55, 5.15  # nửa rộng / nửa cao thiệp
PAPER = 0.035
FLAP = 7.3  # chiều dài nắp
SEAL_S = 5.4  # con dấu cách nếp gấp
SEAL_R = 1.56
VIEW_W = 21.6  # bề rộng khung hình

ENVELOPE = (0.255, 0.285, 0.200)
LINER = (0.78, 0.69, 0.53)
CARD = (0.96, 0.88, 0.74)
CLOTH = (0.72, 0.625, 0.50)
WAX = (0.022, 0.060, 0.026)
if A.master:
    # tint-envelope.py đọc đúng các số này (OLD)
    ENVELOPE, LINER, CARD, CLOTH, WAX = (0.36,) * 3, (0.62,) * 3, (0.80,) * 3, (0.62,) * 3, (0.12,) * 3

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def mark(m, rgb, rest=(0, 0, 0)):
    """Ghi vùng của vật liệu ra kênh riêng: maskA = (phong bì, lót, sáp), maskB = (thiệp, khăn, 0)"""
    for name, col in (("maskA", rgb), ("maskB", rest)):
        n = m.node_tree.nodes.new("ShaderNodeOutputAOV")
        n.aov_name = name
        n.inputs[0].default_value = (*col, 1)


# ---------- Vật liệu ----------
def material(name, color, rough, tex, tile, bump, depth, tint=0.35, sss=0.0, extra_noise=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    N, L = m.node_tree.nodes, m.node_tree.links
    b = N["Principled BSDF"]
    b.inputs["Roughness"].default_value = rough
    b.inputs["Specular IOR Level"].default_value = 0.25
    uv = N.new("ShaderNodeUVMap")
    mp = N.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (1 / tile, 1 / tile, 1)
    L.new(uv.outputs[0], mp.inputs[0])
    im = N.new("ShaderNodeTexImage")
    im.image = bpy.data.images.load(os.path.join(A.tex, tex), check_existing=True)
    L.new(mp.outputs[0], im.inputs[0])
    mix = N.new("ShaderNodeMix")
    mix.data_type, mix.blend_type = "RGBA", "MULTIPLY"
    mix.inputs[0].default_value = tint
    mix.inputs[6].default_value = (*color, 1)
    L.new(im.outputs[0], mix.inputs[7])
    L.new(mix.outputs[2], b.inputs["Base Color"])
    bw = N.new("ShaderNodeRGBToBW")
    L.new(im.outputs[0], bw.inputs[0])
    bp = N.new("ShaderNodeBump")
    bp.inputs["Strength"].default_value = bump
    bp.inputs["Distance"].default_value = depth
    L.new(bw.outputs[0], bp.inputs["Height"])
    out = bp
    if extra_noise:
        no = N.new("ShaderNodeTexNoise")
        no.inputs["Scale"].default_value = 0.9
        no.inputs["Detail"].default_value = 5
        L.new(uv.outputs[0], no.inputs["Vector"])
        b2 = N.new("ShaderNodeBump")
        b2.inputs["Strength"].default_value = 1
        b2.inputs["Distance"].default_value = extra_noise
        L.new(no.outputs[0], b2.inputs["Height"])
        L.new(bp.outputs[0], b2.inputs["Normal"])
        out = b2
    L.new(out.outputs[0], b.inputs["Normal"])
    if sss:
        b.inputs["Subsurface Weight"].default_value = sss
        b.inputs["Subsurface Radius"].default_value = (0.12, 0.10, 0.07)
    return m


M_ENV = material("env", ENVELOPE, 0.92, "paper.png", 7, 1.0, 0.022, extra_noise=0.02)
M_LINER = material("liner", LINER, 0.9, "paper.png", 7, 0.9, 0.025, extra_noise=0.01)
M_CARD = material("card", CARD, 0.94, "paper.png", 5, 1.0, 0.05, extra_noise=0.018)
M_CLOTH = material("cloth", CLOTH, 0.97, "linen.png", 11, 1.0, 0.05, tint=0.85)

wax = bpy.data.materials.new("wax")
wax.use_nodes = True
w = wax.node_tree.nodes["Principled BSDF"]
w.inputs["Base Color"].default_value = (*WAX, 1)
w.inputs["Roughness"].default_value = 0.36
w.inputs["Subsurface Weight"].default_value = 0.25
w.inputs["Subsurface Radius"].default_value = (0.08, 0.08, 0.08) if A.master else (0.05, 0.12, 0.05)
w.inputs["Coat Weight"].default_value = 0.25
w.inputs["Coat Roughness"].default_value = 0.22


mark(M_ENV, (1, 0, 0))
mark(M_LINER, (0, 1, 0))
mark(wax, (0, 0, 1))
mark(M_CARD, (0, 0, 0), (1, 0, 0))
mark(M_CLOTH, (0, 0, 0), (0, 1, 0))


# ---------- Lưới ----------
def grid_mesh(name, verts, uvs, rows, cols, mat, thick=0.0):
    me = bpy.data.meshes.new(name)
    faces = [
        (r * cols + c, r * cols + c + 1, (r + 1) * cols + c + 1, (r + 1) * cols + c)
        for r in range(rows - 1)
        for c in range(cols - 1)
    ]
    me.from_pydata(verts.reshape(-1, 3).tolist(), [], faces)
    layer = me.uv_layers.new(name="UVMap")
    idx = np.empty(len(me.loops), dtype=np.int32)
    me.loops.foreach_get("vertex_index", idx)
    layer.data.foreach_set("uv", uvs.reshape(-1, 2)[idx].astype(np.float32).ravel())
    me.materials.append(mat)
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    ob = bpy.data.objects.new(name, me)
    scene.collection.objects.link(ob)
    if thick:
        s = ob.modifiers.new("thick", "SOLIDIFY")
        s.thickness = thick
        s.offset = 0
    return ob


def set_verts(ob, verts):
    ob.data.vertices.foreach_set("co", verts.reshape(-1).astype(np.float32))
    ob.data.update()


def round_up(d, r):
    k = np.clip(d / r, 0, 1)
    return np.sqrt(1 - (1 - k) ** 2)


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


# ---------- Con dấu sáp ----------
def rings(S=900):
    """Đôi nhẫn lồng nhau, một trái tim nhỏ phía trên"""
    im = Image.new("L", (S, S), 0)
    d = ImageDraw.Draw(im)
    c = S / 2
    d.ellipse([c - 0.345 * S, c - 0.345 * S, c + 0.345 * S, c + 0.345 * S], outline=170, width=7)
    R = 0.135 * S
    for sx in (-1, 1):
        x, y = c + sx * 0.085 * S, c + 0.05 * S
        d.ellipse([x - R, y - R, x + R, y + R], outline=235, width=int(0.026 * S))
    # Chỗ lồng: nhẫn trái đè nhẫn phải ở giao điểm trên
    x, y = c - 0.085 * S, c + 0.05 * S
    d.arc([x - R - 6, y - R - 6, x + R + 6, y + R + 6], -72, -32, fill=0, width=int(0.040 * S))
    d.arc([x - R, y - R, x + R, y + R], -74, -30, fill=235, width=int(0.026 * S))
    pts = []
    for k in np.linspace(0, 2 * math.pi, 80):
        pts.append((c + S * 0.0042 * 16 * math.sin(k) ** 3, c - 0.185 * S - S * 0.0042 * (13 * math.cos(k) - 5 * math.cos(2 * k) - 2 * math.cos(3 * k) - math.cos(4 * k))))
    d.polygon(pts, fill=235)
    return np.asarray(im.filter(ImageFilter.GaussianBlur(5)), dtype=np.float32) / 255


def song_hy(S=900):
    """Chữ song hỷ vẽ bằng nét thẳng (không phụ thuộc phông chữ trên máy)"""
    im = Image.new("L", (S, S), 0)
    d = ImageDraw.Draw(im)
    c = S / 2
    d.ellipse([c - 0.345 * S, c - 0.345 * S, c + 0.345 * S, c + 0.345 * S], outline=170, width=7)
    u = S * 0.0225
    top = c - 10.5 * u
    bar = lambda x0, y0, x1, y1: d.rectangle([c + x0 * u, top + y0 * u, c + x1 * u, top + y1 * u], fill=235)
    w = 1.15
    for sx in (-1, 1):
        m = sx * 4.75
        bar(m - 3.9, 2.0, m + 3.9, 2.0 + w)
        bar(m - w / 2, 0, m + w / 2, 5.2)
        bar(m - 2.9, 4.6, m + 2.9, 4.6 + w)
        for y0, h, half in ((7.2, 3.6, 3.0), (15.6, 4.6, 3.4)):  # hai ô vuông
            bar(m - half, y0, m + half, y0 + w)
            bar(m - half, y0 + h - w, m + half, y0 + h)
            bar(m - half, y0, m - half + w, y0 + h)
            bar(m + half - w, y0, m + half, y0 + h)
        bar(m - 2.0, 11.1, m - 2.0 + w, 13.0)
        bar(m + 2.0 - w, 11.1, m + 2.0, 13.0)
    bar(-9.2, 12.8, 9.2, 12.8 + w)  # nét ngang dài nối hai chữ
    return np.asarray(im.filter(ImageFilter.GaussianBlur(4)), dtype=np.float32) / 255


def sprig(S=900):
    """Bản đồ độ cao mặt ấn: một nhành lá trong vòng chỉ mảnh"""
    im = Image.new("L", (S, S), 0)
    d = ImageDraw.Draw(im)
    c = S / 2
    for r, wd in ((0.345, 7),):
        d.ellipse([c - r * S, c - r * S, c + r * S, c + r * S], outline=170, width=wd)

    def leaf(x, y, ang, ln, wd):
        pts = []
        for side in (1, -1):
            ks = np.linspace(0, 1, 24) if side == 1 else np.linspace(1, 0, 24)
            for k in ks:
                u, v = ln * k, side * wd * math.sin(math.pi * k**0.8)
                pts.append((x + u * math.cos(ang) - v * math.sin(ang), y + u * math.sin(ang) + v * math.cos(ang)))
        d.polygon(pts, fill=235)
        d.line([(x, y), (x + ln * 0.85 * math.cos(ang), y + ln * 0.85 * math.sin(ang))], fill=120, width=4)

    pts = [(c + S * 0.035 * math.sin(k * 2.6), c + S * (0.27 - 0.47 * k)) for k in np.linspace(0, 1, 40)]
    d.line(pts, fill=220, width=8, joint="curve")
    for i, k in enumerate(np.linspace(0.16, 0.88, 6)):
        x, y = pts[int(k * 39)]
        ln = S * (0.185 - 0.055 * k)
        for side in (1, -1):
            leaf(x, y - side * 6, -math.pi / 2 + side * (0.95 - 0.25 * k), ln, ln * 0.21)
    leaf(*pts[-1], -math.pi / 2 + 0.15, S * 0.085, S * 0.02)
    return np.asarray(im.filter(ImageFilter.GaussianBlur(5)), dtype=np.float32) / 255


def make_seal():
    face = {"sprig": sprig, "rings": rings, "hy": song_hy}[A.seal]()
    S = face.shape[0]
    R, G = 230, 420
    r = np.linspace(0, 1, R)[:, None]
    a = np.linspace(0, 2 * np.pi, G)[None, :]
    edge = 1 + 0.03 * np.sin(3 * a + 1) + 0.022 * np.sin(5 * a + 2.2) + 0.012 * np.sin(9 * a + 0.4)
    for c, wd, h in ((0.8, 0.35, 0.07), (3.7, 0.28, 0.05), (5.2, 0.3, 0.04)):
        dd = np.angle(np.exp(1j * (a - c)))
        edge = edge + h * np.exp(-((dd / wd) ** 2))
    ra = r * edge
    x, y = np.cos(a) * ra, np.sin(a) * ra
    dome = np.sqrt(np.clip(1 - r**3.6, 0, 1))
    k = np.clip((ra - 0.70) / 0.10, 0, 1)
    rim = k * k * (3 - 2 * k)  # thành dốc từ mặt ấn lên vành sáp
    flow = 0.03 * np.sin(2 * a + 0.6) * r + 0.02 * np.sin(4 * a + 2) * r**2
    h = dome * (0.17 + 0.17 * rim + 0.05 * np.exp(-(((ra - 0.84) / 0.07) ** 2)) + flow * rim)
    u = np.clip(((x + 1) / 2 * S), 0, S - 1).astype(int)
    v = np.clip(((1 - y) / 2 * S), 0, S - 1).astype(int)
    h = h + 0.065 * face[v, u] * (1 - rim)
    verts = np.stack([x * SEAL_R, y * SEAL_R, h], -1)
    ob = grid_mesh("seal", verts, np.stack([x, y], -1), R, G, wax)
    return ob


seal = make_seal()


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


# ---------- Khăn vải ----------
def make_cloth(n=420, half=26):
    x, y = np.meshgrid(np.linspace(-half, half, n), np.linspace(-half, half, n))
    u = x * 0.55 + y * 0.83
    v = -x * 0.83 + y * 0.55
    wob = 1.6 * np.sin(v * 0.21 + 1) + 0.7 * np.sin(v * 0.43 + 2)
    z = np.zeros_like(x)
    for c, wd, h, ph in ((-15.5, 1.5, 0.85, 0), (-11.8, 1.0, 0.45, 2), (12.6, 1.3, 0.75, 1), (16.4, 1.7, 0.9, 3), (20, 1.2, 0.6, 0)):
        t = (u - c - wob * (1 + 0.15 * ph)) / wd
        z += h * np.exp(-(t**2)) * (0.65 + 0.35 * np.sin(v * 0.16 + ph))
    z += 0.09 * np.sin(x * 0.5 + 1.3 * np.sin(y * 0.3)) * np.sin(y * 0.42 + 0.6)
    # Phẳng dưới phong bì
    d = np.hypot(np.clip(np.abs(x) - HX, 0, None), np.clip(np.abs(y - 4.6) - 12.2, 0, None))
    k = np.clip((d - 0.2) / 4.5, 0, 1)
    z = z * k * k * (3 - 2 * k) + 0.0
    return grid_mesh("cloth", np.stack([x, y, z], -1), np.stack([x, y], -1), n, n, M_CLOTH)


make_cloth()

# ---------- Ánh sáng: nắng xiên qua tán lá ----------
SUN = Vector((-0.66, 0.52, 0.46)).normalized()
sun = bpy.data.lights.new("sun", "SUN")
sun.energy = 6.0
sun.angle = math.radians({"leaves": 0.95, "window": 0.8, "soft": 5}[A.light])
sun.color = (1.0, 0.89, 0.74)
so = bpy.data.objects.new("sun", sun)
so.rotation_euler = SUN.to_track_quat("Z", "Y").to_euler()
scene.collection.objects.link(so)

world = bpy.data.worlds.new("w")
world.use_nodes = True
world.node_tree.nodes["Background"].inputs[0].default_value = (0.93, 0.95, 1.0, 1)
world.node_tree.nodes["Background"].inputs[1].default_value = 0.42
scene.world = world

area = bpy.data.lights.new("window", "AREA")
area.energy = 9000
area.size = 40
area.color = (1, 0.97, 0.92)
ao = bpy.data.objects.new("window", area)
ao.location = (-45, 40, 45)
ao.rotation_euler = Vector(ao.location).to_track_quat("Z", "Y").to_euler()
scene.collection.objects.link(ao)


def foliage():
    rng = np.random.default_rng(11)
    V, F = [], []

    def add(poly):
        i = len(V)
        for px, py in poly:
            V.append(tuple(SUN * 46 + Vector((px, py, 0))))
        F.append(tuple(range(i, i + len(poly))))

    def leaf(x, y, ang, ln, wd):
        ks = np.linspace(0, 1, 12)
        up = [(ln * k, wd * math.sin(math.pi * k**0.75)) for k in ks]
        dn = [(ln * k, -wd * math.sin(math.pi * k**0.75)) for k in ks[::-1][1:-1]]
        add([(x + a * math.cos(ang) - b * math.sin(ang), y + a * math.sin(ang) + b * math.cos(ang)) for a, b in up + dn])

    def branch(x, y, ang, ln, n, size):
        for i in range(n):
            k = i / (n - 1)
            nx, ny = x + ln * k * math.cos(ang + 0.35 * k), y + ln * k * math.sin(ang + 0.35 * k)
            for side in (1, -1):
                leaf(nx, ny, ang + 0.35 * k + side * (0.85 + rng.uniform(-0.2, 0.2)), size * (1 - 0.45 * k) * rng.uniform(0.85, 1.15), size * 0.17 * (1 - 0.4 * k))
            if i:
                add([(px - 0.07, py), (px + 0.07, py), (nx + 0.07, ny), (nx - 0.07, ny)])
            px, py = nx, ny

    # Toạ độ là vị trí bóng trên mặt bàn (cm)
    branch(-14, 19.5, -0.55, 15, 9, 4.0)
    branch(-14.5, 9.5, -0.75, 8, 6, 3.2)
    branch(15, -17.5, 2.35, 15, 9, 4.0)
    branch(2, -23, 1.75, 9, 6, 3.4)
    me = bpy.data.meshes.new("leaves")
    me.from_pydata(V, [], F)
    ob = bpy.data.objects.new("leaves", me)
    ob.visible_camera = ob.visible_diffuse = ob.visible_glossy = False
    scene.collection.objects.link(ob)


def window():
    """Khung cửa sổ: nắng lọt qua sáu ô kính, đổ xiên trên bàn (toạ độ là vị trí bóng trên mặt bàn, cm)"""
    V, F = [], []
    a = math.radians(-17)

    def quad(x0, y0, x1, y1):
        i = len(V)
        for x, y in ((x0, y0), (x1, y0), (x1, y1), (x0, y1)):
            X, Y = x + 0.30 * y, y
            V.append(tuple(SUN * 60 + Vector((X * math.cos(a) - Y * math.sin(a) + 0.5, X * math.sin(a) + Y * math.cos(a), 0))))
        F.append((i, i + 1, i + 2, i + 3))

    x0, x1, y0, y1 = -8.6, 10.0, -16.5, 17.5
    B = 90
    quad(-B, -B, x0, B), quad(x1, -B, B, B), quad(x0, y1, x1, B), quad(x0, -B, x1, y0)
    m = 0.55
    quad((x0 + x1) / 2 - m, y0, (x0 + x1) / 2 + m, y1)
    for k in (1, 2):
        y = y0 + (y1 - y0) * k / 3
        quad(x0, y - m, x1, y + m)
    me = bpy.data.meshes.new("window")
    me.from_pydata(V, [], F)
    ob = bpy.data.objects.new("window-frame", me)
    ob.visible_camera = ob.visible_diffuse = ob.visible_glossy = False
    scene.collection.objects.link(ob)


if A.light == "leaves":
    foliage()
elif A.light == "window":
    window()

# ---------- Máy ảnh ----------
W, H = (int(v) for v in A.size.split("x"))
cam = bpy.data.cameras.new("cam")
cam.sensor_fit = "HORIZONTAL"
CAM_Z = 110
cam.angle = 2 * math.atan(VIEW_W / 2 / CAM_Z)
cam.clip_end = 500
co = bpy.data.objects.new("cam", cam)
co.location = (0, 0, CAM_Z)
scene.collection.objects.link(co)
scene.camera = co

scene.render.engine = "CYCLES"
c = scene.cycles
c.device = "CPU"
c.samples = A.samples
c.use_adaptive_sampling = True
c.adaptive_threshold = 0.03
c.use_denoising = True
c.denoiser = "OPENIMAGEDENOISE"
c.max_bounces = 5
c.diffuse_bounces = 3
c.seed = 3
scene.render.use_persistent_data = True
scene.render.resolution_x, scene.render.resolution_y = W, H
scene.render.image_settings.file_format = "PNG"
if A.master:
    vl = scene.view_layers[0]
    for name in ("maskA", "maskB"):
        aov = vl.aovs.add()
        aov.name, aov.type = name, "COLOR"
    vl.use_pass_glossy_direct = vl.use_pass_glossy_indirect = vl.use_pass_glossy_color = True
    scene.render.image_settings.media_type = "MULTI_LAYER_IMAGE"
    scene.render.image_settings.file_format = "OPEN_EXR_MULTILAYER"
    scene.render.image_settings.color_depth = "16"
    scene.render.image_settings.exr_codec = "DWAA"
scene.view_settings.view_transform = "AgX"
scene.view_settings.look = "AgX - High Contrast"
scene.view_settings.exposure = 0.12


# ---------- Dòng thời gian ----------
def ease(t, a, b):
    k = min(1, max(0, (t - a) / (b - a)))
    return k * k * k * (k * (k * 6 - 15) + 10)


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
    RW, RH = 1080, 1920
    COLS = [round(v) for v in np.linspace(0.09, 0.5, 15) * RW]  # nửa trái, nửa phải đối xứng

    def project(p):
        k = CAM_Z / (CAM_Z - p[..., 2]) / VIEW_W * RW
        return np.stack([RW / 2 + p[..., 0] * k, RH / 2 - p[..., 1] * k], -1)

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

    pct = lambda v: round(float(v) / RH * 100, 2)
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

EXT = ".exr" if A.master else ".png"
os.makedirs(A.out, exist_ok=True)
if A.t:
    jobs = [(f"t{float(v):.2f}", float(v)) for v in A.t.split(",")]
else:
    i, n = (int(v) for v in A.part.split("/"))
    jobs = [(f"f{k:04d}", k / A.fps) for k in range(int(DUR * A.fps) + 1) if k % n == i]
if not A.t:
    # Phần khăn phía dưới không đổi suốt đoạn phim: chỉ vẽ lại vùng có phong bì, ghép với khung đầu
    base = os.path.join(A.out, "base" + EXT)
    if not os.path.exists(base):
        pose(0)
        scene.render.filepath = base
        bpy.ops.render.render(write_still=True)
    BASE = None if A.master else Image.open(base).convert("RGB")
    CUT = int(H * 0.70)
    scene.render.use_border = scene.render.use_crop_to_border = True
    scene.render.border_min_x, scene.render.border_max_x = 0, 1
    scene.render.border_min_y, scene.render.border_max_y = 1 - CUT / H, 1
for name, t in jobs:
    path = os.path.join(A.out, name + EXT)
    if not A.t and os.path.exists(path):
        continue
    pose(t)
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    if not A.t and not A.master:
        im = Image.open(path).convert("RGB")
        full = BASE.copy()
        full.paste(im, (0, 0))
        full.save(path)
