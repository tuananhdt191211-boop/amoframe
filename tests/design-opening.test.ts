import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";

// next/font không chạy trong Vitest: thay mỗi font bằng tên của nó
vi.mock("@/templates/fonts", () => {
  const src = readFileSync("src/templates/fonts.ts", "utf8") + readFileSync("src/app/landing-fonts.ts", "utf8");
  const names = [...src.matchAll(/export const (\w+)/g)].map((m) => m[1]);
  return Object.fromEntries([...names, "playfair", "greatVibes"].map((k) => [k, { className: k }]));
});

import { OPENING_LABEL, TEMPLATES, getTemplate } from "@/templates";
import { OPENING_GROUPS, applyDesign, parseDesign } from "@/templates/design";
import { PHOTO_FAMILIES, familyOf, familySets, openingColors, openingThumb } from "@/templates/photo-families";
import { PHOTO_OPENINGS, type PhotoOpeningId } from "@/templates/photo-openings";

const IDS = Object.keys(PHOTO_OPENINGS) as PhotoOpeningId[];
const plain = TEMPLATES.find((t) => !t.photoOpening && t.opening === "curtain")!;

describe("chọn màn mở khi tự thiết kế", () => {
  it("mọi bộ dựng thật đều chọn được, có ảnh nhỏ và ảnh gốc", () => {
    expect(PHOTO_FAMILIES.flatMap((f) => familySets(f.key, "#aa3344", "#ffffff")).sort()).toEqual([...IDS].sort());
    for (const id of IDS) {
      for (const f of [openingThumb(id), PHOTO_OPENINGS[id].still, (PHOTO_OPENINGS[id] as { video?: string }).video]) if (f) expect(existsSync(join("public", f)), f).toBe(true);
      expect(openingColors(id, "vi")).toMatch(/^Giấy .+, sáp .+, nền .+$/);
    }
  });

  it("mọi kiểu màn mở còn lại đều nằm trong phần chọn, trừ ba kiểu đã dựng lại", () => {
    const listed = OPENING_GROUPS.flatMap((g) => g.items);
    expect([...listed, "envelope", "seal", "scroll"].sort()).toEqual(Object.keys(OPENING_LABEL).sort());
  });

  it("chỉ nhận bộ đã biết", () => {
    expect(parseDesign({ photoOpening: "../x" })).toBeNull();
    expect(parseDesign({ photoOpening: "toString" })).toBeNull();
    expect(parseDesign({ photoOpening: "giay-song-hy" })).toEqual({ photoOpening: "giay-song-hy" });
  });

  it("bộ đã chọn thắng màn mở của mẫu; chọn kiểu khác thì bỏ bộ của mẫu", () => {
    expect(applyDesign(plain, { photoOpening: "cuon-sen-trang" }).photoOpening).toBe("cuon-sen-trang");
    const withSet = TEMPLATES.find((t) => t.photoOpening)!;
    expect(applyDesign(withSet, { opening: "curtain" })).toMatchObject({ opening: "curtain", photoOpening: undefined });
  });

  it("thiệp cũ đã lưu phong bì / cuộn thư vẽ bằng code nay mở bằng bản dựng thật", () => {
    expect(familyOf(applyDesign(plain, { opening: "envelope" }).photoOpening!)).toBe("giay-");
    expect(familyOf(applyDesign(plain, { opening: "scroll" }).photoOpening!)).toBe("cuon-");
    expect(applyDesign(getTemplate("sen-trang"), { opening: "scroll" }).photoOpening).toBe("cuon-sen-trang");
  });

  it("màu gần nhất đứng trước", () => {
    expect(familySets("bo-cau-", "#1e2b49", "#ffffff")[0]).toBe("bo-cau-navy");
    expect(familySets("thu-hong-", "#8c2f3e", "#ffffff")[0]).toBe("thu-hong-sap-do");
    expect(familySets("cuon-", "#6b4a8a", "#ffffff")[0]).toBe("cuon-kinh-tim-ca");
    expect(familySets("giay-", "#cfa55b", "#a8201a")[0]).toMatch(/song-hy/);
  });
});
