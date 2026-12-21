import type { MenuIconName } from "@/components/MenuIcon";

/**
 * Sổ thu chi đám cưới (/dashboard/budget): của tài khoản, không của từng thiệp.
 * Dùng chung cho server action (làm sạch dữ liệu) và giao diện (tính tổng, trạng thái).
 * Khóa hạng mục được lưu trong DB: chỉ thêm, không đổi tên.
 */

export type BudgetKind = "EXPENSE" | "INCOME";
export type BudgetSide = "groom" | "bride" | "both";

type Cat = { vi: string; en: string; icon: MenuIconName };

/**
 * Giai đoạn của một đám cưới Việt, theo thứ tự thời gian: hạng mục chi được xếp theo giai đoạn
 * (sổ hiện "Chuẩn bị trước cưới" → "Lễ dạm ngõ & ăn hỏi" → "Ngày cưới" → "Sau cưới").
 */
export const BUDGET_PHASES = {
  prep: { vi: "Chuẩn bị trước cưới", en: "Before the wedding", hint: { vi: "Nên chốt sớm 3–6 tháng: nhẫn, ảnh cưới, trang phục, thiệp", en: "Book 3–6 months ahead: rings, photos, outfits, invitations" } },
  betrothal: { vi: "Lễ dạm ngõ & ăn hỏi", en: "Engagement ceremony", hint: { vi: "Tráp, sính lễ, lễ vật và tiệc nhà gái ngày ăn hỏi", en: "Trays, gifts and the bride's family meal" } },
  day: { vi: "Ngày cưới", en: "Wedding day", hint: { vi: "Rước dâu, lễ gia tiên và tiệc cưới", en: "Bride pickup, family ceremony and reception" } },
  after: { vi: "Sau cưới", en: "After the wedding", hint: { vi: "Trăng mật và các khoản sau tiệc", en: "Honeymoon and what comes after" } },
  other: { vi: "Khoản khác", en: "Other", hint: { vi: "", en: "" } },
} as const;
export type BudgetPhase = keyof typeof BUDGET_PHASES;

/**
 * Hạng mục chi. Thứ tự khai báo là thứ tự hiển thị (theo giai đoạn, trong giai đoạn theo trình tự thường làm);
 * đổi thứ tự thoải mái, nhưng khóa được lưu trong DB nên không bao giờ đổi tên khóa.
 */
export const BUDGET_CATEGORIES = {
  rings: { vi: "Nhẫn cưới & trang sức", en: "Rings & jewellery", icon: "ring", phase: "prep" },
  photo: { vi: "Chụp ảnh cưới", en: "Wedding photos", icon: "camera", phase: "prep" },
  attire: { vi: "Váy cưới, áo dài & vest", en: "Dress, áo dài & suit", icon: "dress", phase: "prep" },
  invite: { vi: "Thiệp cưới & quà cảm ơn", en: "Invitations & favors", icon: "invite", phase: "prep" },
  betrothal: { vi: "Lễ ăn hỏi, sính lễ & tráp", en: "Engagement gifts & trays", icon: "gift", phase: "betrothal" },
  venue: { vi: "Tiệc cưới & nhà hàng", en: "Reception & venue", icon: "dining", phase: "day" },
  tent: { vi: "Rạp, bàn ghế tại nhà", en: "Tent & home setup", icon: "tent", phase: "day" },
  decor: { vi: "Trang trí, hoa & cổng", en: "Decor & flowers", icon: "flower", phase: "day" },
  makeup: { vi: "Trang điểm & làm tóc", en: "Makeup & hair", icon: "brush", phase: "day" },
  video: { vi: "Quay phim & phóng sự ngày cưới", en: "Wedding day film & photos", icon: "video", phase: "day" },
  music: { vi: "MC, ban nhạc & âm thanh", en: "MC, band & sound", icon: "mic", phase: "day" },
  car: { vi: "Xe hoa & đưa đón", en: "Wedding car & transport", icon: "car", phase: "day" },
  honeymoon: { vi: "Trăng mật", en: "Honeymoon", icon: "compass", phase: "after" },
  other: { vi: "Khác", en: "Other", icon: "box", phase: "other" },
} as const satisfies Record<string, Cat & { phase: BudgetPhase }>;
export type BudgetCategory = keyof typeof BUDGET_CATEGORIES;

/** Hạng mục thu */
export const INCOME_CATEGORIES = {
  gifts: { vi: "Tiền mừng cưới", en: "Wedding gifts", icon: "gift" },
  family: { vi: "Gia đình hỗ trợ", en: "Family support", icon: "users" },
  savings: { vi: "Tiền tiết kiệm", en: "Savings", icon: "bank" },
  other: { vi: "Khoản thu khác", en: "Other income", icon: "wallet" },
} as const satisfies Record<string, Cat>;
export type IncomeCategory = keyof typeof INCOME_CATEGORIES;

