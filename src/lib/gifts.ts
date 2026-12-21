import type { MenuIconName } from "@/components/MenuIcon";
import { MAX_AMOUNT, isSide, type BudgetSide } from "@/lib/budget";

/**
 * Sổ tiền mừng cưới (tab "Tiền mừng" của /dashboard/budget, `?so=tien-mung`): của tài khoản, không của từng thiệp.
 * Vàng ghi số chỉ (`goldChi`) + loại (`item`), quà ghi tên món (`item`); `amount` của vàng / quà là giá trị ước tính, không bắt buộc.
 * Dùng chung cho server action (làm sạch) và giao diện (thống kê). Khóa hình thức được lưu trong DB: không đổi tên.
 */

/** Hai cuốn sổ trong trang /dashboard/budget; `?so=tien-mung` mở thẳng sổ tiền mừng */
export type Book = "budget" | "gifts";
export const BOOK_PARAM = "so";
export const GIFTS_BOOK = "tien-mung";

export const GIFT_METHODS = {
  cash: { vi: "Tiền mặt", en: "Cash", icon: "wallet" },
  transfer: { vi: "Chuyển khoản", en: "Bank transfer", icon: "bank" },
  gold: { vi: "Vàng", en: "Gold", icon: "ring" },
  gift: { vi: "Quà / hiện vật", en: "Gift", icon: "gift" },
} as const satisfies Record<string, { vi: string; en: string; icon: MenuIconName }>;
export type GiftMethod = keyof typeof GIFT_METHODS;
export const isGiftMethod = (v: unknown): v is GiftMethod => typeof v === "string" && Object.hasOwn(GIFT_METHODS, v);

/** Gợi ý quan hệ (khách vẫn tự gõ được nhóm khác) */
export const GIFT_GROUPS: { vi: string; en: string }[] = [
  { vi: "Họ hàng", en: "Relatives" },
  { vi: "Bạn bè", en: "Friends" },
  { vi: "Đồng nghiệp", en: "Colleagues" },
  { vi: "Hàng xóm", en: "Neighbours" },
  { vi: "Bạn bố mẹ", en: "Parents' friends" },
  { vi: "Đối tác", en: "Business" },
];

/** Mức mừng hay gặp: nút bấm nhanh khi ghi */
export const GIFT_PRESETS = [200_000, 300_000, 500_000, 1_000_000, 2_000_000, 5_000_000];

export const MAX_GIFTS = 3000;
export const GIFT_NAME_MAX = 120;
export const GIFT_GROUP_MAX = 40;
export const GIFT_NOTE_MAX = 300;
export const GIFT_ITEM_MAX = 80;
/** Số chỉ tối đa một dòng (100 cây) */
export const GOLD_CHI_MAX = 1000;
/** Nút chọn nhanh số chỉ vàng */
export const GOLD_PRESETS = [0.5, 1, 2, 3, 5, 10];

/** Số chỉ hợp lệ: số dương, làm tròn 2 chữ số (nửa chỉ, 1,25 chỉ); còn lại null */
export const cleanGoldChi = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.min(GOLD_CHI_MAX, Math.round(v * 100) / 100) : null);

/** "1,5 chỉ" · "1 cây 2 chỉ" (10 chỉ = 1 cây / lượng) */
export function formatChi(chi: number, lang: "vi" | "en" = "vi") {
  const n = (x: number) => x.toLocaleString(lang === "en" ? "en-US" : "vi-VN", { maximumFractionDigits: 2 });
  if (lang === "en") return `${n(chi)} chỉ`;
  if (chi >= 10) {
    const cay = Math.floor(chi / 10);
    const rest = Math.round((chi - cay * 10) * 100) / 100;
    return rest ? `${cay} cây ${n(rest)} chỉ` : `${cay} cây`;
  }
  return `${n(chi)} chỉ`;
}

export type GiftData = {
  id: string;
  name: string;
  amount: number;
  side: BudgetSide;
  group: string | null;
  method: GiftMethod;
  /** Số chỉ vàng (chỉ với method = gold) */
  goldChi: number | null;
  /** Loại vàng / tên món quà */
  item: string | null;
  note: string | null;
  returned: boolean;
  /** ISO, để sắp xếp "mới ghi" */
  createdAt: string;
};

