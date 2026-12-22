"use server";

import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { requireUser } from "@/lib/dal";
import { db } from "@/lib/db";
import { clean, createReviewInviteFor, deleteReviewInviteFor, oneLine, replyReviewFor, setReviewHiddenFor, type InviteState } from "@/lib/review-save";
import { clientIp, hit } from "@/lib/rate-limit";
import { stateIn } from "@/lib/site-messages";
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

/** Thợ tạo link mời đánh giá cho một khách (tùy chọn gắn album đã giao) */
export async function createReviewInvite(_prev: InviteState, formData: FormData): Promise<InviteState> {
  const state = await createReviewInviteFor(await myProfile(), formData);
  if (state.ok) refresh();
  return stateIn(await getSiteLang(), state);
}

/** Xóa lời mời chưa trả lời (đánh giá khách đã gửi thì chỉ ẩn được, không xóa) */
export async function deleteReviewInvite(id: string) {
  const profile = await myProfile();
  await deleteReviewInviteFor(profile, id);
  refresh();
}

/** Ẩn / hiện một đánh giá trên trang Studio */
export async function setReviewHidden(id: string, hidden: boolean) {
  const profile = await myProfile();
  await setReviewHiddenFor(profile, id, hidden);
  updateTag(studioProfileTag(profile.username));
  refresh();
}

/** Thợ trả lời công khai (để trống = xóa câu trả lời) */
export async function replyReview(id: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const profile = await myProfile();
  const state = await replyReviewFor(profile, id, formData.get("reply"));
  if (state?.ok) {
    updateTag(studioProfileTag(profile.username));
    refresh();
  }
  return stateIn(await getSiteLang(), state);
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
