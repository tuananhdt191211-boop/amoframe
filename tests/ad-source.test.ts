import { describe, expect, it } from "vitest";
import { adSourceFrom, cleanAdSource, splitAdSource } from "@/lib/ad-source";

const label = (path: string, search: string) => adSourceFrom(path, search)?.label ?? null;

describe("nguồn quảng cáo trên địa chỉ", () => {
  it.each([
    ["?utm_source=facebook&utm_campaign=tet-2027", "facebook/tet-2027"],
    ["?utm_source=FB&utm_campaign=T%E1%BA%BFt%202027%20%C4%90%E1%BB%A3t%201", "facebook/tet-2027-dot-1"],
    ["?utm_source=zalo", "zalo"],
    ["?utm_source=facebook&fbclid=abc", "facebook"],
    ["?gclid=abc", "google"],
    ["?ttclid=abc", "tiktok"],
    ["?fbclid=abc", "facebook"],
  ])("%s → %s", (search, want) => expect(label("/", search)).toBe(want));

  it("không có thẻ thì không ghi gì", () => {
    expect(label("/", "")).toBeNull();
    expect(label("/signup", "?next=%2Fdashboard%2Fnew")).toBeNull();
    expect(label("/", "?utm_source=%20%20")).toBeNull();
  });

  it("khách mở thiệp, Studio, hợp đồng từ Facebook không tính là khách quảng cáo", () => {
    for (const p of ["/invite/an-binh", "/studio/minh/album", "/en/studio/minh", "/contract/x", "/slideshow/x", "/admin"]) expect(label(p, "?fbclid=abc")).toBeNull();
    expect(label("/en/templates", "?fbclid=abc")).toBe("facebook");
  });

  it("nguồn mang từ trình duyệt khác sang thì nhớ nhưng không đếm lại", () => {
    expect(adSourceFrom("/signup", "?nguon=facebook/tet-2027")).toEqual({ label: "facebook/tet-2027", carried: true });
    expect(adSourceFrom("/signup", "?nguon=<b>")).toBeNull();
  });

  it("nhãn dài bị cắt mà vẫn hợp lệ", () => {
    const l = label("/", `?utm_source=${"a".repeat(90)}&utm_campaign=${"b-".repeat(90)}`);
    expect(cleanAdSource(l)).toBe(l);
  });
});

it("chỉ nhận nhãn đúng dạng từ trình duyệt", () => {
  for (const bad of ["", "a/b/c", "A", "a b", "x".repeat(200), "a\nb", null, 5]) expect(cleanAdSource(bad)).toBeNull();
  expect(splitAdSource("zalo")).toEqual({ source: "zalo", campaign: null });
});
