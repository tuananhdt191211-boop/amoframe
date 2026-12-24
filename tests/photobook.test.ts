import { existsSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ db: {} }));

import { isValidKey } from "@/lib/storage";
import { ALL_DESIGN_IDS, DESIGNS, LAYOUTS, LAYOUT_KEYS, designOf, findDesign } from "@/photobook/designs";
import { MAX_PAGES, MAX_PHOTOS, arrange, cleanBook, cleanDate, coverShots, daysTogether, facesOf, usedIds, withLayout, type Page } from "@/photobook/model";
import { SAMPLE_PHOTOS, sampleBook } from "@/photobook/sample";

const photo = (id: string, wide = false) => ({ id, width: wide ? 1800 : 1200, height: wide ? 1200 : 1800 });
const ids = (pages: Page[]) => pages.flatMap((p) => p.s.map((s) => s?.id));

describe("mẫu photobook", () => {
  it("mã mẫu không trùng, mã lạ về mẫu đầu", () => {
    expect(new Set(ALL_DESIGN_IDS).size).toBe(DESIGNS.length * 3);
    for (const id of ALL_DESIGN_IDS) expect(findDesign(id)).not.toBeNull();
    expect(findDesign("linen.khong-co")).toBeNull();
    expect(designOf("x").design).toBe(DESIGNS[0]);
  });
  it("mọi hình dán có thật trong public", () => {
    for (const s of DESIGNS.flatMap((d) => d.stickers)) expect(existsSync(`public${s}`), s).toBe(true);
  });
});

it("photobook không dính tới đám cưới: chữ và ảnh mẫu", () => {
  const all = JSON.stringify([DESIGNS, DESIGNS.map((d) => sampleBook(`${d.key}.${d.colors[0].key}`)), SAMPLE_PHOTOS]);
  expect(all).not.toMatch(/cưới|lễ hỏi|cô dâu|chú rể|wedding|bride|groom|engagement|\/mau\//i);
  const known = new Set(SAMPLE_PHOTOS.map((p) => p.id));
  for (const d of DESIGNS) for (const id of usedIds(sampleBook(`${d.key}.${d.colors[0].key}`))) expect(known.has(id), id).toBe(true);
  for (const p of SAMPLE_PHOTOS) for (const size of ["lg", "sm"]) expect(existsSync(`public${p.key}-${size}.webp`), p.key).toBe(true);
});

describe("tự xếp trang", () => {
  it("mỗi ảnh dùng đúng một lần, không để ô trống", () => {
    for (let n = 1; n <= 60; n++) {
      for (const every of [1, 2, 3, 5, 99]) {
        const photos = Array.from({ length: n }, (_, i) => photo(`p${i}`, i % every === 0));
        const pages = arrange(photos);
        expect(ids(pages).sort()).toEqual(photos.map((p) => p.id).sort());
        for (const p of pages) expect(p.s).toHaveLength(LAYOUTS[p.k].boxes.length);
      }
    }
  });
  it("sách đầy ảnh vẫn vừa số trang tối đa", () => {
    for (const every of [1, 2, 3, 4, 5, 7, 99]) {
      expect(arrange(Array.from({ length: MAX_PHOTOS }, (_, i) => photo(`p${i}`, i % every === 0))).length).toBeLessThanOrEqual(MAX_PAGES);
    }
  });
  it("đổi cách xếp giữ lại ảnh và lời", () => {
    const p = withLayout({ k: "four", s: [{ id: "a" }, null, { id: "b" }, null], t: "chào" }, "duo");
    expect(p).toEqual({ k: "duo", s: [{ id: "a" }, { id: "b" }], t: "chào" });
  });
});

describe("mặt giấy", () => {
  it("luôn chẵn, lá thư nằm trước tờ lót cuối", () => {
    for (let n = 0; n <= MAX_PAGES; n++) {
      const f = facesOf(n);
      expect(f.length % 2).toBe(0);
      expect(f.filter((x) => x.t === "page")).toHaveLength(n);
      expect(f.slice(-3).map((x) => x.t)).toEqual(["letter", "end", "back"]);
    }
  });
});

describe("cleanBook", () => {
  const owned = new Set(["a", "b"]);
  const raw = { designId: "scrap.kraft", title: "  Chuyện\n mình ", nameA: "Minh", nameB: "Linh", since: "2023-09-12", letter: "x".repeat(900), note: 5, cover: [{ id: "a", z: 9 }], pages: [{ k: "two", s: [{ id: "a", x: -5 }, { id: "của người khác" }], t: "hi" }, { k: "constructor", s: [] }] };
  it("bỏ ảnh không thuộc về mình, kẹp số, cắt chữ, bỏ cách xếp lạ", () => {
    const b = cleanBook(raw, owned)!;
    expect(b.title).toBe("Chuyện mình");
    expect(b.letter).toHaveLength(700);
    expect(b.note).toBe("");
    expect(b.cover).toEqual([{ id: "a", z: 3 }, null, null, null]);
    expect(b.pages).toEqual([{ k: "two", s: [{ id: "a", x: 0 }, null], t: "hi" }]);
    expect([...usedIds(b)]).toEqual(["a"]);
  });
  it("mẫu lạ hoặc dữ liệu rỗng trả null", () => {
    expect(cleanBook({ ...raw, designId: "x.y" }, owned)).toBeNull();
    expect(cleanBook(null, owned)).toBeNull();
  });
  it("ảnh mẫu không lọt vào sách đã lưu", () => {
    expect(usedIds(cleanBook(sampleBook("linen.be"), new Set())!).size).toBe(0);
  });
  it("sách mẫu dùng đủ ô của từng cách xếp", () => {
    for (const p of sampleBook("linen.be").pages) expect(p.s).toHaveLength(LAYOUTS[p.k].boxes.length);
    expect(LAYOUT_KEYS).toHaveLength(9);
  });
});

it("bìa photobooth lấy thêm ảnh trong trang cho đủ bốn tấm", () => {
  const pages = arrange(["a", "b", "c", "d", "e"].map((x) => photo(x)));
  expect(coverShots({ designId: "booth.hong", cover: [{ id: "c" }], pages }).map((s) => s?.id)).toEqual(["c", "a", "b", "d"]);
});

it("ngày bên nhau tính theo giờ Việt Nam", () => {
  expect(cleanDate("2023-02-30")).toBe("");
  expect(cleanDate("2023-09-12")).toBe("2023-09-12");
  // 17:00 UTC là 0:00 hôm sau ở Việt Nam
  expect(daysTogether("2026-12-24", Date.parse("2026-12-24T16:59:00Z"))).toBe(1);
  expect(daysTogether("2026-12-24", Date.parse("2026-12-24T17:00:00Z"))).toBe(2);
  expect(daysTogether("2026-12-25", Date.parse("2026-12-24T10:00:00Z"))).toBeNull();
  expect(daysTogether("", 0)).toBeNull();
});

it("khóa file ảnh sách hợp lệ, không thoát được thư mục", () => {
  expect(isValidKey("book/cm1abc/0a1b2c-lg.webp")).toBe(true);
  expect(isValidKey("book/../x/0a-lg.webp")).toBe(false);
});
