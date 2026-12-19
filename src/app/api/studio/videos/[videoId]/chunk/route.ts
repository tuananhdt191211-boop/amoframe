import { ownedUploadVideo } from "@/lib/studio-video-upload";
import { receiveVideoChunk, videoErrorResponse } from "@/lib/video-server";

/** Kho ổ đĩa: nhận video Studio từng khúc (xem receiveVideoChunk) */
export async function PUT(request: Request, context: RouteContext<"/api/studio/videos/[videoId]/chunk">) {
  const { videoId } = await context.params;
  try {
    const v = await ownedUploadVideo(videoId);
    return await receiveVideoChunk(request, { storageKey: v.storageKey!, sizeBytes: v.sizeBytes, ready: v.ready });
  } catch (e) {
    return videoErrorResponse(e, "studio video chunk");
  }
}
