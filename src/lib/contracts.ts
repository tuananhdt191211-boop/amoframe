/**
 * Hợp đồng & thanh toán của Studio (thợ ảnh, họa sĩ): phần dùng chung cho form (client), server action,
 * trang khách ký và file PDF. Tiền chuyển thẳng vào tài khoản của thợ bằng mã VietQR, không qua web:
 * web chỉ ghi nhận đợt nào đã nhận khi thợ bấm "Đã nhận".
 */
import { formatDay, dayKey, formatVnd, rangeLabel } from "./booking";

export const CONTRACT_LIMITS = {
  items: 30,
  payments: 6,
  packages: 30,
  terms: 8000,
  text: 200,
  maxTotal: 2_000_000_000,
  /** PNG chữ ký tay (data URL) */
  signatureBytes: 120_000,
} as const;

export type ContractItem = { name: string; details?: string; qty: number; priceVnd: number };
export type PaymentPlanRow = { id?: string; label: string; amountVnd: number; dueDate?: string };

/** Nội dung ban đầu của form hợp đồng (web và app Studio dùng chung) */
export type ContractInitial = {
  id?: string;
  bookingId?: string;
  title: string;
  clientName: string;
  clientPhone: string;
  clientEmail: string;
  clientAddress: string;
  workDateText: string;
  location: string;
  items: { name: string; details?: string; qty: number; priceVnd: number }[];
  discountVnd: number;
  payments: { id?: string; label: string; amountVnd: number; dueDate?: string; paid?: boolean }[];
  terms: string;
  signed?: boolean;
};

export type PackageOption = { id: string; name: string; priceVnd: number; details: string | null; showPublic?: boolean };

export type ContractStatusKey = "DRAFT" | "SENT" | "SIGNED" | "CANCELLED";
export const CONTRACT_STATUS: Record<ContractStatusKey, { label: string; en: string; chip: string }> = {
  DRAFT: { label: "Nháp", en: "Draft", chip: "bg-stone-100 text-stone-700" },
  SENT: { label: "Chờ khách ký", en: "Awaiting signature", chip: "bg-amber-100 text-amber-800" },
  SIGNED: { label: "Đã ký", en: "Signed", chip: "bg-emerald-100 text-emerald-700" },
  CANCELLED: { label: "Đã hủy", en: "Cancelled", chip: "bg-rose-100 text-rose-700" },
};

export const subtotalOf = (items: ContractItem[]) => items.reduce((s, i) => s + Math.max(0, Math.round(i.qty)) * Math.max(0, Math.round(i.priceVnd)), 0);
export const totalOf = (items: ContractItem[], discount: number) => Math.max(0, subtotalOf(items) - Math.max(0, Math.round(discount || 0)));

/** Đọc items đã lưu (Json) an toàn */
export function readItems(v: unknown): ContractItem[] {
  if (!Array.isArray(v)) return [];
  return v.flatMap((r) => {
    const o = r as Record<string, unknown>;
    if (typeof o?.name !== "string") return [];
    return [{ name: o.name, details: typeof o.details === "string" ? o.details : undefined, qty: Number(o.qty) || 1, priceVnd: Number(o.priceVnd) || 0 }];
  });
}

/** Mẫu chia đợt thanh toán: phần trăm trên tổng, đợt cuối nhận phần lẻ */
export const PAYMENT_PRESETS = [
  { key: "30-70", label: "Cọc 30%", en: "30% deposit", rows: [["Đặt cọc giữ lịch", 30], ["Thanh toán còn lại khi giao sản phẩm", 70]] },
  { key: "50-50", label: "Cọc 50%", en: "50% deposit", rows: [["Đặt cọc giữ lịch", 50], ["Thanh toán còn lại khi giao sản phẩm", 50]] },
  { key: "30-40-30", label: "3 đợt 30/40/30", en: "3 parts 30/40/30", rows: [["Đặt cọc giữ lịch", 30], ["Thanh toán ngày làm việc", 40], ["Tất toán khi giao sản phẩm", 30]] },
  { key: "100", label: "Trả 1 lần", en: "Pay in full", rows: [["Thanh toán toàn bộ", 100]] },
] as const;

