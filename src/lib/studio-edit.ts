import "server-only";
import crypto from "node:crypto";
import exifr from "exifr";
import sharp, { type Exif, type Sharp } from "sharp";
import { db } from "@/lib/db";
import { Prisma, type StudioMedia } from "@/generated/prisma/client";
import { type PhotoEdit, type Pixels, type Blurs, applySpots, autoLook, blurSigma, blursNeeded, editIsPlain, fitCrop, geoIsPlain, lookIsPlain, lookRunner, readEdit, readLook } from "@/lib/photo-edit";
import { addStorage } from "@/lib/studio-album-save";
import { type AuthUserLike, editableAlbumWhere } from "@/lib/permissions";
import { IngestError, refreshAlbumTags, renderPreview, type IngestAlbum } from "@/lib/studio-ingest";
import { deleteFile, getFile, putFile } from "@/lib/storage";
import { storageLimitOf } from "@/lib/studio-tags";

/**
 * Lưu ảnh đã chỉnh trong album Studio. Phép tính ở photo-edit.ts; ở đây đọc file chưa chỉnh, chạy công thức trên
 * đúng cỡ gốc rồi thay thumb / bản xem / bản gốc cho khách tải. File chưa chỉnh giữ ở editBaseKey và chỉ bị xóa khi
 * xóa ảnh hoặc thay bằng file khác, nên chỉnh bao nhiêu lần cũng bắt đầu lại từ nó, không chồng nén.
 */

export type EditMedia = StudioMedia & { album: IngestAlbum };

export function editableMedia(itemId: string, user: AuthUserLike) {
  return db.studioMedia.findFirst({ where: { id: itemId, album: editableAlbumWhere(user) }, include: { album: { include: { profile: true } } } });
}

const isOriginal = (key: string) => key.includes("-orig.");
/** Bản "trước khi chỉnh" do trình chỉnh tự tạo (thợ tự tải lên thì đuôi "-before", không bao giờ bị đè) */
const isAutoBefore = (key: string | null) => !!key?.endsWith("-auto.webp");
export const baseKeyOf = (m: Pick<StudioMedia, "editBaseKey" | "originalKey" | "previewKey">) => m.editBaseKey ?? m.originalKey ?? m.previewKey;

async function readBase(m: EditMedia) {
  const buf = await getFile(baseKeyOf(m));
  if (!buf) throw new IngestError("Không tìm thấy file ảnh để chỉnh", 404);
  return buf;
}

/** Ảnh chưa chỉnh, chưa đóng logo (nếu có bản gốc), thu nhỏ cho trình chỉnh */
export async function editSource(m: EditMedia) {
  return sharp(await readBase(m)).rotate().flatten({ background: "#fff" }).resize({ width: 1800, height: 1800, fit: "inside", withoutEnlargement: true }).webp({ quality: 92 }).toBuffer();
}

const rawOf = (p: Pixels) => sharp(p.data, { raw: { width: p.w, height: p.h, channels: p.ch } });
async function toPixels(img: Sharp): Promise<Pixels> {
  const { data, info } = await img.raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height, ch: info.channels as 3 };
}

/** Xóa vết rồi xoay, lật, cắt */
async function shape(base: Buffer, edit: PhotoEdit): Promise<Pixels> {
  let p = await toPixels(sharp(base).rotate().flatten({ background: "#fff" }).toColourspace("srgb").removeAlpha());
  applySpots(p, edit.spots);
  if (geoIsPlain(edit.geo)) return p;
  if (edit.geo.turn) p = await toPixels(rawOf(p).rotate(edit.geo.turn * 90));
  if (edit.geo.flip) p = await toPixels(rawOf(p).flop());
  const { w: W, h: H } = p;
  const g = fitCrop(edit.geo, W, H);
  let cx = (g.x + g.w / 2) * W;
  let cy = (g.y + g.h / 2) * H;
  // Ảnh nghiêng: bớt 2 điểm ảnh để không dính viền pha màu nền ở góc
  const trim = g.angle ? 2 : 0;
  const w = Math.max(1, Math.min(W, Math.round(g.w * W)) - trim);
  const h = Math.max(1, Math.min(H, Math.round(g.h * H)) - trim);
  if (g.angle) {
    // Khung nới ra, tâm ảnh vẫn ở giữa
    p = await toPixels(rawOf(p).rotate(g.angle, { background: "#fff" }));
    cx += (p.w - W) / 2;
    cy += (p.h - H) / 2;
  }
  const left = Math.max(0, Math.min(p.w - w, Math.round(cx - w / 2)));
  const top = Math.max(0, Math.min(p.h - h, Math.round(cy - h / 2)));
  return toPixels(rawOf(p).extract({ left, top, width: w, height: h }));
}

