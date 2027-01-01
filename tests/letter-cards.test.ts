import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ db: {} }));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {} }));

import { CARD_TEMPLATES, HAND_COUNT, LAYOUT_KEYS, LETTERS_PER_THEME, LIMITS, PALETTES, THEMES, THEME_GROUPS, THEME_KEYS, artsOf, assetUrl, getCardTemplate, templatesOf } from "@/cards/catalog";
import { TUNE_KEYS, tuneFor, tuneOf, tuneSrc } from "@/cards/music";
import { introArt, introOf } from "@/cards/intro";
import { motionNames, motionOf } from "@/cards/motion";
import { writeStep } from "@/cards/play";
import { LETTERS, letterText } from "@/cards/letters";
import { cleanLetter, newLetterSlug } from "@/lib/letter-cards";
import { PHOTO_OPENINGS } from "@/templates/photo-openings";

describe("danh mục thiệp thư tay", () => {
  it("16 dịp, mỗi dịp 120 đến 250 mẫu", () => {
    expect(THEMES).toHaveLength(16);
    for (const t of THEMES) {
      const n = templatesOf(t.key).length;
      expect(n).toBeGreaterThanOrEqual(120);
      expect(n).toBeLessThanOrEqual(250);
    }
  });

  it("không có hai mẫu trùng cả hình lẫn kiểu giấy trong một chủ đề", () => {
    expect(new Set(CARD_TEMPLATES.map((t) => t.id)).size).toBe(CARD_TEMPLATES.length);
    for (const t of THEMES) expect(templatesOf(t.key)).toHaveLength(artsOf(t).length * LAYOUT_KEYS.length);
  });

  it("mẫu cạnh nhau khác hình và khác giấy", () => {
    for (const t of THEMES) {
      const list = templatesOf(t.key);
      for (let i = 1; i < list.length; i++) {
        expect(list[i].art).not.toBe(list[i - 1].art);
        expect(list[i].layout).not.toBe(list[i - 1].layout);
      }
    }
  });

  it("id đã lưu trong DB vẫn mở được", () => {
    for (const id of ["to-tinh.hong-do.ke", "giang-sinh.canh-thong.khung", "chuc-tet.canh-dao.cuon", "valentine.trang-sao.dem"]) expect(getCardTemplate(id)?.id).toBe(id);
  });

  it("thư đã gửi giữ nguyên màu, nét chữ và cách bày khi chủ đề có thêm bộ hình", () => {
    expect(getCardTemplate("giang-sinh.canh-thong.khung")).toEqual({ id: "giang-sinh.canh-thong.khung", theme: "giang-sinh", art: "canh-thong", layout: "khung", palette: "do", hand: 1, pose: 3, letter: 27 });
    expect(getCardTemplate("valentine.trang-sao.dem")).toEqual({ id: "valentine.trang-sao.dem", theme: "valentine", art: "trang-sao", layout: "dem", palette: "tim", hand: 7, pose: 3, letter: 1 });
  });

  it("trang Thiệp thư tay có đủ mọi dịp, không lặp", () => {
    expect(THEME_GROUPS.flatMap((g) => g.keys).toSorted()).toEqual([...THEME_KEYS].toSorted());
  });

  it("mọi hình và ảnh màn mở đều có file", () => {
    const pub = path.join(__dirname, "..", "public");
    const urls = new Set(THEMES.flatMap((t) => artsOf(t).flatMap((a) => [a.main, a.second, ...a.small])).map(assetUrl));
    for (const p of Object.values(PALETTES)) urls.add(PHOTO_OPENINGS[p.open].still);
    for (const u of urls) expect(existsSync(path.join(pub, u)), u).toBe(true);
  });

  it("lời thư: đủ số lượng, không trùng, vừa giới hạn và lưu được nguyên vẹn", () => {
    for (const t of THEMES) {
      const list = LETTERS[t.key];
      expect(list).toHaveLength(LETTERS_PER_THEME);
      expect(new Set(list.map((l) => l.title)).size).toBe(list.length);
      expect(new Set(list.map((l) => l.body)).size).toBe(list.length);
      for (const l of list) expect(cleanLetter(letterText(l))).toEqual({ text: letterText(l) });
      for (const c of templatesOf(t.key)) {
        expect(c.letter).toBeLessThan(list.length);
        expect(c.hand).toBeLessThan(HAND_COUNT);
      }
    }
  });
});

