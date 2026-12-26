"""
Dựng ảnh / phim mở cuộn thư (giấy mỹ thuật cuộn tròn, dải lụa và nến dấu) cho PhotoOpening, cùng kiểu với
render-envelope.py: dải lụa mang con dấu trượt xuống, cuộn giấy lăn ra thành lá thư.

  bv/bin/python scripts/render-scroll.py --out /tmp/r --size 540x960 --samples 48 --t 0,1.1,4.6
  bv/bin/python scripts/render-scroll.py --master --light leaves --out /tmp/m/scroll-leaves --size 720x1280 --samples 16
  bv/bin/python scripts/render-scroll.py --track src/templates/scroll-track.ts
"""
from blender_kit import *  # noqa: F403

DUR = 4.2  # giây
HALF = 6.5  # nửa rộng tờ thư
OPEN = 14.6  # chiều dài tờ thư đã mở
REST = 4.2  # phần còn cuộn lại ở chân thư
CORE = 0.85  # lõi rỗng của cuộn
GAP = 0.40  # khoảng cách giữa các lớp giấy
START = -4.0  # cuộn còn lăn chừng này nữa thì mép giấy chạm bàn
SLIDE = 0.36  # cuộn đi xuống bao nhiêu khi mở ra 1 cm (phần còn lại là tờ thư đi lên)
LIFT = 0.13  # giấy nằm trên dải lụa
TOTAL = OPEN + REST
RIB = 0.62  # nửa rộng dải lụa
SEAL_K = 0.86
PULL = 12.3  # dải lụa trượt xuống

RIBBON, PAPER, CLOTH, WAX = (0.30, 0.10, 0.09), (0.96, 0.88, 0.74), (0.72, 0.625, 0.50), (0.10, 0.012, 0.012)
if A.master:
    RIBBON, PAPER, CLOTH, WAX = (0.36,) * 3, (0.80,) * 3, (0.62,) * 3, (0.12,) * 3  # OLD trong tint-envelope.py

M_RIB = material("ribbon", RIBBON, 0.40, "linen.png", 1.6, 0.25, 0.006, tint=0.12)
rb = M_RIB.node_tree.nodes["Principled BSDF"]
rb.inputs["Specular IOR Level"].default_value = 0.55
rb.inputs["Anisotropic"].default_value = 0.6
rb.inputs["Sheen Weight"].default_value = 0.25
M_PAPER = material("card", PAPER, 0.94, "paper.png", 5, 1.0, 0.05, extra_noise=0.02)
M_CLOTH = material("cloth", CLOTH, 0.97, "linen.png", 11, 1.0, 0.05, tint=0.85)
wax = wax_material(WAX)
mark(M_RIB, (1, 0, 0))
mark(wax, (0, 0, 1))
mark(M_PAPER, (0, 0, 0), (1, 0, 0))
mark(M_CLOTH, (0, 0, 0), (0, 1, 0))
make_cloth(M_CLOTH, flat=(7.6, -4.0, 14.0))


def radius(rest):
    return np.sqrt(CORE**2 + np.maximum(rest, 0) * GAP / math.pi)


# ---------- Tờ thư ----------
def noise1(x, seed, scales):
    r = np.random.default_rng(seed)
    out = 0
    for f, a in scales:
        g = r.uniform(-1, 1, int(x.max() * f) + 3)
        out = out + a * np.interp(x * f, np.arange(len(g)), g)
    return out


S = np.unique(np.concatenate([np.linspace(0, TOTAL, 560)] + [c + np.linspace(-0.07, 0.07, 7) for c in (0.75, OPEN - 0.55)]))
q = np.concatenate([np.linspace(-1, 1, 41)] + [s * (1 - 0.75 / HALF) + np.linspace(-0.011, 0.011, 7) for s in (-1, 1)])
QX = np.unique(q)
SS, XX = np.meshgrid(S, QX * HALF, indexing="ij")
# mép giấy xé tay
edge = lambda seed: noise1(S, seed, ((0.7, 0.07), (3.1, 0.05), (9, 0.035)))[:, None]
k = np.clip((np.abs(XX) - (HALF - 0.6)) / 0.6, 0, 1)
XE = XX + np.where(XX > 0, edge(3), edge(4)) * k
xs = QX * HALF
top_edge = noise1(xs + HALF, 5, ((1.2, 0.05), (5, 0.035), (14, 0.02)))[None, :] * np.clip(1 - SS / 0.5, 0, 1)
SE = SS + top_edge
# khung bản kẽm lún xuống
d = np.minimum(np.minimum(HALF - 0.75 - np.abs(XX), SS - 0.75), OPEN - 0.55 - SS)
kk = np.clip(d / 0.05 + 0.5, 0, 1)
PRESS = 0.02 * kk * kk * (3 - 2 * kk)
WAVE = 0.05 * (1 + np.sin(XX * 0.55 + 0.8) * np.sin(SS * 0.5 + 1.3)) + 0.03 * (1 + np.sin(XX * 0.9 - SS * 0.35))

