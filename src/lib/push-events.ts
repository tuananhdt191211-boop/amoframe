import "server-only";
import { addDays, dayKey, dayStart, formatDay, timeOf } from "./booking";
import { feedImageUrl } from "./community";
import { db } from "./db";
import { bucket, displayNameOf, notify } from "./push";
import { studioMediaUrl } from "./studio-tags";

/*
 * Các sự kiện sinh thông báo đẩy. Mỗi hàm tự đọc dữ liệu nó cần và không bao giờ ném lỗi (notify nuốt lỗi),
 * nên gọi trong `after(() => pushX(...))` ngay sau khi thao tác đã lưu: người dùng không phải chờ gửi tin.
 * Không báo cho chính người làm (tự thích ảnh mình, tự bình luận bài mình).
 */

const short = (s: string | null | undefined, n = 80) => {
  const t = (s ?? "").replace(/\s+/g, " ").trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};

const safe = (fn: () => Promise<void>) => fn().catch((e) => console.warn("[push] sự kiện lỗi", (e as Error).message));

// ============ Lịch làm việc ============

/** Khách gửi yêu cầu đặt lịch qua trang Studio công khai */
export const pushBookingRequest = (bookingId: string) =>
  safe(async () => {
    const b = await db.studioBooking.findUnique({
      where: { id: bookingId },
      select: { clientName: true, service: true, startAt: true, allDay: true, profile: { select: { userId: true } } },
    });
    if (!b) return;
    const day = dayKey(b.startAt);
    await notify([b.profile.userId], "booking", {
      title: "📅 Yêu cầu đặt lịch mới",
      body: `${b.clientName ?? "Khách"}${b.service ? ` · ${b.service}` : ""} · ${formatDay(day)}${b.allDay ? "" : ` lúc ${timeOf(b.startAt)}`}`,
      url: `/dashboard/studio/calendar?ngay=${day}#chi-tiet`,
      tag: `booking-req-${bookingId}`,
    });
  });

/**
 * Nhắc lịch đã xác nhận (cron /api/cron/nhac-lich): "mai" = các lịch bắt đầu ngày mai, "nay" = hôm nay.
 * Mỗi thợ nhận một thông báo gộp; khóa PushLog theo ngày nên cron chạy lại cũng không gửi trùng.
 */
/** Khóa Setting lưu kết quả lần chạy gần nhất của cron nhắc lịch (JSON), đọc ở /admin/system */
export const CRON_LAST_KEY = "CRON_LAST_NHAC_LICH";
/** Như trên, riêng lượt 20:00 nhắc hạn dùng thử / hạn hiển thị thiệp (lượt 06:00 không ghi đè) */
export const CRON_EXPIRY_KEY = "CRON_LAST_NHAC_HAN";

export async function remindBookings(when: "mai" | "nay") {
  const today = dayKey(new Date());
  const day = when === "mai" ? addDays(today, 1) : today;
  const rows = await db.studioBooking.findMany({
    where: { status: "CONFIRMED", isBlock: false, startAt: { gte: dayStart(day), lt: dayStart(addDays(day, 1)) }, profile: { user: { blockedAt: null } } },
    orderBy: { startAt: "asc" },
    select: { title: true, startAt: true, allDay: true, location: true, profile: { select: { userId: true } } },
  });
  const byUser = new Map<string, typeof rows>();
  for (const r of rows) byUser.set(r.profile.userId, [...(byUser.get(r.profile.userId) ?? []), r]);

  for (const [userId, list] of byUser) {
    const first = list[0];
    const line = (b: (typeof rows)[number]) => `${b.allDay ? "Cả ngày" : timeOf(b.startAt)} · ${short(b.title, 50)}${b.location ? ` · ${short(b.location, 40)}` : ""}`;
    await notify(
      [userId],
      "booking",
      {
        title: when === "mai" ? `📸 Ngày mai có ${list.length} lịch` : `☀️ Hôm nay có ${list.length} lịch`,
        body: list.length === 1 ? line(first) : list.slice(0, 3).map(line).join("\n") + (list.length > 3 ? `\n+${list.length - 3} lịch nữa` : ""),
        url: `/dashboard/studio/calendar?ngay=${day}#chi-tiet`,
        tag: `remind-${day}`,
      },
      { once: `remind:${when}:${day}` },
    );
  }
  return { day, creators: byUser.size, bookings: rows.length };
}

// ============ Theo dõi ============

export const pushNewFollower = (followerId: string, profileId: string) =>
  safe(async () => {
    const p = await db.creatorProfile.findUnique({ where: { id: profileId }, select: { userId: true } });
    if (!p || p.userId === followerId) return;
    const who = await displayNameOf(followerId);
    const fp = await db.creatorProfile.findUnique({ where: { userId: followerId }, select: { username: true, isPublic: true } });
    await notify(
      [p.userId],
      "follow",
      { title: `👤 ${who} đã theo dõi bạn`, body: "Studio của bạn có thêm người theo dõi mới.", url: fp?.isPublic ? `/studio/${fp.username}` : "/dashboard/studio", tag: "follow" },
      // Bấm theo dõi / bỏ theo dõi liên tục cũng chỉ báo một lần
      { once: `follow:${followerId}:${profileId}` },
    );
  });

