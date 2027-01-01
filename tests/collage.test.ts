import { describe, expect, it } from "vitest";
import { autoPages, cropOf, focusOf, suggestCollages, suggestGroups, withGap, type CollagePhoto } from "@/lib/collage";
import { applyFilter, filterSteps } from "@/lib/css-filter";
import { cellRatio, cellsOf, collageOptions, designFrom, outerOf, readCollage, DEFAULT_LOOK } from "@/lib/studio-collage";
import { autoCompose, readSlides, type SlideItem } from "@/lib/slideshow-slides";
import { toShowSlide } from "@/lib/slideshow-show";

const P = 2 / 3;
const L = 3 / 2;
const photos = (...r: number[]): CollagePhoto[] => r.map((ratio, i) => ({ id: `p${i}`, ratio }));
const SETS = [[L, P], [P, P, L], [L, P, P, L], [L, P, P, L, 1], [P, P, P, P, L, L], [L, P, L, P, L, P, L], [L, L, P, P, L, P, L, L, P]];

describe("gợi ý bố cục", () => {
  it("2–9 ảnh, mọi khuôn khổ: mỗi ảnh đúng một ô, nằm trong khung, ô lưới không đè nhau", () => {
    for (const set of SETS)
      for (const ratio of [undefined, 1, 9 / 16, 16 / 9]) {
        const list = suggestCollages(photos(...set), { ratio });
        expect(list.length).toBeGreaterThan(3);
        for (const a of list) {
          expect([...a.ids].sort()).toEqual(photos(...set).map((p) => p.id).sort());
          for (const [x, y, w, h] of a.boxes) {
            expect(Math.min(x, y)).toBeGreaterThanOrEqual(-0.1);
            expect(Math.max(x + w, y + h)).toBeLessThanOrEqual(100.1);
          }
          if (a.kind !== "grid") continue;
          a.boxes.forEach((p, i) =>
            a.boxes.slice(i + 1).forEach((q) => {
              const ox = Math.min(p[0] + p[2], q[0] + q[2]) - Math.max(p[0], q[0]);
              const oy = Math.min(p[1] + p[3], q[1] + q[3]) - Math.max(p[1], q[1]);
              expect(Math.min(ox, oy)).toBeLessThan(0.05);
            }),
          );
        }
      }
  });

  it("khung vừa khít: bố cục đứng đầu không cắt ảnh nào", () => {
    for (const set of SETS) {
      const a = suggestCollages(photos(...set))[0];
      const ratio = new Map(photos(...set).map((p) => [p.id, p.ratio]));
      a.boxes.forEach((b, n) => expect(cropOf(ratio.get(a.ids[n])!, (b[2] / b[3]) * a.ratio)).toBeLessThan(0.08));
    }
  });

  it("lấy nét vào khuôn mặt khi ô phải cắt ảnh", () => {
    const low: CollagePhoto = { id: "a", ratio: P, face: [0.4, 0.8, 0.6, 0.95] };
    expect(focusOf(low, 1)[1]).toBe(100);
    expect(focusOf({ ...low, face: [0.4, 0.05, 0.6, 0.15] }, 1)[1]).toBe(0);
    expect(focusOf(low, P)).toEqual([50, 50]);
  });

  it("khe đều giữa các ô và mép ngoài", () => {
    const [a, b] = withGap([[0, 0, 50, 100, 0], [50, 0, 50, 100, 0]], 1, 2);
    expect(a[0]).toBeCloseTo(2);
    expect(b[0] - a[0] - a[2]).toBeCloseTo(2);
    expect(100 - b[0] - b[2]).toBeCloseTo(2);
  });
});

