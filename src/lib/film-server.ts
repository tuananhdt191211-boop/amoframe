import "server-only";
import { getCurrentUser } from "./dal";
import { db } from "./db";
import { FILM_LIMITS, FILM_TOKEN_RE } from "./film-rules";
import { both } from "./site-messages";
import { deleteFile, deleteStudioFolder, objectSize } from "./storage";
import { STUDIO_LIMITS, isCreatorRole } from "./studio-tags";
import { VideoUploadError, addStudioBytes, checkVideoFile, metaNum, reserveStudioBytes, tooBigError, uploadTarget } from "./video-server";

/**
 * Duyệt phim, phần kho và truy vấn. Tải bản dựng lên theo đúng ba bước của video album (studio-video-upload.ts):
 * giữ chỗ dung lượng, trình duyệt đẩy thẳng lên kho, đo file thật rồi mở cho khách.
 * File nằm ở studio/{profileId}/{filmId}/…, ngoài mọi album: bản dựng chưa duyệt không bao giờ lộ ở album hay Khám phá.
 */

/** Studio của người đang đăng nhập (chỉ thợ); null nếu không có */
export async function myFilmStudio() {
  const user = await getCurrentUser();
  if (!user) return null;
  const p = await db.creatorProfile.findUnique({ where: { userId: user.id }, select: { id: true, role: true } });
  return p && isCreatorRole(p.role) ? p : null;
}

export async function ownedVersion(versionId: string) {
  const studio = await myFilmStudio();
  if (!studio) throw new VideoUploadError("Vui lòng đăng nhập lại", 401);
  const v = await db.studioFilmVersion.findFirst({
    where: { id: String(versionId), film: { profileId: studio.id } },
    select: { id: true, filmId: true, number: true, storageKey: true, posterKey: true, sizeBytes: true, ready: true, film: { select: { profileId: true } } },
  });
  if (!v) throw new VideoUploadError("Không tìm thấy video", 404);
  return v;
}
type Version = Awaited<ReturnType<typeof ownedVersion>>;

export const filmPosterKey = (v: { id: string; filmId: string; film: { profileId: string } }) => `studio/${v.film.profileId}/${v.filmId}/v-${v.id}-poster.webp`;

export type StartFilmInput = { filmId: string; fileName: string; size: number; type: string; message?: string | null; durationSec?: number | null; width?: number | null; height?: number | null };

export async function startFilmUpload(input: StartFilmInput) {
  const studio = await myFilmStudio();
  if (!studio) throw new VideoUploadError("Vui lòng đăng nhập lại", 401);
  const film = await db.studioFilm.findFirst({
    where: { id: String(input.filmId), profileId: studio.id },
    select: { id: true, versions: { orderBy: { number: "desc" }, select: { number: true, ready: true } } },
  });
  if (!film) throw new VideoUploadError("Không tìm thấy phim", 404);
  if (film.versions.some((v) => !v.ready)) throw new VideoUploadError("Có một bản đang tải dở. Xóa bản đó rồi tải lại.");
  if (film.versions.length >= FILM_LIMITS.versions) throw new VideoUploadError(both(`Mỗi phim tối đa ${FILM_LIMITS.versions} bản`, `At most ${FILM_LIMITS.versions} cuts per film`));
  const { ext, size } = checkVideoFile(input.fileName, input.type, input.size);

  await reserveStudioBytes(studio.id, size);
  try {
    const row = await db.studioFilmVersion.create({
      data: {
        filmId: film.id,
        number: (film.versions[0]?.number ?? 0) + 1,
        message: String(input.message ?? "").trim().slice(0, FILM_LIMITS.message) || null,
        sizeBytes: size,
        durationSec: metaNum(input.durationSec, 24 * 3600),
        width: metaNum(input.width, 16384),
        height: metaNum(input.height, 16384),
      },
      select: { id: true },
    });
    const storageKey = `studio/${studio.id}/${film.id}/v-${row.id}.${ext}`;
    await db.studioFilmVersion.update({ where: { id: row.id }, data: { storageKey } });
    return uploadTarget(row.id, storageKey, `/api/studio/films/${row.id}/chunk`);
  } catch (e) {
    await addStudioBytes(studio.id, -size);
    throw e;
  }
}

/** Đo file thật, mở bản mới cho khách; lời duyệt của bản trước không còn hiệu lực */
export async function finishFilmUpload(versionId: string) {
  const v = await ownedVersion(versionId);
  if (v.ready) return v;
  const actual = v.storageKey ? await objectSize(v.storageKey) : null;
  if (!actual) throw new VideoUploadError("Chưa thấy file video trên kho. Hãy tải lại.");
  if (actual > STUDIO_LIMITS.MAX_VIDEO_BYTES) {
    await removeVersion(v);
    throw tooBigError();
  }
  const total = actual + (v.posterKey ? ((await objectSize(v.posterKey)) ?? 0) : 0);
  const done = await db.studioFilmVersion.updateMany({ where: { id: v.id, ready: false }, data: { sizeBytes: total, ready: true } });
  if (done.count === 1) {
    await addStudioBytes(v.film.profileId, total - v.sizeBytes);
    await db.studioFilm.update({ where: { id: v.filmId }, data: { approvedAt: null, approvedName: null } });
  }
  return v;
}

const dropFiles = (v: Version) => Promise.all([v.storageKey, v.posterKey].map((k) => (k ? deleteFile(k).catch(() => undefined) : null)));

/** Xóa hẳn một bản (kèm góp ý) và trả lại dung lượng */
export async function removeVersion(v: Version) {
  const gone = await db.studioFilmVersion.deleteMany({ where: { id: v.id } });
  if (gone.count !== 1) return;
  await addStudioBytes(v.film.profileId, -v.sizeBytes);
  await dropFiles(v);
}

/** Chỉ xóa file video của bản cũ cho nhẹ kho, giữ lại góp ý */
export async function purgeVersionFile(v: Version) {
  const gone = await db.studioFilmVersion.updateMany({ where: { id: v.id, ready: true, storageKey: { not: null } }, data: { storageKey: null, posterKey: null, sizeBytes: 0 } });
  if (gone.count !== 1) return;
  await addStudioBytes(v.film.profileId, -v.sizeBytes);
  await dropFiles(v);
}

export async function removeFilm(film: { id: string; profileId: string }) {
  const used = await db.studioFilmVersion.aggregate({ where: { filmId: film.id }, _sum: { sizeBytes: true } });
  const gone = await db.studioFilm.deleteMany({ where: { id: film.id, profileId: film.profileId } });
  if (gone.count !== 1) return;
  await addStudioBytes(film.profileId, -(used._sum.sizeBytes ?? 0));
  await deleteStudioFolder(film.profileId, film.id).catch(() => undefined);
}

/** Phim theo link gửi khách, kèm các bản đã tải xong (mới nhất trước) và góp ý */
export async function filmByToken(token: string) {
  if (!FILM_TOKEN_RE.test(token)) return null;
  const film = await db.studioFilm.findUnique({
    where: { token },
    include: {
      profile: { select: { id: true, userId: true, username: true, displayName: true, role: true, avatarKey: true, isPublic: true, contactZalo: true, user: { select: { blockedAt: true } } } },
      versions: { where: { ready: true }, orderBy: { number: "desc" }, include: { notes: { orderBy: [{ startSec: "asc" }, { createdAt: "asc" }] } } },
    },
  });
  return film && !film.profile.user.blockedAt ? film : null;
}
