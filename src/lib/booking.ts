/**
 * Lịch làm việc của nhiếp ảnh gia / họa sĩ (Creator Studio), dùng chung server và client.
 *
 * Quy tắc:
 * - Mọi ngày giờ theo giờ Việt Nam (UTC+7, không có giờ mùa hè). Khoảng thời gian là [startAt, endAt).
 * - "Chiếm lịch" = lịch CONFIRMED hoặc khoảng bận riêng (isBlock). Yêu cầu của khách (REQUEST),
 *   lịch đã xong (DONE) hay đã hủy (CANCELLED) không chiếm lịch.
 * - Không xác nhận / thêm lịch đè lên lịch đang chiếm, trừ khi thợ chủ động bấm "Vẫn nhận" (có ê-kíp khác).
 * - Với khách, một ngày "Kín" khi có khoảng bận riêng hoặc số lịch đã xác nhận đạt dailyCapacity;
 *   khách chỉ thấy trống / còn ít / kín, không thấy thông tin lịch.
 */

export const BOOKING_LIMITS = {
  title: 120,
  text: 1000,
  /** Khách đặt trước tối đa bao nhiêu ngày */
  aheadDays: 540,
  /** Lịch trống hiện cho khách trong bao nhiêu ngày tới */
  publicDays: 365,
  capacity: [1, 10],
  maxPrice: 2_000_000_000,
} as const;

export const STATUS_META = {
  REQUEST: { label: "Chờ xác nhận", en: "Awaiting confirmation", chip: "bg-amber-100 text-amber-800", dot: "bg-amber-400" },
  CONFIRMED: { label: "Đã xác nhận", en: "Confirmed", chip: "bg-emerald-100 text-emerald-800", dot: "bg-emerald-500" },
  DONE: { label: "Đã xong", en: "Done", chip: "bg-sky-100 text-sky-800", dot: "bg-sky-400" },
  CANCELLED: { label: "Đã hủy", en: "Cancelled", chip: "bg-stone-200 text-stone-600", dot: "bg-stone-300" },
} as const;
export type BookingStatusKey = keyof typeof STATUS_META;

export const bookingTag = (profileId: string) => `studio:booking:${profileId}`;

const VN_OFFSET = 7 * 3600_000;
const DAY = 86_400_000;

/** "2027-01-15" của một thời điểm, theo giờ Việt Nam */
export const dayKey = (d: Date) => new Date(d.getTime() + VN_OFFSET).toISOString().slice(0, 10);
/** 00:00 giờ Việt Nam của ngày "2027-01-15" */
export const dayStart = (key: string) => new Date(`${key}T00:00:00+07:00`);
export const addDays = (key: string, n: number) => dayKey(new Date(dayStart(key).getTime() + n * DAY));
export const isDayKey = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(dayStart(s).getTime());
/** "08:30" giờ Việt Nam */
export const timeOf = (d: Date) => new Date(d.getTime() + VN_OFFSET).toISOString().slice(11, 16);

/** Các ngày (theo giờ VN) mà khoảng [start, end) chạm tới */
export function daysOf(start: Date, end: Date) {
  const out: string[] = [];
  const last = dayKey(new Date(Math.max(start.getTime(), end.getTime() - 1)));
  for (let k = dayKey(start); k <= last && out.length < 400; k = addDays(k, 1)) out.push(k);
  return out;
}

export const overlaps = (a: { startAt: Date; endAt: Date }, b: { startAt: Date; endAt: Date }) => a.startAt < b.endAt && b.startAt < a.endAt;
export const occupies = (b: { status: string; isBlock: boolean }) => b.isBlock || b.status === "CONFIRMED";

export type DayLoad = { count: number; blocked: boolean };

