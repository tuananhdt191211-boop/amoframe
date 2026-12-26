"""
Quạt giấy nan gỗ nằm trên mặt đá, chạm thì xoè ra (PhotoOpening, bộ quat-…). Cách chạy như render-scroll.py.
"""
from blender_kit import *  # noqa: F403

DUR = 3.4
PIVOT = (0.0, -5.6)
R0, R1 = 3.9, 10.2  # lá quạt từ bán kính R0 tới R1
N = 19  # số nếp (mỗi nếp hai mặt)
OPEN, SHUT = math.radians(154), 0.085

LEAF, TASSEL = (0.36,) * 3, (0.12,) * 3
M_LEAF = material("leaf", LEAF, 0.85, "paper.png", 6, 0.6, 0.02, tint=0.3)
mark(M_LEAF, (1, 0, 0))
table("stone")


M_WOOD = wood("wood", (0.13, 0.055, 0.022), (0.30, 0.15, 0.07))
M_CORD = plain("cord", TASSEL, 0.6, 0.3, 0.6, (0, 0, 1))
M_PIN = plain("pin", (0.55, 0.42, 0.24), 0.32, 0.5, metal=1.0)


# ---------- Lá quạt gấp nếp ----------
RAD = np.linspace(R0, R1, 40)
SUB = 5  # điểm trên mỗi mặt nếp
K = np.linspace(0, 2 * N, 2 * N * SUB + 1)
KK, RR = np.meshgrid(K, RAD)
FULL = OPEN / (2 * N)


def leaf_shape(s):
    d = s / (2 * N)
    tri = np.abs(((KK + 1) % 2) - 1)  # 0 ở đáy nếp, 1 ở đỉnh
    w = RR * FULL * 1.09
    h = np.sqrt(np.maximum(w**2 - (RR * d) ** 2, 0))
    ang = math.pi / 2 + s / 2 - KK * d
    z = 0.34 + tri * h + 0.01 * np.sin(KK * 1.7 + RR)
    r = RR + 0.02 * np.sin(KK * 0.9)
    return np.stack([PIVOT[0] + r * np.cos(ang), PIVOT[1] + r * np.sin(ang), z], -1)


leaf = grid_mesh("leaf", np.zeros((*KK.shape, 3)), np.stack([KK * 0.45, RR], -1), *KK.shape, M_LEAF, 0.022)

# ---------- Nan ----------
def slat(name, r0, r1, w0, w1, th, mat):
    n = 60
    r = np.linspace(r0, r1, n)
    prof = np.interp(r, [r0, r0 + 0.5, R0 * 0.6, r1], [w0 * 0.8, w0, w0 * 0.86, w1]) / 2
    rows = []
    for a, zz in ((-1, 0), (-0.86, 1), (0.86, 1), (1, 0)):
        rows.append(np.stack([prof * a, r, np.full(n, zz * th)], -1))
    v = np.stack(rows, 1)
    # bo đầu nan
    v[0, :, 1] += 0.18
    ob = grid_mesh(name, v, np.stack([v[..., 0] + hash(name) % 7, v[..., 1]], -1), n, 4, mat)
    s = ob.modifiers.new("b", "BEVEL")
    s.width, s.segments = 0.02, 2
    return ob


ribs = [slat(f"rib{i}", -0.75, R0 + 0.25, 0.62, 0.42, 0.035, M_WOOD) for i in range(N + 1)]
guard = [slat(f"guard{i}", -0.8, R1 + 0.12, 0.72, 0.60, 0.13, M_WOOD) for i in range(2)]


ball("pin", 0.24, (*PIVOT, 0.98), M_PIN, 0.45)


# ---------- Dây và tua ----------
def rope(name, path, r, mat, turns=26):
    path = np.array(path)
    k = np.linspace(0, 1, len(path))
    kk = np.linspace(0, 1, 420)
    c = np.stack([np.interp(kk, k, path[:, i]) for i in range(3)], -1)
    # làm mượt
    for _ in range(2500):
        c[1:-1] = (c[:-2] + 2 * c[1:-1] + c[2:]) / 4
    tg = np.gradient(c, axis=0)
    tg /= np.linalg.norm(tg, axis=1)[:, None]
    side = np.cross(tg, [0, 0, 1])
    up = np.cross(side, tg)
    for ph in (0, math.pi):
        a = kk * turns * 2 * math.pi + ph
        tube(name + str(ph), c + r * 0.55 * (np.cos(a)[:, None] * side + np.sin(a)[:, None] * up), r * 0.62, mat)


px, py = PIVOT
rope("cord", [(px, py - 0.55, 0.3), (px + 0.35, py - 1.5, 0.12), (px + 0.9, py - 2.5, 0.1), (px + 0.55, py - 3.5, 0.1), (px + 0.1, py - 4.3, 0.14)], 0.10, M_CORD)
hx, hy = px + 0.08, py - 4.55
ball("knot", 0.34, (hx, hy, 0.3), M_CORD)
rng = np.random.default_rng(4)
for i in range(230):
    a = rng.normal(0, 0.11)
    z0 = rng.uniform(0.04, 0.42)
    x0 = rng.uniform(-0.22, 0.22)
    ln = rng.uniform(3.3, 3.7)
    s = np.linspace(0, 1, 9)
    bend = rng.normal(0, 0.05)
    tube(f"th{i}", [(hx + x0 + a * ln * k + 0.25 * math.sin(k * 2.2) + bend * math.sin(k * 6), hy - 0.15 - ln * k, max(0.04, z0 * (1 - 0.75 * k) + 0.02 * math.sin(9 * k + i))) for k in s], 0.022, M_CORD)
tube("band", [(hx + 0.27 * math.cos(a), hy - 0.42, 0.24 + 0.24 * math.sin(a)) for a in np.linspace(0, 6.3, 30)], 0.06, M_PIN)


def pose(t):
    k = ease(t, 0.15, 2.7)
    s = SHUT + (OPEN - SHUT) * (k + 0.012 * math.sin(k * math.pi) * 1.0)
    set_verts(leaf, leaf_shape(s))
    for i, o in enumerate(ribs):
        o.location = (px, py, 0.16 + 0.012 * i)
        o.rotation_euler = (0, 0, s / 2 - s * i / N)
    for j, o in enumerate(guard):
        o.location = (px, py, 0.05 if j == 0 else 0.62 + 0.42 * (1 - k))
        o.rotation_euler = (0, 0, (s / 2 + 0.012) * (1 if j == 0 else -1))


render(pose, DUR, cut=lambda t: (0.20, 0.72))
