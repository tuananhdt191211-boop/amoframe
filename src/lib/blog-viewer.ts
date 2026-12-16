import "server-only";
import { hasPermission } from "@/lib/permissions";
import { cache } from "react";
import type { BlogCommentView } from "@/app/actions/blog";
import { getCurrentUser } from "@/lib/dal";
import { db } from "@/lib/db";
import { COMMENTER_SELECT, commenterAvatar } from "./studio-tags";

/**
 * Phần của trang bài viết phụ thuộc người xem (đọc cookie, nằm trong <Suspense> ngoài "use cache"):
 * đã thích chưa, có quyền ẩn bình luận không (tác giả bài / admin), danh sách bình luận.
 */
export function getBlogViewer(post: { id: string; authorId: string }) {
  return viewer(post.id, post.authorId);
}

/** cache: nút thích và khối bình luận nằm ở hai Suspense nhưng chỉ truy vấn một lần mỗi request */
const viewer = cache(async (postId: string, authorId: string) => {
  const post = { id: postId, authorId };
  const user = await getCurrentUser();
  const moderator = !!user && (hasPermission(user, "blog:moderate") || user.id === post.authorId);
  const [liked, rows] = await Promise.all([
    user ? db.blogLike.findUnique({ where: { postId_userId: { postId: post.id, userId: user.id } }, select: { postId: true } }) : null,
    db.blogComment.findMany({
      // Người ẩn bình luận vẫn thấy chúng (mờ, có nút hiện lại); người khác không thấy
      where: { postId: post.id, ...(!moderator && { hiddenAt: null, OR: [{ parentId: null }, { parent: { hiddenAt: null } }] }) },
      select: { id: true, parentId: true, body: true, createdAt: true, hiddenAt: true, userId: true, user: { select: COMMENTER_SELECT } },
      orderBy: { createdAt: "asc" },
      take: 500,
    }),
  ]);
  const comments: BlogCommentView[] = rows.map((c) => ({
    id: c.id,
    parentId: c.parentId,
    body: c.body,
    createdAt: c.createdAt.toISOString(),
    hidden: !!c.hiddenAt,
    author: c.user.name || "Thành viên",
    avatar: commenterAvatar(c.user),
    mine: c.userId === user?.id,
  }));
  return { loggedIn: !!user, liked: !!liked, moderator, comments };
});
