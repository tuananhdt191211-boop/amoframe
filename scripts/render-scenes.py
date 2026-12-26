"""
Các màn mở bằng khung cảnh (PhotoOpening): --kind rem (rèm nhung), cua (cửa gỗ),
bong (bóng bay), den (đèn trời), tuyet (quả cầu tuyết), ly (ly sâm panh). Cách chạy như render-scroll.py.
"""
import sys

i = sys.argv.index("--kind")
KIND = sys.argv[i + 1]
del sys.argv[i : i + 2]
from blender_kit import *  # noqa: E402,F403

DUR = dict(rem=3.4, cua=3.2, bong=3.6, den=3.8, tuyet=3.0, ly=3.0)[KIND]
rng = np.random.default_rng(11)
smooth = lambda k: k * k * (3 - 2 * k)


def glow(name, w, h, z, stops, power, at=(0, 0)):
    """Mặt phát sáng chuyển màu dọc: nắng ngoài cửa, trời chiều"""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    N, L = m.node_tree.nodes, m.node_tree.links
    uv, sep, ramp, em = N.new("ShaderNodeUVMap"), N.new("ShaderNodeSeparateXYZ"), N.new("ShaderNodeValToRGB"), N.new("ShaderNodeEmission")
    ramp.color_ramp.interpolation = "EASE"
    for k, (p, c) in enumerate(stops):
        q = ramp.color_ramp.elements[k] if k < 2 else ramp.color_ramp.elements.new(p)
        q.position, q.color = p, (*c, 1)
    L.new(uv.outputs[0], sep.inputs[0]), L.new(sep.outputs[1], ramp.inputs[0]), L.new(ramp.outputs[0], em.inputs[0]), L.new(em.outputs[0], N["Material Output"].inputs[0])
    em.inputs[1].default_value = power
    mark(m, (0, 0, 0))
    x, y = np.meshgrid([-w, w], [-h, h])
    o = grid_mesh(name, np.stack([x, y, x * 0], -1), np.stack([(x / w + 1) / 2, (y / h + 1) / 2], -1), 2, 2, m)
    o.location = (*at, z)
    return o, em


def slab(name, x0, y0, x1, y1, z, d, mat, bevel=0.08):
    bpy.ops.mesh.primitive_cube_add(size=1, location=((x0 + x1) / 2, (y0 + y1) / 2, z + d / 2))
    o = bpy.context.object
    o.name, o.scale = name, (x1 - x0, y1 - y0, d)
    bpy.ops.object.transform_apply(location=True, rotation=False, scale=True)
    b = o.modifiers.new("b", "BEVEL")
    b.width, b.segments, b.harden_normals = bevel, 4, True
    bpy.ops.object.shade_smooth_by_angle(angle=0.7)
    o.data.materials.append(mat)
    return o


def group(name, obs):
    e = bpy.data.objects.new(name, None)
    scene.collection.objects.link(e)
    for o in obs:
        o.parent = e
    return e


def lathe(name, prof, mat, n=96, flat=False):
    """Khối tròn xoay quanh trục y từ (bán kính, y)"""
    p = np.array(prof, dtype=float)
    a = np.linspace(0, 2 * math.pi, n + 1)
    V = np.stack([p[:, :1] * np.cos(a), np.repeat(p[:, 1:2], n + 1, 1), p[:, :1] * np.sin(a)], -1)
    return grid_mesh(name, V, np.stack(np.broadcast_arrays(a[None] / 6.283, p[:, 1:2]), -1), len(p), n + 1, mat)


def glass(name, ior=1.45, rough=0.0, color=(1, 1, 1)):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    N, L = m.node_tree.nodes, m.node_tree.links
    g = N.new("ShaderNodeBsdfGlass")
    g.inputs["Color"].default_value, g.inputs["Roughness"].default_value, g.inputs["IOR"].default_value = (*color, 1), rough, ior
    L.new(g.outputs[0], N["Material Output"].inputs[0])
    mark(m, (0, 0, 0))
    return m


def shell(name, ior, color):
    """Vỏ thuỷ tinh mỏng: chỉ phản chiếu ở rìa, nhìn xuyên thẳng nên không có viền đen của khúc xạ"""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    N, L = m.node_tree.nodes, m.node_tree.links
    gl, tr, mx, fr = N.new("ShaderNodeBsdfGlossy"), N.new("ShaderNodeBsdfTransparent"), N.new("ShaderNodeMixShader"), N.new("ShaderNodeFresnel")
    gl.inputs["Roughness"].default_value, fr.inputs[0].default_value, tr.inputs[0].default_value = 0.02, ior, (*color, 1)
    L.new(fr.outputs[0], mx.inputs[0]), L.new(tr.outputs[0], mx.inputs[1]), L.new(gl.outputs[0], mx.inputs[2]), L.new(mx.outputs[0], N["Material Output"].inputs[0])
    mark(m, (0, 0, 0))
    return m


