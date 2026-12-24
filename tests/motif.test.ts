import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { CRAFTS, craftOps, CRAFT_DEFAULT } from "@/templates/craft-paint";
import { makeMotif, type MotifShape } from "@/templates/motif";
import { garland } from "@/templates/palace";

const couple = { groom: "Minh Khang", bride: "Thu Hà", date: "20 . 12 . 2027", salt: "theu-lua-nga" };
const key = (s: Parameters<typeof makeMotif>[0], shape: MotifShape = "frame") => JSON.stringify(makeMotif(s, shape).shapes);

describe("hoa văn riêng của cặp đôi", () => {
  it("cùng cặp đôi luôn ra một hoa văn, kể cả khi gõ dấu kiểu tổ hợp, thừa khoảng trắng hay khác chữ hoa", () => {
    expect(key(couple)).toBe(key({ ...couple }));
    expect(key({ ...couple, groom: "  minh   khang ", bride: "Thu Hà".normalize("NFD") })).toBe(key(couple));
  });

  it("đổi tên, ngày hoặc mẫu thì ra hoa văn khác", () => {
    const base = key(couple);
    for (const other of [{ groom: "Minh Khánh" }, { bride: "Thu Hạ" }, { date: "21 . 12 . 2027" }, { salt: "moc-giay-diep" }]) expect(key({ ...couple, ...other })).not.toBe(base);
  });

  it("500 cặp đôi khác nhau ra 500 hoa văn, hai nhánh luôn khác loài hoa", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 500; i++) {
      const m = makeMotif({ groom: `Chú rể ${i}`, bride: `Cô dâu ${i * 7}`, date: `${(i % 28) + 1} . 05 . 2027` }, "spray");
      expect(m.groom).not.toBe(m.bride);
      seen.add(JSON.stringify(m.shapes));
    }
    expect(seen.size).toBe(500);
  });

  it("mọi tọa độ hữu hạn và nằm quanh khung, kể cả tên trống hoặc một chữ", () => {
    for (const c of [couple, { groom: "", bride: "", date: "" }, { groom: "A", bride: "A", date: "??" }])
      for (const shape of ["frame", "spray", "band"] as const) {
        const m = makeMotif(c, shape);
        const all = m.shapes.flatMap((s) => (s.k === "dot" ? [s.x, s.y] : s.k === "stem" ? s.pts.flat() : s.d));
        expect(all.every(Number.isFinite)).toBe(true);
        expect(Math.min(...all)).toBeGreaterThan(-6);
        expect(Math.max(...all)).toBeLessThan(Math.max(m.w, m.h) + 6);
      }
  });

  it("mọi nét đều được làm xong đúng hạn", () => {
    for (const craft of CRAFTS) {
      const ops = craftOps(craft, makeMotif(couple, "frame"), CRAFT_DEFAULT[craft], 0.78);
      expect(ops.every((o) => o.t0 >= 0 && o.t1 >= o.t0 && o.t1 <= 0.78)).toBe(true);
    }
  });

  // Đọc thẳng mã nguồn: các file mẫu nhập next/font, không chạy được trong Vitest
  it("id mẫu không trùng, mỗi nghề có một mẫu miễn phí", () => {
    const read = (f: string) => fs.readFileSync(`src/templates/${f}`, "utf8");
    const ids = ["index.ts", "catalog.ts", "catalog-more.ts", "catalog-craft.ts", "catalog-palace.ts"].flatMap((f) => [...read(f).matchAll(/^\s*(?:\{ )?id: "([^"]+)"/gm)].map((m) => m[1]));
    expect(ids.length).toBeGreaterThan(460);
    expect(new Set(ids).size).toBe(ids.length);
    for (const c of CRAFTS) expect(read("catalog-craft.ts")).toMatch(new RegExp(`free: true, k: "${c}"`));
  });
});

describe("vòng hoa khung cung điện", () => {
  it("cùng cặp đôi luôn xếp như nhau, đổi tên thì xếp khác, hoa ôm sát viền khung", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 100; i++) {
      const seed = { groom: `Chú rể ${i}`, bride: "Thu Hà", date: "20 . 12 . 2027", salt: "cung-dien-nga" };
      const g = garland(seed, 5);
      expect(garland({ ...seed }, 5)).toEqual(g);
      seen.add(JSON.stringify(g));
      for (const b of g) {
        const r = Math.hypot(b.x, b.y);
        expect(r).toBeGreaterThan(0.9);
        expect(r).toBeLessThan(1.2);
        expect(b.f).toBeGreaterThanOrEqual(0);
        expect(b.f).toBeLessThan(5);
      }
    }
    expect(seen.size).toBe(100);
  });
});
