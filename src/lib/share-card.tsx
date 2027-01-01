import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { ReactNode } from "react";
import { ImageResponse } from "next/og";
import sharp from "sharp";
import { SHARE_FONTS, type ShareFont } from "./share-fonts";
import { cropRect } from "./share-fit";

/**
 * Ảnh xem trước khi gửi link qua Zalo, Facebook, Messenger (1200×630, JPG cho nhẹ).
 * Bộ vẽ chỉ đọc TTF tĩnh: phông nằm ở src/assets/fonts/share (scripts/gen-share-fonts.py), phải có trong outputFileTracingIncludes.
 */
export const SHARE_SIZE = { width: 1200, height: 630 };

const ROOT = /* turbopackIgnore: true */ process.cwd();
const fontFiles = new Map<string, Promise<Buffer>>();
const fontFile = (key: string) => {
  let f = fontFiles.get(key);
  if (!f) fontFiles.set(key, (f = readFile(path.join(ROOT, "src/assets/fonts", key))));
  return f;
};

/** Vẽ ra JPG. `fonts`: các phông dùng trong `node` (tên phông = khoá); "sans" luôn có sẵn. */
export async function shareJpeg(node: ReactNode, fonts: ShareFont[]) {
  const [sans, ...rest] = await Promise.all([fontFile("BeVietnamPro-Regular.ttf"), ...fonts.map((k) => fontFile(`share/${k}.ttf`))]);
  const png = await new ImageResponse(<>{node}</>, {
    ...SHARE_SIZE,
    fonts: [{ name: "sans", data: sans, weight: 400, style: "normal" }, ...rest.map((data, i) => ({ name: fonts[i] as string, data, weight: 400 as const, style: "normal" as const }))],
  }).arrayBuffer();
  const jpeg = await sharp(Buffer.from(png)).flatten({ background: "#fff" }).jpeg({ quality: 86, mozjpeg: true }).toBuffer();
  return new Response(new Uint8Array(jpeg), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=86400, s-maxage=604800" } });
}

/** Ảnh bất kỳ (webp, png…) cắt đúng khung thành data URL mà bộ vẽ đọc được */
export async function cutPhoto(file: Buffer, W: number, H: number, fit: { focalX: number; focalY: number; zoom: number }) {
  const { width, height } = await sharp(file).metadata();
  const jpeg = await sharp(file).extract(cropRect(width, height, W, H, fit.focalX, fit.focalY, fit.zoom)).resize(W, H).jpeg({ quality: 88 }).toBuffer();
  return `data:image/jpeg;base64,${jpeg.toString("base64")}`;
}

export const publicFile = (...p: string[]) => readFile(path.join(ROOT, "public", ...p)).catch(() => null);

/** Cỡ chữ lớn nhất để mọi dòng nằm gọn trong bề ngang `room`; `tall` = chiều cao chữ x muốn có nên phông viết tay (chữ thấp) tự được phóng lớn hơn */
export function shareFontSize(font: ShareFont, lines: string[], room: number, tall: number) {
  const { low, up, x } = SHARE_FONTS[font];
  const longest = Math.max(...lines.map((s) => [...s].reduce((n, c) => n + (c !== c.toLowerCase() ? up : low), 0)));
  return Math.floor(Math.min(room / (longest * 1.08), tall / x));
}
