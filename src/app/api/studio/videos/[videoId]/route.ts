import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/dal";
import { hasPermission } from "@/lib/permissions";
import { createPresignedDownloadUrl, diskFileRange, getFile, storageMode } from "@/lib/storage";
import { ACCESS_ALBUM_SELECT, albumAccess } from "@/lib/studio-access";

/** mov (H.264 từ máy ảnh / iPhone) báo là mp4 để Chrome chịu phát */
const PLAY_TYPES: Record<string, string> = { mp4: "video/mp4", mov: "video/mp4", webm: "video/webm" };

/**
 * Phát video Studio tải lên (provider "upload") hoặc ảnh bìa (?poster=1), sau khi kiểm tra quyền xem album (albumAccess).
 * Nhân viên có quyền studio:read xem được mọi video để kiểm duyệt (không cache).
 * Kho S3/R2: chuyển hướng sang link GET ký sẵn 4 giờ, trình phát tua (Range) thẳng với R2, máy chủ không gánh băng thông.
 * Ổ đĩa: tự trả từng đoạn theo header Range.
 */
export async function GET(request: Request, context: RouteContext<"/api/studio/videos/[videoId]">) {
  const { videoId } = await context.params;
  const wantPoster = new URL(request.url).searchParams.has("poster");
  const v = await db.studioAlbumVideo.findUnique({
    where: { id: videoId },
    select: { provider: true, storageKey: true, posterKey: true, ready: true, album: { select: ACCESS_ALBUM_SELECT } },
  });
  if (!v || v.provider !== "upload" || !v.storageKey) return new Response("Not Found", { status: 404 });

  const user = await getCurrentUser();
  const access = await albumAccess(v.album, user?.id ?? null);
  const moderator = !access.isOwner && !!user && hasPermission(user, "studio:read");
  const canView = access.canView || moderator;
  const isOwner = access.isOwner || moderator;
  if (!canView || (!v.ready && !isOwner)) {
    return new Response(v.album.visibility === "PASSCODE" ? "Forbidden" : "Not Found", {
      status: v.album.visibility === "PASSCODE" ? 403 : 404,
      headers: { "Cache-Control": "private, no-store" },
    });
  }
  const isPublic = v.album.visibility === "PUBLIC" && v.album.profile.isPublic && !moderator;

  if (wantPoster) {
    const buf = v.posterKey ? await getFile(v.posterKey) : null;
    if (!buf) return new Response("Not Found", { status: 404 });
    return new Response(new Uint8Array(buf), {
      headers: {
        "Content-Type": "image/webp",
        "Content-Length": String(buf.length),
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": isPublic ? "public, max-age=3600, stale-while-revalidate=86400" : "private, no-store",
      },
    });
  }

  const ext = v.storageKey.split(".").pop() ?? "mp4";
  const type = PLAY_TYPES[ext] ?? "video/mp4";

  if (storageMode() === "s3") {
    const url = createPresignedDownloadUrl(v.storageKey, 4 * 3600, type);
    if (!url) return new Response("Not Found", { status: 404 });
    // Trình duyệt nhớ chuyển hướng 30 phút (link ký còn hạn 4 giờ); album riêng tư không qua cache dùng chung
    return new Response(null, { status: 302, headers: { Location: url, "Cache-Control": "private, max-age=1800", "Referrer-Policy": "no-referrer" } });
  }

  const m = request.headers.get("range")?.match(/^bytes=(\d*)-(\d*)$/);
  let range: { start: number; end: number } | null = null;
  if (m && (m[1] || m[2])) {
    // "bytes=-500" = 500 byte cuối; tính sau khi biết kích thước
    range = m[1] ? { start: Number(m[1]), end: m[2] ? Number(m[2]) : Number.MAX_SAFE_INTEGER } : { start: -Number(m[2]), end: Number.MAX_SAFE_INTEGER };
  }
  let file = await diskFileRange(v.storageKey, range && range.start >= 0 ? range : null);
  if (file && range && range.start < 0) file = await diskFileRange(v.storageKey, { start: Math.max(0, file.size + range.start), end: file.size - 1 });
  if (!file) return new Response("Not Found", { status: 404 });
  if (!file.stream) {
    return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${file.size}` } });
  }
  const headers = new Headers({
    "Content-Type": type,
    "Accept-Ranges": "bytes",
    "Content-Length": String(file.end - file.start + 1),
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": isPublic ? "public, max-age=3600" : "private, no-store",
  });
  if (range) headers.set("Content-Range", `bytes ${file.start}-${file.end}/${file.size}`);
  return new Response(file.stream, { status: range ? 206 : 200, headers });
}
