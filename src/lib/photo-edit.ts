/**
 * Chỉnh ảnh album Studio: toàn bộ phép tính, không phụ thuộc trình duyệt hay máy chủ.
 * Trình chỉnh (PhotoEditor) chạy trên bản thu nhỏ để xem ngay, máy chủ (studio-edit.ts) chạy lại đúng các hàm này
 * trên file gốc khi lưu, nên ảnh lưu ra giống ảnh đang xem. Sửa công thức ở đây là đổi cả hai nơi.
 *
 * Một lần chỉnh chỉ là một "công thức" (PhotoEdit) lưu cạnh ảnh; file chưa chỉnh luôn được giữ để chỉnh tiếp hoặc khôi phục.
 * Thứ tự: xóa vết → xoay, lật, cắt → mịn da, chi tiết → sáng, màu → tông → tối góc, hạt.
 */

export const LOOK_KEYS = [
  "exposure", "contrast", "highlights", "shadows", "whites", "blacks",
  "temp", "tint", "vibrance", "saturation",
  "smooth", "clarity", "sharpen", "fade", "vignette", "grain",
] as const;
export type LookKey = (typeof LOOK_KEYS)[number];
/** vignette dương = tối góc, âm = sáng góc */
/** Các thanh chỉ có chiều tăng 0–100; còn lại −100…100 */
export const ONE_WAY: readonly LookKey[] = ["smooth", "sharpen", "fade", "grain"];

export type Look = Record<LookKey, number> & { preset: PresetId | null; /** Độ đậm của tông 0–100 */ strength: number };
/** turn = số lần xoay phải 90°; angle = độ nghiêng; x y w h = khung cắt, tính theo tỉ lệ 0–1 của ảnh sau khi xoay 90° và lật */
export type Geo = { turn: 0 | 1 | 2 | 3; flip: boolean; angle: number; x: number; y: number; w: number; h: number };
/** Xóa vết: tâm (tỉ lệ 0–1 theo ảnh chưa xoay), bán kính và độ dời tới chỗ lấy mẫu (tỉ lệ của cạnh dài) */
export type Spot = { x: number; y: number; r: number; dx: number; dy: number };
export type PhotoEdit = {
  look: Look;
  geo: Geo;
  spots: Spot[];
  /** Cho khách xem so sánh với bản chưa chỉnh (cùng khung cắt) */
  before: boolean;
  /** Ảnh không có bản gốc: đóng lại logo vì bản xem đã có logo sẵn và có thể bị cắt mất */
  logo: boolean;
};

export const MAX_ANGLE = 45;
export const MAX_SPOTS = 60;
export const MIN_CROP = 0.05;

export const PLAIN_LOOK: Look = { ...(Object.fromEntries(LOOK_KEYS.map((k) => [k, 0])) as Record<LookKey, number>), preset: null, strength: 100 };
export const PLAIN_GEO: Geo = { turn: 0, flip: false, angle: 0, x: 0, y: 0, w: 1, h: 1 };
export const PLAIN_EDIT: PhotoEdit = { look: PLAIN_LOOK, geo: PLAIN_GEO, spots: [], before: false, logo: false };

// ---------- Tông màu ----------