# cuộn giấy không tròn đều
DENT = 0.028 * np.sin(XX * 0.8 + SS * 0.6) + 0.018 * np.sin(XX * 1.7 - SS * 0.9 + 1)


def sheet_shape(u):
    """Vị trí tờ giấy khi đã mở u cm (u < 0: cuộn còn lăn, mép giấy chưa chạm bàn)"""
    yc = -SLIDE * (u - START)
    R = float(radius(TOTAL - max(u, 0)))
    ell = SE - max(u, 0)
    roll = np.maximum(ell, 0)
    # góc cuộn: tích phân dl / bán kính (công thức kín của đường xoắn đều)
    k2 = GAP / math.pi
    rho = np.sqrt(np.maximum(R * R - roll * k2, CORE**2))
    th = 2 * (R - rho) / k2 + (min(u, 0) / R)
    spring = 0.045 * np.clip(1 - SE / 1.6, 0, 1) ** 2 * (1 if u < 0 else 0)
    r2 = rho + spring + DENT * np.clip(roll / 1.5, 0, 1)
    y = yc - r2 * np.sin(th)
    z = LIFT + R - r2 * np.cos(th)
    if u > 0:
        flat = ell < 0
        lc = min(4.2, u)
        amp = (0.95 - 0.45 * ease(u, 4, OPEN)) * min(1, u / 3.0)
        sc = np.clip(SE, 0, lc)
        # mép trên cong nhẹ lên vì giấy còn nhớ nếp cuộn
        m = np.linspace(0, lc, 200)
        al = amp * (1 - m / lc) ** 1.4
        cy = np.concatenate([[0], np.cumsum((np.cos(al[1:]) + np.cos(al[:-1])) / 2 * np.diff(m))])
        cz = np.concatenate([[0], np.cumsum((np.sin(al[1:]) + np.sin(al[:-1])) / 2 * np.diff(m))])
        yy = yc + (u - lc) + (cy[-1] - np.interp(sc, m, cy))
        yf = np.where(SE < lc, yy, yc + (u - SE))
        zf = np.where(SE < lc, cz[-1] - np.interp(sc, m, cz), 0)
        fade = np.clip(-ell / 1.5, 0, 1)
        zf = LIFT + zf + WAVE * fade * fade * (3 - 2 * fade) - PRESS
        y = np.where(flat, yf, y)
        z = np.where(flat, zf, z)
    # các lớp giấy trong cuộn so le nhau một chút ở hai đầu
    x = XE + 0.13 * np.sin(roll * 0.8 + 0.4) * np.clip(roll / 2.5, 0, 1)
    return np.stack([x, y, z], -1), yc, R


sheet = grid_mesh("sheet", np.zeros((*SS.shape, 3)), np.stack([XX + 2, SS + 4], -1), *SS.shape, M_PAPER, 0.03)


# ---------- Dải lụa: đi vòng dưới cuộn, qua đỉnh, xuống mặt trước rồi nằm trên bàn ----------
FIL = 0.9


def path(q, R):
    """Điểm trên đường đi của dải lụa cách đỉnh cuộn q cm: (y so với tâm cuộn, z, góc dốc)"""
    r = R + 0.06
    cz = LIFT + R
    zt = 0.05
    c = np.clip((FIL + zt - cz) / (r + FIL), -1, 1)
    pt = math.acos(c)
    qt = r * pt
    a = q / r
    y1, z1 = -r * np.sin(a), cz + r * np.cos(a)
    b = np.clip(pt - (q - qt) / FIL, 0, pt)  # góc dốc giảm dần về 0
    y2 = -r * math.sin(pt) - FIL * (math.sin(pt) - np.sin(b))
    z2 = zt + FIL * (1 - np.cos(b))
    over = np.maximum(q - qt - FIL * pt, 0)
    on = q < qt
    return np.where(on, y1, y2 - over), np.where(on, z1, z2), np.where(on, a, b), np.clip((q - qt) / 2.0, 0, 1)


def strip(name, a0, a1, lean, phase, notch, layer):
    lat = np.linspace(-1, 1, 25)
    n = int(abs(a1 - a0) / 0.05)
    g = np.linspace(0, 1, n)[:, None]
    end = a1 - (0.6 * (1 - np.abs(lat)) if notch else 0 * lat)
    a = a0 + g * (end - a0)
    w = np.repeat(lat[None, :], n, 0)
    ob = grid_mesh(name, np.zeros((*a.shape, 3)), np.stack([w * RIB, a], -1), *a.shape, M_RIB, 0.018)
    return dict(ob=ob, a=a, w=w, lean=lean, phase=phase, layer=layer)


