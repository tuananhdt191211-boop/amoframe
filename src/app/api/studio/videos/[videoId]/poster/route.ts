import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import sharp from "sharp";
import { db } from "@/lib/db";
import { objectSize, putFile } from "@/lib/storage";
import { STUDIO_FEED_TAG, studioAlbumTag } from "@/lib/studio-tags";
import { VideoUploadError, addStudioBytes, ownedUploadVideo, videoKeys } from "@/lib/studio-video-upload";
import { msgIn } from "@/lib/site-messages";
import { getSiteLang } from "@/lib/site-lang-server";

const MAX_POSTER_BYTES = 4 * 1024 * 1024;

/** Ảnh bìa video (khung hình trình duyệt chụp): nén lại WebP ≤ 1280px, tính vào dung lượng Studio */
export async function POST(request: Request, context: RouteContext<"/api/studio/videos/[videoId]/poster">) {
  const { videoId } = await context.params;
  try {
    const v = await ownedUploadVideo(videoId);
    const input = Buffer.from(await request.arrayBuffer());
    if (!input.length || input.length > MAX_POSTER_BYTES) throw new VideoUploadError("Yêu cầu không hợp lệ");
    let out: Buffer;
    try {
      out = await sharp(input, { failOn: "error" }).resize({ width: 1280, height: 1280, fit: "inside", withoutEnlargement: true }).webp({ quality: 78 }).toBuffer();
    } catch {
      throw new VideoUploadError("Yêu cầu không hợp lệ");
    }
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
    const status = e instanceof VideoUploadError ? e.status : 500;
    if (!(e instanceof VideoUploadError)) console.error("studio video poster:", e);
    return NextResponse.json({ error: msgIn(await getSiteLang(), e instanceof VideoUploadError ? e.message : "Chưa tải được video, thử lại sau") }, { status });
  }
}