type Rgb = [number, number, number];
type Preset = {
  id: string;
  vi: string;
  en: string;
  /** Tương phản −1…1 */
  con?: number;
  /** Nâng vùng đen (ảnh "phai" kiểu phim) 0–1 */
  lift?: number;
  sat?: number;
  /** Nhân từng kênh */
  gain?: Rgb;
  /** Màu cộng vào vùng tối / vùng sáng */
  low?: Rgb;
  high?: Rgb;
  mono?: boolean;
};
export const PRESETS = [
  { id: "trong-veo", vi: "Trong veo", en: "Airy", con: -0.12, lift: 0.03, sat: 0.94, gain: [1.05, 1.055, 1.07], high: [0.012, 0.014, 0.018] },
  { id: "nang-am", vi: "Nắng ấm", en: "Warm sun", con: 0.08, sat: 1.06, gain: [1.045, 1.01, 0.94], high: [0.014, 0.006, -0.014] },
  { id: "han-quoc", vi: "Hàn Quốc", en: "Korean", con: -0.18, lift: 0.05, sat: 0.86, gain: [1.05, 1.04, 1.06], low: [0, 0.006, 0.016], high: [0.014, 0.006, 0.01] },
  { id: "phim-nhat", vi: "Phim Nhật", en: "Japanese film", con: -0.1, lift: 0.07, sat: 0.9, gain: [1.0, 1.035, 1.02], low: [-0.006, 0.014, 0.02], high: [0.02, 0.014, -0.012] },
  { id: "phim-co", vi: "Phim cổ", en: "Vintage film", con: 0.02, lift: 0.1, sat: 0.78, gain: [1.05, 1.0, 0.88], low: [0.016, 0.006, 0.012], high: [0.02, 0.01, -0.03] },
  { id: "kem-sua", vi: "Kem sữa", en: "Cream", con: -0.08, lift: 0.04, sat: 0.82, gain: [1.05, 1.02, 0.96], high: [0.018, 0.01, -0.008] },
  { id: "hong-phan", vi: "Hồng phấn", en: "Blush", con: -0.06, lift: 0.04, sat: 0.95, gain: [1.04, 0.995, 1.015], low: [0.012, 0, 0.008], high: [0.01, 0, 0.004] },
  { id: "xanh-reu", vi: "Xanh rêu", en: "Moss", con: 0.06, lift: 0.04, sat: 0.8, gain: [1.01, 1.0, 0.93], low: [-0.01, 0.012, 0.004], high: [0.016, 0.01, -0.014] },
  { id: "dien-anh", vi: "Điện ảnh", en: "Cinematic", con: 0.16, lift: 0.025, sat: 0.92, gain: [1.01, 1, 0.99], low: [-0.024, 0.006, 0.028], high: [0.034, 0.01, -0.03] },
  { id: "hoang-hon", vi: "Hoàng hôn", en: "Golden hour", con: 0.1, sat: 1.04, gain: [1.07, 0.995, 0.89], low: [0.014, 0, 0.016], high: [0.02, 0.004, -0.018] },
  { id: "do-tham", vi: "Đỏ thắm", en: "Deep red", con: 0.14, sat: 1.14, gain: [1.04, 0.99, 0.97], low: [0.008, -0.004, 0] },
  { id: "dem-tiec", vi: "Đêm tiệc", en: "Evening party", con: 0.1, sat: 0.96, gain: [0.97, 1, 1.07], low: [-0.01, 0, 0.022], high: [0.012, 0.006, 0] },
  { id: "den-trang", vi: "Đen trắng", en: "Black & white", con: 0.12, mono: true },
  { id: "den-trang-mem", vi: "Xám mềm", en: "Soft B&W", con: -0.08, lift: 0.06, mono: true, high: [0.012, 0.006, -0.006] },
] as const satisfies readonly Preset[];
export type PresetId = (typeof PRESETS)[number]["id"];

// ---------- Đọc công thức đã lưu / gửi lên ----------

const num = (v: unknown, lo: number, hi: number, or: number) => {
  const n = typeof v === "number" ? v : NaN;
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : or;
};
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

export function readLook(v: unknown): Look {
  const o = obj(v);
  const out = { ...PLAIN_LOOK };
  for (const k of LOOK_KEYS) out[k] = Math.round(num(o[k], ONE_WAY.includes(k) ? 0 : -100, 100, 0));
  out.preset = PRESETS.find((p) => p.id === o.preset)?.id ?? null;
  out.strength = Math.round(num(o.strength, 0, 100, 100));
  return out;
}

