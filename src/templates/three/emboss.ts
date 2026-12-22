import * as THREE from "three";
import {
  Print,
  easeIn,
  easeInOut,
  easeOut,
  fitDistance,
  lerp,
  liftToCamera,
  linenMaterial,
  luminance,
  mix,
  phase,
  rgbCss,
  type Builder,
  type Ctx,
} from "./kit";

/**
 * Phong bì cách tân: giấy cotton một màu phủ kín màn hình, nắp cắt viền theo hoa văn dập nổi không mực (blind emboss),
 * chữ máy đánh chữ + chữ viết tay in thẳng lên giấy. Hoa văn được vẽ thành bản đồ độ cao rồi chiếu sáng thật
 * (đèn xiên), nên nổi khối như giấy dập; viền nắp là đường cắt theo chính hoa văn, đổ bóng xuống thân phong bì.
 * Chạm: nắp lật mở, thiệp trượt ra khỏi phong bì rồi nâng lên trước mắt khách.
 * Hai kiểu hoa văn: "baroque" (cuộn xoắn, lá acanthus, vỏ sò ở giữa) và "lace" (viền ren lượn, đục lỗ, hoa nhỏ).
 */

const W = 10;
const H = 17;
const PX = 120; // điểm ảnh / đơn vị
const FH = H * 0.66; // chiều cao nắp tính từ bản lề
const Z_CARD = 0.012;
const Z_BODY = 0.03;
const Z_FLAP = 0.1;

export type EmbossDesign = "baroque" | "lace";

/* ---------------- Canvas & làm mờ (không dùng ctx.filter: Safari cũ không hỗ trợ) ---------------- */

