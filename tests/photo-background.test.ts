import { describe, expect, it } from "vitest";
import {
  blurBackground,
  blurredBackdrop,
  boxBlur,
  combineAlpha,
  composite,
  guidedFilter,
  hexColor,
  luminance,
  paintBrush,
  paintStroke,
  resizeFloat,
  shapeAlpha,
} from "@/lib/photo-background";

/** Ảnh w×h: nửa trái đỏ (người), nửa phải xanh dương (nền) */
function halves(w: number, h: number) {
  const px = new Uint8ClampedArray(w * h * 4);
  const alpha = new Float32Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const left = x < w / 2;
      px.set(left ? [220, 30, 30, 255] : [20, 40, 230, 255], i * 4);
      alpha[i] = left ? 1 : 0;
    }
  return { px, alpha };
}

describe("photo background", () => {
  it("boxBlur keeps a flat image flat and averages at the edges", () => {
    const flat = new Float32Array(20 * 10).fill(0.4);
    for (const v of boxBlur(flat, 20, 10, 3)) expect(v).toBeCloseTo(0.4, 5);
    const step = new Float32Array([0, 0, 1, 1]);
    const out = boxBlur(step, 4, 1, 1);
    expect(Array.from(out).map((v) => +v.toFixed(3))).toEqual([0, 0.333, 0.667, 1]);
  });

  it("resizeFloat keeps constant masks and corner values", () => {
    const m = new Float32Array(4 * 4).fill(0.7);
    const up = resizeFloat(m, 4, 4, 9, 7);
    expect(up.length).toBe(63);
    for (const v of up) expect(v).toBeCloseTo(0.7, 5);
  });

  it("guidedFilter + shapeAlpha put the cut on the real edge even when the model is off by a few pixels", () => {
    const w = 40;
    const h = 10;
    const { px, alpha } = halves(w, h);
    const guide = luminance(px, w, h);
    for (const off of [1, 2, -2]) {
      // Mặt nạ thô như từ mô hình 256×256: lệch vài điểm và nhoè
      const shifted = new Float32Array(w * h);
      for (let i = 0; i < w * h; i++) shifted[i] = i % w < w / 2 + off ? 1 : 0;
      const rough = boxBlur(shifted, w, h, 6);
      const plain = shapeAlpha(rough, 30, 0);
      const refined = shapeAlpha(guidedFilter(guide, rough, w, h, 4, 1e-3), 30, 0);
      let errPlain = 0;
      let errRefined = 0;
      for (let i = 0; i < w * h; i++) {
        errPlain += Math.abs(plain[i] - alpha[i]);
        errRefined += Math.abs(refined[i] - alpha[i]);
      }
      expect(errRefined).toBeLessThan(errPlain * 0.4);
    }
  });

  it("shapeAlpha: feather 0 is a hard cut, shift grows the subject", () => {
    const soft = new Float32Array([0.2, 0.4, 0.5, 0.6, 0.8]);
    const hard = shapeAlpha(soft, 0, 0);
    expect(hard[0]).toBe(0);
    expect(hard[4]).toBe(1);
    const grown = shapeAlpha(soft, 0, 40);
    expect(grown[1]).toBe(1); // 0,4 đã được giữ khi nới viền
    const shrunk = shapeAlpha(soft, 0, -40);
    expect(shrunk[3]).toBe(0);
  });

  it("brush keeps or erases around the stroke and clamps the result", () => {
    const w = 30;
    const h = 30;
    const brush = new Float32Array(w * h);
    paintBrush(brush, w, h, 15, 15, 5, 1);
    expect(brush[15 * w + 15]).toBe(1);
    expect(brush[0]).toBe(0);
    paintStroke(brush, w, h, 2, 25, 28, 25, 3, -1);
    expect(brush[25 * w + 15]).toBe(-1);
    const shaped = new Float32Array(w * h).fill(0.5);
    const a = combineAlpha(shaped, brush);
    expect(a[15 * w + 15]).toBe(1);
    expect(a[25 * w + 15]).toBe(0);
    expect(a[0]).toBeCloseTo(0.5);
  });

  it("blurBackground does not bleed the subject colour into the background", () => {
    const w = 60;
    const h = 20;
    const { px, alpha } = halves(w, h);
    const bg = blurBackground(px, alpha, w, h, 8);
    // Ngay cạnh người, nền mờ vẫn là màu nền (xanh), không lẫn đỏ
    const j = (10 * w + 31) * 4;
    expect(bg[j]).toBeLessThan(30);
    expect(bg[j + 2]).toBeGreaterThan(220);
    const back = blurredBackdrop(px, alpha, w, h, 50, w, h);
    expect(back.length).toBe(w * h * 4);
  });

  it("composite: remove writes alpha, colour and blur mix by the mask", () => {
    const px = new Uint8ClampedArray([200, 100, 0, 255, 200, 100, 0, 255]);
    const alpha = new Float32Array([1, 0.25]);
    const removed = new Uint8ClampedArray(px);
    composite(removed, alpha, "remove");
    expect(removed[3]).toBe(255);
    expect(removed[7]).toBe(64);
    const coloured = new Uint8ClampedArray(px);
    composite(coloured, alpha, "color", { color: hexColor("#000000") });
    expect(Array.from(coloured.slice(4, 8))).toEqual([50, 25, 0, 255]);
    const kept = new Uint8ClampedArray(px);
    composite(kept, alpha, "keep");
    expect(kept).toEqual(px);
    expect(hexColor("nope")).toEqual([255, 255, 255]);
  });
});
