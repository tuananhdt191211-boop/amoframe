import { ApiError, appRoute, appStudio, checkState, readBody, refreshTags, toForm } from "@/lib/app-api";
import { albumLock } from "@/lib/app-album";
import { readAlbum } from "@/lib/app-data";
import { UNSORTED } from "@/lib/album-order";
import { db } from "@/lib/db";
import { arrangeAlbum } from "@/lib/studio-arrange";
import { removeStudioAlbum, removeStudioMedia, saveAlbumSettingsFor } from "@/lib/studio-album-save";
import { STUDIO_FEED_TAG, studioAlbumTag, studioProfileTag } from "@/lib/studio-tags";

type Ctx = RouteContext<"/api/app/albums/[id]">;

async function own(profileId: string, id: string) {
  const album = await db.studioAlbum.findFirst({ where: { id, profileId }, select: { id: true, profileId: true, visibility: true, passcodeHash: true } });
  if (!album) throw new ApiError("Không tìm thấy album", 404);
  return album;
}

export async function GET(request: Request, { params }: Ctx) {
  return appRoute(request, async () => {
    const profile = await appStudio();
    const { id } = await params;
    // App mở lại album sau mỗi lượt tải: đưa ảnh vừa tải vào đúng chỗ trước khi trả danh sách
    const fresh = await db.studioMedia.findFirst({ where: { albumId: id, sortOrder: UNSORTED, album: { profileId: profile.id } }, select: { id: true } });
    if (fresh) {
      await arrangeAlbum(id);
      refreshTags(studioAlbumTag(id), studioProfileTag(profile.username), STUDIO_FEED_TAG);
    }
    const album = await readAlbum(profile, id);
    if (!album) throw new ApiError("Không tìm thấy album", 404);
    return album;
  });
}

/** { hide: [id ảnh] } | { show: [id ảnh] } | { reopen: visitorId } | { passcode }: đặt PIN mới để gửi khách | { settings: {…} }: mọi ô của form cài đặt album trên web | { remove: id ảnh }: xóa hẳn */
export async function PATCH(request: Request, { params }: Ctx) {
  return appRoute(request, async (lang) => {
    const profile = await appStudio();
    const { id } = await params;
    const album = await own(profile.id, id);
    const body = await readBody(request);
    const ids = (v: unknown) => (Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, 5000) : []);
    for (const [list, hiddenAt] of [[ids(body.hide), new Date()], [ids(body.show), null]] as const) {
      if (list.length) await db.studioMedia.updateMany({ where: { albumId: id, id: { in: list } }, data: { hiddenAt } });
    }
    if (typeof body.reopen === "string") await db.studioPickSubmit.deleteMany({ where: { albumId: id, visitorId: body.reopen } });
    if (body.passcode !== undefined) await db.studioAlbum.update({ where: { id }, data: await albumLock(body.passcode) });
    if (body.settings && typeof body.settings === "object") checkState(await saveAlbumSettingsFor(album, toForm(body.settings as Record<string, unknown>)), lang);
    if (typeof body.remove === "string") {
      const media = await db.studioMedia.findFirst({ where: { id: body.remove, albumId: id }, include: { album: { select: { profileId: true, profile: { select: { storageBytes: true } } } } } });
      if (media) await removeStudioMedia(media);
    }
    refreshTags(studioAlbumTag(id), studioProfileTag(profile.username), STUDIO_FEED_TAG);
    return readAlbum(profile, id);
  });
}

/** Xóa cả album cùng ảnh, video bên trong */
export async function DELETE(request: Request, { params }: Ctx) {
  return appRoute(request, async () => {
    const profile = await appStudio();
    const album = await own(profile.id, (await params).id);
    await removeStudioAlbum(album);
    refreshTags(studioAlbumTag(album.id), studioProfileTag(profile.username), STUDIO_FEED_TAG);
    return { ok: true };
  });
}
