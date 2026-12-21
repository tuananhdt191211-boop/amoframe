import { describe, expect, it } from "vitest";
import { REVIEW_EDIT_DAYS, REVIEW_TOKEN_RE, canEditReview, summarize } from "@/lib/studio-review-rules";

describe("đánh giá từ khách", () => {
  it("lời mời chưa gửi luôn sửa được", () => {
    expect(canEditReview(null)).toBe(true);
  });

  it(`sửa được trong ${REVIEW_EDIT_DAYS} ngày sau khi gửi, quá hạn thì khóa`, () => {
    const sent = new Date("2026-12-01T10:00:00Z");
    expect(canEditReview(sent, new Date("2026-12-30T09:59:00Z"))).toBe(true);
    expect(canEditReview(sent, new Date("2026-12-31T10:00:00Z"))).toBe(false);
  });

  it("điểm trung bình làm tròn 1 chữ số, không có đánh giá thì 0", () => {
    expect(summarize([])).toEqual({ count: 0, average: 0 });
    expect(summarize([5, 4, 4])).toEqual({ count: 3, average: 4.3 });
    expect(summarize([5, 5, 5, 4])).toEqual({ count: 4, average: 4.8 });
  });

  it("khóa link: chỉ ký tự base64url, đủ dài", () => {
    expect(REVIEW_TOKEN_RE.test("abcDEF123_-abcDEF123_-ab")).toBe(true);
    expect(REVIEW_TOKEN_RE.test("short")).toBe(false);
    expect(REVIEW_TOKEN_RE.test("abcDEF123_-abcDEF123/../x")).toBe(false);
  });
});
