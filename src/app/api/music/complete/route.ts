import { revalidateTag } from "next/cache";
import { trackSrc } from "@/lib/music";
import { weddingTag } from "@/lib/public-data";
import { getSiteLang } from "@/lib/site-lang-server";
import { msgIn } from "@/lib/site-messages";
import { titleFromFilename, type PickerTrack } from "@/lib/tracks";
import { UploadError, finalizeOwnTrackUpload } from "@/lib/uploads";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      key?: string;
      filename?: string;
      sizeBytes?: number;
      weddingId?: string | null;
    };
    const key = String(body.key ?? "").trim();
    const filename = String(body.filename ?? "").trim();
    if (!key || !filename) throw new UploadError("Thiếu thông tin file vừa tải lên");
    const weddingId = typeof body.weddingId === "string" && body.weddingId.trim() ? body.weddingId.trim() : null;

    const { wedding, track, added } = await finalizeOwnTrackUpload(
      weddingId,
      { key, filename, sizeBytes: Number(body.sizeBytes ?? 0) },
      { title: titleFromFilename(filename) },
    );
    if (wedding) revalidateTag(weddingTag(wedding.slug), { expire: 0 });

    const result: PickerTrack = {
      id: track.id,
      title: track.title,
      artist: track.artist,
      category: track.category,
      src: trackSrc({ storageKey: track.storageKey, externalUrl: null }),
      own: true,
    };
    return Response.json({ ok: true, track: result, added });
  } catch (err) {
    if (err instanceof UploadError) {
      return Response.json({ error: msgIn(await getSiteLang(), err.message) }, { status: err.status });
    }
    console.error(err);
    return Response.json({ error: msgIn(await getSiteLang(), "Có lỗi xảy ra, vui lòng thử lại") }, { status: 500 });
  }
}
