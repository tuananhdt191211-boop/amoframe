"use server";

import { after } from "next/server";
import { pushBlogComment, pushBlogLike } from "@/lib/push-events";
import { randomBytes } from "node:crypto";
import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { BLOG_KEY_RE, BLOG_LIMITS, BLOG_TAG, BLOG_CATEGORIES, blogPostTag } from "@/lib/blog";
import { getCurrentUser, logAdminAction, requirePermission, requireUser } from "@/lib/dal";
import { hasPermission } from "@/lib/permissions";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { clientIp, hit } from "@/lib/rate-limit";
import { slugify } from "@/lib/slug";
import { deleteFile } from "@/lib/storage";
import { formToObject, invalid, type FormState } from "@/lib/validation";
import { COMMENTER_SELECT, commenterAvatar } from "@/lib/studio-tags";
import { getSiteLang } from "@/lib/site-lang-server";
import { both, stateIn } from "@/lib/site-messages";

/**
 * Blog cộng đồng. Server action là endpoint công khai nên mỗi hàm tự kiểm tra đăng nhập / quyền.
 * Bài mới hoặc vừa sửa luôn về PENDING chờ admin duyệt (admin tự viết thì đăng ngay), để không ai
 * đổi nội dung một bài đã duyệt thành spam.
 */

const [TMIN, TMAX] = BLOG_LIMITS.title;
const [EMIN, EMAX] = BLOG_LIMITS.excerpt;
const [BMIN, BMAX] = BLOG_LIMITS.body;

const postSchema = z.object({
  title: z.string().trim().min(TMIN, `Tiêu đề cần ít nhất ${TMIN} ký tự`).max(TMAX, `Tiêu đề tối đa ${TMAX} ký tự`),
  excerpt: z.string().trim().min(EMIN, `Tóm tắt cần ít nhất ${EMIN} ký tự`).max(EMAX, `Tóm tắt tối đa ${EMAX} ký tự`),
  body: z.string().trim().min(BMIN, `Nội dung cần ít nhất ${BMIN} ký tự`).max(BMAX, `Nội dung tối đa ${BMAX.toLocaleString("vi-VN")} ký tự`),
  category: z.enum(BLOG_CATEGORIES.map((c) => c.value) as [string, ...string[]], "Chọn một chủ đề"),
  coverKey: z.union([z.literal(""), z.string().regex(BLOG_KEY_RE, "Ảnh bìa không hợp lệ")]),
});

function newSlug(title: string) {
  return `${slugify(title) || "bai-viet"}-${randomBytes(3).toString("hex")}`;
}

/** Ảnh bìa chỉ được là ảnh chính người viết đã tải lên */
const ownsKey = (key: string, userId: string) => key.startsWith(`blog/${userId.toLowerCase()}/`);

export async function saveBlogPost(prev: FormState, formData: FormData): Promise<FormState> {
  return stateIn(await getSiteLang(), await saveBlogPostIn(prev, formData));
}

async function saveBlogPostIn(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const raw = formToObject(formData);
  const parsed = postSchema.safeParse(raw);
  if (!parsed.success) return invalid(z.flattenError(parsed.error).fieldErrors, raw);
  const d = parsed.data;
  if (d.coverKey && !ownsKey(d.coverKey, user.id)) return invalid({ coverKey: ["Ảnh bìa không hợp lệ"] }, raw);

  const isAdmin = user.role === "ADMIN";
  const status = isAdmin ? "PUBLISHED" : "PENDING";
  const data = { title: d.title, excerpt: d.excerpt, body: d.body, category: d.category, coverKey: d.coverKey || null };
  const id = raw.id?.trim();
  // Đã chèn nội dung từ Trợ lý AI (giữ cờ khi sửa lại; admin thấy khi duyệt)
  const ai = raw.aiAssisted === "1";

  if (id) {
    const post = await db.blogPost.findUnique({ where: { id }, select: { id: true, slug: true, authorId: true, publishedAt: true, coverKey: true } });
    if (!post || (post.authorId !== user.id && !isAdmin)) return { message: "Không tìm thấy bài viết." };
    await db.blogPost.update({
      where: { id },
      // Nội dung đổi: kết quả AI kiểm tra cũ không còn đúng
      data: { ...data, status, rejectReason: null, aiReview: Prisma.DbNull, ...(ai && { aiAssisted: true }), ...(status === "PUBLISHED" && !post.publishedAt && { publishedAt: new Date() }) },
    });
    if (post.coverKey && post.coverKey !== data.coverKey) await removeImage(post.coverKey);
    updateTag(BLOG_TAG);
    updateTag(blogPostTag(post.slug));
  } else {
    // Chống spam: tối đa N bài mỗi 24 giờ
    const recent = await db.blogPost.count({ where: { authorId: user.id, createdAt: { gte: new Date(Date.now() - 86_400_000) } } });
    if (!isAdmin && recent >= BLOG_LIMITS.postsPerDay) {
      return { ...invalid({}, raw), message: both(
          `Mỗi ngày bạn gửi được tối đa ${BLOG_LIMITS.postsPerDay} bài. Hẹn bạn ngày mai nhé!`,
          `You can send at most ${BLOG_LIMITS.postsPerDay} posts a day. See you tomorrow!`,
        ),
      };
    }
    await db.blogPost.create({
      data: { ...data, slug: newSlug(d.title), authorId: user.id, status, aiAssisted: ai, ...(status === "PUBLISHED" && { publishedAt: new Date() }) },
    });
    if (status === "PUBLISHED") updateTag(BLOG_TAG);
  }
  redirect(`/dashboard/blog?da-gui=${isAdmin ? "dang" : "cho-duyet"}`);
}