if KIND == "rem":
    M_V = plain("velvet", (0.36,) * 3, 0.85, 0.15, sheen=0.25, mask=(1, 0, 0))
    M_V.node_tree.nodes["Principled BSDF"].inputs["Sheen Roughness"].default_value = 0.4
    M_WALL = plain("wall", (0.62,) * 3, 0.9, 0.2, rest=(0, 1, 0))
    x, y = np.meshgrid(np.linspace(-24, 24, 4), np.linspace(-36, 36, 4))
    grid_mesh("wall", np.stack([x, y, x * 0 - 6], -1), np.stack([x, y], -1), 4, 4, M_WALL)
    M_SHEER = plain("sheer", (0.9,) * 3, 0.9, 0.1)
    nx, ny = 520, 170
    u, v = np.meshgrid(np.linspace(0, 1, nx), np.linspace(0, 1, ny))
    ph = rng.uniform(0, 6.28, 6)
    W = 15.5
    obs = []
    for s in (-1, 1):
        obs.append((s, grid_mesh(f"cur{s}", np.zeros((ny, nx, 3)), np.stack([u * 20, v * 40], -1), ny, nx, M_V, 0.08)))
    CUT = None

    def pose(t):
        k = ease(t, 0.1, 3.2)
        for s, o in obs:
            # u = 0 ở mép giữa, 1 ở mép ngoài; phần dưới đi trễ hơn phần trên
            lag = np.clip(k * 1.25 - 0.25 * (1 - v) * (1 - k) * 1.0, 0, 1)
            inner = -0.35 + 11.6 * lag - 1.2 * np.sin(math.pi * v) * lag
            q = u + 0.012 * np.sin(u * 17 + ph[0]) + 0.008 * np.sin(u * 41 + ph[1])
            X = inner + (W - inner) * q
            f = 8
            q2 = q + 0.030 * np.sin(q * 13 + ph[4] + s) + 0.016 * np.sin(q * 29 + ph[5] * s) + 0.006 * np.sin(v * 5 + q * 40)
            amp = 0.75 + 0.75 * lag
            sway = 0.5 * np.sin(v * 4 + ph[2] + 3 * k) * np.sin(k * math.pi)
            wv = np.sin(q2 * f * 2 * math.pi + 0.5 * np.sin(v * 3 + ph[3]) + (0.7 if s > 0 else 0) + sway)
            Z = amp * (0.85 * wv + (0.30 + 0.25 * np.sin(q * 11 + v)) * np.sin(q2 * f * 4 * math.pi + ph[4] + v) + 0.10 * np.sin(q2 * f * 7 * math.pi + v * 3) + 0.35 * np.sin(q * 9 + ph[5] + v * 2)) + 0.6 * (s > 0) * np.exp(-u * 20)
            Y = -21 + 42 * v + 0 * q
            set_verts(o, np.stack([s * X, Y, Z], -1))
