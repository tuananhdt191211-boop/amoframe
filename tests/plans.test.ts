import { describe, expect, it } from "vitest";
import { PLANS, isPaid, nextPlanFor, upgradePrice, upgradesFrom } from "@/lib/plans";

describe("upgradePrice: nâng gói chỉ trả phần chênh lệch", () => {
  it("từ dùng thử trả đủ giá gói mới", () => {
    expect(upgradePrice("FREE", "PREMIUM")).toBe(PLANS.PREMIUM.price);
    expect(upgradePrice("FREE", "VIP")).toBe(PLANS.VIP.price);
  });

  it("Premium lên VIP trả đúng hiệu hai giá", () => {
    expect(upgradePrice("PREMIUM", "VIP")).toBe(PLANS.VIP.price - PLANS.PREMIUM.price);
    expect(upgradePrice("PREMIUM", "VIP")).toBe(110_000);
  });

  it("không bao giờ ra số âm (hạ gói hoặc cùng gói)", () => {
    expect(upgradePrice("VIP", "PREMIUM")).toBe(0);
    expect(upgradePrice("VIP", "VIP")).toBe(0);
  });

  it("giá các gói đúng bảng giá đã công bố", () => {
    expect(PLANS.FREE.price).toBe(0);
    expect(PLANS.PREMIUM.price).toBe(89_000);
    expect(PLANS.VIP.price).toBe(199_000);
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