function mk(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

/** Làm mờ bằng thu nhỏ dần rồi phóng to dần (chạy ở mọi trình duyệt) */
function blur(src: HTMLCanvasElement, r: number) {
  if (r < 1.5) return src;
  let cur = src;
  let w = src.width;
  let h = src.height;
  const steps: [number, number][] = [];
  let k = 1;
  while (k * 2 <= r) {
    w = Math.max(1, Math.round(w / 2));
    h = Math.max(1, Math.round(h / 2));
    const c = mk(w, h);
    const g = c.getContext("2d")!;
    g.imageSmoothingQuality = "high";
    g.drawImage(cur, 0, 0, w, h);
    steps.push([cur.width, cur.height]);
    cur = c;
    k *= 2;
  }
  while (steps.length) {
    const [sw, sh] = steps.pop()!;
    const c = mk(sw, sh);
    const g = c.getContext("2d")!;
    g.imageSmoothingQuality = "high";
    g.drawImage(cur, 0, 0, sw, sh);
    cur = c;
  }
  return cur;
}

/** Ngưỡng hóa kênh R: > lo thành trắng (dùng để nở rộng / làm mượt mặt nạ) */
function threshold(src: HTMLCanvasElement, lo: number, soft = 0.06) {
  const out = mk(src.width, src.height);
  const g = out.getContext("2d")!;
  g.drawImage(src, 0, 0);
  const img = g.getImageData(0, 0, out.width, out.height);
  const d = img.data;
  const a = (lo - soft / 2) * 255;
  const b = (lo + soft / 2) * 255;
  for (let i = 0; i < d.length; i += 4) {
    const v = d[i] <= a ? 0 : d[i] >= b ? 255 : ((d[i] - a) / (b - a)) * 255;
    d[i] = d[i + 1] = d[i + 2] = v;
    d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return out;
}

/* ---------------- Vẽ hoa văn (mặt nạ trắng trên nền đen, đơn vị điểm ảnh) ---------------- */

type P = [number, number];

class Ornament {
  readonly mask: HTMLCanvasElement;
  readonly groove: HTMLCanvasElement;
  private g: CanvasRenderingContext2D;
  private gg: CanvasRenderingContext2D;

  constructor(w: number, h: number) {
    this.mask = mk(w, h);
    this.groove = mk(w, h);
    this.g = this.mask.getContext("2d")!;
    this.gg = this.groove.getContext("2d")!;
    for (const g of [this.g, this.gg]) {
      g.fillStyle = "#000";
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#fff";
      g.strokeStyle = "#fff";
      g.lineCap = g.lineJoin = "round";
    }
  }

  /** Nét thuôn theo đường đi: bề rộng w(t), t = 0..1 */
  taper(pts: P[], w: (t: number) => number) {
    if (pts.length < 2) return;
    const left: P[] = [];
    const right: P[] = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)];
      const b = pts[Math.min(pts.length - 1, i + 1)];
      let nx = -(b[1] - a[1]);
      let ny = b[0] - a[0];
      const len = Math.hypot(nx, ny) || 1;
      nx /= len;
      ny /= len;
      const hw = Math.max(0.4, w(i / (pts.length - 1)) / 2);
      left.push([pts[i][0] + nx * hw, pts[i][1] + ny * hw]);
      right.push([pts[i][0] - nx * hw, pts[i][1] - ny * hw]);
    }
    const g = this.g;
    g.beginPath();
    g.moveTo(left[0][0], left[0][1]);
    for (const p of left) g.lineTo(p[0], p[1]);
    for (let i = right.length - 1; i >= 0; i--) g.lineTo(right[i][0], right[i][1]);
    g.closePath();
    g.fill();
    // Đầu tròn
    const end = (i: number) => {
      const r = w(i / (pts.length - 1)) / 2;
      if (r > 0.6) this.dot(pts[i][0], pts[i][1], r);
    };
    end(0);
    end(pts.length - 1);
  }

  dot(x: number, y: number, r: number) {
    this.g.beginPath();
    this.g.arc(x, y, r, 0, Math.PI * 2);
    this.g.fill();
  }

  /** Rãnh khắc mảnh (gân lá, đường chỉ): khoét xuống trong khối nổi */
  vein(pts: P[], width: number) {
    const g = this.gg;
    g.lineWidth = width;
    g.beginPath();
    g.moveTo(pts[0][0], pts[0][1]);
    for (const p of pts.slice(1)) g.lineTo(p[0], p[1]);
    g.stroke();
  }

  /** Vòng xoắn ốc (volute): bắt đầu ở (x,y) theo hướng `ang`, cuộn `turns` vòng, `dir` = 1 ngược / -1 xuôi chiều kim đồng hồ */
  volute(x: number, y: number, ang: number, r0: number, turns: number, dir: 1 | -1, w0: number) {
    // Đường xoắn logarit lùi về tâm; tính tâm để điểm đầu nằm đúng (x,y) và tiếp tuyến theo `ang`
    const n = Math.max(24, Math.round(turns * 48));
    const shrink = Math.log(0.16) / (turns * Math.PI * 2);
    const start = ang - (dir * Math.PI) / 2; // góc từ tâm tới điểm đầu
    const cx = x - Math.cos(start) * r0;
    const cy = y - Math.sin(start) * r0;
    const pts: P[] = [];
    for (let i = 0; i <= n; i++) {
      const th = (i / n) * turns * Math.PI * 2;
      const r = r0 * Math.exp(shrink * th);
      const a = start + dir * th;
      pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
    this.taper(pts, (t) => w0 * (1 - 0.72 * t));
    const last = pts[pts.length - 1];
    this.dot(last[0], last[1], w0 * 0.55);
    this.vein(pts.slice(0, Math.round(n * 0.8)), Math.max(1, w0 * 0.12));
    return { cx, cy };
  }

  /** Vòng xoắn theo tâm: bắt đầu ở bán kính r0, góc a0, cuộn vào tâm `turns` vòng theo chiều `dir` */
  curl(cx: number, cy: number, r0: number, a0: number, turns: number, dir: 1 | -1, w0: number) {
    const n = Math.max(24, Math.round(turns * 56));
    const shrink = Math.log(0.14) / (turns * Math.PI * 2);
    const pts: P[] = [];
    for (let i = 0; i <= n; i++) {
      const th = (i / n) * turns * Math.PI * 2;
      const r = r0 * Math.exp(shrink * th);
      const a = a0 + dir * th;
      pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
    this.taper(pts, (t) => w0 * (1 - 0.7 * t));
    const last = pts[pts.length - 1];
    this.dot(last[0], last[1], w0 * 0.62);
    this.vein(pts.slice(0, Math.round(n * 0.75)), Math.max(1.2, w0 * 0.13));
    return pts;
  }

  /**
   * Lá acanthus thuôn cong: gốc (x,y), hướng `ang`, dài `len`, rộng nhất `wid`, cong `bend` (rad).
   * Mép lá lượn thành thùy (`lobes`), gân giữa + gân bên khắc chìm.
   */
  leaf(x: number, y: number, ang: number, len: number, wid: number, bend: number, veins = true, lobes = 4) {
    const n = 36;
    const pts: P[] = [];
    let a = ang;
    let px = x;
    let py = y;
    for (let i = 0; i <= n; i++) {
      pts.push([px, py]);
      a += bend / n;
      px += Math.cos(a) * (len / n);
      py += Math.sin(a) * (len / n);
    }
    const prof = (t: number) =>
      wid * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.05)), 0.6) * (1 - 0.3 * t) * (lobes ? 1 + 0.16 * Math.sin(t * Math.PI * lobes * 2) : 1) + 1;
    this.taper(pts, prof);
    if (veins) {
      this.vein(pts.slice(3, n - 4), Math.max(1.2, wid * 0.08));
      // Gân bên xiên về ngọn lá
      for (let k = 1; k <= 3; k++) {
        const i = Math.round((n * k) / 4.6);
        const [x0, y0] = pts[i];
        const [x1, y1] = pts[Math.min(n, i + 3)];
        const dx = x1 - x0;
        const dy = y1 - y0;
        const l = Math.hypot(dx, dy) || 1;
        const w = prof(i / n) * 0.38;
        for (const s of [1, -1]) {
          this.vein(
            [
              [x0, y0],
              [x0 + (dx / l) * w * 0.9 - (dy / l) * w * s, y0 + (dy / l) * w * 0.9 + (dx / l) * w * s],
            ],
            Math.max(1, wid * 0.05),
          );
        }
      }
    }
    return pts;
  }
}

/* ---------------- Hai kiểu nắp: đường nền + hoa văn + mặt nạ cắt ---------------- */

type Flap = { orn: Ornament; core: HTMLCanvasElement; holes?: HTMLCanvasElement };