/** Áp công thức màu lên ảnh đã cắt; nhường lượt giữa các dải để máy chủ vẫn trả lời yêu cầu khác */
async function paint(p: Pixels, edit: PhotoEdit, unit: number) {
  if (lookIsPlain(edit.look)) return;
  const sigma = blurSigma(unit);
  const blurs: Blurs = {};
  for (const k of blursNeeded(edit.look)) blurs[k] = (await toPixels(rawOf(p).blur(sigma[k]))).data;
  const run = lookRunner(edit.look, p, unit, blurs);
  const rows = Math.max(1, Math.ceil(1_500_000 / p.w));
  for (let y = 0; y < p.h; y += rows) {
    run(y, y + rows);
    await new Promise((r) => setImmediate(r));
  }
}

/** Giữ máy ảnh, ống kính, giờ chụp trong file khách tải về (ứng dụng ảnh xếp theo giờ chụp) */
async function keptExif(base: Buffer): Promise<Exif | null> {
  try {
    const e = await exifr.parse(base, { pick: ["Make", "Model", "Artist", "Copyright", "DateTimeOriginal", "LensModel"], reviveValues: false });
    if (!e) return null;
    const pick = (keys: string[]) => Object.fromEntries(keys.flatMap((k) => (typeof e[k] === "string" && e[k].trim() ? [[k, e[k].trim()]] : [])));
    return { IFD0: pick(["Make", "Model", "Artist", "Copyright"]), IFD2: { ...pick(["DateTimeOriginal", "LensModel"]), ColorSpace: "1" } };
  } catch {
    return null;
  }
}

/** Công thức gửi lên: cả tấm ({ edit }) hoặc chỉ màu cho nhiều ảnh ({ look, auto }), khung cắt và vết đã xóa của từng ảnh giữ nguyên */
export type EditRequest = { edit?: unknown; look?: unknown; auto?: unknown };

