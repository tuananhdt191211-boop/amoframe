"""
Các màn mở bằng đồ vật (PhotoOpening): --kind ve (vé trong bao da hộ chiếu), lua (giấy can và ruy băng), qua (hộp quà),
trap (tráp sơn mài), nhan (hộp nhẫn nhung), kinh (ống kính), dia (đĩa than), phim (bảng quay phim), anh (xấp ảnh),
polaroid, mat (mặt dây chuyền bầu dục: nắp bật lên, trong là ảnh cưới). Cách chạy như render-scroll.py.
"""
import sys

i = sys.argv.index("--kind")
KIND = sys.argv[i + 1]
del sys.argv[i : i + 2]
from blender_kit import *  # noqa: E402,F403

DUR = dict(ve=3.4, lua=3.2, qua=3.2, trap=3.2, nhan=3.2, kinh=2.8, dia=3.4, phim=2.0, anh=3.4, polaroid=1.0, mat=3.4)[KIND]
rng = np.random.default_rng(5)
M_CARD = material("card", (0.80,) * 3, 0.94, "paper.png", 5, 1.0, 0.04, extra_noise=0.012)
mark(M_CARD, (0, 0, 0), (1, 0, 0))
M_BRASS = plain("brass", (0.72, 0.52, 0.28), 0.28, 0.5, metal=1.0)


def fabric(name, v, tile, mask, sheen=0.0, rough=0.9, bump=0.03, tex="linen.png"):
    m = material(name, (v,) * 3, rough, tex, tile, 1.0, bump, tint=0.3)
    m.node_tree.nodes["Principled BSDF"].inputs["Sheen Weight"].default_value = sheen
    mark(m, mask)
    return m


def box(name, w, h, d, mat, bevel=0.1, at=(0, 0, 0), seg=4):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(at[0], at[1], at[2] + d / 2))
    o = bpy.context.object
    o.name = name
    o.scale = (w, h, d)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    me = o.data
    uv = me.uv_layers.active.data
    for lp in me.loops:
        c = me.vertices[lp.vertex_index].co
        uv[lp.index].uv = (c.x + c.z * 0.7 + 20, c.y + c.z * 0.7 + 20)
    if bevel:
        b = o.modifiers.new("b", "BEVEL")
        b.width, b.segments = bevel, seg
        b.harden_normals = True
    bpy.ops.object.shade_smooth_by_angle(angle=0.7)
    me.materials.append(mat)
    return o


def rounded(w, h, r, n=10):
    P = []
    for cx, cy, a0 in ((w - r, h - r, 0), (-w + r, h - r, 1), (-w + r, -h + r, 2), (w - r, -h + r, 3)):
        for k in np.linspace(0, math.pi / 2, n):
            P.append((cx + r * math.cos(a0 * math.pi / 2 + k), cy + r * math.sin(a0 * math.pi / 2 + k)))
    return np.array(P)


def loft(name, outline, prof, mat, uvs=0.3, cap=True):
    """Xoay một mặt cắt quanh đường viền kín: prof = [(co vào, z)…]; vòng cuối được đậy kín"""
    n = len(outline)
    nx = np.roll(outline, -1, 0) - np.roll(outline, 1, 0)
    nx = np.stack([nx[:, 1], -nx[:, 0]], -1)
    nx /= np.linalg.norm(nx, axis=1)[:, None]
    V = [np.concatenate([outline - nx * p, np.full((n, 1), z)], 1) for p, z in prof]
    F = [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(len(prof) - 1) for i in range(n)]
    if cap:  # đậy bằng các vòng thu dần vào tâm (một mặt đa giác lớn bị sọc đen)
        o, z = outline - nx * prof[-1][0], prof[-1][1]
        c = outline.mean(0)
        for q in (0.75, 0.45, 0.15, 0.0005):
            V.append(np.concatenate([c + (o - c) * q, np.full((n, 1), z)], 1))
            j = len(V) - 2
            F += [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for i in range(n)]
    V = np.concatenate(V)
    me = bpy.data.meshes.new(name)
    me.from_pydata(V.tolist(), [], F)
    lay = me.uv_layers.new(name="UVMap")
    for lp in me.loops:
        c = V[lp.vertex_index]
        lay.data[lp.index].uv = (c[0] + c[2] + 20, c[1] + c[2] + 20)
    me.materials.append(mat)
    o = bpy.data.objects.new(name, me)
    scene.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o
    o.select_set(True)
    bpy.ops.object.shade_smooth_by_angle(angle=0.6)
    o.select_set(False)
    return o


def ring(name, r_in, r_out, z0, z1, mat, bevel=0.06, seg=160):
    a = np.linspace(0, 2 * math.pi, seg, endpoint=False)
    c = np.stack([np.cos(a), np.sin(a)], -1) * r_out
    w = r_out - r_in
    b = min(bevel, w / 2.2)
    return loft(name, c, [(0, z0), (0, z1 - b), (b * 0.3, z1 - b * 0.3), (b, z1), (w - b, z1), (w - b * 0.3, z1 - b * 0.3), (w, z1 - b), (w, z0)], mat, cap=False)


def paper(name, w, h, z, mat, at=(0, 0), frame=0.5, wave=0.03, th=0.05, n=(160, 200)):
    x, y = np.meshgrid(np.linspace(-w, w, n[0]), np.linspace(-h, h, n[1]))
    d = np.minimum(w - np.abs(x), h - np.abs(y))
    k = np.clip((d - frame) / 0.05 + 0.5, 0, 1)
    zz = z + wave * (1 + np.sin(x * 0.5 + 0.8) * np.sin(y * 0.42 + 1.3)) - 0.022 * k * k * (3 - 2 * k)
    o = grid_mesh(name, np.stack([x, y, zz * 0 + (zz - z)], -1), np.stack([x + 13, y + 7], -1), *x.shape, mat, th)
    o.location = (*at, z)
    return o


def ribbon(name, pts, half, mat, up=None, n=26, ripple=0.02):
    """Dải lụa theo đường pts (x, y, z); up: hướng bề rộng tại mỗi điểm (mặc định nằm ngang)"""
    P = np.array(pts, dtype=float)
    T = np.gradient(P, axis=0)
    T /= np.linalg.norm(T, axis=1)[:, None]
    side = np.cross(T, [0, 0, 1]) if up is None else np.array(up, dtype=float)
    side /= np.linalg.norm(side, axis=1)[:, None]
    nor = np.cross(side, T)
    v = np.linspace(-1, 1, n)
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
    hw = half if np.ndim(half) else np.full(len(P), half)
    Q = P[:, None] + side[:, None] * (v[None, :, None] * hw[:, None, None]) + nor[:, None] * (ripple * (np.sin(v * 5 + s[:, None] * 0.6) + 0.5 * np.sin(v * 11 - s[:, None] * 0.4)))[..., None]
    return grid_mesh(name, Q, np.stack(np.broadcast_arrays(v[None, :] * 0.6, s[:, None]), -1), len(P), n, mat, 0.015)


def group(name, obs):
    e = bpy.data.objects.new(name, None)
    scene.collection.objects.link(e)
    for o in obs:
        o.parent = e
    return e


CUT = None

