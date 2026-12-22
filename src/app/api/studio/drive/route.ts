import { msgIn } from "@/lib/site-messages";
import { getSiteLang } from "@/lib/site-lang-server";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/dal";
import { db } from "@/lib/db";
import { DriveError, driveConfig, listPublicImages, parseDriveLink } from "@/lib/google-drive";
import { hit } from "@/lib/rate-limit";
import { ownedStudioAlbum } from "@/lib/studio-ingest";

/** Liệt kê ảnh trong link Drive công khai (cách 1), đánh dấu ảnh đã có trong album */
export async function GET(request: Request) {
  const lang = await getSiteLang();
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: msgIn(lang, "Chưa đăng nhập") }, { status: 401 });
  const sp = new URL(request.url).searchParams;
  const album = await ownedStudioAlbum(sp.get("album") ?? "", user);
  if (!album) return NextResponse.json({ error: msgIn(lang, "Không tìm thấy album") }, { status: 404 });
  const cfg = await driveConfig();
  if (!cfg.link) return NextResponse.json({ error: msgIn(lang, "Tính năng nhập từ Google Drive chưa được bật") }, { status: 503 });
  const link = parseDriveLink(sp.get("link") ?? "");
  if (!link) return NextResponse.json({ error: msgIn(lang, "Link chưa đúng, hãy dán link thư mục Google Drive (drive.google.com/drive/folders/…)") }, { status: 400 });
  if (!hit(`drive-list:${user.id}`, 30, 10 * 60_000)) return NextResponse.json({ error: msgIn(lang, "Bạn thao tác quá nhanh, đợi vài phút rồi thử lại") }, { status: 429 });
  try {
    const r = await listPublicImages(link, cfg.apiKey);
    const have = await db.studioMedia.findMany({
      where: { albumId: album.id, sourceId: { in: r.files.map((f) => `gd:${f.id}`) } },
      select: { sourceId: true },
    });
    const already = new Set(have.map((h) => h.sourceId!.slice(3)));
    return NextResponse.json({
      folderName: r.folderName,
      truncated: r.truncated,
      files: r.files.map((f) => ({ ...f, done: already.has(f.id) })),
    });
  } catch (e) {
    if (e instanceof DriveError) return NextResponse.json({ error: msgIn(lang, e.message) }, { status: e.status });
    console.error("drive list:", e);
    return NextResponse.json({ error: msgIn(lang, "Không đọc được Google Drive, thử lại sau") }, { status: 502 });
  }
}
