import { describe, expect, it } from "vitest";
import { budgetTotals, parseMoney, payStatus, remainingOf, type BudgetItemData } from "@/lib/budget";
import { cleanGoldChi, foldName, formatChi, giftStats, type GiftData } from "@/lib/gifts";

const cost = (amount: number, paid: number[], extra: Partial<BudgetItemData> = {}): BudgetItemData => ({
  id: Math.random().toString(36),
  kind: "EXPENSE",
  category: "venue",
  title: "x",
  amount,
  planned: null,
  payments: paid.map((a) => ({ a, d: "2026-12-01" })),
  dueOn: null,
  side: "both",
  vendor: null,
  note: null,
  sortOrder: 0,
  ...extra,
});
const income = (amount: number): BudgetItemData => ({ ...cost(amount, []), kind: "INCOME", category: "family" });
const gift = (amount: number, extra: Partial<GiftData> = {}): GiftData => ({
  id: Math.random().toString(36),
  name: "x",
  amount,
  side: "both",
  group: null,
  method: "cash",
  goldChi: null,
  item: null,
  note: null,
  returned: false,
  createdAt: "2026-12-21T00:00:00.000Z",
  ...extra,
});

describe("parseMoney: cách gõ tiền của người Việt", () => {
  it("hiểu tr, k, tỷ và dấu chấm nghìn", () => {
    expect(parseMoney("15.000.000")).toBe(15_000_000);
    expect(parseMoney("15tr")).toBe(15_000_000);
    expect(parseMoney("1,5tr")).toBe(1_500_000);
    expect(parseMoney("500k")).toBe(500_000);
    expect(parseMoney("1,2 tỷ")).toBe(1_200_000_000);
    expect(parseMoney("120 triệu")).toBe(120_000_000);
    expect(parseMoney("abc")).toBe(0);
  });
  it("chặn ở mức tối đa", () => {
    expect(parseMoney("2.5 tỷ")).toBe(2_000_000_000);
  });
});

describe("trạng thái khoản chi", () => {
  it("chưa có giá / chưa trả / đã cọc / trả đủ", () => {
    expect(payStatus(cost(0, []))).toBe("unpriced");
    expect(payStatus(cost(10_000_000, []))).toBe("unpaid");
    expect(payStatus(cost(10_000_000, [3_000_000]))).toBe("deposit");
    expect(payStatus(cost(10_000_000, [3_000_000, 7_000_000]))).toBe("paid");
    expect(remainingOf(cost(10_000_000, [3_000_000]))).toBe(7_000_000);
  });
});

describe("budgetTotals: tiền có sẵn + thu (gồm tiền mừng) − chi", () => {
  const items = [cost(180_000_000, [50_000_000]), cost(25_000_000, [25_000_000]), income(100_000_000)];
  it("không có tiền có sẵn, không có tiền mừng", () => {
    const t = budgetTotals(items);
    expect(t.income).toBe(100_000_000);
    expect(t.expense).toBe(205_000_000);
    expect(t.paid).toBe(75_000_000);
    expect(t.remaining).toBe(130_000_000);
    expect(t.cash).toBe(25_000_000);
    expect(t.balance).toBe(-105_000_000);
  });
  it("tiền có sẵn và sổ tiền mừng được tính vào", () => {
    const t = budgetTotals(items, 250_000_000, 38_100_000);
    expect(t.gifts).toBe(38_100_000);
    expect(t.income).toBe(138_100_000);
    expect(t.cash).toBe(250_000_000 + 138_100_000 - 75_000_000);
    expect(t.balance).toBe(250_000_000 + 138_100_000 - 205_000_000);
  });
});

describe("giftStats: thống kê sổ tiền mừng", () => {
  const list = [
    gift(500_000, { side: "groom", group: "Bạn bè" }),
    gift(500_000, { side: "bride", group: "Bạn bè", returned: true }),
    gift(2_000_000, { side: "bride", group: "Họ hàng", method: "transfer" }),
    gift(0, { method: "gift", note: "Bộ chăn ga" }),
  ];
  const s = giftStats(list);
  it("tổng, số phong bì, trung bình bỏ qua dòng 0đ", () => {
    expect(s.total).toBe(3_000_000);
    expect(s.count).toBe(4);
    expect(s.average).toBe(1_000_000);
    expect(s.returned).toBe(1);
  });
  it("theo bên, quan hệ, mức mừng, hình thức", () => {
    expect(s.bySide.bride).toEqual({ amount: 2_500_000, count: 2 });
    expect(s.bySide.groom).toEqual({ amount: 500_000, count: 1 });
    expect(s.byGroup[0]).toEqual({ group: "Họ hàng", amount: 2_000_000, count: 1 });
    expect(s.levels[0]).toEqual({ amount: 500_000, count: 2 });
    expect(s.byMethod.transfer).toEqual({ amount: 2_000_000, count: 1 });
  });
  it("tìm tên không dấu", () => {
    expect(foldName("Cô Lan Đặng")).toBe("co lan dang");
  });
});

describe("vàng và quà trong sổ tiền mừng", () => {
  it("cộng số chỉ vàng, tách tiền thật khỏi giá trị ước tính, liệt kê món", () => {
    const s = giftStats([
      gift(500_000),
      gift(1_000_000, { method: "transfer" }),
      gift(8_000_000, { method: "gold", goldChi: 1, item: "Nhẫn 9999" }),
      gift(0, { method: "gold", goldChi: 0.5 }),
      gift(0, { method: "gift", item: "Bộ nồi" }),
    ]);
    expect(s.money).toBe(1_500_000);
    expect(s.goldChi).toBe(1.5);
    expect(s.total).toBe(9_500_000);
    expect(s.items.map((i) => i.item || i.goldChi)).toEqual(["Nhẫn 9999", 0.5, "Bộ nồi"]);
  });
  it("làm sạch và hiện số chỉ", () => {
    expect(cleanGoldChi(1.234)).toBe(1.23);
    expect(cleanGoldChi(-1)).toBeNull();
    expect(cleanGoldChi("2")).toBeNull();
    expect(formatChi(1.5)).toBe("1,5 chỉ");
    expect(formatChi(10)).toBe("1 cây");
    expect(formatChi(12)).toBe("1 cây 2 chỉ");
  });
});