if KIND == "ve":
    table("oak")
    M_HIDE = material("hide", (0.36,) * 3, 0.52, "paper.png", 1.7, 1.0, 0.05, tint=0.3, extra_noise=0.02)
    M_HIDE.node_tree.nodes["Principled BSDF"].inputs["Specular IOR Level"].default_value = 0.45
    mark(M_HIDE, (1, 0, 0))
    M_BAND = material("bandp", (0.62,) * 3, 0.9, "paper.png", 5, 0.9, 0.03)
    mark(M_BAND, (0, 1, 0))
    w, h, cy = 5.3, 7.0, -4.6
    box("under", 2 * w, 2 * h, 0.10, M_HIDE, 0.05, (0, cy, 0))
    x, y = np.meshgrid(np.linspace(-w, w, 420), np.linspace(-h, h, 540))
    d = np.minimum(w - np.abs(x), h - np.abs(y))
    sm = lambda q, s: (lambda k: k * k * (3 - 2 * k))(np.clip(q / s + 0.5, 0, 1))
    dent = 0.028 * (sm(0.04 - np.abs(d - 0.55), 0.04) + sm(0.025 - np.abs(d - 0.75), 0.03))
    r = np.hypot(x, y - 0.4)
    R = 2.1
    g = sm(0.05 - np.abs(r - R), 0.05)
    for q in (0.0, 0.45, 0.8):  # kinh tuyến
        g = np.maximum(g, sm(0.035 - np.abs(np.hypot(x / max(q, 0.02), y - 0.4) - R) * max(q, 0.02) ** 0.5 * 0.7, 0.04) if q else sm(0.035 - np.abs(x), 0.04) * (r < R))
    for q in (-1.15, 0, 1.15):
        g = np.maximum(g, sm(0.035 - np.abs(y - 0.4 - q - 0.0), 0.04) * (r < R))
    for q, l in ((-3.6, 2.4), (-4.1, 1.6)):
        g = np.maximum(g, sm(0.06 - np.abs(y - q), 0.05) * (np.abs(x) < l))
    z = 0.42 + 0.03 * np.sin(x * 0.5 + 1) * np.sin(y * 0.4) - dent - 0.05 * g
    z = z - 0.34 * np.clip(1 - d / 0.22, 0, 1) ** 2.2
    grid_mesh("front", np.stack([x, y + cy, z], -1), np.stack([x, y], -1), *x.shape, M_HIDE)
    # đường chỉ may
    M_TH = plain("thread", (0.55, 0.47, 0.36), 0.8)
    for sx in (-1, 1):
        for k in np.arange(-h + 0.4, h - 0.3, 0.36):
            tube(f"st{sx}{k:.2f}", [(sx * (w - 0.3), cy + k, 0.355), (sx * (w - 0.3), cy + k + 0.13, 0.405), (sx * (w - 0.3), cy + k + 0.24, 0.355)], 0.026, M_TH)
    tw, tl = 4.55, 6.6
    tick = paper("ticket", tw, tl, 0.0, M_CARD, frame=99, wave=0.02)
    head = paper("head", tw, 0.75, 0.075, M_BAND, at=(0, tl - 0.75), frame=99, wave=0.0, th=0.01)
    dots = [ball(f"perf{k}", 0.045, (px, -tl + 2.5, 0.055), M_HIDE, 0.12) for k, px in enumerate(np.linspace(-tw + 0.2, tw - 0.2, 34))]
    T = group("T", [tick, head, *dots])
    CUT = lambda t: (0.12, 0.62)

    def pose(t):
        k = ease(t, 0.15, 2.9)
        T.location = (0.05 * math.sin(k * 3), cy + h - tl + 1.35 + 9.0 * k, 0.16)
        T.rotation_euler = (0, 0, 0.012 * math.sin(k * math.pi))
elif KIND == "lua":
    table("stone")
    M_BACK = material("back", (0.36,) * 3, 0.9, "paper.png", 5, 0.9, 0.03, extra_noise=0.012)
    mark(M_BACK, (1, 0, 0))
    paper("back", 6.3, 8.0, 0.03, M_BACK, frame=99, wave=0.01)
    paper("card", 5.6, 7.3, 0.12, M_CARD)
    M_VEL = plain("vellum", (0.74,) * 3, 0.45, 0.35, mask=(0, 1, 0))
    N, L = M_VEL.node_tree.nodes, M_VEL.node_tree.links
    tr, mix = N.new("ShaderNodeBsdfTransparent"), N.new("ShaderNodeMixShader")
    tl_, add = N.new("ShaderNodeBsdfTranslucent"), N.new("ShaderNodeMixShader")
    tl_.inputs[0].default_value = (0.8, 0.8, 0.8, 1)
    add.inputs[0].default_value, mix.inputs[0].default_value = 0.5, 0.80
    L.new(N["Principled BSDF"].outputs[0], add.inputs[1]), L.new(tl_.outputs[0], add.inputs[2])
    L.new(tr.outputs[0], mix.inputs[1]), L.new(add.outputs[0], mix.inputs[2]), L.new(mix.outputs[0], N["Material Output"].inputs[0])
    vx, vy = np.meshgrid(np.linspace(-5.95, 5.95, 90), np.linspace(-7.7, 7.7, 260))
    vel = grid_mesh("vellum", np.zeros((*vx.shape, 3)), np.stack([vx, vy], -1), *vx.shape, M_VEL)
    M_SILK = fabric("silk", 0.12, 1.6, (0, 0, 1), 0.2, 0.4, 0.006)
    q = np.linspace(-1, 1, 240) * 7.1
    ov = np.clip((np.abs(q) - 6.35) / 0.4, 0, 1)
    band = ribbon("band", np.stack([q, 0 * q, 0.38 - 0.34 * ov * ov * (3 - 2 * ov)], -1), 0.85, M_SILK)
    a = np.linspace(0, 1, 90)[:, None]
    tl1 = ribbon("t1", np.concatenate([-0.1 - 1.7 * a - 0.4 * np.sin(a * 3), -0.2 - 5.2 * a, 0.52 + 0.12 * np.sin(a * 7) - 0.03 * a], 1), 0.42, M_SILK)
    tl2 = ribbon("t2", np.concatenate([0.1 + 1.6 * a + 0.35 * np.sin(a * 3), -0.2 - 4.6 * a, 0.50 + 0.10 * np.sin(a * 6 + 1) - 0.03 * a], 1), 0.42, M_SILK)
    wax = wax_material((0.12,) * 3)
    mark(wax, (0, 0, 1))
    seal = make_seal(wax)
    seal.scale = (0.9,) * 3
    seal.location = (0, 0, 0.50)
    S = group("S", [band, tl1, tl2, seal])
    CUT = lambda t: (0.0, 1.0)

    def pose(t):
        k = ease(t, 0.1, 1.5)
        S.location = (0, -26 * k, 0.15 * math.sin(k * math.pi))
        S.rotation_euler = (0, 0, -0.10 * k)
        s = 29 * ease(t, 0.75, 3.0)
        g = (vy + 7.7) / 15.4
        lift = math.sin(min(1, s / 12) * math.pi / 2) * (0.8 * np.exp(-g * 3.0) + 0.12 * np.sin(vy * 0.9 - s * 0.4) + 0.12)
        set_verts(vel, np.stack([vx, vy + s, 0.27 + 0.02 * np.sin(vx * 0.7) * np.sin(vy * 0.6) + lift], -1))