/** Luôn trả công thức hợp lệ: số ngoài khoảng bị kẹp, khung cắt không lộ góc trống (cần cỡ ảnh đã xoay 90° để kiểm tra, xem fitCrop) */
export function readEdit(v: unknown): PhotoEdit {
  const o = obj(v);
  const g = obj(o.geo);
  const w = num(g.w, MIN_CROP, 1, 1);
  const h = num(g.h, MIN_CROP, 1, 1);
  return {
    look: readLook(o.look),
    geo: {
      turn: ((((Math.round(num(g.turn, -8, 8, 0)) % 4) + 4) % 4) as Geo["turn"]),
      flip: g.flip === true,
      angle: num(g.angle, -MAX_ANGLE, MAX_ANGLE, 0),
      w,
      h,
      x: num(g.x, 0, 1 - w, 0),
      y: num(g.y, 0, 1 - h, 0),
    },
    spots: (Array.isArray(o.spots) ? o.spots : []).slice(0, MAX_SPOTS).map((s) => {
      const p = obj(s);
      return { x: num(p.x, 0, 1, 0.5), y: num(p.y, 0, 1, 0.5), r: num(p.r, 0.001, 0.1, 0.01), dx: num(p.dx, -0.5, 0.5, 0.03), dy: num(p.dy, -0.5, 0.5, 0) };
    }),
    before: o.before === true,
    logo: o.logo === true,
  };
}

export const lookIsPlain = (l: Look) => LOOK_KEYS.every((k) => !l[k]) && (!l.preset || !l.strength);
export const geoIsPlain = (g: Geo) => !g.turn && !g.flip && !g.angle && g.x <= 0 && g.y <= 0 && g.w >= 1 && g.h >= 1;
/** Không đổi gì so với ảnh chưa chỉnh (lưu công thức này = khôi phục) */
export const editIsPlain = (e: PhotoEdit) => lookIsPlain(e.look) && geoIsPlain(e.geo) && !e.spots.length;

/** Công thức riêng của Studio (CreatorProfile.editPresets) */
export type SavedLook = { id: string; name: string; look: Look };
export const MAX_SAVED_LOOKS = 30;
export function readSavedLooks(v: unknown): SavedLook[] {
  return (Array.isArray(v) ? v : []).slice(0, MAX_SAVED_LOOKS).flatMap((r) => {
    const o = obj(r);
    return typeof o.id === "string" && typeof o.name === "string" ? [{ id: o.id.slice(0, 40), name: o.name.slice(0, 40), look: readLook(o.look) }] : [];
  });
}

// ---------- Xoay và cắt ----------

/** Cỡ ảnh sau khi xoay 90° */
export const turned = (w: number, h: number, turn: number): [number, number] => (turn % 2 ? [h, w] : [w, h]);

/** Khung cắt (theo điểm ảnh của ảnh W×H đã xoay 90°) có nằm trọn trong ảnh nghiêng `angle` độ không */
export function cropInside(c: { x: number; y: number; w: number; h: number }, W: number, H: number, angle: number, slack = 0.5) {
  const a = (angle * Math.PI) / 180;
  const [cos, sin] = [Math.cos(a), Math.sin(a)];
  const cx = c.x + c.w / 2 - W / 2;
  const cy = c.y + c.h / 2 - H / 2;
  const ex = (Math.abs(c.w * cos) + Math.abs(c.h * sin)) / 2;
  const ey = (Math.abs(c.w * sin) + Math.abs(c.h * cos)) / 2;
  return Math.abs(cx * cos + cy * sin) + ex <= W / 2 + slack && Math.abs(-cx * sin + cy * cos) + ey <= H / 2 + slack;
}

/** Thu nhỏ rồi dời khung cắt vừa đủ để không lộ góc trống khi ảnh nghiêng; giữ tỉ lệ khung */
export function fitCrop<G extends Geo>(geo: G, W: number, H: number): G {
  const a = (geo.angle * Math.PI) / 180;
  const [cos, sin] = [Math.cos(a), Math.sin(a)];
  let w = geo.w * W;
  let h = geo.h * H;
  const ex0 = (Math.abs(w * cos) + Math.abs(h * sin)) / 2;
  const ey0 = (Math.abs(w * sin) + Math.abs(h * cos)) / 2;
  const s = Math.min(1, W / 2 / ex0, H / 2 / ey0);
  w *= s;
  h *= s;
  const cx = (geo.x + geo.w / 2 - 0.5) * W;
  const cy = (geo.y + geo.h / 2 - 0.5) * H;
  const mx = Math.max(0, W / 2 - ex0 * s);
  const my = Math.max(0, H / 2 - ey0 * s);
  const px = Math.min(mx, Math.max(-mx, cx * cos + cy * sin));
  const py = Math.min(my, Math.max(-my, -cx * sin + cy * cos));
  return { ...geo, x: (px * cos - py * sin + W / 2 - w / 2) / W, y: (px * sin + py * cos + H / 2 - h / 2) / H, w: w / W, h: h / H };
}

