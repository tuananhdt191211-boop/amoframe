import { describe, expect, it } from "vitest";
import {
  PLAIN_EDIT, PLAIN_GEO, PLAIN_LOOK, PRESETS, type Geo, type Look, type Pixels,
  applyLook, applySpots, autoLook, cropForRatio, cropInside, editIsPlain, findPatch, fitCrop, flipGeo, readEdit, readSavedLooks, turnGeo, turned,
} from "@/lib/photo-edit";
import { toSource, toView } from "@/components/studio/photo-engine";

const solid = (rgb: number[], w = 8, h = 8): Pixels => ({ data: Uint8ClampedArray.from({ length: w * h * 3 }, (_, i) => rgb[i % 3]), w, h, ch: 3 });
const after = (rgb: number[], look: Partial<Look>) => {
  const p = solid(rgb);
  applyLook(p, { ...PLAIN_LOOK, ...look }, 1800);
  return [...p.data.slice(0, 3)];
};
const luma = ([r, g, b]: number[]) => r * 0.299 + g * 0.587 + b * 0.114;
const px = (g: Geo, W: number, H: number) => ({ x: g.x * W, y: g.y * H, w: g.w * W, h: g.h * H });

describe("màu", () => {
  it("công thức trống không đổi điểm ảnh nào", () => expect(after([200, 120, 40], {})).toEqual([200, 120, 40]));
  it("các thanh đi đúng hướng", () => {
    const grey = [110, 110, 110];
    expect(luma(after(grey, { exposure: 40 }))).toBeGreaterThan(130);
    expect(luma(after(grey, { exposure: -40 }))).toBeLessThan(95);
    const warm = after(grey, { temp: 50 });
    expect(warm[0]).toBeGreaterThan(warm[2] + 15);
    expect(luma(after([40, 40, 40], { shadows: 80 }))).toBeGreaterThan(55);
    expect(luma(after([220, 220, 220], { highlights: -80 }))).toBeLessThan(205);
    const bw = after([200, 90, 60], { saturation: -100 });
    expect(Math.max(...bw) - Math.min(...bw)).toBeLessThanOrEqual(1);
  });
  it("kéo hết cỡ mọi thanh: tối vẫn tối hơn sáng, không đảo màu", () => {
    for (const s of [100, -100]) {
      const look = { contrast: s, highlights: s, shadows: -s, whites: s, blacks: -s };
      let last = -1;
      for (let v = 0; v <= 255; v += 5) {
        const l = luma(after([v, v, v], look));
        expect(l).toBeGreaterThanOrEqual(last - 0.6);
        last = l;
      }
    }
  });
  it("tông: độ đậm 0 giữ nguyên, đen trắng không còn màu", () => {
    for (const p of PRESETS) expect(after([180, 120, 90], { preset: p.id, strength: 0 })).toEqual([180, 120, 90]);
    const g = after([200, 80, 50], { preset: "den-trang" });
    expect(Math.max(...g) - Math.min(...g)).toBeLessThanOrEqual(1);
  });
  it("3 kênh (máy chủ) và 4 kênh (trình duyệt) ra cùng kết quả", () => {
    const n = 40;
    const rgb = Uint8Array.from({ length: n * n * 3 }, (_, i) => (i * 37) % 256);
    const rgba = new Uint8ClampedArray(n * n * 4).fill(255);
    for (let i = 0; i < n * n; i++) for (let c = 0; c < 3; c++) rgba[i * 4 + c] = rgb[i * 3 + c];
    const look: Look = { ...PLAIN_LOOK, exposure: 12, contrast: 20, smooth: 40, clarity: 30, sharpen: 30, grain: 20, vignette: 30, preset: "dien-anh" };
    applyLook({ data: rgb, w: n, h: n, ch: 3 }, look, 200);
    applyLook({ data: rgba, w: n, h: n, ch: 4 }, look, 200);
    for (let i = 0; i < n * n; i++) for (let c = 0; c < 3; c++) expect(Math.abs(rgba[i * 4 + c] - rgb[i * 3 + c])).toBeLessThanOrEqual(1);
    expect(rgba[3]).toBe(255);
  });
});

describe("tự cân", () => {
  const scene = (f: (v: number) => number[]): Pixels => {
    const p = solid([0, 0, 0], 64, 64);
    for (let i = 0; i < 64 * 64; i++) f((i % 64) / 63).forEach((v, c) => (p.data[i * 3 + c] = v));
    return p;
  };
  it("ảnh tối được kéo sáng, ảnh sáng quá được kéo xuống", () => {
    expect(autoLook(scene((v) => [v * 90, v * 90, v * 90])).exposure).toBeGreaterThan(10);
    expect(autoLook(scene((v) => [150 + v * 105, 150 + v * 105, 150 + v * 105])).exposure).toBeLessThan(0);
  });
  it("ảnh ám vàng được kéo về xanh và ngược lại", () => {
    expect(autoLook(scene((v) => [90 + v * 120, 85 + v * 115, 65 + v * 105])).temp).toBeLessThan(0);
    expect(autoLook(scene((v) => [65 + v * 105, 80 + v * 115, 90 + v * 120])).temp).toBeGreaterThan(0);
  });
});

