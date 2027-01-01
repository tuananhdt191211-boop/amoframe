import { describe, expect, it } from "vitest";
import { breadcrumbLd, ldJson, localBusinessLd, pageMeta } from "@/lib/seo";

describe("dữ liệu có cấu trúc", () => {
  it("không cho dữ liệu người dùng đóng thẻ script", () => {
    const out = ldJson([{ "@type": "LocalBusiness", name: "</script><script>alert(1)</script>" }]);
    expect(out).not.toContain("<");
    expect(JSON.parse(out)["@graph"][0].name).toBe("</script><script>alert(1)</script>");
  });

  it("đường dẫn trang đánh số từ 1, link tuyệt đối", () => {
    const list = breadcrumbLd([["Trang chủ", "/"], ["Mẫu thiệp", "/templates"]]).itemListElement as { position: number; item: string }[];
    expect(list.map((x) => x.position)).toEqual([1, 2]);
    expect(list[1].item).toMatch(/^https?:\/\/.+\/templates$/);
  });

  it("bỏ trường trống của nhà cung cấp, không khai báo điểm đánh giá", () => {
    const v = localBusinessLd({ name: "A", path: "/vendors/a", images: [], region: "Đà Nẵng", sameAs: [null, undefined] });
    expect(v).not.toHaveProperty("telephone");
    expect(v).not.toHaveProperty("sameAs");
    expect(v).not.toHaveProperty("geo");
    expect(v).not.toHaveProperty("aggregateRating");
  });

  it("canonical và thẻ chia sẻ khớp với trang", () => {
    const m = pageMeta({ title: "T", description: "D", path: "/blog" });
    expect(m.alternates?.canonical).toBe("/blog");
    expect(m.openGraph).toMatchObject({ title: "T", description: "D", url: "/blog" });
  });
});