elif KIND in ("qua", "trap"):
    gift = KIND == "qua"
    table("oak" if gift else "slate")
    if gift:
        M_BOX = material("box", (0.36,) * 3, 0.75, "paper.png", 4, 0.9, 0.03, extra_noise=0.01)
        M_IN = material("tissue", (0.62,) * 3, 0.85, "paper.png", 5, 0.6, 0.03)
    else:
        M_BOX = plain("lacquer", (0.36,) * 3, 0.07, 0.6, coat=1.0)
        M_BOX.node_tree.nodes["Principled BSDF"].inputs["Coat Roughness"].default_value = 0.03
        M_IN = plain("lacquer-in", (0.62,) * 3, 0.25, 0.5, coat=0.5)
    mark(M_BOX, (1, 0, 0)), mark(M_IN, (0, 1, 0))
    w, h = 6.4, 8.0
    o = rounded(w, h, 0.25 if gift else 0.9)
    loft("base", o, [(0, 0), (0, 2.0), (0.06, 2.05), (0.20, 2.05), (0.26, 2.0), (0.26, 0.35)], M_BOX)
    if gift:  # giấy lót nhàu
        x, y = np.meshgrid(np.linspace(-w + 0.27, w - 0.27, 300), np.linspace(-h + 0.27, h - 0.27, 360))
        d = np.minimum(w - 0.27 - np.abs(x), h - 0.27 - np.abs(y))
        z = 0
        for k in range(16):
            a, f, p = rng.uniform(0, 3.14), rng.uniform(0.5, 1.8), rng.uniform(0, 6.28)
            z = z + (0.13 / f**0.5) * np.abs(np.sin((x * math.cos(a) + y * math.sin(a)) * f + p + 0.6 * np.sin(x * 0.7 + k) * np.cos(y * 0.6 - k)))
        z = z * 0.62
        z = 0.62 + z * np.clip(1.2 - d / 2.2, 0.12, 1) + 0.30 * np.clip(1 - d / 1.2, 0, 1) ** 1.5
        z = np.minimum(z, 1.9 + 0.05 * np.tanh(z - 1.9))
        grid_mesh("tissue", np.stack([x, y, z], -1), np.stack([x, y], -1), *x.shape, M_IN, 0.02)
    else:
        loft("inner", rounded(w - 0.28, h - 0.28, 0.7), [(0, 1.9), (0, 0.6), (0.3, 0.42), (0.31, 0.42)], M_IN)
    paper("card", 5.0 if gift else 5.35, 6.6 if gift else 6.95, 1.28 if gift else 0.75, M_CARD, wave=0.02)
    lw, lh = (w + 0.12, h + 0.12)
    lid = loft("lid", rounded(lw, lh, 0.3 if gift else 1.0), [(0, 1.2 if gift else 1.7), (0, 2.42), (0.05, 2.50), (0.13, 2.54), (0.27, 2.56)] if gift else [(0, 1.7), (0, 2.3), (0.10, 2.52), (0.40, 2.68), (0.93, 2.78), (0.94, 2.78)], M_BOX)
    parts = [lid]
    if gift:
        M_SILK = fabric("silk", 0.12, 1.6, (0, 0, 1), 0.3, 0.38, 0.006)
        zt, r = 2.60, 0.62
        for ax in (0, 1):
            L_ = lw if ax == 0 else lh
            q = np.linspace(-1, 1, 260) * (L_ + 1.0)
            ov = np.clip((np.abs(q) - L_ - 0.02) / 0.2, 0, 1)
            zz = zt + 0.012 * ax - np.clip(np.abs(q) - L_ - 0.02, 0, 9) * 1.4
            p = np.sign(q) * np.minimum(np.abs(q), L_ + 0.05)
            P = np.stack([p, 0 * p, zz], -1) if ax == 0 else np.stack([0 * p, p, zz], -1)
            side = np.tile([0, 1, 0] if ax == 0 else [1, 0, 0], (len(q), 1))
            parts.append(ribbon(f"wrap{ax}", P, r, M_SILK, up=side))
        # nơ: hai vòng, hai đuôi, nút thắt
        for sx, tilt in ((-1, 0.18), (1, -0.12)):
            a = np.linspace(0, 1, 160)
            lx = 3.9 * np.sin(a * math.pi) ** 0.85
            lz = 0.12 + 1.25 * np.sin(a * 2 * math.pi) * 0.55 + 0.75 * np.sin(a * math.pi)
            ly = tilt * lx
            hw = 0.30 + 0.75 * np.sin(a * math.pi) ** 0.8
            P = np.stack([sx * lx, sx * ly, zt + lz], -1)
            parts.append(ribbon(f"loop{sx}", P, hw, M_SILK, up=np.tile([-sx * tilt * 0.6, 1, 0.12 * sx], (160, 1)), ripple=0.05))
        for sx, ln in ((-1, 5.4), (1, 4.9)):
            a = np.linspace(0, 1, 120)
            P = np.stack([sx * (0.2 + 2.3 * a + 0.35 * np.sin(a * 5)), -0.2 - ln * a, zt + 0.16 + 0.22 * np.sin(a * 7) ** 2 * (1 - a) + 0.02], -1)
            parts.append(ribbon(f"tail{sx}", P, 0.35 + 0.25 * a, M_SILK, ripple=0.04))
        a = np.linspace(0, 2 * math.pi, 60)
        parts.append(ribbon("knot", np.stack([0 * a, 0.62 * np.cos(a), zt + 0.42 + 0.42 * np.sin(a)], -1), 0.46, M_SILK, up=np.tile([1, 0.08, 0], (60, 1)), ripple=0.05))
    else:  # cành hoa khảm trai trên nắp
        M_PEARL = plain("pearl", (0.80, 0.80, 0.76), 0.16, 0.6, coat=0.6)
        noise_ramp(M_PEARL, 0.9, (1, 1), [(0.3, (0.62, 0.78, 0.74)), (0.5, (0.86, 0.84, 0.80)), (0.7, (0.86, 0.68, 0.74))], detail=3)

        def leafm(x, y, a, ln, wd, e=0.75, f=1.0):
            ks = np.linspace(0, 1, 18)
            P = [(ln * k, wd * max(0, math.sin(math.pi * k**e)) ** f) for k in ks] + [(ln * k, -wd * max(0, math.sin(math.pi * k**e)) ** f) for k in ks[::-1][1:-1]]
            P = P[::-1]
            c, s = math.cos(a), math.sin(a)
            me = bpy.data.meshes.new("in")
            zl = 2.79 + 0.0015 * (len(parts) % 40)
            co = [(x + p * c - q * s, y + p * s + q * c, zl) for p, q in P]
            me.from_pydata(co, [], [tuple(range(len(P)))])
            lay = me.uv_layers.new(name="UVMap")
            for lp in me.loops:
                lay.data[lp.index].uv = (co[lp.vertex_index][0] + a, co[lp.vertex_index][1] + ln * 3)
            me.materials.append(M_PEARL)
            ob = bpy.data.objects.new("in", me)
            scene.collection.objects.link(ob)
            parts.append(ob)

        def stem(x, y, a, turn, ln, n, size):
            pts = [(x, y, 2.787)]
            for k in range(n):
                q = k / (n - 1)
                x, y, a = x + ln / n * math.cos(a), y + ln / n * math.sin(a), a + turn / n
                pts.append((x, y, 2.787))
                if k % 2 == 1:
                    for s in (1, -1):
                        leafm(x, y, a + s * 0.8, size * (1 - 0.5 * q), size * 0.17 * (1 - 0.4 * q))
            parts.append(tube("stem", pts, 0.022, M_PEARL))

        def bloom(x, y, r):
            for n, rr in ((8, 1.0), (6, 0.62)):
                for k in range(n):
                    a = k * 2 * math.pi / n + rr
                    leafm(x + 0.12 * r * math.cos(a), y + 0.12 * r * math.sin(a), a, r * rr, r * rr * 0.30, 1.5, 0.75)

        stem(-3.6, -5.6, 1.15, -0.9, 9.0, 17, 1.15), stem(-2.6, -5.9, 0.35, 0.8, 5.6, 11, 0.95), stem(1.2, 2.2, 1.6, 0.9, 3.4, 7, 0.8)
        bloom(-1.7, -2.6, 1.55), bloom(1.5, 1.3, 1.25), bloom(1.1, -4.6, 1.0)
    LID = group("LID", parts)

    def pose(t):
        k = ease(t, 0.15, 3.0)
        if gift:
            LID.location = (0, 34 * k**1.6, 13 * math.sin(k * math.pi * 0.5))
            LID.rotation_euler = (-0.22 * math.sin(k * math.pi), 0, 0.05 * k)
        else:
            LID.location = (0, -30 * k, 0.6 * min(1, k * 6))