async function removeImage(key: string) {
  await Promise.all([deleteFile(key), deleteFile(key.replace(/-lg\.webp$/, "-sm.webp"))]).catch(() => {});
}

/** Tác giả hoặc admin xóa bài (kèm ảnh bìa, bình luận, lượt thích) */
export async function deleteBlogPost(postId: string) {
  const user = await requireUser();
  const post = await db.blogPost.findUnique({ where: { id: postId }, select: { id: true, slug: true, authorId: true, coverKey: true } });
  if (!post || (post.authorId !== user.id && user.role !== "ADMIN")) return;
  await db.blogPost.delete({ where: { id: post.id } });
  if (post.coverKey) await removeImage(post.coverKey);
  updateTag(BLOG_TAG);
  updateTag(blogPostTag(post.slug));
  refresh();
}

/* ============================ Thích & bình luận ============================ */

async function publishedPost(postId: string) {
  return db.blogPost.findFirst({ where: { id: postId, status: "PUBLISHED", author: { blockedAt: null } }, select: { id: true, slug: true, authorId: true } });
}

export async function toggleBlogLike(postId: string): Promise<{ liked: boolean; count: number } | { needLogin: true } | null> {
  const user = await getCurrentUser();
  if (!user) return { needLogin: true };
  if (!hit(`blog-like:${user.id}`, 60, 10 * 60_000)) return null;
  const post = await publishedPost(postId);
  if (!post) return null;
  const key = { postId_userId: { postId, userId: user.id } };
  const existing = await db.blogLike.findUnique({ where: key, select: { postId: true } });
  const [, updated] = await db.$transaction(
    existing
      ? [db.blogLike.delete({ where: key }), db.blogPost.update({ where: { id: postId }, data: { likeCount: { decrement: 1 } }, select: { likeCount: true } })]
      : [db.blogLike.create({ data: { postId, userId: user.id } }), db.blogPost.update({ where: { id: postId }, data: { likeCount: { increment: 1 } }, select: { likeCount: true } })],
  );
  updateTag(blogPostTag(post.slug));
  updateTag(BLOG_TAG);
  if (!existing) after(() => pushBlogLike(postId, user.id));
  return { liked: !existing, count: Math.max(0, updated.likeCount) };
}