/** Khung cắt lớn nhất có tỉ lệ `ratio` (rộng / cao), giữ tâm đang chọn nếu được */
export function cropForRatio(geo: Geo, W: number, H: number, ratio: number): Geo {
  const w = Math.min(W, H * ratio) / W;
  const h = Math.min(H, W / ratio) / H;
  const cx = geo.x + geo.w / 2;
  const cy = geo.y + geo.h / 2;
  return fitCrop({ ...geo, w, h, x: Math.min(1 - w, Math.max(0, cx - w / 2)), y: Math.min(1 - h, Math.max(0, cy - h / 2)) }, W, H);
}

/** Xoay phải / trái 90° cả ảnh lẫn khung cắt đang có */
export function turnGeo(g: Geo, dir: 1 | -1): Geo {
  const turn = ((g.turn + dir + 4) % 4) as Geo["turn"];
  return dir === 1 ? { ...g, turn, x: 1 - g.y - g.h, y: g.x, w: g.h, h: g.w } : { ...g, turn, x: g.y, y: 1 - g.x - g.w, w: g.h, h: g.w };
}
/** Lật gương trái – phải: ảnh, độ nghiêng và khung cắt cùng lật */
export const flipGeo = (g: Geo): Geo => ({ ...g, flip: !g.flip, angle: g.angle ? -g.angle : 0, x: 1 - g.x - g.w });

// ---------- Điểm ảnh ----------

/** Ảnh thô: RGB (3, máy chủ) hoặc RGBA (4, canvas) */
export type Pixels = { data: Uint8Array | Uint8ClampedArray; w: number; h: number; ch: 3 | 4 };

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smoothstep = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const toLinear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const toSrgb = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

/** Bán kính làm mờ (sigma) cho mịn da, độ trong và độ nét; `unit` = cạnh dài của cả tấm ảnh ở cỡ đang xử lý */
export const blurSigma = (unit: number) => ({ smooth: Math.max(0.6, unit * 0.0035), clarity: Math.max(1, unit * 0.014), sharpen: Math.max(0.5, unit * 0.0007) });
export type Blurs = { smooth?: Uint8Array | Uint8ClampedArray; clarity?: Uint8Array | Uint8ClampedArray; sharpen?: Uint8Array | Uint8ClampedArray };
export const blursNeeded = (l: Look) => (["smooth", "clarity", "sharpen"] as const).filter((k) => l[k] !== 0);

/** Làm mờ gần đúng Gauss bằng 3 lượt trung bình trượt (trình duyệt dùng; máy chủ dùng bộ lọc của sharp) */
export function boxBlur(p: Pixels, sigma: number): Uint8ClampedArray {
  const { w, h, ch } = p;
  let src = Uint8ClampedArray.from(p.data);
  let dst = new Uint8ClampedArray(src.length);
  const r = Math.max(1, Math.round((Math.sqrt(4 * sigma * sigma + 1) - 1) / 2));
  const size = 2 * r + 1;
  const pass = (n: number, step: number, lines: number, lineStep: number) => {
    for (let l = 0; l < lines; l++) {
      for (let c = 0; c < 3; c++) {
        const at = l * lineStep + c;
        const last = at + (n - 1) * step;
        let sum = src[at] * (r + 1);
        for (let i = 1; i <= r; i++) sum += src[Math.min(last, at + i * step)];
        for (let i = 0; i < n; i++) {
          dst[at + i * step] = sum / size;
          sum += src[Math.min(last, at + (i + r + 1) * step)] - src[Math.max(at, at + (i - r) * step)];
        }
      }
    }
    [src, dst] = [dst, src];
  };
  for (let i = 0; i < 3; i++) {
    pass(w, ch, h, w * ch);
    pass(h, w * ch, w, ch);
  }
  return src;
}

