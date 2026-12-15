import { getSiteLang } from "@/lib/site-lang-server";
import { msgIn } from "@/lib/site-messages";
import { StorageError } from "@/lib/storage";
import { UploadError, prepareOwnTrackUpload } from "@/lib/uploads";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      filename?: string;
      sizeBytes?: number;
      contentType?: string;
      weddingId?: string | null;
    };
    const filename = String(body.filename ?? "").trim();
    if (!filename) throw new UploadError("Thiếu tên file nhạc");
    const weddingId = typeof body.weddingId === "string" && body.weddingId.trim() ? body.weddingId.trim() : null;

    const result = await prepareOwnTrackUpload(weddingId, {
      filename,
      sizeBytes: Number(body.sizeBytes ?? 0),
      contentType: typeof body.contentType === "string" ? body.contentType : "",
    });
    return Response.json(result);
  } catch (err) {
    if (err instanceof UploadError) {
      return Response.json({ error: msgIn(await getSiteLang(), err.message) }, { status: err.status });
    }
    if (err instanceof StorageError) {
      return Response.json({ error: err.message }, { status: 500 });
    }
    console.error(err);
    return Response.json({ error: err instanceof Error ? err.message : msgIn(await getSiteLang(), "Có lỗi xảy ra, vui lòng thử lại") }, { status: 500 });
  }
}