/** Số lịch chiếm mỗi ngày */
export function loadByDay(bookings: { startAt: Date; endAt: Date; status: string; isBlock: boolean }[]) {
  const map = new Map<string, DayLoad>();
  for (const b of bookings) {
    if (!occupies(b)) continue;
    for (const k of daysOf(b.startAt, b.endAt)) {
      const d = map.get(k) ?? { count: 0, blocked: false };
      if (b.isBlock) d.blocked = true;
      else d.count++;
      map.set(k, d);
    }
  }
  return map;
}

/** Tình trạng ngày khách thấy */
export function dayState(load: DayLoad | undefined, capacity: number): "free" | "few" | "full" {
  if (!load) return "free";
  if (load.blocked || load.count >= capacity) return "full";
  return load.count > 0 ? "few" : "free";
}

/** Lưới tháng bắt đầu từ thứ Hai: 6 hàng × 7 ngày, ngày ngoài tháng là null */
export function monthGrid(month: string) {
  const first = `${month}-01`;
  // Thứ của ngày 1 theo giờ VN; 0 = thứ Hai
  const offset = (new Date(dayStart(first).getTime() + VN_OFFSET).getUTCDay() + 6) % 7;
  const cells: (string | null)[] = Array(offset).fill(null);
  for (let k = first; k.startsWith(month); k = addDays(k, 1)) cells.push(k);
  while (cells.length % 7) cells.push(null);
  return cells;
}

export const WEEKDAYS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"] as const;
export const WEEKDAYS_EN = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"] as const;
export const isMonthKey = (s: unknown): s is string => typeof s === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
export const shiftMonth = (month: string, n: number) => {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return d.toISOString().slice(0, 7);
};
export const monthLabel = (month: string, lang: "vi" | "en" = "vi") =>
  lang === "en"
    ? new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${month}-01T00:00:00Z`))
    : `Tháng ${Number(month.slice(5))}/${month.slice(0, 4)}`;

export function formatDay(key: string, lang: "vi" | "en" = "vi") {
  if (lang === "en") return new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Ho_Chi_Minh", weekday: "long", month: "long", day: "numeric", year: "numeric" }).format(dayStart(key));
  return new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" }).format(dayStart(key));
}

export const formatVnd = (n: number) => `${n.toLocaleString("vi-VN")}đ`;

/** Khoảng giờ để hiện: "08:00 – 12:00", "Cả ngày", hoặc kèm ngày nếu kéo dài nhiều ngày */
export function rangeLabel(b: { startAt: Date; endAt: Date; allDay: boolean }, lang: "vi" | "en" = "vi") {
  const days = daysOf(b.startAt, b.endAt);
  const short = (k: string) => `${k.slice(8)}/${k.slice(5, 7)}`;
  if (days.length > 1) return b.allDay ? `${short(days[0])} → ${short(days.at(-1)!)}` : `${short(days[0])} ${timeOf(b.startAt)} → ${short(days.at(-1)!)} ${timeOf(b.endAt)}`;
  return b.allDay ? (lang === "en" ? "All day" : "Cả ngày") : `${timeOf(b.startAt)} – ${timeOf(b.endAt)}`;
}

/** Link "Thêm vào Google Calendar" (không cần API) */
export function googleCalendarUrl(b: { title: string; startAt: Date; endAt: Date; allDay: boolean; location?: string | null; details?: string }) {
  const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const dates = b.allDay ? `${dayKey(b.startAt).replace(/-/g, "")}/${addDays(dayKey(new Date(b.endAt.getTime() - 1)), 1).replace(/-/g, "")}` : `${stamp(b.startAt)}/${stamp(b.endAt)}`;
  const q = new URLSearchParams({ action: "TEMPLATE", text: b.title, dates, ctz: "Asia/Ho_Chi_Minh", ...(b.location && { location: b.location }), ...(b.details && { details: b.details }) });
  return `https://calendar.google.com/calendar/render?${q}`;
}

