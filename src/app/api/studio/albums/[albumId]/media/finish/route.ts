import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/dal";
import { deleteFile, getFile } from "@/lib/storage";
import { STUDIO_LIMITS } from "@/lib/studio-tags";
import { IngestError, ingestStudioPhoto, ownedStudioAlbum } from "@/lib/studio-ingest";
import { photoErrorResponse, readTicket } from "@/lib/studio-photo-upload";

type Body = {
  ticket?: unknown;
  keepOriginal?: unknown;
  showOnFeed?: unknown;
  caption?: unknown;
  replaceId?: unknown;
  keepBefore?: unknown;
  artwork?: { medium?: unknown; dimensions?: unknown; year?: unknown; status?: unknown };
};
const str = (v: unknown) => (typeof v === "string" ? v : "");

/** Ảnh lớn, bước cuối: đọc file tạm đã đẩy lên, xử lý như ảnh thường (thumb, preview, bản gốc, EXIF), luôn xóa file tạm */
export async function POST(request: Request, context: { params: Promise<{ albumId: string }> }) {
  let tmpKey: string | null = null;
  try {
    const user = await getCurrentUser();
    if (!user) throw new IngestError("Chưa đăng nhập", 401);
    const { albumId } = await context.params;
    const body = ((await request.json().catch(() => null)) ?? {}) as Body;
    const t = await readTicket(body.ticket, albumId, user.id);
    tmpKey = t.key;
    const album = await ownedStudioAlbum(albumId, user);
    if (!album) throw new IngestError("Không tìm thấy album", 404);
    const raw = await getFile(t.key);
    if (!raw?.length) throw new IngestError("Ảnh chưa tải lên xong, thử lại");
    if (raw.length > Math.max(t.size, 0) || raw.length > STUDIO_LIMITS.MAX_FILE_BYTES) throw new IngestError("Ảnh vượt quá giới hạn 100MB");
    const media = await ingestStudioPhoto(album, raw, t.mime, t.name, {
      caption: str(body.caption),
      keepOriginal: body.keepOriginal === true,
      showOnFeed: body.showOnFeed !== false,
      replaceId: str(body.replaceId) || null,
      keepBefore: body.keepBefore === true,
      artwork: { medium: str(body.artwork?.medium), dimensions: str(body.artwork?.dimensions), year: str(body.artwork?.year), status: str(body.artwork?.status) },
    });
    return NextResponse.json({ id: media.id, width: media.width, height: media.height });
  } catch (e) {
    return photoErrorResponse(e, "studio photo finish");
  } finally {
    if (tmpKey) await deleteFile(tmpKey).catch(() => {});
  }
}

/** Bỏ giữa chừng (lỗi mạng, hủy): xóa file tạm */
export async function DELETE(request: Request, context: { params: Promise<{ albumId: string }> }) {
  try {
    const user = await getCurrentUser();
    if (!user) throw new IngestError("Chưa đăng nhập", 401);
    const { albumId } = await context.params;
    const t = await readTicket(new URL(request.url).searchParams.get("t"), albumId, user.id);
    await deleteFile(t.key).catch(() => {});
    return NextResponse.json({ ok: true });
  } catch (e) {
    return photoErrorResponse(e, "studio photo discard");
  }
}
