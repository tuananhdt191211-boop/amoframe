import { describe, expect, it } from "vitest";
import { PLANS } from "@/lib/plans";
import { TRIAL_FROM, daysLeft, isExpired, onlineUntil } from "@/lib/wedding-access";

const DAY = 86_400_000;
const at = (s: string) => new Date(`${s}+07:00`);

describe("hạn hiển thị thiệp theo gói", () => {
  const createdAt = at("2027-01-05T10:00:00");
  const eventDate = at("2027-03-01T17:00:00");

  it("dùng thử khóa link sau trialDays ngày kể từ lúc tạo", () => {
    const until = onlineUntil({ plan: "FREE", createdAt, eventDate })!;
    expect(until.getTime()).toBe(createdAt.getTime() + PLANS.FREE.trialDays! * DAY);
    expect(isExpired({ plan: "FREE", createdAt, eventDate }, until.getTime() - 1)).toBe(false);
    expect(isExpired({ plan: "FREE", createdAt, eventDate }, until.getTime())).toBe(true);
  });

  it("thiệp miễn phí tạo trước ngày áp dụng được tính dùng thử từ TRIAL_FROM", () => {
    const old = { plan: "FREE" as const, createdAt: at("2026-06-01T08:00:00"), eventDate };
    expect(onlineUntil(old)!.getTime()).toBe(TRIAL_FROM.getTime() + PLANS.FREE.trialDays! * DAY);
  });

  it("Premium hiện tới keepDaysAfterWedding ngày sau ngày cưới", () => {
    const until = onlineUntil({ plan: "PREMIUM", createdAt, eventDate })!;
    expect(until.getTime()).toBe(eventDate.getTime() + PLANS.PREMIUM.keepDaysAfterWedding! * DAY);
    expect(PLANS.PREMIUM.keepDaysAfterWedding).toBe(365);
  });

  it("VIP không bao giờ hết hạn", () => {
    const w = { plan: "VIP" as const, createdAt, eventDate };
    expect(onlineUntil(w)).toBeNull();
    expect(isExpired(w, eventDate.getTime() + 50 * 365 * DAY)).toBe(false);
    expect(daysLeft(w)).toBeNull();
  });

  it("nâng gói mở lại thiệp đã khóa (hạn chỉ đọc gói hiện tại)", () => {
    const later = createdAt.getTime() + 30 * DAY;
    expect(isExpired({ plan: "FREE", createdAt, eventDate }, later)).toBe(true);
    expect(isExpired({ plan: "PREMIUM", createdAt, eventDate }, later)).toBe(false);
  });

  it("daysLeft làm tròn lên và không âm", () => {
    const w = { plan: "FREE" as const, createdAt, eventDate };
    const until = onlineUntil(w)!.getTime();
    expect(daysLeft(w, until - DAY - 1)).toBe(2);
    expect(daysLeft(w, until - 1)).toBe(1);
    expect(daysLeft(w, until + 5 * DAY)).toBe(0);
  });
});
