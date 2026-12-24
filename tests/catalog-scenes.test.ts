import fs from "node:fs";
import { describe, expect, it, vi } from "vitest";

// next/font không chạy trong Vitest
vi.mock("@/templates/fonts", () => Object.fromEntries(["cormorant", "fraunces", "garamond", "lora", "notoDisplay", "playfair", "prata"].map((k) => [k, { className: k }])));

import { CATALOG_SCENES, PALETTES, SCENE_ROWS } from "@/templates/catalog-scenes";
import { SCENE, SCENE_KINDS } from "@/templates/shot-kinds";
import { SCENES } from "@/templates/shot-scenes";

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};

describe("250 mẫu với 25 màn mở mới", () => {
  it("mỗi màn 10 mẫu, 10 kiểu bìa khác nhau, một mẫu miễn phí", () => {
    expect(CATALOG_SCENES.length).toBe(250);
    expect(SCENE_ROWS.map((r) => r.o).sort()).toEqual([...SCENE_KINDS].sort());
    for (const k of SCENE_KINDS) {
      const list = CATALOG_SCENES.filter((t) => t.opening === k);
      expect(new Set(list.map((t) => t.shot)).size, k).toBe(10);
      expect(list.filter((t) => !t.premium).length, k).toBe(1);
      expect(SCENES[k], k).toContain("void main()");
    }
  });

  it("id và tên không trùng nhau, không trùng id của các bộ khác", () => {
    const ids = CATALOG_SCENES.map((t) => t.id);
    expect(new Set(ids).size).toBe(250);
    expect(new Set(CATALOG_SCENES.map((t) => t.name)).size).toBe(250);
    const other = ["index", "catalog", "catalog-more", "catalog-craft", "catalog-shot"].map((f) => fs.readFileSync(`src/templates/${f}.ts`, "utf8")).join("\n");
    expect(ids.filter((id) => other.includes(`id: "${id}"`))).toEqual([]);
  });

  it("chữ đủ tương phản trên mọi bảng màu", () => {
    for (const [id, [, bg, surface, text, muted, accent, , panel]] of Object.entries(PALETTES)) {
      for (const ground of [bg, surface]) {
        expect(contrast(text, ground), `${id} text`).toBeGreaterThan(7);
        expect(contrast(muted, ground), `${id} muted`).toBeGreaterThan(4.5);
        expect(contrast(accent, ground), `${id} accent`).toBeGreaterThan(4.5);
      }
      expect(contrast("#ffffff", panel), `${id} panel`).toBeGreaterThan(4.5);
    }
  });

  it("bảng màu nền tối chỉ đi với màn mở chữ sáng", () => {
    for (const t of CATALOG_SCENES) if (luminance(t.colors.bg) < 0.2) expect(SCENE[t.opening as keyof typeof SCENE].light, t.id).toBe(true);
  });
});