/** Xóa vết nhỏ: chép vùng da / nền kề bên đè lên, hòa màu theo viền. Sửa thẳng vào `p` */
export function applySpots(p: Pixels, spots: Spot[]) {
  const { data, w, h, ch } = p;
  const unit = Math.max(w, h);
  const at = (x: number, y: number) => (Math.min(h - 1, Math.max(0, Math.round(y))) * w + Math.min(w - 1, Math.max(0, Math.round(x)))) * ch;
  for (const s of spots) {
    const cx = s.x * w;
    const cy = s.y * h;
    const r = Math.max(1, s.r * unit);
    const ox = s.dx * unit;
    const oy = s.dy * unit;
    // Chênh màu trung bình giữa hai viền: vùng chép sang không lệch sáng với xung quanh
    const diff = [0, 0, 0];
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * 2 * Math.PI;
      const i = at(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      const j = at(cx + ox + Math.cos(a) * r, cy + oy + Math.sin(a) * r);
      for (let c = 0; c < 3; c++) diff[c] += (data[i + c] - data[j + c]) / 24;
    }
    for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(h - 1, cy + r); y++) {
      for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(w - 1, cx + r); x++) {
        const d = Math.hypot(x - cx, y - cy) / r;
        if (d >= 1) continue;
        const m = 1 - smoothstep(0.65, 1, d);
        const i = (y * w + x) * ch;
        const j = at(x + ox, y + oy);
        for (let c = 0; c < 3; c++) data[i + c] = Math.min(255, Math.max(0, data[i + c] + (data[j + c] + diff[c] - data[i + c]) * m));
      }
    }
  }
}

/** Tìm chỗ lấy mẫu cho một vết: vùng lân cận có viền giống nhất và ít chi tiết nhất */
export function findPatch(p: Pixels, x: number, y: number, r: number): Spot {
  const { data, w, h, ch } = p;
  const unit = Math.max(w, h);
  const R = Math.max(1, r * unit);
  const px = (cx: number, cy: number) => (Math.round(cy) * w + Math.round(cx)) * ch;
  let best = { score: Infinity, dx: 2.2 * r, dy: 0 };
  for (const dist of [2.2, 3.2, 4.4]) {
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * 2 * Math.PI;
      const ox = Math.cos(a) * dist * R;
      const oy = Math.sin(a) * dist * R;
      const sx = x * w + ox;
      const sy = y * h + oy;
      if (sx - R < 0 || sy - R < 0 || sx + R > w - 1 || sy + R > h - 1) continue;
      let score = dist * 1.5;
      let n = 0;
      let mean = 0;
      let sq = 0;
      for (let j = 0; j < 16; j++) {
        const b = (j / 16) * 2 * Math.PI;
        const tx = x * w + Math.cos(b) * R;
        const ty = y * h + Math.sin(b) * R;
        const s = px(sx + Math.cos(b) * R * 0.98, sy + Math.sin(b) * R * 0.98);
        if (tx >= 0 && ty >= 0 && tx <= w - 1 && ty <= h - 1) {
          const t = px(tx, ty);
          score += (Math.abs(data[s] - data[t]) + Math.abs(data[s + 1] - data[t + 1]) + Math.abs(data[s + 2] - data[t + 2])) / 16;
        }
        const q = px(sx + Math.cos(b) * R * 0.5, sy + Math.sin(b) * R * 0.5);
        for (const i of [s, q]) {
          const l = data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11;
          mean += l;
          sq += l * l;
          n++;
        }
      }
      score += Math.sqrt(Math.max(0, sq / n - (mean / n) ** 2)) * 2;
      if (score < best.score) best = { score, dx: ox / unit, dy: oy / unit };
    }
  }
  return { x, y, r, dx: best.dx, dy: best.dy };
}

/** Hạt phim: một ô nhiễu cố định, lặp lại; cùng một ảnh luôn ra cùng hạt */
const GRAIN = 256;
let grainTile: Float32Array | null = null;
function grain() {
  if (grainTile) return grainTile;
  const t = new Float32Array(GRAIN * GRAIN);
  let s = 20270102;
  const rnd = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let i = 0; i < t.length; i++) t[i] = rnd() + rnd() + rnd() - 1.5;
  return (grainTile = t);
}

