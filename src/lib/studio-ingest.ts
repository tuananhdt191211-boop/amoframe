import "server-only";
import { after } from "next/server";
import { revalidateTag } from "next/cache";
import crypto from "node:crypto";
import sharp, { type Sharp } from "sharp";
import exifr from "exifr";
import { db } from "@/lib/db";
import { pushNewStudioMedia } from "@/lib/push-events";
import { getFile, putFile } from "@/lib/storage";
import { type AuthUserLike, editableAlbumWhere } from "@/lib/permissions";
import { wmPlacement, wmSettings, wmWidth } from "@/lib/studio-watermark";
import { STUDIO_FEED_TAG, STUDIO_LIMITS, storageLimitOf, studioAlbumTag, studioProfileTag } from "@/lib/studio-tags";

/**
 * Xử lý một ảnh vào album Studio (dùng chung cho tải từ máy và nhập từ Google Drive):
 * đọc EXIF, xoay, tạo -sm 640px / -lg 1800px WebP (đóng watermark nếu bật), lưu bản gốc nếu chọn,
 * cộng dung lượng Studio, làm mới cache và báo người theo dõi. Chỉ gọi từ route handler.
 */

export const STUDIO_IMAGE_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
};

export class IngestError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

export type IngestOptions = {
  caption?: string | null;
  keepOriginal?: boolean;
  showOnFeed?: boolean;
  artwork?: { medium?: string; dimensions?: string; year?: string; status?: string };
  /** vd "gd:{fileId}": chống nhập trùng */
  sourceId?: string | null;
};

/** Album của chính người dùng, kèm hồ sơ (watermark, dung lượng) */
export function ownedStudioAlbum(albumId: string, user: AuthUserLike) {
  return db.studioAlbum.findFirst({ where: { id: albumId, ...editableAlbumWhere(user) }, include: { profile: true } });
}
export type IngestAlbum = NonNullable<Awaited<ReturnType<typeof ownedStudioAlbum>>>;

/** Còn đủ dung lượng cho thêm `bytes` không (ước lượng trước khi tải) */
export function checkStudioRoom(album: IngestAlbum, bytes: number) {
  if (bytes > STUDIO_LIMITS.MAX_FILE_BYTES) throw new IngestError("Ảnh vượt quá giới hạn 100MB");
  if (album.profile.storageBytes + BigInt(bytes) > storageLimitOf(album.profile)) throw new IngestError("Đã hết dung lượng lưu trữ của Studio");
}

function formatShutter(exposureTime?: number): string | undefined {
  if (!exposureTime || exposureTime <= 0) return undefined;
  if (exposureTime >= 1) return `${exposureTime}s`;
  return `1/${Math.round(1 / exposureTime)}s`;
}

async function readExif(buf: Buffer) {
  const out: Record<string, string> = {};
  try {
    const p = await exifr.parse(buf, ["Make", "Model", "LensModel", "FocalLength", "FNumber", "ExposureTime", "ISO", "DateTimeOriginal"]);
    if (p) {
      const camera = [p.Make, p.Model].filter(Boolean).join(" ").trim();
      if (camera) out.camera = camera;
      // Giờ chụp: chỉ để gom ảnh cùng cảnh khi ghép ảnh (collage.ts), không hiện cho khách (toMeta bỏ ra)
      if (p.DateTimeOriginal instanceof Date && !Number.isNaN(+p.DateTimeOriginal)) out.takenAt = p.DateTimeOriginal.toISOString();
      if (p.LensModel) out.lens = String(p.LensModel);
      if (p.FocalLength) out.focalLength = `${Math.round(p.FocalLength)}mm`;
      if (p.FNumber) out.fNumber = `f/${p.FNumber}`;
      const shutter = formatShutter(p.ExposureTime);
      if (shutter) out.shutter = shutter;
      if (p.ISO) out.iso = `ISO ${p.ISO}`;
    }
  } catch {
    // Ảnh PNG/tranh vẽ không có EXIF -> bỏ qua
  }
  return out;
}