elif KIND == "nhan":
    table("marble")
    M_VEL = plain("velvet", (0.36,) * 3, 0.95, 0.1, sheen=1.0, mask=(1, 0, 0))
    b = M_VEL.node_tree.nodes["Principled BSDF"]
    b.inputs["Sheen Roughness"].default_value = 0.35
    M_SAT = fabric("satin", 0.62, 1.2, (0, 1, 0), 0.2, 0.42, 0.004)
    M_GOLD = plain("gold", (0.90, 0.66, 0.40), 0.10, 0.5, metal=1.0)
    s0, rr = 4.9, 1.3
    o = rounded(s0, s0, rr, 16)
    loft("box", o, [(0.12, 0), (0, 0.15), (0, 2.6), (0.05, 2.66), (0.42, 2.66), (0.50, 2.6), (0.5, 1.6)], M_VEL)
    ring_o = rounded(s0 + 0.02, s0 + 0.02, rr, 16)
    loft("trim", ring_o, [(0.02, 2.52), (-0.03, 2.55), (-0.03, 2.66), (0.02, 2.69), (0.10, 2.69)], M_BRASS, cap=False)
    # đệm lụa phồng, rãnh giữa cắm nhẫn
    x, y = np.meshgrid(np.linspace(-1, 1, 240), np.linspace(-1, 1, 240))
    q = 4.42
    rad = (np.abs(x) ** 5 + np.abs(y) ** 5) ** 0.2
    puff = 2.55 * np.clip(1 - rad**9, 0, 1) ** 0.5
    slot = np.exp(-((y / 0.045) ** 2)) * np.clip(1.0 - np.abs(x) / 0.62, 0, 1) ** 0.3
    pl = 0.03 * np.sin(np.arctan2(y, x) * 24) * rad**3
    z = 1.0 + 0.62 * puff - 0.55 * slot + pl
    grid_mesh("cushion", np.stack([x * q, y * q, z], -1), np.stack([x * q, y * q], -1), 240, 240, M_SAT)
    # nhẫn cắm đứng, nghiêng về phía máy ảnh
    th, ph = np.meshgrid(np.linspace(0, 2 * math.pi, 200), np.linspace(0, 2 * math.pi, 28), indexing="ij")
    R, r = 1.55, 0.145
    P = np.stack([(R + r * np.cos(ph)) * np.cos(th), r * 1.25 * np.sin(ph), (R + r * np.cos(ph)) * np.sin(th)], -1)
    rg = grid_mesh("ring", P, np.stack([th, ph], -1), 200, 28, M_GOLD)
    M_DIA = bpy.data.materials.new("dia")
    M_DIA.use_nodes = True
    bd = M_DIA.node_tree.nodes["Principled BSDF"]
    bd.inputs["Base Color"].default_value = (1, 1, 1, 1)
    bd.inputs["Roughness"].default_value, bd.inputs["IOR"].default_value = 0.0, 2.2
    bd.inputs["Transmission Weight"].default_value = 0.55
    mark(M_DIA, (0, 0, 0))
    V, n = [], 16
    for rr_, zz, off in ((0.0, -0.46, 0), (0.62, 0.0, 0), (0.62, 0.05, 0), (0.50, 0.20, 0.5), (0.34, 0.27, 0)):
        V.append([(rr_ * math.cos((k + off) * 2 * math.pi / n), rr_ * math.sin((k + off) * 2 * math.pi / n), zz) for k in range(n)])
    F = [(j * n + k, j * n + (k + 1) % n, (j + 1) * n + (k + 1) % n, (j + 1) * n + k) for j in range(4) for k in range(n)] + [tuple(4 * n + k for k in range(n))]
    me = bpy.data.meshes.new("dia")
    me.from_pydata([c for l in V for c in l], [], F)
    me.materials.append(M_DIA)
    dia = bpy.data.objects.new("dia", me)
    scene.collection.objects.link(dia)
    dia.location = (0, 0, R + 0.52)
    pr = [tube(f"prong{k}", [(0.30 * math.cos(a), 0.30 * math.sin(a), R + 0.05), (0.60 * math.cos(a), 0.60 * math.sin(a), R + 0.45), (0.56 * math.cos(a), 0.56 * math.sin(a), R + 0.66)], 0.05, M_GOLD) for k, a in enumerate(np.arange(6) * math.pi / 3 + 0.3)]
    G = group("G", [rg, dia, *pr])
    G.location, G.rotation_euler = (0, 0.1, 2.35), (0.62, 0, 0.0)
    # nắp: bản lề phía trên
    lid = loft("lid", rounded(s0, s0, rr, 16) - [0, s0], [(0, 0.03), (0, 1.0), (0.10, 1.5), (0.35, 1.85), (0.7, 2.05), (1.2, 2.13), (1.21, 2.13)], M_VEL)
    lin = loft("lid-in", rounded(s0 - 0.4, s0 - 0.4, rr - 0.3, 16) - [0, s0], [(-0.38, 0.03), (0, 0.03), (0.12, 0.35), (0.45, 0.75), (0.9, 0.92), (0.91, 0.92)], M_SAT)
    trm = loft("trim2", rounded(s0 + 0.02, s0 + 0.02, rr, 16) - [0, s0], [(0.02, 0.0), (-0.03, 0.03), (-0.03, 0.12), (0.02, 0.15)], M_BRASS, cap=False)
    LID = group("LID", [lid, lin, trm])
    LID.location = (0, s0, 2.70)
    ALL = group("ALL", [o for o in scene.objects if o.parent is None and o.type == "MESH" and o.name.split(".")[0] in ("box", "trim", "cushion")] + [G, LID])
    ALL.scale, ALL.location = (1.32,) * 3, (0, -2.2, 0)
    CUT = lambda t: (0.06, 0.84)

    def pose(t):
        LID.rotation_euler = (math.radians(118) * ease(t, 0.15, 2.8), 0, 0)
        LID.rotation_euler.x *= -1
