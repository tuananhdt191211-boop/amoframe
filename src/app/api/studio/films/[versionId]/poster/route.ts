import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { filmPosterKey, ownedVersion } from "@/lib/film-server";
import { putFile } from "@/lib/storage";
import { VideoUploadError, readPoster, videoErrorResponse } from "@/lib/video-server";

/** Ảnh bìa bản dựng, gửi trước khi đẩy video; finishFilmUpload tính dung lượng cả hai */
export async function POST(request: Request, context: RouteContext<"/api/studio/films/[versionId]/poster">) {
  const { versionId } = await context.params;
  try {
    const v = await ownedVersion(versionId);
    if (v.ready) throw new VideoUploadError("Yêu cầu không hợp lệ");
    const posterKey = filmPosterKey(v);
    await putFile(posterKey, await readPoster(request));
    await db.studioFilmVersion.update({ where: { id: v.id }, data: { posterKey } });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return videoErrorResponse(e, "film poster");
  }
}