/** Điểm, tiếp tuyến trên đường cong nền y = base(u) (u = 0 giữa → 1 mép), phía phải; trục y canvas hướng xuống */
function along(base: (u: number) => number, fw: number) {
  const hw = fw / 2;
  return (u: number, side: 1 | -1 = 1) => {
    const x = fw / 2 + side * u * hw;
    const y = base(u);
    const e = 0.004;
    const dx = side * 2 * e * hw;
    const dy = base(u + e) - base(u - e);
    const len = Math.hypot(dx, dy);
    const tx = dx / len;
    const ty = dy / len;
    // Pháp tuyến hướng vào trong nắp (lên trên)
    let nx = ty;
    let ny = -tx;
    if (ny > 0) {
      nx = -nx;
      ny = -ny;
    }
    return { x, y, tx, ty, nx, ny, ang: Math.atan2(ty, tx) };
  };
}

/** Tra điểm theo độ dài cung s (đơn vị thế giới) dọc đường nền, tính từ giữa ra mép */
function arcTable(at: ReturnType<typeof along>, maxU: number) {
  const table: { s: number; u: number }[] = [{ s: 0, u: 0 }];
  let prev = at(0);
  let s = 0;
  for (let i = 1; i <= 1200; i++) {
    const u = (i / 1200) * maxU;
    const p = at(u);
    s += Math.hypot(p.x - prev.x, p.y - prev.y) / PX;
    table.push({ s, u });
    prev = p;
  }
  return (sq: number, side: 1 | -1 = 1) => {
    let lo = 0;
    let hi = table.length - 1;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (table[m].s < sq) lo = m;
      else hi = m;
    }
    const a = table[lo];
    const b = table[hi];
    const k = b.s > a.s ? (sq - a.s) / (b.s - a.s) : 0;
    return at(lerp(a.u, b.u, Math.max(0, Math.min(1, k))), side);
  };
}

function baroqueFlap(fw: number, fh: number): Flap {
  const U = PX;
  // Đường nền hình cánh dơi: dốc ở hai mép, đáy tròn rộng ở giữa
  const base = (u: number) => U * H * (0.33 + 0.25 * (1 - Math.pow(Math.min(u, 1.2), 2.1)));
  const at = along(base, fw);
  const byS = arcTable(at, 1.2);
  const o = new Ornament(fw, fh);

  for (const side of [1, -1] as const) {
    /** điểm cách giữa s (đv) dọc đường nền, nâng lên d (đv) theo pháp tuyến */
    const pt = (s: number, d: number): P => {
      const p = byS(s, side);
      return [p.x + p.nx * d * U, p.y + p.ny * d * U];
    };
    const dirs = (s: number) => {
      const p = byS(s, side);
      const out = Math.atan2(p.ty, p.tx) + (side > 0 ? 0 : Math.PI); // dọc đường nền, ra phía mép
      const up = Math.atan2(p.ny, p.nx); // vào trong nắp
      return { out, up };
    };
    const wave = (s: number) => 0.62 + 0.1 * Math.sin(s * 2.4);

    // Thân cuộn chính: từ cuộn lớn cạnh vỏ sò chạy ra mép, lượn sóng nhẹ
    const stem: P[] = [];
    for (let i = 0; i <= 120; i++) {
      const s = 1.05 + (i / 120) * 5.6;
      stem.push(pt(s, wave(s)));
    }
    o.taper(stem, (t) => U * (0.2 - 0.11 * t));
    o.vein(stem.slice(6, 105), 2);

    // Cuộn lớn cạnh vỏ sò: cuộn lên và vào trong
    {
      const [x, y] = pt(1.05, wave(1.05));
      const { up } = dirs(1.05);
      const r = U * 0.52;
      const cx = x + Math.cos(up) * r;
      const cy = y + Math.sin(up) * r;
      o.curl(cx, cy, r, up + Math.PI, 1.3, (side > 0 ? 1 : -1) as 1 | -1, U * 0.2);
    }

    // Chùm lá acanthus vươn lên, ngả ra ngoài; nhiều lớp chồng nhau
    const fronds = [1.75, 2.75, 3.75, 4.7, 5.6, 6.4];
    fronds.forEach((s, k) => {
      const [x, y] = pt(s, wave(s));
      const { out, up } = dirs(s);
      const big = 1 - k * 0.09;
      const bend = side * -0.95;
      o.leaf(x, y, lerp(up, out, 0.38), U * 1.55 * big, U * 0.46 * big, bend);
      o.leaf(x, y, lerp(up, out, 0.12), U * 1.05 * big, U * 0.32 * big, bend * 0.8);
      o.leaf(x, y, lerp(up, out, 0.72), U * 0.95 * big, U * 0.3 * big, bend * 0.6);
    });

    // Thùy rủ xuống dưới thân (tạo các múi lượn của đường cắt) + hạt
    const lobes = [1.3, 2.25, 3.25, 4.2, 5.15, 6.05];
    lobes.forEach((s, k) => {
      const [x, y] = pt(s, wave(s));
      const { out, up } = dirs(s);
      const down = up + Math.PI;
      const big = 1 - k * 0.08;
      o.leaf(x, y, lerp(down, out, 0.45), U * 0.72 * big, U * 0.36 * big, side * 0.8, true, 3);
      const [bx, by] = pt(s + 0.32, wave(s) - 0.42);
      o.dot(bx, by, U * 0.06 * big);
    });

    // Cuộn nhỏ trên thân, luân phiên cuộn lên / cuộn xuống
    (
      [
        [2.25, 0.36, 1],
        [3.25, 0.3, -1],
        [4.2, 0.26, 1],
        [5.15, 0.22, -1],
      ] as const
    ).forEach(([s, r, ud]) => {
      const [x, y] = pt(s, wave(s));
      const { up } = dirs(s);
      const n = ud > 0 ? up : up + Math.PI;
      const cx = x + Math.cos(n) * U * r;
      const cy = y + Math.sin(n) * U * r;
      o.curl(cx, cy, U * r, n + Math.PI, 1.2, (side * ud > 0 ? -1 : 1) as 1 | -1, U * 0.1);
    });
  }

  // Vỏ sò ở giữa: các cánh xòe lên, có gân
  const c = byS(0);
  const cx = c.x;
  const cy = c.y - U * 0.6;
  const petals = 11;
  for (let i = 0; i < petals; i++) {
    const k = (i / (petals - 1)) * 2 - 1; // -1..1
    const ang = -Math.PI / 2 + k * 1.32;
    const len = U * (1.45 - 0.5 * k * k);
    o.leaf(cx + k * U * 0.12, cy + Math.abs(k) * U * 0.06, ang, len, U * (0.36 - 0.08 * Math.abs(k)), -k * 0.25, true, 2);
  }
  o.dot(cx, cy + U * 0.04, U * 0.3);
  // Dưới vỏ sò: hai cuộn rủ ra hai bên + giọt rủ ở giữa (mũi nhọn của nắp)
  for (const s of [1, -1] as const) {
    o.curl(cx + s * U * 0.42, cy + U * 0.42, U * 0.36, s > 0 ? Math.PI : 0, 1.25, (s > 0 ? -1 : 1) as 1 | -1, U * 0.15);
  }
  o.leaf(cx, cy + U * 0.2, Math.PI / 2, U * 0.95, U * 0.4, 0, true, 2);
  o.dot(cx, cy + U * 1.26, U * 0.1);

  // Phần lõi nắp: phía trên thân cuộn, để hoa văn tạo hình mép cắt
  const core = mk(fw, fh);
  const g = core.getContext("2d")!;
  g.fillStyle = "#000";
  g.fillRect(0, 0, fw, fh);
  g.fillStyle = "#fff";
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(fw, 0);
  for (let i = 0; i <= 160; i++) {
    const u = 1.2 - (i / 160) * 2.4;
    const p = at(Math.abs(u), u >= 0 ? 1 : -1);
    g.lineTo(p.x + p.nx * U * 0.95, p.y + p.ny * U * 0.95);
  }
  g.closePath();
  g.fill();
  return { orn: o, core };
}

