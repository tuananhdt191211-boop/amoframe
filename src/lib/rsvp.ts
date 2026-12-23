import { eventsFor, type WeddingEvent } from "./events";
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

type RsvpSource = Parameters<typeof eventsFor>[0] & {
  /** Hạn chủ thiệp tự đặt (Wedding.rsvpUntil); null = theo ngày cưới */
  rsvpUntil?: Date | null;
};

/**
 * Hạn cuối cùng có thể: cuối ngày (giờ Việt Nam) của lễ muộn nhất, kể cả các lễ thêm.
 * Khách vẫn trả lời được trong chính ngày cưới.
 */
export function weddingEndsAt(data: RsvpSource) {
  const last = Math.max(...eventsFor(data).list.map((e) => e.date.getTime()));
  const vn = new Date(last + 7 * 3600_000);
  vn.setUTCHours(23, 59, 59, 999);
  return new Date(vn.getTime() - 7 * 3600_000);
}

/** Lúc thôi nhận xác nhận tham dự: hạn chủ thiệp đặt nếu có, nhưng không muộn hơn ngày cưới */
export function rsvpClosesAt(data: RsvpSource) {
  const end = weddingEndsAt(data);
  return data.rsvpUntil && data.rsvpUntil < end ? data.rsvpUntil : end;
}

/** Vì sao đã đóng: "past" = lễ cưới đã qua, "early" = chủ thiệp đã chốt danh sách; null = còn nhận */
export function rsvpClosedWhy(data: RsvpSource, now = Date.now()): "past" | "early" | null {
  if (now > weddingEndsAt(data).getTime()) return "past";
  return now > rsvpClosesAt(data).getTime() ? "early" : null;
}

export const rsvpClosed = (data: RsvpSource, now = Date.now()) => rsvpClosedWhy(data, now) !== null;

type AnswerForEvents = { attendance: string; guestCount: number; events: readonly string[] };

/** Giữ lại các mã lễ còn trên thiệp (lễ đã xóa thì bỏ), theo thứ tự thời gian */
export const knownEvents = (list: readonly WeddingEvent[], ids: readonly string[]) => list.filter((e) => ids.includes(e.id));

/**
 * Số người sẽ đến từng lễ (chỉ tính "Sẽ tham dự"). `unknown`: khách nhận lời nhưng chưa rõ lễ nào
 * (trả lời trước khi thiệp có nhiều lễ, hoặc lễ đã chọn bị xóa).
 */
export function peopleByEvent(list: readonly WeddingEvent[], rsvps: readonly AnswerForEvents[]) {
  const people = new Map(list.map((e) => [e.id, 0]));
  let unknown = 0;
  for (const r of rsvps) {
    if (r.attendance !== "ATTENDING") continue;
    const going = knownEvents(list, r.events);
    if (!going.length) unknown += r.guestCount;
    for (const e of going) people.set(e.id, people.get(e.id)! + r.guestCount);
  }
  return { events: list.map((e) => ({ event: e, people: people.get(e.id)! })), unknown };
}