elif KIND == "cua":
    M_P = plain("paint", (0.36,) * 3, 0.42, 0.4, mask=(1, 0, 0))
    noise_ramp(M_P, 1.4, (7, 0.35), [(0.3, (0.33,) * 3), (0.7, (0.38,) * 3)], detail=8, bump=0.012)
    mark(M_P, (1, 0, 0))
    M_WALL = plain("wall", (0.62,) * 3, 0.95, 0.15, rest=(0, 1, 0))
    noise_ramp(M_WALL, 0.7, (1, 1), [(0.3, (0.58,) * 3), (0.7, (0.65,) * 3)], detail=12, bump=0.05)
    mark(M_WALL, (0, 0, 0), (0, 1, 0))
    M_BR = plain("brass", (0.62, 0.44, 0.22), 0.25, 0.5, metal=1.0)
    w, yb, yt = 7.6, -17.0, 13.0
    slab("wl", -26, -40, -w - 1.3, 40, -2, 2.6, M_WALL, 0.05), slab("wr", w + 1.3, -40, 26, 40, -2, 2.6, M_WALL, 0.05), slab("wt", -26, yt + 1.3, 26, 40, -2, 2.6, M_WALL, 0.05)
    for a in ((-w - 1.5, -40, -w, yt + 1.5), (w, -40, w + 1.5, yt + 1.5), (-w - 1.5, yt, w + 1.5, yt + 1.5)):
        slab("fr", *a, -2, 3.1, M_P, 0.12)
        slab("fr2", a[0] + 0.35, a[1] + 0.35 * (a[1] > 0), a[2] - 0.35, a[3] - 0.35, 1.0, 0.35, M_P, 0.12)
    M_ST = plain("step", (0.42, 0.40, 0.37), 0.8)
    noise_ramp(M_ST, 0.8, (1, 1), [(0.3, (0.36, 0.34, 0.31)), (0.7, (0.47, 0.45, 0.41))], detail=12, bump=0.05)
    slab("step", -26, -40, 26, yb, -2, 5.2, M_ST, 0.15)
    g, em = glow("sun", 20, 30, -7, [(0.0, (0.80, 0.78, 0.60)), (0.42, (0.95, 0.88, 0.70)), (0.60, (1.0, 0.95, 0.84)), (1.0, (0.86, 0.93, 1.0))], 1.0)

    N, L = em.id_data.nodes, em.id_data.links
    geo, vo, rp, mx = N.new("ShaderNodeTexCoord"), N.new("ShaderNodeTexNoise"), N.new("ShaderNodeValToRGB"), N.new("ShaderNodeMix")
    vo.inputs["Scale"].default_value, vo.inputs["Detail"].default_value = 0.16, 1.2
    mx.data_type = "RGBA"
    for q, (ps, c) in zip(rp.color_ramp.elements, ((0.38, (0.30, 0.40, 0.17)), (0.62, (0.98, 0.93, 0.72)))):
        q.position, q.color = ps, (*c, 1)
    old = em.inputs[0].links[0].from_socket
    fac = N.new("ShaderNodeMapRange")
    fac.inputs[1].default_value, fac.inputs[2].default_value, fac.inputs[3].default_value, fac.inputs[4].default_value = 0.30, 0.72, 0.75, 0.0
    sep = next(n for n in N if n.bl_idname == "ShaderNodeSeparateXYZ")
    L.new(sep.outputs[1], fac.inputs[0]), L.new(geo.outputs["Object"], vo.inputs["Vector"]), L.new(vo.outputs[0], rp.inputs[0])
    L.new(fac.outputs[0], mx.inputs["Factor"]), L.new(old, mx.inputs[6]), L.new(rp.outputs[0], mx.inputs[7]), L.new(mx.outputs[2], em.inputs[0])

    def leaf(s):
        """Một cánh: khung, ba ô pano nổi, tay nắm đồng; gốc ở bản lề"""
        X = lambda a, b: (min(-s * a, -s * b), max(-s * a, -s * b))
        obs = []
        c0, c1 = X(0.04, w - 0.03)
        obs.append(slab("core", c0, yb + 0.05, c1, yt - 0.05, 0.0, 0.35, M_P, 0.03))
        ys = [yb + 0.05, yb + 2.0, yb + 8.4, yb + 9.8, yb + 22.0, yb + 23.4, yt - 1.6, yt - 0.05]
        for a, b in ((0.04, 1.5), (w - 1.5, w - 0.03)):
            q0, q1 = X(a, b)
            obs.append(slab("st", q0, ys[0], q1, ys[-1], 0.3, 0.45, M_P, 0.10))
        r0, r1 = X(1.45, w - 1.45)
        for a, b in ((0, 1), (2, 3), (4, 5), (6, 7)):
            obs.append(slab("rl", r0, ys[a], r1, ys[b], 0.3, 0.449, M_P, 0.10))
        for a, b in ((1, 2), (3, 4), (5, 6)):
            obs.append(slab("pn", r0 + 0.32, ys[a] + 0.32, r1 - 0.32, ys[b] - 0.32, 0.25, 0.42, M_P, 0.26))
        h = -s * (w - 0.75)
        obs += [slab("plate", h - 0.33, -4.6, h + 0.33, -0.4, 0.74, 0.08, M_BR, 0.06), ball("kn", 0.52, (h, -2.3, 1.55), M_BR, 0.75), tube("kns", [(h, -2.3, 0.8), (h, -2.3, 1.5)], 0.2, M_BR)]
        obs.append(ball("key", 0.12, (h, -3.7, 0.80), plain("dark", (0.02,) * 3, 0.6), 0.3))
        e = group(f"L{s}", obs)
        e.location = (s * w, 0, 0)
        return e

    LL, LR = leaf(-1), leaf(1)

    def pose(t):
        k = ease(t, 0.15, 3.0)
        LL.rotation_euler = (0, math.radians(96) * k, 0)
        LR.rotation_euler = (0, -math.radians(96) * ease(t, 0.22, 3.1), 0)
        em.inputs[1].default_value = 0.62 + 0.25 * k
