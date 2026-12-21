/** Luật đánh giá từ khách dùng chung cho server và form phía trình duyệt (không import gì từ server) */

export const REVIEW_LIMITS = {
  nameMax: 80,
  bodyMax: 2000,
  replyMax: 1000,
  /** Lời mời chưa trả lời tối đa mỗi Studio (chống tạo link hàng loạt) */
  openInvitesMax: 200,
} as const;

/** Khách sửa được đánh giá trong bao nhiêu ngày sau lần gửi đầu */
export const REVIEW_EDIT_DAYS = 30;

export const REVIEW_TOKEN_RE = /^[A-Za-z0-9_-]{20,40}$/;

export const reviewPath = (token: string) => `/review/${token}`;

export function canEditReview(submittedAt: Date | null, now = new Date()) {
  if (!submittedAt) return true;
  return now.getTime() - submittedAt.getTime() < REVIEW_EDIT_DAYS * 86_400_000;
}

/** Điểm trung bình (1 chữ số thập phân) và số đánh giá đang hiện của một Studio */
export function summarize(ratings: number[]) {
  const n = ratings.length;
  if (!n) return { count: 0, average: 0 };
  const avg = ratings.reduce((s, r) => s + r, 0) / n;
  return { count: n, average: Math.round(avg * 10) / 10 };
}
