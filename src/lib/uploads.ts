import "server-only";
import { randomBytes } from "node:crypto";
import sharp, { type OutputInfo } from "sharp";
import { db } from "./db";
import { photoFileKey } from "./media";
import { currentPlanPrices } from "./plan-prices";
import { PLANS, limitMessage } from "./plans";
import { getCurrentUser } from "./dal";
import { hasPermission } from "./permissions";
import { createPresignedUploadUrl, deleteFile, objectExists, putFile } from "./storage";

export const MAX_PHOTO_BYTES = 20 * 1024 * 1024;
export const MAX_MUSIC_BYTES = 25 * 1024 * 1024;

export class UploadError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

/** Dùng trong Route Handler: kiểm tra đăng nhập + quyền sở hữu đám cưới */
export async function requireOwnedWedding(weddingId: string) {
  // getCurrentUser coi tài khoản bị khóa là chưa đăng nhập
  const user = await getCurrentUser();
  if (!user) throw new UploadError("Vui lòng đăng nhập lại", 401);
  const canEditAny = hasPermission(user, "wedding:edit_any");
  const wedding = await db.wedding.findFirst({
    where: canEditAny ? { id: weddingId } : { id: weddingId, ownerId: user.id },
    include: { _count: { select: { photos: true } } },
  });
  if (!wedding) throw new UploadError("Không tìm thấy thiệp", 404);
  return wedding;
}

function newId() {
  return randomBytes(8).toString("hex");
}