export const BUDGET_SIDES: Record<BudgetSide, { vi: string; en: string }> = {
  both: { vi: "Chung", en: "Shared" },
  groom: { vi: "Nhà trai", en: "Groom's side" },
  bride: { vi: "Nhà gái", en: "Bride's side" },
};

export const isBudgetCategory = (v: unknown): v is BudgetCategory => typeof v === "string" && Object.hasOwn(BUDGET_CATEGORIES, v);
export const isIncomeCategory = (v: unknown): v is IncomeCategory => typeof v === "string" && Object.hasOwn(INCOME_CATEGORIES, v);
export const isSide = (v: unknown): v is BudgetSide => v === "groom" || v === "bride" || v === "both";

/** Giới hạn: số tiền một khoản (đồng), số dòng, số lần trả của một khoản */
export const MAX_AMOUNT = 2_000_000_000;
export const MAX_ITEMS = 300;
export const MAX_PAYMENTS = 20;
export const TITLE_MAX = 120;
export const NOTE_MAX = 500;

/** Một lần đặt cọc / thanh toán: a = số tiền, d = ngày "YYYY-MM-DD", n = ghi chú */
export type BudgetPayment = { a: number; d: string; n?: string };

export type BudgetItemData = {
  id: string;
  kind: BudgetKind;
  category: string;
  title: string;
  amount: number;
  planned: number | null;
  payments: BudgetPayment[];
  dueOn: string | null;
  side: BudgetSide;
  vendor: string | null;
  note: string | null;
  sortOrder: number;
};

/** Dòng DB (BudgetItem) sang dữ liệu giao diện, làm sạch Json payments */
export function toBudgetItem(r: {
  id: string;
  kind: string;
  category: string;
  title: string;
  amount: number;
  planned: number | null;
  payments: unknown;
  dueOn: string | null;
  side: string;
  vendor: string | null;
  note: string | null;
  sortOrder: number;
}): BudgetItemData {
  return {
    id: r.id,
    kind: r.kind === "INCOME" ? "INCOME" : "EXPENSE",
    category: r.category,
    title: r.title,
    amount: r.amount,
    planned: r.planned,
    payments: readPayments(r.payments),
    dueOn: r.dueOn,
    side: isSide(r.side) ? r.side : "both",
    vendor: r.vendor,
    note: r.note,
    sortOrder: r.sortOrder,
  };
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
export const isDay = (v: unknown): v is string => typeof v === "string" && DAY.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));

/** Số tiền hợp lệ: số nguyên 0..MAX_AMOUNT, sai thì 0 */
export const cleanAmount = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(MAX_AMOUNT, Math.round(v))) : 0);

/** Đọc an toàn danh sách lần trả (Json) */
export function readPayments(raw: unknown): BudgetPayment[] {
  if (!Array.isArray(raw)) return [];
  const out: BudgetPayment[] = [];
  for (const p of raw.slice(0, MAX_PAYMENTS)) {
    if (!p || typeof p !== "object") continue;
    const r = p as Record<string, unknown>;
    const a = cleanAmount(r.a);
    if (a <= 0 || !isDay(r.d)) continue;
    const n = typeof r.n === "string" ? r.n.trim().slice(0, 80) : "";
    out.push({ a, d: r.d, ...(n && { n }) });
  }
  return out;
}

/** Ngày hôm nay theo giờ Việt Nam, "YYYY-MM-DD" */
export function todayVN(now = new Date()): string {
  return new Date(now.getTime() + 7 * 3600_000).toISOString().slice(0, 10);
}

export const paidOf = (it: Pick<BudgetItemData, "payments">) => it.payments.reduce((s, p) => s + p.a, 0);

/** Trạng thái khoản chi: chưa có giá, chưa trả, đã cọc (trả một phần), trả đủ */
export type PayStatus = "unpriced" | "unpaid" | "deposit" | "paid";
export function payStatus(it: Pick<BudgetItemData, "amount" | "payments">): PayStatus {
  const paid = paidOf(it);
  if (it.amount <= 0) return paid > 0 ? "paid" : "unpriced";
  if (paid >= it.amount) return "paid";
  return paid > 0 ? "deposit" : "unpaid";
}

/** Còn phải trả của một khoản chi (không âm) */
export const remainingOf = (it: Pick<BudgetItemData, "amount" | "payments">) => Math.max(0, it.amount - paidOf(it));