elif KIND == "bong":
    M_WALL = plain("wall", (0.62,) * 3, 0.95, 0.15, rest=(0, 1, 0))
    x, y = np.meshgrid(np.linspace(-40, 40, 3), np.linspace(-60, 60, 3))
    grid_mesh("wall", np.stack([x, y, x * 0 - 9], -1), np.stack([x, y], -1), 3, 3, M_WALL)
    ms = []
    for nm, v0, mk in (("b1", 0.36, (1, 0, 0)), ("b2", 0.62, (0, 1, 0)), ("b3", 0.12, (0, 0, 1))):
        m = plain(nm, (v0,) * 3, 0.13, 0.5, mask=mk, coat=0.3)
        m.node_tree.nodes["Principled BSDF"].inputs["Subsurface Weight"].default_value = 0.25
        m.node_tree.nodes["Principled BSDF"].inputs["Subsurface Radius"].default_value = (0.5, 0.5, 0.5)
        ms.append(m)
    M_STR = plain("string", (0.75, 0.72, 0.68), 0.7)
    B = []
    th = np.linspace(0, math.pi, 60)
    pr = [(math.sin(a) * (1 + 0.05 * math.cos(a)), math.cos(a) * (1 + 0.28 * smooth(max(0, -math.cos(a))))) for a in th]
    pr += [(0.05, -1.29), (0.13, -1.40), (0.10, -1.42), (0.0, -1.38)]
    P = [(-6.2, 9.5, -1, 3.9, 1), (0.6, 11.5, -3, 4.1, 0), (7.0, 9.0, -1, 3.8, 2), (-3.4, 3.6, 2, 4.1, 0), (4.2, 3.4, 2.2, 4.2, 1), (-8.0, -2.0, -1, 3.7, 2), (0.2, -2.6, 3.2, 4.0, 1), (8.2, -3.0, -0.5, 3.8, 0), (-4.4, -8.2, 1, 3.8, 1), (4.0, -8.6, 1.6, 3.9, 0), (-0.4, -13.0, -1.5, 3.7, 0), (-8.6, -13.4, -2.5, 3.6, 0), (8.4, -13.6, -2.5, 3.7, 1), (-9.0, 15.8, -3.5, 3.6, 0), (6.6, 16.0, -3.5, 3.7, 1), (0.0, -20, 0, 3.8, 1), (-1.6, 18.5, -4.5, 3.5, 2)]
    for j, (bx, by, bz, r, c) in enumerate(P):
        o = lathe(f"bl{j}", [(q * r, z * r) for q, z in pr], ms[c], 72)
        s = tube(f"s{j}", [(0.25 * math.sin(k * 0.5 + j), -1.4 * r - k, -0.02 * k) for k in np.linspace(0, 40, 60)], 0.028, M_STR)
        e = group(f"B{j}", [o, s])
        B.append((e, bx, by, bz, rng.uniform(0, 6.28), rng.uniform(0, 0.6)))

    def pose(t):
        for e, bx, by, bz, p, dl in B:
            q = max(0, t - 0.5 * dl)
            up = 9.5 * q * q / (1 + 0.45 * q)
            e.location = (bx + 0.6 * math.sin(p + t * 1.6) * min(1, q) + bx * 0.05 * q, by + up, bz)
            e.rotation_euler = (0.05 * math.sin(p + t * 2), 0.3 * math.sin(p), 0.07 * math.sin(p * 2 + t * 1.8))