describe("chọn nhóm ảnh", () => {
  it("không trộn hai cảnh chụp cách xa nhau, bỏ ảnh lỗi", () => {
    const shots = photos(L, P, P, L, P, L).map((p, i) => ({ ...p, time: (i < 3 ? i : 100 + i) * 60_000, skip: i === 5 }));
    const groups = suggestGroups(shots);
    expect(groups.flat().some((s) => s.id === "p5")).toBe(false);
    for (const g of groups) expect(new Set(g.map((s) => Number(s.id.slice(1)) < 3)).size).toBe(1);
  });

  it("tự ghép cả buổi: đủ ảnh, không lặp, kể cả khung điện thoại dọc", () => {
    const many = photos(...Array.from({ length: 83 }, (_, i) => [L, P, P, 1][i % 4]));
    for (const ratio of [16 / 9, 0.46]) {
      const ids = autoPages(many, ratio).flatMap((p) => p.ids);
      expect(ids.length).toBe(83);
      expect(new Set(ids).size).toBe(83);
    }
  });
});

describe("ảnh ghép đã lưu", () => {
  const set = photos(L, P, P, L);
  const ratios = new Map(set.map((p) => [p.id, p.ratio]));
  const design = designFrom(collageOptions(set, "free", false)[0], set, DEFAULT_LOOK);

  it("lưu rồi đọc lại y nguyên", () => {
    expect(readCollage(JSON.parse(JSON.stringify(design)), ratios)).toEqual(design);
  });
  it("mất ảnh thì xếp lại, còn một ảnh thì bỏ, ảnh album khác không lọt vào", () => {
    const less = readCollage(design, new Map([...ratios].slice(1)))!;
    expect(less.ids).toHaveLength(3);
    expect(less.boxes).toHaveLength(3);
    expect(readCollage(design, new Map([...ratios].slice(3)))).toBeNull();
    expect(readCollage({ ...design, ids: ["x", "y", "p0"] }, ratios)).toBeNull();
    for (const bad of [null, [], "x", { ids: 3 }, { ...design, ids: ["p0", "p0"] }]) expect(readCollage(bad, ratios)).toBeNull();
  });
  it("khuôn khổ cố định vẫn đúng tỉ lệ khi có dòng chữ", () => {
    const d = designFrom(collageOptions(set, "story", true)[0], set, { ...DEFAULT_LOOK, fmt: "story", title: "Minh & Hà" });
    expect(outerOf(d).ratio).toBeCloseTo(9 / 16, 3);
    expect(cellsOf(d).every((b) => cellRatio(d.kind, d.ratio, b) > 0.2)).toBe(true);
  });
});

describe("slideshow ghép thông minh", () => {
  const ids = Array.from({ length: 7 }, (_, i) => `p${i}`);
  const ratio = (id: string) => (Number(id.slice(1)) % 3 ? P : L);
  const photo = (id: string) => ({ src: id, width: ratio(id) * 900, height: 900 });

  it("giữ nguyên trang chữ, lưu đọc được, xóa ảnh thì xếp lại", () => {
    const text: SlideItem = { kind: "text", title: "Ngày cưới" };
    const items = autoCompose([...ids.slice(0, 4).map((photoId): SlideItem => ({ kind: "photo", photoId })), text, ...ids.slice(4).map((photoId): SlideItem => ({ kind: "photo", photoId }))], ratio);
    expect(items).toContainEqual(text);
    expect(readSlides(JSON.parse(JSON.stringify(items)), new Set(ids), 99)).toEqual(items);
    const smart = items.find((i) => i.kind === "group")!;
    const gone = smart.kind === "group" ? smart.photoIds[0] : "";
    const [left] = readSlides([smart], new Set(ids.filter((i) => i !== gone)), 99)!;
    const show = toShowSlide(left, photo)!;
    expect(show.kind === "group" && show.boxes?.length).toBe(show.kind === "group" && show.photos.length);
  });
});

describe("tông màu khi tải về", () => {
  it("giống công thức CSS", () => {
    const px = new Uint8ClampedArray([200, 100, 50, 255]);
    applyFilter(px, filterSteps("grayscale(1)"));
    expect([...px]).toEqual([118, 118, 118, 255]);
    const same = new Uint8ClampedArray([200, 100, 50, 255]);
    applyFilter(same, filterSteps("saturate(1) hue-rotate(0deg) brightness(1) contrast(1) sepia(0)"));
    expect([...same]).toEqual([200, 100, 50, 255]);
  });
});
