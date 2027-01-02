import type { Plan, Role } from "@/generated/prisma/enums";
import { both } from "./site-messages";

export type PlanLimits = {
  label: string;
  /** Thứ hạng: chỉ nâng được lên gói có hạng cao hơn */
  rank: number;
  premiumTemplates: boolean;
  maxPhotos: number;
  /** Số bài tối đa trong danh sách phát (Trạm phát nhạc); cũng là số bài được tự tải lên */
  maxTracks: number;
  slideshow: boolean;
  /** Nhạc ngày cưới: gợi ý bài hát cho từng phần của đám cưới, từ đón khách đến tiễn khách */
  musicIdeas: boolean;
  /** Màn mở thiệp bằng video của chính cặp đôi (thay cho màn mở đầu của mẫu) */
  videoOpening: boolean;
  /** Tự thiết kế trên mẫu (Wedding.design: màu, phông chữ, màn mở, hiệu ứng, hoa, ẩn mục); gói khác chỉ xem thử */
  customDesign: boolean;
  /** Hộp quà mừng: hiện mã QR chuyển khoản mừng cưới trên thiệp */
  giftBox: boolean;
  /** Hiện dòng "Tạo bởi ..." ở cuối thiệp */
  branding: boolean;
  /** Hỗ trợ chỉnh thiệp 1-1 và được ưu tiên trả lời (dịch vụ do người, không phải tính năng trong code) */
  concierge: boolean;
  /** Gói dùng thử: link thiệp mở cho khách trong ngần này ngày kể từ lúc tạo, sau đó khóa tới khi trả tiền (null: không giới hạn) */
  trialDays: number | null;
  /** Thiệp còn hiện với khách đến ngần này ngày sau ngày cưới (null: vĩnh viễn). Xem src/lib/wedding-access.ts */
  keepDaysAfterWedding: number | null;
};

/** Nguồn sự thật duy nhất cho quyền lợi từng gói (giá thì xem PlanPrices). Kiểm tra quyền ở server luôn dựa vào đây. */
export const PLANS: Record<Plan, PlanLimits> = {
  FREE: {
    label: "Dùng thử",
    rank: 0,
    premiumTemplates: false,
    maxPhotos: 10,
    maxTracks: 20,
    slideshow: false,
    musicIdeas: false,
    videoOpening: false,
    customDesign: false,
    giftBox: false,
    branding: true,
    concierge: false,
    trialDays: 7,
    keepDaysAfterWedding: null,
  },
  PREMIUM: {
    label: "Premium",
    rank: 1,
    premiumTemplates: true,
    maxPhotos: 500,
    maxTracks: 30,
    slideshow: true,
    musicIdeas: true,
    videoOpening: true,
    customDesign: true,
    giftBox: true,
    branding: false,
    concierge: false,
    trialDays: null,
    keepDaysAfterWedding: 365,
  },
  VIP: {
    label: "VIP",
    rank: 2,
    premiumTemplates: true,
    maxPhotos: 2000,
    maxTracks: 50,
    slideshow: true,
    musicIdeas: true,
    videoOpening: true,
    customDesign: true,
    giftBox: true,
    branding: false,
    concierge: true,
    trialDays: null,
    keepDaysAfterWedding: null,
  },
};

/** Các gói trả phí, thấp tới cao */
export const PAID_PLANS = ["PREMIUM", "VIP"] as const satisfies readonly Plan[];

/** Gói cao nhất: thiệp của admin luôn ở gói này */
export const TOP_PLAN: Plan = "VIP";

/** Giá VND của từng gói cho mỗi đám cưới (trả một lần) */
export type PlanPrices = Record<Plan, number>;

/**
 * Giá gốc, dùng khi admin chưa đổi giá. Giá đang bán do admin sửa ở /admin/pricing:
 * server đọc qua getPlanPrices / currentPlanPrices (src/lib/plan-prices.ts), component client nhận qua prop.
 */
export const DEFAULT_PLAN_PRICES: PlanPrices = { FREE: 0, PREMIUM: 89_000, VIP: 199_000 };

/** Khoảng giá admin được đặt (VND) và bước giá */
export const PRICE_LIMITS = { MIN: 10_000, MAX: 10_000_000, STEP: 1_000 };

export function isPrice(n: number) {
  return Number.isInteger(n) && n >= PRICE_LIMITS.MIN && n <= PRICE_LIMITS.MAX && n % PRICE_LIMITS.STEP === 0;
}

/**
 * Lỗi của bộ giá admin nhập, rỗng là hợp lệ. VIP phải cao hơn Premium ít nhất PRICE_LIMITS.MIN:
 * nâng Premium lên VIP trả phần chênh, chênh 0đ thì không tạo được mã chuyển khoản.
 */
