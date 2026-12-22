import { describe, expect, it } from "vitest";
import { DEFAULT_PLAN_PRICES as P, PLANS, isPaid, limitMessage, nextPlanFor, parsePlanPrices, planPriceErrors, upgradePrice, upgradesFrom } from "@/lib/plans";

describe("upgradePrice: nâng gói chỉ trả phần chênh lệch", () => {
  it("từ dùng thử trả đủ giá gói mới", () => {
    expect(upgradePrice(P, "FREE", "PREMIUM")).toBe(P.PREMIUM);
    expect(upgradePrice(P, "FREE", "VIP")).toBe(P.VIP);
  });

  it("Premium lên VIP trả đúng hiệu hai giá", () => {
    expect(upgradePrice(P, "PREMIUM", "VIP")).toBe(P.VIP - P.PREMIUM);
    expect(upgradePrice(P, "PREMIUM", "VIP")).toBe(110_000);
  });

  it("không bao giờ ra số âm (hạ gói hoặc cùng gói)", () => {
    expect(upgradePrice(P, "VIP", "PREMIUM")).toBe(0);
    expect(upgradePrice(P, "VIP", "VIP")).toBe(0);
  });

  it("giá các gói đúng bảng giá đã công bố", () => {
    expect(P.FREE).toBe(0);
    expect(P.PREMIUM).toBe(89_000);
    expect(P.VIP).toBe(199_000);
  });
});

describe("upgradesFrom / nextPlanFor / isPaid", () => {
  it("chỉ gợi ý gói cao hơn", () => {
    expect(upgradesFrom("FREE")).toEqual(["PREMIUM", "VIP"]);
    expect(upgradesFrom("PREMIUM")).toEqual(["VIP"]);
    expect(upgradesFrom("VIP")).toEqual([]);
  });

  it("gói kế tiếp có giới hạn ảnh / nhạc cao hơn", () => {
    expect(nextPlanFor("FREE", "maxPhotos")).toBe("PREMIUM");
    expect(nextPlanFor("PREMIUM", "maxPhotos")).toBe("VIP");
    expect(nextPlanFor("VIP", "maxPhotos")).toBeNull();
  });

  it("giới hạn tăng dần theo hạng gói", () => {
    expect(PLANS.FREE.maxPhotos).toBeLessThan(PLANS.PREMIUM.maxPhotos);
    expect(PLANS.PREMIUM.maxPhotos).toBeLessThan(PLANS.VIP.maxPhotos);
    expect(PLANS.FREE.maxTracks).toBeLessThanOrEqual(PLANS.PREMIUM.maxTracks);
    expect(PLANS.PREMIUM.maxTracks).toBeLessThan(PLANS.VIP.maxTracks);
  });

  it("chỉ gói có giá mới là gói trả phí", () => {
    expect(isPaid("FREE")).toBe(false);
    expect(isPaid("PREMIUM")).toBe(true);
    expect(isPaid("VIP")).toBe(true);
  });
});

describe("giá gói do admin đặt", () => {
  it("nâng gói tính theo giá đang bán", () => {
    const prices = { FREE: 0, PREMIUM: 129_000, VIP: 299_000 };
    expect(upgradePrice(prices, "FREE", "PREMIUM")).toBe(129_000);
    expect(upgradePrice(prices, "PREMIUM", "VIP")).toBe(170_000);
    expect(limitMessage(prices, "FREE", "maxPhotos", "photos")).toContain("129.000đ");
  });

  it("chưa đặt thì dùng giá gốc", () => {
    expect(parsePlanPrices({ PREMIUM: "", VIP: "" })).toEqual(P);
    expect(parsePlanPrices({ PREMIUM: "99000", VIP: "" })).toEqual({ FREE: 0, PREMIUM: 99_000, VIP: 199_000 });
  });

  it("giá lưu bị hỏng thì quay về cả bộ giá gốc", () => {
    expect(parsePlanPrices({ PREMIUM: "abc", VIP: "299000" })).toEqual(P);
    expect(parsePlanPrices({ PREMIUM: "299000", VIP: "199000" })).toEqual(P);
  });

  it("từ chối giá ngoài khoảng, lẻ nghìn, VIP không cao hơn Premium", () => {
    expect(planPriceErrors({ PREMIUM: 99_000, VIP: 249_000 })).toEqual({});
    expect(planPriceErrors({ PREMIUM: 0, VIP: 249_000 }).PREMIUM).toBeTruthy();
    expect(planPriceErrors({ PREMIUM: NaN, VIP: 249_000 }).PREMIUM).toBeTruthy();
    expect(planPriceErrors({ PREMIUM: 99_500, VIP: 249_000 }).PREMIUM).toBeTruthy();
    expect(planPriceErrors({ PREMIUM: 99_000, VIP: 20_000_000 }).VIP).toBeTruthy();
    expect(planPriceErrors({ PREMIUM: 199_000, VIP: 199_000 }).VIP).toBeTruthy();
  });
});