/** Kiểm tra file ảnh, nén (xoay theo EXIF, giới hạn kích thước, WebP), lưu 2 cỡ dưới khóa mới trong thư mục của thiệp */
async function storePhotoFile(weddingId: string, file: File) {
  // Một số máy gửi ảnh không kèm loại file (type rỗng): để sharp tự nhận ra bên dưới
  if (file.type && !file.type.startsWith("image/")) throw new UploadError("File không phải ảnh");
  if (file.size > MAX_PHOTO_BYTES) throw new UploadError("Ảnh quá lớn (tối đa 20MB)");

  const input = Buffer.from(await file.arrayBuffer());
  let lg: { data: Buffer; info: OutputInfo };
  let sm: Buffer;
  try {
    const base = sharp(input, { failOn: "error" }).rotate();
    lg = await base
      .clone()
      .resize({ width: 1800, height: 1800, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer({ resolveWithObject: true });
    sm = await base
      .clone()
      .resize({ width: 640, height: 640, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 75 })
      .toBuffer();
  } catch {
    throw new UploadError(
      /hei[cf]/i.test(file.type + file.name)
        ? "Chưa đọc được ảnh HEIC trên máy chủ. Hãy chuyển ảnh sang JPG rồi tải lại."
        : "Không đọc được ảnh. Hãy thử ảnh JPG hoặc PNG khác.",
    );
  }

  const storageKey = `${weddingId}/${newId()}`;
  await putFile(photoFileKey(storageKey, "lg"), lg.data);
  await putFile(photoFileKey(storageKey, "sm"), sm);
  return { storageKey, width: lg.info.width, height: lg.info.height, sizeBytes: lg.data.length + sm.length };
}

/** Nén ảnh (xoay theo EXIF, giới hạn kích thước, WebP) và lưu 2 cỡ: lớn để xem, nhỏ cho lưới/thumbnail */
export async function savePhoto(weddingId: string, file: File) {
  const wedding = await requireOwnedWedding(weddingId);
  const limit = PLANS[wedding.plan].maxPhotos;
  if (wedding._count.photos >= limit) {
    throw new UploadError(
      limitMessage(await currentPlanPrices(), wedding.plan, "maxPhotos", "photos"),
    );
  }
  const { storageKey, width, height, sizeBytes } = await storePhotoFile(wedding.id, file);

  const last = await db.photo.findFirst({
    where: { weddingId: wedding.id },
    orderBy: { sortOrder: "desc" },
    select: { sortOrder: true },
  });
  await db.photo.create({
    data: {
      weddingId: wedding.id,
      storageKey,
      width,
      height,
      sizeBytes,
      sortOrder: (last?.sortOrder ?? 0) + 1,
    },
  });
  return wedding;
}

export async function deletePhotoFiles(storageKey: string) {
  await Promise.all([deleteFile(photoFileKey(storageKey, "lg")), deleteFile(photoFileKey(storageKey, "sm"))]);
}

/**
 * Thay file của một ảnh có sẵn bằng bản đã sửa trong trình sửa ảnh (xoay, lật, màu, bộ lọc).
 * Giữ nguyên id ảnh nên mọi chỗ đang dùng ảnh (ảnh bìa, các mục, chân dung, album) đổi theo.
 * File mới có khóa mới vì /media trả cache immutable; file cũ bị xóa sau khi DB đã trỏ sang file mới.
 * Ảnh đang công khai trên Khoảnh khắc cưới phải được duyệt lại (nội dung đã đổi).
 */
export async function replacePhoto(weddingId: string, photoId: string, file: File) {
  const wedding = await requireOwnedWedding(weddingId);
  const photo = await db.photo.findFirst({ where: { id: photoId, weddingId: wedding.id }, select: { id: true, storageKey: true, shareStatus: true } });
  if (!photo) throw new UploadError("Không tìm thấy ảnh", 404);
  const stored = await storePhotoFile(wedding.id, file);
  const updated = await db.photo.update({
    where: { id: photo.id },
    data: { ...stored, ...(photo.shareStatus === "APPROVED" ? { shareStatus: "PENDING" as const, sharedAt: new Date() } : {}) },
    select: { id: true, storageKey: true, shareStatus: true },
  });
  await deletePhotoFiles(photo.storageKey).catch((e) => console.error("replacePhoto: không xóa được file cũ", e));
  return { wedding, photo: updated, wasShared: photo.shareStatus !== "PRIVATE" };
}

const MUSIC_TYPES: Record<string, "mp3" | "m4a" | "ogg" | "wav"> = {
  "audio/mpeg": "mp3",
  "audio/mp3": "mp3",
  "audio/mp4": "m4a",
  "audio/x-m4a": "m4a",
  "audio/aac": "m4a",
  "audio/ogg": "ogg",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
};

/** Kiểm tra file nhạc, lưu vào `folder` ("{weddingId}", "user-{userId}" hoặc "library"), trả khóa file */
async function storeMusicFile(folder: string, file: File) {
  const extFromName = file.name.match(/\.(mp3|m4a|aac|ogg|wav)$/i)?.[1]?.toLowerCase();
  const normalizedExt = extFromName === "aac" ? "m4a" : (extFromName as "mp3" | "m4a" | "ogg" | "wav" | undefined);
  const ext = normalizedExt ?? MUSIC_TYPES[file.type] ?? null;
  if (!ext) throw new UploadError("Chỉ nhận file nhạc MP3, M4A, OGG hoặc WAV");
  if (file.size > MAX_MUSIC_BYTES) throw new UploadError("File nhạc quá lớn (tối đa 25MB)");
  const key = `${folder}/music-${newId()}.${ext}`;
  await putFile(key, Buffer.from(await file.arrayBuffer()));
  return key;
}

type TrackMeta = { title: string; artist?: string | null; category?: string | null };

/**
 * Người dùng tải nhạc riêng tùy thích (cả khi đang tạo thiệp mới lẫn khi sửa thiệp).
 */
export async function saveOwnTrack(weddingId: string | null, file: File, meta: TrackMeta) {
  const user = await getCurrentUser();
  if (!user) throw new UploadError("Vui lòng đăng nhập lại", 401);

  if (!weddingId) {
    const key = await storeMusicFile(`u${user.id}`, file);
    const track = await db.track.create({
      data: {
        title: meta.title,
        artist: meta.artist ?? null,
        storageKey: key,
        sizeBytes: file.size,
        ownerId: user.id,
        weddingId: null,
      },
      select: { id: true, title: true, artist: true, category: true, storageKey: true },
    });
    return { wedding: null, track, added: true };
  }

  const wedding = await requireOwnedWedding(weddingId);
  const max = PLANS[wedding.plan].maxTracks;
  const playlist = await db.weddingTrack.findMany({ where: { weddingId: wedding.id }, select: { sortOrder: true } });

  const key = await storeMusicFile(wedding.id, file);
  const track = await db.track.create({
    data: {
      title: meta.title,
      artist: meta.artist ?? null,
      storageKey: key,
      sizeBytes: file.size,
      ownerId: wedding.ownerId,
      weddingId: wedding.id,
    },
    select: { id: true, title: true, artist: true, category: true, storageKey: true },
  });
  const added = playlist.length < max;
  if (added) {
    const last = Math.max(-1, ...playlist.map((p) => p.sortOrder));
    await db.weddingTrack.create({ data: { weddingId: wedding.id, trackId: track.id, sortOrder: last + 1 } });
  }
  return { wedding, track, added };
}

/** Admin thêm bài vào kho nhạc chung (gọi sau khi đã kiểm tra quyền admin) */
export async function saveLibraryTrack(file: File, meta: TrackMeta) {
  const key = await storeMusicFile("library", file);
  return db.track.create({
    data: { title: meta.title, artist: meta.artist ?? null, category: meta.category ?? null, storageKey: key, sizeBytes: file.size },
    select: { id: true },
  });
}


function parseAudioExt(filename: string, mimeType = "") {
  const extFromName = filename.match(/\.(mp3|m4a|aac|ogg|wav)$/i)?.[1]?.toLowerCase();
  const normalizedExt = extFromName === "aac" ? "m4a" : (extFromName as "mp3" | "m4a" | "ogg" | "wav" | undefined);
  return normalizedExt ?? MUSIC_TYPES[mimeType] ?? null;
}

/** Bước 1 Presigned Upload: kiểm tra quyền, dung lượng <= 25MB và cấp link đẩy thẳng lên R2/S3 */
export async function prepareOwnTrackUpload(
  weddingId: string | null,
  input: { filename: string; sizeBytes: number; contentType?: string },
) {
  const user = await getCurrentUser();
  if (!user) throw new UploadError("Vui lòng đăng nhập lại", 401);

  const ext = parseAudioExt(input.filename, input.contentType);
  if (!ext) throw new UploadError("Chỉ nhận file nhạc MP3, M4A, OGG hoặc WAV");
  if (!Number.isFinite(input.sizeBytes) || input.sizeBytes <= 0) throw new UploadError("File nhạc không hợp lệ");
  if (input.sizeBytes > MAX_MUSIC_BYTES) throw new UploadError("File nhạc quá lớn (tối đa 25MB)");

  const folder = weddingId ? (await requireOwnedWedding(weddingId)).id : `u${user.id}`;
  const key = `${folder}/music-${newId()}.${ext}`;
  const signed = createPresignedUploadUrl(key);
  if (!signed) return { mode: "direct" as const };

  return {
    mode: "presigned" as const,
    key,
    uploadUrl: signed.uploadUrl,
    contentType: signed.contentType,
  };
}

/** Bước 2 Presigned Upload: xác nhận file đã lên R2 và lưu vào DB */
export async function finalizeOwnTrackUpload(
  weddingId: string | null,
  input: { key: string; filename: string; sizeBytes: number },
  meta: TrackMeta,
) {
  const user = await getCurrentUser();
  if (!user) throw new UploadError("Vui lòng đăng nhập lại", 401);

  const wedding = weddingId ? await requireOwnedWedding(weddingId) : null;
  const expectedPrefix = wedding ? `${wedding.id}/music-` : `u${user.id}/music-`;
  if (!input.key.startsWith(expectedPrefix)) {
    throw new UploadError("Khóa file không hợp lệ", 403);
  }
  if (!(await objectExists(input.key))) {
    throw new UploadError("Không tìm thấy file vừa tải lên trên kho lưu trữ", 400);
  }

  if (!wedding) {
    const track = await db.track.create({
      data: {
        title: meta.title,
        artist: meta.artist ?? null,
        storageKey: input.key,
        sizeBytes: Math.min(MAX_MUSIC_BYTES, Math.max(1, Math.trunc(input.sizeBytes))),
        ownerId: user.id,
        weddingId: null,
      },
      select: { id: true, title: true, artist: true, category: true, storageKey: true },
    });
    return { wedding: null, track, added: true };
  }

  const max = PLANS[wedding.plan].maxTracks;
  const playlist = await db.weddingTrack.findMany({ where: { weddingId: wedding.id }, select: { sortOrder: true } });
  const track = await db.track.create({
    data: {
      title: meta.title,
      artist: meta.artist ?? null,
      storageKey: input.key,
      sizeBytes: Math.min(MAX_MUSIC_BYTES, Math.max(1, Math.trunc(input.sizeBytes))),
      ownerId: wedding.ownerId,
      weddingId: wedding.id,
    },
    select: { id: true, title: true, artist: true, category: true, storageKey: true },
  });
  const added = playlist.length < max;
  if (added) {
    const last = Math.max(-1, ...playlist.map((p) => p.sortOrder));
    await db.weddingTrack.create({ data: { weddingId: wedding.id, trackId: track.id, sortOrder: last + 1 } });
  }
  return { wedding, track, added };
}