export function planPriceErrors(p: { PREMIUM: number; VIP: number }): Partial<Record<"PREMIUM" | "VIP", string>> {
  const range = `Giá từ ${formatVnd(PRICE_LIMITS.MIN)} đến ${formatVnd(PRICE_LIMITS.MAX)}, chẵn nghìn`;
  const errors: Partial<Record<"PREMIUM" | "VIP", string>> = {};
  if (!isPrice(p.PREMIUM)) errors.PREMIUM = range;
  if (!isPrice(p.VIP)) errors.VIP = range;
  else if (!errors.PREMIUM && p.VIP < p.PREMIUM + PRICE_LIMITS.MIN) errors.VIP = `Giá VIP phải cao hơn Premium ít nhất ${formatVnd(PRICE_LIMITS.MIN)}`;
  return errors;
}

/** Bộ giá từ giá trị lưu trong DB (chuỗi); thiếu hoặc hỏng thì dùng nguyên bộ giá gốc, không trộn hai bộ */
export function parsePlanPrices(raw: { PREMIUM: string; VIP: string }): PlanPrices {
  const p = { PREMIUM: Number(raw.PREMIUM || DEFAULT_PLAN_PRICES.PREMIUM), VIP: Number(raw.VIP || DEFAULT_PLAN_PRICES.VIP) };
  return Object.keys(planPriceErrors(p)).length ? DEFAULT_PLAN_PRICES : { FREE: 0, ...p };
}

/** Gói người dùng có thể nâng lên từ gói hiện tại */
export function upgradesFrom(plan: Plan): Plan[] {
  return PAID_PLANS.filter((p) => PLANS[p].rank > PLANS[plan].rank);
}

/** Số tiền phải trả để nâng từ `from` lên `to`: chỉ trả phần chênh lệch */
export function upgradePrice(prices: PlanPrices, from: Plan, to: Plan) {
  return Math.max(0, prices[to] - prices[from]);
}

export function isPaid(plan: Plan) {
  return PLANS[plan].rank > 0;
}

/**
 * Gói của đám cưới mới tạo: người dùng thường bắt đầu ở FREE, admin luôn được gói cao nhất
 * (không tạo Order nên không tính vào doanh thu).
 */
export function initialPlan(role: Role): Plan {
  return role === "ADMIN" ? TOP_PLAN : "FREE";
}

export function formatVnd(amount: number) {
  return amount.toLocaleString("vi-VN") + "đ";
}

/** Câu gợi ý nâng cấp khi chạm giới hạn: gói gần nhất có giới hạn cao hơn */
export function nextPlanFor(plan: Plan, key: "maxPhotos" | "maxTracks"): Plan | null {
  return upgradesFrom(plan).find((p) => PLANS[p][key] > PLANS[plan][key]) ?? null;
}

/**
 * Câu báo khi chạm giới hạn ảnh/bài nhạc, kèm gợi ý gói kế tiếp nếu có.
 * VD: "Gói Miễn phí được 10 ảnh. Nâng cấp Premium 89.000đ để có tới 500 ảnh."
 */
/** Phần "ở đâu" của câu giới hạn, theo ngôn ngữ (vd "trong danh sách phát" / "in the playlist") */
export const LIMIT_WHERE = {
  photos: { vi: "", en: "" },
  playlist: { vi: "trong danh sách phát", en: "in the playlist" },
  ownMusic: { vi: "trong nhạc của bạn", en: "in your music" },
  uploads: { vi: "tự tải lên", en: "uploaded" },
} as const;

/** Bản tiếng Việt và tiếng Anh; lang = "vi" trả tiếng Việt và nhớ bản tiếng Anh (both) để server action đổi theo nút VI / EN */
export function limitMessage(prices: PlanPrices, plan: Plan, key: "maxPhotos" | "maxTracks", where: keyof typeof LIMIT_WHERE, lang: "vi" | "en" = "vi") {
  const max = PLANS[plan][key];
  const next = nextPlanFor(plan, key);
  const unitEn = key === "maxPhotos" ? "photos" : "tracks";
  const wEn = LIMIT_WHERE[where].en ? ` ${LIMIT_WHERE[where].en}` : "";
  const name = (p: Plan) => (p === "FREE" ? "Free" : PLANS[p].label);
  const en = next
    ? `The ${name(plan)} plan allows ${max} ${unitEn}${wEn}. Upgrade to ${name(next)} for ${upgradePrice(prices, plan, next).toLocaleString("en-US")} VND to get up to ${PLANS[next][key].toLocaleString("en-US")} ${unitEn}.`
    : `You have reached the limit of ${max.toLocaleString("en-US")} ${unitEn}${wEn}.`;
  if (lang === "en") return en;
  const what = LIMIT_WHERE[where].vi;
  const unit = key === "maxPhotos" ? "ảnh" : "bài";
  const vi = next
    ? `Gói ${PLANS[plan].label} được ${max} ${unit}${what ? ` ${what}` : ""}. Nâng cấp ${PLANS[next].label} ${formatVnd(upgradePrice(prices, plan, next))} để có tới ${PLANS[next][key].toLocaleString("vi-VN")} ${unit}.`
    : `Đã đạt giới hạn ${max.toLocaleString("vi-VN")} ${unit}${what ? ` ${what}` : ""}.`;
  return both(vi, en);
}
