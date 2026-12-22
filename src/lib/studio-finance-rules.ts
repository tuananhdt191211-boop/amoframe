import type { IconName } from "@/components/MenuIcon";
import { dayKey } from "./booking";

/**
 * Luật thu chi & khách hàng của Studio, dùng chung server, form và test (không import gì từ server).
 *
 * Tiền THU của một tháng (giờ Việt Nam) gồm:
 *  - các đợt thanh toán hợp đồng đã nhận (StudioPayment.paidAt trong tháng);
 *  - tiền cọc của lịch CHƯA có hợp đồng, đánh dấu đã nhận trong tháng (depositPaidAt);
 *  - khoản thu tự ghi (StudioLedger kind "in").
 * Tiền CHI là các khoản chi tự ghi. Lịch có hợp đồng thì chỉ tính tiền theo hợp đồng (không cộng cọc của lịch lần nữa).
 *
 * CÔNG NỢ (còn phải thu):
 *  - hợp đồng chưa hủy: từng đợt chưa nhận;
 *  - lịch chưa có hợp đồng, chưa hủy, có giá: giá − cọc đã nhận − các khoản thu tự ghi gắn vào lịch đó (không âm).
 */

export const LEDGER_LIMITS = { maxAmount: 2_000_000_000, note: 300 } as const;

export const LEDGER_CATEGORIES = {
  in: [
    { key: "show", label: "Tiền chụp / vẽ", en: "Shoot / commission fee", icon: "camera" },
    { key: "extra", label: "Bán thêm (in ảnh, album, ảnh lẻ)", en: "Extras (prints, albums)", icon: "image" },
    { key: "rent", label: "Cho thuê đồ / phòng", en: "Rentals", icon: "store" },
    { key: "other-in", label: "Thu khác", en: "Other income", icon: "wallet" },
  ],
  out: [
    { key: "staff", label: "Ê-kíp, trợ lý, makeup", en: "Crew, assistants, makeup", icon: "users" },
    { key: "travel", label: "Đi lại, ăn ở", en: "Travel & lodging", icon: "car" },
    { key: "print", label: "In ảnh, album, khung", en: "Prints, albums, frames", icon: "image" },
    { key: "gear", label: "Thiết bị, sửa chữa", en: "Gear & repairs", icon: "camera" },
    { key: "costume", label: "Trang phục, đạo cụ", en: "Costumes & props", icon: "dress" },
    { key: "ads", label: "Quảng cáo", en: "Advertising", icon: "trend" },
    { key: "software", label: "Phần mềm, lưu trữ", en: "Software & storage", icon: "settings" },
    { key: "other-out", label: "Chi khác", en: "Other expense", icon: "box" },
  ],
} as const satisfies Record<"in" | "out", readonly { key: string; label: string; en: string; icon: IconName }[]>;

export type LedgerKind = keyof typeof LEDGER_CATEGORIES;
export const isLedgerKind = (v: unknown): v is LedgerKind => v === "in" || v === "out";
export const categoryOf = (kind: LedgerKind, key: string) => LEDGER_CATEGORIES[kind].find((c) => c.key === key) ?? LEDGER_CATEGORIES[kind].at(-1)!;
export const isCategory = (kind: LedgerKind, key: unknown) => LEDGER_CATEGORIES[kind].some((c) => c.key === key);

/** Khách biết Studio qua đâu */
export const CLIENT_SOURCES = [
  { key: "facebook", label: "Facebook", en: "Facebook" },
  { key: "instagram", label: "Instagram", en: "Instagram" },
  { key: "tiktok", label: "TikTok", en: "TikTok" },
  { key: "zalo", label: "Zalo", en: "Zalo" },
  { key: "website", label: "Trang Studio / web", en: "Studio page / web" },
  { key: "referral", label: "Người quen giới thiệu", en: "Referral" },
  { key: "returning", label: "Khách cũ quay lại", en: "Returning client" },
  { key: "other", label: "Khác", en: "Other" },
] as const;
export const isClientSource = (v: unknown) => CLIENT_SOURCES.some((s) => s.key === v);

/** Số điện thoại để so khớp: chỉ chữ số, "84…" / "+84…" đổi về "0…"; quá ngắn thì không dùng để so */
export function phoneKey(phone: string | null | undefined): string | null {
  let d = (phone ?? "").replace(/\D/g, "");
  if (d.startsWith("84") && d.length >= 11) d = `0${d.slice(2)}`;
  return d.length >= 8 ? d : null;
}

/** Tên để so khớp khi khách không có số: bỏ dấu cách thừa, không phân biệt hoa thường */
export const nameKey = (name: string) => name.normalize("NFC").trim().replace(/\s+/g, " ").toLocaleLowerCase("vi");

/** Tháng "2027-01" của một thời điểm (giờ Việt Nam) */
export const monthOf = (d: Date) => dayKey(d).slice(0, 7);

type BookingMoney = {
  status: string;
  priceVnd: number | null;
  depositVnd: number | null;
  depositPaid: boolean;
  hasContract: boolean;
};

/** Lịch chưa có hợp đồng còn phải thu bao nhiêu (đã trừ cọc đã nhận và các khoản thu tự ghi gắn vào lịch) */
export function bookingDue(b: BookingMoney, ledgerIn = 0): number {
  if (b.hasContract || b.status === "CANCELLED" || b.status === "REQUEST" || !b.priceVnd) return 0;
  const deposit = b.depositPaid ? Math.min(b.depositVnd ?? 0, b.priceVnd) : 0;
  return Math.max(0, b.priceVnd - deposit - ledgerIn);
}

/** Cọc của lịch tính vào thu của tháng nào (null = không tính: chưa nhận, lịch có hợp đồng hoặc không rõ ngày) */
export function depositMonth(b: { depositPaid: boolean; depositPaidAt: Date | null; depositVnd: number | null; hasContract: boolean }): string | null {
  if (b.hasContract || !b.depositPaid || !b.depositPaidAt || !b.depositVnd) return null;
  return monthOf(b.depositPaidAt);
}

export type MoneyRow = { month: string; kind: LedgerKind; amount: number; category?: string };

/** Cộng thu / chi theo tháng cho một dãy tháng liên tiếp (biểu đồ 12 tháng) */
export function byMonth(rows: MoneyRow[], months: string[]) {
  const out = new Map(months.map((m) => [m, { month: m, in: 0, out: 0 }]));
  for (const r of rows) {
    const m = out.get(r.month);
    if (m) m[r.kind] += r.amount;
  }
  return [...out.values()].map((m) => ({ ...m, profit: m.in - m.out }));
}

/** Tổng theo hạng mục của một loại, lớn trước */
export function byCategory(rows: MoneyRow[], kind: LedgerKind) {
  const sums = new Map<string, number>();
  for (const r of rows) if (r.kind === kind) sums.set(r.category ?? "", (sums.get(r.category ?? "") ?? 0) + r.amount);
  return [...sums.entries()].map(([category, amount]) => ({ category, amount })).sort((a, b) => b.amount - a.amount);
}
