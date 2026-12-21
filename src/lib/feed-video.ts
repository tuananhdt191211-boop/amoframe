import "server-only";
import { db } from "./db";
import { getCurrentUser } from "./dal";
import { STUDIO_LIMITS } from "./studio-tags";
import { deleteFile, objectSize } from "./storage";
import { VideoUploadError, addStudioBytes, checkVideoFile, metaNum, reserveStudioBytes, tooBigError, uploadTarget } from "./video-server";

/**
 * Video trong bài Cộng đồng (FeedVideo, tối đa 1 mỗi bài), cùng cách tải với video Studio:
 *  1. startFeedVideo: cần hồ sơ Studio (dung lượng tính vào dung lượng của Studio), giữ chỗ dung lượng, tạo dòng chưa gắn bài.
 *  2. Trình duyệt đẩy file (R2 link ký sẵn / ổ đĩa từng khúc qua /api/cong-dong/videos/[id]/chunk), ảnh bìa qua …/poster.
 *  3. finishFeedVideo: đo file thật, ready=true. createFeedPost / updateFeedPost gắn video (chỉ video của chính người đăng,
 *     đã xong, chưa thuộc bài nào). Video chưa gắn bài quá 1 ngày bị xóa ở lần tải video kế tiếp của người đó.
 */

const KEY_ID_RE = /^[a-z0-9]+$/;
/** Video đang chờ gắn bài cùng lúc của một người (chống giữ chỗ dung lượng rồi bỏ) */
const MAX_PENDING = 3;

export const feedVideoKeys = (userId: string, videoId: string, ext: string) => ({
  storageKey: `feed/${userId}/v-${videoId}.${ext}`,
  posterKey: `feed/${userId}/v-${videoId}-poster.webp`,
});

export const feedVideoUrl = (id: string) => `/api/cong-dong/videos/${id}`;
export const feedVideoPosterUrl = (posterKey: string) => `/media/${posterKey}`;

type Row = { id: string; storageKey: string; posterKey: string | null; sizeBytes: number; profileId: string };

/** Video của chính người đang đăng nhập */
export async function ownedFeedVideo(videoId: string) {
  const user = await getCurrentUser();
  if (!user) throw new VideoUploadError("Vui lòng đăng nhập lại", 401);
  const v = await db.feedVideo.findFirst({
    where: { id: String(videoId), ownerId: user.id },
    select: { id: true, ownerId: true, postId: true, storageKey: true, posterKey: true, sizeBytes: true, profileId: true, ready: true },
  });
  if (!v) throw new VideoUploadError("Không tìm thấy video", 404);
  return v;
}

/** Xóa file + dòng và trả lại dung lượng Studio */
export async function removeFeedVideo(v: Row) {
  await db.feedVideo.delete({ where: { id: v.id } }).catch(() => undefined);
  await addStudioBytes(v.profileId, -v.sizeBytes);
  await Promise.all([deleteFile(v.storageKey).catch(() => undefined), v.posterKey ? deleteFile(v.posterKey).catch(() => undefined) : null]);
}

export async function startFeedVideo(input: { fileName: string; size: number; type: string; durationSec?: number | null; width?: number | null; height?: number | null }) {
  const user = await getCurrentUser();
  if (!user) throw new VideoUploadError("Vui lòng đăng nhập lại", 401);
  if (!KEY_ID_RE.test(user.id)) throw new VideoUploadError("Yêu cầu không hợp lệ");
  const profile = await db.creatorProfile.findUnique({ where: { userId: user.id }, select: { id: true } });
  if (!profile) throw new VideoUploadError("Tạo hồ sơ Studio (miễn phí) để đăng video: video tính vào dung lượng của Studio.");
  const { ext, size } = checkVideoFile(input.fileName, input.type, input.size);

  // Dọn video tải lên mà không đăng (quá 1 ngày), rồi giới hạn số video đang chờ
  const stale = await db.feedVideo.findMany({
    where: { ownerId: user.id, postId: null, createdAt: { lt: new Date(Date.now() - 86_400_000) } },
    select: { id: true, storageKey: true, posterKey: true, sizeBytes: true, profileId: true },
  });
  for (const v of stale) await removeFeedVideo(v);
  const pending = await db.feedVideo.count({ where: { ownerId: user.id, postId: null } });
  if (pending >= MAX_PENDING) throw new VideoUploadError("Bạn đang có vài video tải lên chưa đăng. Đăng hoặc bỏ chúng trước nhé.");

  await reserveStudioBytes(profile.id, size);
  try {
    const row = await db.feedVideo.create({
      data: {
        ownerId: user.id,
        profileId: profile.id,
        storageKey: "",
        sizeBytes: size,
        durationSec: metaNum(input.durationSec, 24 * 3600),
        width: metaNum(input.width, 16384),
        height: metaNum(input.height, 16384),
      },
      select: { id: true },
    });
    if (!KEY_ID_RE.test(row.id)) throw new Error("id video không hợp lệ");
    const keys = feedVideoKeys(user.id, row.id, ext);
    await db.feedVideo.update({ where: { id: row.id }, data: { storageKey: keys.storageKey } });
    return uploadTarget(row.id, keys.storageKey, `/api/cong-dong/videos/${row.id}/chunk`);
  } catch (e) {
    await addStudioBytes(profile.id, -size);
    throw e;
  }
}

/** Đo file thật trên kho, đổi phần giữ chỗ thành dung lượng thật (video + ảnh bìa) */
export async function finishFeedVideo(videoId: string) {
  const v = await ownedFeedVideo(videoId);
  if (v.ready) return v;
  const actual = await objectSize(v.storageKey);
  if (actual === null || actual === 0) throw new VideoUploadError("Chưa thấy file video trên kho. Hãy tải lại.");
  if (actual > STUDIO_LIMITS.MAX_VIDEO_BYTES) {
    await removeFeedVideo(v);
    throw tooBigError();
  }
  const poster = v.posterKey ? ((await objectSize(v.posterKey)) ?? 0) : 0;
  const total = actual + poster;
  await addStudioBytes(v.profileId, total - v.sizeBytes);
  await db.feedVideo.update({ where: { id: v.id }, data: { sizeBytes: total, ready: true } });
  return v;
}
