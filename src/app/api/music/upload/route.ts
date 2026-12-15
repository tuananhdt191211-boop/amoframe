import { revalidateTag } from "next/cache";
import { trackSrc } from "@/lib/music";
import { weddingTag } from "@/lib/public-data";
import { getSiteLang } from "@/lib/site-lang-server";
import { msgIn } from "@/lib/site-messages";
import { titleFromFilename, type PickerTrack } from "@/lib/tracks";
import { UploadError, saveOwnTrack } from "@/lib/uploads";

export async function POST(req: Request) {
  try {
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) throw new UploadError("Thiếu file nhạc");
    const rawWeddingId = form.get("weddingId");
    const weddingId = typeof rawWeddingId === "string" && rawWeddingId.trim() ? rawWeddingId.trim() : null;

    const { wedding, track, added } = await saveOwnTrack(weddingId, file, { title: titleFromFilename(file.name) });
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
    if (err instanceof UploadError) return Response.json({ error: msgIn(await getSiteLang(), err.message) }, { status: err.status });
    console.error(err);
    return Response.json({ error: msgIn(await getSiteLang(), "Có lỗi xảy ra, vui lòng thử lại") }, { status: 500 });
  }
}
