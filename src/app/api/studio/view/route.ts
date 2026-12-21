import { dayKey } from "@/lib/booking";
import { getCurrentUser } from "@/lib/dal";
import { db } from "@/lib/db";
import { clientIp, hit } from "@/lib/rate-limit";
import { ACCESS_ALBUM_SELECT, albumAccess, getOrCreateVisitorId } from "@/lib/studio-access";
import { notifyFirstOpen } from "@/lib/studio-stats";
import { after } from "next/server";

const BOT_RE = /bot|crawl|spider|slurp|preview|facebookexternalhit|zalo|headless|lighthouse/i;
const ID_RE = /^[a-z0-9]{10,40}$/;

/**
 * Ghi một lượt xem Studio (trang album, hoặc một ảnh được mở trong khung xem lớn).
 * Mỗi trình duyệt (cookie vid) chỉ được đếm 1 lần/ngày cho mỗi album / ảnh; không tính chủ album, bot,
 * hay người không có quyền xem. Luôn trả 204 để không lộ gì về album.
 */
export async function POST(req: Request) {
  const done = () => new Response(null, { status: 204 });
  if (BOT_RE.test(req.headers.get("user-agent") ?? "")) return done();
  if (!hit(`studio-view:${await clientIp()}`, 300, 10 * 60_000)) return done();

  const b = (await req.json().catch(() => null)) as { albumId?: unknown; mediaId?: unknown } | null;
  const mediaId = typeof b?.mediaId === "string" && ID_RE.test(b.mediaId) ? b.mediaId : null;
  const albumIdIn = typeof b?.albumId === "string" && ID_RE.test(b.albumId) ? b.albumId : null;
  if (!mediaId && !albumIdIn) return done();

  const album = mediaId
    ? (await db.studioMedia.findUnique({ where: { id: mediaId }, select: { album: { select: ACCESS_ALBUM_SELECT } } }))?.album
    : await db.studioAlbum.findUnique({ where: { id: albumIdIn! }, select: ACCESS_ALBUM_SELECT });
  if (!album) return done();
  const user = await getCurrentUser();
  const { canView, isOwner } = await albumAccess(album, user?.id ?? null);
  if (!canView || isOwner) return done();

  const visitorId = await getOrCreateVisitorId();
  const { count } = await db.studioView.createMany({
    data: [{ target: mediaId ? `m:${mediaId}` : `a:${album.id}`, albumId: album.id, mediaId, visitorId, day: dayKey(new Date()) }],
    skipDuplicates: true,
  });
  if (count) {
    if (mediaId) await db.studioMedia.update({ where: { id: mediaId }, data: { viewCount: { increment: 1 } } });
    else {
      await db.studioAlbum.update({ where: { id: album.id }, data: { viewCount: { increment: 1 } } });
      // Lượt xem đầu tiên của album: báo cho thợ biết khách đã mở
      after(() => notifyFirstOpen(album.id).catch(() => {}));
    }
    // Dọn dần lượt xem cũ (chỉ cần 7 ngày cho bảng xếp hạng, giữ 60 ngày để so sánh)
    if (Math.random() < 0.01) await db.studioView.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - 60 * 86_400_000) } } });
  }
  return done();
}
