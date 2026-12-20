import { eventsFor } from "./events";
import { nameKey } from "./guests";

/**
 * Một khách chỉ có một câu trả lời: gửi lại (đổi ý, bấm hai lần) thì sửa câu cũ thay vì thêm dòng mới.
 * Nhận ra "cùng một khách" theo thứ tự: mã khách (link riêng) → số điện thoại → tên (không phân biệt dấu, hoa thường).
 * Dữ liệu cũ đã lỡ trùng vẫn được gộp khi đọc (`latestRsvps`), nên tổng số khách luôn đúng.
 */

/** Số điện thoại chỉ còn chữ số, +84 / 84 đổi về 0 */
export const phoneKey = (p?: string | null) => (p ?? "").replace(/\D/g, "").replace(/^84(?=\d{9}$)/, "0");

export function rsvpKey(r: { guestId: string | null; phone: string | null; name: string }) {
  if (r.guestId) return `g:${r.guestId}`;
  const p = phoneKey(r.phone);
  if (p.length >= 8) return `p:${p}`;
  return `n:${nameKey(r.name)}`;
}

/** Giữ câu trả lời mới nhất của mỗi khách (`rows` có thể theo thứ tự bất kỳ); `times` = số lần đã gửi */
export function latestRsvps<T extends { guestId: string | null; phone: string | null; name: string; createdAt: Date }>(rows: readonly T[]): (T & { times: number })[] {
  const by = new Map<string, T & { times: number }>();
  for (const r of rows) {
    const k = rsvpKey(r);
    const cur = by.get(k);
    if (!cur) by.set(k, { ...r, times: 1 });
    else if (r.createdAt > cur.createdAt) by.set(k, { ...r, times: cur.times + 1 });
    else cur.times++;
  }
  return [...by.values()].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}

/**
 * Hết nhận xác nhận tham dự: cuối ngày (giờ Việt Nam) của lễ muộn nhất, kể cả các lễ thêm.
 * Khách vẫn trả lời được trong chính ngày cưới.
 */
export function rsvpClosesAt(data: Parameters<typeof eventsFor>[0]) {
  const last = Math.max(...eventsFor(data).list.map((e) => e.date.getTime()));
  const vn = new Date(last + 7 * 3600_000);
  vn.setUTCHours(23, 59, 59, 999);
  return new Date(vn.getTime() - 7 * 3600_000);
}

export const rsvpClosed = (data: Parameters<typeof eventsFor>[0], now = Date.now()) => now > rsvpClosesAt(data).getTime();
