import { msgIn } from "@/lib/site-messages";
import { getSiteLang } from "@/lib/site-lang-server";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/dal";
import { db } from "@/lib/db";
import { DriveError, downloadDriveImage, driveConfig, isDriveId, resourcePair } from "@/lib/google-drive";
import { hit } from "@/lib/rate-limit";
import { StorageError } from "@/lib/storage";
import { IngestError, checkStudioRoom, ingestStudioPhoto, ownedStudioAlbum } from "@/lib/studio-ingest";

export const maxDuration = 120;

type Body = {
  fileId?: unknown;
  /** Token Google của người dùng (nút Chọn từ Google Drive); không có = file công khai, dùng khóa API của web */
  token?: unknown;
  size?: unknown;
  /** Khóa của link chia sẻ kiểu cũ, lấy từ danh sách /api/studio/drive */
  resourceKey?: unknown;
  keepOriginal?: unknown;
  showOnFeed?: unknown;
  caption?: unknown;
  artwork?: Record<string, unknown>;
};

const s = (v: unknown, max = 500) => (typeof v === "string" ? v.slice(0, max) : "");

/** Nhập một ảnh từ Google Drive vào album (mỗi request một ảnh, trình duyệt gọi lần lượt để hiện tiến độ) */
export async function POST(request: Request, context: { params: Promise<{ albumId: string }> }) {
  const lang = await getSiteLang();
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: msgIn(lang, "Chưa đăng nhập") }, { status: 401 });
  const { albumId } = await context.params;
  const album = await ownedStudioAlbum(albumId, user);
  if (!album) return NextResponse.json({ error: msgIn(lang, "Không tìm thấy album") }, { status: 404 });
  const body = (await request.json().catch(() => null)) as Body | null;
  const fileId = s(body?.fileId, 100);
  const token = s(body?.token, 4096);
  if (!isDriveId(fileId)) return NextResponse.json({ error: msgIn(lang, "Mã file không hợp lệ") }, { status: 400 });
  const cfg = await driveConfig();
  if (token ? !cfg.picker : !cfg.link) return NextResponse.json({ error: msgIn(lang, "Tính năng nhập từ Google Drive chưa được bật") }, { status: 503 });
  if (!hit(`drive-import:${user.id}`, 1500, 60 * 60_000)) return NextResponse.json({ error: msgIn(lang, "Đã nhập quá nhiều ảnh trong 1 giờ, đợi một lát rồi tiếp tục") }, { status: 429 });

  const sourceId = `gd:${fileId}`;
  if (await db.studioMedia.findFirst({ where: { albumId: album.id, sourceId }, select: { id: true } })) {
    return NextResponse.json({ skipped: true });
  }
  try {
    // Kiểm tra dung lượng trước khi tải (size do trình duyệt báo, kiểm lại sau khi tải)
    const hint = Number(body?.size);
    if (Number.isFinite(hint) && hint > 0) checkStudioRoom(album, hint);
    const file = await downloadDriveImage(fileId, token ? { token } : { key: cfg.apiKey, resourceKey: resourcePair(fileId, body?.resourceKey) });
    const art = body?.artwork ?? {};
    const media = await ingestStudioPhoto(album, file.buffer, file.mime, file.name, {
      sourceId,
      caption: s(body?.caption),
      keepOriginal: body?.keepOriginal === true,
      showOnFeed: body?.showOnFeed !== false,
      artwork: { medium: s(art.medium, 80), dimensions: s(art.dimensions, 40), year: s(art.year, 4), status: s(art.status, 40) },
    });
    return NextResponse.json({ id: media.id });
  } catch (e) {
    if (e instanceof DriveError || e instanceof IngestError) return NextResponse.json({ error: msgIn(lang, e.message) }, { status: e.status });
    console.error("drive import:", e);
    return NextResponse.json({ error: msgIn(lang, e instanceof StorageError ? e.message : "Lỗi máy chủ khi nhập ảnh, thử lại sau") }, { status: 500 });
  }
}
