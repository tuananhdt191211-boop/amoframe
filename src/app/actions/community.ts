"use server";

import { after } from "next/server";
import { pushFeedComment, pushFeedLike, pushNewFeedWork } from "@/lib/push-events";
import { refresh, updateTag } from "next/cache";
import { z } from "zod";
import { COMMUNITY_LIMITS, COMMUNITY_TOPICS, FEED_TAG, REPORT_REASONS, feedPostTag } from "@/lib/community";
import { getCurrentUser, logAdminAction, requirePermission, requireUser } from "@/lib/dal";
import { hasPermission } from "@/lib/permissions";
import { db } from "@/lib/db";
import { clientIp, hit } from "@/lib/rate-limit";
import { deleteFile } from "@/lib/storage";
import { COMMENTER_SELECT, commenterAvatar } from "@/lib/studio-tags";
import { formToObject, invalid, type FormState } from "@/lib/validation";
import { getSiteLang } from "@/lib/site-lang-server";
import { both, stateIn } from "@/lib/site-messages";

/**
 * Cộng đồng (/cong-dong). Server action là endpoint công khai nên mỗi hàm tự kiểm tra đăng nhập / quyền.
 * Bài hiện ngay khi đăng; tác phẩm chỉ người có hồ sơ Creator Studio đăng được.
 */

const L = COMMUNITY_LIMITS;
const ids = z
  .string()
  .default("")
  .transform((s) => [...new Set(s.split(",").map((x) => x.trim()).filter(Boolean))]);

const workSchema = z.object({
  kind: z.literal("WORK"),
  title: z.string().trim().max(L.title[1], `Tên tác phẩm tối đa ${L.title[1]} ký tự`).default(""),
  body: z.string().trim().max(L.caption, `Lời giới thiệu tối đa ${L.caption.toLocaleString("vi-VN")} ký tự`).default(""),
  images: ids.pipe(z.array(z.string()).min(1, "Thêm ít nhất 1 ảnh tác phẩm").max(L.workImages, `Tối đa ${L.workImages} ảnh mỗi bài`)),
});

const discussionSchema = z.object({
  kind: z.literal("DISCUSSION"),
  title: z.string().trim().min(L.title[0], `Tiêu đề cần ít nhất ${L.title[0]} ký tự`).max(L.title[1], `Tiêu đề tối đa ${L.title[1]} ký tự`),
  body: z.string().trim().min(L.body[0], `Nội dung cần ít nhất ${L.body[0]} ký tự`).max(L.body[1], `Nội dung tối đa ${L.body[1].toLocaleString("vi-VN")} ký tự`),
  topic: z.enum(COMMUNITY_TOPICS.map((t) => t.value) as [string, ...string[]], "Chọn một chủ đề"),
  images: ids.pipe(z.array(z.string()).max(L.discussionImages, `Tối đa ${L.discussionImages} ảnh mỗi bài bàn luận`)),
});

const postSchema = z.discriminatedUnion("kind", [workSchema, discussionSchema], "Chọn kiểu bài đăng");

export async function createFeedPost(prev: FormState, formData: FormData): Promise<FormState> {
  return stateIn(await getSiteLang(), await createFeedPostIn(prev, formData));
}