export async function saveEdit(m: EditMedia, req: EditRequest) {
  const base = await readBase(m);
  let edit: PhotoEdit;
  if (req.edit) edit = readEdit(req.edit);
  else {
    edit = { ...readEdit(m.edit), look: readLook(req.look) };
    if (req.auto === true) {
      const small = await toPixels(sharp(base).rotate().flatten({ background: "#fff" }).resize({ width: 800, height: 800, fit: "inside", withoutEnlargement: true }).toColourspace("srgb").removeAlpha());
      // Sáng và nhiệt màu theo từng ảnh; tông, độ rực, mịn da… theo công thức chung
      const { vibrance, ...auto } = autoLook(small);
      edit.look = { ...edit.look, ...auto, vibrance: edit.look.vibrance || vibrance };
    }
  }
  if (editIsPlain(edit)) return restoreEdit(m);

  const baseKey = baseKeyOf(m);
  const original = isOriginal(baseKey);
  // Bản xem làm nguồn đã có logo sẵn: chỉ đóng lại khi thợ chọn
  const stamp = { profile: m.album.profile, watermarkPreview: original ? m.album.watermarkPreview : edit.logo };

  let p: Pixels;
  try {
    p = await shape(base, edit);
  } catch {
    throw new IngestError("Không đọc được ảnh (file hỏng hoặc không phải ảnh)");
  }
  const meta = await sharp(base).metadata();
  const ownBefore = m.beforeKey && !isAutoBefore(m.beforeKey);
  const before = edit.before && !ownBefore ? (await renderPreview(stamp, rawOf(p))).data : null;
  await paint(p, edit, Math.max(meta.width ?? p.w, meta.height ?? p.h));

  const thumb = await rawOf(p).resize({ width: 640, height: 640, fit: "inside", withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
  const preview = await renderPreview(stamp, rawOf(p));
  let full: Buffer | null = null;
  if (original) {
    const exif = await keptExif(base);
    const out = rawOf(p).jpeg({ quality: 94, chromaSubsampling: "4:4:4" });
    full = await (exif ? out.withExif(exif) : out).toBuffer();
  }

  const beforeBytes = before ? before.length : ownBefore ? m.beforeBytes : 0;
  const prefix = `studio/${m.album.profileId}/${m.albumId}/${crypto.randomUUID()}`;
  return swapFiles(m, {
    files: [[`${prefix}-sm.webp`, thumb], [`${prefix}-lg.webp`, preview.data], ...(full ? [[`${prefix}-full.jpg`, full] as [string, Buffer]] : []), ...(before ? [[`${prefix}-auto.webp`, before] as [string, Buffer]] : [])],
    data: {
      thumbKey: `${prefix}-sm.webp`,
      previewKey: `${prefix}-lg.webp`,
      originalKey: full ? `${prefix}-full.jpg` : null,
      beforeKey: before ? `${prefix}-auto.webp` : ownBefore ? m.beforeKey : null,
      beforeBytes,
      edit: edit as unknown as Prisma.InputJsonValue,
      editBaseKey: baseKey,
      width: preview.info.width,
      height: preview.info.height,
      sizeBytes: thumb.length + preview.data.length + (full?.length ?? 0) + base.length + beforeBytes,
    },
  });
}

/** Về lại file chưa chỉnh */
export async function restoreEdit(m: EditMedia) {
  if (!m.editBaseKey) return { id: m.id, previewKey: m.previewKey, width: m.width, height: m.height, before: !!m.beforeKey };
  const base = await readBase(m);
  const original = isOriginal(m.editBaseKey);
  const prefix = `studio/${m.album.profileId}/${m.albumId}/${crypto.randomUUID()}`;
  const thumb = await sharp(base).rotate().resize({ width: 640, height: 640, fit: "inside", withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
  const files: [string, Buffer][] = [[`${prefix}-sm.webp`, thumb]];
  let size: { width?: number; height?: number };
  let previewBytes = 0;
  if (original) {
    const preview = await renderPreview(m.album, sharp(base).rotate());
    files.push([`${prefix}-lg.webp`, preview.data]);
    previewBytes = preview.data.length;
    size = preview.info;
  } else size = await sharp(base).metadata();
  const ownBefore = m.beforeKey && !isAutoBefore(m.beforeKey);
  return swapFiles(m, {
    files,
    data: {
      thumbKey: `${prefix}-sm.webp`,
      previewKey: original ? `${prefix}-lg.webp` : m.editBaseKey,
      originalKey: original ? m.editBaseKey : null,
      beforeKey: ownBefore ? m.beforeKey : null,
      beforeBytes: ownBefore ? m.beforeBytes : 0,
      edit: Prisma.DbNull,
      editBaseKey: null,
      width: size.width ?? m.width,
      height: size.height ?? m.height,
      sizeBytes: thumb.length + previewBytes + base.length + (ownBefore ? m.beforeBytes : 0),
    },
  });
}

type Swap = {
  files: [key: string, data: Buffer][];
  data: { thumbKey: string; previewKey: string; originalKey: string | null; beforeKey: string | null; beforeBytes: number; editBaseKey: string | null; sizeBytes: number; width: number; height: number; edit: Prisma.InputJsonValue | typeof Prisma.DbNull };
};

/** Ghi file mới, đổi hàng trong DB nếu ảnh chưa bị ai đổi, rồi xóa những file không còn dùng */
async function swapFiles(m: EditMedia, { files, data }: Swap) {
  const delta = data.sizeBytes - m.sizeBytes;
  const drop = (keys: (string | null)[]) => Promise.allSettled(keys.filter((k): k is string => !!k).map((k) => deleteFile(k)));
  if (delta > 0 && m.album.profile.storageBytes + BigInt(delta) > storageLimitOf(m.album.profile)) throw new IngestError("Đã hết dung lượng lưu trữ của Studio");
  const fresh = files.map(([k]) => k);
  let ok = false;
  try {
    for (const [k, buf] of files) await putFile(k, buf);
    ok = await db.$transaction(async (tx) => {
      // beforeKey cũng phải còn nguyên: thợ có thể vừa gắn ảnh trước ở tab khác
      const { count } = await tx.studioMedia.updateMany({
        where: { id: m.id, previewKey: m.previewKey, beforeKey: m.beforeKey, sizeBytes: m.sizeBytes },
        // Ảnh khác rồi: bộ lọc ảnh lỗi quét lại
        data: { ...data, qcFlags: [], qcMetrics: Prisma.DbNull },
      });
      if (count) await addStorage(tx, m.album.profileId, delta);
      return count > 0;
    });
  } finally {
    if (!ok) await drop(fresh);
  }
  if (!ok) throw new IngestError("Ảnh vừa được đổi ở nơi khác, thử lại", 409);
  const keep = new Set<string | null>([data.thumbKey, data.previewKey, data.originalKey, data.beforeKey, data.editBaseKey]);
  await drop([m.thumbKey, m.previewKey, m.originalKey, m.beforeKey, m.editBaseKey].filter((k) => !keep.has(k)));
  refreshAlbumTags(m.album);
  return { id: m.id, previewKey: data.previewKey, width: data.width, height: data.height, before: !!data.beforeKey };
}