/** Chia tổng theo phần trăm, làm tròn nghìn đồng, đợt cuối nhận phần còn lại để tổng luôn khớp */
export function splitPayments(total: number, rows: readonly (readonly [string, number])[]): PaymentPlanRow[] {
  let left = total;
  return rows.map(([label, pct], i) => {
    const amount = i === rows.length - 1 ? left : Math.round((total * pct) / 100 / 1000) * 1000;
    left -= amount;
    return { label, amountVnd: amount };
  });
}

/** Nội dung chuyển khoản trên mã QR: không dấu, tối đa 25 ký tự, vd "HD2026007 DOT1" */
export function paymentNote(number: string, index: number) {
  return `HD${number.replace(/[^0-9A-Za-z]/g, "")} DOT${index + 1}`.slice(0, 25);
}

/** Ngày làm việc hiện trên hợp đồng, lấy từ lịch hẹn */
export function workDateLabel(b: { startAt: Date; endAt: Date; allDay: boolean }) {
  const range = rangeLabel(b);
  return `${formatDay(dayKey(b.startAt))}${range === "Cả ngày" ? "" : ` · ${range}`}`;
}

export const formatDateVN = (d: Date) => new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric" }).format(d);
export const formatDateTimeVN = (d: Date) =>
  new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric" }).format(d);

export { formatVnd };

/* ───────── Số tiền bằng chữ ───────── */

const DIGITS = ["không", "một", "hai", "ba", "bốn", "năm", "sáu", "bảy", "tám", "chín"];

function threeDigits(n: number, full: boolean) {
  const h = Math.floor(n / 100);
  const t = Math.floor((n % 100) / 10);
  const u = n % 10;
  const out: string[] = [];
  if (h || full) out.push(`${DIGITS[h]} trăm`);
  if (t > 1) {
    out.push(`${DIGITS[t]} mươi`);
    if (u === 1) out.push("mốt");
    else if (u === 5) out.push("lăm");
    else if (u === 4) out.push("tư");
    else if (u) out.push(DIGITS[u]);
  } else if (t === 1) {
    out.push("mười");
    if (u === 5) out.push("lăm");
    else if (u) out.push(DIGITS[u]);
  } else if (u) {
    if (h || full) out.push("lẻ");
    out.push(DIGITS[u]);
  }
  return out.join(" ");
}

/** 8_500_000 → "Tám triệu năm trăm nghìn đồng" (đủ cho số tiền dưới 1.000 tỷ) */
export function vndInWords(amount: number) {
  let n = Math.round(Math.abs(amount));
  if (n === 0) return "Không đồng";
  const units = ["", "nghìn", "triệu", "tỷ"];
  const groups: number[] = [];
  while (n > 0) {
    groups.push(n % 1000);
    n = Math.floor(n / 1000);
  }
  const parts: string[] = [];
  for (let i = groups.length - 1; i >= 0; i--) {
    const g = groups[i];
    if (!g) continue;
    const unit = units[i] ?? "";
    parts.push(`${threeDigits(g, i < groups.length - 1)}${unit ? ` ${unit}` : ""}`);
  }
  const s = `${parts.join(" ").replace(/\s+/g, " ").trim()} đồng`;
  return s[0].toUpperCase() + s.slice(1);
}

/* ───────── Điều khoản mẫu ───────── */