elif KIND == "den":
    world.node_tree.nodes["Background"].inputs[1].default_value = 0.05
    sun.energy = area.energy = 0.0
    glow("sky", 40, 60, -60, [(0.0, (0.62, 0.30, 0.17)), (0.16, (0.40, 0.17, 0.15)), (0.36, (0.13, 0.085, 0.13)), (0.62, (0.030, 0.038, 0.085)), (1.0, (0.010, 0.015, 0.042))], 0.62)
    m = bpy.data.materials.new("lamp")
    m.use_nodes = True
    N, L = m.node_tree.nodes, m.node_tree.links
    uv, sep, ramp, em, mix, add = N.new("ShaderNodeUVMap"), N.new("ShaderNodeSeparateXYZ"), N.new("ShaderNodeValToRGB"), N.new("ShaderNodeEmission"), N.new("ShaderNodeMixShader"), N.new("ShaderNodeAddShader")
    # Giấy đèn: nóng nhất ngay trên ngọn lửa, tắt dần lên đỉnh; mép ngoài tối hơn vì ánh sáng đi xiên qua giấy; nếp gấp dọc
    for k, (p, c) in enumerate([(0.0, (1.0, 0.50, 0.13)), (0.16, (1.0, 0.40, 0.075)), (0.42, (0.74, 0.19, 0.022)), (0.72, (0.34, 0.062, 0.008)), (1.0, (0.13, 0.022, 0.005))]):
        q = ramp.color_ramp.elements[k] if k < 2 else ramp.color_ramp.elements.new(p)
        q.position, q.color = p, (*c, 1)
    L.new(uv.outputs[0], sep.inputs[0]), L.new(sep.outputs[1], ramp.inputs[0]), L.new(ramp.outputs[0], em.inputs[0])
    nz, mm, mp = N.new("ShaderNodeTexNoise"), N.new("ShaderNodeMapRange"), N.new("ShaderNodeMapping")
    nz.inputs["Scale"].default_value, nz.inputs["Detail"].default_value = 5, 7
    mp.inputs["Scale"].default_value = (3.2, 0.7, 1)
    mm.inputs["From Min"].default_value, mm.inputs["From Max"].default_value = 0.3, 0.7
    mm.inputs["To Min"].default_value, mm.inputs["To Max"].default_value = 0.52, 1.0
    lw, edge, geo, inner = N.new("ShaderNodeLayerWeight"), N.new("ShaderNodeMapRange"), N.new("ShaderNodeNewGeometry"), N.new("ShaderNodeMapRange")
    lw.inputs["Blend"].default_value = 0.35
    edge.inputs["To Min"].default_value, edge.inputs["To Max"].default_value = 1.0, 0.42
    inner.inputs["To Min"].default_value, inner.inputs["To Max"].default_value = 1.0, 1.9  # mặt trong nhìn qua miệng đèn
    m1, m2 = N.new("ShaderNodeMath"), N.new("ShaderNodeMath")
    m1.operation = m2.operation = "MULTIPLY"
    L.new(uv.outputs[0], mp.inputs[0]), L.new(mp.outputs[0], nz.inputs["Vector"]), L.new(nz.outputs[0], mm.inputs[0])
    L.new(lw.outputs["Facing"], edge.inputs[0]), L.new(geo.outputs["Backfacing"], inner.inputs[0])
    L.new(mm.outputs[0], m1.inputs[0]), L.new(edge.outputs[0], m1.inputs[1]), L.new(m1.outputs[0], m2.inputs[0]), L.new(inner.outputs[0], m2.inputs[1])
    L.new(m2.outputs[0], em.inputs[1])
    L.new(em.outputs[0], N["Material Output"].inputs[0])
    mark(m, (0, 0, 0))
    M_RIM = plain("rim", (0.10, 0.05, 0.02), 0.8)
    M_FL = bpy.data.materials.new("flame")
    M_FL.use_nodes = True
    ef = M_FL.node_tree.nodes.new("ShaderNodeEmission")
    ef.inputs[0].default_value, ef.inputs[1].default_value = (1, 0.72, 0.30, 1), 7
    M_FL.node_tree.links.new(ef.outputs[0], M_FL.node_tree.nodes["Material Output"].inputs[0])
    mark(M_FL, (0, 0, 0))
    B = []
    LP = [(-5.2, 5.5, 2, 1.0), (5.0, 1.0, 3, 1.15), (-4.6, -7.0, 4, 1.25), (4.4, 11.2, -8, 0.8), (6.3, -11.0, -6, 0.85), (0.4, -16.5, 3, 1.05), (-8, 14.5, -20, 0.7), (0.6, 8.0, -26, 0.55), (-1.0, -3.0, -30, 0.5), (9.5, 7.5, -32, 0.5), (-10.5, -1.0, -32, 0.5), (2.8, 17.0, -34, 0.45), (-5.0, 11.0, -40, 0.36), (8.5, -4.6, -40, 0.36), (-9.0, -11.5, -36, 0.42), (2.2, -9.0, -42, 0.34), (-2.4, 14.6, -44, 0.3), (5.6, 5.6, -46, 0.28), (-6.4, 2.2, -46, 0.28)]
    for j, (bx, by, bz, sc) in enumerate(LP):
        n, a = 73, np.linspace(0, 2 * math.pi, 73)
        vv = (1 - (1 - np.linspace(0, 1, 40)) ** 1.6)[:, None]
        rad = np.where(vv < 0.62, 1.42 + 0.72 * np.sin(np.minimum(vv / 0.62, 1) * math.pi / 2) ** 1.2, 2.14 * np.sqrt(np.clip(1 - ((vv - 0.62) / 0.38) ** 2.6, 0, 1)))
        fold = 1 - np.clip(vv / 0.3, 0, 1) * 0.5  # nếp giấy rõ nhất gần miệng
        rad = rad * (1 + fold * 0.035 * np.abs(np.cos(a * 4 + j))[None] + 0.012 * np.sin(a * 9 + vv * 5))
        Y = vv * 5.2 - 2.6
        o = grid_mesh(f"la{j}", np.stack([rad * np.cos(a), Y + 0 * rad, rad * np.sin(a)], -1), np.stack(np.broadcast_arrays(a[None] / 2 + j, vv), -1), 40, n, m)
        rim = tube(f"ri{j}", [(1.46 * math.cos(q), -2.6, 1.46 * math.sin(q)) for q in np.linspace(0, 2 * math.pi, 48)], 0.05, M_RIM)
        fl = ball(f"fl{j}", 0.30, (0, -2.35, 0), M_FL, 1.0)
        fl.scale = (0.8, 1.9, 0.8)
        e = group(f"L{j}", [o, rim, fl])
        e.scale = (sc * 1.25,) * 3
        B.append((e, bx, by, bz, rng.uniform(0, 6.28)))

    def pose(t):
        for e, bx, by, bz, p in B:
            f = 1 / (1 + max(0, -bz) / 14)
            e.location = (bx + 0.5 * f * math.sin(p + t * 0.9), by + (1.0 * t + 1.35 * t * t) * f * 1.3, bz)
            e.rotation_euler = (-0.40 + 0.06 * math.sin(p + t), 0, 0.10 * math.sin(p + t * 1.1))
