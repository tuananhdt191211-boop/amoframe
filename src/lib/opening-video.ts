import "server-only";
import { randomBytes } from "node:crypto";
import { revalidateTag } from "next/cache";
import sharp from "sharp";
import { db } from "./db";
import { PLANS } from "./plans";
import { weddingTag } from "./public-data";
import { both } from "./site-messages";
import { createPresignedUploadUrl, deleteFile, objectExists, objectSize, putFile } from "./storage";
import { UploadError, requireOwnedWedding } from "./uploads";
import { MAX_OPENING_VIDEO_BYTES } from "./opening-video-shared";

/**
 * Video mở thiệp của cặp đôi (gói có PLANS[plan].videoOpening).
 * Trình duyệt nén video sẵn (src/lib/opening-video-client.ts: MP4 H.264, ≤720p, ≤15 giây, không tiếng, ≤8MB),
 * nên máy chủ không cần ffmpeg. Hai đường tải:
 *  - Kho R2/S3: POST …/opening-video { step: "presign" } → PUT thẳng lên kho → POST …/opening-video (multipart: key + poster).
 *  - Ổ đĩa (máy dev): POST …/opening-video (multipart: video + poster), một request ≤ 8MB (proxy cắt body > 10MB).
 * Ảnh chờ (poster) là khung hình trình duyệt chụp, nén lại bằng sharp thành WebP.
 */

const MAX_POSTER_BYTES = 3 * 1024 * 1024;
const KEY_RE = /^[a-z0-9]+\/opening-[a-z0-9]+\.mp4$/;

const newId = () => randomBytes(8).toString("hex");
const posterKeyOf = (videoKey: string) => videoKey.replace(/\.mp4$/, "-poster.webp");

async function ownedForVideo(weddingId: string) {
  const wedding = await requireOwnedWedding(weddingId);
  if (!PLANS[wedding.plan].videoOpening) {
    throw new UploadError(both("Video mở thiệp dành cho gói Premium và VIP", "Video openings come with the Premium and VIP plans"), 403);
  }
  return wedding;
}

function checkSize(sizeBytes: number) {
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) throw new UploadError(both("File video không hợp lệ", "Invalid video file"));
  if (sizeBytes > MAX_OPENING_VIDEO_BYTES) throw new UploadError(both("Video sau khi nén vẫn quá lớn (tối đa 8MB)", "The compressed video is still too large (8MB max)"));
}

/** Bước 1 (kho R2/S3): tạo khóa và link PUT ký sẵn. Ổ đĩa: trả mode "direct" để trình duyệt gửi thẳng file. */
export async function prepareOpeningVideoUpload(weddingId: string, sizeBytes: number) {
  const wedding = await ownedForVideo(weddingId);
  checkSize(sizeBytes);
  const key = `${wedding.id}/opening-${newId()}.mp4`;
  const signed = createPresignedUploadUrl(key);
  if (!signed) return { mode: "direct" as const };
  return { mode: "presigned" as const, key, uploadUrl: signed.uploadUrl, contentType: signed.contentType };
}

async function savePoster(videoKey: string, poster: File | null) {
  if (!poster || poster.size === 0) return null;
  if (poster.size > MAX_POSTER_BYTES) throw new UploadError(both("Ảnh chờ quá lớn", "The poster image is too large"));
  const webp = await sharp(Buffer.from(await poster.arrayBuffer()), { failOn: "error" })
    .resize({ width: 1080, height: 1920, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 78 })
    .toBuffer();
  const key = posterKeyOf(videoKey);
  await putFile(key, webp);
  return key;
}

/** Thay video cũ bằng video mới, xóa file cũ, làm mới thiệp công khai */
async function attach(wedding: { id: string; slug: string; openingVideoKey: string | null; openingVideoPosterKey: string | null }, key: string, posterKey: string | null) {
  await db.wedding.update({ where: { id: wedding.id }, data: { openingVideoKey: key, openingVideoPosterKey: posterKey } });
  for (const old of [wedding.openingVideoKey, wedding.openingVideoPosterKey]) {
    if (old && old !== key && old !== posterKey) await deleteFile(old).catch(() => {});
  }
  revalidateTag(weddingTag(wedding.slug), { expire: 0 });
  return { key, posterKey };
}

/** Bước 2 (kho R2/S3): kiểm tra file đã lên kho đúng chỗ, đúng cỡ, rồi lưu kèm ảnh chờ */
export async function finalizeOpeningVideoUpload(weddingId: string, key: string, poster: File | null) {
  const wedding = await ownedForVideo(weddingId);
  if (!KEY_RE.test(key) || !key.startsWith(`${wedding.id}/opening-`)) throw new UploadError(both("Khóa file không hợp lệ", "Invalid file key"), 403);
  if (!(await objectExists(key))) throw new UploadError(both("Không tìm thấy video vừa tải lên trên kho lưu trữ", "The uploaded video was not found in storage"));
  const size = await objectSize(key);
  if (size === null || size > MAX_OPENING_VIDEO_BYTES) {
    await deleteFile(key).catch(() => {});
    throw new UploadError(both("Video sau khi nén vẫn quá lớn (tối đa 8MB)", "The compressed video is still too large (8MB max)"));
  }
  return attach(wedding, key, await savePoster(key, poster));
}

/** Ổ đĩa: nhận thẳng file video (đã nén trên trình duyệt) + ảnh chờ trong một request */
export async function saveOpeningVideoDirect(weddingId: string, video: File, poster: File | null) {
  const wedding = await ownedForVideo(weddingId);
  checkSize(video.size);
  const buf = Buffer.from(await video.arrayBuffer());
  // MP4 hợp lệ có hộp "ftyp" ở byte 4–8
  if (buf.subarray(4, 8).toString("latin1") !== "ftyp") throw new UploadError(both("File không phải video MP4", "The file is not an MP4 video"));
  const key = `${wedding.id}/opening-${newId()}.mp4`;
  await putFile(key, buf);
  return attach(wedding, key, await savePoster(key, poster));
}

/** Gỡ video mở thiệp (mọi gói đều gỡ được, kể cả khi đã hạ gói) */
export async function removeOpeningVideo(weddingId: string) {
  const wedding = await requireOwnedWedding(weddingId);
  await db.wedding.update({ where: { id: wedding.id }, data: { openingVideoKey: null, openingVideoPosterKey: null } });
  for (const k of [wedding.openingVideoKey, wedding.openingVideoPosterKey]) if (k) await deleteFile(k).catch(() => {});
  revalidateTag(weddingTag(wedding.slug), { expire: 0 });
}
