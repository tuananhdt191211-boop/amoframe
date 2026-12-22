import { describe, expect, it } from "vitest";
import { bookingDue, byCategory, byMonth, depositMonth, monthOf, nameKey, phoneKey } from "@/lib/studio-finance-rules";

const booking = { status: "CONFIRMED", priceVnd: 10_000_000, depositVnd: 3_000_000, depositPaid: false, hasContract: false };

describe("công nợ của lịch chưa có hợp đồng", () => {
  it("chưa nhận cọc: nợ cả giá", () => expect(bookingDue(booking)).toBe(10_000_000));
  it("đã nhận cọc: nợ phần còn lại", () => expect(bookingDue({ ...booking, depositPaid: true })).toBe(7_000_000));
  it("trừ cả các khoản thu tự ghi gắn vào lịch, không âm", () => {
    expect(bookingDue({ ...booking, depositPaid: true }, 5_000_000)).toBe(2_000_000);
    expect(bookingDue({ ...booking, depositPaid: true }, 9_000_000)).toBe(0);
  });
  it("cọc lớn hơn giá không làm âm", () => expect(bookingDue({ ...booking, depositVnd: 12_000_000, depositPaid: true })).toBe(0));
  it("lịch có hợp đồng, đã hủy, còn chờ xác nhận hoặc không có giá: không tính nợ", () => {
    expect(bookingDue({ ...booking, hasContract: true })).toBe(0);
    expect(bookingDue({ ...booking, status: "CANCELLED" })).toBe(0);
    expect(bookingDue({ ...booking, status: "REQUEST" })).toBe(0);
    expect(bookingDue({ ...booking, priceVnd: null })).toBe(0);
  });
  it("lịch đã xong vẫn còn nợ nếu chưa thu", () => expect(bookingDue({ ...booking, status: "DONE" })).toBe(10_000_000));
});

describe("cọc lịch tính vào tháng nhận (giờ Việt Nam)", () => {
  const paidAt = new Date("2026-11-30T18:30:00Z"); // 01:30 sáng 1/12 giờ VN
  it("theo ngày giờ Việt Nam", () => {
    expect(monthOf(paidAt)).toBe("2026-12");
    expect(depositMonth({ depositPaid: true, depositPaidAt: paidAt, depositVnd: 1, hasContract: false })).toBe("2026-12");
  });
  it("chưa nhận, không rõ ngày, không có tiền hoặc lịch có hợp đồng: không tính", () => {
    expect(depositMonth({ depositPaid: false, depositPaidAt: paidAt, depositVnd: 1, hasContract: false })).toBeNull();
    expect(depositMonth({ depositPaid: true, depositPaidAt: null, depositVnd: 1, hasContract: false })).toBeNull();
    expect(depositMonth({ depositPaid: true, depositPaidAt: paidAt, depositVnd: null, hasContract: false })).toBeNull();
    expect(depositMonth({ depositPaid: true, depositPaidAt: paidAt, depositVnd: 1, hasContract: true })).toBeNull();
  });
});

describe("cộng theo tháng và hạng mục", () => {
  const rows = [
    { month: "2026-11", kind: "in" as const, amount: 5, category: "show" },
    { month: "2026-12", kind: "in" as const, amount: 10, category: "show" },
    { month: "2026-12", kind: "out" as const, amount: 3, category: "staff" },
    { month: "2026-12", kind: "out" as const, amount: 4, category: "travel" },
    { month: "2026-12", kind: "out" as const, amount: 2, category: "staff" },
    { month: "2025-01", kind: "in" as const, amount: 99 },
  ];
  it("đủ mọi tháng (kể cả tháng trống), bỏ tháng ngoài khoảng, lãi = thu − chi", () => {
    expect(byMonth(rows, ["2026-10", "2026-11", "2026-12"])).toEqual([
      { month: "2026-10", in: 0, out: 0, profit: 0 },
      { month: "2026-11", in: 5, out: 0, profit: 5 },
      { month: "2026-12", in: 10, out: 9, profit: 1 },
    ]);
  });
  it("hạng mục chi lớn trước", () => {
    expect(byCategory(rows, "out")).toEqual([
      { category: "staff", amount: 5 },
      { category: "travel", amount: 4 },
    ]);
  });
});

describe("so khớp khách", () => {
  it("số điện thoại: chỉ chữ số, +84 / 84 về 0, quá ngắn bỏ", () => {
    expect(phoneKey("0912 345 678")).toBe("0912345678");
    expect(phoneKey("+84 912-345-678")).toBe("0912345678");
    expect(phoneKey("84912345678")).toBe("0912345678");
    expect(phoneKey("123")).toBeNull();
    expect(phoneKey(null)).toBeNull();
  });
  it("tên: không phân biệt hoa thường, bỏ dấu cách thừa", () => {
    expect(nameKey("  Anh  TUẤN ")).toBe(nameKey("anh tuấn"));
  });
});

describe("gõ số tiền tắt", async () => {
  const { parseMoney } = await import("@/lib/booking");
  it("1tr5, 2tr25, 1m2, 500k, 8.000.000", () => {
    expect(parseMoney("1tr5")).toBe(1_500_000);
    expect(parseMoney("2tr25")).toBe(2_250_000);
    expect(parseMoney("1m2")).toBe(1_200_000);
    expect(parseMoney("3tr")).toBe(3_000_000);
    expect(parseMoney("500k")).toBe(500_000);
    expect(parseMoney("8.000.000đ")).toBe(8_000_000);
    expect(parseMoney("1tr5k")).toBeNaN();
  });
});
