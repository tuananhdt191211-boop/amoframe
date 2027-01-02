import "server-only";
import { db } from "@/lib/db";
import { getCurrentUser, requireUser } from "@/lib/dal";
import { editableAlbumWhere } from "@/lib/permissions";
import { readVisitorId } from "@/lib/studio-access";

export async function getMyStudioProfile() {
  const user = await requireUser();
  return db.creatorProfile.findUnique({
    where: { userId: user.id },
    include: {
      albums: {
        orderBy: { createdAt: "desc" },
        include: {
          _count: { select: { items: true } },
          items: { take: 1, orderBy: [{ isCover: "desc" }, { sortOrder: "asc" }, { createdAt: "desc" }], select: { id: true } },
        },
      },
      _count: { select: { followers: true } },
    },
  });
}

/** Album của chính mình; người có quyền studio:edit_any mở được album của mọi Studio */
export async function getMyStudioAlbum(albumId: string) {
  const user = await requireUser();
  return db.studioAlbum.findFirst({
    where: {
      id: albumId,
      ...editableAlbumWhere(user),
    },
    include: {
      profile: true,
      client: { select: { name: true } },
      items: {
        orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
      },
    },
  });
}

export async function getPrivateAlbumsForOwner(profileId: string, userId: string) {
  return db.studioAlbum.findMany({
    where: {
      profileId,
      profile: { userId },
      visibility: { in: ["PRIVATE", "PASSCODE"] },
    },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      slug: true,
      title: true,
      description: true,
      visibility: true,
      _count: { select: { items: true } },
      items: { take: 1, orderBy: [{ isCover: "desc" }, { sortOrder: "asc" }, { createdAt: "desc" }], select: { id: true } },
    },
  });
}

/** Người xem hiện tại có đang theo dõi hồ sơ này không (null = chưa đăng nhập) */
export async function getFollowState(profileId: string): Promise<{ loggedIn: boolean; following: boolean; isOwner: boolean }> {
  const user = await getCurrentUser();
  if (!user) return { loggedIn: false, following: false, isOwner: false };
  const [follow, profile] = await Promise.all([
    db.studioFollow.findUnique({
      where: { followerId_followingProfileId: { followerId: user.id, followingProfileId: profileId } },
      select: { followerId: true },
    }),
    db.creatorProfile.findUnique({ where: { id: profileId }, select: { userId: true } }),
  ]);
  return { loggedIn: true, following: !!follow, isOwner: profile?.userId === user.id };
}

export type ViewerState = {
  loggedIn: boolean;
  likedIds: string[];
  savedIds: string[];
  /** mediaId -> ghi chú (chuỗi rỗng = đã chọn, chưa ghi chú) */
  picks: Record<string, string>;
  /** mediaId -> yêu cầu chỉnh nhanh (PICK_TAGS) */
  pickTags: Record<string, string[]>;
  /** Đã bấm "Gửi lựa chọn" (khóa) lúc nào, ISO */
  pickSubmittedAt: string | null;
  guestName: string | null;
  isAdmin: boolean;
};

/**
 * Trạng thái của người xem với các ảnh đang hiện: đã tim, đã lưu, đã chọn (proofing, khi truyền proofingAlbumId).
 * Đọc cookie nên chỉ gọi trong <Suspense>, ngoài "use cache".
 */
export async function getViewerState(mediaIds: string[], proofingAlbumId?: string): Promise<ViewerState> {
  const user = await getCurrentUser();
  const visitorId = await readVisitorId();
  const empty: ViewerState = { loggedIn: !!user, likedIds: [], savedIds: [], picks: {}, pickTags: {}, pickSubmittedAt: null, guestName: null, isAdmin: user?.role === "ADMIN" };
  if (mediaIds.length === 0) return empty;

  const [likes, saves, picks, submit] = await Promise.all([
    user || visitorId
      ? db.studioLike.findMany({
          where: { mediaId: { in: mediaIds }, ...(user ? { userId: user.id } : { visitorId }) },
          select: { mediaId: true },
        })
      : [],
    user ? db.studioSave.findMany({ where: { userId: user.id, mediaId: { in: mediaIds } }, select: { mediaId: true } }) : [],
    proofingAlbumId && visitorId
      ? db.studioPick.findMany({
          where: { visitorId, media: { albumId: proofingAlbumId } },
          select: { mediaId: true, note: true, tags: true, guestName: true },
        })
      : [],
    proofingAlbumId && visitorId
      ? db.studioPickSubmit.findUnique({ where: { albumId_visitorId: { albumId: proofingAlbumId, visitorId } }, select: { submittedAt: true, guestName: true } })
      : null,
  ]);
  return {
    ...empty,
    likedIds: likes.map((l) => l.mediaId),
    savedIds: saves.map((s) => s.mediaId),
    picks: Object.fromEntries(picks.map((p) => [p.mediaId, p.note ?? ""])),
    pickTags: Object.fromEntries(picks.filter((p) => p.tags.length).map((p) => [p.mediaId, p.tags])),
    pickSubmittedAt: submit?.submittedAt.toISOString() ?? null,
    guestName: submit?.guestName ?? picks.find((p) => p.guestName)?.guestName ?? null,
  };
}

