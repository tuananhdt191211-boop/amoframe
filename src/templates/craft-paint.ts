import { edge, makeMotif, type Leaf, type Motif, type MotifSeed, type MotifShape, type Shape, type Stem, type Tone } from "./motif";

/**
 * Vẽ hoa văn riêng của cặp đôi (motif.ts) theo bốn nghề Việt lên canvas:
 * - theu: chỉ tơ thêu lụa, từng sợi một
 * - kham: mảnh trai khảm trên sơn mài
 * - moc: in mộc bản Đông Hồ, mỗi màu một bản, nét đen sau cùng
 * - lam: bút lông vẽ men lam lên gốm trắng
 * Màn mở 3D (three/craft.ts) và bìa thiệp (Craft.tsx) dùng chung file này nên intro và thiệp luôn khớp nhau.
 */

export type CraftKind = "theu" | "kham" | "moc" | "lam";
export const CRAFTS: readonly CraftKind[] = ["theu", "kham", "moc", "lam"];

export type CraftColors = {
  /** 8 màu theo vai (Tone trong motif.ts) */
  tones: readonly string[];
  /** màu lụa / sơn / giấy / men nền */
  ground: string;
};

/** Màu khi mẫu không khai báo (vd chủ thiệp tự chọn màn mở này cho một mẫu khác) */
export const CRAFT_DEFAULT: Record<CraftKind, CraftColors> = {
  theu: { tones: ["#f9d5d6", "#c94f68", "#fdf0d5", "#dd9a45", "#93ac7a", "#54703f", "#d8a840", "#33466e"], ground: "#f3ead9" },
  kham: { tones: ["#ffe3ea", "#d7b4d9", "#e3fbef", "#a9d4d6", "#cfeedd", "#8fc3b0", "#e9c46a", "#dfe9ff"], ground: "#120d0c" },
  moc: { tones: ["#e8806a", "#cf3a2c", "#f3c24f", "#e39a26", "#7fa06a", "#3f6b4f", "#e8b53c", "#2f5d7c"], ground: "#f4e8cf" },
  lam: { tones: ["#7fa3d8", "#1f4aa0", "#8fb0de", "#17408f", "#4a78bf", "#16367c", "#1f4aa0", "#122f70"], ground: "#f6f7f5" },
};

/** g: màu (nền trong suốt); d: dữ liệu cho shader (R thứ tự làm, G hướng sợi / số riêng của mảnh, B độ nổi), chỉ màn 3D cần */
export type Layers = { g: CanvasRenderingContext2D; d?: CanvasRenderingContext2D };
/** t0–t1: khoảng thời gian (0–1) của nét này; x, y: chỗ tay thợ đang làm (đơn vị của hoa văn) */
export type Op = { t0: number; t1: number; x: number; y: number; run(L: Layers): void };

type RGB = [number, number, number];
const hex = (c: string): RGB => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) as RGB;
const mixc = (a: RGB, b: RGB, k: number): RGB => a.map((v, i) => v + (b[i] - v) * k) as RGB;
const css = (c: RGB, a = 1) => `rgba(${c.map((v) => Math.round(Math.min(255, Math.max(0, v)))).join(",")},${a})`;
const WHITE: RGB = [255, 255, 255];
const BLACK: RGB = [0, 0, 0];

/** Độ sáng 0–1 của một màu #rrggbb (chọn mực sáng hay sẫm cho chữ đặt trên nền) */
export const isLight = (c: string) => {
  const [r, g, b] = hex(c);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.55;
};

const jitter = (i: number, j: number) => {
  const x = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
  return x - Math.floor(x);
};

/** Hướng sợi chỉ: góc theo modulo 180° nén vào 0–255 */
const dirByte = (a: number) => Math.round(((((a % Math.PI) + Math.PI) % Math.PI) / Math.PI) * 255);
const ord = (t: number) => Math.round(Math.min(1, Math.max(0, t)) * 250);