export type BlogCommentView = {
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

export type BlogCommentResult = { ok: true; comment: BlogCommentView } | { ok: false; error: string; needLogin?: boolean };

export async function addBlogComment(postId: string, body: string, replyToId?: string): Promise<BlogCommentResult> {
  return stateIn(await getSiteLang(), await addBlogCommentIn(postId, body, replyToId));
}

async function addBlogCommentIn(postId: string, body: string, replyToId?: string): Promise<BlogCommentResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Đăng nhập để bình luận", needLogin: true };
  const text = body.trim().replace(/\n{3,}/g, "\n\n");
  if (!text) return { ok: false, error: "Nhập nội dung bình luận" };
  if (text.length > BLOG_LIMITS.comment) return { ok: false, error: `Bình luận tối đa ${BLOG_LIMITS.comment} ký tự` };
  if (!hit(`blog-comment:u:${user.id}`, 8, 10 * 60_000) || !hit(`blog-comment:ip:${await clientIp()}`, 20, 10 * 60_000)) {
    return { ok: false, error: "Bạn bình luận nhanh quá, thử lại sau vài phút nhé" };
  }
  const post = await publishedPost(postId);
  if (!post) return { ok: false, error: "Không tìm thấy bài viết" };

  // Trả lời một tầng: trả lời một câu trả lời thì gắn vào bình luận gốc
  let parentId: string | null = null;
  if (replyToId) {
    const target = await db.blogComment.findFirst({
      where: { id: replyToId, postId, hiddenAt: null },
      select: { id: true, parentId: true, parent: { select: { hiddenAt: true } } },
    });
    if (!target || target.parent?.hiddenAt) return { ok: false, error: "Bình luận này không còn để trả lời" };
    parentId = target.parentId ?? target.id;
  }

  const [c, profile] = await db.$transaction([
    db.blogComment.create({ data: { postId, userId: user.id, body: text, parentId }, select: { id: true, parentId: true, body: true, createdAt: true } }),
    db.creatorProfile.findUnique({ where: { userId: user.id }, select: COMMENTER_SELECT.creatorProfile.select }),
    db.blogPost.update({ where: { id: postId }, data: { commentCount: { increment: 1 } } }),
  ]);
  updateTag(blogPostTag(post.slug));
  updateTag(BLOG_TAG);
  after(() => pushBlogComment(c.id));
  return {
    ok: true,
    comment: { id: c.id, parentId: c.parentId, body: c.body, createdAt: c.createdAt.toISOString(), hidden: false, author: user.name || ((await getSiteLang()) === "en" ? "Member" : "Thành viên"), avatar: commenterAvatar({ avatarKey: user.avatarKey, creatorProfile: profile }), mine: true },
  };
}

/** Tác giả bài hoặc admin ẩn / hiện lại bình luận; người viết bình luận tự xóa được bình luận của mình */
export async function moderateBlogComment(commentId: string, action: "hide" | "show" | "delete"): Promise<{ ok: boolean }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false };
  const c = await db.blogComment.findUnique({
    where: { id: commentId },
    select: { id: true, userId: true, hiddenAt: true, post: { select: { id: true, slug: true, authorId: true } }, _count: { select: { replies: true } } },
  });
  if (!c) return { ok: false };
  const moderator = hasPermission(user, "blog:moderate") || c.post.authorId === user.id;
  if (action === "delete") {
    if (c.userId !== user.id && !moderator) return { ok: false };
    await db.$transaction([
      db.blogComment.delete({ where: { id: c.id } }),
      db.blogPost.update({ where: { id: c.post.id }, data: { commentCount: { decrement: c.hiddenAt ? 0 : 1 + c._count.replies } } }),
    ]);
  } else {
    if (!moderator) return { ok: false };
    const hide = action === "hide";
    if (!!c.hiddenAt === hide) return { ok: true };
    await db.$transaction([
      db.blogComment.update({ where: { id: c.id }, data: { hiddenAt: hide ? new Date() : null } }),
      db.blogPost.update({ where: { id: c.post.id }, data: { commentCount: hide ? { decrement: 1 } : { increment: 1 } } }),
    ]);
  }
  updateTag(blogPostTag(c.post.slug));
  updateTag(BLOG_TAG);
  return { ok: true };
}

/* ============================ Admin duyệt bài ============================ */

export async function moderateBlogPost(postId: string, decision: "approve" | "reject" | "unpublish", reason?: string) {
  const actor = await requirePermission("blog:moderate");
  const post = await db.blogPost.findUnique({ where: { id: postId }, select: { id: true, slug: true, publishedAt: true } });
  if (!post) return;
  const note = reason?.trim().slice(0, 300) || null;
  await db.blogPost.update({
    where: { id: post.id },
    data:
      decision === "approve"
        ? { status: "PUBLISHED", rejectReason: null, ...(!post.publishedAt && { publishedAt: new Date() }) }
        : { status: "REJECTED", rejectReason: note ?? (decision === "reject" ? "Bài chưa phù hợp với cộng đồng." : "Bài đã được gỡ khỏi blog.") },
  });
  await logAdminAction({ actorId: actor.id, action: `BLOG_${decision.toUpperCase()}`, targetType: "BLOG", targetId: post.id, note });
  updateTag(BLOG_TAG);
  updateTag(blogPostTag(post.slug));
  refresh();
}
