import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/dal";
import { hasPermission } from "@/lib/permissions";
import { getFile } from "@/lib/storage";
import { serveVideo } from "@/lib/video-server";
import { ACCESS_ALBUM_SELECT, albumAccess } from "@/lib/studio-access";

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

  return serveVideo(request, v.storageKey, isPublic);
}
