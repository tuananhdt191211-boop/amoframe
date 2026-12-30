/**
 * Link lịch hẹn gửi khách (/appointment/{token}): khách xem giờ, địa điểm, việc cần chuẩn bị,
 * bấm "Tôi sẽ có mặt" hoặc xin dời lịch. Thuần để dùng chung cho server, form và test.
 */

export const APPOINTMENT_TOKEN_RE = /^[A-Za-z0-9_-]{20,40}$/;
export const appointmentPath = (token: string) => `/appointment/${token}`;

export const APPOINTMENT_LIMITS = {
  /** Danh sách chuẩn bị: số dòng, ký tự mỗi dòng, cả khối */
  checklistLines: 15,
  checklistLine: 160,
  checklist: 2000,
  rescheduleNote: 300,
  email: 120,
} as const;

/** Gợi ý sẵn khi Studio chưa soạn danh sách chuẩn bị */
export const DEFAULT_CHECKLIST = [
  "Đến sớm 15 phút để trang điểm, làm tóc",
  "Mang theo trang phục, phụ kiện đã thống nhất",
  "Ngủ đủ giấc, uống đủ nước hôm trước",
  "Sạc đầy điện thoại để liên lạc với ê-kíp",
].join("\n");

/** Khối chữ thợ nhập → các dòng (bỏ dòng trống, dấu gạch đầu dòng, giới hạn số dòng / độ dài) */
export function checklistLines(text: string | null | undefined): string[] {
  return String(text ?? "")
    .split(/\r?\n/)
    .map((l) => l.replace(/^\s*(?:[-*•+]|\d+[.)])\s*/, "").trim())
    .filter(Boolean)
    .slice(0, APPOINTMENT_LIMITS.checklistLines)
    .map((l) => l.slice(0, APPOINTMENT_LIMITS.checklistLine));
}

export const isEmail = (v: string) => /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/.test(v) && v.length <= APPOINTMENT_LIMITS.email;

/** Google Maps cho một địa điểm gõ tay (không cần toạ độ) */
export const mapsUrl = (location: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(location)}`;

/** Lịch hẹn khách còn tương tác được không: chưa hủy, chưa xong, chưa qua giờ kết thúc */
export const appointmentOpen = (b: { status: string; endAt: Date }, now = Date.now()) => (b.status === "CONFIRMED" || b.status === "REQUEST") && b.endAt.getTime() > now;
