import { msgIn } from "@/lib/site-messages";
import { hasPermission } from "@/lib/permissions";
import { getSiteLang } from "@/lib/site-lang-server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/dal";
import { ACCESS_ALBUM_SELECT, albumAccess } from "@/lib/studio-access";
import { commenterAvatar } from "@/lib/studio-tags";

export type StudioCommentDTO = {
  id: string;
  /** Bình luận gốc mà phản hồi này thuộc về; null = bình luận gốc */
  parentId: string | null;
  body: string;
  createdAt: string;
  hidden: boolean;
  author: { name: string; username: string | null; avatar: string | null };
};

/**
 * Bình luận của một tác phẩm, cho Lightbox. Ai xem được ảnh thì đọc được bình luận.
 * Chủ ảnh và admin thấy cả bình luận đã ẩn (để bỏ ẩn), người khác chỉ thấy bình luận hiện
 * (ẩn bình luận gốc thì các phản hồi của nó cũng ẩn theo). Trả danh sách phẳng, giao diện tự gom phản hồi.
 */
export async function GET(_request: Request, context: RouteContext<"/api/studio/media/[itemId]/comments">) {
  const lang = await getSiteLang();
  const { itemId } = await context.params;
  const media = await db.studioMedia.findUnique({ where: { id: itemId }, select: { album: { select: ACCESS_ALBUM_SELECT } } });
  if (!media) return Response.json({ error: msgIn(lang, "Không tìm thấy") }, { status: 404 });

  const user = await getCurrentUser();
  const { canView, isOwner } = await albumAccess(media.album, user?.id ?? null);
  if (!canView) return Response.json({ error: msgIn(lang, "Không có quyền") }, { status: 403 });
  const canModerate = isOwner || hasPermission(user, "studio:manage");

  const rows = await db.studioComment.findMany({
    where: {
      mediaId: itemId,
      user: { blockedAt: null },
      ...(canModerate ? {} : { hiddenAt: null, OR: [{ parentId: null }, { parent: { hiddenAt: null } }] }),
    },
    orderBy: { createdAt: "asc" },
    take: 300,
    select: {
      id: true,
      parentId: true,
      body: true,
      createdAt: true,
      hiddenAt: true,
      user: { select: { name: true, avatarKey: true, creatorProfile: { select: { id: true, avatarKey: true, username: true, displayName: true, isPublic: true } } } },
    },
  });

  const comments: StudioCommentDTO[] = rows.map((c) => ({
    id: c.id,
    parentId: c.parentId,
    body: c.body,
    createdAt: c.createdAt.toISOString(),
    hidden: !!c.hiddenAt,
    author: {
      name: c.user.creatorProfile?.displayName ?? c.user.name ?? (lang === "en" ? "Member" : "Thành viên"),
      username: c.user.creatorProfile?.isPublic ? c.user.creatorProfile.username : null,
      avatar: commenterAvatar(c.user),
    },
  }));

  return Response.json({ comments, loggedIn: !!user, canModerate }, { headers: { "Cache-Control": "private, no-store" } });
}