/** Quá hạn: còn nợ và hạn trả đã qua */
export const isOverdue = (it: BudgetItemData, today: string) => it.kind === "EXPENSE" && !!it.dueOn && it.dueOn < today && remainingOf(it) > 0;
/** Sắp đến hạn: còn nợ, hạn trong 14 ngày tới */
export function isDueSoon(it: BudgetItemData, today: string) {
  if (it.kind !== "EXPENSE" || !it.dueOn || remainingOf(it) <= 0 || it.dueOn < today) return false;
  return (Date.parse(`${it.dueOn}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000 <= 14;
}

export type BudgetTotals = {
  /** Số tiền có sẵn (User.budgetFunds) */
  funds: number;
  /** Tổng sổ tiền mừng (đã nằm trong income) */
  gifts: number;
  /** Tổng thu (khoản thu + sổ tiền mừng) */
  income: number;
  /** Tổng chi (giá chốt của mọi khoản chi) */
  expense: number;
  /** Đã trả (cọc + thanh toán) */
  paid: number;
  /** Còn phải trả */
  remaining: number;
  /** Có sẵn + thu − chi: dư (dương) hoặc thiếu (âm) sau khi trả hết */
  balance: number;
  /** Tiền còn trong tay: có sẵn + thu − đã trả */
  cash: number;
  /** Số khoản theo trạng thái */
  counts: Record<PayStatus, number>;
  /** Chi theo bên (đã chốt giá) */
  bySide: Record<BudgetSide, number>;
};

/** gifts = tổng sổ tiền mừng (GiftEntry), tính vào khoản thu */
export function budgetTotals(items: BudgetItemData[], funds = 0, gifts = 0): BudgetTotals {
  const t: BudgetTotals = {
    funds,
    gifts,
    income: gifts,
    expense: 0,
    paid: 0,
    remaining: 0,
    balance: 0,
    cash: 0,
    counts: { unpriced: 0, unpaid: 0, deposit: 0, paid: 0 },
    bySide: { both: 0, groom: 0, bride: 0 },
  };
  for (const it of items) {
    if (it.kind === "INCOME") {
      t.income += it.amount;
      continue;
    }
    const paid = paidOf(it);
    t.expense += Math.max(it.amount, paid);
    t.paid += paid;
    t.remaining += remainingOf(it);
    t.counts[payStatus(it)] += 1;
    t.bySide[it.side] += Math.max(it.amount, paid);
  }
  t.balance = funds + t.income - t.expense;
  t.cash = funds + t.income - t.paid;
  return t;
}

/** Danh sách gợi ý khi sổ còn trống (chưa có giá, khách tự điền) */
export const BUDGET_STARTER: { category: BudgetCategory; vi: string; en: string }[] = [
  { category: "rings", vi: "Nhẫn cưới", en: "Wedding rings" },
  { category: "photo", vi: "Chụp ảnh cưới (album)", en: "Wedding photo album" },
  { category: "attire", vi: "Váy cưới & áo dài cô dâu", en: "Bride's dress & áo dài" },
  { category: "attire", vi: "Vest chú rể", en: "Groom's suit" },
  { category: "invite", vi: "In thiệp cưới", en: "Printed invitations" },
  { category: "betrothal", vi: "Lễ dạm ngõ", en: "Proposal visit" },
  { category: "betrothal", vi: "Tráp ăn hỏi & sính lễ", en: "Engagement trays & gifts" },
  { category: "venue", vi: "Đặt tiệc nhà hàng", en: "Reception booking" },
  { category: "tent", vi: "Rạp cưới tại nhà", en: "Home wedding tent" },
  { category: "decor", vi: "Hoa cưới & trang trí", en: "Flowers & decor" },
  { category: "makeup", vi: "Trang điểm cô dâu", en: "Bridal makeup" },
  { category: "video", vi: "Quay phim & chụp phóng sự ngày cưới", en: "Wedding day video & photos" },
  { category: "music", vi: "MC & ban nhạc", en: "MC & band" },
  { category: "car", vi: "Xe hoa", en: "Wedding car" },
  { category: "invite", vi: "Quà cảm ơn khách mời", en: "Guest favors" },
  { category: "honeymoon", vi: "Trăng mật", en: "Honeymoon" },
];

/** Đọc số tiền người dùng gõ: "15.000.000", "15tr", "1,5 tỷ", "500k" */
export function parseMoney(text: string): number {
  const s = text.trim().toLowerCase().replace(/\s+/g, "");
  if (!s) return 0;
  const m = /^([\d.,]+)(k|ng|nghìn|ngàn|tr|triệu|trieu|m|tỷ|ty|tỉ|ti|b)?đ?$/.exec(s);
  if (!m) return 0;
  const unit = m[2];
  let num = m[1];
  if (unit) {
    // Có đơn vị: dấu phẩy / chấm cuối là phần thập phân ("1,5tr", "2.5 tỷ")
    num = num.replace(/[.,](?=\d{1,2}$)/, "#").replace(/[.,]/g, "").replace("#", ".");
  } else num = num.replace(/[.,]/g, "");
  const v = Number(num);
  if (!Number.isFinite(v)) return 0;
  const k = !unit ? 1 : /^(k|ng|nghìn|ngàn)$/.test(unit) ? 1e3 : /^(tr|triệu|trieu|m)$/.test(unit) ? 1e6 : 1e9;
  return cleanAmount(v * k);
}

/** "15.000.000" (không có đơn vị) cho ô nhập */
export const groupDigits = (n: number) => (n ? n.toLocaleString("vi-VN") : "");