// ============ Lượt thích (gộp mỗi giờ một lần cho mỗi ảnh / bài) ============

export const pushStudioLike = (mediaId: string, likerId: string | null) =>
  safe(async () => {
    const m = await db.studioMedia.findUnique({
      where: { id: mediaId },
      select: { caption: true, likeCount: true, album: { select: { slug: true, title: true, visibility: true, profile: { select: { userId: true, username: true } } } } },
    });
    if (!m || m.album.profile.userId === likerId) return;
    const who = likerId ? await displayNameOf(likerId) : "Có người";
    await notify(
      [m.album.profile.userId],
      "like",
      {
        title: `❤️ ${who} thích ảnh của bạn`,
        body: `${short(m.caption) || m.album.title} · ${m.likeCount.toLocaleString("vi-VN")} lượt thích`,
        url: `/studio/${m.album.profile.username}/${m.album.slug}`,
        tag: `like-m-${mediaId}`,
        image: m.album.visibility === "PUBLIC" ? studioMediaUrl(mediaId) : undefined,
      },
      { once: `like:m:${mediaId}:${bucket(1)}` },
    );
  });

export const pushFeedLike = (postId: string, likerId: string) =>
  safe(async () => {
    const p = await db.feedPost.findUnique({ where: { id: postId }, select: { authorId: true, title: true, body: true, likeCount: true } });
    if (!p || p.authorId === likerId) return;
    await notify(
      [p.authorId],
      "like",
      {
        title: `❤️ ${await displayNameOf(likerId)} thích bài của bạn`,
        body: `${short(p.title || p.body) || "Bài trong Cộng đồng"} · ${p.likeCount.toLocaleString("vi-VN")} lượt thích`,
        url: `/community/${postId}`,
        tag: `like-f-${postId}`,
      },
      { once: `like:f:${postId}:${bucket(1)}` },
    );
  });

export const pushBlogLike = (postId: string, likerId: string) =>
  safe(async () => {
    const p = await db.blogPost.findUnique({ where: { id: postId }, select: { authorId: true, title: true, slug: true, likeCount: true } });
    if (!p || p.authorId === likerId) return;
    await notify(
      [p.authorId],
      "like",
      {
        title: `❤️ ${await displayNameOf(likerId)} thích bài blog của bạn`,
        body: `${short(p.title)} · ${p.likeCount.toLocaleString("vi-VN")} lượt thích`,
        url: `/blog/${p.slug}`,
        tag: `like-b-${postId}`,
      },
      { once: `like:b:${postId}:${bucket(1)}` },
    );
  });

// ============ Bình luận: báo chủ bài và người được trả lời ============

async function commentTargets(ownerId: string, parentAuthorId: string | null | undefined, commenterId: string) {
  return {
    owner: ownerId !== commenterId ? ownerId : null,
    replied: parentAuthorId && parentAuthorId !== commenterId && parentAuthorId !== ownerId ? parentAuthorId : null,
    who: await displayNameOf(commenterId),
  };
}

export const pushStudioComment = (commentId: string) =>
  safe(async () => {
    const c = await db.studioComment.findUnique({
      where: { id: commentId },
      select: {
        userId: true,
        body: true,
        mediaId: true,
        parent: { select: { userId: true } },
        media: { select: { album: { select: { slug: true, profile: { select: { userId: true, username: true } } } } } },
      },
    });
    if (!c) return;
    const t = await commentTargets(c.media.album.profile.userId, c.parent?.userId, c.userId);
    const url = `/studio/${c.media.album.profile.username}/${c.media.album.slug}`;
    if (t.owner) await notify([t.owner], "comment", { title: `💬 ${t.who} bình luận ảnh của bạn`, body: short(c.body, 120), url, tag: `cmt-m-${c.mediaId}` });
    if (t.replied) await notify([t.replied], "comment", { title: `💬 ${t.who} trả lời bình luận của bạn`, body: short(c.body, 120), url, tag: `cmt-m-${c.mediaId}` });
  });

export const pushFeedComment = (commentId: string) =>
  safe(async () => {
    const c = await db.feedComment.findUnique({
      where: { id: commentId },
      select: { userId: true, body: true, postId: true, parent: { select: { userId: true } }, post: { select: { authorId: true } } },
    });
    if (!c) return;
    const t = await commentTargets(c.post.authorId, c.parent?.userId, c.userId);
    const url = `/community/${c.postId}`;
    if (t.owner) await notify([t.owner], "comment", { title: `💬 ${t.who} bình luận bài của bạn`, body: short(c.body, 120), url, tag: `cmt-f-${c.postId}` });
    if (t.replied) await notify([t.replied], "comment", { title: `💬 ${t.who} trả lời bình luận của bạn`, body: short(c.body, 120), url, tag: `cmt-f-${c.postId}` });
  });

