/** Phân loại màu của mẫu thiệp, dùng cho bộ lọc "Màu chủ đạo" (TemplatePicker) và chọn ảnh minh họa (sample-photo.ts) */

function rgbOf(color: string): [number, number, number] | null {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color.trim());
  if (!m) return null;
  const hex = m[1].length === 3 ? [...m[1]].map((c) => c + c).join("") : m[1];
  return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];
}

/** Độ sáng tương đối (0–1) của màu hex; màu khác (oklch, var()…) coi là sáng */
export function lightness(color: string) {
  const rgb = rgbOf(color);
  if (!rgb) return 1;
  const [r, g, b] = rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export type ColorFamily = "rose" | "warm" | "green" | "blue" | "neutral";

export const COLOR_FAMILIES: { key: ColorFamily; vi: string; en: string; swatch: string }[] = [
  { key: "rose", vi: "Hồng – đỏ", en: "Pink – red", swatch: "#e11d48" },
  { key: "warm", vi: "Vàng – be", en: "Gold – beige", swatch: "#d4a24c" },
  { key: "green", vi: "Xanh lá", en: "Green", swatch: "#4d7c5a" },
  { key: "blue", vi: "Xanh – tím", en: "Blue – purple", swatch: "#5b6fb5" },
  { key: "neutral", vi: "Trắng – đen", en: "Black & white", swatch: "#78716c" },
];

/** Nhóm màu theo màu nhấn (accent) của mẫu: sắc độ HSL, màu nhạt / xám thì vào "Trắng – đen" */
export function colorFamily(accent: string): ColorFamily {
  const rgb = rgbOf(accent);
  if (!rgb) return "neutral";
  const [r, g, b] = rgb;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  const l = (max + min) / 2;
  const sat = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  if (sat < 0.18 || l < 0.08 || l > 0.94) return "neutral";
  let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  if (h < 18 || h >= 300) return "rose";
  if (h < 70) return "warm";
  if (h < 170) return "green";
  return "blue";
}
