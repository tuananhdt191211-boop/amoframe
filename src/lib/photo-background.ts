/**
 * Tách nền / xoá phông cho trình sửa ảnh (PhotoEditor): phần tính toán thuần trên mảng số, không đụng DOM,
 * nên chạy được cả trong trình duyệt lẫn trong test.
 *
 * Mặt nạ (alpha) là Float32Array w*h, 1 = giữ (người / vật chính), 0 = nền.
 * - Mô hình tách người (photo-segment.ts) cho mặt nạ thô, độ phân giải thấp.
 * - `guidedFilter` kéo viền mặt nạ bám theo viền thật trong ảnh (tóc, vai, váy), kiểu "Refine Edge".
 * - `shapeAlpha` đổi độ mịn viền và thu / nới viền; `paintBrush` là cọ sửa tay (giữ lại / xoá bớt).
 * - `blurBackground` làm mờ nền mà không lem màu người ra xung quanh (chỉ lấy điểm nền để làm mờ).
 */

export type BgMode = "keep" | "blur" | "remove" | "color";

export type BgEdits = {
  mode: BgMode;
  /** 1..100: độ mờ phông */
  blur: number;
  /** Màu nền khi mode = "color", dạng #rrggbb */
  color: string;
  /** 0..100: độ mịn viền */
  feather: number;
  /** -50..50: âm = thu viền vào, dương = nới viền ra */
  shift: number;
};

export const BG_DEFAULT: BgEdits = { mode: "keep", blur: 45, color: "#ffffff", feather: 30, shift: 0 };

/** Bán kính mờ (điểm ảnh) cho cạnh dài `side` */
export function blurRadius(amount: number, side: number) {
  return Math.max(1, Math.round((Math.min(100, Math.max(1, amount)) / 100) * 0.035 * side));
}

/** "#rrggbb" -> [r, g, b]; sai định dạng thì trả màu trắng */
export function hexColor(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return [255, 255, 255];
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Làm mờ hộp một chiều theo hàng (dx = 1) hoặc cột, chia theo số điểm thật ở mép ảnh */
function boxPass(src: Float32Array, out: Float32Array, w: number, h: number, r: number, horizontal: boolean) {
  const len = horizontal ? w : h;
  const lines = horizontal ? h : w;
  const step = horizontal ? 1 : w;
  for (let line = 0; line < lines; line++) {
    const start = horizontal ? line * w : line;
    let sum = 0;
    let count = 0;
    // Cửa sổ ban đầu [0, r]
    for (let i = 0; i <= Math.min(r, len - 1); i++) {
      sum += src[start + i * step];
      count++;
    }
    for (let i = 0; i < len; i++) {
      out[start + i * step] = sum / count;
      const add = i + r + 1;
      const drop = i - r;
      if (add < len) {
        sum += src[start + add * step];
        count++;
      }
      if (drop >= 0) {
        sum -= src[start + drop * step];
        count--;
      }
    }
  }
}

/** Làm mờ hộp 2 chiều bán kính r (cửa sổ (2r+1)²), mép ảnh chia theo số điểm thật */
export function boxBlur(src: Float32Array, w: number, h: number, r: number): Float32Array {
  const tmp = new Float32Array(w * h);
  const out = new Float32Array(w * h);
  if (r < 1) {
    out.set(src);
    return out;
  }
  boxPass(src, tmp, w, h, r, true);
  boxPass(tmp, out, w, h, r, false);
  return out;
}

/** Đổi cỡ một kênh (song tuyến), dùng cho mặt nạ */
export function resizeFloat(src: Float32Array, sw: number, sh: number, dw: number, dh: number): Float32Array {
  if (sw === dw && sh === dh) return new Float32Array(src);
  const out = new Float32Array(dw * dh);
  const sx = sw / dw;
  const sy = sh / dh;
  for (let y = 0; y < dh; y++) {
    const fy = Math.min(sh - 1, Math.max(0, (y + 0.5) * sy - 0.5));
    const y0 = Math.floor(fy);
    const y1 = Math.min(sh - 1, y0 + 1);
    const ty = fy - y0;
    for (let x = 0; x < dw; x++) {
      const fx = Math.min(sw - 1, Math.max(0, (x + 0.5) * sx - 0.5));
      const x0 = Math.floor(fx);
      const x1 = Math.min(sw - 1, x0 + 1);
      const tx = fx - x0;
      const a = src[y0 * sw + x0] * (1 - tx) + src[y0 * sw + x1] * tx;
      const b = src[y1 * sw + x0] * (1 - tx) + src[y1 * sw + x1] * tx;
      out[y * dw + x] = a * (1 - ty) + b * ty;
    }
  }
  return out;
}

/** Đổi cỡ ảnh RGBA (song tuyến) */
export function resizeRGBA(src: Uint8ClampedArray, sw: number, sh: number, dw: number, dh: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(dw * dh * 4);
  const ch = new Float32Array(sw * sh);
  for (let c = 0; c < 4; c++) {
    for (let i = 0; i < sw * sh; i++) ch[i] = src[i * 4 + c];
    const r = resizeFloat(ch, sw, sh, dw, dh);
    for (let i = 0; i < dw * dh; i++) out[i * 4 + c] = r[i];
  }
  return out;
}

/** Độ sáng 0..1 của ảnh RGBA, làm ảnh dẫn cho guidedFilter */
export function luminance(px: Uint8ClampedArray, w: number, h: number): Float32Array {
  const out = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) out[i] = (0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2]) / 255;
  return out;
}