describe("cắt và xoay", () => {
  it("ảnh nghiêng: khung cắt không bao giờ lộ góc trống", () => {
    for (const [W, H] of [[3000, 2000], [2000, 3000], [1000, 1000]]) {
      for (const angle of [-45, -12, 0.5, 7, 30]) {
        for (const c of [PLAIN_GEO, { ...PLAIN_GEO, x: 0.6, y: 0, w: 0.4, h: 0.9 }, { ...PLAIN_GEO, x: 0, y: 0.8, w: 1, h: 0.2 }]) {
          expect(cropInside(px(fitCrop({ ...c, angle }, W, H), W, H), W, H, angle)).toBe(true);
        }
      }
    }
  });
  it("khung đã nằm trong ảnh thì giữ nguyên", () => {
    const g = { ...PLAIN_GEO, x: 0.3, y: 0.3, w: 0.3, h: 0.3, angle: 5 };
    const f = fitCrop(g, 3000, 2000);
    for (const k of ["x", "y", "w", "h"] as const) expect(f[k]).toBeCloseTo(g[k], 6);
  });
  it("cắt theo tỉ lệ ra đúng tỉ lệ, kể cả khi nghiêng", () => {
    for (const r of [1, 4 / 5, 16 / 9]) for (const angle of [0, 9]) {
      const c = px(cropForRatio({ ...PLAIN_GEO, angle }, 3000, 2000, r), 3000, 2000);
      expect(c.w / c.h).toBeCloseTo(r, 3);
    }
  });
  it("xoay phải 4 lần hoặc phải rồi trái về như cũ", () => {
    const g: Geo = { turn: 1, flip: false, angle: 3, x: 0.1, y: 0.2, w: 0.5, h: 0.6 };
    let t = g;
    for (let i = 0; i < 4; i++) t = turnGeo(t, 1);
    const back = turnGeo(turnGeo(g, 1), -1);
    for (const r of [t, back]) for (const k of ["turn", "x", "y", "w", "h"] as const) expect(r[k]).toBeCloseTo(g[k], 6);
  });
  it("điểm chạm trên ảnh đã xoay, lật, cắt về đúng chỗ trên ảnh gốc", () => {
    for (const turn of [0, 1, 2, 3] as const) for (const flip of [false, true]) {
      const [W, H] = turned(300, 200, turn);
      const g = fitCrop({ turn, flip, angle: 8, x: 0.1, y: 0.2, w: 0.5, h: 0.4 }, W, H);
      const v = toView(toSource({ x: 0.3, y: 0.7 }, g, 300, 200), g, 300, 200);
      expect(v.x).toBeCloseTo(0.3, 6);
      expect(v.y).toBeCloseTo(0.7, 6);
    }
    // Xoay phải 90°: góc trên trái đang xem là góc dưới trái của ảnh gốc
    const p = toSource({ x: 0, y: 0 }, { ...PLAIN_GEO, turn: 1 }, 300, 200);
    expect([p.x, p.y]).toEqual([0, 1]);
    expect(toSource({ x: 0, y: 0 }, flipGeo(PLAIN_GEO), 300, 200)).toEqual({ x: 1, y: 0 });
  });
});

it("xóa vết: đốm đen trên nền da biến mất, chỗ khác giữ nguyên", () => {
  const p = solid([210, 170, 150], 100, 100);
  for (let y = 48; y < 53; y++) for (let x = 48; x < 53; x++) for (let c = 0; c < 3; c++) p.data[(y * 100 + x) * 3 + c] = 40;
  applySpots(p, [findPatch(p, 0.505, 0.505, 0.06)]);
  expect([...p.data.slice((50 * 100 + 50) * 3, (50 * 100 + 50) * 3 + 3)]).toEqual([210, 170, 150]);
  expect([...p.data.slice(0, 3)]).toEqual([210, 170, 150]);
});

describe("đọc công thức", () => {
  it("dữ liệu lạ không làm hỏng", () => {
    expect(readEdit(null)).toEqual(PLAIN_EDIT);
    expect(editIsPlain(readEdit({ look: { exposure: "9", preset: "khong-co" }, geo: { w: NaN } }))).toBe(true);
    const e = readEdit({ look: { exposure: 900, grain: -50 }, geo: { turn: -1, angle: 400, x: 0.9, w: 0.5, h: 0 }, spots: Array(500).fill({ r: 9 }) });
    expect(e.look.exposure).toBe(100);
    expect(e.look.grain).toBe(0);
    expect(e.geo).toMatchObject({ turn: 3, angle: 45, x: 0.5, w: 0.5, h: 0.05 });
    expect(e.spots).toHaveLength(60);
    expect(e.spots[0].r).toBe(0.1);
  });
  it("đọc lại công thức đã lưu ra y nguyên", () => {
    const e = { ...PLAIN_EDIT, look: { ...PLAIN_LOOK, temp: -20, preset: "nang-am" as const, strength: 60 }, geo: { ...PLAIN_GEO, angle: 2.5, w: 0.8 }, before: true };
    expect(readEdit(JSON.parse(JSON.stringify(e)))).toEqual(e);
  });
  it("công thức riêng hỏng bị bỏ qua", () => expect(readSavedLooks([{ id: "a", name: "Ấm", look: {} }, { id: 3 }, null])).toHaveLength(1));
});