elif KIND == "mat":
    # Mặt dây chuyền vàng bầu dục nằm trên khăn, luồn dải lụa. Bản lề ở mép trên: nắp bật ngửa lên phía trên, trong
    # đáy là tấm giấy bầu dục (vùng "card": PhotoOpening đặt ảnh cưới hoặc in tên lên đó), lòng nắp lót lụa.
    # Bầu dục, không hình tim: tim mở đôi là tim vỡ (chủ dự án dặn).
    # Khăn lanh pha lụa: ánh sheen mềm, gợn nếp ở hai mép
    M_CLOTH = material("cloth", (0.62,) * 3, 0.78, "linen.png", 11, 1.0, 0.04, tint=0.8)
    cb = M_CLOTH.node_tree.nodes["Principled BSDF"]
    cb.inputs["Sheen Weight"].default_value, cb.inputs["Sheen Roughness"].default_value = 0.7, 0.35
    mark(M_CLOTH, (0, 0, 0), (0, 1, 0))
    make_cloth(M_CLOTH, flat=(5.8, 2.0, 12.5))
    M_GOLD = plain("gold", (0.98, 0.74, 0.36), 0.07, 0.5, metal=1.0)
    noise_ramp(M_GOLD, 22, (1, 6), [(0.35, (0.97, 0.72, 0.34)), (0.65, (1.0, 0.77, 0.38))], detail=6, distortion=0.2, bump=0.0012)
    M_LINE = fabric("lining", 0.62, 1.0, (0, 1, 0), 0.3, 0.45, 0.004)
    M_SILK = fabric("silk", 0.12, 1.6, (0, 0, 1), 0.25, 0.38, 0.006)
    M_PEARL = plain("pearl", (0.86, 0.84, 0.80), 0.22, 0.6, sheen=0.4, coat=0.8)
    # Vàng bóng soi thấy căn phòng: vài tấm tối phía trên (chỉ hiện trong ánh phản chiếu) để vòm nắp có sáng tối
    M_DARK = plain("room", (0.02,) * 3, 0.9, 0.0)
    for k, (x0, y0, w_, h_, rz) in enumerate(((-70, -10, 60, 140, 0.0), (20, 35, 60, 20, 0.35), (25, -60, 50, 25, -0.3))):
        bpy.ops.mesh.primitive_plane_add(size=1, location=(x0 + w_ / 2, y0, 75))
        pl = bpy.context.object
        pl.scale, pl.rotation_euler = (w_, h_, 1), (0, 0, rz)
        pl.data.materials.append(M_DARK)
        pl.visible_camera = pl.visible_diffuse = pl.visible_shadow = pl.visible_transmission = False
    EA, EB = 4.5, 5.6  # nửa trục ngang, dọc (cm)
    YC = -3.0  # tâm mặt dây chuyền lúc đóng
    HZ = 0.74  # độ cao bản lề

    def ellipse(a, b, n=180):
        t = np.linspace(0, 2 * math.pi, n, endpoint=False)
        return np.stack([a * np.cos(t), b * np.sin(t)], -1)

    def disc(name, a, b, z, mat, dome=0.0):
        r, f = np.meshgrid(np.linspace(0, 1, 40), np.linspace(0, 2 * math.pi, 181), indexing="ij")
        x, y = a * r * np.cos(f), b * r * np.sin(f)
        zz = z + dome * (1 - r**2)
        return grid_mesh(name, np.stack([x, y, zz], -1), np.stack([x + 13, y + 7], -1), *x.shape, mat)

    # Đáy: vỏ vàng dày, gờ tròn ở miệng, lòng sâu
    o = ellipse(EA, EB)
    loft("base", o, [(0.40, 0.0), (0.08, 0.10), (0.0, 0.32), (0.0, 0.58), (0.06, 0.70), (0.20, 0.74), (0.30, 0.70), (0.34, 0.56), (0.34, 0.50)], M_GOLD)
    plate = disc("plate", EA - 0.62, EB - 0.62, 0.53, M_CARD)
    loft("bezel", ellipse(EA - 0.46, EB - 0.46), [(0.0, 0.50), (0.0, 0.60), (0.08, 0.64), (0.16, 0.60), (0.16, 0.52)], M_GOLD, cap=False)
    base = [ob for ob in scene.objects if ob.name.split(".")[0] in ("base", "plate", "bezel")]

    # Hoa văn chạm nổi trên nắp (vẽ thành ảnh độ cao): vòng nguyệt quế bầu dục, đoá hồng cánh xoè quanh ngọc trai,
    # bốn nhành lá cuộn. Toạ độ ảnh theo toạ độ của nắp: x -EA..EA, y -2EB (mép dưới) .. 0 (bản lề)
    OW, OH = 900, 1120
    orn = Image.new("L", (OW, OH), 0)
    dr = ImageDraw.Draw(orn)
    px = lambda x, y: (OW / 2 + x / (2 * EA) * OW, OH / 2 - y / (2 * EB) * OH)  # (x, y) tính từ tâm nắp

    def leaf(cx, cy, ang, L, W):
        pts = []
        for k in np.linspace(0, 1, 18):
            pts.append((L * k, W * math.sin(k * math.pi) * (1 - 0.3 * k)))
        pts += [(L * k, -W * math.sin(k * math.pi) * (1 - 0.3 * k)) for k in np.linspace(1, 0, 18)]
        ca, sa = math.cos(ang), math.sin(ang)
        dr.polygon([px(cx + x * ca - y * sa, cy + x * sa + y * ca) for x, y in pts], fill=255)

    # vòng nguyệt quế: lá đôi dọc một bầu dục, chừa chỗ hai đầu
    ra, rb = EA * 0.66, EB * 0.66
    for side in (-1, 1):
        for q in np.linspace(0.18, math.pi - 0.18, 15):
            t = -math.pi / 2 + side * q
            x, y = ra * math.cos(t), rb * math.sin(t)
            tx, ty = -ra * math.sin(t) * side, rb * math.cos(t) * side
            tang = math.atan2(ty, tx)
            for d in (-0.55, 0.55):
                leaf(x, y, tang + d, 0.62, 0.17)
        dr.line([px(ra * math.cos(-math.pi / 2 + side * q), rb * math.sin(-math.pi / 2 + side * q)) for q in np.linspace(0.12, math.pi - 0.12, 80)], fill=200, width=5)
    # đoá hồng quanh ngọc trai
    for k in range(10):
        a_ = k * math.pi / 5 + 0.2
        leaf(0.52 * math.cos(a_), 0.52 * math.sin(a_), a_, 0.78, 0.36)
    for k in range(8):
        a_ = k * math.pi / 4
        leaf(0.95 * math.cos(a_), 0.95 * math.sin(a_), a_ + 0.35, 0.55, 0.16)
    # nhành lá cuộn trên dưới
    for sy in (1, -1):
        for sx in (1, -1):
            pts = [(sx * (0.35 + 1.2 * u), sy * (1.35 + 0.9 * u + 0.35 * math.sin(u * 5))) for u in np.linspace(0, 1, 40)]
            dr.line([px(x, y) for x, y in pts], fill=210, width=6)
            for u in (0.35, 0.7, 1.0):
                x, y = pts[int(u * 39)]
                leaf(x, y, math.atan2(sy, sx) + sx * sy * 0.6, 0.42, 0.12)
    orn = orn.filter(ImageFilter.GaussianBlur(2.2))
    orn = Image.eval(orn, lambda v: v)
    # ảnh vẽ theo y tính từ tâm nắp; dời về khung nắp (y -2EB..0) khi gắn vào vật liệu
    os.makedirs("/tmp", exist_ok=True)
    orn.save("/tmp/ornament-mat.png")
    M_GOLD_LID = plain("gold-lid", (0.98, 0.74, 0.36), 0.08, 0.5, metal=1.0)
    N_, L_ = M_GOLD_LID.node_tree.nodes, M_GOLD_LID.node_tree.links
    tc, mp_, im_, bp_ = N_.new("ShaderNodeTexCoord"), N_.new("ShaderNodeMapping"), N_.new("ShaderNodeTexImage"), N_.new("ShaderNodeBump")
    mp_.inputs["Scale"].default_value = (1 / (2 * EA), 1 / (2 * EB), 1)
    mp_.inputs["Location"].default_value = (0.5, 1.0, 0)
    im_.image = bpy.data.images.load("/tmp/ornament-mat.png")
    im_.image.colorspace_settings.name = "Non-Color"
    im_.extension = "CLIP"
    bp_.inputs["Strength"].default_value, bp_.inputs["Distance"].default_value = 1.0, 0.05
    L_.new(tc.outputs["Object"], mp_.inputs[0]), L_.new(mp_.outputs[0], im_.inputs[0]), L_.new(im_.outputs[0], bp_.inputs["Height"])
    L_.new(bp_.outputs[0], N_["Principled BSDF"].inputs["Normal"])

    # Nắp: vòm vàng chạm hoa, ngọc trai ở đỉnh; lòng nắp lót lụa. Dựng quanh bản lề (0, EB) rồi gắn vào nhóm LID
    oh = o - [0, EB]
    lid = loft("lid", oh, [(0.0, 0.0), (0.0, 0.16), (0.12, 0.36), (0.45, 0.60), (1.1, 0.80), (2.0, 0.92), (3.2, 0.96), (3.21, 0.96)], M_GOLD_LID)
    lin = disc("lid-in", EA - 0.40, EB - 0.40, 0.06, M_LINE, dome=0.50)
    lin.location.y = -EB
    # Hai đường chỉ nổi chạy theo vòm nắp
    tb = np.linspace(0, 2 * math.pi, 240)
    lines = [tube(f"line{k}", [((EA - d) * math.cos(q), (EB - d) * math.sin(q) - EB, z) for q in tb], 0.045, M_GOLD) for k, (d, z) in enumerate(((0.52, 0.66), (1.35, 0.86)))]
    ring_ = ring("crown", 0.42, 0.62, 0.90, 1.02, M_GOLD)
    ring_.location.y = -EB
    pearl = ball("pearl", 0.44, (0, -EB, 1.24), M_PEARL, 0.92)
    hinge = tube("hinge", [(-0.9, 0.06, 0.0), (0.9, 0.06, 0.0)], 0.13, M_GOLD)
    LID = group("LID", [lid, lin, ring_, pearl, *lines])
    LID.location = (0, EB, HZ)
    hinge.location = (0, EB, HZ)

    # Khoen và dải lụa: luồn qua khoen bên phải, một đuôi chạy lên, một đuôi vắt xuống góc dưới
    bail = tube("bail", [(EA + 0.05 + 0.55 * (1 - math.cos(a_)), 0.55 * math.sin(a_), 0.38 + 0.05 * math.sin(a_)) for a_ in np.linspace(0, 2 * math.pi, 48)], 0.11, M_GOLD)
    a = np.linspace(0, 1, 160)[:, None]
    up = np.concatenate([EA + 0.6 + 6.5 * a + 0.8 * np.sin(a * 4), 0.1 + 15.5 * a**1.2 + 1.2 * np.sin(a * 5.5), 0.42 - 0.34 * np.clip(a * 6, 0, 1) + 0.04 * np.sin(a * 9)], 1)
    dn = np.concatenate([EA + 0.6 + 4.2 * a - 1.0 * np.sin(a * 3.2), -0.1 - 14.0 * a**1.1 - 0.9 * np.sin(a * 4.0), 0.42 - 0.34 * np.clip(a * 6, 0, 1) + 0.04 * np.sin(a * 8 + 1)], 1)
    t1 = ribbon("rib-up", up, 0.36, M_SILK)
    t2 = ribbon("rib-dn", dn, 0.36, M_SILK)
    # Nơ lụa thắt ở khoen: hai quai xoè sang phải, nút thắt ở giữa
    B = np.array([EA + 1.25, 0.0])
    bows = []
    for k, ang in enumerate((0.62, -0.55)):
        d, nrm = np.array([math.cos(ang), math.sin(ang)]), np.array([-math.sin(ang), math.cos(ang)])
        s_ = np.linspace(0, 1, 120)[:, None]
        xy = B + d * (2.5 * np.sin(s_ * math.pi)) + nrm * (0.62 * np.sin(s_ * 2 * math.pi))
        z = 0.50 + 0.42 * np.sin(s_ * math.pi)
        bows.append(ribbon(f"bow{k}", np.concatenate([xy, z], 1), 0.33, M_SILK, ripple=0.03))
    knot = ball("knot", 0.42, (B[0], B[1], 0.62), M_SILK, 0.55)
    knot.scale = (0.85, 1.15, 0.55)
    # Vài cánh hoa khô cùng màu dải lụa rơi trên khăn
    M_PETAL = plain("petal", (0.12,) * 3, 0.68, 0.2, sheen=0.6, mask=(0, 0, 1))
    M_PETAL.node_tree.nodes["Principled BSDF"].inputs["Subsurface Weight"].default_value = 0.3
    for k, (x, y, r_, sc) in enumerate(((-3.1, -11.3, 0.6, 0.95), (-1.1, -12.8, 2.1, 0.75), (-6.1, -5.8, 4.0, 0.85), (-6.2, 7.6, 1.2, 0.9))):
        rr, ff = np.meshgrid(np.linspace(0, 1, 16), np.linspace(0, 2 * math.pi, 49), indexing="ij")
        wrap = np.angle(np.exp(1j * ff))
        # cánh hồng: rộng ở đầu có vết lõm nhỏ, thon về cuống
        R = (1 + 0.20 * np.cos(ff)) * (1 - 0.16 * np.exp(-((wrap / 0.32) ** 2))) * (1 + 0.03 * np.sin(5 * ff + k))
        X, Y = 0.85 * sc * R * rr * np.sin(ff), 1.0 * sc * R * rr * np.cos(ff)
        Z = 0.03 + 0.06 * sc * rr**2 + 0.16 * sc * (rr * np.abs(np.sin(ff))) ** 3 + 0.015 * np.sin(rr * 5 + k)  # mép cánh cong lên
        pm = grid_mesh(f"petal{k}", np.stack([X, Y, Z], -1), np.stack([X, Y], -1), 16, 49, M_PETAL, 0.01)
        pm.location, pm.rotation_euler = (x, y, 0.02), (0.05, -0.04, r_)
    ALL = group("ALL", [*base, LID, hinge, bail, t1, t2, *bows, knot])
    ALL.location = (0, YC, 0)
    CUT = lambda t: (0.10, 0.80)

    def pose(t):
        LID.rotation_euler = (-math.radians(168) * ease(t, 0.25, 2.9), 0, 0)
