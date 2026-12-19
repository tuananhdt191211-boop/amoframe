import { addDays, dayKey, formatVnd } from "./booking";

/**
 * Lịch chuẩn iCalendar (RFC 5545) cho Lịch làm việc của Studio:
 *  - một lịch: iPhone/iPad/Mac mở file .ics là hiện "Thêm vào Lịch"
 *  - cả lịch (link đăng ký webcal://): Lịch iPhone, Google Lịch (Android), Outlook tự cập nhật
 * Không cần API hay tài khoản bên ngoài.
 */

export type IcsBooking = {
  id: string;
  status: "REQUEST" | "CONFIRMED" | "DONE" | "CANCELLED";
  isBlock: boolean;
  title: string;
  service: string | null;
  clientName: string | null;
  clientPhone: string | null;
  location: string | null;
  startAt: Date;
  endAt: Date;
  allDay: boolean;
  priceVnd: number | null;
  depositVnd: number | null;
  depositPaid: boolean;
  note: string | null;
  updatedAt: Date;
};

/** Các cột cần đọc từ StudioBooking để dựng lịch */
export const ICS_SELECT = {
  id: true,
  status: true,
  isBlock: true,
  title: true,
  service: true,
  clientName: true,
  clientPhone: true,
  location: true,
  startAt: true,
  endAt: true,
  allDay: true,
  priceVnd: true,
  depositVnd: true,
  depositPaid: true,
  note: true,
  updatedAt: true,
} as const;

const utc = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

/** Gấp dòng dài 75 byte (UTF-8), không cắt giữa một ký tự tiếng Việt */
function fold(line: string) {
  const enc = new TextEncoder();
  if (enc.encode(line).length <= 75) return line;
  const out: string[] = [];
  let cur = "";
  let bytes = 0;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    if (bytes + n > (out.length ? 74 : 75)) {
      out.push(cur);
      cur = "";
      bytes = 0;
    }
    cur += ch;
    bytes += n;
  }
  out.push(cur);
  return out.join("\r\n ");
}

function eventLines(b: IcsBooking, editUrl: string) {
  const title = b.isBlock ? `⛔ ${b.title}` : b.status === "REQUEST" ? `⏳ ${b.title} (chờ xác nhận)` : b.title;
  const money =
    b.priceVnd != null
      ? `Giá: ${formatVnd(b.priceVnd)}${b.depositVnd != null ? ` · cọc ${formatVnd(b.depositVnd)} ${b.depositPaid ? "(đã nhận)" : "(chưa nhận)"}` : ""}`
      : null;
  const details = [
    b.service,
    b.clientName && `Khách: ${b.clientName}`,
    b.clientPhone && `ĐT/Zalo: ${b.clientPhone}`,
    money,
    b.note,
    `Sửa lịch: ${editUrl}`,
  ]
    .filter(Boolean)
    .join("\n");
  // Cả ngày: DTEND là ngày SAU ngày cuối (không tính), theo giờ Việt Nam
  const lastDay = dayKey(new Date(b.endAt.getTime() - 1));
  const when = b.allDay
    ? [`DTSTART;VALUE=DATE:${dayKey(b.startAt).replace(/-/g, "")}`, `DTEND;VALUE=DATE:${addDays(lastDay, 1).replace(/-/g, "")}`]
    : [`DTSTART:${utc(b.startAt)}`, `DTEND:${utc(b.endAt)}`];
  return [
    "BEGIN:VEVENT",
    `UID:${b.id}@amoframe-lich`,
    `DTSTAMP:${utc(b.updatedAt)}`,
    `LAST-MODIFIED:${utc(b.updatedAt)}`,
    ...when,
    `SUMMARY:${esc(title)}`,
    ...(b.location ? [`LOCATION:${esc(b.location)}`] : []),
    `DESCRIPTION:${esc(details)}`,
    `URL:${editUrl}`,
    `STATUS:${b.status === "REQUEST" ? "TENTATIVE" : b.status === "CANCELLED" ? "CANCELLED" : "CONFIRMED"}`,
    // Bận riêng không chặn giờ của ai khác; lịch hẹn hiện "bận"
    `TRANSP:${b.isBlock ? "TRANSPARENT" : "OPAQUE"}`,
    // Nhắc trước: lịch cả ngày nhắc 20:00 hôm trước, lịch có giờ nhắc trước 1 ngày và 2 giờ
    ...(b.isBlock || b.status === "CANCELLED"
      ? []
      : b.allDay
        ? ["BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(title)}`, "TRIGGER:-PT4H", "END:VALARM"]
        : [
            "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(title)}`, "TRIGGER:-P1D", "END:VALARM",
            "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(title)}`, "TRIGGER:-PT2H", "END:VALARM",
          ]),
    "END:VEVENT",
  ];
}

/** File .ics: một hoặc nhiều lịch. `name` = tên lịch khi đăng ký (hiện trong app Lịch) */
export function buildIcs(bookings: IcsBooking[], opts: { siteUrl: string; name?: string; refreshHours?: number }) {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Amoframe//Lich lam viec//VI",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    ...(opts.name ? [`X-WR-CALNAME:${esc(opts.name)}`, "X-WR-TIMEZONE:Asia/Ho_Chi_Minh"] : []),
    // Gợi ý app Lịch tải lại (Lịch iPhone, Outlook tôn trọng; Google tự quyết, thường vài giờ)
    ...(opts.refreshHours ? [`REFRESH-INTERVAL;VALUE=DURATION:PT${opts.refreshHours}H`, `X-PUBLISHED-TTL:PT${opts.refreshHours}H`] : []),
    ...bookings.flatMap((b) => eventLines(b, `${opts.siteUrl}/dashboard/studio/calendar/${b.id}`)),
    "END:VCALENDAR",
  ];
  return lines.map(fold).join("\r\n") + "\r\n";
}

/** Tên file an toàn: bỏ dấu, chỉ chữ số và gạch nối */
export function icsFileName(title: string) {
  const base = title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 50);
  return `${base || "lich"}.ics`;
}
