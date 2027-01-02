import "server-only";
import { cacheTag } from "next/cache";
import { visibleReviewWhere } from "@/lib/studio-reviews";
import { db } from "@/lib/db";
import { readCollage } from "@/lib/studio-collage";
import type { CreatorRole } from "@/generated/prisma/enums";
import {
  STUDIO_FEED_TAG,
  studioAlbumTag,
  studioProfileTag,
} from "@/lib/studio-tags";

export async function getPublicFeed(opts: {
  role?: CreatorRole;
  specialty?: string;
  sort?: "newest" | "popular";
  cursor?: string;
  take?: number;
}) {
  "use cache";
  cacheTag(STUDIO_FEED_TAG);

  const take = Math.min(opts.take ?? 24, 48);

  const items = await db.studioMedia.findMany({
    where: {
      showOnFeed: true,
      hiddenAt: null,
      album: {
        visibility: "PUBLIC",
        profile: {
          isPublic: true,
          ...(opts.role ? { role: opts.role } : {}),
          ...(opts.specialty ? { specialties: { has: opts.specialty } } : {}),
          user: { blockedAt: null },
        },
      },
    },
    orderBy:
      opts.sort === "popular"
        ? [{ likeCount: "desc" }, { createdAt: "desc" }]
        : [{ createdAt: "desc" }],
    take: take + 1,
    ...(opts.cursor ? { cursor: { id: opts.cursor }, skip: 1 } : {}),
    select: {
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
          profile: {
            select: {
              id: true,
              username: true,
              displayName: true,
              role: true,
              avatarKey: true,
            },
          },
        },
      },
    },
  });

  const hasMore = items.length > take;
  const data = hasMore ? items.slice(0, take) : items;
  return {
    items: data,
    nextCursor: hasMore ? data[data.length - 1]?.id ?? null : null,
  };
}

export async function getPublicProfile(username: string) {
  "use cache";
  cacheTag(studioProfileTag(username));

  const profile = await db.creatorProfile.findFirst({
    where: {
      username,
      user: { blockedAt: null },
    },
    select: {
      id: true,
      userId: true,
      username: true,
      displayName: true,
      role: true,
      bio: true,
      contactZalo: true,
      location: true,
      websiteUrl: true,
      instagramUrl: true,
      facebookUrl: true,
      tiktokUrl: true,
      avatarKey: true,
      coverKey: true,
      specialties: true,
      isPublic: true,
      bookingEnabled: true,
      dailyCapacity: true,
      bookingNote: true,
      // Bảng giá trên trang Studio: gói thợ đánh dấu hiện công khai
      packages: {
        where: { showPublic: true },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
        select: { id: true, name: true, priceVnd: true, details: true },
      },
      _count: {
        select: { followers: true },
      },
      albums: {
        where: { visibility: "PUBLIC" },
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          slug: true,
          title: true,
          description: true,
          visibility: true,
          _count: { select: { items: { where: { hiddenAt: null } } } },
          items: {
            where: { hiddenAt: null },
            take: 1,
            orderBy: [{ isCover: "desc" }, { sortOrder: "asc" }, { createdAt: "desc" }],
            select: { id: true, width: true, height: true },
          },
        },
      },
    },
  });

  if (!profile) return null;

  const publicWhere = { hiddenAt: null, album: { profileId: profile.id, visibility: "PUBLIC" as const } };
  const reviewWhere = { profileId: profile.id, ...visibleReviewWhere };
  const [publicItems, stats, reviews, reviewStats] = await Promise.all([
    db.studioMedia.findMany({
      where: publicWhere,
      orderBy: [{ createdAt: "desc" }],
      take: 60,
      select: {
        id: true,
        width: true,
        height: true,
        caption: true,
        tags: true,
        likeCount: true,
        metadata: true,
        beforeKey: true,
        album: { select: { id: true, slug: true, title: true } },
      },
    }),
    db.studioMedia.aggregate({ where: publicWhere, _count: { _all: true }, _sum: { likeCount: true } }),
    // Đánh giá từ khách đang hiện (thợ ẩn / trả lời ở /dashboard/studio/reviews)
    db.studioReview.findMany({
      where: reviewWhere,
      orderBy: { submittedAt: "desc" },
      take: 30,
      select: { id: true, clientName: true, rating: true, body: true, submittedAt: true, reply: true, album: { select: { title: true, visibility: true } } },
    }),
    db.studioReview.aggregate({ where: reviewWhere, _avg: { rating: true }, _count: { _all: true } }),
  ]);
  const rating = { count: reviewStats._count._all, average: Math.round((reviewStats._avg.rating ?? 0) * 10) / 10 };

  return { profile, publicItems, workCount: stats._count._all, totalLikes: stats._sum.likeCount ?? 0, reviews, rating };
}