elif KIND == "kinh":
    table("walnut")
    M_BLK = plain("anodized", (0.018, 0.018, 0.019), 0.42, 0.5)
    M_SAT2 = plain("alu", (0.36,) * 3, 0.30, 0.5, mask=(1, 0, 0), metal=0.6)
    M_IN = plain("inner", (0.012, 0.012, 0.013), 0.7, 0.3)
    M_BLADE = plain("blade", (0.055, 0.055, 0.060), 0.30, 0.5, metal=0.7)
    ring("body", 6.9, 7.9, 0, 3.6, M_SAT2, 0.22)
    ring("grip-core", 6.3, 7.0, 0, 3.9, M_BLK, 0.1)
    for k in range(120):  # khía bám tay
        a = k * 2 * math.pi / 120
        o = box(f"kn{k}", 0.16, 0.5, 0.55, M_BLK, 0.05, (7.35 * math.cos(a), 7.35 * math.sin(a), 3.42), 2)
        o.rotation_euler = (0, 0, a - math.pi / 2)
    ring("front", 5.5, 6.45, 0, 4.4, M_BLK, 0.10)
    ring("line", 5.42, 5.52, 0, 4.42, M_SAT2, 0.03)
    for j, (r_, z_) in enumerate(((5.45, 4.0), (5.2, 3.6), (4.95, 3.2), (4.7, 2.8), (4.45, 2.45), (4.2, 2.1))):
        ring(f"step{j}", r_ - 0.27, r_, z_ - 0.6, z_, M_IN, 0.03)
    # chữ khắc quanh vành: vạch chia
    M_MK = plain("mark", (0.75, 0.75, 0.73), 0.5)
    for k in range(60):
        a = k * 2 * math.pi / 60
        o = box(f"mk{k}", 0.035, 0.30 if k % 5 == 0 else 0.15, 0.012, M_MK, 0, (5.95 * math.cos(a), 5.95 * math.sin(a), 4.40))
        o.rotation_euler = (0, 0, a - math.pi / 2)
    M_GLASS = bpy.data.materials.new("glass")
    M_GLASS.use_nodes = True
    N, L = M_GLASS.node_tree.nodes, M_GLASS.node_tree.links
    gl, tr, mx, lw = N.new("ShaderNodeBsdfGlossy"), N.new("ShaderNodeBsdfTransparent"), N.new("ShaderNodeMixShader"), N.new("ShaderNodeFresnel")
    gl.inputs[0].default_value, gl.inputs["Roughness"].default_value = (0.72, 0.62, 1.0, 1), 0.02
    lw.inputs[0].default_value = 1.7
    L.new(lw.outputs[0], mx.inputs[0]), L.new(tr.outputs[0], mx.inputs[1]), L.new(gl.outputs[0], mx.inputs[2]), L.new(mx.outputs[0], N["Material Output"].inputs[0])
    for nm, rad, zc, hh in (("g1", 5.0, 3.1, 1.0), ("g2", 4.2, 2.0, 0.6)):
        a, r_ = np.meshgrid(np.linspace(0, 2 * math.pi, 120), np.linspace(0, 1, 50), indexing="ij")
        grid_mesh(nm, np.stack([rad * r_ * np.cos(a), rad * r_ * np.sin(a), zc + hh * np.sqrt(1 - 0.92 * r_**2) - hh * 0.3], -1), np.stack([a, r_], -1), 120, 50, M_GLASS)
    M_LIGHT = bpy.data.materials.new("light")
    M_LIGHT.use_nodes = True
    e = M_LIGHT.node_tree.nodes.new("ShaderNodeEmission")
    e.inputs[0].default_value = (1, 0.95, 0.86, 1)
    M_LIGHT.node_tree.links.new(e.outputs[0], M_LIGHT.node_tree.nodes["Material Output"].inputs[0])
    mark(M_LIGHT, (0, 0, 0))
    a = np.linspace(0, 2 * math.pi, 96, endpoint=False)
    loft("glow", np.stack([np.cos(a), np.sin(a)], -1) * 4.4, [(0, 0.35), (0.01, 0.35)], M_LIGHT)
    NB, RO = 9, 4.4
    blades = []
    for k in range(NB):
        me = bpy.data.meshes.new(f"bl{k}")
        me.from_pydata([(0, 0, 0)] * 14, [], [(j, j + 1, j + 8, j + 7) for j in range(6)])
        me.materials.append(M_BLADE)
        ob = bpy.data.objects.new(f"bl{k}", me)
        scene.collection.objects.link(ob)
        blades.append(ob)

    def iris(r):
        """Mỗi lá khẩu là phần giữa hai mép tiếp tuyến với lỗ sáng, mép sau gối lên mép trước"""
        v = lambda j: np.array([math.cos(j * 2 * math.pi / NB), math.sin(j * 2 * math.pi / NB)]) * r / math.cos(math.pi / NB)

        def out(j):
            d = v(j) - v(j - 1)
            d /= np.linalg.norm(d)
            b = v(j) @ d
            return v(j) + d * (-b + math.sqrt(b * b - v(j) @ v(j) + RO * RO))

        tw = 0.5 - 0.12 * r
        c, s_ = math.cos(tw), math.sin(tw)
        for k, ob in enumerate(blades):
            p0, p1, q0, q1 = v(k), v(k + 1), out(k), out(k + 1)
            a0 = math.atan2(q0[1], q0[0])
            a1 = a0 + (math.atan2(q1[1], q1[0]) - a0) % (2 * math.pi)
            V = []
            for q in np.linspace(0, 1, 7):
                w = p0 + (p1 - p0) * q
                bow = 0.05 * r * math.sin(q * math.pi)
                w = w * (1 + bow / max(np.linalg.norm(w), 0.05) * 0.8)
                V.append((*w, 1.0 + 0.10 * q))
            V += [(RO * math.cos(a0 + (a1 - a0) * q), RO * math.sin(a0 + (a1 - a0) * q), 0.95 + 0.16 * q) for q in np.linspace(0, 1, 7)]
            ob.data.vertices.foreach_set("co", np.array([(x * c - y * s_, x * s_ + y * c, z) for x, y, z in V], dtype=np.float32).ravel())
            ob.data.update()

    CUT = lambda t: (0.28, 0.72)

    def pose(t):
        k = ease(t, 0.15, 2.2)
        iris(0.35 + 3.75 * k)
        e.inputs[1].default_value = 0.4 + 9 * k**2
