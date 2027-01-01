import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import type { Prisma } from "@/generated/prisma/client";
import type { CreatorRole } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { STUDIO_FEED_TAG } from "@/lib/studio-tags";

/*
 * "Nổi bật tuần" của Creator Studio: xếp hạng ảnh, album và người sáng tác theo tương tác 7 ngày gần nhất.
 *
 * Điểm một ảnh = 3 × lượt thích + 4 × lượt lưu + 2 × bình luận + 0,2 × lượt xem (khách duy nhất/ngày), chỉ tính 7 ngày.
 * - Lưu (cần đăng nhập) khó gian lận nhất nên nặng nhất; thích theo cookie khách nên vừa; xem dễ bơm nên nhẹ.
 * - Cửa sổ 7 ngày trượt: ảnh cũ không chiếm top mãi, ảnh mới có cơ hội lên.
 * Điểm album = tổng điểm các ảnh + 0,3 × lượt xem trang album. Người sáng tác = tổng lượt thích tuần + 5 × người theo dõi mới.
 * Hòa điểm thì xét tổng lượt thích từ trước tới nay rồi tới ảnh mới hơn.
 *
 * Tính lại tối đa 15 phút/lần, không xóa cache theo từng lượt thích vì bảng tuần không cần tức thì; nhưng có gắn STUDIO_FEED_TAG
 * nên album đổi chế độ hiển thị / Studio ẩn / ảnh bị xóa thì rời bảng xếp hạng ngay.
 */

export const TRENDING_TAG = "studio-trending";
export const WEEK_MS = 7 * 86_400_000;
const W = { like: 3, save: 4, comment: 2, view: 0.2, albumView: 0.3, follow: 5 } as const;

/** Ảnh công khai trên feed (Studio công khai, chủ không bị khóa) */
const PUBLIC_MEDIA = {
  showOnFeed: true,
  hiddenAt: null,
  album: { visibility: "PUBLIC", profile: { isPublic: true, user: { blockedAt: null } } },
} satisfies Prisma.StudioMediaWhereInput;

export type MediaWeek = { likes: number; saves: number; comments: number; views: number; score: number };
export type WeeklyStats = {
  /** Điểm tuần theo ảnh (chỉ ảnh có tương tác), đã sắp xếp giảm dần */
  media: ({ id: string; albumId: string; profileId: string } & MediaWeek)[];
  albums: { id: string; profileId: string; likes: number; views: number; score: number }[];
  creators: { id: string; likes: number; follows: number; views: number; score: number }[];
};

const round = (n: number) => Math.round(n * 10) / 10;