const LUT = 1024;
/** Đường cong sáng: độ sáng vào 0–1 → độ sáng ra, luôn tăng dần */
function toneCurve(l: Look) {
  const [con, hi, sh, wh, bl] = [l.contrast, l.highlights, l.shadows, l.whites, l.blacks].map((v) => v / 100);
  const out = new Float32Array(LUT + 1);
  let top = 0;
  for (let i = 0; i <= LUT; i++) {
    const x = i / LUT;
    const u = 1 - x;
    let y = x + con * 0.9 * x * u * (2 * x - 1) * 1.4;
    y += sh * (sh > 0 ? 1.5 : 0.95) * x * u * u * u;
    y += hi * (hi < 0 ? 1.5 : 0.95) * u * x * x * x;
    y += bl * 0.14 * u ** 4 + wh * 0.16 * x ** 4;
    top = Math.max(top, clamp01(y));
    out[i] = top;
  }
  return out;
}

/**
 * Chuẩn bị một lần rồi chạy từng dải hàng (máy chủ nhường lượt giữa các dải để không treo các yêu cầu khác).
 * `p` bị sửa tại chỗ; `blurs` là các bản làm mờ của chính `p` trước khi chỉnh. `unit` như blurSigma.
 */
export function lookRunner(look: Look, p: Pixels, unit: number, blurs: Blurs) {
  const { data, w, h, ch } = p;
  const v = (k: LookKey) => look[k] / 100;
  // Sáng + nhiệt màu tính trong không gian tuyến tính, vùng cháy uốn mềm
  const temp = v("temp");
  const tint = v("tint");
  const gains = [1 + 0.4 * temp + 0.06 * tint, 1 - 0.14 * tint, 1 - 0.4 * temp + 0.06 * tint];
  const norm = gains[0] * 0.2126 + gains[1] * 0.7152 + gains[2] * 0.0722;
  const ev = 2 ** (v("exposure") * 2);
  const luts = gains.map((g) => {
    const k = (ev * g) / norm;
    const t = new Float32Array(256);
    for (let i = 0; i < 256; i++) {
      const lin = toLinear(i / 255) * k;
      // Chỉ uốn khi kéo sáng lên: trên 0,8 nén dần về 1
      t[i] = toSrgb(k > 1 && lin > 0.8 ? 0.8 + 0.2 * (1 - Math.exp(-(lin - 0.8) / 0.2)) : Math.min(1, lin));
    }
    return t;
  });
  const curve = toneCurve(look);
  const flat = !look.contrast && !look.highlights && !look.shadows && !look.whites && !look.blacks;
  const sat = 1 + v("saturation");
  const vib = v("vibrance");
  const fade = v("fade");
  const smooth = blurs.smooth ? v("smooth") : 0;
  const clarity = blurs.clarity ? v("clarity") : 0;
  const sharpen = blurs.sharpen ? v("sharpen") : 0;
  const vig = v("vignette");
  const gr = v("grain");
  const noise = gr ? grain() : null;
  const grainStep = Math.max(1, unit / 1800);
  const ps: Preset | undefined = PRESETS.find((x) => x.id === look.preset);
  const mix = ps ? look.strength / 100 : 0;
  const pg = ps?.gain ?? [1, 1, 1];
  const pl = ps?.low ?? [0, 0, 0];
  const ph = ps?.high ?? [0, 0, 0];
  const pCon = (ps?.con ?? 0) * 1.26;
  const pLift = ps?.lift ?? 0;
  const pSat = ps?.mono ? 0 : (ps?.sat ?? 1);
  const c = [0, 0, 0];
  // Uint8Array cắt phần lẻ, Uint8ClampedArray tự làm tròn
  const half = data instanceof Uint8ClampedArray ? 0 : 0.5;

  return (y0: number, y1: number) => {
    for (let y = y0; y < Math.min(h, y1); y++) {
      const ny = (y + 0.5) / h - 0.5;
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * ch;
        let r = data[i];
        let g = data[i + 1];
        let b = data[i + 2];
        if (smooth) {
          // Chỉ vùng màu da, chừa cạnh rõ (mắt, tóc, viền áo) theo độ chênh với bản mờ
          const m = blurs.smooth!;
          const dr = m[i] - r;
          const dg = m[i + 1] - g;
          const db = m[i + 2] - b;
          const skin = skinness(r, g, b);
          if (skin > 0) {
            const edge = 1 - smoothstep(9, 30, Math.abs(dr * 0.3 + dg * 0.59 + db * 0.11));
            const k = smooth * 0.85 * skin * edge;
            r += dr * k;
            g += dg * k;
            b += db * k;
          }
        }
        if (sharpen || clarity) {
          const l = r * 0.299 + g * 0.587 + b * 0.114;
          let d = 0;
          if (sharpen) {
            const m = blurs.sharpen!;
            d += Math.max(-40, Math.min(40, (l - (m[i] * 0.299 + m[i + 1] * 0.587 + m[i + 2] * 0.114)) * sharpen * 1.6));
          }
          if (clarity) {
            const m = blurs.clarity!;
            const mid = 1 - Math.abs(l / 127.5 - 1) ** 2;
            d += (l - (m[i] * 0.299 + m[i + 1] * 0.587 + m[i + 2] * 0.114)) * clarity * 0.55 * mid;
          }
          r += d;
          g += d;
          b += d;
        }
        c[0] = at256(luts[0], r);
        c[1] = at256(luts[1], g);
        c[2] = at256(luts[2], b);
        if (!flat) {
          const l = clamp01(c[0] * 0.299 + c[1] * 0.587 + c[2] * 0.114);
          const t = curve[(l * LUT + 0.5) | 0];
          const k = Math.min(4, t / Math.max(l, 0.004));
          const add = t - l;
          for (let n = 0; n < 3; n++) c[n] = clamp01(0.55 * c[n] * k + 0.45 * (c[n] + add));
        }
        if (sat !== 1 || vib) {
          const l = c[0] * 0.299 + c[1] * 0.587 + c[2] * 0.114;
          const s = Math.max(c[0], c[1], c[2]) - Math.min(c[0], c[1], c[2]);
          // Rực màu: màu nhạt được tăng nhiều hơn màu vốn đã đậm
          const k = sat * (1 + vib * (vib > 0 ? (1 - s) * (1 - s) * 0.9 : 0.6));
          for (let n = 0; n < 3; n++) c[n] = clamp01(l + (c[n] - l) * k);
        }
        if (mix) {
          const l0 = c[0] * 0.299 + c[1] * 0.587 + c[2] * 0.114;
          for (let n = 0; n < 3; n++) {
            let q = clamp01((l0 + (c[n] - l0) * pSat) * (ps!.mono ? 1 : pg[n]));
            q += pCon * q * (1 - q) * (2 * q - 1);
            q = pLift + q * (1 - pLift * 1.3);
            q += pl[n] * (1 - l0) * 1.6 + ph[n] * l0 * 1.6;
            c[n] += (clamp01(q) - c[n]) * mix;
          }
        }
        if (fade) for (let n = 0; n < 3; n++) c[n] = c[n] * (1 - 0.24 * fade) + 0.13 * fade;
        if (vig) {
          const nx = (x + 0.5) / w - 0.5;
          const d = smoothstep(0.16, 0.56, nx * nx + ny * ny);
          for (let n = 0; n < 3; n++) c[n] = vig > 0 ? c[n] * (1 - 0.75 * vig * d) : c[n] - (1 - c[n]) * 0.75 * vig * d;
        }
        if (noise) {
          const l = c[0] * 0.299 + c[1] * 0.587 + c[2] * 0.114;
          const e = sampleGrain(noise, x / grainStep, y / grainStep) * gr * 0.13 * (0.35 + 2.6 * l * (1 - l));
          for (let n = 0; n < 3; n++) c[n] += e;
        }
        for (let n = 0; n < 3; n++) data[i + n] = clamp01(c[n]) * 255 + half;
      }
    }
  };
}

