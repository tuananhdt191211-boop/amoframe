import { ownedVersion } from "@/lib/film-server";
import { VideoUploadError, receiveVideoChunk, videoErrorResponse } from "@/lib/video-server";

/** Kho ổ đĩa: nhận bản dựng từng khúc (xem receiveVideoChunk) */
export async function PUT(request: Request, context: RouteContext<"/api/studio/films/[versionId]/chunk">) {
  const { versionId } = await context.params;
  try {
    const v = await ownedVersion(versionId);
    if (!v.storageKey) throw new VideoUploadError("Không tìm thấy video", 404);
    return await receiveVideoChunk(request, { storageKey: v.storageKey, sizeBytes: v.sizeBytes, ready: v.ready });
  } catch (e) {
    return videoErrorResponse(e, "film chunk");
  }
}
