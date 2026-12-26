"""
Bông mẫu đơn nổi trên mặt nước, chạm thì nở (PhotoOpening, bộ hoa-…). Cách chạy như render-scroll.py.
"""
from blender_kit import *  # noqa: F403

scene.cycles.max_bounces, scene.cycles.diffuse_bounces, scene.cycles.transmission_bounces = 8, 6, 6

DUR = 3.8
# ---------- Mặt nước tối, gợn lăn tăn loang ra từ bông hoa ----------
M_WATER = plain("water", (0.10,) * 3, 0.03, 0.9, rest=(0, 1, 0))
nw = 460
wx, wy = np.meshgrid(np.linspace(-17, 17, nw), np.linspace(-26, 26, nw))
water = grid_mesh("water", np.stack([wx, wy, wx * 0], -1), np.stack([wx, wy], -1), nw, nw, M_WATER)


def ripple(t):
    r = np.hypot(wx, wy + 0.6)
    z = 0
    for t0, a in ((-3.2, 0.7), (-1.0, 0.8), (0.4, 1.0), (1.7, 0.8)):
        if t > t0:
            c = 4 + 4.2 * (t - t0)
            z = z + a * 0.085 * np.sin((r - c) * 2.6) * np.exp(-(((r - c) / 2.4) ** 2)) * np.exp(-0.28 * (t - t0)) * np.clip((t - t0) * 2, 0, 1)
    z = z + 0.012 * np.sin(wx * 0.9 + wy * 0.4 + t * 1.1) + 0.010 * np.sin(wy * 1.3 - wx * 0.5 - t * 0.9)
    set_verts(water, np.stack([wx, wy, z], -1))


CY = -0.6


def petal_material(name, base, tip, mask):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    N, L = m.node_tree.nodes, m.node_tree.links
    b = N["Principled BSDF"]
    uv = N.new("ShaderNodeUVMap")
    sep = N.new("ShaderNodeSeparateXYZ")
    L.new(uv.outputs[0], sep.inputs[0])
    ra = N.new("ShaderNodeValToRGB")
    ra.color_ramp.elements[0].color, ra.color_ramp.elements[1].color = (*base, 1), (*tip, 1)
    ra.color_ramp.elements[0].position, ra.color_ramp.elements[1].position = 0.05, 0.85
    # gân cánh chạy dọc
    mp = N.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (30, 2.2, 1)
    no = N.new("ShaderNodeTexNoise")
    no.inputs["Scale"].default_value = 1
    no.inputs["Detail"].default_value = 5
    L.new(uv.outputs[0], mp.inputs[0]), L.new(mp.outputs[0], no.inputs["Vector"])
    ad = N.new("ShaderNodeMath")
    ad.operation = "MULTIPLY_ADD"
    ad.inputs[1].default_value, ad.inputs[2].default_value = 0.5, -0.25
    L.new(no.outputs[0], ad.inputs[0])
    a2 = N.new("ShaderNodeMath")
    L.new(sep.outputs[1], a2.inputs[0]), L.new(ad.outputs[0], a2.inputs[1])
    L.new(a2.outputs[0], ra.inputs[0]), L.new(ra.outputs[0], b.inputs["Base Color"])
    bp = N.new("ShaderNodeBump")
    bp.inputs["Strength"].default_value, bp.inputs["Distance"].default_value = 0.7, 0.05
    L.new(no.outputs[0], bp.inputs["Height"]), L.new(bp.outputs[0], b.inputs["Normal"])
    b.inputs["Roughness"].default_value = 0.62
    b.inputs["Specular IOR Level"].default_value = 0.22
    b.inputs["Sheen Weight"].default_value = 0.5
    # cánh hoa mỏng: nắng xuyên qua
    tr = N.new("ShaderNodeBsdfTranslucent")
    L.new(ra.outputs[0], tr.inputs[0])
    mix = N.new("ShaderNodeMixShader")
    mix.inputs[0].default_value = 0.5
    L.new(b.outputs[0], mix.inputs[1]), L.new(tr.outputs[0], mix.inputs[2])
    L.new(mix.outputs[0], N["Material Output"].inputs[0])
    mark(m, mask)
    return m


M_PETAL = petal_material("petal", (0.16,) * 3, (0.60,) * 3, (1, 0, 0))
M_LEAF = petal_material("green", (0.030, 0.062, 0.020), (0.055, 0.105, 0.038), (0, 0, 0))
M_STAMEN = bpy.data.materials.new("stamen")
M_STAMEN.use_nodes = True
M_STAMEN.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.72, 0.42, 0.09, 1)
M_STAMEN.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.8
mark(M_STAMEN, (0, 0, 0))

NU, NV = 26, 23
U, V = np.meshgrid(np.linspace(0, 1, NU), np.linspace(-1, 1, NV), indexing="ij")
rng = np.random.default_rng(21)


