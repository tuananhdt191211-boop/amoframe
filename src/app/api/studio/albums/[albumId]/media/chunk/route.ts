import { getCurrentUser } from "@/lib/dal";
import { IngestError } from "@/lib/studio-ingest";
import { photoErrorResponse, readTicket, receivePhotoChunk } from "@/lib/studio-photo-upload";

/** Ảnh lớn, kho ổ đĩa: nhận từng khúc ≤ 8MB vào file tạm. PUT ?t=<vé>&offset=N */
export async function PUT(request: Request, context: { params: Promise<{ albumId: string }> }) {
  try {
    const user = await getCurrentUser();
    if (!user) throw new IngestError("Chưa đăng nhập", 401);
    const { albumId } = await context.params;
    const t = await readTicket(new URL(request.url).searchParams.get("t"), albumId, user.id);
    return await receivePhotoChunk(request, t);
  } catch (e) {
    return photoErrorResponse(e, "studio photo chunk");
  }
}