elif KIND == "dia":
    table("walnut")
    M_SLV = material("sleeve", (0.36,) * 3, 0.8, "paper.png", 4, 0.9, 0.03, extra_noise=0.012)
    mark(M_SLV, (1, 0, 0))
    M_LAB = material("label", (0.62,) * 3, 0.7, "paper.png", 5, 0.6, 0.02)
    mark(M_LAB, (0, 1, 0))
    M_VIN = plain("vinyl", (0.010, 0.010, 0.011), 0.17, 0.6)
    b = M_VIN.node_tree.nodes["Principled BSDF"]
    b.inputs["Anisotropic"].default_value = 0.85
    s0, cy = 8.6, -4.0
    box("sleeve-b", 2 * s0, 2 * s0, 0.05, M_SLV, 0.02, (0, cy, 0))
    x, y = np.meshgrid(np.linspace(-s0, s0, 420), np.linspace(-s0, s0, 420))
    d = np.minimum(s0 - np.abs(x), s0 - np.abs(y))
    wear = 0.012 * np.exp(-(((np.hypot(x, y) - 7.8) / 0.12) ** 2))  # vết hằn tròn của đĩa trên bìa
    sp = sprig(900)
    u, v = np.clip(x / 11 * 900 + 450, 0, 899).astype(int), np.clip(450 - y / 11 * 900, 0, 899).astype(int)
    z = 0.24 + wear + 0.035 * sp[v, u] - 0.17 * np.clip(1 - d / 0.16, 0, 1) ** 2 * (y < s0 - 0.2)
    grid_mesh("sleeve", np.stack([x, y + cy, z], -1), np.stack([x, y], -1), *x.shape, M_SLV)
    r_, a_ = np.meshgrid(np.concatenate([np.linspace(0.12, 2.6, 40), np.linspace(2.62, 7.9, 900)]), np.linspace(0, 2 * math.pi, 241), indexing="ij")
    gro = np.where((r_ > 3.2) & (r_ < 7.6), 0.0045 * np.sin(r_ * 2 * math.pi / 0.055), 0)
    for q in (4.1, 5.0, 5.8, 6.7):
        gro = np.where(np.abs(r_ - q) < 0.05, 0, gro)
    disc = grid_mesh("disc", np.stack([r_ * np.cos(a_), r_ * np.sin(a_), 0.03 + gro], -1), np.stack([r_ * np.cos(a_), r_ * np.sin(a_)], -1), *r_.shape, M_VIN)
    a = np.linspace(0, 2 * math.pi, 120, endpoint=False)
    lab = ring("label", 0.14, 2.6, 0.03, 0.045, M_LAB, 0.005, 120)
    l2 = ring("lab2", 2.2, 2.24, 0.03, 0.05, M_SLV, 0.004, 120)
    dot = [box("lt", 2.4, 0.07, 0.01, M_SLV, 0, (0, 1.15, 0.045)), box("lt2", 1.5, 0.07, 0.01, M_SLV, 0, (0, 0.85, 0.045)), box("lt3", 2.0, 0.07, 0.01, M_SLV, 0, (0, -1.2, 0.045))]
    D = group("D", [disc, lab, l2, *dot])
    CUT = lambda t: (0.02, 0.66)

    def pose(t):
        k = ease(t, 0.1, 2.9)
        D.location = (0, cy + 0.55 + 9.6 * k, 0.09)
        D.rotation_euler = (0, 0, 0.5 - 2.6 * ease(t, 0.1, 3.4))
