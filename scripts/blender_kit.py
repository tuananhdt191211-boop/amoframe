"""
Phần chung của các cảnh dựng ảnh / phim mở thiệp bằng Blender Cycles: tham số dòng lệnh, vật liệu giấy và sáp, con dấu,
khăn vải, nắng, máy ảnh, vòng dựng từng khung. Dùng bởi render-envelope.py và render-scroll.py.
Đơn vị trong cảnh là cm. Máy ảnh nhìn thẳng từ trên xuống nên chữ in bằng HTML khớp với tờ giấy.
--tex: thư mục có paper.png, linen.png (đổi từ public/giay/*.webp).
"""
import argparse, json, math, os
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

SEAL_R = 1.56
VIEW_W = 21.6  # bề rộng khung hình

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


def wax_material(color):
    wax = bpy.data.materials.new("wax")
    wax.use_nodes = True
    w = wax.node_tree.nodes["Principled BSDF"]
    w.inputs["Base Color"].default_value = (*color, 1)
    w.inputs["Roughness"].default_value = 0.36
    w.inputs["Subsurface Weight"].default_value = 0.25
    w.inputs["Subsurface Radius"].default_value = (0.08, 0.08, 0.08) if A.master else (0.05, 0.12, 0.05)
    w.inputs["Coat Weight"].default_value = 0.25
    w.inputs["Coat Roughness"].default_value = 0.22
    return wax


def plain(name, color, rough, spec=0.4, sheen=0.0, mask=(0, 0, 0), metal=0.0, rest=(0, 0, 0), coat=0.0):
    """Vật liệu trơn; mask / rest trống = giữ nguyên màu khi pha (gỗ, kim loại, lá cây…)"""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Specular IOR Level"].default_value = spec
    b.inputs["Sheen Weight"].default_value = sheen
    b.inputs["Metallic"].default_value = metal
    b.inputs["Coat Weight"].default_value = coat
    mark(m, mask, rest)
    return m


def noise_ramp(m, scale, stretch, stops, detail=7, distortion=0.6, bump=0.0, coord="UVMap", rough=None):
    """Đổ màu theo vân nhiễu: stops = [(vị trí, màu)…]; bump = độ sâu gồ ghề (cm)"""
    N, L = m.node_tree.nodes, m.node_tree.links
    b = N["Principled BSDF"]
    uv = N.new("ShaderNodeUVMap")
    mp = N.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (*stretch, 1)
    no = N.new("ShaderNodeTexNoise")
    no.inputs["Scale"].default_value = scale
    no.inputs["Detail"].default_value = detail
    no.inputs["Distortion"].default_value = distortion
    ra = N.new("ShaderNodeValToRGB")
    e = ra.color_ramp.elements
    while len(e) < len(stops):
        e.new(0.5)
    for el, (pos, col) in zip(e, stops):
        el.position, el.color = pos, (*col, 1)
    L.new(uv.outputs[0], mp.inputs[0]), L.new(mp.outputs[0], no.inputs["Vector"]), L.new(no.outputs[0], ra.inputs[0])
    L.new(ra.outputs[0], b.inputs["Base Color"])
    if bump:
        bp = N.new("ShaderNodeBump")
        bp.inputs["Strength"].default_value, bp.inputs["Distance"].default_value = 1, bump
        L.new(no.outputs[0], bp.inputs["Height"]), L.new(bp.outputs[0], b.inputs["Normal"])
    return m


def wood(name, a, b, rough=0.42, scale=1.6, stretch=(9, 0.5), coat=0.0, bump=0.004):
    return noise_ramp(plain(name, a, rough, 0.45, coat=coat), scale, stretch, [(0.3, a), (0.72, b)], bump=bump)


def table(kind, half=26):
    """Mặt bàn thay cho khăn vải. stone: đá mài, tô màu được (vùng khăn); marble, walnut, oak, slate: màu cố định"""
    n = 2
    x, y = np.meshgrid(np.linspace(-half, half, n), np.linspace(-half, half, n))
    if kind == "stone":
        m = plain("table", (0.62,) * 3, 0.72, 0.3, rest=(0, 1, 0))
        noise_ramp(m, 0.55, (1, 1), [(0.25, (0.52,) * 3), (0.5, (0.62,) * 3), (0.8, (0.70,) * 3)], detail=12, distortion=0.15, bump=0.04)
    elif kind == "marble":
        m = plain("table", (0.8,) * 3, 0.22, 0.45, rest=(0, 1, 0))
        noise_ramp(m, 0.11, (1, 1.7), [(0.40, (0.62,) * 3), (0.485, (0.60,) * 3), (0.50, (0.44,) * 3), (0.515, (0.60,) * 3), (0.62, (0.64,) * 3)], detail=9, distortion=2.4)
    elif kind == "slate":
        m = plain("table", (0.05,) * 3, 0.55, 0.4)
        noise_ramp(m, 0.5, (1, 1), [(0.3, (0.035, 0.036, 0.040)), (0.75, (0.075, 0.075, 0.080))], detail=13, distortion=0.0, bump=0.05)
    else:
        a, b = {"walnut": ((0.055, 0.026, 0.013), (0.155, 0.080, 0.042)), "oak": ((0.36, 0.23, 0.13), (0.55, 0.39, 0.25))}[kind]
        m = wood("table", a, b, 0.48, 0.9, (0.22, 6), bump=0.006)
    return grid_mesh("table", np.stack([x, y, x * 0], -1), np.stack([x, y], -1), n, n, m)