/** Ảnh công khai, hiện được cho mọi người: album PUBLIC của Studio công khai, chủ không bị khóa */
const VISIBLE_MEDIA = {
  hiddenAt: null,
  album: { visibility: "PUBLIC" as const, profile: { isPublic: true, user: { blockedAt: null } } },
};

const FEED_SELECT = {
  id: true,
  width: true,
  height: true,
  caption: true,
  likeCount: true,
  metadata: true,
  album: {
    select: {
      slug: true,
      title: true,
      profile: { select: { id: true, username: true, displayName: true, role: true, avatarKey: true } },
    },
  },
} as const;

/** Tab "Đang theo dõi" trên /explore: tác phẩm mới của các Studio người dùng đang theo dõi (không cache, theo từng người) */
export async function getFollowingFeed(userId: string, cursor?: string, take = 24) {
  const items = await db.studioMedia.findMany({
    where: {
      showOnFeed: true,
      ...VISIBLE_MEDIA,
      album: { ...VISIBLE_MEDIA.album, profile: { ...VISIBLE_MEDIA.album.profile, followers: { some: { followerId: userId } } } },
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: take + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    select: FEED_SELECT,
  });
  const hasMore = items.length > take;
  const data = hasMore ? items.slice(0, take) : items;
  return { items: data, nextCursor: hasMore ? (data[data.length - 1]?.id ?? null) : null };
}

/** Tác phẩm đã lưu của người đang đăng nhập (chỉ những ảnh còn công khai) */
export async function getMySavedMedia() {
  const user = await requireUser();
  const saves = await db.studioSave.findMany({
    where: { userId: user.id, media: VISIBLE_MEDIA },
    orderBy: { createdAt: "desc" },
    take: 200,
    select: { media: { select: FEED_SELECT } },
  });
  return saves.map((s) => s.media);
}

/** Ảnh khách đã chọn trong một album mình quản lý được, gom theo từng khách (trình duyệt) */
export async function getMyAlbumPicks(albumId: string) {
  const user = await requireUser();
  const picks = await db.studioPick.findMany({
    where: { media: { albumId, album: editableAlbumWhere(user) } },
    orderBy: [{ updatedAt: "desc" }],
    select: {
      visitorId: true,
      guestName: true,
      note: true,
      tags: true,
      updatedAt: true,
      media: { select: { id: true, fileName: true, sortOrder: true, createdAt: true } },
    },
  });
  const submits = await db.studioPickSubmit.findMany({ where: { albumId, album: editableAlbumWhere(user) }, select: { visitorId: true, guestName: true, submittedAt: true } });
  const submitOf = new Map(submits.map((s) => [s.visitorId, s]));
  const byGuest = new Map<string, { visitorId: string; guestName: string | null; updatedAt: Date; picks: typeof picks }>();
  for (const p of picks) {
    const g = byGuest.get(p.visitorId) ?? { visitorId: p.visitorId, guestName: null, updatedAt: p.updatedAt, picks: [] };
    g.guestName ??= p.guestName;
    if (p.updatedAt > g.updatedAt) g.updatedAt = p.updatedAt;
    g.picks.push(p);
    byGuest.set(p.visitorId, g);
  }
  return [...byGuest.values()].map((g) => ({
    ...g,
    guestName: submitOf.get(g.visitorId)?.guestName ?? g.guestName,
    submittedAt: submitOf.get(g.visitorId)?.submittedAt ?? null,
    picks: g.picks.sort((a, b) => a.media.sortOrder - b.media.sortOrder || +a.media.createdAt - +b.media.createdAt),
  }));
}
