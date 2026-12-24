/**
 * Hoa văn riêng của từng cặp đôi (bộ "Nghề Việt"): sinh ra từ tên hai bạn và ngày cưới.
 * Cùng tên, cùng ngày, cùng mẫu thì luôn ra đúng một hoa văn; đổi một chữ là ra hoa văn khác.
 * - nhánh trái theo tên chú rể, nhánh phải theo tên cô dâu: loài hoa, độ cong, số lá, chỗ hoa nở
 * - số hạt nhỏ hai bên = ngày cưới
 * - hai bông lớn ở chân khung luôn chạm nhau, hai con én bay về phía nhau
 * File thuần tính toán (không DOM): màn mở 3D, bìa thiệp và hoa văn ngăn mục cùng vẽ từ dữ liệu này (craft-paint.ts, Craft.tsx).
 */

export const SPECIES = ["sen", "mau-don", "cuc", "dao", "tra"] as const;
export type Species = (typeof SPECIES)[number];

/** Vai màu: hoa chú rể (nhạt, đậm), hoa cô dâu (nhạt, đậm), lá, cành, nhụy, chim */
export type Tone = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;

/** Cánh hoa / lá / cánh chim: hai đường cong bậc ba gốc → ngọn → gốc */
export type Leaf = {
  k: "petal" | "leaf" | "bird";
  /** x0 y0 · c1 c2 · ngọn · c3 c4 (rồi về x0 y0) */
  d: number[];
  /** màu ở gốc và ở ngọn */
  a: Tone;
  b: Tone;
  /** hướng gốc → ngọn (radian) */
  ang: number;
  len: number;
  wid: number;
};
export type Stem = { k: "stem"; pts: [number, number][]; w: number; a: Tone };
export type Dot = { k: "dot"; x: number; y: number; r: number; a: Tone };
/** `o`: thứ tự người thợ làm (nhỏ làm trước), `span`: kéo dài bao lâu trên cùng thang. Khác thứ tự vẽ chồng lớp trong mảng */
export type Shape = (Leaf | Stem | Dot) & { o?: number; span?: number };

export type Motif = { w: number; h: number; shapes: Shape[]; groom: Species; bride: Species };

/** frame: khung dọc quanh ảnh / tên; round: vòng tròn (lòng đĩa); spray: nhánh ngang mảnh ngăn các mục; band: nhánh ngang hoa lớn ở chân ảnh */
export type MotifShape = "frame" | "round" | "spray" | "band";

/* ───────── Số giả ngẫu nhiên từ chữ ───────── */

/** Chuẩn hoá để "Thu Hà" gõ kiểu dựng sẵn hay tổ hợp đều ra một hoa văn */
const norm = (s: string) => s.normalize("NFC").trim().toLowerCase().replace(/\s+/g, " ");

export function hash(s: string) {
  let h = 2166136261;
  for (const c of norm(s)) h = Math.imul(h ^ c.codePointAt(0)!, 16777619) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
  return (h ^ (h >>> 13)) >>> 0;
}