async function createFeedPostIn(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const raw = formToObject(formData);
  const parsed = postSchema.safeParse(raw);
  if (!parsed.success) return invalid(z.flattenError(parsed.error).fieldErrors, raw);
  const d = parsed.data;

  const profile = await db.creatorProfile.findUnique({ where: { userId: user.id }, select: { id: true, role: true } });
  if (d.kind === "WORK" && (!profile || profile.role === "CLIENT")) {
    return { ...invalid({}, raw), message: "Tạo hồ sơ Studio nhiếp ảnh gia / họa sĩ để đăng tác phẩm." };
  }

  if (user.role !== "ADMIN") {
    const recent = await db.feedPost.count({ where: { authorId: user.id, createdAt: { gte: new Date(Date.now() - 86_400_000) } } });
    if (recent >= L.postsPerDay) return { ...invalid({}, raw), message: both(`Mỗi ngày bạn đăng được tối đa ${L.postsPerDay} bài. Hẹn bạn ngày mai nhé!`, `You can post at most ${L.postsPerDay} times a day. See you tomorrow!`) };
  }

  // Chỉ ảnh chính người đăng vừa tải lên và chưa thuộc bài nào
  const images = d.images.length
    ? await db.feedImage.findMany({ where: { id: { in: d.images }, ownerId: user.id, postId: null }, select: { id: true } })
    : [];
  if (images.length !== d.images.length) {
    return invalid({ images: ["Có ảnh không còn hợp lệ, hãy xóa và tải lại ảnh đó"] }, raw);
  }

  const post = await db.$transaction(async (tx) => {
    const p = await tx.feedPost.create({
      data: {
        kind: d.kind,
        authorId: user.id,
        profileId: profile?.id ?? null,
        role: profile && profile.role !== "CLIENT" ? profile.role : null,
        title: d.title || null,
        body: d.body,
        topic: d.kind === "DISCUSSION" ? d.topic : null,
      },
      select: { id: true },
    });
    await Promise.all(d.images.map((id, i) => tx.feedImage.update({ where: { id }, data: { postId: p.id, sortOrder: i } })));
    return p;
  });

  updateTag(FEED_TAG);
  if (d.kind === "WORK") after(() => pushNewFeedWork(post.id));
  return { ok: true, message: post.id };
}

/**
 * Tác giả sửa bài đã đăng: tiêu đề, nội dung, chủ đề, ảnh (thêm / bỏ / đổi thứ tự). Kiểu bài không đổi.
 * Ảnh giữ lại phải là ảnh của chính bài; ảnh mới là ảnh tác giả vừa tải lên chưa thuộc bài nào; ảnh bị bỏ bị xóa hẳn.
 */
export async function updateFeedPost(prev: FormState, formData: FormData): Promise<FormState> {
  return stateIn(await getSiteLang(), await updateFeedPostIn(prev, formData));
}

async function updateFeedPostIn(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const raw = formToObject(formData);
  const post = await db.feedPost.findUnique({
    where: { id: raw.id ?? "" },
    select: { id: true, kind: true, authorId: true, images: { select: { id: true, key: true } } },
  });
  if (!post || post.authorId !== user.id) return { message: "Không tìm thấy bài đăng của bạn." };

  // Kiểu bài lấy từ bài gốc, không tin vào form
  const parsed = postSchema.safeParse({ ...raw, kind: post.kind });
  if (!parsed.success) return invalid(z.flattenError(parsed.error).fieldErrors, raw);
  const d = parsed.data;

  const own = new Set(post.images.map((i) => i.id));
  const added = d.images.filter((id) => !own.has(id));
  const fresh = added.length
    ? await db.feedImage.findMany({ where: { id: { in: added }, ownerId: user.id, postId: null }, select: { id: true } })
    : [];
  if (fresh.length !== added.length) return invalid({ images: ["Có ảnh không còn hợp lệ, hãy xóa và tải lại ảnh đó"] }, raw);
  const kept = new Set(d.images);
  const removed = post.images.filter((i) => !kept.has(i.id));

  await db.$transaction(async (tx) => {
    await tx.feedPost.update({
      where: { id: post.id },
      data: { title: d.title || null, body: d.body, topic: d.kind === "DISCUSSION" ? d.topic : null, editedAt: new Date() },
    });
    if (removed.length) await tx.feedImage.deleteMany({ where: { id: { in: removed.map((i) => i.id) }, postId: post.id } });
    await Promise.all(d.images.map((id, i) => tx.feedImage.update({ where: { id }, data: { postId: post.id, sortOrder: i } })));
  });
  await removeImages(removed.map((i) => i.key));

  updateTag(FEED_TAG);
  updateTag(feedPostTag(post.id));
  return { ok: true, message: post.id };
}

async function removeImages(keys: string[]) {
  await Promise.all(keys.flatMap((k) => [deleteFile(k), deleteFile(k.replace(/-lg\.webp$/, "-sm.webp"))])).catch(() => {});
}