export const pushBlogComment = (commentId: string) =>
  safe(async () => {
    const c = await db.blogComment.findUnique({
      where: { id: commentId },
      select: { userId: true, body: true, postId: true, parent: { select: { userId: true } }, post: { select: { authorId: true, slug: true } } },
    });
    if (!c) return;
    const t = await commentTargets(c.post.authorId, c.parent?.userId, c.userId);
    const url = `/blog/${c.post.slug}`;
    if (t.owner) await notify([t.owner], "comment", { title: `💬 ${t.who} bình luận bài blog của bạn`, body: short(c.body, 120), url, tag: `cmt-b-${c.postId}` });
    if (t.replied) await notify([t.replied], "comment", { title: `💬 ${t.who} trả lời bình luận của bạn`, body: short(c.body, 120), url, tag: `cmt-b-${c.postId}` });
  });

// ============ Tác phẩm mới của Studio đang theo dõi ============

async function followersOf(profileId: string) {
  const rows = await db.studioFollow.findMany({ where: { followingProfileId: profileId }, select: { followerId: true } });
  return rows.map((r) => r.followerId);
}

/** Bài "Tác phẩm" mới trong Cộng đồng */
export const pushNewFeedWork = (postId: string) =>
  safe(async () => {
    const p = await db.feedPost.findUnique({
      where: { id: postId },
      select: {
        kind: true,
        title: true,
        body: true,
        hiddenAt: true,
        profile: { select: { id: true, displayName: true, isPublic: true } },
        images: { orderBy: { sortOrder: "asc" }, take: 1, select: { key: true } },
        _count: { select: { images: true } },
      },
    });
    if (!p || p.kind !== "WORK" || p.hiddenAt || !p.profile?.isPublic) return;
    const ids = await followersOf(p.profile.id);
    await notify(
      ids,
      "newWork",
      {
        title: `🖼️ ${p.profile.displayName} vừa đăng tác phẩm mới`,
        body: short(p.title || p.body) || `${p._count.images} ảnh mới trong Cộng đồng`,
        url: `/community/${postId}`,
        tag: `work-${p.profile.id}`,
        image: p.images[0] ? feedImageUrl(p.images[0].key) : undefined,
      },
      { once: `work:f:${postId}` },
    );
  });

/**
 * Ảnh mới trong album công khai của Studio. Ảnh tải lên từng tấm, nên mỗi album chỉ báo
 * một lần mỗi 6 giờ cho mỗi người theo dõi (tấm đầu tiên của đợt tải).
 */
export const pushNewStudioMedia = (mediaId: string) =>
  safe(async () => {
    const m = await db.studioMedia.findUnique({
      where: { id: mediaId },
      select: {
        showOnFeed: true,
        albumId: true,
        album: { select: { slug: true, title: true, visibility: true, profile: { select: { id: true, username: true, displayName: true, isPublic: true } } } },
      },
    });
    if (!m || !m.showOnFeed || m.album.visibility !== "PUBLIC" || !m.album.profile.isPublic) return;
    const ids = await followersOf(m.album.profile.id);
    await notify(
      ids,
      "newWork",
      {
        title: `🖼️ ${m.album.profile.displayName} vừa thêm ảnh mới`,
        body: `Album “${short(m.album.title, 60)}”`,
        url: `/studio/${m.album.profile.username}/${m.album.slug}`,
        tag: `work-${m.album.profile.id}`,
        image: studioMediaUrl(mediaId),
      },
      { once: `work:a:${m.albumId}:${bucket(6)}` },
    );
  });

// ============ Hợp đồng ============

/** Khách vừa ký hợp đồng online (/contract/{token}) */
export const pushContractSigned = (contractId: string) =>
  safe(async () => {
    const c = await db.studioContract.findUnique({
      where: { id: contractId },
      select: { id: true, number: true, clientName: true, signedName: true, totalVnd: true, profile: { select: { userId: true } } },
    });
    if (!c) return;
    await notify(
      [c.profile.userId],
      "contract",
      {
        title: "✍️ Khách đã ký hợp đồng",
        body: `${c.signedName ?? c.clientName} đã ký hợp đồng số ${c.number} · ${c.totalVnd.toLocaleString("vi-VN")}đ`,
        url: `/dashboard/studio/contracts/${c.id}`,
        tag: `contract-signed-${c.id}`,
      },
      { once: `contract-signed:${c.id}` },
    );
  });

/** Khách bấm "Gửi lựa chọn" trong album bật chọn ảnh */
export const pushPicksSubmitted = (submitId: string) =>
  safe(async () => {
    const sub = await db.studioPickSubmit.findUnique({
      where: { id: submitId },
      select: { id: true, guestName: true, count: true, album: { select: { id: true, title: true, profile: { select: { userId: true } } } } },
    });
    if (!sub) return;
    await notify(
      [sub.album.profile.userId],
      "proof",
      {
        title: "✅ Khách đã chốt ảnh",
        body: `${sub.guestName} đã chọn ${sub.count} ảnh trong album “${sub.album.title}”`,
        url: `/dashboard/studio/${sub.album.id}#anh-khach-chon`,
        tag: `proof-${sub.album.id}`,
      },
      { once: `proof:${sub.id}` },
    );
  });
