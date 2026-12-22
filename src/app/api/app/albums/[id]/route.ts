import { revalidateTag } from "next/cache";
import { ApiError, appRoute, appStudio, readBody } from "@/lib/app-api";
import { albumLock } from "@/lib/app-album";
import { readAlbum } from "@/lib/app-data";
import { db } from "@/lib/db";
import { STUDIO_FEED_TAG, studioAlbumTag, studioProfileTag } from "@/lib/studio-tags";

type Ctx = RouteContext<"/api/app/albums/[id]">;

export async function GET(request: Request, { params }: Ctx) {
  return appRoute(request, async () => {
    const album = await readAlbum(await appStudio(), (await params).id);
    if (!album) throw new ApiError("Không tìm thấy album", 404);
    return album;
  });
}

/** { hide: [id ảnh] } | { show: [id ảnh] } | { reopen: visitorId } | { passcode }: đặt PIN mới để gửi khách */
export async function PATCH(request: Request, { params }: Ctx) {
  return appRoute(request, async () => {
    const profile = await appStudio();
    const { id } = await params;
    if (!(await db.studioAlbum.count({ where: { id, profileId: profile.id } }))) throw new ApiError("Không tìm thấy album", 404);
    const body = await readBody(request);
    const ids = (v: unknown) => (Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, 5000) : []);
    for (const [list, hiddenAt] of [[ids(body.hide), new Date()], [ids(body.show), null]] as const) {
      if (list.length) await db.studioMedia.updateMany({ where: { albumId: id, id: { in: list } }, data: { hiddenAt } });
    }
    if (typeof body.reopen === "string") await db.studioPickSubmit.deleteMany({ where: { albumId: id, visitorId: body.reopen } });
    if (body.passcode !== undefined) await db.studioAlbum.update({ where: { id }, data: await albumLock(body.passcode) });
    for (const tag of [studioAlbumTag(id), studioProfileTag(profile.username), STUDIO_FEED_TAG]) revalidateTag(tag, { expire: 0 });
    return readAlbum(profile, id);
  });
}
