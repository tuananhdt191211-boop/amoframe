"use server";

import { randomBytes } from "node:crypto";
import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { requireUser } from "@/lib/dal";
import { db } from "@/lib/db";
import { clientIp, hit } from "@/lib/rate-limit";
import { both, stateIn } from "@/lib/site-messages";
import { getSiteLang } from "@/lib/site-lang-server";
import { REVIEW_LIMITS, REVIEW_TOKEN_RE, canEditReview, pushNewReview } from "@/lib/studio-reviews";
import { isCreatorRole, studioProfileTag } from "@/lib/studio-tags";
import { formToObject, type FormState } from "@/lib/validation";

/**
 * Đánh giá từ khách (src/lib/studio-reviews.ts). Server action là endpoint công khai nên mỗi hàm tự kiểm tra quyền:
 * thợ chỉ đụng tới đánh giá của Studio mình; khách chỉ gửi được qua khóa trong link mời.
 */

async function myProfile() {
  const user = await requireUser();
  const profile = await db.creatorProfile.findUnique({ where: { userId: user.id }, select: { id: true, role: true, username: true } });
  if (!profile || !isCreatorRole(profile.role)) redirect("/dashboard/studio");
  return profile;
}

const clean = (v: unknown, max: number) => String(v ?? "").replace(/\r\n/g, "\n").trim().slice(0, max);
const oneLine = (v: unknown, max: number) => clean(v, max).replace(/\s+/g, " ");

export type InviteState = { ok?: boolean; error?: string; token?: string } | null;

/** Thợ tạo link mời đánh giá cho một khách (tùy chọn gắn album đã giao) */
export async function createReviewInvite(_prev: InviteState, formData: FormData): Promise<InviteState> {
  return stateIn(await getSiteLang(), await createReviewInviteIn(formData));
}

async function createReviewInviteIn(formData: FormData): Promise<InviteState> {
  const profile = await myProfile();
  const clientName = oneLine(formData.get("clientName"), REVIEW_LIMITS.nameMax);
  if (clientName.length < 2) return { error: "Nhập tên khách (vd Anh Tuấn & Chị Mai)" };
  const albumId = String(formData.get("albumId") ?? "").trim() || null;
  if (albumId && !(await db.studioAlbum.count({ where: { id: albumId, profileId: profile.id } }))) return { error: "Không tìm thấy album" };
  const clientId = String(formData.get("clientId") ?? "").trim() || null;
  if (clientId && !(await db.studioClient.count({ where: { id: clientId, profileId: profile.id } }))) return { error: "Không tìm thấy khách" };
  const open = await db.studioReview.count({ where: { profileId: profile.id, submittedAt: null } });
  if (open >= REVIEW_LIMITS.openInvitesMax) {
    return { error: both(`Đã có ${open} lời mời chưa trả lời, xóa bớt lời mời cũ trước`, `${open} invites are still unanswered, delete some old ones first`) };
  }
  const token = randomBytes(18).toString("base64url");
  await db.studioReview.create({ data: { profileId: profile.id, token, clientName, albumId, clientId } });
  refresh();
  return { ok: true, token };
}

/** Xóa lời mời chưa trả lời (đánh giá khách đã gửi thì chỉ ẩn được, không xóa) */
export async function deleteReviewInvite(id: string) {
  const profile = await myProfile();
  await db.studioReview.deleteMany({ where: { id, profileId: profile.id, submittedAt: null } });
  refresh();
}

/** Ẩn / hiện một đánh giá trên trang Studio */
export async function setReviewHidden(id: string, hidden: boolean) {
  const profile = await myProfile();
  await db.studioReview.updateMany({ where: { id, profileId: profile.id, submittedAt: { not: null } }, data: { hiddenAt: hidden ? new Date() : null } });
  updateTag(studioProfileTag(profile.username));
  refresh();
}

/** Thợ trả lời công khai (để trống = xóa câu trả lời) */
export async function replyReview(id: string, _prev: FormState, formData: FormData): Promise<FormState> {
  return stateIn(await getSiteLang(), await replyReviewIn(id, formData));
}

async function replyReviewIn(id: string, formData: FormData): Promise<FormState> {
  const profile = await myProfile();
  const reply = clean(formData.get("reply"), REVIEW_LIMITS.replyMax);
  const r = await db.studioReview.updateMany({
    where: { id, profileId: profile.id, submittedAt: { not: null } },
    data: { reply: reply || null, repliedAt: reply ? new Date() : null },
  });
  if (!r.count) return { message: "Không tìm thấy đánh giá" };
  updateTag(studioProfileTag(profile.username));
  refresh();
  return { ok: true, message: reply ? "Đã lưu câu trả lời" : "Đã xóa câu trả lời" };
}

/** Khách gửi / sửa đánh giá qua link mời */
export async function submitReview(token: string, _prev: FormState, formData: FormData): Promise<FormState> {
  return stateIn(await getSiteLang(), await submitReviewIn(token, formData));
}

async function submitReviewIn(token: string, formData: FormData): Promise<FormState> {
  const raw = formToObject(formData);
  if (!REVIEW_TOKEN_RE.test(token)) return { message: "Link đánh giá không hợp lệ" };
  const ip = await clientIp();
  if (!hit(`review:${ip}`, 12, 60 * 60_000)) return { message: "Bạn thao tác quá nhiều, vui lòng thử lại sau." };

  const rating = Number(raw.rating);
  const clientName = oneLine(raw.clientName, REVIEW_LIMITS.nameMax);
  const body = clean(raw.body, REVIEW_LIMITS.bodyMax);
  const errors: Record<string, string[]> = {};
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) errors.rating = ["Chọn số sao"];
  if (clientName.length < 2) errors.clientName = ["Nhập tên của bạn"];
  if (body.length > 0 && body.length < 10) errors.body = ["Viết thêm vài chữ (ít nhất 10 ký tự) hoặc để trống"];
  if (Object.keys(errors).length) return { errors, values: { clientName, body, rating: raw.rating ?? "" }, message: "Vui lòng kiểm tra lại các ô báo lỗi." };

  const review = await db.studioReview.findUnique({
    where: { token },
    select: { id: true, submittedAt: true, profile: { select: { username: true, user: { select: { blockedAt: true } } } } },
  });
  if (!review || review.profile.user.blockedAt) return { message: "Link đánh giá không còn dùng được" };
  if (!canEditReview(review.submittedAt)) return { message: "Đã quá hạn sửa đánh giá này" };

  const first = !review.submittedAt;
  // Lần đầu: chỉ ghi khi chưa ai gửi (hai lần bấm cùng lúc không báo thợ hai lần)
  const r = await db.studioReview.updateMany({
    where: { id: review.id, submittedAt: first ? null : review.submittedAt },
    data: { rating, clientName, body: body || null, ...(first && { submittedAt: new Date() }) },
  });
  if (!r.count) return { message: "Đánh giá vừa được gửi, tải lại trang để xem." };
  updateTag(studioProfileTag(review.profile.username));
  if (first) after(() => pushNewReview(review.id));
  refresh();
  return { ok: true, message: first ? "Cảm ơn bạn đã đánh giá!" : "Đã cập nhật đánh giá" };
}