function tracePath(g: CanvasRenderingContext2D, s: Shape) {
  g.beginPath();
  if (s.k === "dot") g.arc(s.x, s.y, s.r, 0, Math.PI * 2);
  else if (s.k === "stem") s.pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
  else {
    const d = s.d;
    g.moveTo(d[0], d[1]);
    g.bezierCurveTo(d[2], d[3], d[4], d[5], d[6], d[7]);
    g.bezierCurveTo(d[8], d[9], d[10], d[11], d[0], d[1]);
    g.closePath();
  }
}

/** Dải màu dọc một cánh, từ gốc đến ngọn */
function along(g: CanvasRenderingContext2D, l: Leaf, stops: [number, string][]) {
  const gr = g.createLinearGradient(l.d[0], l.d[1], l.d[6], l.d[7]);
  for (const [k, c] of stops) gr.addColorStop(k, c);
  return gr;
}

/** Tô phần dữ liệu cho cả hình, thứ tự tăng dần từ gốc đến ngọn (nét lớn dần lên) */
function dataFill(d: CanvasRenderingContext2D, s: Shape, t0: number, t1: number, dir: number, up: number, grow = 0) {
  tracePath(d, s);
  const c = (t: number) => `rgb(${ord(t)},${dir},${up})`;
  if (s.k === "stem") {
    // Cành dài: chia khúc để mọc dần từ chân lên
    d.lineCap = "round";
    d.lineWidth = s.w + grow * 2;
    for (let i = 1; i < s.pts.length; i++) {
      const [a, b] = [s.pts[i - 1], s.pts[i]];
      d.strokeStyle = `rgb(${ord(t0 + ((t1 - t0) * i) / s.pts.length)},${dirByte(Math.atan2(b[1] - a[1], b[0] - a[0]))},${up})`;
      d.beginPath();
      d.moveTo(a[0], a[1]);
      d.lineTo(b[0], b[1]);
      d.stroke();
    }
    return;
  }
  d.fillStyle = s.k === "dot" ? c(t0) : along(d, s, [[0, c(t0)], [1, c(t1)]]);
  d.fill();
  if (grow) {
    d.strokeStyle = d.fillStyle;
    d.lineWidth = grow * 2;
    d.stroke();
  }
}

/* ───────── Thêu lụa ───────── */

function stitchLeaf(L: Layers, l: Leaf, lo: RGB, hi: RGB, t0: number, t1: number, id: number) {
  const { g, d } = L;
  // Bóng chỉ hắt xuống lụa
  tracePath(g, l);
  g.save();
  g.shadowColor = "rgba(30,12,8,0.38)";
  g.shadowBlur = 7;
  g.shadowOffsetX = 2;
  g.shadowOffsetY = 4;
  g.fillStyle = css(mixc(lo, BLACK, 0.18));
  g.fill();
  g.restore();
  if (d) dataFill(d, l, t0, t1, dirByte(l.ang), 70);
  const n = Math.max(5, Math.min(38, Math.round(l.wid / 0.3)));
  const w = (l.wid * 1.02) / n;
  g.lineCap = "round";
  if (d) d.lineCap = "butt";
  const segs = l.len > 6 ? 3 : 2;
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const j = jitter(id, i);
    const pt = (s: number): [number, number] => {
      const [a, b] = [edge(l, 0, s), edge(l, 1, s)];
      return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
    };
    for (let k = 0; k < segs; k++) {
      // Mũi dài mũi ngắn: chỗ đổi chỉ lệch nhau nên màu chuyển mềm
      const s0 = k === 0 ? 0.03 : (k + (j - 0.5) * 0.7) / segs;
      const s1 = k === segs - 1 ? 0.985 : (k + 1 + (j - 0.5) * 0.7) / segs + 0.03;
      const [p, m, q] = [pt(s0), pt((s0 + s1) / 2), pt(s1)];
      const tone = mixc(lo, hi, Math.min(1, Math.max(0, ((k + 0.4) / (segs - 0.35)) * 0.95 + (jitter(i, id + k) - 0.5) * 0.22)));
      const line = (c: CanvasRenderingContext2D, style: string, lw: number) => {
        c.strokeStyle = style;
        c.lineWidth = lw;
        c.beginPath();
        c.moveTo(p[0], p[1]);
        c.quadraticCurveTo(2 * m[0] - (p[0] + q[0]) / 2, 2 * m[1] - (p[1] + q[1]) / 2, q[0], q[1]);
        c.stroke();
      };
      line(g, css(mixc(tone, BLACK, 0.2)), w * 1.15);
      line(g, css(tone), w * 0.82);
      line(g, css(mixc(tone, WHITE, 0.24)), w * 0.3);
      if (d) {
        const ang = dirByte(Math.atan2(q[1] - p[1], q[0] - p[0]));
        const o = ord(t0 + (t1 - t0) * ((k + u) / segs));
        line(d, `rgb(${o},${ang},150)`, w * 1.1);
        line(d, `rgb(${o},${ang},255)`, w * 0.45);
      }
    }
  }
}

