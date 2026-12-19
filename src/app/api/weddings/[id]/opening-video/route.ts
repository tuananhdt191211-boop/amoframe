import { getSiteLang } from "@/lib/site-lang-server";
import { msgIn } from "@/lib/site-messages";
import { StorageError } from "@/lib/storage";
import { UploadError } from "@/lib/uploads";
import { finalizeOpeningVideoUpload, prepareOpeningVideoUpload, removeOpeningVideo, saveOpeningVideoDirect } from "@/lib/opening-video";

/**
 * Video mở thiệp (src/lib/opening-video.ts).
 * - JSON { step: "presign", sizeBytes }: bước 1 trên kho R2/S3 (hoặc trả mode "direct" khi lưu ổ đĩa).
 * - multipart { key, poster }: bước 2 sau khi trình duyệt đã PUT thẳng lên kho.
 * - multipart { video, poster }: ổ đĩa, gửi thẳng file đã nén.
 */
export async function POST(req: Request, ctx: RouteContext<"/api/weddings/[id]/opening-video">) {
  const { id } = await ctx.params;
  try {
    if (req.headers.get("content-type")?.includes("application/json")) {
      const body = (await req.json()) as { step?: string; sizeBytes?: number };
      if (body.step !== "presign") throw new UploadError("Yêu cầu không hợp lệ");
      return Response.json(await prepareOpeningVideoUpload(id, Number(body.sizeBytes ?? 0)));
    }
    const form = await req.formData();
    const poster = form.get("poster");
    const posterFile = poster instanceof File ? poster : null;
    const key = form.get("key");
    const video = form.get("video");
    const saved =
      typeof key === "string" && key
        ? await finalizeOpeningVideoUpload(id, key, posterFile)
        : video instanceof File
          ? await saveOpeningVideoDirect(id, video, posterFile)
          : null;
    if (!saved) throw new UploadError("Yêu cầu không hợp lệ");
    return Response.json({ ok: true, ...saved });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function DELETE(_req: Request, ctx: RouteContext<"/api/weddings/[id]/opening-video">) {
  const { id } = await ctx.params;
  try {
    await removeOpeningVideo(id);
    return Response.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}

async function errorResponse(err: unknown) {
  const lang = await getSiteLang();
  if (err instanceof UploadError) return Response.json({ error: msgIn(lang, err.message) }, { status: err.status });
  if (err instanceof StorageError) return Response.json({ error: err.message }, { status: 500 });
  console.error(err);
  return Response.json({ error: msgIn(lang, "Có lỗi xảy ra, vui lòng thử lại") }, { status: 500 });
}