/**
 * Bộ lọc dẫn hướng (He et al.): làm mịn `p` nhưng giữ các cạnh có trong ảnh dẫn `guide`.
 * Mặt nạ thô từ mô hình 256×256 nhờ nó mà bám được theo viền tóc, vai, váy ở cỡ ảnh thật.
 */
export function guidedFilter(guide: Float32Array, p: Float32Array, w: number, h: number, r: number, eps: number): Float32Array {
  const n = w * h;
  const ip = new Float32Array(n);
  const ii = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    ip[i] = guide[i] * p[i];
    ii[i] = guide[i] * guide[i];
  }
  const meanI = boxBlur(guide, w, h, r);
  const meanP = boxBlur(p, w, h, r);
  const corrIP = boxBlur(ip, w, h, r);
  const corrII = boxBlur(ii, w, h, r);
  const a = new Float32Array(n);
  const b = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const varI = corrII[i] - meanI[i] * meanI[i];
    const cov = corrIP[i] - meanI[i] * meanP[i];
    a[i] = cov / (varI + eps);
    b[i] = meanP[i] - a[i] * meanI[i];
  }
  const meanA = boxBlur(a, w, h, r);
  const meanB = boxBlur(b, w, h, r);
  const q = new Float32Array(n);
  for (let i = 0; i < n; i++) q[i] = Math.min(1, Math.max(0, meanA[i] * guide[i] + meanB[i]));
  return q;
}

/**
 * Mặt nạ mềm (0..1) -> mặt nạ đã chỉnh viền: `feather` 0..100 (0 = viền sắc), `shift` -50..50 (dương = nới ra).
 */
export function shapeAlpha(soft: Float32Array, feather: number, shift: number): Float32Array {
  const center = Math.min(0.92, Math.max(0.08, 0.5 - (shift / 50) * 0.4));
  const half = 0.015 + (Math.min(100, Math.max(0, feather)) / 100) * 0.3;
  const lo = center - half;
  const hi = center + half;
  const out = new Float32Array(soft.length);
  for (let i = 0; i < soft.length; i++) {
    const t = Math.min(1, Math.max(0, (soft[i] - lo) / (hi - lo)));
    out[i] = t * t * (3 - 2 * t);
  }
  return out;
}

/** Một nét cọ tròn mềm vào lớp sửa tay `brush` (-1..1): value 1 = giữ lại, -1 = xoá bớt */
export function paintBrush(brush: Float32Array, w: number, h: number, cx: number, cy: number, radius: number, value: 1 | -1) {
  const r = Math.max(1, radius);
  const x0 = Math.max(0, Math.floor(cx - r));
  const x1 = Math.min(w - 1, Math.ceil(cx + r));
  const y0 = Math.max(0, Math.floor(cy - r));
  const y1 = Math.min(h - 1, Math.ceil(cy + r));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy) / r;
      if (d >= 1) continue;
      // Lõi 60% đặc, viền ngoài nhạt dần
      const strength = d < 0.6 ? 1 : 1 - (d - 0.6) / 0.4;
      const i = y * w + x;
      const next = brush[i] + value * strength * 2;
      brush[i] = value > 0 ? Math.min(1, Math.max(brush[i], next)) : Math.max(-1, Math.min(brush[i], next));
    }
  }
}

/** Nét cọ kéo từ (ax, ay) tới (bx, by): chấm cọ dày đủ để không đứt quãng */
export function paintStroke(brush: Float32Array, w: number, h: number, ax: number, ay: number, bx: number, by: number, radius: number, value: 1 | -1) {
  const dist = Math.hypot(bx - ax, by - ay);
  const steps = Math.max(1, Math.ceil(dist / Math.max(1, radius * 0.35)));
  for (let s = 1; s <= steps; s++) {
    const t = s / steps;
    paintBrush(brush, w, h, ax + (bx - ax) * t, ay + (by - ay) * t, radius, value);
  }
}

/** Mặt nạ cuối = mặt nạ đã chỉnh viền + lớp sửa tay */
export function combineAlpha(shaped: Float32Array, brush: Float32Array | null): Float32Array {
  const out = new Float32Array(shaped.length);
  for (let i = 0; i < shaped.length; i++) out[i] = Math.min(1, Math.max(0, shaped[i] + (brush ? brush[i] : 0)));
  return out;
}