export const GIFT_SELECT = { id: true, name: true, amount: true, side: true, group: true, method: true, goldChi: true, item: true, note: true, returned: true, createdAt: true } as const;

export function toGift(row: { id: string; name: string; amount: number; side: string; group: string | null; method: string; goldChi: number | null; item: string | null; note: string | null; returned: boolean; createdAt: Date }): GiftData {
  return {
    id: row.id,
    name: row.name,
    amount: Math.max(0, Math.min(MAX_AMOUNT, row.amount)),
    side: isSide(row.side) ? row.side : "both",
    group: row.group,
    method: isGiftMethod(row.method) ? row.method : "cash",
    goldChi: row.goldChi,
    item: row.item,
    note: row.note,
    returned: row.returned,
    createdAt: row.createdAt.toISOString(),
  };
}

export type GiftStats = {
  total: number;
  count: number;
  /** Trung bình mỗi người (bỏ qua dòng 0đ) */
  average: number;
  bySide: Record<BudgetSide, { amount: number; count: number }>;
  /** Theo quan hệ, nhiều tiền nhất trước; "" = chưa ghi quan hệ */
  byGroup: { group: string; amount: number; count: number }[];
  byMethod: Record<GiftMethod, { amount: number; count: number }>;
  /** Mức mừng phổ biến: số người mừng đúng mức đó, nhiều người nhất trước */
  levels: { amount: number; count: number }[];
  returned: number;
  /** Tiền mặt + chuyển khoản (tiền thật nhận được) */
  money: number;
  /** Tổng số chỉ vàng */
  goldChi: number;
  /** Các món quà / loại vàng đã ghi (để liệt kê) */
  items: { name: string; item: string; method: GiftMethod; goldChi: number | null }[];
};

export function giftStats(list: GiftData[]): GiftStats {
  const s: GiftStats = {
    total: 0,
    count: list.length,
    average: 0,
    bySide: { both: { amount: 0, count: 0 }, groom: { amount: 0, count: 0 }, bride: { amount: 0, count: 0 } },
    byGroup: [],
    byMethod: { cash: { amount: 0, count: 0 }, transfer: { amount: 0, count: 0 }, gold: { amount: 0, count: 0 }, gift: { amount: 0, count: 0 } },
    levels: [],
    returned: 0,
    money: 0,
    goldChi: 0,
    items: [],
  };
  const groups = new Map<string, { amount: number; count: number }>();
  const levels = new Map<number, number>();
  let priced = 0;
  for (const g of list) {
    s.total += g.amount;
    if (g.amount > 0) {
      priced += 1;
      levels.set(g.amount, (levels.get(g.amount) ?? 0) + 1);
    }
    s.bySide[g.side].amount += g.amount;
    s.bySide[g.side].count += 1;
    s.byMethod[g.method].amount += g.amount;
    s.byMethod[g.method].count += 1;
    const key = g.group?.trim() ?? "";
    const cur = groups.get(key) ?? { amount: 0, count: 0 };
    groups.set(key, { amount: cur.amount + g.amount, count: cur.count + 1 });
    if (g.returned) s.returned += 1;
    if (g.method === "cash" || g.method === "transfer") s.money += g.amount;
    if (g.method === "gold" && g.goldChi) s.goldChi += g.goldChi;
    if ((g.method === "gold" || g.method === "gift") && (g.item || g.goldChi)) s.items.push({ name: g.name, item: g.item ?? "", method: g.method, goldChi: g.goldChi });
  }
  s.goldChi = Math.round(s.goldChi * 100) / 100;
  s.average = priced ? Math.round(s.total / priced) : 0;
  s.byGroup = [...groups].map(([group, v]) => ({ group, ...v })).sort((a, b) => b.amount - a.amount || b.count - a.count);
  s.levels = [...levels].map(([amount, count]) => ({ amount, count })).sort((a, b) => b.count - a.count || b.amount - a.amount);
  return s;
}

/** So khớp tên không dấu, không phân biệt hoa thường ("lan" tìm ra "Cô Lan") */
export function foldName(s: string) {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "d").toLowerCase().trim();
}
