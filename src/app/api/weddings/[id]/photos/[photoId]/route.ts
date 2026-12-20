import { msgIn } from "@/lib/site-messages";
import { getSiteLang } from "@/lib/site-lang-server";
import { revalidateTag } from "next/cache";
import { weddingTag } from "@/lib/public-data";
import { MOMENTS_TAG } from "@/lib/moments";
import { UploadError, replacePhoto } from "@/lib/uploads";

/** Lưu bản đã sửa của một ảnh (trình sửa ảnh trong trình duyệt gửi lên một file JPEG); id ảnh giữ nguyên */
export async function PUT(req: Request, ctx: RouteContext<"/api/weddings/[id]/photos/[photoId]">) {
  const { id, photoId } = await ctx.params;
  try {
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) throw new UploadError("Thiếu file ảnh");
    const { wedding, photo, wasShared } = await replacePhoto(id, photoId, file);
    revalidateTag(weddingTag(wedding.slug), { expire: 0 });
    if (wasShared) revalidateTag(MOMENTS_TAG, { expire: 0 });
    return Response.json({ ok: true, photo });
  } catch (err) {
    if (err instanceof UploadError) return Response.json({ error: msgIn(await getSiteLang(), err.message) }, { status: err.status });
    console.error(err);
    return Response.json({ error: msgIn(await getSiteLang(), "Có lỗi xảy ra, vui lòng thử lại") }, { status: 500 });
  }
}