/** Tỉ lệ diện tích được giữ (để biết mô hình có thấy người / vật chính không) */
export function coverage(alpha: Float32Array) {
  let s = 0;
  for (let i = 0; i < alpha.length; i++) s += alpha[i];
  return alpha.length ? s / alpha.length : 0;
}

/**
 * Nền đã làm mờ: chỉ trộn các điểm nền (trọng số 1 - alpha), nên màu áo, tóc không lem ra thành quầng.
 * Ba lượt làm mờ hộp ≈ mờ Gauss. Điểm nằm sâu trong người (không có điểm nền nào gần) giữ màu gốc.
 */
export function blurBackground(px: Uint8ClampedArray, alpha: Float32Array, w: number, h: number, radius: number): Uint8ClampedArray {
  const n = w * h;
  const wt = new Float32Array(n);
  const rc = new Float32Array(n);
  const gc = new Float32Array(n);
  const bc = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const k = 1 - alpha[i];
    wt[i] = k;
    rc[i] = px[i * 4] * k;
    gc[i] = px[i * 4 + 1] * k;
    bc[i] = px[i * 4 + 2] * k;
  }
  const pass = Math.max(1, Math.round(radius / 2));
  let W: Float32Array = wt;
  let R: Float32Array = rc;
  let G: Float32Array = gc;
  let B: Float32Array = bc;
  for (let p = 0; p < 3; p++) {
    W = boxBlur(W, w, h, pass);
    R = boxBlur(R, w, h, pass);
    G = boxBlur(G, w, h, pass);
    B = boxBlur(B, w, h, pass);
  }
  const out = new Uint8ClampedArray(n * 4);
  for (let i = 0; i < n; i++) {
    const k = W[i];
    if (k > 1e-3) {
      out[i * 4] = R[i] / k;
      out[i * 4 + 1] = G[i] / k;
      out[i * 4 + 2] = B[i] / k;
    } else {
      out[i * 4] = px[i * 4];
      out[i * 4 + 1] = px[i * 4 + 1];
      out[i * 4 + 2] = px[i * 4 + 2];
    }
    out[i * 4 + 3] = 255;
  }
  return out;
}

/**
 * Nền mờ ở cỡ `outW`×`outH`: làm mờ trên bản thu nhỏ (cạnh dài ≤ 500 điểm, mờ nhiều thì không thấy khác) rồi phóng lên,
 * nên kéo thanh trượt vẫn mượt và khi lưu ảnh lớn không tốn bộ nhớ.
 */
export function blurredBackdrop(px: Uint8ClampedArray, alpha: Float32Array, w: number, h: number, amount: number, outW: number, outH: number) {
  const f = Math.min(1, 500 / Math.max(w, h));
  const dw = Math.max(1, Math.round(w * f));
  const dh = Math.max(1, Math.round(h * f));
  const smallPx = f === 1 ? px : resizeRGBA(px, w, h, dw, dh);
  const smallA = f === 1 ? alpha : resizeFloat(alpha, w, h, dw, dh);
  const blurred = blurBackground(smallPx, smallA, dw, dh, blurRadius(amount, Math.max(dw, dh)));
  return dw === outW && dh === outH ? blurred : resizeRGBA(blurred, dw, dh, outW, outH);
}

/**
 * Ghép người với nền mới, tại chỗ trên `px` (RGBA):
 * - "remove": nền trong suốt (ghi vào kênh alpha)
 * - "color": nền một màu
 * - "blur": nền là `bg` (ảnh nền đã làm mờ, cùng cỡ)
 */
export function composite(
  px: Uint8ClampedArray,
  alpha: Float32Array,
  mode: BgMode,
  opts: { bg?: Uint8ClampedArray | null; color?: [number, number, number] } = {},
) {
  const n = alpha.length;
  if (mode === "keep") return;
  if (mode === "remove") {
    for (let i = 0; i < n; i++) px[i * 4 + 3] = Math.round(px[i * 4 + 3] * alpha[i]);
    return;
  }
  const bg = mode === "blur" ? opts.bg : null;
  const [cr, cg, cb] = opts.color ?? [255, 255, 255];
  for (let i = 0; i < n; i++) {
    const a = alpha[i];
    if (a >= 1) continue;
    const j = i * 4;
    const br = bg ? bg[j] : cr;
    const bgc = bg ? bg[j + 1] : cg;
    const bb = bg ? bg[j + 2] : cb;
    px[j] = px[j] * a + br * (1 - a);
    px[j + 1] = px[j + 1] * a + bgc * (1 - a);
    px[j + 2] = px[j + 2] * a + bb * (1 - a);
    px[j + 3] = 255;
  }
}