/** Tác giả hoặc admin xóa bài (kèm ảnh, bình luận, lượt thích, báo cáo) */
export async function deleteFeedPost(postId: string): Promise<{ ok: boolean }> {
  const user = await requireUser();
  const post = await db.feedPost.findUnique({ where: { id: postId }, select: { id: true, authorId: true, images: { select: { key: true } } } });
  if (!post || (post.authorId !== user.id && user.role !== "ADMIN")) return { ok: false };
  await db.feedPost.delete({ where: { id: post.id } });
  await removeImages(post.images.map((i) => i.key));
  updateTag(FEED_TAG);
  updateTag(feedPostTag(post.id));
  return { ok: true };
}

/* ============================ Thích, bình luận, báo cáo ============================ */

async function visiblePost(postId: string) {
  return db.feedPost.findFirst({ where: { id: postId, hiddenAt: null, author: { blockedAt: null } }, select: { id: true, authorId: true } });
}

export async function toggleFeedLike(postId: string): Promise<{ liked: boolean; count: number } | { needLogin: true } | null> {
  const user = await getCurrentUser();
  if (!user) return { needLogin: true };
  if (!hit(`feed-like:${user.id}`, 120, 10 * 60_000)) return null;
  const post = await visiblePost(postId);
  if (!post) return null;
  const key = { postId_userId: { postId, userId: user.id } };
  const existing = await db.feedLike.findUnique({ where: key, select: { postId: true } });
  const [, updated] = await db.$transaction(
    existing
      ? [db.feedLike.delete({ where: key }), db.feedPost.update({ where: { id: postId }, data: { likeCount: { decrement: 1 } }, select: { likeCount: true } })]
      : [db.feedLike.create({ data: { postId, userId: user.id } }), db.feedPost.update({ where: { id: postId }, data: { likeCount: { increment: 1 } }, select: { likeCount: true } })],
  );
  updateTag(feedPostTag(postId));
  updateTag(FEED_TAG);
  if (!existing) after(() => pushFeedLike(postId, user.id));
  return { liked: !existing, count: Math.max(0, updated.likeCount) };
}

export type FeedCommentView = {
  id: string;
  parentId: string | null;
  body: string;
  createdAt: string;
  hidden: boolean;
  author: string;
  /** Avatar Studio công khai của người bình luận (null = chữ cái đầu) */
  avatar: string | null;
  mine: boolean;
};

export type FeedCommentResult = { ok: true; comment: FeedCommentView } | { ok: false; error: string; needLogin?: boolean };

export async function addFeedComment(postId: string, body: string, replyToId?: string): Promise<FeedCommentResult> {
  return stateIn(await getSiteLang(), await addFeedCommentIn(postId, body, replyToId));
}

async function addFeedCommentIn(postId: string, body: string, replyToId?: string): Promise<FeedCommentResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Đăng nhập để bình luận", needLogin: true };
  const text = body.trim().replace(/\n{3,}/g, "\n\n");
  if (!text) return { ok: false, error: "Nhập nội dung bình luận" };
  if (text.length > L.comment) return { ok: false, error: `Bình luận tối đa ${L.comment} ký tự` };
  if (!hit(`feed-comment:u:${user.id}`, 10, 10 * 60_000) || !hit(`feed-comment:ip:${await clientIp()}`, 25, 10 * 60_000)) {
    return { ok: false, error: "Bạn bình luận nhanh quá, thử lại sau vài phút nhé" };
  }
  const post = await visiblePost(postId);
  if (!post) return { ok: false, error: "Không tìm thấy bài đăng" };

  // Trả lời một tầng: trả lời một câu trả lời thì gắn vào bình luận gốc
  let parentId: string | null = null;
  if (replyToId) {
    const target = await db.feedComment.findFirst({
      where: { id: replyToId, postId, hiddenAt: null },
      select: { id: true, parentId: true, parent: { select: { hiddenAt: true } } },
    });
    if (!target || target.parent?.hiddenAt) return { ok: false, error: "Bình luận này không còn để trả lời" };
    parentId = target.parentId ?? target.id;
  }

  const [c, profile] = await db.$transaction([
    db.feedComment.create({ data: { postId, userId: user.id, body: text, parentId }, select: { id: true, parentId: true, body: true, createdAt: true } }),
    db.creatorProfile.findUnique({ where: { userId: user.id }, select: COMMENTER_SELECT.creatorProfile.select }),
    db.feedPost.update({ where: { id: postId }, data: { commentCount: { increment: 1 } } }),
  ]);
  updateTag(feedPostTag(postId));
  updateTag(FEED_TAG);
  after(() => pushFeedComment(c.id));
  return {
    ok: true,
    comment: { id: c.id, parentId: c.parentId, body: c.body, createdAt: c.createdAt.toISOString(), hidden: false, author: user.name || ((await getSiteLang()) === "en" ? "Member" : "Thành viên"), avatar: commenterAvatar({ avatarKey: user.avatarKey, creatorProfile: profile }), mine: true },
  };
}