function rand(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
type Rand = () => number;

/** Làm tròn: Node và trình duyệt lệch nhau ở chữ số cuối của sin/cos, không làm tròn là hydrate lỗi */
const r2 = (n: number) => Math.round(n * 100) / 100;

/* ───────── Nét cơ bản ───────── */

type LeafOpts = { tip?: number; belly?: number; bend?: number };

/** `tip` 0 = nhọn, 1 = tròn đầu; `bend` cong thân (đơn vị) */
function leaf(k: Leaf["k"], x: number, y: number, ang: number, len: number, wid: number, a: Tone, b: Tone, o: LeafOpts = {}): Leaf {
  const { tip = 0.3, belly = 0.34, bend = 0 } = o;
  const [dx, dy] = [Math.cos(ang), Math.sin(ang)];
  const [nx, ny] = [-dy, dx];
  const at = (s: number, n: number) => [r2(x + dx * len * s + nx * (wid * n + bend * s)), r2(y + dy * len * s + ny * (wid * n + bend * s))];
  const end = tip > 0.6 ? 1.02 : 0.82;
  const d = [...at(0, 0), ...at(belly, -0.72), ...at(end, -0.72 * tip), ...at(1, 0), ...at(end, 0.72 * tip), ...at(belly, 0.72)];
  return { k, d, a, b, ang: r2(ang), len: r2(len), wid: r2(wid) };
}

/** Điểm trên một cạnh của cánh: side 0 / 1, s từ gốc (0) đến ngọn (1) */
export function edge(l: Leaf, side: 0 | 1, s: number): [number, number] {
  const d = l.d;
  const [c1, c2] = side ? [10, 8] : [2, 4];
  const u = 1 - s;
  const f = (i: 0 | 1) => u * u * u * d[i] + 3 * u * u * s * d[c1 + i] + 3 * u * s * s * d[c2 + i] + s * s * s * d[6 + i];
  return [f(0), f(1)];
}

/* ───────── Hoa ───────── */

const TAU = Math.PI * 2;

function flower(sp: Species, x: number, y: number, r: number, up: number, lo: Tone, hi: Tone, R: Rand): Shape[] {
  const out: Shape[] = [];
  const ring = (n: number, len: number, wid: number, off: number, o: LeafOpts, start = 0.06) => {
    for (let i = 0; i < n; i++) {
      const a = up + off + (i / n) * TAU + (R() - 0.5) * 0.1;
      const l = len * (0.94 + R() * 0.12);
      out.push(leaf("petal", x + Math.cos(a) * r * start, y + Math.sin(a) * r * start, a, l, wid, hi, lo, { bend: (R() - 0.5) * r * 0.08, ...o }));
    }
  };
  const seeds = (n: number, rad: number, size: number) => {
    for (let i = 0; i < n; i++) {
      const a = up + (i / n) * TAU;
      out.push({ k: "dot", x: r2(x + Math.cos(a) * rad), y: r2(y + Math.sin(a) * rad), r: r2(size), a: 6 });
    }
    out.push({ k: "dot", x: r2(x), y: r2(y), r: r2(size * 1.25), a: 6 });
  };
  switch (sp) {
    case "sen": {
      // Sen nhìn nghiêng: ba lớp cánh từ sau ra trước, gốc chụm ở đài
      const [bx, by] = [x - Math.cos(up) * r * 0.55, y - Math.sin(up) * r * 0.55];
      const row = (angs: number[], len: number, wid: number, o: LeafOpts) => {
        for (const a of angs) out.push(leaf("petal", bx, by, up + a, len * (0.96 + R() * 0.08), wid, hi, lo, { bend: a * r * 0.1, ...o }));
      };
      row([-1.28, 1.28], r * 1.25, r * 0.44, { tip: 0.24, belly: 0.4 });
      row([-0.5, 0.5, 0], r * 1.62, r * 0.6, { tip: 0.3, belly: 0.46 });
      row([-0.95, 0.95], r * 1.42, r * 0.56, { tip: 0.28, belly: 0.42 });
      row([-0.26, 0.26], r * 1.36, r * 0.56, { tip: 0.3, belly: 0.46 });
      row([-0.66, 0.66], r * 1.08, r * 0.5, { tip: 0.28, belly: 0.42 });
      row([0], r * 1.12, r * 0.58, { tip: 0.3, belly: 0.46 });
      break;
    }
    case "mau-don":
      ring(9, r * 1.02, r * 0.74, 0, { tip: 0.95, belly: 0.5 });
      ring(8, r * 0.8, r * 0.62, 0.35, { tip: 0.95, belly: 0.5 });
      ring(7, r * 0.58, r * 0.5, 0.1, { tip: 0.9, belly: 0.5 });
      ring(5, r * 0.36, r * 0.36, 0.5, { tip: 0.9, belly: 0.5 });
      seeds(5, r * 0.09, r * 0.045);
      break;
    case "cuc":
      ring(18, r * 1.02, r * 0.21, 0, { tip: 0.75, belly: 0.55 }, 0.12);
      ring(16, r * 0.8, r * 0.19, 0.17, { tip: 0.75, belly: 0.55 }, 0.1);
      ring(13, r * 0.58, r * 0.17, 0.05, { tip: 0.7, belly: 0.55 }, 0.08);
      ring(9, r * 0.36, r * 0.15, 0.2, { tip: 0.7, belly: 0.55 }, 0.04);
      seeds(6, r * 0.09, r * 0.05);
      break;
    case "dao":
      ring(5, r * 0.98, r * 0.98, 0, { tip: 1, belly: 0.42 }, 0.05);
      ring(5, r * 0.5, r * 0.34, TAU / 10, { tip: 0.5, belly: 0.5 }, 0.02);
      seeds(9, r * 0.3, r * 0.05);
      break;
    case "tra":
      ring(7, r * 1, r * 0.86, 0, { tip: 1, belly: 0.48 });
      ring(6, r * 0.76, r * 0.72, 0.5, { tip: 1, belly: 0.48 });
      ring(5, r * 0.5, r * 0.54, 0.2, { tip: 1, belly: 0.48 });
      seeds(8, r * 0.15, r * 0.055);
      break;
  }
  return out;
}

function bud(x: number, y: number, r: number, ang: number, lo: Tone, hi: Tone): Shape[] {
  return [
    leaf("petal", x, y, ang - 0.32, r * 1.7, r * 0.75, hi, lo, { tip: 0.35 }),
    leaf("petal", x, y, ang + 0.32, r * 1.7, r * 0.75, hi, lo, { tip: 0.35 }),
    leaf("petal", x, y, ang, r * 1.9, r * 0.85, hi, lo, { tip: 0.4 }),
    leaf("leaf", x, y, ang - 0.7, r * 1.05, r * 0.4, 5, 4, { tip: 0.1 }),
    leaf("leaf", x, y, ang + 0.7, r * 1.05, r * 0.4, 5, 4, { tip: 0.1 }),
  ];
}

/** Chim én đuôi chẻ, bay theo `dir` (1 = sang phải, -1 = sang trái) */
function swallow(x: number, y: number, s: number, dir: 1 | -1, tilt: number): Shape[] {
  const A = (a: number) => (dir > 0 ? tilt + a : Math.PI - tilt - a);
  const at = (a: number, d: number): [number, number] => [x + Math.cos(A(a)) * d * s, y + Math.sin(A(a)) * d * s];
  const b = (o: number) => o * s * dir;
  const back = at(Math.PI, 0.72);
  const sh = at(-0.4, 0.16);
  return [
    leaf("bird", ...back, A(Math.PI - 0.24), s * 1.5, s * 0.17, 7, 7, { tip: 0.05, bend: b(0.22) }),
    leaf("bird", ...back, A(Math.PI + 0.24), s * 1.5, s * 0.17, 7, 7, { tip: 0.05, bend: b(-0.22) }),
    leaf("bird", ...sh, A(-1.35), s * 1.55, s * 0.42, 7, 7, { tip: 0.08, bend: b(-0.62) }),
    leaf("bird", ...at(Math.PI, 0.85), A(0), s * 1.75, s * 0.5, 7, 7, { tip: 0.3, belly: 0.5 }),
    leaf("bird", ...sh, A(-2.25), s * 1.95, s * 0.5, 7, 7, { tip: 0.08, bend: b(-0.55) }),
    { k: "dot", x: r2(at(-0.12, 0.62)[0]), y: r2(at(-0.12, 0.62)[1]), r: r2(s * 0.055), a: 6 },
  ];
}

/* ───────── Ghép thành hoa văn ───────── */

export type MotifSeed = {
  groom: string;
  bride: string;
  /** "20 . 12 . 2027" hoặc chữ ngày bất kỳ; số đầu tiên là ngày */
  date: string;
  /** id mẫu: các mẫu khác nhau cho cùng cặp đôi vẫn khác hoa văn */
  salt?: string;
};

export function makeMotif(seed: MotifSeed, shape: MotifShape): Motif {
  const common = `${norm(seed.date)}|${seed.salt ?? ""}`;
  const hg = hash(`g|${norm(seed.groom)}|${common}`);
  const hb = hash(`b|${norm(seed.bride)}|${common}`);
  const groom = SPECIES[hg % SPECIES.length];
  // Hai nhánh luôn khác loài để thấy rõ "hai người"
  let bride = SPECIES[hb % SPECIES.length];
  if (bride === groom) bride = SPECIES[(hb + 1 + ((hb >>> 8) % (SPECIES.length - 1))) % SPECIES.length];
  if (bride === groom) bride = SPECIES[(SPECIES.indexOf(groom) + 1) % SPECIES.length];
  const day = Math.min(31, Math.max(1, Number(/\d+/.exec(seed.date)?.[0]) || 7));

  const [w, h] = shape === "frame" ? [100, 142] : shape === "round" ? [100, 100] : shape === "band" ? [100, 42] : [120, 34];
  const flatLay = shape === "spray" || shape === "band";
  const out = { stems: [] as Shape[], leaves: [] as Shape[], dots: [] as Shape[], small: [] as Shape[], big: [] as Shape[], birds: [] as Shape[] };

  /** Hoa nở từ nhụy ra: cánh trên cùng làm trước, cánh khuất phía sau làm sau (nên không bao giờ hở lỗ) */
  const bloom = (list: Shape[], from: number, span: number) => list.map((s, i) => ({ ...s, o: from + (1 - i / list.length) * span }));
  const branch = (side: -1 | 1) => {
    const R = rand(side < 0 ? hg : hb);
    const sp = side < 0 ? groom : bride;
    const [lo, hi]: [Tone, Tone] = side < 0 ? [0, 1] : [2, 3];
    const wav = 1.1 + R() * 1.6;
    const amp = 1.1 + R() * 1.5;
    const ph = R() * TAU;
    const reach = 0.86 + R() * 0.12;
    // Đường đi của nhánh: t 0 (chân) → 1 (ngọn); trả điểm và hướng ra ngoài
    const at = (t: number): [number, number] => {
      if (flatLay) return [w / 2 + side * (5 + t * (shape === "band" ? 40 : 50) * reach), h * 0.56 + Math.sin(t * wav * Math.PI + ph * 0.3) * 3.2 * t - t * 3];
      const [cx, cy, rx, ry] = shape === "frame" ? [50, 71, 40, 58] : [50, 50, 38.5, 38.5];
      const a = Math.PI / 2 - side * (0.08 + t * 2.62 * reach);
      const k = 1 + (Math.sin(t * wav * TAU + ph) * amp) / 48;
      return [cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k];
    };
    const dirAt = (t: number) => {
      const [x0, y0] = at(Math.max(0, t - 0.01));
      const [x1, y1] = at(Math.min(1, t + 0.01));
      return Math.atan2(y1 - y0, x1 - x0);
    };
    /** Góc hướng ra ngoài khung (nhánh ngang: lên trên) */
    const outAt = (t: number) => dirAt(t) + (side < 0 ? -1 : 1) * (Math.PI / 2);
    const n = 26;
    out.stems.push({ k: "stem", pts: Array.from({ length: n + 1 }, (_, i) => at(i / n).map(r2) as [number, number]), w: shape === "spray" ? 0.7 : 1, a: 5, o: 1.2, span: 1.8 });

    const scale = shape === "frame" ? 1 : shape === "round" ? 0.8 : shape === "band" ? 1.05 : 0.62;
    // Hoa vừa và nụ: vị trí theo tên, luôn cách đều để không dồn cục
    const count = flatLay ? 1 : 2 + (R() > 0.5 ? 1 : 0);
    const spots: { t: number; r: number }[] = [];
    for (let i = 0; i < count; i++) {
      const t = flatLay ? 0.5 + R() * 0.12 : 0.3 + (i / count) * 0.56 + R() * 0.07;
      const r = (6.4 - i * 1.15 + R() * 1.1) * scale * (shape === "spray" ? 0.9 : 1);
      spots.push({ t, r });
      const [x, y] = at(t);
      const o = outAt(t);
      const off = (R() - 0.35) * 1.6;
      out.small.push(...bloom(flower(sp, x + Math.cos(o) * off, y + Math.sin(o) * off, r, sp === "sen" ? dirAt(t) * 0.35 + (-Math.PI / 2) * 0.65 + side * 0.15 : R() * TAU, lo, hi, R), 1.35 + t * 1.8, 0.3));
    }
    const free = (t: number, pad: number) => spots.every((s) => Math.abs(s.t - t) > pad + s.r / (flatLay ? 60 : 130));
    // Lá mọc so le
    const nl = flatLay ? 9 : 19 + Math.floor(R() * 5);
    const slim = 0.3 + R() * 0.16;
    for (let i = 0; i < nl; i++) {
      const t = (flatLay ? 0.14 : 0.13) + (i / nl) * (flatLay ? 0.84 : 0.85);
      if (!free(t, 0.012)) continue;
      const s = i % 2 ? 1 : -1;
      const len = (9.2 - t * 3.4 + R() * 1.8) * scale;
      const [x, y] = at(t);
      out.leaves.push({ ...leaf("leaf", x, y, dirAt(t) + s * (0.62 + R() * 0.3), len, len * slim, 5, 4, { tip: 0.12, belly: 0.36, bend: -s * len * 0.12 }), o: 1.2 + t * 1.8 });
    }
    // Ngọn: nụ hoa
    const [tx, ty] = at(1);
    out.small.push(...bloom(bud(tx, ty, 2.1 * scale, dirAt(1), lo, hi), 3, 0.15));
    for (let i = 0; i < 2; i++) {
      const t = flatLay ? 0.3 + i * 0.5 : 0.22 + i * 0.33 + R() * 0.06;
      if (!free(t, 0.03)) continue;
      const s = i % 2 ? 1 : -1;
      const a = dirAt(t) + s * 0.95;
      const L = (5 + R() * 2) * scale;
      const [x, y] = at(t);
      const e: [number, number] = [x + Math.cos(a) * L, y + Math.sin(a) * L];
      out.stems.push({ k: "stem", pts: [[r2(x), r2(y)], [r2((x + e[0]) / 2 + Math.cos(a - s) * 0.5), r2((y + e[1]) / 2 + Math.sin(a - s) * 0.5)], [r2(e[0]), r2(e[1])]], w: 0.5, a: 5, o: 1.25 + t * 1.8, span: 0.1 });
      out.small.push(...bloom(bud(e[0], e[1], 1.6 * scale, a, lo, hi), 1.35 + t * 1.8, 0.15));
    }
    // Hạt nhỏ: tổng hai bên đúng bằng ngày cưới
    const beads = side < 0 ? Math.ceil(day / 2) : Math.floor(day / 2);
    for (let i = 0; i < beads && !flatLay; i++) {
      const t = 0.12 + ((i + 0.5) / beads) * 0.86;
      const [x, y] = at(t);
      const a = dirAt(t) + (i % 2 ? 1 : -1) * (Math.PI / 2);
      const L = (6.1 + R() * 2.2) * scale;
      out.dots.push({ k: "dot", x: r2(x + Math.cos(a) * L), y: r2(y + Math.sin(a) * L), r: r2((0.55 + R() * 0.25) * scale), a: 6, o: 1.3 + t * 1.8 });
    }
    // Bông lớn ở chân khung, hai bông chạm nhau
    const R0 = (shape === "frame" ? 12.5 : shape === "round" ? 9 : shape === "band" ? 12 : 7.2) * (0.95 + R() * 0.1);
    const [bx, by] = flatLay ? [w / 2 + side * R0 * 0.8, h * 0.54] : [50 + side * R0 * 0.86, (shape === "frame" ? 127.5 : 87) + side * 0.6];
    const up = -Math.PI / 2 + side * 0.34;
    for (const [da, k] of [[-0.9, 1.5], [0.9, 1.45], [1.5, 1.3], [-1.5, 1.3]] as const) {
      const a = up + side * 0.5 + da;
      out.leaves.push({ ...leaf("leaf", bx, by, a, R0 * k * 1.08, R0 * 0.46, 5, 4, { tip: 0.12, belly: 0.42, bend: da * 1.4 }), o: 1 + (da + 1.5) * 0.06 });
    }
    out.big.push(...bloom(flower(sp, bx, by, R0, sp === "sen" ? up : R() * TAU, lo, hi, R), 0, 1));
  };
  branch(-1);
  branch(1);

  if (!flatLay) {
    const R = rand(hg ^ hb);
    const y = shape === "frame" ? 12.5 : 12;
    const s = shape === "frame" ? 5.4 : 3.9;
    const gap = shape === "frame" ? 10.5 : 7.4;
    out.birds.push(...swallow(50 - gap, y + R() * 2, s, 1, 0.12 + R() * 0.25), ...swallow(50 + gap, y + 1 + R() * 2, s * 0.94, -1, 0.05 + R() * 0.3));
  }
  out.birds = bloom(out.birds, 3.2, 0.3);
  // Thứ tự chồng lớp: cành, lá, hạt, hoa nhỏ, hai bông lớn, đôi én
  return { w, h, groom, bride, shapes: [...out.stems, ...out.leaves, ...out.dots, ...out.small, ...out.big, ...out.birds] };
}

/** Đường SVG của một hình */
export function shapePath(s: Shape) {
  if (s.k === "dot") return "";
  if (s.k === "stem") return `M${s.pts.map((p) => p.join(" ")).join("L")}`;
  const d = s.d;
  return `M${d[0]} ${d[1]}C${d.slice(2, 8).join(" ")}C${d.slice(8, 12).join(" ")} ${d[0]} ${d[1]}Z`;
}
