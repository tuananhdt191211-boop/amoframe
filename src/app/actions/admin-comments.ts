"use server";

import { refresh } from "next/cache";
import { moderateBlogComment } from "@/app/actions/blog";
import { moderateFeedComment } from "@/app/actions/community";
import { hideStudioComment } from "@/app/actions/studio";
import { logAdminAction, requirePermission } from "@/lib/dal";
import { db } from "@/lib/db";
import { COMMENT_PERM, type CommentKind } from "@/lib/admin-audit";

/**
 * Kiểm duyệt bình luận ở /admin/binh-luan cho ba nguồn: ảnh Studio, bài Blog, bài Cộng đồng.
 * Ẩn / hiện / xóa đi qua đúng action của từng nguồn (chúng giữ bộ đếm commentCount và cache đúng),
 * ở đây chỉ kiểm tra quyền theo nguồn và ghi nhật ký.
 */

async function bodyOf(kind: CommentKind, id: string) {
  const sel = { select: { body: true, userId: true } } as const;
  const c =
    kind === "studio"
      ? await db.studioComment.findUnique({ where: { id }, ...sel })
      : kind === "blog"
        ? await db.blogComment.findUnique({ where: { id }, ...sel })
        : await db.feedComment.findUnique({ where: { id }, ...sel });
  return c;
}

export async function moderateAdminComment(kind: CommentKind, id: string, action: "hide" | "show" | "delete") {
  if (!(kind in COMMENT_PERM) || !["hide", "show", "delete"].includes(action)) return;
  const actor = await requirePermission(COMMENT_PERM[kind]);
  const c = await bodyOf(kind, String(id));
  if (!c) return;

  if (kind === "studio") {
    // Ảnh Studio không có bộ đếm bình luận; xóa thì các trả lời xóa theo (onDelete: Cascade)
    if (action === "delete") await db.studioComment.delete({ where: { id } });
    else await hideStudioComment(id, action === "hide");
  } else if (kind === "blog") {
    await moderateBlogComment(id, action);
  } else {
    await moderateFeedComment(id, action);
  }

  await logAdminAction({
    actorId: actor.id,
    action: `COMMENT_${action.toUpperCase()}`,
    targetType: "COMMENT",
    targetId: id,
    note: c.body.slice(0, 200),
    metadata: { kind, authorId: c.userId },
  });
  refresh();
}
