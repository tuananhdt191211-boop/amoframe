import { NextResponse } from "next/server";
import { appendDiskChunk, storageMode } from "@/lib/storage";
import { STUDIO_LIMITS } from "@/lib/studio-tags";
import { VIDEO_CHUNK_BYTES } from "@/lib/studio-video";
import { VideoUploadError, ownedUploadVideo } from "@/lib/studio-video-upload";
import { msgIn } from "@/lib/site-messages";
import { getSiteLang } from "@/lib/site-lang-server";

/**
 * Kho ổ đĩa: nhận video từng khúc (≤ VIDEO_CHUNK_BYTES, dưới giới hạn body 10MB của proxy).
 * PUT ?offset=N, thân là byte của khúc. Trả { size } = số byte đã có; offset lệch thì không ghi, chỉ báo size để gửi tiếp đúng chỗ.
 */
export async function PUT(request: Request, context: RouteContext<"/api/studio/videos/[videoId]/chunk">) {
  const { videoId } = await context.params;
  try {
    if (storageMode() !== "disk") throw new VideoUploadError("Yêu cầu không hợp lệ");
    const v = await ownedUploadVideo(videoId);
    if (v.ready) throw new VideoUploadError("Yêu cầu không hợp lệ");
    const offset = Number(new URL(request.url).searchParams.get("offset"));
    if (!Number.isSafeInteger(offset) || offset < 0) throw new VideoUploadError("Yêu cầu không hợp lệ");
    const data = new Uint8Array(await request.arrayBuffer());
    if (!data.length || data.length > VIDEO_CHUNK_BYTES) throw new VideoUploadError("Yêu cầu không hợp lệ");
    // Không cho vượt dung lượng đã giữ chỗ (khai báo lúc bắt đầu) hay 1GB
    if (offset + data.length > Math.min(v.sizeBytes, STUDIO_LIMITS.MAX_VIDEO_BYTES)) throw new VideoUploadError("File video không hợp lệ");
    const size = await appendDiskChunk(v.storageKey!, offset, data);
    return NextResponse.json({ size }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    const status = e instanceof VideoUploadError ? e.status : 500;
    if (!(e instanceof VideoUploadError)) console.error("studio video chunk:", e);
    return NextResponse.json({ error: msgIn(await getSiteLang(), e instanceof VideoUploadError ? e.message : "Chưa tải được video, thử lại sau") }, { status });
  }
}