/** Toàn bộ số liệu tuần (một lần đọc, cache 15 phút) */
export async function getWeeklyStats(): Promise<WeeklyStats> {
  "use cache";
  cacheTag(TRENDING_TAG, STUDIO_FEED_TAG);
  cacheLife({ stale: 300, revalidate: 900, expire: 3600 });

  const since = new Date(Date.now() - WEEK_MS);
  const inWeek = { createdAt: { gte: since } };
  const [likes, saves, comments, views, albumViews, follows] = await Promise.all([
    db.studioLike.groupBy({ by: ["mediaId"], where: { ...inWeek, media: PUBLIC_MEDIA }, _count: { _all: true } }),
    db.studioSave.groupBy({ by: ["mediaId"], where: { ...inWeek, media: PUBLIC_MEDIA }, _count: { _all: true } }),
    db.studioComment.groupBy({ by: ["mediaId"], where: { ...inWeek, hiddenAt: null, media: PUBLIC_MEDIA }, _count: { _all: true } }),
    db.studioView.groupBy({ by: ["mediaId"], where: { ...inWeek, mediaId: { not: null }, media: PUBLIC_MEDIA }, _count: { _all: true } }),
    db.studioView.groupBy({ by: ["albumId"], where: { ...inWeek, mediaId: null, album: PUBLIC_MEDIA.album }, _count: { _all: true } }),
    db.studioFollow.groupBy({ by: ["followingProfileId"], where: { ...inWeek, followingProfile: PUBLIC_MEDIA.album.profile }, _count: { _all: true } }),
  ]);

  const per = new Map<string, MediaWeek>();
  const add = (id: string | null, key: "likes" | "saves" | "comments" | "views", n: number) => {
    if (!id) return;
    const m = per.get(id) ?? { likes: 0, saves: 0, comments: 0, views: 0, score: 0 };
    m[key] += n;
    per.set(id, m);
  };
  for (const r of likes) add(r.mediaId, "likes", r._count._all);
  for (const r of saves) add(r.mediaId, "saves", r._count._all);
  for (const r of comments) add(r.mediaId, "comments", r._count._all);
  for (const r of views) add(r.mediaId, "views", r._count._all);

  const owners = await db.studioMedia.findMany({
    where: { id: { in: [...per.keys()] } },
    select: { id: true, albumId: true, likeCount: true, createdAt: true, album: { select: { profileId: true } } },
  });
  // Hòa điểm: ảnh nhiều thích từ trước tới nay, rồi ảnh mới hơn
  const tie = new Map(owners.map((o) => [o.id, { total: o.likeCount, at: o.createdAt.getTime() }]));
  const media = owners
    .map((o) => {
      const m = per.get(o.id)!;
      m.score = round(W.like * m.likes + W.save * m.saves + W.comment * m.comments + W.view * m.views);
      return { id: o.id, albumId: o.albumId, profileId: o.album.profileId, ...m };
    })
    .sort((a, b) => b.score - a.score || tie.get(b.id)!.total - tie.get(a.id)!.total || tie.get(b.id)!.at - tie.get(a.id)!.at);

  // Album: tổng điểm ảnh + lượt xem trang album
  const albumMap = new Map<string, { id: string; profileId: string; likes: number; views: number; score: number }>();
  for (const m of media) {
    const a = albumMap.get(m.albumId) ?? { id: m.albumId, profileId: m.profileId, likes: 0, views: 0, score: 0 };
    a.likes += m.likes;
    a.views += m.views;
    a.score += m.score;
    albumMap.set(m.albumId, a);
  }
  if (albumViews.length) {
    const rows = await db.studioAlbum.findMany({ where: { id: { in: albumViews.map((r) => r.albumId) } }, select: { id: true, profileId: true } });
    const profileOf = new Map(rows.map((r) => [r.id, r.profileId]));
    for (const r of albumViews) {
      const profileId = profileOf.get(r.albumId);
      if (!profileId) continue;
      const a = albumMap.get(r.albumId) ?? { id: r.albumId, profileId, likes: 0, views: 0, score: 0 };
      a.views += r._count._all;
      a.score += W.albumView * r._count._all;
      albumMap.set(r.albumId, a);
    }
  }
  const albums = [...albumMap.values()].map((a) => ({ ...a, score: round(a.score) })).sort((a, b) => b.score - a.score);

  // Người sáng tác: lượt thích tuần trên mọi ảnh + người theo dõi mới
  const creatorMap = new Map<string, { id: string; likes: number; follows: number; views: number; score: number }>();
  const creator = (id: string) => creatorMap.get(id) ?? creatorMap.set(id, { id, likes: 0, follows: 0, views: 0, score: 0 }).get(id)!;
  for (const a of albums) {
    const c = creator(a.profileId);
    c.likes += a.likes;
    c.views += a.views;
  }
  for (const r of follows) creator(r.followingProfileId).follows += r._count._all;
  const creators = [...creatorMap.values()]
    .map((c) => ({ ...c, score: c.likes + W.follow * c.follows }))
    .filter((c) => c.score > 0)
    .sort((a, b) => b.score - a.score || b.views - a.views);

  return { media, albums, creators };
}

const MEDIA_CARD = {
  id: true,
  width: true,
  height: true,
  caption: true,
  tags: true,
  likeCount: true,
  viewCount: true,
  metadata: true,
  createdAt: true,
  album: {
    select: {
      id: true,
      slug: true,
      title: true,
      profile: { select: { id: true, username: true, displayName: true, role: true, avatarKey: true } },
    },
  },
} as const satisfies Prisma.StudioMediaSelect;

export type TrendingMedia = Prisma.StudioMediaGetPayload<{ select: typeof MEDIA_CARD }> & { week: MediaWeek | null; rank: number | null };

/** Ảnh nổi bật tuần cho băng chuyền đầu trang Khám phá; tuần vắng thì bù bằng ảnh được thích nhiều nhất từ trước tới nay */
export async function getFeaturedMedia(limit = 15): Promise<TrendingMedia[]> {
  "use cache";
  cacheTag(TRENDING_TAG, STUDIO_FEED_TAG);
  cacheLife({ stale: 300, revalidate: 900, expire: 3600 });

  const { media } = await getWeeklyStats();
  const top = media.slice(0, limit);
  const weekOf = new Map(media.map((m, i) => [m.id, { ...m, rank: i + 1 }]));
  const rows = await db.studioMedia.findMany({ where: { ...PUBLIC_MEDIA, id: { in: top.map((m) => m.id) } }, select: MEDIA_CARD });
  const byId = new Map(rows.map((r) => [r.id, r]));
  const picked = top.map((m) => byId.get(m.id)).filter((r) => !!r);
  if (picked.length < limit) {
    const extra = await db.studioMedia.findMany({
      where: { ...PUBLIC_MEDIA, id: { notIn: picked.map((r) => r.id) }, likeCount: { gt: 0 } },
      orderBy: [{ likeCount: "desc" }, { createdAt: "desc" }],
      take: limit - picked.length,
      select: MEDIA_CARD,
    });
    picked.push(...extra);
  }
  return picked.map((r) => {
    const w = weekOf.get(r.id);
    return { ...r, week: w ? { likes: w.likes, saves: w.saves, comments: w.comments, views: w.views, score: w.score } : null, rank: w?.rank ?? null };
  });
}