elif KIND == "tuyet":
    M_WALL = plain("wall", (0.62,) * 3, 0.95, 0.15, rest=(0, 1, 0))
    x, y = np.meshgrid(np.linspace(-40, 40, 3), np.linspace(-60, 60, 3))
    grid_mesh("wall", np.stack([x, y, x * 0 - 16], -1), np.stack([x, y], -1), 3, 3, M_WALL)
    scene.cycles.max_bounces = scene.cycles.transmission_bounces = 12
    R, cy = 7.4, 1.5
    M_WD = wood("base", (0.075, 0.034, 0.016), (0.20, 0.10, 0.05), coat=0.5)
    slab("shelf", -30, -40, 30, cy - R - 3.35, -14, 34, wood("shelf", (0.36, 0.23, 0.13), (0.55, 0.39, 0.25), 0.48, 0.9, (0.22, 6)), 0.2)
    yb = cy - R
    lathe("base", [(0, yb - 3.35), (6.5, yb - 3.35), (6.7, yb - 3.2), (6.7, yb - 2.6), (6.35, yb - 2.3), (6.1, yb - 1.2), (5.9, yb - 0.3), (6.0, yb + 0.1), (5.85, yb + 0.55), (5.3, yb + 1.35), (0, yb + 1.35)], M_WD, 128)
    lathe("trim", [(6.12, yb - 0.42), (6.2, yb - 0.3), (6.12, yb - 0.18), (5.9, yb - 0.18)], plain("brass", (0.72, 0.52, 0.28), 0.28, 0.5, metal=1.0), 128)
    # vỏ kính mỏng: phản chiếu ở rìa, nhìn xuyên thẳng (nhanh và sạch hơn khúc xạ thật)
    M_G = bpy.data.materials.new("glass")
    M_G.use_nodes = True
    N, L = M_G.node_tree.nodes, M_G.node_tree.links
    gl, tr, mx, fr = N.new("ShaderNodeBsdfGlossy"), N.new("ShaderNodeBsdfTransparent"), N.new("ShaderNodeMixShader"), N.new("ShaderNodeFresnel")
    gl.inputs["Roughness"].default_value, fr.inputs[0].default_value = 0.015, 1.38
    L.new(fr.outputs[0], mx.inputs[0]), L.new(tr.outputs[0], mx.inputs[1]), L.new(gl.outputs[0], mx.inputs[2]), L.new(mx.outputs[0], N["Material Output"].inputs[0])
    mark(M_G, (0, 0, 0))
    ball("globe", R, (0, cy, 0), M_G)
    M_SN = plain("snow", (0.86, 0.88, 0.92), 0.7, 0.3, 0.3)
    g0 = cy - 3.4
    a, q = np.meshgrid(np.linspace(0, 2 * math.pi, 160), np.linspace(0, 1, 60))
    rr = q * math.sqrt(R * R - 3.4**2) * 0.985
    hx, hz = rr * np.cos(a), rr * np.sin(a)
    H = lambda x, z: 0.45 * np.sin(x * 0.55 + 0.6) * np.cos(z * 0.5) + 0.2 * np.sin(x * 1.3 + z * 0.9) + 0.12 * np.sin(z * 2.1 - x)
    grid_mesh("ground", np.stack([hx, g0 + H(hx, hz) * (1 - q**4), hz], -1), np.stack([a, q], -1), 60, 160, M_SN)
    ks = np.linspace(-3.4, -R + 0.6, 24)
    lathe("fill", [(math.sqrt(R * R - k * k) * 0.985, cy + k) for k in ks], M_SN, 160)
    M_TREE = plain("tree", (0.055, 0.105, 0.065), 0.8, 0.2)
    M_TR = plain("trunk", (0.10, 0.055, 0.03), 0.8)

    def tree(x, z, h):
        y0 = g0 + float(H(np.array(x), np.array(z)))
        tube("tk", [(x, y0 - 0.2, z), (x, y0 + h * 0.3, z)], 0.07 * h, M_TR)
        n = 9
        for m, off, sc in ((M_TREE, 0, 1.0), (M_SN, 0.055 * h, 0.93)):
            V, F = [], []
            r2 = np.random.default_rng(int(abs(x * 100 + z * 10)))
            for j in range(n):
                yy, r = y0 + h * (0.16 + 0.80 * j / n), 0.36 * h * (1 - j / n) ** 0.9 * sc + 0.02
                cnt = 22
                ph = r2.uniform(0, 6)
                jit = r2.uniform(0.75, 1.12, cnt)
                for k in range(cnt):  # từng cành rủ, trên cành là tuyết
                    if m is M_SN and (k * 7 + j) % 5 < 2:
                        continue
                    an = ph + k * 2 * math.pi / cnt
                    w = 0.19 if m is M_TREE else 0.12
                    b = len(V)
                    rk = r * jit[k]
                    c = lambda rad, yv, da: (x + rad * math.cos(an + da), yv + off * (0.4 if m is M_SN else 0), z + rad * math.sin(an + da))
                    V += [c(0.02, yy + 0.16 * h, 0), c(rk * 0.6, yy + 0.05 * h, -w), c(rk, yy - 0.03 * h, 0), c(rk * 0.6, yy + 0.05 * h, w), c(rk * 0.6, yy + 0.085 * h, 0)]
                    F += [(b, b + 1, b + 4), (b + 1, b + 2, b + 4), (b + 2, b + 3, b + 4), (b + 3, b, b + 4)]
            me = bpy.data.meshes.new("tr")
            me.from_pydata(V, [], F)
            me.materials.append(m)
            scene.collection.objects.link(bpy.data.objects.new("tr", me))

    for q in ((-3.4, -1.6, 4.6), (-1.6, -3.4, 6.3), (3.3, -2.4, 5.6), (4.7, 0.2, 3.4), (-4.9, 0.6, 3.0), (1.3, -4.4, 4.6), (2.6, 1.6, 2.4), (-3.2, 2.2, 2.1)):
        tree(*q)
    # ngôi nhà gỗ nhỏ sáng đèn
    M_HW, M_LT = plain("house", (0.27, 0.15, 0.085), 0.75), bpy.data.materials.new("lit")
    M_LT.use_nodes = True
    e = M_LT.node_tree.nodes.new("ShaderNodeEmission")
    e.inputs[0].default_value, e.inputs[1].default_value = (1, 0.66, 0.28, 1), 3.0
    M_LT.node_tree.links.new(e.outputs[0], M_LT.node_tree.nodes["Material Output"].inputs[0])
    mark(M_LT, (0, 0, 0))
    hy = g0 - 0.2
    slab("hs", -1.0, hy, 1.5, hy + 1.9, -1.0, 1.9, M_HW, 0.03)
    me = bpy.data.meshes.new("gable")
    me.from_pydata([(-1.0, hy + 1.88, 0.88), (1.5, hy + 1.88, 0.88), (0.25, hy + 3.1, 0.88)], [], [(0, 1, 2)])
    me.materials.append(M_HW)
    scene.collection.objects.link(bpy.data.objects.new("gable", me))
    for s in (-1, 1):
        o = slab("rf", -0.12, -0.11, 1.95, 0.11, -1.2, 2.45, M_SN, 0.10)
        o.location = (0.25 + s * 0.0, hy + 3.22, 0)
        for v in o.data.vertices:
            v.co.y, v.co.z = v.co.y, v.co.z
        o.rotation_euler = (0, 0, -math.radians(44) if s > 0 else math.radians(180 + 44))
        o.location = (0.25, hy + 3.22, 0)
    slab("dr", 0.65, hy, 1.15, hy + 1.15, 0.9, 0.04, plain("door", (0.09, 0.045, 0.025), 0.7), 0.01)
    for wx in (-0.62, 0.0):
        slab("wn", wx, hy + 0.75, wx + 0.44, hy + 1.3, 0.9, 0.03, M_LT, 0.005)
    slab("ch", -0.75, hy + 2.3, -0.4, hy + 3.3, -0.4, 0.4, M_HW, 0.02)
    P = rng.normal(size=(420, 3))
    P = P / np.linalg.norm(P, axis=1)[:, None] * (rng.uniform(0, 1, 420)[:, None] ** (1 / 3)) * (R - 0.25)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=1)
    b0 = bpy.context.object
    b0.data.materials.append(M_SN)
    FL = []
    for k in range(420):
        o = bpy.data.objects.new(f"fl{k}", b0.data)
        scene.collection.objects.link(o)
        o.scale = (rng.uniform(0.035, 0.085),) * 3
        FL.append(o)
    b0.location = (0, -200, 0)

    def pose(t):
        w = 2.4 * ease(t, 0, 1.2) - 0.5 * t  # khuấy lên rồi rơi
        for k, o in enumerate(FL):
            x, y, z = P[k]
            a = 0.9 * (t - 0.15 * t * t) * (1 + 0.4 * math.sin(k))
            x, z = x * math.cos(a) + z * math.sin(a), -x * math.sin(a) + z * math.cos(a)
            lo = -3.2
            span = R - lo - 0.6
            y = lo + (y - lo + 1.5 * w * (1 + 0.3 * math.sin(k * 3)) + 0.25 * math.sin(k + t * 3)) % span
            m = math.sqrt(max(0.01, (R - 0.3) ** 2 - y * y))
            r = math.hypot(x, z)
            if r > m:
                x, z = x * m / r, z * m / r
            o.location = (x, cy + y, z)
