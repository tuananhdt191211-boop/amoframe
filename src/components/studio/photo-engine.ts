import { type Blurs, type Geo, type Look, type PhotoEdit, type Pixels, PLAIN_LOOK, applyLook, applySpots, blurSigma, blursNeeded, boxBlur, lookIsPlain, turned } from "@/lib/photo-edit";

/**
 * Vẽ ảnh đang chỉnh lên canvas. Cắt, xoay do canvas làm; màu chạy photo-edit.ts trên điểm ảnh, đúng các hàm máy chủ dùng khi lưu.
 * Bước nào không đổi thì dùng lại kết quả cũ (ảnh đã xóa vết, ảnh đã cắt, các bản làm mờ), nên kéo thanh màu không phải làm lại từ đầu.
 */

type Shaped = { key: string; image: ImageData; blurs: Blurs };

const canvasOf = (w: number, h: number) => {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
};
const ctxOf = (c: HTMLCanvasElement) => c.getContext("2d", { willReadFrequently: true })!;

export class PhotoEngine {
  readonly w: number;
  readonly h: number;
  private clean: HTMLCanvasElement;
  private healed: { key: string; canvas: HTMLCanvasElement } | null = null;
  private shaped = new Map<string, Shaped>();
  private plain: Pixels | null = null;

  constructor(img: CanvasImageSource, w: number, h: number) {
    this.clean = canvasOf(w, h);
    this.w = this.clean.width;
    this.h = this.clean.height;
    ctxOf(this.clean).drawImage(img, 0, 0, this.w, this.h);
  }

  static async load(url: string, signal: AbortSignal) {
    const res = await fetch(url, { signal });
    if (!res.ok) throw new Error(((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? "");
    const blob = await res.blob();
    const src = URL.createObjectURL(blob);
    try {
      const img = new Image();
      img.src = src;
      await img.decode();
      return new PhotoEngine(img, img.naturalWidth, img.naturalHeight);
    } finally {
      URL.revokeObjectURL(src);
    }
  }

  get unit() {
    return Math.max(this.w, this.h);
  }

  /** Điểm ảnh chưa chỉnh (tự cân màu, tìm chỗ lấy mẫu xóa vết) */
  pixels(): Pixels {
    return (this.plain ??= { data: ctxOf(this.clean).getImageData(0, 0, this.w, this.h).data, w: this.w, h: this.h, ch: 4 });
  }

  private source(spots: PhotoEdit["spots"]) {
    if (!spots.length) return this.clean;
    const key = JSON.stringify(spots);
    if (this.healed?.key !== key) {
      const canvas = canvasOf(this.w, this.h);
      const ctx = ctxOf(canvas);
      ctx.drawImage(this.clean, 0, 0);
      const d = ctx.getImageData(0, 0, this.w, this.h);
      applySpots({ data: d.data, w: this.w, h: this.h, ch: 4 }, spots);
      ctx.putImageData(d, 0, 0);
      this.healed = { key, canvas };
    }
    return this.healed.canvas;
  }

  /** Vẽ công thức lên `out`, cạnh dài tối đa `long` điểm ảnh */
  render(out: HTMLCanvasElement, edit: Pick<PhotoEdit, "geo" | "spots"> & { look?: Look }, long: number) {
    const look = edit.look ?? PLAIN_LOOK;
    const [W, H] = turned(this.w, this.h, edit.geo.turn);
    const g = edit.geo;
    const k = Math.min(1, long / Math.max(g.w * W, g.h * H));
    const key = JSON.stringify([g, edit.spots, Math.round(k * 1e4)]);
    let s = this.shaped.get(key);
    if (!s) {
      const c = canvasOf(g.w * W * k, g.h * H * k);
      const ctx = ctxOf(c);
      ctx.imageSmoothingQuality = "high";
      ctx.translate(c.width / 2 - (g.x + g.w / 2 - 0.5) * W * k, c.height / 2 - (g.y + g.h / 2 - 0.5) * H * k);
      ctx.rotate((g.angle * Math.PI) / 180);
      if (g.flip) ctx.scale(-1, 1);
      ctx.rotate((g.turn * Math.PI) / 2);
      ctx.drawImage(this.source(edit.spots), (-this.w * k) / 2, (-this.h * k) / 2, this.w * k, this.h * k);
      s = { key, image: ctx.getImageData(0, 0, c.width, c.height), blurs: {} };
      // Bản nháp lúc đang kéo + bản nét: giữ hai bản gần nhất
      if (this.shaped.size >= 2) this.shaped.delete(this.shaped.keys().next().value!);
      this.shaped.set(key, s);
    }
    const { width, height } = s.image;
    if (out.width !== width || out.height !== height) {
      out.width = width;
      out.height = height;
    }
    const ctx = out.getContext("2d")!;
    if (lookIsPlain(look)) return ctx.putImageData(s.image, 0, 0);
    const unit = this.unit * k;
    const src: Pixels = { data: s.image.data, w: width, h: height, ch: 4 };
    const sigma = blurSigma(unit);
    for (const b of blursNeeded(look)) s.blurs[b] ??= boxBlur(src, sigma[b]);
    const px = new ImageData(new Uint8ClampedArray(s.image.data), width, height);
    applyLook({ ...src, data: px.data }, look, unit, s.blurs);
    ctx.putImageData(px, 0, 0);
  }

  thumb(look: Look, size: number) {
    const c = document.createElement("canvas");
    this.render(c, { look, geo: squareOf(this.w, this.h), spots: [] }, size);
    return c.toDataURL("image/jpeg", 0.8);
  }
}

/** Ô vuông giữa ảnh (ảnh dọc lệch lên trên, nơi thường có gương mặt) cho hình mẫu các tông */
function squareOf(w: number, h: number): Geo {
  const s = Math.min(w, h);
  return { turn: 0, flip: false, angle: 0, x: (w - s) / 2 / w, y: ((h - s) * 0.25) / h, w: s / w, h: s / h };
}

type Pt = { x: number; y: number };
/** Điểm trên ảnh đang xem (0–1 trong khung đã cắt) → điểm trên ảnh chưa xoay (0–1); nằm ngoài ảnh vẫn trả số */
export function toSource(p: Pt, geo: Geo, w: number, h: number): Pt {
  const [W, H] = turned(w, h, geo.turn);
  let x = (geo.x + p.x * geo.w - 0.5) * W;
  let y = (geo.y + p.y * geo.h - 0.5) * H;
  const a = (-geo.angle * Math.PI) / 180;
  [x, y] = [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
  if (geo.flip) x = -x;
  for (let i = 0; i < geo.turn; i++) [x, y] = [y, -x];
  return { x: x / w + 0.5, y: y / h + 0.5 };
}
/** Chiều ngược lại */
export function toView(p: Pt, geo: Geo, w: number, h: number): Pt {
  const [W, H] = turned(w, h, geo.turn);
  let x = (p.x - 0.5) * w;
  let y = (p.y - 0.5) * h;
  for (let i = 0; i < geo.turn; i++) [x, y] = [-y, x];
  if (geo.flip) x = -x;
  const a = (geo.angle * Math.PI) / 180;
  [x, y] = [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
  return { x: (x / W + 0.5 - geo.x) / geo.w, y: (y / H + 0.5 - geo.y) / geo.h };
}
