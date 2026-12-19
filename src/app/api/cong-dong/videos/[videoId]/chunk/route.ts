import { ownedFeedVideo } from "@/lib/feed-video";
import { receiveVideoChunk, videoErrorResponse } from "@/lib/video-server";

/** Kho ổ đĩa: nhận video bài Cộng đồng từng khúc (xem receiveVideoChunk) */
export async function PUT(request: Request, context: RouteContext<"/api/cong-dong/videos/[videoId]/chunk">) {
  const { videoId } = await context.params;
  try {
    const v = await ownedFeedVideo(videoId);
    return await receiveVideoChunk(request, v);
  } catch (e) {
    return videoErrorResponse(e, "feed video chunk");
  }
}
