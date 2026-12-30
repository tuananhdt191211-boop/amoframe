/**
 * Hạn bàn giao album Studio (StudioAlbum.expiresAt). Thuần để dùng chung cho server, form và test.
 * Hạn là một ngày theo giờ VN: album mở hết ngày đó, khóa từ 00:00 ngày hôm sau (expiresAt = 00:00 ngày sau).
 * Hết hạn: khách không xem / tải được nữa (albumAccess), ảnh vẫn giữ nguyên, thợ gia hạn là mở lại.
 */

const DAY = 86_400_000;
const VN = 7 * 3600_000;

/** Nút đặt hạn nhanh (số ngày tính từ hôm nay) */
export const EXPIRY_PRESETS = [30, 60, 90, 180, 365] as const;
/** Đặt hạn xa nhất (ngày) */
export const EXPIRY_MAX_DAYS = 3 * 365;
/** Khách thấy dòng nhắc tải ảnh trên album khi còn từng này ngày */
export const EXPIRY_BANNER_DAYS = 14;

const isDay = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));

/** "YYYY-MM-DD" (giờ VN) → thời điểm khóa: 00:00 ngày hôm sau, giờ VN */
export function expiryFromDay(day: string): Date | null {
  if (!isDay(day)) return null;
  return new Date(Date.parse(`${day}T00:00:00Z`) - VN + DAY);
}

/** Thời điểm khóa → ngày cuối còn mở ("YYYY-MM-DD", giờ VN) cho ô chọn ngày */
export function lastOpenDay(expiresAt: Date): string {
  return new Date(expiresAt.getTime() + VN - DAY).toISOString().slice(0, 10);
}

/** Hôm nay + n ngày ("YYYY-MM-DD", giờ VN) */
export function dayFromNow(n: number, now = Date.now()): string {
  return new Date(now + VN + n * DAY).toISOString().slice(0, 10);
}

export const isAlbumExpired = (expiresAt: Date | null | undefined, now = Date.now()) => !!expiresAt && expiresAt.getTime() <= now;

/** Số ngày còn mở (tính cả hôm nay; 1 = hôm nay là ngày cuối), 0 khi đã khóa, null khi không có hạn */
export function daysLeft(expiresAt: Date | null | undefined, now = Date.now()): number | null {
  if (!expiresAt) return null;
  const ms = expiresAt.getTime() - now;
  return ms <= 0 ? 0 : Math.ceil(ms / DAY);
}

/**
 * Ô "Hạn bàn giao" trên form: "" = bỏ hạn; ngày phải từ hôm nay tới EXPIRY_MAX_DAYS.
 * Trả về { ok, value } (value null = không hạn) hoặc lỗi.
 */
export function parseExpiry(raw: string, now = Date.now()): { ok: true; value: Date | null } | { ok: false; error: string; en: string } {
  const v = raw.trim();
  if (!v) return { ok: true, value: null };
  const at = expiryFromDay(v);
  if (!at) return { ok: false, error: "Ngày hết hạn không hợp lệ", en: "Invalid expiry date" };
  if (at.getTime() <= now) return { ok: false, error: "Ngày hết hạn phải từ hôm nay trở đi", en: "The expiry date must be today or later" };
  if (at.getTime() - now > (EXPIRY_MAX_DAYS + 1) * DAY) return { ok: false, error: "Hạn tối đa 3 năm", en: "At most 3 years ahead" };
  return { ok: true, value: at };
}

/**
 * Mốc nhắc khi cron 20:00 chạy (khoảng rộng hơn một chút để cron lệch giờ vẫn bắt được):
 * client7 / client1 = email cho khách còn 7 / 1 ngày, owner3 = báo thợ còn 3 ngày, locked = vừa khóa (trong 2 ngày).
 */
export function expiryStages(expiresAt: Date, now = Date.now()): ("client7" | "client1" | "owner3" | "locked")[] {
  const days = (expiresAt.getTime() - now) / DAY;
  const out: ("client7" | "client1" | "owner3" | "locked")[] = [];
  if (days > 6 && days <= 7.2) out.push("client7");
  if (days > 2 && days <= 3.2) out.push("owner3");
  if (days > 0 && days <= 1.2) out.push("client1");
  if (days > -2 && days <= 0) out.push("locked");
  return out;
}