/** Buổi chọn nhanh trong form (giờ VN) */
export const TIME_SLOTS = [
  { key: "sang", label: "Sáng", en: "Morning", start: "07:00", end: "11:30" },
  { key: "chieu", label: "Chiều", en: "Afternoon", start: "13:30", end: "17:30" },
  { key: "toi", label: "Tối", en: "Evening", start: "17:30", end: "21:30" },
] as const;

/**
 * Số tiền gõ tắt kiểu thợ hay dùng: "8tr", "8,5tr", "8.5 triệu", "800k", "8.000.000", "8000000".
 * "" → null, không hiểu → NaN.
 */
export function parseMoney(input: string | null | undefined): number | null {
  const s = String(input ?? "").trim().toLowerCase().replace(/\s+/g, "").replace(/(đồng|vnđ|vnd|đ)$/, "");
  if (!s) return null;
  // "1tr5" = 1.500.000, "2tr25" = 2.250.000, "1m2" = 1.200.000 (cách ghi tắt quen thuộc)
  const mixed = /^(\d+)(tr|triệu|trieu|m)(\d{1,3})$/.exec(s);
  if (mixed) return Number(mixed[1]) * 1_000_000 + Number(mixed[3].padEnd(3, "0")) * 1_000;
  const unit = /^(\d+(?:[.,]\d+)?)(tr|triệu|trieu|m|k|nghìn|nghin|ngàn|ngan)$/.exec(s);
  if (unit) {
    const n = Number(unit[1].replace(",", "."));
    return Math.round(n * (/^(k|ngh|ng)/.test(unit[2]) ? 1_000 : 1_000_000));
  }
  return /^\d{1,3}([.,]\d{3})+$|^\d+$/.test(s) ? Number(s.replace(/[.,]/g, "")) : NaN;
}

/** Tin nhắn xác nhận để thợ dán gửi khách qua Zalo / Messenger */
export function confirmMessage(
  b: { clientName: string | null; service: string | null; title: string; startAt: Date; endAt: Date; allDay: boolean; location: string | null; priceVnd: number | null; depositVnd: number | null; depositPaid: boolean },
  studio: string,
  lang: "vi" | "en" = "vi",
) {
  if (lang === "en") {
    return [
      `Hi ${b.clientName ?? "there"}, ${studio} confirms your booking for ${b.service ?? b.title}:`,
      `• Date: ${formatDay(dayKey(b.startAt), "en")}`,
      `• Time: ${rangeLabel(b, "en")}`,
      b.location && `• Location: ${b.location}`,
      b.priceVnd != null && `• Price: ${formatVnd(b.priceVnd)}`,
      b.depositVnd != null && `• Deposit: ${formatVnd(b.depositVnd)}${b.depositPaid ? " (received, thank you!)" : ""}`,
      b.priceVnd != null && b.depositPaid && b.depositVnd != null && `• Balance: ${formatVnd(Math.max(0, b.priceVnd - b.depositVnd))}`,
      "If anything changes, just message me. Thank you!",
    ]
      .filter(Boolean)
      .join("\n");
  }
  const lines = [
    `Chào ${b.clientName ?? "anh/chị"}, ${studio} xác nhận lịch ${b.service ?? b.title}:`,
    `• Ngày: ${formatDay(dayKey(b.startAt))}`,
    `• Giờ: ${rangeLabel(b)}`,
    b.location && `• Địa điểm: ${b.location}`,
    b.priceVnd != null && `• Chi phí: ${formatVnd(b.priceVnd)}`,
    b.depositVnd != null && `• Đặt cọc: ${formatVnd(b.depositVnd)}${b.depositPaid ? " (đã nhận, cảm ơn anh/chị!)" : ""}`,
    b.priceVnd != null && b.depositPaid && b.depositVnd != null && `• Còn lại: ${formatVnd(Math.max(0, b.priceVnd - b.depositVnd))}`,
    "Có gì thay đổi anh/chị nhắn mình nhé. Cảm ơn anh/chị!",
  ];
  return lines.filter(Boolean).join("\n");
}