/** Tác giả bài hoặc admin ẩn / hiện lại bình luận; người viết bình luận tự xóa được bình luận của mình */
export async function moderateFeedComment(commentId: string, action: "hide" | "show" | "delete"): Promise<{ ok: boolean }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false };
  const c = await db.feedComment.findUnique({
    where: { id: commentId },
    select: { id: true, userId: true, hiddenAt: true, post: { select: { id: true, authorId: true } }, _count: { select: { replies: { where: { hiddenAt: null } } } } },
  });
  if (!c) return { ok: false };
  const moderator = hasPermission(user, "community:moderate") || c.post.authorId === user.id;
  if (action === "delete") {
    if (c.userId !== user.id && !moderator) return { ok: false };
    await db.$transaction([
      db.feedComment.delete({ where: { id: c.id } }),
      db.feedPost.update({ where: { id: c.post.id }, data: { commentCount: { decrement: (c.hiddenAt ? 0 : 1) + c._count.replies } } }),
    ]);
  } else {
    if (!moderator) return { ok: false };
    const hide = action === "hide";
    if (!!c.hiddenAt === hide) return { ok: true };
    await db.$transaction([
      db.feedComment.update({ where: { id: c.id }, data: { hiddenAt: hide ? new Date() : null } }),
      db.feedPost.update({ where: { id: c.post.id }, data: { commentCount: hide ? { decrement: 1 } : { increment: 1 } } }),
    ]);
  }
  updateTag(feedPostTag(c.post.id));
  updateTag(FEED_TAG);
  return { ok: true };
}

export async function reportFeedPost(postId: string, reason: string): Promise<{ ok: boolean; needLogin?: boolean }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, needLogin: true };
  if (!(REPORT_REASONS as readonly string[]).includes(reason)) return { ok: false };
  if (!hit(`feed-report:${user.id}`, 20, 60 * 60_000)) return { ok: false };
  const post = await visiblePost(postId);
  if (!post || post.authorId === user.id) return { ok: false };
  await db.feedReport.upsert({
    where: { postId_userId: { postId, userId: user.id } },
    create: { postId, userId: user.id, reason },
    update: { reason, resolvedAt: null },
  });
  return { ok: true };
}

/* ============================ Admin ============================ */

/** Ẩn / hiện lại bài; ẩn hay giữ đều đánh dấu các báo cáo của bài là đã xử lý */
export async function adminSetFeedHidden(postId: string, hidden: boolean) {
  const actor = await requirePermission("community:moderate");
  await db.$transaction([
    db.feedPost.update({ where: { id: postId }, data: { hiddenAt: hidden ? new Date() : null } }),
    db.feedReport.updateMany({ where: { postId, resolvedAt: null }, data: { resolvedAt: new Date() } }),
  ]);
  await logAdminAction({ actorId: actor.id, action: hidden ? "FEED_HIDE" : "FEED_UNHIDE", targetType: "FEED", targetId: postId });
  updateTag(FEED_TAG);
  updateTag(feedPostTag(postId));
  refresh();
}

/** Giữ bài: bỏ qua các báo cáo */
export async function adminDismissFeedReports(postId: string) {
  const actor = await requirePermission("community:moderate");
  await db.feedReport.updateMany({ where: { postId, resolvedAt: null }, data: { resolvedAt: new Date() } });
  await logAdminAction({ actorId: actor.id, action: "FEED_DISMISS", targetType: "FEED", targetId: postId });
  refresh();
}

export async function adminDeleteFeedPost(postId: string) {
  const actor = await requirePermission("community:moderate");
  await deleteFeedPost(postId);
  await logAdminAction({ actorId: actor.id, action: "FEED_DELETE", targetType: "FEED", targetId: postId });
  refresh();
}
