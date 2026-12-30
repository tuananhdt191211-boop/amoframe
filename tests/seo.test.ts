import fs from "node:fs";
import { describe, expect, it, vi } from "vitest";

// next/font không chạy trong Vitest: thay mọi phông của mẫu thiệp bằng tên lớp
vi.mock("@/templates/fonts", () => {
  const src = fs.readFileSync("src/templates/fonts.ts", "utf8");
  const names = [...src.matchAll(/export (?:const (\w+)|\{([^}]*)\})/g)].flatMap(([, one, list]) => (one ? [one] : list.split(",").map((x) => x.trim().split(/\s+as\s+/).pop()!)));
  return Object.fromEntries(names.filter(Boolean).map((k) => [k, { className: k, variable: k }]));
});

import { articleLd, clip, ldJson, pageMeta, parseVerification } from "@/lib/seo";
import { STYLE_PAGES, inStyle } from "@/lib/template-styles";
import { CATEGORY_LABEL, TEMPLATES, categoryOf } from "@/templates";

describe("parseVerification", () => {
  it("nhận cả thẻ meta lẫn riêng phần mã", () => {
    expect(parseVerification('<meta name="google-site-verification" content="abcDEF_123-456789" />')).toBe("abcDEF_123-456789");
    expect(parseVerification("  abcDEF_123-456789 ")).toBe("abcDEF_123-456789");
    expect(parseVerification("")).toBe("");
  });
  it("từ chối nội dung khác", () => {
    expect(parseVerification("<script>alert(1)</script>")).toBeNull();
    expect(parseVerification('<meta name="x" content="a b">')).toBeNull();
  });
});

describe("dữ liệu cấu trúc", () => {
  it("chữ người dùng nhập không đóng được thẻ script", () => {
    const out = ldJson([articleLd({ title: "</script><script>x", description: "d", path: "/blog/a", updated: new Date(0), author: "A" })]);
    expect(out).not.toContain("<");
    expect(JSON.parse(out)["@graph"][0].headline).toBe("</script><script>x");
  });
});

describe("pageMeta", () => {
  it("canonical và og:url cùng một địa chỉ", () => {
    const m = pageMeta("/vendors", { title: "T", description: "D" });
    expect(m.alternates?.canonical).toBe("/vendors");
    expect(m.openGraph).toMatchObject({ url: "/vendors", title: "T", description: "D" });
  });
  it("clip cắt ở ranh giới từ", () => {
    expect(clip("một hai ba bốn", 12)).toBe("một hai ba…");
    expect(clip("ngắn", 12)).toBe("ngắn");
  });
});

describe("trang phong cách thiệp", () => {
  it("mỗi nhóm mẫu có đúng một trang, thêm trang miễn phí", () => {
    expect(STYLE_PAGES.map((s) => s.key).sort()).toEqual([...Object.keys(CATEGORY_LABEL), "mien-phi"].sort());
  });
  it("trang nào cũng có mẫu, tiêu đề và mô tả riêng, vừa khung của Google", () => {
    for (const s of STYLE_PAGES) {
      const n = TEMPLATES.filter((t) => inStyle(s.key, t, categoryOf)).length;
      expect(n, s.key).toBeGreaterThan(3);
      expect(s.title.replace("{n}", String(n)).length, s.key).toBeLessThanOrEqual(65);
      expect(s.description.replace("{n}", String(n)).length, s.key).toBeLessThanOrEqual(165);
    }
    for (const k of ["title", "description"] as const) expect(new Set(STYLE_PAGES.map((s) => s[k])).size).toBe(STYLE_PAGES.length);
  });
});
