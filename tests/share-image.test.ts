import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

// next/font không chạy trong Vitest: thay mỗi font bằng tên của nó
vi.mock("@/templates/fonts", () => {
  const src = readFileSync("src/templates/fonts.ts", "utf8") + readFileSync("src/app/landing-fonts.ts", "utf8");
  const names = [...src.matchAll(/export const (\w+)/g)].map((m) => m[1]);
  return Object.fromEntries([...names, "playfair", "greatVibes"].map((k) => [k, { className: k }]));
});

import { cropRect, nameLines, shareVersion } from "@/lib/share-fit";
import { shareGraph, templateGraph } from "@/lib/share-image";
import { TEMPLATES } from "@/templates";
import { FONT_CHOICES } from "@/templates/design";
import { PHOTO_OPENINGS } from "@/templates/photo-openings";

describe("ảnh xem trước khi gửi link", () => {
  it("cắt đúng tỉ lệ, không ra ngoài ảnh, theo điểm giữ lại và độ phóng", () => {
    expect(cropRect(1200, 1600, 640, 630)).toEqual({ left: 0, top: 210, width: 1200, height: 1181 });
    expect(cropRect(1200, 1600, 640, 630, 50, 0).top).toBe(0);
    for (const [w, h] of [[1200, 1600], [1600, 900], [300, 200], [641, 631]])
      for (const f of [0, 33, 100])
        for (const z of [1, 2, 3]) {
          const r = cropRect(w, h, 640, 630, f, f, z);
          expect(r.left + r.width).toBeLessThanOrEqual(w);
          expect(r.top + r.height).toBeLessThanOrEqual(h);
          expect(r.width / r.height).toBeCloseTo(640 / 630, 1);
        }
  });

  it("tên dài xuống hai dòng, tên ngắn giữ một dòng", () => {
    expect(nameLines("Bảo Trâm")).toEqual(["Bảo Trâm"]);
    expect(nameLines(" Nguyễn Hoàng  Phương Linh ")).toEqual(["Nguyễn Hoàng", "Phương Linh"]);
    expect(nameLines("Christopherson-Nguyen")).toEqual(["Christopherson-Nguyen"]);
  });

  it("đổi nội dung thì đổi địa chỉ ảnh", () => {
    expect(shareVersion("Lan", 1)).toBe(shareVersion("Lan", 1));
    expect(shareVersion("Lan", 1)).not.toBe(shareVersion("Lan", 2));
  });

  it("đủ phông và ảnh vật mở thiệp để vẽ", () => {
    for (const f of FONT_CHOICES) expect(existsSync(`src/assets/fonts/share/${f.key}.ttf`), f.key).toBe(true);
    for (const id of Object.keys(PHOTO_OPENINGS)) expect(existsSync(`public/mo-thiep/${id}/still.webp`), id).toBe(true);
  });

  it("mỗi mẫu có ảnh chụp thì dùng ảnh của mẫu, chưa có thì dùng ảnh chung", () => {
    const text = { title: "a", description: "b" };
    const url = (g: unknown) => (g as { images: { url: string }[] }).images[0].url;
    for (const t of TEMPLATES) {
      const u = url(templateGraph(t, "vi", text));
      if (u.startsWith("/templates/")) expect(existsSync(`public/thiep-mau/${t.id}.webp`), t.id).toBe(true);
    }
    for (const kind of ["home", "templates"] as const) for (const lang of ["vi", "en"] as const) expect(existsSync(`public${url(shareGraph(kind, lang))}`)).toBe(true);
  });
});
