import { getCurrentUser } from "@/lib/dal";
import { db } from "@/lib/db";
import { getFile } from "@/lib/storage";
import { serveVideo } from "@/lib/video-server";

/**
 * Phát một bản dựng đang duyệt (?poster=1: ảnh bìa). Mở được khi có đúng khóa của link khách (?k=), hoặc là chủ Studio.
 * Không có khóa đúng thì 404 như phim không tồn tại; không cache dùng chung.
 */
export async function GET(request: Request, context: RouteContext<"/api/studio/films/[versionId]">) {
  const { versionId } = await context.params;
  const q = new URL(request.url).searchParams;
  const v = await db.studioFilmVersion.findUnique({
    where: { id: versionId },
    select: { storageKey: true, posterKey: true, ready: true, film: { select: { token: true, profile: { select: { userId: true, user: { select: { blockedAt: true } } } } } } },
  });
  const notFound = () => new Response("Not Found", { status: 404, headers: { "Cache-Control": "private, no-store" } });
  if (!v || !v.ready || !v.storageKey || v.film.profile.user.blockedAt) return notFound();
  if (q.get("k") !== v.film.token && (await getCurrentUser())?.id !== v.film.profile.userId) return notFound();

  if (q.has("poster")) {
    const buf = v.posterKey ? await getFile(v.posterKey) : null;
    if (!buf) return notFound();
    return new Response(new Uint8Array(buf), { headers: { "Content-Type": "image/webp", "X-Content-Type-Options": "nosniff", "Cache-Control": "private, max-age=3600" } });
  }
  return serveVideo(request, v.storageKey, false);
}
