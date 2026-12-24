/**
 * Cỡ chữ tên cặp đôi: to nhất là `max`, tên dài thì nhỏ lại vừa đủ để tên dài nhất nằm gọn trên một dòng rộng `room`.
 * `wide` = bề ngang trung bình một chữ cái so với cỡ chữ (Cormorant khoảng 0,5; Prata, Noto Serif Display khoảng 0,6).
 */
export function nameFit(names: readonly string[], max: string, room: string, wide = 0.62) {
  const len = Math.max(...names.map((s) => [...s.normalize("NFC").trim()].length), 6);
  // Tên dài phần lớn là chữ thường hẹp, bề ngang trung bình nhỏ hơn
  const em = len > 14 ? Math.min(wide, 0.55) : wide;
  return `min(${max}, calc((${room}) / ${(len * em).toFixed(2)}))`;
}