function laceFlap(fw: number, fh: number): Flap {
  const U = PX;
  const base = (u: number) => U * H * (0.4 + 0.115 * Math.pow(Math.cos((Math.min(u, 1.1) * Math.PI) / 2), 2));
  const at = along(base, fw);
  const o = new Ornament(fw, fh);
  const holes = mk(fw, fh);
  const gh = holes.getContext("2d")!;
  gh.fillStyle = "#000";
  gh.fillRect(0, 0, fw, fh);
  gh.fillStyle = "#fff";
  const hole = (x: number, y: number, r: number) => {
    gh.beginPath();
    gh.arc(x, y, r, 0, Math.PI * 2);
    gh.fill();
  };

  const core = mk(fw, fh);
  const g = core.getContext("2d")!;
  g.fillStyle = "#000";
  g.fillRect(0, 0, fw, fh);
  g.fillStyle = "#fff";
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(fw, 0);
  for (let i = 0; i <= 120; i++) {
    const u = 1.1 - (i / 120) * 2.2;
    const p = at(Math.abs(u), u >= 0 ? 1 : -1);
    g.lineTo(p.x, p.y);
  }
  g.closePath();
  g.fill();

  // Các vỏ sò (thùy tròn) dọc mép: tính theo độ dài cung để đều nhau
  const R = U * 0.5;
  let acc = 0;
  let prev = at(0);
  const centers: ReturnType<typeof at>[] = [prev];
  for (let i = 1; i <= 2000; i++) {
    const p = at((i / 2000) * 1.1);
    acc += Math.hypot(p.x - prev.x, p.y - prev.y);
    prev = p;
    if (acc >= R * 1.62) {
      centers.push(p);
      acc = 0;
    }
  }
  for (const side of [1, -1] as const) {
    for (const [k, c0] of centers.entries()) {
      if (side < 0 && k === 0) continue;
      const c = { ...c0, x: side > 0 ? c0.x : fw - c0.x, nx: side * c0.nx };
      // Thùy tròn
      g.beginPath();
      g.arc(c.x, c.y, R, 0, Math.PI * 2);
      g.fill();
      // Viền chỉ nổi chạy theo thùy (vòng cung phía ngoài)
      const arc: P[] = [];
      const mid = Math.atan2(-c.ny, -c.nx);
      for (let i = 0; i <= 30; i++) {
        const a = mid - 1.45 + (i / 30) * 2.9;
        arc.push([c.x + Math.cos(a) * R * 0.8, c.y + Math.sin(a) * R * 0.8]);
      }
      o.taper(arc, () => U * 0.05);
      // Đục lỗ ren: lỗ giữa + vòng lỗ nhỏ
      const hx = c.x - c.nx * R * 0.25;
      const hy = c.y - c.ny * R * 0.25;
      hole(hx, hy, U * 0.075);
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        hole(hx + Math.cos(a) * U * 0.2, hy + Math.sin(a) * U * 0.2, U * 0.032);
      }
      // Hoa năm cánh nổi phía trên thùy
      const fx = c.x + c.nx * R * 0.72;
      const fy = c.y + c.ny * R * 0.72;
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + k;
        o.leaf(fx, fy, a, U * 0.24, U * 0.15, 0.25, false);
      }
      o.dot(fx, fy, U * 0.06);
      // Cặp lá nhỏ nối sang thùy kế tiếp
      const lx = c.x + c.nx * R * 0.55 + c0.nx * 0 + (side > 0 ? 1 : -1) * Math.abs(c0.ny) * R * 0.85;
      const ly = c.y + c.ny * R * 0.55;
      o.leaf(lx, ly, Math.atan2(c.ny, c.nx) + side * 0.9, U * 0.3, U * 0.12, side * 0.4);
      o.leaf(lx, ly, Math.atan2(c.ny, c.nx) + side * 2.1, U * 0.26, U * 0.11, side * -0.4);
    }
  }
  // Đường hạt cườm chạy song song phía trên các thùy
  for (const side of [1, -1] as const) {
    for (let i = 0; i <= 60; i++) {
      const u = (i / 60) * 1.08;
      const p = at(u, side);
      o.dot(p.x + p.nx * U * 1.05, p.y + p.ny * U * 1.05, U * 0.035);
    }
  }
  // Bông hoa lớn ở giữa
  const c = at(0);
  const mx = c.x;
  const my = c.y + c.ny * U * 1.65;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    o.leaf(mx, my, a, U * 0.42, U * 0.22, 0.3);
  }
  o.dot(mx, my, U * 0.13);
  return { orn: o, core, holes };
}

