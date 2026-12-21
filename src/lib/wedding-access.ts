import type { Plan } from "@/generated/prisma/enums";
import { PLANS } from "./plans";

const DAY = 86_400_000;

/**
 * Ngày bắt đầu áp dụng dùng thử (chủ site chọn, 21/12/2026): thiệp miễn phí tạo trước
 * ngày này được tính dùng thử từ hôm đó, để thiệp đã gửi khách không bị khóa đột ngột.
 */
export const TRIAL_FROM = new Date("2026-12-21T00:00:00+07:00");

type AccessInput = { plan: Plan; createdAt: Date; eventDate: Date };

/**
 * Thời điểm link thiệp thôi hiện với khách, hoặc null nếu không giới hạn.
 * - Gói dùng thử (trialDays): tính từ lúc tạo thiệp (hoặc TRIAL_FROM với thiệp cũ).
 * - Gói trả phí có keepDaysAfterWedding: tính từ ngày cưới.
 * Nâng gói thì hạn mới được tính lại ngay vì hàm này chỉ đọc plan hiện tại.
 */
export function onlineUntil({ plan, createdAt, eventDate }: AccessInput): Date | null {
  const p = PLANS[plan];
  if (p.trialDays != null) {
    const start = Math.max(createdAt.getTime(), TRIAL_FROM.getTime());
    return new Date(start + p.trialDays * DAY);
  }
  if (p.keepDaysAfterWedding != null) return new Date(eventDate.getTime() + p.keepDaysAfterWedding * DAY);
  return null;
}

/** Thiệp đã hết hạn hiển thị (khách mở link chỉ thấy trang báo tạm khóa). Gọi sau io()/connection(). */
export function isExpired(w: AccessInput, now = Date.now()) {
  const until = onlineUntil(w);
  return until != null && until.getTime() <= now;
}

/** Số ngày còn lại (làm tròn lên), 0 khi đã hết hạn, null khi không giới hạn */
export function daysLeft(w: AccessInput, now = Date.now()) {
  const until = onlineUntil(w);
  if (!until) return null;
  return Math.max(0, Math.ceil((until.getTime() - now) / DAY));
}