elif KIND == "phim":
    table("stone")
    M_SL = plain("slate-board", (0.36,) * 3, 0.62, 0.35, mask=(1, 0, 0))
    M_WH = plain("paint", (0.80, 0.78, 0.72), 0.6, 0.3)
    M_BK = plain("ink", (0.02, 0.02, 0.02), 0.5, 0.4)
    M_WD = wood("frame", (0.34, 0.20, 0.10), (0.56, 0.37, 0.21))
    w, h, cy = 8.3, 6.0, -1.6
    box("board", 2 * w, 2 * h, 0.35, M_WD, 0.08, (0, cy, 0))
    box("face", 2 * w - 0.7, 2 * h - 0.7, 0.03, M_SL, 0.01, (0, cy, 0.35))
    ln = lambda x0, y0, x1, y1: box("ln", max(abs(x1 - x0), 0.05), max(abs(y1 - y0), 0.05), 0.008, M_WH, 0, ((x0 + x1) / 2, cy + (y0 + y1) / 2, 0.38))
    ln(-7.4, 1.9, 7.4, 1.9), ln(-7.4, -2.4, 7.4, -2.4), ln(-2.5, -2.4, -2.5, -5.2), ln(2.5, -2.4, 2.5, -5.2)

    def stripes(name, L_, hh, zz):
        """Thanh gỗ sọc chéo đen trắng; gốc toạ độ ở bản lề (đầu trái)"""
        obs = [box(name, L_, hh, 0.42, M_WD, 0.06, (L_ / 2, 0, zz))]
        n = 7
        sw = L_ / n
        for k in range(n + 1):
            P = np.array([(k * sw - sw * 0.5, -hh / 2 + 0.09), (k * sw, -hh / 2 + 0.09), (k * sw + sw * 0.35, hh / 2 - 0.09), (k * sw - sw * 0.15, hh / 2 - 0.09)])
            for j, (o0, m) in enumerate(((0, M_BK), (0.5 * sw, M_WH))):
                Q = P + [o0, 0]
                Q[:, 0] = np.clip(Q[:, 0], 0.08, L_ - 0.08)
                if Q[:, 0].max() - Q[:, 0].min() < 0.02:
                    continue
                me = bpy.data.meshes.new("st")
                me.from_pydata([(*q, zz + 0.423) for q in Q], [], [(0, 1, 2, 3)])
                me.materials.append(m)
                ob = bpy.data.objects.new("st", me)
                scene.collection.objects.link(ob)
                obs.append(ob)
        return obs

    lo = group("LO", stripes("lo", 2 * w, 1.3, 0.0))
    lo.location = (-w, cy + h + 0.66, 0)
    up = group("UP", stripes("up", 2 * w, 1.3, 0.0))
    ball("hinge", 0.26, (-w + 0.55, cy + h + 1.35, 0.44), M_BRASS, 0.4)
    CUT = lambda t: (0.08, 0.42)

    def pose(t):
        op = ease(t, 0.0, 0.75)
        cl = min(1, max(0, (t - 0.95) / 0.16)) ** 2
        bounce = 0.05 * math.exp(-9 * (t - 1.11)) * abs(math.sin(26 * (t - 1.11))) if t > 1.11 else 0
        up.location = (-w, cy + h + 2.0, 0)
        up.rotation_euler = (0, 0, 0.10 + 0.34 * op * (1 - cl) - 0.10 * cl + bounce)
elif KIND in ("anh", "polaroid"):
    M_CLOTH = material("cloth", (0.62,) * 3, 0.97, "linen.png", 11, 1.0, 0.05, tint=0.85)
    mark(M_CLOTH, (0, 0, 0), (0, 1, 0))
    if KIND == "anh":
        table("walnut")
    else:
        make_cloth(M_CLOTH, flat=(8, 0, 9))
    M_PIC = plain("emulsion", (0.62,) * 3 if KIND == "anh" else (0.10, 0.10, 0.105), 0.16, 0.5, mask=(0, 0, 0), coat=0.4)
    M_KRAFT = material("kraft", (0.36,) * 3, 0.92, "paper.png", 4, 0.9, 0.03, extra_noise=0.012)
    mark(M_KRAFT, (1, 0, 0))

    def print_(name, w, h, pic, z, bow=0.10):
        x, y = np.meshgrid(np.linspace(-w, w, 90), np.linspace(-h, h, 110))
        zz = bow * ((x / w) ** 2 * 0.5 + (y / h) ** 2) * 0.6
        o1 = grid_mesh(name, np.stack([x, y, zz], -1), np.stack([x + 13, y + 7], -1), *x.shape, M_CARD, 0.05)
        x0, y0, x1, y1 = pic
        px, py = np.meshgrid(np.linspace(x0, x1, 60), np.linspace(y0, y1, 60))
        o2 = grid_mesh(name + "p", np.stack([px, py, 0.034 + bow * ((px / w) ** 2 * 0.5 + (py / h) ** 2) * 0.6], -1), np.stack([px, py], -1), 60, 60, M_PIC)
        g = group(name + "G", [o1, o2])
        g.location.z = z
        return g

    if KIND == "polaroid":
        A_ = print_("a", 5.3, 6.4, (-4.6, -3.6, 4.6, 5.6), 0.16)
        A_.rotation_euler = (0, 0, 0.0)
        for k, (dx, dy, r_) in enumerate(((-0.9, 0.5, 0.13), (1.0, -0.4, -0.16))):
            g = print_(f"u{k}", 5.3, 6.4, (-4.6, -3.6, 4.6, 5.6), 0.04 + 0.06 * k, 0.02)
            g.location.x, g.location.y, g.rotation_euler = dx, dy, (0, 0, r_)

        def pose(t):
            pass
    else:
        gs = [print_(f"s{k}", 5.6, 7.4, (-5.05, -6.85, 5.05, 6.85), 0.05 + 0.07 * k, 0.03) for k in range(5)]
        wrap = paper("wrap", 6.05, 7.85, 0.0, M_KRAFT, frame=99, wave=0.012, th=0.02)
        M_TW = plain("twine", (0.12,) * 3, 0.8, 0.2, 0.4, mask=(0, 0, 1))
        tw = [tube(f"tw{j}", [(q, dy + 0.03 * math.sin(q * 3 + j), 0.055) for q in np.linspace(-6.1, 6.1, 80)], 0.045, M_TW) for j, dy in enumerate((-0.12, 0.08))]
        knot = [tube(f"kn{j}", [(s * 0.9 * math.sin(k * math.pi) * (0.6 + k), 0.75 * math.sin(k * 2 * math.pi) - 0.05, 0.13 + 0.1 * math.sin(k * math.pi)) for k in np.linspace(0, 1, 40)], 0.045, M_TW) for j, s in enumerate((-1.5, 1.5))]
        ends = [tube(f"en{j}", [(s * (0.1 + 1.0 * k), -0.1 - 2.6 * k + 0.25 * math.sin(k * 5), 0.11) for k in np.linspace(0, 1, 40)], 0.045, M_TW) for j, s in enumerate((-1, 1))]
        W = group("W", [wrap, *tw, *knot, *ends])
        TO = [(-1.6, 1.0, 0.20), (1.7, 1.5, -0.17), (-1.9, -1.5, 0.10), (2.0, -1.0, -0.09), (0, 0, 0.0)]
        ST = [(0.12, 0.05, 0.012), (-0.10, 0.08, -0.016), (0.06, -0.09, 0.02), (-0.05, -0.04, -0.01), (0, 0, 0)]

        def pose(t):
            p = ease(t, 0.1, 2.0)
            W.location = (0, -30 * p, 0.42 + 0.3 * math.sin(p * math.pi))
            for k, g in enumerate(gs):
                q = ease(t, 0.9 + 0.12 * k, 2.7 + 0.12 * k)
                a, b = ST[k], TO[k]
                g.location.x, g.location.y = a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q
                g.rotation_euler = (0, 0, a[2] + (b[2] - a[2]) * q)

render(pose, DUR, cut=CUT or 1.0)