def ball(name, r, loc, mat, sz=1.0):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, segments=48, ring_count=24, location=loc)
    o = bpy.context.object
    o.name = name
    o.scale.z = sz
    bpy.ops.object.shade_smooth()
    o.data.materials.append(mat)
    return o


def tube(name, pts, r, mat):
    c = bpy.data.curves.new(name, "CURVE")
    c.dimensions, c.bevel_depth, c.bevel_resolution = "3D", r, 3
    s = c.splines.new("POLY")
    s.points.add(len(pts) - 1)
    for q, v in zip(s.points, pts):
        q.co = (*v, 1)
    c.materials.append(mat)
    o = bpy.data.objects.new(name, c)
    scene.collection.objects.link(o)
    return o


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


def make_seal(wax):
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


# ---------- Khăn vải ----------
def make_cloth(mat, flat=(8.4, 4.6, 12.2), n=420, half=26):
    """flat = (nửa rộng, tâm y, nửa cao) vùng phẳng dưới món đồ"""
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
    d = np.hypot(np.clip(np.abs(x) - flat[0], 0, None), np.clip(np.abs(y - flat[1]) - flat[2], 0, None))
    k = np.clip((d - 0.2) / 4.5, 0, 1)
    z = z * k * k * (3 - 2 * k) + 0.0
    return grid_mesh("cloth", np.stack([x, y, z], -1), np.stack([x, y], -1), n, n, mat)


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


# ---------- Thời gian, chiếu điểm, dựng khung ----------
def ease(t, a, b):
    k = min(1, max(0, (t - a) / (b - a)))
    return k * k * k * (k * (k * 6 - 15) + 10)


RW, RH = 1080, 1920


def project(p):
    """Toạ độ cm trong cảnh -> điểm ảnh trên khung 1080x1920"""
    k = CAM_Z / (CAM_Z - p[..., 2]) / VIEW_W * RW
    return np.stack([RW / 2 + p[..., 0] * k, RH / 2 - p[..., 1] * k], -1)


def pct(v):
    return round(float(v) / RH * 100, 2)


def render(pose, dur, cut=1.0):
    """
    Dựng các khung theo --t hoặc --fps. cut: phần khung hình (từ trên) có chuyển động, hoặc hàm t -> (trên, dưới) cho dải
    có chuyển động ở giây t so với khung liền trước (chỉ với --master; hàng bắt đầu của từng khung ghi vào rows.json).
    """
    band = cut if callable(cut) and A.master else None
    cut = 1.0 if callable(cut) else cut
    EXT = ".exr" if A.master else ".png"
    os.makedirs(A.out, exist_ok=True)
    if A.t:
        jobs = [(f"t{float(v):.2f}", float(v)) for v in A.t.split(",")]
    else:
        i, n = (int(v) for v in A.part.split("/"))
        jobs = [(f"f{k:04d}", k / A.fps) for k in range(int(dur * A.fps) + 1) if k % n == i]
    if not A.t:
        # Phần khăn phía dưới không đổi suốt đoạn phim: chỉ vẽ lại phần trên (cut), ghép với khung đầu
        base = os.path.join(A.out, "base" + EXT)
        if not os.path.exists(base):
            pose(0)
            scene.render.filepath = base
            bpy.ops.render.render(write_still=True)
        BASE = None if A.master else Image.open(base).convert("RGB")
        CUT = int(H * cut)
        scene.render.use_border = scene.render.use_crop_to_border = True
        scene.render.border_min_x, scene.render.border_max_x = 0, 1
        scene.render.border_min_y, scene.render.border_max_y = 1 - CUT / H, 1
        if band:
            rows = {name: int(band(t)[0] * H) for name, t in jobs}
            with open(os.path.join(A.out, "rows.json"), "w") as f:
                json.dump(rows, f)
    for name, t in jobs:
        path = os.path.join(A.out, name + EXT)
        if not A.t and os.path.exists(path):
            continue
        if band and not A.t:
            scene.render.border_max_y = 1 - rows[name] / H
            scene.render.border_min_y = 1 - int(band(t)[1] * H) / H
        pose(t)
        scene.render.filepath = path
        bpy.ops.render.render(write_still=True)
        if not A.t and not A.master:
            im = Image.open(path).convert("RGB")
            full = BASE.copy()
            full.paste(im, (0, 0))
            full.save(path)
