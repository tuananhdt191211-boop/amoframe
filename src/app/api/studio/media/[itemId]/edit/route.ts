import { NextResponse } from "next/server";
import { getCurrentUser, logAdminAction } from "@/lib/dal";
import { editSource, editableMedia, restoreEdit, saveEdit, type EditMedia, type EditRequest } from "@/lib/studio-edit";
import { IngestError } from "@/lib/studio-ingest";
import { photoErrorResponse } from "@/lib/studio-photo-upload";
import { mediaVersion } from "@/lib/studio-tags";

/**
 * Chỉnh ảnh trong album (chủ album hoặc admin studio:edit_any):
 * GET ảnh chưa chỉnh cho trình chỉnh, POST lưu công thức (máy chủ tạo lại các bản ảnh), DELETE khôi phục ảnh chưa chỉnh.
 */
export const maxDuration = 120;

type Ctx = RouteContext<"/api/studio/media/[itemId]/edit">;

async function mine(context: Ctx) {
  const user = await getCurrentUser();
  if (!user) throw new IngestError("Chưa đăng nhập", 401);
  const m = await editableMedia((await context.params).itemId, user);
  if (!m) throw new IngestError("Không tìm thấy ảnh", 404);
  return { user, m };
}

async function answer(user: { id: string }, m: EditMedia, note: string, r: { previewKey: string; width: number; height: number; before: boolean }) {
  if (m.album.profile.userId !== user.id) await logAdminAction({ actorId: user.id, action: "STUDIO_ALBUM_EDIT", targetType: "STUDIO", targetId: m.album.profileId, note: `${m.album.title} · ${note}` });
  return NextResponse.json({ v: mediaVersion(r.previewKey), width: r.width, height: r.height, before: r.before });
}

export async function GET(_request: Request, context: Ctx) {
  try {
    const { m } = await mine(context);
    const buf = await editSource(m);
    // Link có &v= theo file chưa chỉnh, mở lại ảnh không phải tải lại
    return new Response(new Uint8Array(buf), { headers: { "Content-Type": "image/webp", "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff" } });
  } catch (e) {
    return photoErrorResponse(e, "studio photo edit source");
  }
}

export async function POST(request: Request, context: Ctx) {
  try {
    const { user, m } = await mine(context);
    const body = ((await request.json().catch(() => null)) ?? {}) as EditRequest;
    if (!body.edit && !body.look) throw new IngestError("Yêu cầu không hợp lệ");
    return await answer(user, m, "chỉnh ảnh", await saveEdit(m, body));
  } catch (e) {
    return photoErrorResponse(e, "studio photo edit");
  }
}

export async function DELETE(_request: Request, context: Ctx) {
  try {
    const { user, m } = await mine(context);
    return await answer(user, m, "khôi phục ảnh chưa chỉnh", await restoreEdit(m));
  } catch (e) {
    return photoErrorResponse(e, "studio photo edit restore");
  }
}