function at256(lut: Float32Array, v: number) {
  if (v <= 0) return lut[0];
  if (v >= 255) return lut[255];
  const i = v | 0;
  return lut[i] + (lut[i + 1] - lut[i]) * (v - i);
}

function sampleGrain(t: Float32Array, x: number, y: number) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = x - xi;
  const fy = y - yi;
  const M = GRAIN - 1;
  const a = t[((yi & M) * GRAIN) + (xi & M)];
  const b = t[((yi & M) * GRAIN) + ((xi + 1) & M)];
  const c = t[(((yi + 1) & M) * GRAIN) + (xi & M)];
  const d = t[(((yi + 1) & M) * GRAIN) + ((xi + 1) & M)];
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

/** 0–1: điểm ảnh giống màu da tới đâu (YCbCr, gồm da sáng lẫn da ngăm) */
function skinness(r: number, g: number, b: number) {
  const cb = 128 - 0.1687 * r - 0.3313 * g + 0.5 * b;
  const cr = 128 + 0.5 * r - 0.4187 * g - 0.0813 * b;
  const y = 0.299 * r + 0.587 * g + 0.114 * b;
  return smoothstep(129, 137, cr) * (1 - smoothstep(172, 182, cr)) * smoothstep(74, 86, cb) * (1 - smoothstep(124, 130, cb)) * smoothstep(35, 70, y);
}

