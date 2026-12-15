import { msgIn } from "@/lib/site-messages";
import { getSiteLang } from "@/lib/site-lang-server";
import { revalidateTag } from "next/cache";
import { db } from "@/lib/db";
import { weddingTag } from "@/lib/public-data";
import { UploadError, savePhoto } from "@/lib/uploads";

/** Tải lên MỘT ảnh mỗi request (client gửi lần lượt để có tiến độ và tránh request quá lớn) */
export async function POST(req: Request, ctx: RouteContext<"/api/weddings/[id]/photos">) {
  const { id } = await ctx.params;
  try {
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) throw new UploadError("Thiếu file ảnh");
    const wedding = await savePhoto(id, file);
    const latest = await db.photo.findFirst({
      where: { weddingId: id },
      orderBy: { createdAt: "desc" },
      select: { id: true, storageKey: true, shareStatus: true },
    });
    revalidateTag(weddingTag(wedding.slug), { expire: 0 });
    return Response.json({ ok: true, photo: latest });
  } catch (err) {
    if (err instanceof UploadError) return Response.json({ error: msgIn(await getSiteLang(), err.message) }, { status: err.status });
    console.error(err);
    return Response.json({ error: msgIn(await getSiteLang(), "Có lỗi xảy ra, vui lòng thử lại") }, { status: 500 });
  }
}