/** Album nổi bật tuần (ảnh bìa = ảnh điểm cao nhất của album trong tuần, không có thì ảnh đầu) */
export async function getTrendingAlbums(limit = 6) {
  "use cache";
  cacheTag(TRENDING_TAG, STUDIO_FEED_TAG);
  cacheLife({ stale: 300, revalidate: 900, expire: 3600 });

  const { albums, media } = await getWeeklyStats();
  const ids = albums.slice(0, limit * 2).map((a) => a.id);
  const rows = await db.studioAlbum.findMany({
    where: { id: { in: ids }, ...PUBLIC_MEDIA.album },
    select: {
      id: true,
      slug: true,
      title: true,
      viewCount: true,
      _count: { select: { items: { where: { hiddenAt: null } } } },
      items: { where: { hiddenAt: null }, orderBy: [{ isCover: "desc" }, { sortOrder: "asc" }, { createdAt: "desc" }], take: 1, select: { id: true } },
      profile: { select: { id: true, username: true, displayName: true, role: true, avatarKey: true } },
    },
  });
  const byId = new Map(rows.map((r) => [r.id, r]));
  return albums
    .filter((a) => byId.has(a.id))
    .slice(0, limit)
    .map((a, i) => {
      const r = byId.get(a.id)!;
      const cover = media.find((m) => m.albumId === a.id)?.id ?? r.items[0]?.id ?? null;
      return { rank: i + 1, id: r.id, slug: r.slug, title: r.title, count: r._count.items, views: r.viewCount, cover, profile: r.profile, week: a };
    })
    .filter((a) => a.cover);
}

/**
 * Video mới trong album công khai cho Khám phá: file tải lên có ảnh bìa và link YouTube (có ảnh bìa sẵn).
 * Mỗi album tối đa 2 video để một studio không chiếm cả hàng.
 */
export async function getRecentStudioVideos(limit = 8) {
  "use cache";
  cacheTag(STUDIO_FEED_TAG);
  cacheLife({ stale: 300, revalidate: 900, expire: 3600 });

  const rows = await db.studioAlbumVideo.findMany({
    where: {
      ready: true,
      OR: [{ provider: "upload", posterKey: { not: null } }, { provider: "youtube" }],
      album: PUBLIC_MEDIA.album,
    },
    orderBy: { createdAt: "desc" },
    take: limit * 4,
    select: {
      id: true,
      provider: true,
      ref: true,
      title: true,
      durationSec: true,
      album: { select: { id: true, slug: true, title: true, profile: { select: { username: true, displayName: true } } } },
    },
  });
  const perAlbum = new Map<string, number>();
  return rows
    .filter((r) => {
      const n = perAlbum.get(r.album.id) ?? 0;
      perAlbum.set(r.album.id, n + 1);
      return n < 2;
    })
    .slice(0, limit);
}

/** Người sáng tác được thích nhiều nhất tuần */
export async function getTopCreators(limit = 5) {
  "use cache";
  cacheTag(TRENDING_TAG, STUDIO_FEED_TAG);
  cacheLife({ stale: 300, revalidate: 900, expire: 3600 });

  const { creators } = await getWeeklyStats();
  const ids = creators.slice(0, limit * 2).map((c) => c.id);
  const rows = await db.creatorProfile.findMany({
    where: { id: { in: ids }, ...PUBLIC_MEDIA.album.profile },
    select: { id: true, username: true, displayName: true, role: true, avatarKey: true, location: true },
  });
  const byId = new Map(rows.map((r) => [r.id, r]));
  return creators
    .filter((c) => byId.has(c.id))
    .slice(0, limit)
    .map((c, i) => ({ rank: i + 1, ...byId.get(c.id)!, week: c }));
}

/**
 * Feed Khám phá xếp "Nổi bật tuần": ảnh có điểm tuần đứng trước (theo điểm), sau đó tới ảnh được thích nhiều
 * từ trước tới nay rồi ảnh mới. Phân trang bằng id ảnh cuối (giống feed "Mới nhất").
 */