class Petal:
    def __init__(self, i, n):
        k = i / (n - 1)  # 0 trong cùng, 1 ngoài cùng
        self.k = k
        self.az = i * 2.39996 + rng.uniform(-0.35, 0.35)
        self.L = (2.5 + 3.5 * k**0.8) * rng.uniform(0.93, 1.07)
        self.W = (1.15 + 1.75 * k**0.9) * rng.uniform(0.92, 1.1)
        self.base = 0.12 + 0.30 * k
        self.seed = rng.uniform(0, 6.28, 6)
        self.notch = rng.uniform(0.03, 0.10)
        self.jit = rng.uniform(-0.07, 0.07)
        self.z = 0.35 * (1 - k) + 0.25
        self.ob = grid_mesh(f"p{i}", np.zeros((NU, NV, 3)), np.stack([V * 0.5 + 0.5 + i, U], -1), NU, NV, M_PETAL)

    def shape(self, o):
        """o: 0 còn búp, 1 nở hết"""
        k, s = self.k, self.seed
        t0 = (0.30 + 0.12 * k) * (1 - o) + (0.22 + 1.0 * k**1.2) * o  # góc nghiêng ở gốc (0 = dựng đứng)
        t1 = (-0.62 + 0.10 * k) * (1 - o) + (-0.75 + 2.45 * k**1.1 + self.jit * 2.2) * o  # và ở đầu cánh
        tau = t0 + (t1 - t0) * U**1.25
        du = self.L / (NU - 1)
        rho = self.base + np.cumsum(np.sin(tau), 0) * du
        z = self.z + np.cumsum(np.cos(tau), 0) * du
        wid = self.W * np.sin(np.pi * np.clip(U, 0, 1) ** 0.62 * 0.80 + 0.12) ** 0.75
        wid = wid * (1 - 0.10 * (U > 0.999))
        lat = V * wid
        # lòng cánh: ôm vào khi còn búp, phẳng dần khi nở
        cup = (0.55 + 0.9 * k) * (1 - o) * 1.0 + (0.9 + 3.2 * k) * o + 0.35
        a = np.clip(lat / cup, -1.45, 1.45)
        x = cup * np.sin(a)
        back = cup * (1 - np.cos(a))
        # mép cánh gợn sóng, đầu cánh khuyết
        ruf = (0.05 + 0.13 * o) * U**2.6 * (np.sin(V * 3.1 + s[0]) + 0.35 * np.sin(V * 6.3 + s[1])) * (0.5 + np.abs(V))
        tip = -self.notch * self.L * np.exp(-((V / 0.22) ** 2)) * U**8 - 0.10 * self.L * np.abs(V) ** 3 * U**4
        nx, nz = np.cos(tau), -np.sin(tau)  # pháp tuyến hướng ra ngoài
        tx, tz = np.sin(tau), np.cos(tau)
        rr = rho - back * nx * 1.0 + ruf * nx + tip * tx
        zz = z - back * nz + ruf * nz + tip * tz
        zz = np.maximum(zz, 0.06 + 0.10 * (1 - k) + 0.05 * np.sin(V * 4 + s[2]))
        c, d = math.cos(self.az), math.sin(self.az)
        return np.stack([rr * c - x * d, rr * d + x * c + CY, zz], -1)


COUNT = 64
petals = [Petal(i, COUNT) for i in range(COUNT)]


# ---------- Lá ----------
def leaf(cx, cy, ang, ln, wd, lift, seed):
    n, m = 40, 21
    u, v = np.meshgrid(np.linspace(0, 1, n), np.linspace(-1, 1, m), indexing="ij")
    w = wd * np.sin(np.pi * u**0.72) ** 0.9
    y = v * w + 0.25 * np.sin(u * 2.4 + seed)
    x = u * ln
    z = 0.12 + lift * np.sin(np.pi * u) + 0.22 * np.abs(v) * w + 0.05 * np.sin(np.abs(v) * 3 - u * 26) * (np.abs(v) > 0.05)
    c, s = math.cos(ang), math.sin(ang)
    grid_mesh("leaf", np.stack([cx + x * c - y * s, cy + x * s + y * c, z], -1), np.stack([v * 0.5 + 0.5, u], -1), n, m, M_LEAF, 0.02)


for a, l, w, h, s in ((0.45, 8.6, 1.5, 0.5, 0), (-0.15, 7.6, 1.3, 0.3, 1), (2.75, 8.4, 1.45, 0.5, 2), (3.3, 7.8, 1.3, 0.3, 3), (-1.05, 7.4, 1.3, 0.4, 4), (4.15, 7.6, 1.35, 0.4, 5)):
    leaf(0.4 * math.cos(a), CY + 0.4 * math.sin(a), a, l, w, h, s)

# ---------- Nhị ----------
cv = bpy.data.curves.new("stamen", "CURVE")
cv.dimensions, cv.bevel_depth, cv.bevel_resolution = "3D", 0.022, 2
for i in range(120):
    a, r = rng.uniform(0, 6.28), math.sqrt(rng.uniform(0, 1)) * 0.85
    s = cv.splines.new("POLY")
    s.points.add(3)
    h = rng.uniform(1.2, 1.7)
    for j, q in enumerate(s.points):
        g = j / 3
        q.co = (r * (0.35 + 0.65 * g) * math.cos(a), CY + r * (0.35 + 0.65 * g) * math.sin(a), 0.5 + h * g, 1)
        q.radius = 1 if j < 3 else 2.6
cv.materials.append(M_STAMEN)
scene.collection.objects.link(bpy.data.objects.new("stamen", cv))


def pose(t):
    ripple(t)
    for p in petals:
        # cánh ngoài nở trước, cánh trong theo sau
        a = 0.1 + 1.1 * (1 - p.k)
        o = 0.10 * p.k + (1 - 0.10 * p.k) * ease(t, a, a + 2.5)
        set_verts(p.ob, p.shape(o))


render(pose, DUR)
