import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { feedVideoKeys, ownedFeedVideo } from "@/lib/feed-video";
import { putFile } from "@/lib/storage";
import { readPoster, videoErrorResponse } from "@/lib/video-server";

/** Ảnh bìa video bài Cộng đồng (gửi trước khi hoàn tất tải; finishFeedVideo tính cả dung lượng ảnh bìa) */
export async function POST(request: Request, context: RouteContext<"/api/cong-dong/videos/[videoId]/poster">) {
  const { videoId } = await context.params;
  try {
    const v = await ownedFeedVideo(videoId);
    if (v.ready) return NextResponse.json({ error: "Yêu cầu không hợp lệ" }, { status: 400 });
    const out = await readPoster(request);
    const { posterKey } = feedVideoKeys(v.ownerId, v.id, "mp4");
    await putFile(posterKey, out);
    await db.feedVideo.update({ where: { id: v.id }, data: { posterKey } });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return videoErrorResponse(e, "feed video poster");
  }
}