elif KIND == "ly":
    M_WALL = plain("wall", (0.62,) * 3, 0.95, 0.15, rest=(0, 1, 0))
    noise_ramp(M_WALL, 0.25, (1, 1), [(0.3, (0.58,) * 3), (0.7, (0.65,) * 3)], detail=12, bump=0.03)
    mark(M_WALL, (0, 0, 0), (0, 1, 0))
    x, y = np.meshgrid(np.linspace(-40, 40, 3), np.linspace(-60, 60, 3))
    grid_mesh("wall", np.stack([x, y, x * 0 - 6], -1), np.stack([x, y], -1), 3, 3, M_WALL)
    M_ST = plain("marble", (0.8,) * 3, 0.2, 0.45)
    noise_ramp(M_ST, 0.16, (1, 1.7), [(0.40, (0.66,) * 3), (0.49, (0.62,) * 3), (0.50, (0.5,) * 3), (0.51, (0.62,) * 3), (0.62, (0.68,) * 3)], detail=9, distortion=2.4)
    slab("shelf", -30, -40, 30, -14.35, -6, 22, M_ST, 0.15)
    scene.cycles.max_bounces = scene.cycles.transmission_bounces = 12
    scene.cycles.transparent_max_bounces = 60
    G, WINE = shell("g", 1.32, (0.97, 0.98, 0.98)), shell("wine", 1.2, (1.0, 0.90, 0.66))
    # Rượu tự sáng nhẹ: nắng tán trong rượu, nếu không thì màu tường hắt qua làm rượu xỉn
    N, L = WINE.node_tree.nodes, WINE.node_tree.links
    em, add, out = N.new("ShaderNodeEmission"), N.new("ShaderNodeAddShader"), N["Material Output"]
    em.inputs[0].default_value, em.inputs[1].default_value = (1.0, 0.56, 0.15, 1), 0.11
    src = out.inputs[0].links[0].from_socket
    L.new(src, add.inputs[0]), L.new(em.outputs[0], add.inputs[1]), L.new(add.outputs[0], out.inputs[0])
    M_BUB = plain("bub", (1.0, 0.93, 0.74), 0.3, 0.5)
    M_FOAM = plain("foam", (0.95, 0.90, 0.78), 0.4, 0.5)
    outer = [(0, -11.0), (2.65, -11.0), (2.7, -10.9), (2.3, -10.72), (1.0, -10.45), (0.35, -10.0), (0.22, -9.0), (0.20, -4.0), (0.24, -2.2), (0.55, -1.2), (1.2, 0.2), (1.62, 2.4), (1.75, 5.0), (1.66, 7.6), (1.50, 9.6)]
    # ly tulip: mặt ngoài và mặt trong khép kín
    from numpy import interp
    yy = np.linspace(-1.0, 9.6, 80)
    ro = np.interp(yy, [q[1] for q in outer[9:]], [q[0] for q in outer[9:]])
    ks = np.ones(9) / 9
    ro = np.convolve(np.pad(ro, 4, "edge"), ks, "valid")
    inner = [(max(r - 0.09, 0), y) for r, y in zip(ro, yy)]
    prof = outer[:9] + [(r, y) for r, y in zip(ro, yy)] + [(ro[-1] - 0.045, 9.64)] + inner[::-1] + [(0, -1.02)]
    GL = []
    for s in (-1, 1):
        fy = 6.2
        wi = [(0, -0.98)] + [(r + 0.02, y) for r, y in inner if y < fy] + [(ro[60] - 0.07, fy), (0, fy)]
        obs = [lathe(f"gl{s}", prof, G, 120), lathe(f"wi{s}", wi, WINE, 120)]
        for k in range(130):
            q = rng.uniform(0, 1)
            yb = -0.6 + 6.7 * q
            a, f = rng.uniform(0, 6.28), rng.uniform(0, 1) ** 0.5
            o = ball(f"bu{s}{k}", rng.uniform(0.02, 0.05), (0, 0, 0), M_BUB)
            o["at"] = (yb, a, f)
            obs.append(o)
        for k in range(90):
            a = rng.uniform(0, 6.28)
            r = np.interp(fy, yy, ro) - 0.14 - 0.12 * abs(rng.normal())
            obs.append(ball(f"fo{s}{k}", rng.uniform(0.04, 0.09), (r * math.cos(a), fy + 0.02, r * math.sin(a)), M_BUB))
        e = group(f"G{s}", obs)
        e.scale = (1.3,) * 3
        GL.append((s, e))

    def pose(t):
        k = ease(t, 0.0, 1.1)
        b = 0.12 * math.exp(-4 * (t - 1.1)) * abs(math.sin(9 * (t - 1.1))) if t > 1.1 else 0
        for s, e in GL:
            # Hai ly nghiêng vào nhau, miệng ly chạm nhau còn chân ly vẫn rời
            e.location = (s * (4.3 - 1.45 * k + b), 0.32 * k, 3)
            e.rotation_euler = (0, 0, s * 0.07 * k)
        for o in bpy.data.objects:
            if o.name.startswith("bu"):  # bọt nổi lên theo lòng ly, không lọt ra ngoài
                yb, a, f = o["at"]
                h = -0.6 + ((yb + 0.6 + (2.2 + 1.5 * k) * t) % 6.7)
                r = f * max(np.interp(h, yy, ro) - 0.26, 0.05)
                o.location = (r * math.cos(a), h, r * math.sin(a))

render(pose, DUR)
