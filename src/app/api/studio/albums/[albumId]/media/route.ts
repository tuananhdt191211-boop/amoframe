import { msgIn } from "@/lib/site-messages";
import { getSiteLang } from "@/lib/site-lang-server";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/dal";
import { StorageError } from "@/lib/storage";
import { IngestError, STUDIO_IMAGE_TYPES, ingestStudioPhoto, ownedStudioAlbum } from "@/lib/studio-ingest";

/** Tải một ảnh từ máy lên album Studio (mỗi request một file) */
export async function POST(request: Request, context: { params: Promise<{ albumId: string }> }) {
  const lang = await getSiteLang();
  try {
    return await handlePost(request, context);
  } catch (e) {
    if (e instanceof IngestError) return NextResponse.json({ error: msgIn(lang, e.message) }, { status: e.status });
    console.error("studio media upload:", e);
    return NextResponse.json({ error: msgIn(lang, e instanceof StorageError ? e.message : `Lỗi máy chủ khi lưu ảnh (${e instanceof Error ? e.name : "Unknown"}), thử lại sau`) }, { status: 500 });
  }
}

async function handlePost(request: Request, context: { params: Promise<{ albumId: string }> }) {
  const lang = await getSiteLang();
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: msgIn(lang, "Chưa đăng nhập") }, { status: 401 });
  const { albumId } = await context.params;
  const album = await ownedStudioAlbum(albumId, user);
  if (!album) return NextResponse.json({ error: msgIn(lang, "Không tìm thấy album") }, { status: 404 });

  const formData = await request.formData();
  const file = formData.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: msgIn(lang, "Thiếu tệp ảnh") }, { status: 400 });
  if (!STUDIO_IMAGE_TYPES[file.type]) return NextResponse.json({ error: msgIn(lang, "Chỉ hỗ trợ ảnh JPG, PNG, WebP, AVIF") }, { status: 400 });

  const str = (k: string) => String(formData.get(k) ?? "");
  const media = await ingestStudioPhoto(album, Buffer.from(await file.arrayBuffer()), file.type, file.name, {
    caption: str("caption"),
    keepOriginal: str("keepOriginal") === "true",
    showOnFeed: str("showOnFeed") !== "false",
    replaceId: str("replaceId") || null,
    keepBefore: str("keepBefore") === "true",
    artwork: { medium: str("medium"), dimensions: str("dimensions"), year: str("year"), status: str("status") },
  });
  return NextResponse.json({ id: media.id, width: media.width, height: media.height });
}
