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
import { both, msgIn, stateIn } from "@/lib/site-messages";
import { finishFeedVideo, ownedFeedVideo, removeFeedVideo, startFeedVideo } from "@/lib/feed-video";
import { VideoUploadError } from "@/lib/video-server";

/**
 * Cộng đồng (/community). Server action là endpoint công khai nên mỗi hàm tự kiểm tra đăng nhập / quyền.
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
  // Ít nhất 1 ảnh hoặc 1 video: kiểm tra sau khi đọc trường video
  images: ids.pipe(z.array(z.string()).max(L.workImages, `Tối đa ${L.workImages} ảnh mỗi bài`)),
  video: z.string().trim().default(""),
});

const discussionSchema = z.object({
  kind: z.literal("DISCUSSION"),
  title: z.string().trim().min(L.title[0], `Tiêu đề cần ít nhất ${L.title[0]} ký tự`).max(L.title[1], `Tiêu đề tối đa ${L.title[1]} ký tự`),
  body: z.string().trim().min(L.body[0], `Nội dung cần ít nhất ${L.body[0]} ký tự`).max(L.body[1], `Nội dung tối đa ${L.body[1].toLocaleString("vi-VN")} ký tự`),
  topic: z.enum(COMMUNITY_TOPICS.map((t) => t.value) as [string, ...string[]], "Chọn một chủ đề"),
  images: ids.pipe(z.array(z.string()).max(L.discussionImages, `Tối đa ${L.discussionImages} ảnh mỗi bài bàn luận`)),
  video: z.string().trim().default(""),
});

const NEED_MEDIA = "Thêm ít nhất 1 ảnh hoặc 1 video tác phẩm";
const BAD_VIDEO = "Video không còn hợp lệ, hãy bỏ và tải lại video đó";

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
  // Video: chỉ video chính người đăng vừa tải xong và chưa thuộc bài nào
  const video = d.video ? await db.feedVideo.findFirst({ where: { id: d.video, ownerId: user.id, postId: null, ready: true }, select: { id: true } }) : null;
  if (d.video && !video) return invalid({ video: [BAD_VIDEO] }, raw);
  if (d.kind === "WORK" && !d.images.length && !video) return invalid({ images: [NEED_MEDIA] }, raw);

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
    if (video) await tx.feedVideo.update({ where: { id: video.id }, data: { postId: p.id } });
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
    select: {
      id: true,
      kind: true,
      authorId: true,
      images: { select: { id: true, key: true } },
      video: { select: { id: true, storageKey: true, posterKey: true, sizeBytes: true, profileId: true } },
    },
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
  // Video: giữ video cũ, thay bằng video mới vừa tải xong, hoặc bỏ (trường trống)
  const keepVideo = !!post.video && d.video === post.video.id;
  const newVideo =
    d.video && !keepVideo ? await db.feedVideo.findFirst({ where: { id: d.video, ownerId: user.id, postId: null, ready: true }, select: { id: true } }) : null;
  if (d.video && !keepVideo && !newVideo) return invalid({ video: [BAD_VIDEO] }, raw);
  if (d.kind === "WORK" && !d.images.length && !keepVideo && !newVideo) return invalid({ images: [NEED_MEDIA] }, raw);
  const dropVideo = post.video && !keepVideo ? post.video : null;

  await db.$transaction(async (tx) => {
    await tx.feedPost.update({
      where: { id: post.id },
      data: { title: d.title || null, body: d.body, topic: d.kind === "DISCUSSION" ? d.topic : null, editedAt: new Date() },
    });
    if (removed.length) await tx.feedImage.deleteMany({ where: { id: { in: removed.map((i) => i.id) }, postId: post.id } });
    await Promise.all(d.images.map((id, i) => tx.feedImage.update({ where: { id }, data: { postId: post.id, sortOrder: i } })));
    if (dropVideo) await tx.feedVideo.update({ where: { id: dropVideo.id }, data: { postId: null } });
    if (newVideo) await tx.feedVideo.update({ where: { id: newVideo.id }, data: { postId: post.id } });
  });
  await removeImages(removed.map((i) => i.key));
  if (dropVideo) await removeFeedVideo(dropVideo);

  updateTag(FEED_TAG);
  updateTag(feedPostTag(post.id));
  return { ok: true, message: post.id };
}

async function removeImages(keys: string[]) {
  await Promise.all(keys.flatMap((k) => [deleteFile(k), deleteFile(k.replace(/-lg\.webp$/, "-sm.webp"))])).catch(() => {});
}

/** Tác giả hoặc người kiểm duyệt (community:moderate) xóa bài (kèm ảnh, video, bình luận, lượt thích, báo cáo) */
export async function deleteFeedPost(postId: string): Promise<{ ok: boolean }> {
  const user = await requireUser();
  const post = await db.feedPost.findUnique({
    where: { id: postId },
    select: {
      id: true,
      authorId: true,
      images: { select: { key: true } },
      video: { select: { id: true, storageKey: true, posterKey: true, sizeBytes: true, profileId: true } },
    },
  });
  if (!post || (post.authorId !== user.id && !hasPermission(user, "community:moderate"))) return { ok: false };
  await db.feedPost.delete({ where: { id: post.id } });
  await removeImages(post.images.map((i) => i.key));
  // Video: xóa file và trả lại dung lượng Studio của người đăng
  if (post.video) await removeFeedVideo(post.video);
  updateTag(FEED_TAG);
  updateTag(feedPostTag(post.id));
  return { ok: true };
}

/* ============================ Video trong bài ============================ */

/** Bước 1: giữ chỗ dung lượng Studio, trả link đẩy file (src/lib/feed-video.ts) */
export async function startFeedVideoUpload(input: { fileName: string; size: number; type: string; durationSec?: number | null; width?: number | null; height?: number | null }) {
  try {
    if (!hit(`feed-video:${(await requireUser()).id}`, 10, 60 * 60_000)) throw new VideoUploadError("Bạn thao tác hơi nhanh, đợi một phút rồi thử lại nhé");
    return { ok: true as const, ...(await startFeedVideo(input)) };
  } catch (e) {
    return { ok: false as const, error: msgIn(await getSiteLang(), feedVideoError(e)) };
  }
}

/** Bước 3: đo file thật trên kho; video sẵn sàng để gắn vào bài */
export async function finishFeedVideoUpload(videoId: string) {
  try {
    await finishFeedVideo(videoId);
    return { ok: true as const };
  } catch (e) {
    return { ok: false as const, error: msgIn(await getSiteLang(), feedVideoError(e)) };
  }
}

/** Bỏ video vừa tải (chưa gắn bài) hoặc lượt tải hỏng: xóa file, trả lại dung lượng */
export async function discardFeedVideo(videoId: string) {
  const v = await ownedFeedVideo(videoId).catch(() => null);
  if (!v || v.postId) return;
  await removeFeedVideo(v);
}

function feedVideoError(e: unknown) {
  if (e instanceof VideoUploadError) return e.message;
  console.error("feed video upload:", e);
  return "Chưa tải được video, thử lại sau";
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