export async function getAlbumMetaBySlug(username: string, slug: string) {
  "use cache";
  cacheTag(studioProfileTag(username));

  const album = await db.studioAlbum.findFirst({
    where: {
      slug,
      profile: {
        username,
        user: { blockedAt: null },
      },
    },
    select: {
      id: true,
      slug: true,
      title: true,
      description: true,
      visibility: true,
      allowDownload: true,
      sections: true,
      allowProofing: true,
      allowPrints: true,
      expiresAt: true,
      pickLimit: true,
      unlockPriceVnd: true,
      profile: {
        select: {
          id: true,
          userId: true,
          username: true,
          displayName: true,
          role: true,
          contactZalo: true,
          avatarKey: true,
          isPublic: true,
        },
      },
    },
  });

  if (album) cacheTag(studioAlbumTag(album.id));
  return album;
}

export async function getCachedPublicAlbumItems(albumId: string) {
  "use cache";
  cacheTag(studioAlbumTag(albumId));

  return db.studioMedia.findMany({
    where: { albumId, hiddenAt: null },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
    select: {
      id: true,
      width: true,
      height: true,
      caption: true,
      tags: true,
      likeCount: true,
      viewCount: true,
      metadata: true,
      originalKey: true,
      beforeKey: true,
      previewKey: true,
      sectionId: true,
      isCover: true,
    },
  });
}

/**
 * Tab "Khách tìm thợ" ở Khám phá: hồ sơ CLIENT công khai, mới cập nhật trước.
 * Dùng chung tag STUDIO_FEED_TAG (saveCreatorProfile và đổi avatar đã xóa tag này).
 */
export async function getClientRequests(opts: { need?: string; cursor?: string; take?: number }) {
  "use cache";
  cacheTag(STUDIO_FEED_TAG);

  const take = Math.min(opts.take ?? 18, 48);
  const rows = await db.creatorProfile.findMany({
    where: {
      role: "CLIENT",
      isPublic: true,
      user: { blockedAt: null },
      ...(opts.need ? { specialties: { has: opts.need } } : {}),
    },
    orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
    take: take + 1,
    ...(opts.cursor ? { cursor: { id: opts.cursor }, skip: 1 } : {}),
    select: {
      id: true,
      username: true,
      displayName: true,
      avatarKey: true,
      bio: true,
      location: true,
      specialties: true,
      contactZalo: true,
      updatedAt: true,
    },
  });
  const hasMore = rows.length > take;
  const items = hasMore ? rows.slice(0, take) : rows;
  return { items, nextCursor: hasMore ? items[items.length - 1].id : null };
}

/** Video của album (link nhúng + file tải lên), theo thứ tự chủ album sắp */
export async function getCachedAlbumVideos(albumId: string) {
  "use cache";
  cacheTag(studioAlbumTag(albumId));
  return db.studioAlbumVideo.findMany({
    // Video tải lên chưa xong không hiện cho khách
    where: { albumId, ready: true },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    select: { id: true, provider: true, ref: true, startSec: true, title: true, posterKey: true, durationSec: true, width: true, height: true },
  }).then((rows) => rows.map(({ posterKey, ...v }) => ({ ...v, poster: !!posterKey })));
}

/** Ảnh ghép của album cho khách xem: bỏ ảnh đang ẩn (bố cục tự xếp lại), bỏ tấm còn dưới 2 ảnh */
export async function getCachedAlbumCollages(albumId: string) {
  "use cache";
  cacheTag(studioAlbumTag(albumId));
  const rows = await db.studioCollage.findMany({ where: { albumId, hiddenAt: null }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], select: { id: true, design: true } });
  if (!rows.length) return [];
  const media = await db.studioMedia.findMany({ where: { albumId, hiddenAt: null }, select: { id: true, width: true, height: true } });
  const ratios = new Map(media.map((m) => [m.id, m.width / m.height]));
  return rows.flatMap((r) => {
    const design = readCollage(r.design, ratios);
    return design ? [{ id: r.id, design }] : [];
  });
}