/** Bản xem 1800px WebP, đóng logo theo cài đặt của Studio (vị trí, cỡ, độ đậm) nếu album bật (dùng cho ảnh và bản "trước khi chỉnh") */
export async function renderPreview(album: Pick<IngestAlbum, "watermarkPreview" | "profile">, img: Sharp) {
  let preview = img.resize({ width: 1800, height: 1800, fit: "inside", withoutEnlargement: true });
  if (album.watermarkPreview && album.profile.watermarkKey) {
    const wmBuf = await getFile(album.profile.watermarkKey);
    if (wmBuf) {
      const info = await preview.clone().toBuffer({ resolveWithObject: true });
      const wm = await stampLogo(wmBuf, info.info.width, info.info.height, wmSettings(album.profile));
      preview = sharp(info.data).composite([{ input: wm.input, left: wm.left, top: wm.top, blend: "over" }]);
    }
  }
  return preview.webp({ quality: 88 }).toBuffer({ resolveWithObject: true });
}

/** Logo PNG đã đổi cỡ + giảm độ đậm, kèm toạ độ đặt lên ảnh imgW × imgH */
export async function stampLogo(wmBuf: Buffer, imgW: number, imgH: number, s: ReturnType<typeof wmSettings>) {
  let logo = sharp(wmBuf).resize({ width: wmWidth(imgW, s.scale), height: imgH, fit: "inside", withoutEnlargement: true }).ensureAlpha();
  if (s.opacity < 100) {
    // dest-in: nhân kênh alpha của logo với độ đậm
    const a = Math.round((s.opacity / 100) * 255);
    logo = sharp(await logo.png().toBuffer()).composite([{ input: Buffer.from([255, 255, 255, a]), raw: { width: 1, height: 1, channels: 4 }, tile: true, blend: "dest-in" }]);
  }
  const { data, info } = await logo.png().toBuffer({ resolveWithObject: true });
  return { input: data, ...wmPlacement(imgW, imgH, info.width, info.height, s.position) };
}

export async function ingestStudioPhoto(album: IngestAlbum, raw: Buffer, mime: string, fileName: string, opts: IngestOptions = {}) {
  const origExt = STUDIO_IMAGE_TYPES[mime];
  if (!origExt) throw new IngestError("Chỉ hỗ trợ ảnh JPG, PNG, WebP, AVIF");
  checkStudioRoom(album, raw.length);

  const art = Object.fromEntries(Object.entries(opts.artwork ?? {}).map(([k, v]) => [k, (v ?? "").trim()]).filter(([, v]) => v));
  const metadata = { ...(await readExif(raw)), ...art };

  const base = sharp(raw).rotate();
  let meta;
  try {
    meta = await base.metadata();
  } catch {
    throw new IngestError("Không đọc được ảnh (file hỏng hoặc không phải ảnh)");
  }
  const thumbBuf = await base.clone().resize({ width: 640, height: 640, fit: "inside", withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();

  const previewResult = await renderPreview(album, base.clone());

  const prefix = `studio/${album.profileId}/${album.id}/${crypto.randomUUID()}`;
  const thumbKey = `${prefix}-sm.webp`;
  const previewKey = `${prefix}-lg.webp`;
  let originalKey: string | null = null;
  let storedBytes = thumbBuf.length + previewResult.data.length;
  await putFile(thumbKey, thumbBuf);
  await putFile(previewKey, previewResult.data);
  if (opts.keepOriginal) {
    originalKey = `${prefix}-orig.${origExt}`;
    await putFile(originalKey, raw);
    storedBytes += raw.length;
  }

  const media = await db.$transaction(async (tx) => {
    const created = await tx.studioMedia.create({
      data: {
        albumId: album.id,
        thumbKey,
        previewKey,
        originalKey,
        width: previewResult.info.width || meta.width || 1200,
        height: previewResult.info.height || meta.height || 800,
        sizeBytes: storedBytes,
        caption: opts.caption?.trim().slice(0, 500) || null,
        fileName: fileName.slice(0, 200) || null,
        sourceId: opts.sourceId ?? null,
        showOnFeed: opts.showOnFeed ?? true,
        metadata: Object.keys(metadata).length > 0 ? metadata : undefined,
      },
    });
    await tx.creatorProfile.update({ where: { id: album.profileId }, data: { storageBytes: { increment: BigInt(storedBytes) } } });
    return created;
  });
  album.profile.storageBytes += BigInt(storedBytes);

  revalidateTag(studioAlbumTag(album.id), { expire: 0 });
  revalidateTag(studioProfileTag(album.profile.username), { expire: 0 });
  if (album.visibility === "PUBLIC") {
    revalidateTag(STUDIO_FEED_TAG, { expire: 0 });
    // Báo người theo dõi (gộp: mỗi album tối đa 1 lần / 6 giờ)
    after(() => pushNewStudioMedia(media.id));
  }
  return media;
}
