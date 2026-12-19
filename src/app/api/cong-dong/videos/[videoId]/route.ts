import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/dal";
import { hasPermission } from "@/lib/permissions";
import { serveVideo } from "@/lib/video-server";

/**
 * Phát video bài Cộng đồng. Bài đang hiện (chưa bị admin ẩn, tác giả không bị khóa): ai cũng xem.
 * Video chưa gắn bài / bài bị ẩn: chỉ người đăng và người kiểm duyệt (community:moderate), không cache.
 */
export async function GET(request: Request, context: RouteContext<"/api/cong-dong/videos/[videoId]">) {
  const { videoId } = await context.params;
  const v = await db.feedVideo.findUnique({
    where: { id: videoId },
    select: { ownerId: true, storageKey: true, ready: true, post: { select: { hiddenAt: true, author: { select: { blockedAt: true } } } } },
  });
  if (!v || !v.storageKey) return new Response("Not Found", { status: 404 });
  const isPublic = v.ready && !!v.post && !v.post.hiddenAt && !v.post.author.blockedAt;
  if (!isPublic) {
    const user = await getCurrentUser();
    if (!user || (user.id !== v.ownerId && !hasPermission(user, "community:moderate"))) {
      return new Response("Not Found", { status: 404, headers: { "Cache-Control": "private, no-store" } });
    }
  }
  return serveVideo(request, v.storageKey, isPublic);
}