function stitchStem(L: Layers, s: Stem, c: RGB, t0: number, t1: number) {
  // Mũi thêu cành: các mũi xiên ngắn gối lên nhau như sợi thừng
  if (L.d) dataFill(L.d, s, t0, t1, 0, 120, 0.1);
  L.g.lineCap = "round";
  L.g.strokeStyle = css(mixc(c, BLACK, 0.35));
  L.g.lineWidth = s.w * 1.05;
  L.g.lineJoin = "round";
  tracePath(L.g, s);
  L.g.stroke();
  let acc = 0;
  for (let i = 1; i < s.pts.length; i++) {
    const [a, b] = [s.pts[i - 1], s.pts[i]];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
    for (; acc < len; acc += s.w * 0.62) {
      const [x, y] = [a[0] + ((b[0] - a[0]) * acc) / len, a[1] + ((b[1] - a[1]) * acc) / len];
      const [dx, dy] = [Math.cos(ang + 0.5) * s.w * 0.62, Math.sin(ang + 0.5) * s.w * 0.62];
      for (const [col, lw] of [[c, 0.5], [mixc(c, WHITE, 0.4), 0.17]] as const) {
        L.g.strokeStyle = css(col);
        L.g.lineWidth = s.w * lw;
        L.g.beginPath();
        L.g.moveTo(x - dx, y - dy);
        L.g.lineTo(x + dx, y + dy);
        L.g.stroke();
      }
    }
    acc -= len;
  }
}

function knot(g: CanvasRenderingContext2D, x: number, y: number, r: number, c: RGB) {
  const gr = g.createRadialGradient(x - r * 0.3, y - r * 0.4, r * 0.1, x, y, r * 1.1);
  gr.addColorStop(0, css(mixc(c, WHITE, 0.65)));
  gr.addColorStop(0.5, css(c));
  gr.addColorStop(1, css(mixc(c, BLACK, 0.45)));
  g.fillStyle = gr;
  g.beginPath();
  g.arc(x, y, r * 1.1, 0, Math.PI * 2);
  g.fill();
}

/* ───────── Khảm trai ───────── */

const NACRE: RGB[] = [
  [255, 214, 228],
  [205, 240, 226],
  [198, 222, 255],
  [250, 238, 206],
  [226, 208, 250],
];

