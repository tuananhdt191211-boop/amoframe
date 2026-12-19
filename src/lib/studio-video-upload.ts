import "server-only";
import { db } from "./db";
import { getCurrentUser } from "./dal";
import { both } from "./site-messages";
import { STUDIO_LIMITS } from "./studio-tags";
import { MAX_ALBUM_VIDEOS, VIDEO_CHUNK_BYTES, uploadVideoExt } from "./studio-video";
import { createPresignedUploadUrl, deleteFile, objectSize, storageMode } from "./storage";

/**
 * Tải video Studio lên kho (provider "upload"), ba bước:
 *  1. startVideoUpload: kiểm tra chủ album, số video, 1GB/video và dung lượng Studio; tạo dòng ready=false
 *     và GIỮ CHỖ dung lượng khai báo trong CreatorProfile.storageBytes (hai lượt tải song song không vượt hạn mức).
 *  2. Trình duyệt đẩy file: S3/R2 bằng link PUT ký sẵn; ổ đĩa thì từng khúc VIDEO_CHUNK_BYTES qua
 *     PUT /api/studio/videos/[id]/chunk. Ảnh bìa (khung hình chụp trên trình duyệt) qua POST …/poster.
 *  3. finishVideoUpload: đo file thật trên kho, đổi phần giữ chỗ thành dung lượng thật, ready=true.
 * Video dở dang (đóng tab giữa chừng) vẫn hiện cho chủ album với nút Xóa, xóa thì trả lại dung lượng.
 */

export class VideoUploadError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

const KEY_ID_RE = /^[a-z0-9]+$/;

export const videoKeys = (profileId: string, albumId: string, videoId: string, ext: string) => ({
  storageKey: `studio/${profileId}/${albumId}/v-${videoId}.${ext}`,
  posterKey: `studio/${profileId}/${albumId}/v-${videoId}-poster.webp`,
});

/** Video tải lên của chính chủ đang đăng nhập (route handler / action) */
export async function ownedUploadVideo(videoId: string) {
  const user = await getCurrentUser();
  if (!user) throw new VideoUploadError("Vui lòng đăng nhập lại", 401);
  const v = await db.studioAlbumVideo.findFirst({
    where: { id: videoId, provider: "upload", album: { profile: { userId: user.id } } },
    select: { id: true, albumId: true, storageKey: true, posterKey: true, sizeBytes: true, ready: true, album: { select: { profileId: true } } },
  });
  if (!v || !v.storageKey) throw new VideoUploadError("Không tìm thấy video", 404);
  return v;
}

/** Cộng / trừ dung lượng Studio, không xuống dưới 0 */
export async function addStudioBytes(profileId: string, delta: number) {
  if (!delta) return;
  if (delta > 0) {
    await db.creatorProfile.update({ where: { id: profileId }, data: { storageBytes: { increment: BigInt(delta) } } });
    return;
  }
  await db.$transaction(async (tx) => {
    const p = await tx.creatorProfile.findUnique({ where: { id: profileId }, select: { storageBytes: true } });
    if (!p) return;
    const next = p.storageBytes + BigInt(delta);
    await tx.creatorProfile.update({ where: { id: profileId }, data: { storageBytes: next > BigInt(0) ? next : BigInt(0) } });
  });
}

export type StartVideoInput = { albumId: string; fileName: string; size: number; type: string; title?: string | null; durationSec?: number | null; width?: number | null; height?: number | null };

