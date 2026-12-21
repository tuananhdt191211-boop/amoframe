import "server-only";
import { dayKey } from "./booking";
import { db } from "./db";
import { notify } from "./push";
import { getOrCreateVisitorId } from "./studio-access";

/*
 * Thống kê album cho thợ: lượt tải ảnh (StudioDownload, mỗi ảnh × trình duyệt × ngày một lần), lượt xem theo ngày
 * (StudioView), ảnh được quan tâm nhất, và báo cho thợ khi khách mở album lần đầu.
 */

/** Ghi một lượt khách tải ảnh (không tính chủ album). Không ném lỗi: thống kê không được làm hỏng lượt tải. */
export async function recordDownload(albumId: string, mediaId: string) {
  try {
    const visitorId = await getOrCreateVisitorId();
    const { count } = await db.studioDownload.createMany({
      data: [{ albumId, mediaId, visitorId, day: dayKey(new Date()) }],
      skipDuplicates: true,
    });
    if (count) await db.studioMedia.update({ where: { id: mediaId }, data: { downloadCount: { increment: 1 } } });
    if (count && Math.random() < 0.01) await db.studioDownload.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - 60 * 86_400_000) } } });
  } catch (e) {
    console.warn("[studio-stats] ghi lượt tải lỗi", (e as Error).message);
  }
}

/** Khách mở album lần đầu tiên (lượt xem đầu tiên của album): báo cho thợ một lần duy nhất */
export async function notifyFirstOpen(albumId: string) {
  const album = await db.studioAlbum.findUnique({
    where: { id: albumId },
    select: { title: true, viewCount: true, profile: { select: { userId: true } } },
  });
  if (!album || album.viewCount !== 1) return;
  await notify(
    [album.profile.userId],
    "albumView",
    {
      title: `Khách vừa mở album “${album.title.slice(0, 60)}”`,
      body: "Lần đầu tiên album có người xem. Bấm để xem thống kê album.",
      url: `/dashboard/studio/${albumId}#thong-ke`,
      tag: `album-open-${albumId}`,
    },
    { once: `album-open:${albumId}` },
  );
}

export type AlbumStats = {
  views: number;
  visitors: number;
  /** lượt xem 14 ngày gần nhất, cũ → mới: [YYYY-MM-DD, số lượt] */
  daily: [string, number][];
  downloads: number;
  downloaders: number;
  likes: number;
  picks: number;
  top: { id: string; fileName: string | null; likes: number; views: number; downloads: number; score: number }[];
};

/** Số liệu cho phần "Thống kê" của trang quản lý album (chỉ gọi sau khi đã kiểm tra quyền sở hữu) */
export async function albumStats(albumId: string): Promise<AlbumStats> {
  const today = dayKey(new Date());
  const days = Array.from({ length: 14 }, (_, i) => dayKey(new Date(Date.now() - (13 - i) * 86_400_000)));
  const [album, visitors, perDay, dl, downloaders, picks, media] = await Promise.all([
    db.studioAlbum.findUnique({ where: { id: albumId }, select: { viewCount: true } }),
    db.studioView.findMany({ where: { albumId, mediaId: null }, distinct: ["visitorId"], select: { visitorId: true } }),
    db.studioView.groupBy({ by: ["day"], where: { albumId, mediaId: null, day: { gte: days[0], lte: today } }, _count: { _all: true } }),
    db.studioMedia.aggregate({ where: { albumId }, _sum: { downloadCount: true, likeCount: true } }),
    db.studioDownload.findMany({ where: { albumId }, distinct: ["visitorId"], select: { visitorId: true } }),
    db.studioPick.count({ where: { media: { albumId } } }),
    db.studioMedia.findMany({
      where: { albumId, hiddenAt: null },
      select: { id: true, fileName: true, likeCount: true, viewCount: true, downloadCount: true },
    }),
  ]);
  const byDay = new Map(perDay.map((r) => [r.day, r._count._all]));
  const top = media
    .map((m) => ({ id: m.id, fileName: m.fileName, likes: m.likeCount, views: m.viewCount, downloads: m.downloadCount, score: m.likeCount * 3 + m.downloadCount * 2 + m.viewCount }))
    .filter((m) => m.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 8);
  return {
    views: album?.viewCount ?? 0,
    visitors: visitors.length,
    daily: days.map((d) => [d, byDay.get(d) ?? 0]),
    downloads: dl._sum.downloadCount ?? 0,
    downloaders: downloaders.length,
    likes: dl._sum.likeCount ?? 0,
    picks,
    top,
  };
}
