import { applyFilter, filterSteps } from "@/lib/css-filter";
import { studioMediaUrl } from "@/lib/studio-tags";
import { COLLAGE_BGS, cellsOf, outerOf, toneCss, type CollageDesign } from "@/lib/studio-collage";
import { COLLAGE_FONT_FAMILY } from "./collage-fonts";

/**
 * Vẽ ảnh ghép ra một file JPEG ngay trên trình duyệt, cùng kích thước tương đối với collage.css.
 * Cạnh dài 3000px: đủ in 25cm ở 300dpi mà vẫn dưới giới hạn canvas của iPhone (16,7 triệu điểm ảnh).
 */
const LONG_SIDE = 3000;

async function load(id: string, original: boolean): Promise<HTMLImageElement> {
  const one = async (url: string) => {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  };
  // dl=1: tính lượt tải cho thống kê album (máy chủ tự bỏ qua chủ album)
  if (original) return one(`${studioMediaUrl(id, "original")}&dl=1`).catch(() => one(`${studioMediaUrl(id, "preview")}&dl=1`));
  return one(`${studioMediaUrl(id, "preview")}&dl=1`);
}

function roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const k = Math.max(0, Math.min(r, w / 2, h / 2));
  c.beginPath();
  c.moveTo(x + k, y);
  c.arcTo(x + w, y, x + w, y + h, k);
  c.arcTo(x + w, y + h, x, y + h, k);
  c.arcTo(x, y + h, x, y, k);
  c.arcTo(x, y, x + w, y, k);
  c.closePath();
}

/** Ngắt chữ thành tối đa 2 dòng vừa bề ngang */
function lines(c: CanvasRenderingContext2D, text: string, max: number): string[] {
  const out: string[] = [];
  let line = "";
  for (const word of text.split(" ")) {
    const next = line ? `${line} ${word}` : word;
    if (line && c.measureText(next).width > max) {
      out.push(line);
      line = word;
    } else line = next;
  }
  if (line) out.push(line);
  return out.slice(0, 2);
}

/** `originals`: ảnh có bản gốc mà người này được tải (thiếu thì dùng bản xem 1800px) */
export async function renderCollage(d: CollageDesign, originals: Set<string>, onProgress?: (done: number) => void): Promise<Blob> {
  const outer = outerOf(d);
  const W = Math.round(outer.ratio >= 1 ? LONG_SIDE : LONG_SIDE * outer.ratio);
  const H = Math.round(W / outer.ratio);
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext("2d");
  if (!c) throw new Error("canvas");
  c.imageSmoothingQuality = "high";
  const cq = W / 100;
  const PH = H * outer.photos;
  const bg = COLLAGE_BGS[d.bg];
  c.fillStyle = bg.css ?? "#1d1216";
  c.fillRect(0, 0, W, H);

  const cells = cellsOf(d);
  const steps = filterSteps(toneCss(d));
  // Lần lượt từng ảnh để điện thoại không phải giữ nhiều bản gốc trong bộ nhớ cùng lúc
  for (let n = 0; n < cells.length; n++) {
    const img = await load(d.ids[n], originals.has(d.ids[n]));
    if (n === 0 && d.bg === "blur") {
      // Làm mờ bằng cách thu ảnh còn vài chục điểm rồi phóng lên (Safari cũ không có ctx.filter)
      const s = document.createElement("canvas");
      s.width = 24;
      s.height = Math.max(8, Math.round(24 / outer.ratio));
      const k = Math.max(s.width / img.naturalWidth, s.height / img.naturalHeight);
      s.getContext("2d")!.drawImage(img, (s.width - img.naturalWidth * k) / 2, (s.height - img.naturalHeight * k) / 2, img.naturalWidth * k, img.naturalHeight * k);
      c.drawImage(s, -W * 0.05, -H * 0.05, W * 1.1, H * 1.1);
      c.fillStyle = "rgb(0 0 0 / 0.45)";
      c.fillRect(0, 0, W, H);
    }
    const [bx, by, bw, bh, rot] = cells[n];
    const w = (bw / 100) * W;
    const h = (bh / 100) * PH;
    c.save();
    c.translate((bx / 100) * W + w / 2, (by / 100) * PH + h / 2);
    if (rot) c.rotate((rot * Math.PI) / 180);
    c.translate(-w / 2, -h / 2);

    const card = d.kind === "polaroid" || (d.kind === "stack" && n > 0);
    const radius = d.kind === "polaroid" ? 0 : d.round * cq;
    let [x, y, pw, ph] = [0, 0, w, h];
    if (card) {
      c.save();
      c.shadowColor = "rgb(29 18 22 / 0.3)";
      c.shadowBlur = 2 * cq;
      c.shadowOffsetY = 0.5 * cq;
      c.fillStyle = "#fff";
      roundRect(c, 0, 0, w, h, radius);
      c.fill();
      c.restore();
      const b = 0.8 * cq;
      [x, y, pw, ph] = d.kind === "polaroid" ? [w * 0.04, h * 0.04, w * 0.92, h * 0.81] : [b, b, w - 2 * b, h - 2 * b];
    }
    roundRect(c, x, y, pw, ph, radius);
    c.clip();
    // Phần ảnh hiện ra: cover + điểm lấy nét + phóng to quanh điểm đó (như object-position và scale trong CollageView)
    const [fx, fy, zoom] = d.focus[n] ?? [50, 50, 1];
    const iw = img.naturalWidth;
    const ih = img.naturalHeight;
    const k = Math.max(pw / iw, ph / ih) * zoom;
    const sw = pw / k;
    const sh = ph / k;
    const src: [number, number, number, number] = [(iw - sw) * (fx / 100), (ih - sh) * (fy / 100), sw, sh];
    if (steps.length) {
      const t = document.createElement("canvas");
      t.width = Math.round(pw);
      t.height = Math.round(ph);
      const tc = t.getContext("2d", { willReadFrequently: true })!;
      tc.imageSmoothingQuality = "high";
      tc.drawImage(img, ...src, 0, 0, t.width, t.height);
      const px = tc.getImageData(0, 0, t.width, t.height);
      applyFilter(px.data, steps);
      tc.putImageData(px, 0, 0);
      c.drawImage(t, x, y, pw, ph);
      t.width = t.height = 0;
    } else c.drawImage(img, ...src, x, y, pw, ph);
    c.restore();
    img.src = "";
    onProgress?.(n + 1);
  }

  if (d.title) {
    const size = 4.6 * cq;
    // canvas không hiểu var(): lấy tên font thật từ <html>
    const family = COLLAGE_FONT_FAMILY[d.font ?? "serif"].replace(/var\((--[\w-]+)\)/g, (_, v: string) => getComputedStyle(document.documentElement).getPropertyValue(v).trim() || "serif");
    c.font = `${size}px ${family}`;
    await document.fonts.load(c.font, d.title).catch(() => null);
    c.fillStyle = bg.dark ? "#fbf3ea" : "#1d1216";
    c.textAlign = "center";
    c.textBaseline = "middle";
    const rows = lines(c, d.title, W - 8 * cq);
    rows.forEach((t, i) => c.fillText(t, W / 2, (PH + H) / 2 + (i - (rows.length - 1) / 2) * size * 1.2));
  }
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.93));
  canvas.width = canvas.height = 0;
  if (!blob) throw new Error("toBlob");
  return blob;
}