function inlay(L: Layers, s: Shape, tone: RGB, ground: RGB, t0: number, t1: number, id: number) {
  const { g, d } = L;
  if (s.k === "stem") {
    g.lineCap = "round";
    g.lineJoin = "round";
    tracePath(g, s);
    g.strokeStyle = css(mixc(tone, BLACK, 0.12));
    g.lineWidth = s.w * 0.62;
    g.stroke();
    g.strokeStyle = css(mixc(tone, WHITE, 0.55), 0.8);
    g.lineWidth = s.w * 0.2;
    g.stroke();
    if (d) dataFill(d, { ...s, w: s.w * 0.62 }, t0, t1, 40, 200);
    return;
  }
  const j = jitter(id, 3);
  const c1 = mixc(NACRE[Math.floor(j * 5)], tone, 0.42);
  const c2 = mixc(NACRE[Math.floor(j * 5 + 1.6) % 5], tone, 0.3);
  tracePath(g, s);
  if (s.k === "dot") g.fillStyle = css(tone);
  else
    g.fillStyle = along(g, s, [
      [0, css(mixc(c1, BLACK, 0.32))],
      [0.35 + j * 0.15, css(c1)],
      [0.7, css(c2)],
      [1, css(mixc(c2, WHITE, 0.55))],
    ]);
  g.fill();
  if (d) dataFill(d, s, t0, t1, Math.round(j * 255), 220);
  // Khe sơn giữa các mảnh
  g.strokeStyle = css(ground);
  g.lineWidth = s.k === "dot" ? 0.12 : 0.3;
  g.stroke();
  if (d) {
    tracePath(d, s);
    d.strokeStyle = `rgb(${ord(t0)},0,0)`;
    d.lineWidth = 0.22;
    d.stroke();
  }
  if (s.k === "dot") return;
  // Nét khắc mảnh trên mặt trai
  g.strokeStyle = css(mixc(ground, tone, 0.25), 0.55);
  g.lineCap = "round";
  const n = s.k === "leaf" ? 1 : Math.max(2, Math.min(6, Math.round(s.wid / 1.2)));
  for (let i = 1; i <= n; i++) {
    const u = i / (n + 1);
    const pt = (k: number) => {
      const [a, b] = [edge(s, 0, k), edge(s, 1, k)];
      return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
    };
    g.lineWidth = s.k === "leaf" ? 0.2 : 0.12;
    g.beginPath();
    const p0 = pt(0.08);
    g.moveTo(p0[0], p0[1]);
    for (let k = 0.2; k <= (s.k === "leaf" ? 0.92 : 0.6 + jitter(i, id) * 0.25); k += 0.12) g.lineTo(...(pt(k) as [number, number]));
    g.stroke();
  }
  if (s.k === "leaf" && s.len > 4) veins(g, s, 0.11);
}

function veins(g: CanvasRenderingContext2D, l: Leaf, lw: number) {
  g.lineWidth = lw;
  for (let k = 0.25; k < 0.8; k += 0.15)
    for (const side of [0, 1] as const) {
      const [a, b] = [edge(l, 0, k), edge(l, 1, k)];
      const e = edge(l, side, Math.min(1, k + 0.14));
      const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      g.beginPath();
      g.moveTo(m[0], m[1]);
      g.lineTo(m[0] + (e[0] - m[0]) * 0.8, m[1] + (e[1] - m[1]) * 0.8);
      g.stroke();
    }
}

/* ───────── Mộc bản ───────── */

