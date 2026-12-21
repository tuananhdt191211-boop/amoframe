import { describe, expect, it } from "vitest";
import { isBot, pathGroup } from "@/lib/analytics";
import { isNoise, normalize } from "@/lib/error-log";

describe("nhóm trang trong thống kê truy cập", () => {
  it.each([
    ["/", "/"],
    ["/?utm=x", "/"],
    ["/en", "/"],
    ["/en/templates", "/templates"],
    ["/templates/123", "/templates/*"],
    ["/invite/an-binh?ben=nha-trai", "/invite/*"],
    ["/dashboard/abc/slideshow", "/dashboard"],
    ["/studio/minh/album-1", "/studio/*"],
    ["/moments", "/moments"],
  ])("%s → %s", (raw, group) => {
    expect(pathGroup(raw)).toBe(group);
  });

  it("bỏ admin, api, file nội bộ và đường dẫn lạ", () => {
    for (const p of ["/admin", "/admin/orders", "/api/thong-ke", "/_next/static/x.js", "http://x.com/", "/" + "a".repeat(400)]) {
      expect(pathGroup(p)).toBeNull();
    }
  });

  it("nhận ra bot nhưng không chặn trình duyệt trong app Zalo / Facebook", () => {
    expect(isBot(null)).toBe(true);
    expect(isBot("Googlebot/2.1 (+http://www.google.com/bot.html)")).toBe(true);
    expect(isBot("Mozilla/5.0 HeadlessChrome/120")).toBe(true);
    expect(isBot("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Zalo iOS/604 ZaloTheme/light ZaloLanguage/vi")).toBe(false);
    expect(isBot("Mozilla/5.0 (Linux; Android 14) Chrome/120 Mobile [FBAN/EMA;FBAV/400.0]")).toBe(false);
  });
});

describe("gộp lỗi giống nhau", () => {
  it("lỗi chỉ khác số / mã gộp cùng một dòng", () => {
    expect(normalize("Order cmxkkrueu0000kl6h not found (id 123)")).toBe(normalize("Order cmab99ff0000zz11 not found (id 98765)"));
    expect(normalize("Timeout after 3000ms")).toBe(normalize("Timeout after 12000ms"));
  });

  it("lỗi khác nội dung thì khác dòng", () => {
    expect(normalize("Cannot read properties of undefined (reading 'slug')")).not.toBe(normalize("Cannot read properties of undefined (reading 'plan')"));
  });

  it("bỏ qua lỗi do trình duyệt / tiện ích", () => {
    expect(isNoise({ message: "ResizeObserver loop completed with undelivered notifications." })).toBe(true);
    expect(isNoise({ message: "Script error." })).toBe(true);
    expect(isNoise({ message: "x is undefined", stack: "at chrome-extension://abc/content.js:1:1" })).toBe(true);
    expect(isNoise({ message: "Cannot read properties of null (reading 'plan')" })).toBe(false);
  });
});
