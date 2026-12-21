import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/dal";
import { IngestError, ownedStudioAlbum } from "@/lib/studio-ingest";
import { photoErrorResponse, startPhotoUpload } from "@/lib/studio-photo-upload";

/** Ảnh lớn, bước 1: kiểm tra và cấp vé + cách đẩy file thẳng lên kho (xem src/lib/studio-photo-upload.ts) */
export async function POST(request: Request, context: { params: Promise<{ albumId: string }> }) {
  try {
    const user = await getCurrentUser();
    if (!user) throw new IngestError("Chưa đăng nhập", 401);
    const { albumId } = await context.params;
    const album = await ownedStudioAlbum(albumId, user.id);
    if (!album) throw new IngestError("Không tìm thấy album", 404);
    const body = (await request.json().catch(() => null)) as { name?: unknown; type?: unknown; size?: unknown } | null;
    return NextResponse.json(await startPhotoUpload(album, user.id, body ?? {}), { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return photoErrorResponse(e, "studio photo start");
  }
}
