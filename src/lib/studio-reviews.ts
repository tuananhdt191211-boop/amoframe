import "server-only";
import { db } from "./db";
import { notify } from "./push";

/**
 * Đánh giá từ khách cho Studio. Thợ tạo link mời riêng cho từng khách (mỗi link một đánh giá, không cần đăng nhập),
 * nên không ai tự đánh giá ảo được. Khách sửa được đánh giá của mình trong REVIEW_EDIT_DAYS ngày sau khi gửi.
 * Thợ không sửa / xóa được đánh giá đã gửi, chỉ ẩn hoặc trả lời; điểm trung bình chỉ tính đánh giá đang hiện.
 */

export { REVIEW_EDIT_DAYS, REVIEW_LIMITS, REVIEW_TOKEN_RE, canEditReview, reviewPath, summarize } from "./studio-review-rules";

/** Điều kiện "đánh giá đang hiện công khai" */
export const visibleReviewWhere = { submittedAt: { not: null }, hiddenAt: null, rating: { not: null } } as const;

/** Khách gửi (lần đầu) đánh giá: báo thợ */
export async function pushNewReview(reviewId: string) {
  try {
    const r = await db.studioReview.findUnique({
      where: { id: reviewId },
      select: { id: true, clientName: true, rating: true, body: true, profile: { select: { userId: true } } },
    });
    if (!r?.rating) return;
    const text = (r.body ?? "").replace(/\s+/g, " ").trim();
    await notify(
      [r.profile.userId],
      "review",
      {
        title: `⭐ ${r.clientName} đánh giá ${r.rating}/5`,
        body: text ? (text.length > 90 ? `${text.slice(0, 89)}…` : text) : "Khách vừa gửi đánh giá cho Studio của bạn",
        url: `/dashboard/studio/reviews#r-${r.id}`,
        tag: `review-${r.id}`,
      },
      { once: `review:${r.id}` },
    );
  } catch (e) {
    console.warn("[push] đánh giá lỗi", (e as Error).message);
  }
}
