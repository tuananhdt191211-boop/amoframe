import "server-only";
import { hasPermission } from "@/lib/permissions";
import { cache } from "react";
import type { FeedCommentView } from "@/app/actions/community";
import { getCurrentUser } from "@/lib/dal";
import { db } from "@/lib/db";
import { COMMUNITY_LIMITS } from "./community";
import { POST_SELECT, PUBLIC_POST } from "./community-public";
import { COMMENTER_SELECT, commenterAvatar } from "./studio-tags";

/**
 * Phần Cộng đồng phụ thuộc người xem (đọc cookie, nằm trong <Suspense> ngoài "use cache").
 */

/** Người xem + quyền đăng: tác phẩm cần hồ sơ Studio, bàn luận chỉ cần đăng nhập */
export const getCommunityViewer = cache(async () => {
  const user = await getCurrentUser();
  if (!user) return null;
  const profile = await db.creatorProfile.findUnique({ where: { userId: user.id }, select: { id: true, displayName: true, role: true, avatarKey: true, isPublic: true } });
  return { id: user.id, name: user.name, isAdmin: hasPermission(user, "community:moderate"), profile, avatar: commenterAvatar({ avatarKey: user.avatarKey, creatorProfile: profile }) };
});

/** Những bài trong danh sách mà người xem đã thích */
export async function getLikedIds(postIds: string[]) {
  const viewer = await getCommunityViewer();
  if (!viewer || !postIds.length) return new Set<string>();
  const rows = await db.feedLike.findMany({ where: { userId: viewer.id, postId: { in: postIds } }, select: { postId: true } });
  return new Set(rows.map((r) => r.postId));
}

/** Tab "Đang theo dõi": tác phẩm mới của các Studio người xem theo dõi (không cache) */
export async function getFollowingPosts(userId: string, cursor?: string) {
  const take = COMMUNITY_LIMITS.perPage;
  const rows = await db.feedPost.findMany({
    where: { ...PUBLIC_POST, kind: "WORK", profile: { followers: { some: { followerId: userId } } } },
    select: POST_SELECT,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: take + 1,
    ...(cursor && { cursor: { id: cursor }, skip: 1 }),
  });
  const posts = rows.slice(0, take);
  return { posts, nextCursor: rows.length > take ? (posts.at(-1)?.id ?? null) : null };
}

/**
 * Bình luận của các bài trên một trang bảng tin (một truy vấn), hiện thẳng dưới từng bài.
 * Tác giả bài và admin thấy cả bình luận đã ẩn (mờ, có nút hiện lại).
 */
export async function getCommentsFor(posts: { id: string; authorId: string }[]) {
  const viewer = await getCommunityViewer();
  const out = new Map<string, { moderator: boolean; comments: FeedCommentView[] }>();
  if (!posts.length) return out;
  const modIds = posts.filter((p) => viewer && (viewer.isAdmin || viewer.id === p.authorId)).map((p) => p.id);
  const otherIds = posts.map((p) => p.id).filter((id) => !modIds.includes(id));
  const rows = await db.feedComment.findMany({
    where: {
      OR: [
        ...(modIds.length ? [{ postId: { in: modIds } }] : []),
        ...(otherIds.length ? [{ postId: { in: otherIds }, hiddenAt: null, OR: [{ parentId: null }, { parent: { hiddenAt: null } }] }] : []),
      ],
    },
    select: { id: true, postId: true, parentId: true, body: true, createdAt: true, hiddenAt: true, userId: true, user: { select: COMMENTER_SELECT } },
    orderBy: { createdAt: "asc" },
    take: 300 * posts.length,
  });
  for (const p of posts) out.set(p.id, { moderator: modIds.includes(p.id), comments: [] });
  for (const c of rows) {
    out.get(c.postId)?.comments.push({
      id: c.id,
      parentId: c.parentId,
      body: c.body,
      createdAt: c.createdAt.toISOString(),
      hidden: !!c.hiddenAt,
      author: c.user.name || "Thành viên",
      avatar: commenterAvatar(c.user),
      mine: c.userId === viewer?.id,
    });
  }
  return out;
}
