import type { Plan, Role } from "@/generated/prisma/enums";
import { both } from "./site-messages";

export type PlanLimits = {
  label: string;
  /** Giá VND cho mỗi đám cưới (trả một lần) */
  price: number;
  /** Thứ hạng: chỉ nâng được lên gói có hạng cao hơn */
  rank: number;
  premiumTemplates: boolean;
  maxPhotos: number;
  /** Số bài tối đa trong danh sách phát (Trạm phát nhạc); cũng là số bài được tự tải lên */
  maxTracks: number;
  slideshow: boolean;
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

/** Nguồn sự thật duy nhất cho quyền lợi từng gói. Kiểm tra quyền ở server luôn dựa vào đây. */
export const PLANS: Record<Plan, PlanLimits> = {
  FREE: {
    label: "Dùng thử",
    price: 0,
    rank: 0,
    premiumTemplates: false,
    maxPhotos: 10,
    maxTracks: 20,
    slideshow: false,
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
    price: 89_000,
    rank: 1,
    premiumTemplates: true,
    maxPhotos: 500,
    maxTracks: 30,
    slideshow: true,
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
    price: 199_000,
    rank: 2,
    premiumTemplates: true,
    maxPhotos: 2000,
    maxTracks: 50,
    slideshow: true,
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

/** Gói người dùng có thể nâng lên từ gói hiện tại */
export function upgradesFrom(plan: Plan): Plan[] {
  return PAID_PLANS.filter((p) => PLANS[p].rank > PLANS[plan].rank);
}

/** Số tiền phải trả để nâng từ `from` lên `to`: chỉ trả phần chênh lệch */
export function upgradePrice(from: Plan, to: Plan) {
  return Math.max(0, PLANS[to].price - PLANS[from].price);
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
export function limitMessage(plan: Plan, key: "maxPhotos" | "maxTracks", where: keyof typeof LIMIT_WHERE, lang: "vi" | "en" = "vi") {
  const max = PLANS[plan][key];
  const next = nextPlanFor(plan, key);
  const unitEn = key === "maxPhotos" ? "photos" : "tracks";
  const wEn = LIMIT_WHERE[where].en ? ` ${LIMIT_WHERE[where].en}` : "";
  const name = (p: Plan) => (p === "FREE" ? "Free" : PLANS[p].label);
  const en = next
    ? `The ${name(plan)} plan allows ${max} ${unitEn}${wEn}. Upgrade to ${name(next)} for ${upgradePrice(plan, next).toLocaleString("en-US")} VND to get up to ${PLANS[next][key].toLocaleString("en-US")} ${unitEn}.`
    : `You have reached the limit of ${max.toLocaleString("en-US")} ${unitEn}${wEn}.`;
  if (lang === "en") return en;
  const what = LIMIT_WHERE[where].vi;
  const unit = key === "maxPhotos" ? "ảnh" : "bài";
  const vi = next
    ? `Gói ${PLANS[plan].label} được ${max} ${unit}${what ? ` ${what}` : ""}. Nâng cấp ${PLANS[next].label} ${formatVnd(upgradePrice(plan, next))} để có tới ${PLANS[next][key].toLocaleString("vi-VN")} ${unit}.`
    : `Đã đạt giới hạn ${max.toLocaleString("vi-VN")} ${unit}${what ? ` ${what}` : ""}.`;
  return both(vi, en);
}