ring = strip("ring", -5.4, 0.3, 0, 0.0, False, 0.0)
tail_l = strip("tail-l", 0.0, 8.0, -0.28, 0.5, True, 0.02)
tail_r = strip("tail-r", 0.0, 7.0, 0.32, 2.4, True, 0.05)


def pose_strip(t, p, yc, R):
    a, w = t["a"], t["w"]
    y, z, ang, on = path(a + p, R)
    pos = np.maximum(a, 0)
    # dải lụa gợn nhẹ khi nằm trên bàn, hơi gom lại sát con dấu
    lift = on * (0.20 * np.sin(pos * 1.25 + t["phase"]) ** 2 * np.clip(pos / 1.5, 0, 1) + 0.05 * w * np.sin(pos * 1.7 + t["phase"]))
    fold = 0.022 * np.sin(w * 6 + a * 0.5 + t["phase"]) + 0.012 * np.sin(w * 11 + 1)
    off = lift + fold + t["layer"] + 0.02
    gather = 1 - 0.18 * np.exp(-((a / 1.1) ** 2))
    curve = t["lean"] * pos + (0.28 * np.sin(pos * 0.75 + t["phase"]) - 0.28 * math.sin(t["phase"])) * (1 if t["lean"] else 0)
    x = w * RIB * gather + curve
    set_verts(t["ob"], np.stack([x, yc + y - np.sin(ang) * off, z + np.cos(ang) * off], -1))


seal = make_seal(wax)


def state(t):
    p = PULL * ease(t, 0.1, 1.6)
    u = START + (OPEN - START) * ease(t, 0.6, 4.15)
    return p, u


def pose(t):
    p, u = state(t)
    v, yc, R = sheet_shape(u)
    set_verts(sheet, v)
    # dải lụa bám cuộn lúc đầu; khi đã rời ra thì nằm yên trên bàn
    _, y0, R0 = sheet_shape(START)
    for s in (ring, tail_l, tail_r):
        pose_strip(s, p, y0, R0)
    y, z, ang, _ = path(np.array([p - 1.0, p, p + 1.0]), R0)
    fwd = Vector((0, float(y[2] - y[0]), float(z[2] - z[0]))).normalized()
    xa, ya = Vector((1, 0, 0)), -fwd
    za = xa.cross(ya)
    m = Matrix((xa, ya, za)).transposed().to_4x4()
    m.translation = Vector((0, y0 + float(y[1]), float(z[1]))) + za * 0.10
    seal.matrix_world = m @ Matrix.Rotation(0.12, 4, "Z") @ Matrix.Scale(SEAL_K, 4)


def write_track(path):
    """Mỗi khung: tâm tờ thư (chữ trượt theo giấy) và mép trên của phần còn cuộn (chữ nằm dưới mép này thì chưa lộ ra)"""
    frames, edge = [], []
    for i in range(int(DUR * A.fps) + 1):
        u = state(i / A.fps)[1]
        _, yc, R = sheet_shape(u)
        frames.append([pct(project(np.array([0, yc + u - OPEN / 2, LIFT]))[1]), 100, 100])
        e = pct(project(np.array([0, yc + R, LIFT + R]))[1]) if u > 0 else 0
        edge.append([e, e])
    rows = lambda v: "[\n" + "".join("    [" + ", ".join(f"{x:g}" for x in r) + "],\n" for r in v) + "  ]"
    with open(path, "w") as f:
        f.write(
            "/**\n * Đường đi của tờ thư trong phim open.mp4 của các bộ cuon-…: chữ in sẵn trên giấy, lộ dần khi cuộn lăn xuống.\n"
            " * Sinh bằng scripts/render-scroll.py --track (cùng cảnh với phim), không sửa tay. Mọi số là % khung hình.\n */\n"
            'import type { CardTrack } from "./photo-openings";\n\n'
            f"export const SCROLL_TRACK: CardTrack = {{\n  fps: {A.fps},\n  /** Mỗi khung: [tâm tờ thư y, rộng, cao] */\n  card: {rows(frames)},\n"
            f"  cols: [0, 50],\n  top: [[0, 0]],\n  /** Mép trên của phần còn cuộn */\n  bottom: {rows(edge)},\n  out: {len(frames)},\n}};\n"
        )


if A.track:
    write_track(A.track)
    raise SystemExit

# Lúc đầu dải lụa trượt xuống phía dưới; sau đó chỉ còn tờ thư chuyển động
render(pose, DUR, cut=lambda t: (0.40, 0.97) if t < 1.7 else (0.27, 0.76))