export async function getTrendingFeed(opts: { role?: CreatorRole; specialty?: string; cursor?: string; take?: number }) {
  "use cache";
  cacheTag(TRENDING_TAG, STUDIO_FEED_TAG);
  cacheLife({ stale: 300, revalidate: 900, expire: 3600 });

  const take = Math.min(opts.take ?? 24, 48);
  const where = {
    ...PUBLIC_MEDIA,
    album: {
      ...PUBLIC_MEDIA.album,
      profile: {
        ...PUBLIC_MEDIA.album.profile,
        ...(opts.role ? { role: opts.role } : {}),
        ...(opts.specialty ? { specialties: { has: opts.specialty } } : {}),
      },
    },
  } satisfies Prisma.StudioMediaWhereInput;

  const { media } = await getWeeklyStats();
  const rank = new Map(media.map((m, i) => [m.id, i]));
  // Danh sách id rút gọn (tối đa 2000 ảnh gần đây / được thích nhiều) rồi xếp hạng trong bộ nhớ
  const candidates = await db.studioMedia.findMany({
    where,
    select: { id: true, likeCount: true, createdAt: true },
    orderBy: [{ likeCount: "desc" }, { createdAt: "desc" }],
    take: 2000,
  });
  const ordered = candidates
    .sort((a, b) => {
      const ra = rank.get(a.id) ?? Infinity;
      const rb = rank.get(b.id) ?? Infinity;
      return ra - rb || b.likeCount - a.likeCount || b.createdAt.getTime() - a.createdAt.getTime();
    })
    .map((c) => c.id);
  const start = opts.cursor ? ordered.indexOf(opts.cursor) + 1 : 0;
  const pageIds = ordered.slice(start, start + take);
  const rows = await db.studioMedia.findMany({ where: { id: { in: pageIds } }, select: MEDIA_CARD });
  const byId = new Map(rows.map((r) => [r.id, r]));
  const weekOf = new Map(media.map((m) => [m.id, m]));
  const items = pageIds
    .map((id) => byId.get(id))
    .filter((r) => !!r)
    .map((r) => {
      const w = weekOf.get(r.id);
      return { ...r, week: w ? { likes: w.likes, saves: w.saves, comments: w.comments, views: w.views, score: w.score } : null, rank: w ? rank.get(r.id)! + 1 : null };
    });
  const hasMore = start + take < ordered.length;
  return { items, nextCursor: hasMore ? pageIds.at(-1) ?? null : null };
}

/** Số liệu tuần này so với tuần trước cho chủ Studio (không cache, chỉ chủ xem) */
export async function creatorWeekStats(profileId: string) {
  const now = Date.now();
  const ranges = [
    { gte: new Date(now - WEEK_MS), lt: new Date(now) },
    { gte: new Date(now - 2 * WEEK_MS), lt: new Date(now - WEEK_MS) },
  ];
  const mine = { album: { profileId } };
  const [cur, prev] = await Promise.all(
    ranges.map(async (createdAt) => {
      const [likes, saves, comments, views, follows] = await Promise.all([
        db.studioLike.count({ where: { createdAt, media: mine } }),
        db.studioSave.count({ where: { createdAt, media: mine } }),
        db.studioComment.count({ where: { createdAt, hiddenAt: null, media: mine } }),
        db.studioView.count({ where: { createdAt, album: { profileId } } }),
        db.studioFollow.count({ where: { createdAt, followingProfileId: profileId } }),
      ]);
      return { likes, saves, comments, views, follows };
    }),
  );
  return { cur, prev };
}

/** Số liệu công khai của một album (tổng lượt xem, tổng thích, thích tuần này), cache 15 phút */
export async function getAlbumStats(albumId: string) {
  "use cache";
  cacheTag(TRENDING_TAG, STUDIO_FEED_TAG);
  cacheLife({ stale: 300, revalidate: 900, expire: 3600 });

  const [album, likes, { albums }] = await Promise.all([
    db.studioAlbum.findUnique({ where: { id: albumId }, select: { viewCount: true } }),
    db.studioMedia.aggregate({ where: { albumId }, _sum: { likeCount: true } }),
    getWeeklyStats(),
  ]);
  const week = albums.find((a) => a.id === albumId);
  const rank = week ? albums.indexOf(week) + 1 : null;
  return { views: album?.viewCount ?? 0, likes: likes._sum.likeCount ?? 0, weekLikes: week?.likes ?? 0, rank: rank && rank <= 10 ? rank : null };
}