/** Chạy cả tấm một lượt (trình duyệt, bài kiểm tra) */
export function applyLook(p: Pixels, look: Look, unit: number, blurs?: Blurs) {
  if (lookIsPlain(look)) return;
  const sigma = blurSigma(unit);
  const b = blurs ?? Object.fromEntries(blursNeeded(look).map((k) => [k, boxBlur(p, sigma[k])]));
  lookRunner(look, p, unit, b)(0, p.h);
}

// ---------- Tự cân sáng, màu ----------

export type AutoLook = Pick<Look, "exposure" | "contrast" | "highlights" | "shadows" | "whites" | "blacks" | "temp" | "vibrance">;

/** Đọc biểu đồ sáng của ảnh rồi đề nghị mức chỉnh vừa phải; ảnh đã đẹp thì gần như không đổi */
export function autoLook({ data, w, h, ch }: Pixels): AutoLook {
  const hist = new Float64Array(256);
  const step = Math.max(1, Math.floor(Math.sqrt((w * h) / 120_000)));
  let n = 0;
  let [gr, gb, gn] = [0, 0, 0];
  for (let y = 0; y < h; y += step) {
    for (let x = 0; x < w; x += step) {
      const i = (y * w + x) * ch;
      const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
      const l = r * 0.299 + g * 0.587 + b * 0.114;
      hist[l | 0]++;
      n++;
      // Vùng gần như không màu (váy trắng, tường, áo vest) cho biết ảnh ám vàng hay ám xanh
      if (l > 60 && l < 245 && Math.max(r, g, b) - Math.min(r, g, b) < 46) {
        gr += toLinear(r / 255);
        gb += toLinear(b / 255);
        gn++;
      }
    }
  }
  const pct = (q: number) => {
    let s = 0;
    for (let i = 0; i < 256; i++) if ((s += hist[i]) >= q * n) return i / 255;
    return 1;
  };
  const [lo, p10, mid, hi] = [pct(0.005), pct(0.1), pct(0.5), pct(0.99)];
  // Ảnh tối chủ ý (tiệc đêm) vẫn giữ không khí: chỉ kéo một nửa quãng đường về mức giữa
  const off = Math.log2(toLinear(0.47) / Math.max(0.004, toLinear(mid)));
  // Ảnh nền trắng, váy trắng vốn sáng: kéo xuống rất nhẹ. Nền đã gần trắng: kéo lên ít cho khỏi cháy, phần tối để shadows lo
  const stops = off > 0 ? Math.min(0.9, off * 0.42 * (1 - 0.75 * smoothstep(0.75, 0.97, hi))) : Math.max(-0.4, off * 0.15);
  const top = toSrgb(Math.min(1, toLinear(hi) * 2 ** stops));
  const round = (v: number, a: number, b: number) => Math.round(Math.min(b, Math.max(a, v)));
  const cast = gn > n * 0.04 ? (gr - gb) / Math.max(1e-6, gr + gb) : 0;
  return {
    exposure: round(stops * 50, -35, 45),
    contrast: round((0.78 - (hi - lo)) * 50, 0, 18),
    highlights: round((0.9 - top) * 260, -35, 0),
    shadows: round((0.2 - p10) * 130, 0, 28),
    whites: round((0.96 - top) * 110, 0, 30),
    blacks: round((0.02 - lo) * 260, -30, 0),
    temp: round((-cast / 0.4) * 100 * 0.45, -22, 22),
    vibrance: 10,
  };
}