const PHOTO_TERMS = `1. Đặt cọc và giữ lịch: Bên A chỉ giữ ngày làm việc cho Bên B sau khi nhận đủ tiền cọc theo lịch thanh toán của hợp đồng này.
2. Dời lịch: Bên B báo trước ít nhất 15 ngày thì được dời lịch một lần không mất phí (tùy lịch trống của Bên A). Thời tiết xấu hoặc sự kiện bất khả kháng: hai bên thỏa thuận ngày mới, không phát sinh phí.
3. Hủy hợp đồng: Bên B hủy thì không được hoàn lại tiền cọc. Bên A hủy vì lý do của mình thì hoàn lại toàn bộ số tiền đã nhận và bồi thường thêm một khoản bằng tiền cọc.
4. Thời gian giao sản phẩm: ảnh đã chỉnh giao trong vòng 30 ngày kể từ khi Bên B gửi danh sách ảnh chọn; album in (nếu có) giao trong vòng 45 ngày. File gửi qua link album trực tuyến có mã bảo vệ.
5. Phát sinh: làm thêm giờ, di chuyển ngoài khu vực đã thỏa thuận, thêm ảnh chỉnh hoặc thêm sản phẩm được tính theo báo giá của Bên A và hai bên xác nhận trước khi làm.
6. Thanh toán đủ: Bên A giao toàn bộ file gốc và album sau khi Bên B thanh toán đủ các đợt.
7. Quyền sử dụng hình ảnh: Bên B được dùng ảnh cho mục đích cá nhân. Bên A được dùng một số ảnh làm portfolio, trừ khi Bên B yêu cầu không đăng bằng văn bản.
8. Lưu trữ: Bên A lưu file ảnh trong 6 tháng kể từ ngày giao; sau thời gian này Bên A không chịu trách nhiệm lưu trữ.
9. Tranh chấp: hai bên ưu tiên thương lượng; nếu không thống nhất được thì giải quyết theo pháp luật Việt Nam.`;

const ART_TERMS = `1. Đặt cọc: Bên A bắt đầu thực hiện tác phẩm sau khi nhận đủ tiền cọc theo lịch thanh toán của hợp đồng này.
2. Phác thảo và chỉnh sửa: Bên A gửi bản phác thảo để Bên B duyệt. Bên B được chỉnh sửa miễn phí 2 lần ở bước phác thảo và 1 lần ở bản hoàn thiện; các lần chỉnh tiếp theo tính phí theo thỏa thuận.
3. Thời gian hoàn thành: tính từ ngày Bên B duyệt phác thảo, theo thời hạn ghi trong hợp đồng. Bên B chậm phản hồi thì thời hạn được lùi tương ứng.
4. Hủy hợp đồng: Bên B hủy trước khi duyệt phác thảo thì Bên A giữ tiền cọc; hủy sau khi duyệt phác thảo thì Bên B thanh toán phần việc đã làm theo thỏa thuận. Bên A hủy thì hoàn lại toàn bộ số tiền đã nhận.
5. Giao tác phẩm: bản số giao qua link trực tuyến; tranh vẽ tay giao trực tiếp hoặc gửi chuyển phát, phí vận chuyển do Bên B chịu trừ khi có thỏa thuận khác. Bên A giao bản gốc/bản độ phân giải cao sau khi Bên B thanh toán đủ.
6. Bản quyền: Bên A giữ quyền tác giả. Bên B sở hữu tác phẩm (bản vẽ tay) hoặc được dùng bản số cho mục đích cá nhân; dùng cho mục đích thương mại cần thỏa thuận riêng. Bên A được đăng tác phẩm làm portfolio, trừ khi Bên B yêu cầu không đăng bằng văn bản.
7. Tranh chấp: hai bên ưu tiên thương lượng; nếu không thống nhất được thì giải quyết theo pháp luật Việt Nam.`;

export function defaultTerms(role: "PHOTOGRAPHER" | "ARTIST" | "CLIENT") {
  return role === "ARTIST" ? ART_TERMS : PHOTO_TERMS;
}

export function defaultTitle(role: "PHOTOGRAPHER" | "ARTIST" | "CLIENT", service?: string | null) {
  if (role === "ARTIST") return `Hợp đồng đặt vẽ${service ? ` ${service.toLowerCase()}` : ""}`;
  return `Hợp đồng dịch vụ ${service ? service.toLowerCase() : "chụp ảnh"}`;
}

/** Tin nhắn gửi khách kèm link ký hợp đồng */
export function contractMessage(c: { clientName: string; title: string; totalVnd: number; number: string }, studio: string, link: string) {
  return [
    `Chào ${c.clientName}, ${studio} gửi bạn ${c.title.toLowerCase()} (số ${c.number}), tổng ${formatVnd(c.totalVnd)}.`,
    `Bạn xem, ký online và quét mã QR thanh toán tại đây:`,
    link,
    `Có gì cần sửa bạn nhắn lại nhé!`,
  ].join("\n");
}
