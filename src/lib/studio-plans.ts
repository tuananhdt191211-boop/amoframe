import type { StudioPlan } from "@/generated/prisma/enums";
import { PRICE_LIMITS, formatVnd, isPrice } from "./plans";

/*
 * Gói dung lượng của Creator Studio (thuê theo tháng / năm). Lựa chọn của chủ trang, 12/2026: chỉ tính tiền theo
 * dung lượng, mức miễn phí giữ 20GB và mọi công cụ Studio (hợp đồng, lịch, thu chi, tên miền…) miễn phí cho mọi người.
 * Hết hạn thì về mức miễn phí: không tải thêm được khi đang vượt, ảnh cũ và album của khách vẫn giữ nguyên.
 */

export const STUDIO_PLANS: Record<StudioPlan, { label: string; gb: number; rank: number }> = {
  PRO: { label: "Studio Pro", gb: 100, rank: 1 },
  MAX: { label: "Studio Max", gb: 300, rank: 2 },
};
export const STUDIO_PLAN_KEYS = ["PRO", "MAX"] as const satisfies readonly StudioPlan[];

/** Kỳ thanh toán: số tháng được dùng → số tháng phải trả (trả năm tính 10 tháng) */
export const STUDIO_TERMS = [
  { months: 1, pay: 1 },
  { months: 12, pay: 10 },
] as const;

export const isStudioPlan = (v: unknown): v is StudioPlan => STUDIO_PLAN_KEYS.some((k) => k === v);
export const isStudioTerm = (v: unknown): v is 1 | 12 => STUDIO_TERMS.some((t) => t.months === v);

/** Giá VND mỗi tháng. Admin sửa ở /admin/pricing; server đọc qua src/lib/plan-prices.ts */
export type StudioPlanPrices = Record<StudioPlan, number>;
export const DEFAULT_STUDIO_PRICES: StudioPlanPrices = { PRO: 99_000, MAX: 249_000 };

/** Số tiền của một đơn */
export function studioPlanAmount(prices: StudioPlanPrices, plan: StudioPlan, months: 1 | 12) {
  return prices[plan] * STUDIO_TERMS.find((t) => t.months === months)!.pay;
}

/** Lỗi của bộ giá admin nhập; Max phải cao hơn Pro */
export function studioPriceErrors(p: StudioPlanPrices): Partial<Record<StudioPlan, string>> {
  const range = `Giá từ ${formatVnd(PRICE_LIMITS.MIN)} đến ${formatVnd(PRICE_LIMITS.MAX)}, chẵn nghìn`;
  const errors: Partial<Record<StudioPlan, string>> = {};
  if (!isPrice(p.PRO)) errors.PRO = range;
  if (!isPrice(p.MAX)) errors.MAX = range;
  else if (!errors.PRO && p.MAX <= p.PRO) errors.MAX = "Giá Studio Max phải cao hơn Studio Pro";
  return errors;
}

export function parseStudioPrices(raw: { PRO: string; MAX: string }): StudioPlanPrices {
  const p = { PRO: Number(raw.PRO || DEFAULT_STUDIO_PRICES.PRO), MAX: Number(raw.MAX || DEFAULT_STUDIO_PRICES.MAX) };
  return Object.keys(studioPriceErrors(p)).length ? DEFAULT_STUDIO_PRICES : p;
}

type PlanState = { studioPlan: StudioPlan | null; studioPlanUntil: Date | null };

/** Gói đang còn hạn, null khi dùng mức miễn phí hoặc đã hết hạn */
export function activeStudioPlan(p: PlanState, now = Date.now()): StudioPlan | null {
  return p.studioPlan && p.studioPlanUntil && p.studioPlanUntil.getTime() > now ? p.studioPlan : null;
}

const VN = 7 * 3600_000;

/** Cộng tháng theo lịch Việt Nam; ngày 31 sang tháng thiếu ngày thì lấy ngày cuối tháng */
export function addMonths(d: Date, months: number) {
  const v = new Date(d.getTime() + VN);
  const day = v.getUTCDate();
  v.setUTCDate(1);
  v.setUTCMonth(v.getUTCMonth() + months);
  v.setUTCDate(Math.min(day, new Date(Date.UTC(v.getUTCFullYear(), v.getUTCMonth() + 1, 0)).getUTCDate()));
  return new Date(v.getTime() - VN);
}

/**
 * Gói và hạn mới sau khi một đơn được trả đủ. Người mua không bao giờ mất phần đã trả:
 * - gia hạn cùng gói: cộng tiếp vào hạn đang có;
 * - lên gói cao hơn: thời gian còn lại của gói cũ quy đổi theo tỉ lệ giá rồi cộng vào gói mới;
 * - đơn gói thấp trả muộn khi đang ở gói cao: giữ gói cao, thời gian mua được quy đổi tương tự.
 */
export function applyStudioPlan(cur: PlanState, order: { plan: StudioPlan; months: number }, prices: StudioPlanPrices, now = new Date()) {
  const active = activeStudioPlan(cur, now.getTime());
  if (!active) return { studioPlan: order.plan, studioPlanUntil: addMonths(now, order.months) };
  const until = cur.studioPlanUntil!;
  if (active === order.plan) return { studioPlan: active, studioPlanUntil: addMonths(until, order.months) };
  const rate = prices[active] / prices[order.plan];
  if (STUDIO_PLANS[order.plan].rank > STUDIO_PLANS[active].rank) {
    const credit = (until.getTime() - now.getTime()) * rate;
    return { studioPlan: order.plan, studioPlanUntil: addMonths(new Date(now.getTime() + credit), order.months) };
  }
  const bought = addMonths(now, order.months).getTime() - now.getTime();
  return { studioPlan: active, studioPlanUntil: new Date(until.getTime() + bought / rate) };
}