function flat(L: Layers, s: Shape, tone: RGB, ground: RGB, t: number, id: number) {
  const { g, d } = L;
  // Bản màu in lệch nét đen một chút như tranh in tay
  const [ox, oy] = [0.34, 0.26];
  for (const c of [g, d]) {
    if (!c) continue;
    c.save();
    c.translate(ox, oy);
  }
  tracePath(g, s);
  if (s.k === "stem") {
    g.lineCap = "round";
    g.strokeStyle = css(tone);
    g.lineWidth = s.w * 1.1;
    g.stroke();
  } else {
    g.fillStyle = css(tone);
    g.fill();
  }
  if (d) dataFill(d, s.k === "stem" ? { ...s, w: s.w * 1.1 } : s, t, t, 90, 90);
  if (s.k === "petal" && s.wid > 1.6) {
    // Nét gọt để chừa giấy ở đầu cánh
    g.strokeStyle = css(ground, 0.85);
    g.lineCap = "round";
    const n = Math.min(4, Math.max(1, Math.round(s.wid / 2)));
    for (let i = 1; i <= n; i++) {
      const u = i / (n + 1);
      const pt = (k: number): [number, number] => {
        const [a, b] = [edge(s, 0, k), edge(s, 1, k)];
        return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
      };
      g.lineWidth = 0.3 + jitter(id, i) * 0.16;
      g.beginPath();
      g.moveTo(...pt(0.62 + jitter(i, id) * 0.1));
      g.lineTo(...pt(0.9));
      g.stroke();
    }
  }
  g.restore();
  d?.restore();
}

function keyLine(L: Layers, s: Shape, ink: RGB, t: number) {
  const { g, d } = L;
  const w = s.k === "stem" ? 0.36 : s.k === "dot" ? 0.26 : Math.min(0.62, 0.3 + s.wid * 0.05);
  tracePath(g, s);
  g.lineJoin = "round";
  g.lineCap = "round";
  g.strokeStyle = css(ink);
  g.lineWidth = w;
  if (s.k === "bird") {
    g.fillStyle = css(ink);
    g.fill();
  }
  g.stroke();
  if (s.k === "leaf") {
    const [a, b] = [edge(s, 0, 0.8), edge(s, 1, 0.8)];
    g.beginPath();
    g.moveTo(s.d[0], s.d[1]);
    g.lineTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
    g.stroke();
    if (s.len > 6) veins(g, s, 0.26);
  }
  if (d) {
    tracePath(d, s);
    d.strokeStyle = `rgb(${ord(t)},200,170)`;
    d.lineWidth = w + 0.1;
    d.stroke();
    if (s.k === "bird" || s.k === "leaf") {
      // gân lá nằm trong lá nên cả lá theo bản nét chỉ ở phần gân; ở đây chỉ tô chim
      if (s.k === "bird") {
        d.fillStyle = d.strokeStyle;
        d.fill();
      }
    }
  }
}

/* ───────── Men lam ───────── */

function brush(L: Layers, s: Shape, lo: RGB, hi: RGB, t0: number, t1: number, id: number) {
  const { g, d } = L;
  if (d) dataFill(d, s, t0, t1, 128, 128, 0.35);
  g.lineJoin = "round";
  g.lineCap = "round";
  if (s.k === "stem") {
    // Nét bút: chân đậm to, ngọn thanh dần
    for (let i = 1; i < s.pts.length; i++) {
      const k = i / s.pts.length;
      g.strokeStyle = css(mixc(lo, hi, 0.2 + jitter(id, i) * 0.25), 0.92);
      g.lineWidth = s.w * (1.15 - k * 0.6);
      g.beginPath();
      g.moveTo(...s.pts[i - 1]);
      g.lineTo(...s.pts[i]);
      g.stroke();
    }
    return;
  }
  // Lót men trắng để cánh trước che cánh sau
  tracePath(g, s);
  g.fillStyle = "rgba(247,249,250,1)";
  g.fill();
  if (s.k === "dot" || s.k === "bird") {
    g.fillStyle = css(lo, 0.95);
    g.fill();
    return;
  }
  const j = jitter(id, 9);
  g.fillStyle = along(
    g,
    s,
    s.k === "leaf"
      ? [[0, css(lo, 0.95)], [0.55, css(mixc(lo, hi, 0.55), 0.8)], [1, css(hi, 0.6)]]
      : [[0, css(lo, 0.92)], [0.3 + j * 0.1, css(mixc(lo, hi, 0.6), 0.62)], [0.72, css(hi, 0.24)], [1, css(hi, 0.05)]],
  );
  g.fill();
  g.strokeStyle = css(lo, 0.45);
  g.lineWidth = 0.55;
  g.stroke();
  g.strokeStyle = css(lo, 0.95);
  g.lineWidth = 0.27;
  g.stroke();
  if (s.k === "leaf") {
    g.strokeStyle = "rgba(247,249,250,0.75)";
    veins(g, s, 0.16);
  } else {
    // Gân cánh vuốt bút mảnh
    g.strokeStyle = css(lo, 0.5);
    g.lineWidth = 0.14;
    const n = Math.min(5, Math.max(1, Math.round(s.wid / 1.6)));
    for (let i = 1; i <= n; i++) {
      const u = i / (n + 1);
      g.beginPath();
      for (let k = 0.1; k <= 0.72; k += 0.12) {
        const [a, b] = [edge(s, 0, k), edge(s, 1, k)];
        const p: [number, number] = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
        if (k === 0.1) g.moveTo(...p);
        else g.lineTo(...p);
      }
      g.stroke();
    }
  }
}

