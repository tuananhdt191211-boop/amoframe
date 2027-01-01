import { createHash } from "node:crypto";

/** Khung cắt (điểm ảnh gốc) để lấp đầy W×H quanh điểm giữ lại, phóng `zoom` lần: cùng cách cắt với ảnh bìa trên thiệp */
export function cropRect(w: number, h: number, W: number, H: number, focalX = 50, focalY = 50, zoom = 1) {
  const k = Math.max(W / w, H / h) * Math.max(1, zoom);
  const width = Math.min(w, Math.round(W / k));
  const height = Math.min(h, Math.round(H / k));
  return { left: Math.round(((w - width) * focalX) / 100), top: Math.round(((h - height) * focalY) / 100), width, height };
}

/** Tên dài (đủ họ tên) tách làm hai dòng ở khoảng trắng gần giữa để chữ vẫn to */
export function nameLines(name: string, max = 14) {
  const s = name.normalize("NFC").trim().replace(/\s+/g, " ");
  const spaces = [...s.matchAll(/ /g)].map((m) => m.index);
  if (s.length <= max || !spaces.length) return [s];
  const at = spaces.reduce((a, b) => (Math.abs(b - s.length / 2) < Math.abs(a - s.length / 2) ? b : a));
  return [s.slice(0, at), s.slice(at + 1)];
}

/**
 * Mã phiên bản gắn vào địa chỉ ảnh xem trước. Zalo, Facebook nhớ ảnh theo địa chỉ: cặp đôi đổi tên, ngày, mẫu hay ảnh bìa
 * thì mã đổi theo nên lần gửi link sau lấy ảnh mới.
 */
export const shareVersion = (...parts: unknown[]) => createHash("sha1").update(JSON.stringify(parts)).digest("hex").slice(0, 10);