/* ---------------- Nắp hoàn chỉnh: màu + độ cao + mặt nạ cắt ---------------- */

type FlapTex = { print: Print; alpha: HTMLCanvasElement };

/**
 * Nướng sẵn sáng / tối của khối nổi vào màu giấy: cạnh hướng về đèn (trên trái) sáng lên, cạnh khuất (dưới phải) tối đi.
 * Giấy dập không mực cùng màu nền, chỉ nhờ đèn thì hoa văn chìm trên máy yếu / màn hình tối; lớp này giữ hoa văn luôn đọc được.
 */
function bakeRelief(g: CanvasRenderingContext2D, height: HTMLCanvasElement, w: number, h: number) {
  const hd = height.getContext("2d")!.getImageData(0, 0, w, h).data;
  const img = g.getImageData(0, 0, w, h);
  const d = img.data;
  const o = 4; // độ lệch (px) giữa hai phía của cạnh
  const LIGHT = 1.15; // độ sáng thêm ở cạnh hướng đèn
  const SHADE = 1.05; // độ tối ở cạnh khuất
  for (let y = o; y < h - o; y++) {
    for (let x = o; x < w - o; x++) {
      const ia = ((y - o) * w + (x - o)) * 4;
      const ib = ((y + o) * w + (x + o)) * 4;
      // Canvas trong suốt: độ cao = độ sáng × độ phủ
      const a = (hd[ia] * hd[ia + 3]) / 255;
      const b = (hd[ib] * hd[ib + 3]) / 255;
      const slope = (a - b) / 255; // > 0: cạnh hướng đèn, < 0: cạnh khuất
      if (Math.abs(slope) < 0.01) continue;
      const i = (y * w + x) * 4;
      if (slope > 0) {
        const k = Math.min(1, slope * LIGHT);
        d[i] += (255 - d[i]) * k;
        d[i + 1] += (255 - d[i + 1]) * k;
        d[i + 2] += (255 - d[i + 2]) * k;
      } else {
        const k = 1 - Math.min(0.58, -slope * SHADE);
        d[i] *= k;
        d[i + 1] *= k;
        d[i + 2] *= k * 0.97; // bóng hơi ấm như giấy thật
      }
    }
  }
  g.putImageData(img, 0, 0);
}