/* ───────── Danh sách nét, theo đúng thứ tự làm ───────── */

/** Bản in của mỗi vai màu: đỏ, vàng, xanh; bản thứ tư là nét đen */
const PLATE: Record<Tone, number> = { 0: 0, 1: 0, 2: 1, 3: 1, 4: 2, 5: 2, 6: 1, 7: 3 };
export const PLATES = 4;

export function craftOps(craft: CraftKind, motif: Motif, colors: CraftColors, end = 1): Op[] {
  const tone = colors.tones.map(hex);
  const ground = hex(colors.ground);
  const ops: Op[] = [];
  const spot = (s: Shape): [number, number] => (s.k === "dot" ? [s.x, s.y] : s.k === "stem" ? s.pts[s.pts.length - 1] : [s.d[6], s.d[7]]);
  if (craft === "moc") {
    for (let p = 0; p < PLATES - 1; p++) {
      const t = ((p + 0.5) / PLATES) * end;
      motif.shapes.forEach((s, i) => {
        if (s.k === "bird") return;
        const c = s.k === "petal" || s.k === "leaf" ? s.b : s.a;
        if (PLATE[c] !== p) return;
        const col = s.k === "petal" ? mixc(tone[s.a], tone[s.b], jitter(i, 1) * 0.35) : tone[c];
        ops.push({ t0: t, t1: t, x: 50, y: 50, run: (L) => flat(L, s, col, ground, t, i) });
      });
    }
    const t = ((PLATES - 0.5) / PLATES) * end;
    // Bản nét in cuối: cánh trước phải che nét của cánh sau, nên mỗi cánh tô lại màu rồi mới kẻ nét
    const ink: RGB = isLight(colors.ground) ? [38, 26, 22] : [250, 238, 214];
    motif.shapes.forEach((s, i) => {
      const c = s.k === "petal" || s.k === "leaf" ? s.b : s.a;
      const col = s.k === "petal" ? mixc(tone[s.a], tone[s.b], jitter(i, 1) * 0.35) : tone[c];
      ops.push({
        t0: t,
        t1: t,
        x: 50,
        y: 50,
        run: (L) => {
          if (s.k === "petal" || s.k === "leaf") flat(L, s, col, ground, ((PLATE[c] + 0.5) / PLATES) * end, i);
          keyLine(L, s, ink, t);
        },
      });
    });
    return ops;
  }
  const n = motif.shapes.length;
  // Hình to tốn thời gian hơn hình nhỏ; giờ làm theo thứ tự `o`, còn mảng `ops` giữ thứ tự chồng lớp
  const cost = motif.shapes.map((s) => (s.k === "dot" ? 0.4 : s.k === "stem" ? 1 : 0.8 + s.len * 0.12));
  const total = cost.reduce((a, b) => a + b, 0);
  const plan = motif.shapes.map((s, i) => ({ o: s.o ?? 0, i })).sort((a, b) => a.o - b.o || a.i - b.i);
  const start: number[] = [];
  let acc = 0;
  for (const p of plan) {
    start[p.i] = (acc / total) * end;
    acc += cost[p.i];
  }
  const timeOf = (o: number) => start[(plan.find((p) => p.o >= o) ?? plan[n - 1]).i];
  for (let i = 0; i < n; i++) {
    const s = motif.shapes[i];
    const t0 = start[i];
    const t1 = Math.min(end, s.span ? timeOf((s.o ?? 0) + s.span) : t0 + 0.025);
    const [x, y] = spot(s);
    const a = tone[s.a];
    const b = s.k === "petal" || s.k === "leaf" || s.k === "bird" ? tone[s.b] : a;
    ops.push({
      t0,
      t1,
      x,
      y,
      run: (L) => {
        if (craft === "theu") {
          if (s.k === "stem") stitchStem(L, s, a, t0, t1);
          else if (s.k === "dot") {
            knot(L.g, s.x, s.y, s.r, a);
            if (L.d) dataFill(L.d, s, t0, t1, 60, 230, 0.05);
          } else stitchLeaf(L, s, s.k === "bird" ? mixc(a, BLACK, 0.25) : a, s.k === "bird" ? mixc(b, WHITE, 0.16) : b, t0, t1, i);
        } else if (craft === "kham") inlay(L, s, b, ground, t0, t1, i);
        else brush(L, s, a, b, t0, t1, i);
      },
    });
  }
  return ops;
}