export async function startVideoUpload(input: StartVideoInput) {
  const user = await getCurrentUser();
  if (!user) throw new VideoUploadError("Vui lòng đăng nhập lại", 401);
  const album = await db.studioAlbum.findFirst({
    where: { id: String(input.albumId), profile: { userId: user.id } },
    select: { id: true, profileId: true, _count: { select: { videos: true } } },
  });
  if (!album || !KEY_ID_RE.test(album.id) || !KEY_ID_RE.test(album.profileId)) throw new VideoUploadError("Không tìm thấy album", 404);
  if (album._count.videos >= MAX_ALBUM_VIDEOS) throw new VideoUploadError(both(`Mỗi album tối đa ${MAX_ALBUM_VIDEOS} video`, `At most ${MAX_ALBUM_VIDEOS} videos per album`));

  const ext = uploadVideoExt(String(input.fileName ?? ""), String(input.type ?? ""));
  if (!ext) throw new VideoUploadError("Chỉ nhận video MP4, MOV hoặc WebM");
  const size = Math.trunc(Number(input.size));
  if (!Number.isFinite(size) || size <= 0) throw new VideoUploadError("File video không hợp lệ");
  if (size > STUDIO_LIMITS.MAX_VIDEO_BYTES) throw new VideoUploadError("Video quá lớn (tối đa 1GB). Hãy xuất bản nhẹ hơn, VD 1080p H.264.");

  const num = (v: unknown, max: number) => {
    const n = Math.round(Number(v));
    return Number.isFinite(n) && n > 0 && n <= max ? n : null;
  };
  const title = String(input.title ?? "").trim().replace(/\s+/g, " ").slice(0, 120) || String(input.fileName ?? "").replace(/\.[^.]+$/, "").slice(0, 120) || null;

  // Giữ chỗ dung lượng: chỉ cộng khi còn đủ (một câu lệnh, an toàn khi tải song song)
  const room = STUDIO_LIMITS.MAX_STORAGE_BYTES - BigInt(size);
  const reserved = await db.creatorProfile.updateMany({
    where: { id: album.profileId, storageBytes: { lte: room } },
    data: { storageBytes: { increment: BigInt(size) } },
  });
  if (reserved.count !== 1) throw new VideoUploadError("Studio đã gần hết dung lượng 20GB. Xóa bớt ảnh / video cũ rồi thử lại.");

  try {
    const row = await db.studioAlbumVideo.create({
      data: {
        albumId: album.id,
        provider: "upload",
        ref: "",
        url: "",
        title,
        sortOrder: album._count.videos,
        sizeBytes: size,
        durationSec: num(input.durationSec, 24 * 3600),
        width: num(input.width, 16384),
        height: num(input.height, 16384),
        ready: false,
      },
      select: { id: true },
    });
    if (!KEY_ID_RE.test(row.id)) throw new Error("id video không hợp lệ");
    const keys = videoKeys(album.profileId, album.id, row.id, ext);
    await db.studioAlbumVideo.update({ where: { id: row.id }, data: { storageKey: keys.storageKey } });

    if (storageMode() === "s3") {
      // Link PUT sống 2 giờ (chỉ cần còn hạn lúc bắt đầu gửi; 1GB qua mạng chậm vẫn kịp)
      const signed = createPresignedUploadUrl(keys.storageKey, 2 * 3600)!;
      return { id: row.id, mode: "presigned" as const, uploadUrl: signed.uploadUrl, contentType: signed.contentType };
    }
    return { id: row.id, mode: "chunks" as const, chunkUrl: `/api/studio/videos/${row.id}/chunk`, chunkSize: VIDEO_CHUNK_BYTES };
  } catch (e) {
    await addStudioBytes(album.profileId, -size);
    throw e;
  }
}

/** Đo file thật trên kho rồi mở video cho khách */
export async function finishVideoUpload(videoId: string) {
  const v = await ownedUploadVideo(videoId);
  const actual = await objectSize(v.storageKey!);
  if (actual === null || actual === 0) throw new VideoUploadError("Chưa thấy file video trên kho. Hãy tải lại.");
  if (actual > STUDIO_LIMITS.MAX_VIDEO_BYTES) {
    await removeUploadVideo(v);
    throw new VideoUploadError("Video quá lớn (tối đa 1GB). Hãy xuất bản nhẹ hơn, VD 1080p H.264.");
  }
  const poster = v.posterKey ? ((await objectSize(v.posterKey)) ?? 0) : 0;
  const total = actual + poster;
  await addStudioBytes(v.album.profileId, total - v.sizeBytes);
  await db.studioAlbumVideo.update({ where: { id: v.id }, data: { sizeBytes: total, ready: true } });
  return v;
}

/** Xóa file + dòng của một video tải lên và trả lại dung lượng */
export async function removeUploadVideo(v: { id: string; storageKey: string | null; posterKey: string | null; sizeBytes: number; album: { profileId: string } }) {
  await db.studioAlbumVideo.delete({ where: { id: v.id } }).catch(() => undefined);
  await addStudioBytes(v.album.profileId, -v.sizeBytes);
  await Promise.all([v.storageKey ? deleteFile(v.storageKey).catch(() => undefined) : null, v.posterKey ? deleteFile(v.posterKey).catch(() => undefined) : null]);
}
