import { describe, expect, it } from "vitest";
import { ORDER_PREFIX, ORDER_TTL_MS, findOrderCode, isOrderExpired, newOrderCode } from "@/lib/payments";

describe("mã đơn trong nội dung chuyển khoản", () => {
  it("mã mới đúng dạng và không có ký tự dễ nhầm", () => {
    for (let i = 0; i < 200; i++) {
      const code = newOrderCode();
      expect(code).toMatch(new RegExp(`^${ORDER_PREFIX}[A-Z2-9]{6}$`));
      expect(code.slice(3)).not.toMatch(/[01OIL]/);
    }
  });

  it("tìm được mã khi ngân hàng chèn chữ, dấu cách, dấu gạch, chữ thường", () => {
    expect(findOrderCode("MBVCB.123456.WDLABC234.CT tu 0123")).toBe("WDLABC234");
    expect(findOrderCode("chuyen tien wdlabc234 cam on")).toBe("WDLABC234");
    expect(findOrderCode("WDL-ABC-234")).toBe("WDLABC234");
    expect(findOrderCode("W D L A B C 2 3 4")).toBe("WDLABC234");
  });

  it("không nhận nhầm mã đơn Studio / Gems hay nội dung không có mã", () => {
    expect(findOrderCode("WDSABC234")).toBeNull();
    expect(findOrderCode("WDGABC234")).toBeNull();
    expect(findOrderCode("tien mung cuoi")).toBeNull();
    expect(findOrderCode("WDLAB0234")).toBeNull();
  });

  it("đơn quá 3 ngày thì hết hạn", () => {
    expect(isOrderExpired(new Date(Date.now() - ORDER_TTL_MS - 60_000))).toBe(true);
    expect(isOrderExpired(new Date(Date.now() - ORDER_TTL_MS + 60_000))).toBe(false);
  });
});