function buildFlap(ctx: Ctx, design: EmbossDesign, paper: string, ink: string, labels: [string, string]): FlapTex {
  const fw = Math.round(W * PX);
  const fh = Math.round(FH * PX);
  const { orn, core, holes } = design === "lace" ? laceFlap(fw, fh) : baroqueFlap(fw, fh);

  // Mặt nạ cắt: lõi ∪ hoa văn nở rộng (viền cắt bám theo hoa văn), làm mượt, trừ lỗ đục
  const grown = threshold(blur(orn.mask, PX * 0.12), 0.1, 0.1);
  const uni = mk(fw, fh);
  const gu = uni.getContext("2d")!;
  gu.drawImage(core, 0, 0);
  gu.globalCompositeOperation = "lighten";
  gu.drawImage(grown, 0, 0);
  let alpha = threshold(blur(uni, 4), 0.5, 0.3);
  if (holes) {
    const ga = alpha.getContext("2d")!;
    ga.globalCompositeOperation = "difference";
    ga.drawImage(holes, 0, 0);
    alpha = threshold(blur(alpha, 2), 0.5, 0.4);
  }

  // Độ cao dập nổi: khối mềm (mờ lớn) + cạnh rõ (mờ nhỏ), trừ rãnh khắc
  const height = mk(fw, fh);
  const gh = height.getContext("2d")!;
  gh.globalAlpha = 0.6;
  gh.drawImage(blur(orn.mask, 2), 0, 0);
  gh.globalCompositeOperation = "lighter";
  gh.globalAlpha = 0.4;
  gh.drawImage(blur(orn.mask, 7), 0, 0);
  gh.globalCompositeOperation = "difference";
  gh.globalAlpha = 0.45;
  gh.drawImage(blur(orn.groove, 1.5), 0, 0);

  const p = new Print(fw, fh, paper, ctx.tex.paperImg, 0.7, 0.86);
  // Hoa văn nổi lên khỏi mặt giấy
  p.gb.save();
  p.gb.globalCompositeOperation = "lighter";
  p.gb.globalAlpha = 0.55;
  p.gb.drawImage(height, 0, 0);
  p.gb.restore();
  // Mép giấy hơi vát (thấp dần ra rìa)
  const rim = blur(alpha, 5);
  p.gb.save();
  p.gb.globalCompositeOperation = "multiply";
  p.gb.globalAlpha = 0.25;
  p.gb.drawImage(rim, 0, 0);
  p.gb.restore();
  // Khe giữa các khối nổi hơi tối (bóng che khuất)
  const ao = mk(fw, fh);
  const gao = ao.getContext("2d")!;
  gao.drawImage(blur(orn.mask, 14), 0, 0);
  gao.globalCompositeOperation = "difference";
  gao.drawImage(blur(orn.mask, 3), 0, 0);
  p.g.save();
  p.g.globalCompositeOperation = "multiply";
  p.g.globalAlpha = 0.28;
  const inv = mk(fw, fh);
  const gi = inv.getContext("2d")!;
  gi.fillStyle = "#fff";
  gi.fillRect(0, 0, fw, fh);
  gi.globalCompositeOperation = "difference";
  gi.drawImage(ao, 0, 0);
  p.g.drawImage(inv, 0, 0);
  p.g.restore();
  bakeRelief(p.g, height, fw, fh);

  // Chữ: máy đánh chữ + chữ viết tay
  const { data } = ctx;
  const x = fw / 2;
  const u = (H * PX) / 100; // 1% chiều cao phong bì
  const textTop = design === "lace" ? 0.9 : 0;
  p.text(labels[0], x, u * (19 + textTop), { family: data.headingFamily, size: u * 1.55, spacing: u * 0.42, upper: true, color: ink, max: fw * 0.62 });
  p.text(`${data.groomName} & ${data.brideName}`, x, u * (27.4 + textTop), {
    family: data.nameFamily,
    size: u * 5.3,
    color: ink,
    max: fw * 0.66,
  });
  p.text(data.dateText, x, u * (35 + textTop), { family: data.headingFamily, size: u * 1.55, spacing: u * 0.32, upper: true, color: ink, max: fw * 0.62 });
  return { print: p, alpha };
}

/* ---------------- Cảnh ---------------- */