describe("intro theo từng mẫu", () => {
  it("mỗi bộ hình có ba cảnh khác nhau, chia theo kiểu giấy", () => {
    for (const t of THEMES)
      for (const a of artsOf(t)) {
        const kinds = new Set(templatesOf(t.key).filter((c) => c.art === a.id).map(introOf));
        expect(kinds.size, `${t.key}.${a.id}`).toBe(3);
      }
  });
  it("bó hoa chỉ dùng cho hình hoa thật; mẫu nào cũng có hình để đưa vào cảnh", () => {
    for (const c of CARD_TEMPLATES) {
      const art = introArt(c);
      expect(art.length, c.id).toBeGreaterThanOrEqual(3);
      if (introOf(c) === "bouquet") expect(art[0], c.id).toMatch(/^\/hoa\//);
    }
  });
});

describe("lá thư cử động", () => {
  it("tên hình trong bảng cử động đều có trong danh mục", () => {
    const used = new Set(THEMES.flatMap((t) => artsOf(t).flatMap((a) => [a.main, a.second, ...a.small])));
    for (const n of motionNames) expect(used.has(n), n).toBe(true);
    expect(motionOf("s:tim")).toBe("beat");
    expect(motionOf("f:tulip")).toBe("sway");
    expect(motionOf("r:canh-phuong")).toBe("breeze");
  });
  it("thư dài nhất cũng viết xong trong khoảng 15 giây", () => {
    expect(writeStep(100)).toBe(75);
    expect(writeStep(900) * 900).toBeLessThan(15000);
  });
});

describe("nhạc theo từng mẫu", () => {
  it("mỗi bộ hình có hai bài khác nhau, bài nào cũng có file", () => {
    for (const t of THEMES)
      for (const a of artsOf(t)) {
        const tunes = new Set(templatesOf(t.key).filter((c) => c.art === a.id).map(tuneOf));
        expect(tunes.size, `${t.key}.${a.id}`).toBe(2);
      }
    for (const k of TUNE_KEYS) expect(existsSync(`public${tuneSrc(k)}`), k).toBe(true);
  });
  it("tắt nhạc, chọn bài, bài lạ về bài theo mẫu", () => {
    const c = CARD_TEMPLATES[0];
    expect(tuneFor("off", c)).toBeNull();
    expect(tuneFor("t:jingle", c)).toBe("jingle");
    expect(tuneFor("t:khong-co", c)).toBe(tuneOf(c));
  });
});

describe("cleanLetter", () => {
  const ok = { toName: "Lan", title: "Nhớ em", body: "Chào em", closing: "Thương", fromName: "Nam" };
  it("gộp khoảng trắng, giữ xuống dòng trong thư", () => {
    expect(cleanLetter({ ...ok, toName: "  Lan \n Anh ", body: "a  \r\n\r\n\r\n\r\nb\nc " })).toEqual({ text: { ...ok, toName: "Lan Anh", body: "a\n\nb\nc" } });
  });
  it("báo ô thiếu, ô quá dài; lời kết được để trống", () => {
    expect(cleanLetter({ ...ok, body: "  " })).toEqual({ missing: "body" });
    expect(cleanLetter({ ...ok, toName: 5 })).toEqual({ missing: "toName" });
    expect(cleanLetter({ ...ok, body: "x".repeat(LIMITS.body + 1) })).toEqual({ tooLong: "body" });
    expect(cleanLetter({ ...ok, closing: "" })).toEqual({ text: { ...ok, closing: "" } });
  });
  it("link khó đoán", () => {
    expect(newLetterSlug()).toMatch(/^[\w-]{16}$/);
    expect(newLetterSlug()).not.toBe(newLetterSlug());
  });
});
