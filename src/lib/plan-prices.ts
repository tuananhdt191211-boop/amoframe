import "server-only";
import { cacheTag } from "next/cache";
import { parseLetterPrice } from "./letter-price";
import { type PlanPrices, parsePlanPrices } from "./plans";
import { getSettings } from "./settings";
import { type StudioPlanPrices, parseStudioPrices } from "./studio-plans";

/*
 * Giá gói thiệp và gói dung lượng Studio đang bán. Admin sửa ở /admin/pricing, lưu ở bảng Setting
 * (PRICE_PREMIUM, PRICE_VIP, STUDIO_PRICE_PRO, STUDIO_PRICE_MAX, PRICE_LETTER).
 */

export const PLAN_PRICES_TAG = "plan-prices";

/** Đọc thẳng DB: dùng khi tạo đơn, ghi doanh thu, để số tiền luôn theo giá mới nhất */
export async function currentPlanPrices(): Promise<PlanPrices> {
  const s = await getSettings();
  return parsePlanPrices({ PREMIUM: s.PRICE_PREMIUM, VIP: s.PRICE_VIP });
}

/** Bản có cache cho phần hiển thị (trang chủ, mẫu thiệp… vẫn là trang tĩnh). Đổi giá thì updateTag(PLAN_PRICES_TAG). */
export async function getPlanPrices(): Promise<PlanPrices> {
  "use cache";
  cacheTag(PLAN_PRICES_TAG);
  return currentPlanPrices();
}

/** Giá gói Studio mỗi tháng, đọc thẳng DB */
export async function currentStudioPrices(): Promise<StudioPlanPrices> {
  const s = await getSettings();
  return parseStudioPrices({ PRO: s.STUDIO_PRICE_PRO, MAX: s.STUDIO_PRICE_MAX });
}

/** Giá gói Studio có cache, cho trang tĩnh */
export async function getStudioPrices(): Promise<StudioPlanPrices> {
  "use cache";
  cacheTag(PLAN_PRICES_TAG);
  return currentStudioPrices();
}

/** Giá một lá thư tay, đọc thẳng DB */
export async function currentLetterPrice() {
  return parseLetterPrice((await getSettings()).PRICE_LETTER);
}

/** Giá một lá thư tay có cache, cho trang tĩnh */
export async function getLetterPrice() {
  "use cache";
  cacheTag(PLAN_PRICES_TAG);
  return currentLetterPrice();
}