export const embossScene: Builder = (ctx) => {
  const { scene, camera, renderer, palette, data } = ctx;
  const design: EmbossDesign = data.emboss ?? "baroque";
  camera.near = 0.1;
  camera.far = 200;

  // Giấy một màu: lấy màu giấy của mẫu, giữ sáng như giấy cotton
  let paperC = palette.paper.clone();
  if (luminance(paperC) < 0.55) paperC = mix(paperC, "#ffffff", 0.55);
  const paper = rgbCss(paperC);
  const ink = rgbCss(mix(palette.text, "#000000", 0.25));
  const labels: [string, string] = design === "lace" ? ["You are invited", "Forever starts here"] : ["A letter for you", "With love, always"];

  scene.background = null;
  // Khăn bàn: màu nền của mẫu, nhưng tối đi nếu quá gần màu giấy (phong bì không hòa vào nền khi lùi camera)
  let tableC = mix(palette.env, "#ffffff", 0.05);
  if (Math.abs(luminance(tableC) - luminance(paperC)) < 0.12) tableC = mix(tableC, "#000000", 0.16);
  const table = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), linenMaterial(ctx, tableC, 18));
  table.position.z = -0.05;
  table.receiveShadow = true;
  scene.add(table);

  const env = new THREE.Group();
  scene.add(env);

  // Mặt trước (bên trong lòng phong bì)
  const inner = new THREE.Mesh(
    new THREE.PlaneGeometry(W, H),
    new THREE.MeshStandardMaterial({ color: mix(paperC, "#000000", 0.12), map: ctx.tex.paper, roughness: 0.95 }),
  );
  inner.receiveShadow = true;
  env.add(inner);

  /* ---- Thân sau: nếp gấp đáy hình chữ V, miệng phong bì khoét chữ V phía trên ---- */
  const bw = Math.round(W * PX);
  const bh = Math.round(H * PX);
  // Thân sau tối hơn nắp một chút: hai lớp giấy tách nhau, nắp dập nổi không chìm vào thân
  const body = new Print(bw, bh, rgbCss(mix(paperC, "#000000", 0.06)), ctx.tex.paperImg, 0.7, 0.88);
  const yL = bh * 0.76;
  const yA = bh * 0.55;
  // Nắp đáy chồng lên trên: nổi cao hơn một lớp giấy, viền sáng mảnh
  body.gb.save();
  body.gb.fillStyle = "rgba(255,255,255,0.09)";
  body.gb.beginPath();
  body.gb.moveTo(0, yL);
  body.gb.lineTo(bw / 2, yA);
  body.gb.lineTo(bw, yL);
  body.gb.lineTo(bw, bh);
  body.gb.lineTo(0, bh);
  body.gb.closePath();
  body.gb.fill();
  body.gb.restore();
  body.g.save();
  body.g.strokeStyle = "rgba(255,255,255,0.55)";
  body.g.lineWidth = 2.2;
  body.g.beginPath();
  body.g.moveTo(0, yL);
  body.g.lineTo(bw / 2, yA);
  body.g.lineTo(bw, yL);
  body.g.stroke();
  body.g.strokeStyle = "rgba(0,0,0,0.05)";
  body.g.lineWidth = 6;
  body.g.beginPath();
  body.g.moveTo(0, yL - 4);
  body.g.lineTo(bw / 2, yA - 4);
  body.g.lineTo(bw, yL - 4);
  body.g.stroke();
  body.g.restore();
  // Lời chào cuối thư
  body.text(labels[1], bw / 2, bh * 0.865, { family: data.nameFamily, size: bh * 0.034, color: ink, max: bw * 0.62 });
  const bodyAlpha = mk(bw, bh);
  const gba = bodyAlpha.getContext("2d")!;
  gba.fillStyle = "#fff";
  gba.fillRect(0, 0, bw, bh);
  gba.fillStyle = "#000";
  gba.beginPath();
  gba.moveTo(-2, -2);
  gba.lineTo(bw + 2, -2);
  gba.lineTo(bw + 2, bh * 0.02);
  gba.lineTo(bw / 2, bh * 0.2);
  gba.lineTo(-2, bh * 0.02);
  gba.closePath();
  gba.fill();
  const bodyMat = body.material(renderer, 2);
  bodyMat.alphaMap = new THREE.CanvasTexture(bodyAlpha);
  bodyMat.alphaTest = 0.5;
  bodyMat.shadowSide = THREE.DoubleSide;
  const bodyMesh = new THREE.Mesh(new THREE.PlaneGeometry(W, H), bodyMat);
  bodyMesh.position.z = Z_BODY;
  bodyMesh.castShadow = bodyMesh.receiveShadow = true;
  env.add(bodyMesh);

  /* ---- Thiệp bên trong ---- */
  const CW = W - 0.8;
  const CH = H * 0.6;
  const cw = Math.round(CW * 110);
  const ch = Math.round(CH * 110);
  const card = new Print(cw, ch, rgbCss(mix(paperC, "#ffffff", 0.35)), ctx.tex.paperImg, 0.7, 0.86);
  {
    const x = cw / 2;
    const u = ch / 100;
    // Khung dập nổi mảnh
    card.gb.save();
    card.gb.strokeStyle = "rgba(255,255,255,0.35)";
    card.gb.lineWidth = 5;
    card.gb.strokeRect(cw * 0.05, cw * 0.05, cw * 0.9, ch - cw * 0.1);
    card.gb.lineWidth = 2;
    card.gb.strokeRect(cw * 0.05 + 16, cw * 0.05 + 16, cw * 0.9 - 32, ch - cw * 0.1 - 32);
    card.gb.restore();
    const mono = { family: data.headingFamily, upper: true, color: ink, max: cw * 0.78 };
    card.text("Trân trọng kính mời", x, u * 17, { ...mono, size: u * 2.6, spacing: u * 0.55 });
    if (data.guestName) card.text(data.guestName, x, u * 23, { family: data.nameFamily, size: u * 5, color: ink, max: cw * 0.7 });
    card.text("đến dự lễ thành hôn của", x, u * (data.guestName ? 29 : 24), { ...mono, size: u * 2.1, spacing: u * 0.35 });
    card.text(data.groomName, x, u * 41, { family: data.nameFamily, size: u * 9.5, color: ink, max: cw * 0.8 });
    card.text("&", x, u * 51, { family: data.nameFamily, size: u * 6, color: ink });
    card.text(data.brideName, x, u * 61, { family: data.nameFamily, size: u * 9.5, color: ink, max: cw * 0.8 });
    card.rule(x - u * 6, x + u * 6, u * 71, { color: ink, width: 1.5 });
    card.text(data.dateText, x, u * 78, { ...mono, size: u * 2.8, spacing: u * 0.5 });
  }
  const cardMat = card.material(renderer, 1.6);
  cardMat.shadowSide = THREE.DoubleSide;
  const edge = new THREE.MeshStandardMaterial({ color: mix(paperC, "#ffffff", 0.3), roughness: 0.9 });
  const cardMesh = new THREE.Mesh(new THREE.BoxGeometry(CW, CH, 0.04), [edge, edge, edge, edge, cardMat, edge]);
  cardMesh.castShadow = cardMesh.receiveShadow = true;
  const cardHome = new THREE.Vector3(0, H / 2 - 0.35 - CH / 2, Z_CARD);
  cardMesh.position.copy(cardHome);
  env.add(cardMesh);

  /* ---- Nắp dập nổi, bản lề ở mép trên ---- */
  const flap = buildFlap(ctx, design, paper, ink, labels);
  const flapAlpha = new THREE.CanvasTexture(flap.alpha);
  const flapMat = flap.print.material(renderer, 5);
  flapMat.alphaMap = flapAlpha;
  flapMat.alphaTest = 0.5;
  flapMat.shadowSide = THREE.DoubleSide;
  const flapGeo = new THREE.PlaneGeometry(W, FH);
  const flapFront = new THREE.Mesh(flapGeo, flapMat);
  const flapBack = new THREE.Mesh(
    flapGeo,
    new THREE.MeshStandardMaterial({
      color: mix(paperC, "#000000", 0.04),
      map: ctx.tex.paper,
      alphaMap: flapAlpha,
      alphaTest: 0.5,
      side: THREE.BackSide,
      roughness: 0.92,
    }),
  );
  flapFront.position.y = flapBack.position.y = -FH / 2;
  flapFront.castShadow = true;
  flapFront.receiveShadow = flapBack.receiveShadow = true;
  const hinge = new THREE.Group();
  hinge.position.set(0, H / 2, Z_FLAP);
  hinge.add(flapFront, flapBack);
  env.add(hinge);

  // Bóng tiếp xúc nướng sẵn dưới mép cắt của nắp (bóng VSM quá mềm ở khe 0.07 nên không đọc được viền cắt)
  const contactMat = new THREE.MeshBasicMaterial({
    color: rgbCss(mix(paperC, "#000000", 0.55)),
    alphaMap: new THREE.CanvasTexture(blur(flap.alpha, 6)),
    transparent: true,
    opacity: 0.6,
    depthWrite: false,
  });
  const contact = new THREE.Mesh(flapGeo, contactMat);
  contact.position.set(0.09, H / 2 - FH / 2 - 0.13, Z_FLAP - 0.03);
  env.add(contact);

  /* ---- Ánh sáng: đèn xiên từ trên trái cho hoa văn nổi khối ---- */
  const key = new THREE.DirectionalLight(0xfff6ea, 2.1);
  const keyHome = new THREE.Vector3(-8, 9, 7.5);
  key.position.copy(keyHome);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  const sc = key.shadow.camera;
  sc.left = -20;
  sc.right = 20;
  sc.top = 20;
  sc.bottom = -20;
  sc.near = 0.5;
  sc.far = 40;
  key.shadow.bias = -0.0005;
  key.shadow.normalBias = 0.01;
  key.shadow.radius = 5;
  key.shadow.blurSamples = 16;
  scene.add(key, key.target);
  scene.add(new THREE.HemisphereLight(0xffffff, rgbCss(mix(palette.env, "#ffffff", 0.3)), 0.6));

  /* ---- Camera: phủ kín màn hình điện thoại; màn ngang thấy cả phong bì trên khăn bàn ---- */
  let dClose = 30;
  let dFar = 40;
  const resize = (aspect: number) => {
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const cover = Math.min(H / (2 * tan), W / (2 * tan * aspect)) * 0.995;
    dClose = aspect < 0.8 ? cover : fitDistance(camera, W * 1.25, H * 1.1);
    dFar = fitDistance(camera, W * 1.5, H * 1.75);
  };

  let openAt = -1;
  const lookAt = new THREE.Vector3();
  let liftFrom: { pos: THREE.Vector3; quat: THREE.Quaternion } | null = null;

  const update = (t: number) => {
    const s = openAt < 0 ? 0 : t - openAt;
    const live = ctx.reduced ? 0 : 1;

    // Đèn trôi chậm: hoa văn đổi bóng như khi nghiêng tờ giấy dưới nắng
    key.position.set(keyHome.x + Math.sin(t * 0.33) * 2.6 * live, keyHome.y + Math.cos(t * 0.27) * 1.2 * live, keyHome.z);

    // Nắp: thở nhẹ khi chờ; chạm thì hé lên rồi lật mở
    const peel = easeOut(phase(s, 0, 0.3));
    const swing = easeInOut(phase(s, 0.2, 1.0));
    const breathe = openAt < 0 ? (0.5 + 0.5 * Math.sin(t * 1.3)) * 0.018 * live : 0;
    hinge.rotation.x = -(breathe + peel * 0.06 + swing * (Math.PI * 0.995 - 0.06));
    // Mở hẳn thì nắp nằm sát mặt bàn, dưới tấm thiệp trượt ra
    hinge.position.z = lerp(Z_FLAP, -0.035, easeInOut(phase(s, 0.7, 0.5)));
    contactMat.opacity = 0.6 * (1 - Math.min(1, peel * 0.6 + swing * 1.6));
    contact.visible = contactMat.opacity > 0.005;

    // Thiệp trượt lên khỏi miệng phong bì
    const slide = easeInOut(phase(s, 1.0, 0.95));
    const lift = easeInOut(phase(s, 1.85, 0.95));

    // Camera lùi ra để thấy cả phong bì và thiệp
    const back = easeInOut(phase(s, 0.1, 1.2));
    const d = lerp(dClose, dFar, back);
    const cy = lerp(0, H * 0.18, back);
    camera.position.set(0, cy - back * 2.2, d);
    lookAt.set(0, cy, 0);
    camera.lookAt(lookAt);

    if (lift <= 0) {
      cardMesh.position.set(0, cardHome.y + slide * (CH * 0.92), Z_CARD + slide * 0.25);
      cardMesh.quaternion.identity();
      liftFrom = null;
    } else {
      if (!liftFrom) liftFrom = { pos: cardMesh.getWorldPosition(new THREE.Vector3()), quat: new THREE.Quaternion() };
      liftToCamera(cardMesh, camera, liftFrom, CW, CH, easeIn(lift) * 0.15 + lift * 0.85, 0.6);
    }
  };

  return {
    update,
    open: (t) => {
      if (openAt < 0) openAt = t;
    },
    resize,
  };
};
