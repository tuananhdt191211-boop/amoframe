import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { objectSize, putFile } from "@/lib/storage";
import { STUDIO_FEED_TAG, studioAlbumTag } from "@/lib/studio-tags";
import { ownedUploadVideo, videoKeys } from "@/lib/studio-video-upload";
import { addStudioBytes, readPoster, videoErrorResponse } from "@/lib/video-server";

/** Ảnh bìa video Studio: nén lại WebP ≤ 1280px, tính vào dung lượng Studio */
export async function POST(request: Request, context: RouteContext<"/api/studio/videos/[videoId]/poster">) {
  const { videoId } = await context.params;
  try {
    const v = await ownedUploadVideo(videoId);
    const out = await readPoster(request);
    const { posterKey } = videoKeys(v.album.profileId, v.albumId, v.id, "mp4");
    const old = v.posterKey ? ((await objectSize(v.posterKey)) ?? 0) : 0;
    await putFile(posterKey, out);
    // Video đã xong thì cộng ngay; đang tải thì finishVideoUpload tính lại cả video + ảnh bìa
    if (v.ready) {
      await addStudioBytes(v.album.profileId, out.length - old);
      await db.studioAlbumVideo.update({ where: { id: v.id }, data: { posterKey, sizeBytes: Math.max(0, v.sizeBytes + out.length - old) } });
      revalidateTag(studioAlbumTag(v.albumId), { expire: 0 });
      revalidateTag(STUDIO_FEED_TAG, { expire: 0 });
    } else {
      await db.studioAlbumVideo.update({ where: { id: v.id }, data: { posterKey } });
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    return videoErrorResponse(e, "studio video poster");
  }
}
