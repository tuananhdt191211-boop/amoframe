import { describe, expect, it } from "vitest";
import { fitSize, swipeTarget } from "@/lib/photo-stage";

describe("swipeTarget", () => {
  const W = 390;
  it("chuyển ảnh khi kéo quá 1/4 khung hoặc vuốt nhanh", () => {
    expect(swipeTarget(3, 10, -120, 0, W)).toBe(4);
    expect(swipeTarget(3, 10, 120, 0, W)).toBe(2);
    expect(swipeTarget(3, 10, -40, -0.8, W)).toBe(4);
  });
  it("đứng yên khi kéo ngắn, hoặc kéo xa rồi quẹt ngược lại", () => {
    expect(swipeTarget(3, 10, -60, -0.1, W)).toBe(3);
    expect(swipeTarget(3, 10, -200, 0.8, W)).toBe(3);
  });
  it("không vượt ra ngoài đầu và cuối album", () => {
    expect(swipeTarget(0, 10, 200, 1, W)).toBe(0);
    expect(swipeTarget(9, 10, -200, -1, W)).toBe(9);
  });
});

it("fitSize giữ tỉ lệ và vừa khung", () => {
  expect(fitSize(1200, 1800, 390, 664)).toEqual({ w: 390, h: 585 });
  expect(fitSize(1800, 1200, 390, 664)).toEqual({ w: 390, h: 260 });
});
