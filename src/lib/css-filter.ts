/**
 * Chuỗi CSS filter → ma trận màu, để vẽ ra canvas giống hệt trên trang (Safari cũ không có ctx.filter).
 * Công thức từng hàm theo đặc tả Filter Effects; chỉ nhận các hàm PHOTO_FILTERS dùng.
 */
type M = number[]; // 3 hàng × 4 cột: r g b + cộng thêm (0–1)

function one(name: string, v: number): M {
  if (name === "brightness") return [v, 0, 0, 0, 0, v, 0, 0, 0, 0, v, 0];
  if (name === "contrast") {
    const b = (1 - v) / 2;
    return [v, 0, 0, b, 0, v, 0, b, 0, 0, v, b];
  }
  if (name === "saturate" || name === "grayscale") {
    const s = name === "saturate" ? v : 1 - Math.min(1, v);
    const [r, g, b] = name === "saturate" ? [0.213, 0.715, 0.072] : [0.2126, 0.7152, 0.0722];
    return [r + (1 - r) * s, g - g * s, b - b * s, 0, r - r * s, g + (1 - g) * s, b - b * s, 0, r - r * s, g - g * s, b + (1 - b) * s, 0];
  }
  if (name === "sepia") {
    const k = 1 - Math.min(1, v);
    return [0.393 + 0.607 * k, 0.769 - 0.769 * k, 0.189 - 0.189 * k, 0, 0.349 - 0.349 * k, 0.686 + 0.314 * k, 0.168 - 0.168 * k, 0, 0.272 - 0.272 * k, 0.534 - 0.534 * k, 0.131 + 0.869 * k, 0];
  }
  if (name === "hue-rotate") {
    const c = Math.cos((v * Math.PI) / 180);
    const s = Math.sin((v * Math.PI) / 180);
    return [
      0.213 + c * 0.787 - s * 0.213, 0.715 - c * 0.715 - s * 0.715, 0.072 - c * 0.072 + s * 0.928, 0,
      0.213 - c * 0.213 + s * 0.143, 0.715 + c * 0.285 + s * 0.14, 0.072 - c * 0.072 - s * 0.283, 0,
      0.213 - c * 0.213 - s * 0.787, 0.715 - c * 0.715 + s * 0.715, 0.072 + c * 0.928 + s * 0.072, 0,
    ];
  }
  throw new Error(`filter ${name}`);
}

/** Các bước theo thứ tự; không gộp thành một ma trận vì CSS cắt màu về 0–255 sau mỗi bước */
export const filterSteps = (css: string): M[] => [...css.matchAll(/([a-z-]+)\((-?[\d.]+)(?:deg)?\)/g)].map((m) => one(m[1], Number(m[2])));

/** Áp filter lên điểm ảnh RGBA tại chỗ */
export function applyFilter(px: Uint8ClampedArray, steps: M[]) {
  for (let i = 0; i < px.length; i += 4) {
    let r = px[i];
    let g = px[i + 1];
    let b = px[i + 2];
    for (const m of steps) {
      const r2 = m[0] * r + m[1] * g + m[2] * b + m[3] * 255;
      const g2 = m[4] * r + m[5] * g + m[6] * b + m[7] * 255;
      const b2 = m[8] * r + m[9] * g + m[10] * b + m[11] * 255;
      r = r2 < 0 ? 0 : r2 > 255 ? 255 : r2;
      g = g2 < 0 ? 0 : g2 > 255 ? 255 : g2;
      b = b2 < 0 ? 0 : b2 > 255 ? 255 : b2;
    }
    px[i] = r;
    px[i + 1] = g;
    px[i + 2] = b;
  }
}