/** Chữ làm bằng đúng chất liệu của nghề (tên, ngày trong màn mở). x, y, size theo đơn vị của hoa văn; `px`: số pixel mỗi đơn vị */
export function craftText(
  L: Layers,
  px: number,
  craft: CraftKind,
  text: string,
  o: { x: number; y: number; size: number; family: string; color: string; max: number; t0: number; t1: number; weight?: number; spacing?: number; plain?: boolean },
) {
  const mk = () => {
    const c = document.createElement("canvas");
    c.width = L.g.canvas.width;
    c.height = Math.ceil(o.size * 2.6 * px);
    const g = c.getContext("2d")!;
    g.textAlign = "center";
    g.textBaseline = "middle";
    return g;
  };
  const g = mk();
  const spaced = g as CanvasRenderingContext2D & { letterSpacing: string };
  let size = o.size;
  const setFont = (c: CanvasRenderingContext2D) => {
    c.font = `${o.weight ?? 400} ${size * px}px ${o.family}`;
    if ("letterSpacing" in spaced) (c as typeof spaced).letterSpacing = `${(o.spacing ?? 0) * px}px`;
  };
  setFont(g);
  const w = g.measureText(text).width / px;
  if (w > o.max) size *= o.max / w;
  setFont(g);
  const [cx, cy] = [o.x * px, g.canvas.height / 2];
  const half = (Math.min(w, o.max) / 2) * px;
  const base = hex(o.color);
  g.fillStyle = css(base);
  g.fillText(text, cx, cy);
  const thick = !o.plain;
  // Nét mảnh của chữ thảo dày thêm chút cho giống nét thêu / nét khảm
  if (thick || craft !== "kham") {
    g.strokeStyle = css(base);
    g.lineWidth = size * px * (thick ? (craft === "moc" ? 0.03 : 0.022) : 0.026);
    g.lineJoin = "round";
    g.strokeText(text, cx, cy);
  }
  g.globalCompositeOperation = "source-atop";
  if (craft === "theu" && thick) {
    const step = Math.max(2.4, px * 0.27);
    for (let i = 0, x = cx - half - size * px; x < cx + half + size * px; x += step, i++) {
      for (const [col, lw, dx] of [
        [mixc(base, BLACK, 0.35), step * 0.42, 0],
        [mixc(base, WHITE, 0.2), step * 0.3, step * 0.5],
      ] as const) {
        g.strokeStyle = css(col, 0.75);
        g.lineWidth = lw;
        g.beginPath();
        g.moveTo(x + dx - g.canvas.height * 0.22, g.canvas.height);
        g.lineTo(x + dx + g.canvas.height * 0.22, 0);
        g.stroke();
      }
    }
  } else if (craft === "kham") {
    const gr = g.createLinearGradient(cx - half, 0, cx + half, g.canvas.height);
    if (o.plain) for (const [k, c] of [[0, "#c99a45"], [0.45, "#f3dc9c"], [0.6, "#d9ae58"], [1, "#b98836"]] as const) gr.addColorStop(k, c);
    else for (let i = 0; i <= 8; i++) gr.addColorStop(i / 8, css(mixc(NACRE[i % 5], WHITE, 0.25)));
    g.fillStyle = gr;
    g.fillRect(0, 0, g.canvas.width, g.canvas.height);
  } else if (craft === "lam") {
    const gr = g.createLinearGradient(0, cy - size * px * 0.6, 0, cy + size * px * 0.6);
    gr.addColorStop(0, css(mixc(base, BLACK, 0.1)));
    gr.addColorStop(1, css(mixc(base, WHITE, 0.22)));
    g.fillStyle = gr;
    g.fillRect(0, 0, g.canvas.width, g.canvas.height);
  }
  const put = (to: CanvasRenderingContext2D, from: HTMLCanvasElement) => {
    to.save();
    to.setTransform(1, 0, 0, 1, 0, 0);
    if (to === L.g && craft === "theu") {
      to.shadowColor = "rgba(30,12,8,0.35)";
      to.shadowBlur = 6;
      to.shadowOffsetY = 3;
    }
    to.drawImage(from, 0, Math.round(o.y * px - cy));
    to.restore();
  };
  put(L.g, g.canvas);
  if (!L.d) return;
  const d = mk();
  setFont(d);
  const mid = craft === "kham" && o.plain ? 4 : dirByte(-1.15);
  const up = craft === "kham" && o.plain ? 110 : 215;
  const gr = d.createLinearGradient(cx - half, 0, cx + half, 0);
  for (const [k, t] of [[0, o.t0], [1, o.t1]] as const) gr.addColorStop(k, `rgb(${ord(t)},${mid},${up})`);
  d.fillStyle = d.strokeStyle = gr;
  d.lineJoin = "round";
  d.lineWidth = size * px * 0.03 + 3;
  d.fillText(text, cx, cy);
  d.strokeText(text, cx, cy);
  if (craft === "theu" && thick) {
    d.globalCompositeOperation = "source-atop";
    d.strokeStyle = "rgba(0,0,0,0.35)";
    const step = Math.max(2.4, px * 0.27);
    d.globalCompositeOperation = "source-atop";
    d.lineWidth = step * 0.4;
    // Chỉ hạ độ nổi (kênh B): nhân với vàng
    d.globalCompositeOperation = "multiply";
    d.strokeStyle = "rgb(255,255,130)";
    for (let x = cx - half - size * px; x < cx + half + size * px; x += step) {
      d.beginPath();
      d.moveTo(x - d.canvas.height * 0.22, d.canvas.height);
      d.lineTo(x + d.canvas.height * 0.22, 0);
      d.stroke();
    }
    // multiply tô cả chỗ trống: cắt lại theo chữ
    d.globalCompositeOperation = "destination-in";
    d.fillStyle = "#000";
    d.strokeStyle = "#000";
    const keep = mk();
    setFont(keep);
    keep.lineJoin = "round";
    keep.lineWidth = size * px * 0.03 + 3;
    keep.fillText(text, cx, cy);
    keep.strokeText(text, cx, cy);
    d.drawImage(keep.canvas, 0, 0);
  }
  put(L.d, d.canvas);
}

export { makeMotif, type Motif, type MotifSeed, type MotifShape };
